// Project Color Manager — Explodex renderer plugin.
// Adapted from the project-color behavior in Better UI Imropvement (MIT).
// It styles existing sidebar rows only and never changes conversation data.
(function (global) {
  const Explodex = global.Explodex;
  if (!Explodex?.plugins?.register) return;

  const ID = "project-color-manager";
  const STORE_KEY = "project-color-manager:v1";
  const ROW_ATTR = "data-project-color-manager";
  const STYLE_ID = "project-color-manager-style";
  const MENU_ID = "project-color-manager:project-color";
  const SIDEBAR = [
    "aside[data-app-shell-left-panel-appearance]",
    "aside.pointer-events-auto.relative.flex.overflow-hidden",
    "aside.pointer-events-auto.relative.flex.overflow-visible",
    "aside.pointer-events-auto.relative.flex",
  ].join(", ");
  const PROJECT = "[data-app-action-sidebar-project-row]";
  const PROJECT_LIST = "[data-app-action-sidebar-project-list-id]";
  const THREAD = "[data-app-action-sidebar-thread-row]";
  const THREAD_ID = "data-app-action-sidebar-thread-id";
  const PROJECT_ID = "data-app-action-sidebar-project-id";
  const COLORS = [
    { name: "Blue", hex: "#4C9AFF" },
    { name: "Green", hex: "#36B37E" },
    { name: "Yellow", hex: "#FFAB00" },
    { name: "Red", hex: "#FF5630" },
    { name: "Pink", hex: "#E65CA8" },
    { name: "Purple", hex: "#9B6DDB" },
    { name: "Teal", hex: "#00A6A6" },
    { name: "Gray", hex: "#87909E" },
  ];
  const normalizeId = (value) => String(value || "").trim();
  const normalizeHex = (value) => {
    const raw = String(value || "").trim();
    if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toUpperCase();
    return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toUpperCase() : null;
  };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

  Explodex.plugins.register({
    id: ID,
    name: "Project Color Manager",
    version: "1.0.0",
    description: "Color projects and their Recents/Pinned conversations.",
    dynamicLoadable: true,
    dynamicUnloadable: true,
  }, (api) => {
    const { storage, log } = api;
    let stopped = false;
    let observer = null;
    let stopSidebarObserve = null;
    let queryUnsubscribe = null;
    let queryClient = null;
    let timer = 0;
    let modal = null;
    let activeSidebar = null;
    const patchedHandles = new Map();
    let settings = readSettings();

    function readSettings() {
      const value = storage.persisted.get(STORE_KEY, {});
      return value && typeof value === "object" && !Array.isArray(value)
        ? { projects: { ...(value.projects || {}) }, collapseControl: value.collapseControl !== false }
        : { projects: {}, collapseControl: true };
    }

    function saveSettings() {
      storage.persisted.set(STORE_KEY, settings);
      schedule(0);
    }

    function stableHash(value) {
      let hash = 2166136261;
      for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
      return hash >>> 0;
    }

    function colorFor(projectId) {
      const saved = settings.projects[projectId];
      if (saved?.mode === "none") return null;
      if ((saved?.mode === "custom" || saved?.mode === "preset") && normalizeHex(saved.hex)) return saved;
      const preset = COLORS[stableHash(projectId) % COLORS.length];
      return { mode: "preset", hex: preset.hex, opacity: 12, border: true, borderOpacity: 48, borderWidth: 1 };
    }

    function mainSidebar() {
      return document.querySelector(SIDEBAR);
    }

    function projectTarget(node) {
      return node.closest("[data-sidebar-project-kind][data-sidebar-project-container-id]") ||
        node.closest("div[role='listitem'][aria-label]") || node;
    }

    function projectInfo(node) {
      if (!(node instanceof HTMLElement)) return null;
      const row = node.matches(PROJECT) ? node : node.querySelector(PROJECT);
      const id = normalizeId(row?.getAttribute(PROJECT_ID) || node.getAttribute(PROJECT_ID));
      if (!id) return null;
      return { id, label: row?.getAttribute("data-app-action-sidebar-project-label") || "" };
    }

    function fiberFor(node) {
      if (!(node instanceof HTMLElement)) return null;
      const key = Object.keys(node).find((name) => name.startsWith("__reactFiber$"));
      return key ? node[key] : null;
    }

    function committedFiber(node) {
      const key = Object.keys(node || {}).find((name) => name.startsWith("__reactProps$"));
      const props = key && node[key];
      const fiber = fiberFor(node);
      if (!props || !fiber) return fiber;
      if (fiber.memoizedProps === props) return fiber;
      return fiber.alternate?.memoizedProps === props ? fiber.alternate : fiber;
    }

    function projectMenuHandle(row) {
      const button = row.querySelector("button[aria-haspopup='menu'], [role='button'][aria-haspopup='menu']");
      let fiber = fiberFor(button);
      for (let depth = 0; fiber && depth < 32; depth += 1, fiber = fiber.return) {
        const handle = fiber.memoizedProps?.ref?.current || fiber.memoizedProps?.ref;
        if (handle && typeof handle.getContextMenuItems === "function") return handle;
      }
      return null;
    }

    function menuMessage(id, label) {
      return { id: `${ID}.${id}`, defaultMessage: label, description: "Project Color Manager" };
    }

    function nativeColorIcon(hex) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.5" fill="${hex || "#8e8e93"}" stroke="#808080" stroke-opacity=".45"/>${hex ? "" : '<path d="m5.5 14.5 9-9" stroke="#8e8e93" stroke-width="1.5"/>'}</svg>`;
      return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    }

    function setProjectColor(info, value) {
      if (value === "auto") delete settings.projects[info.id];
      else if (value === "none") settings.projects[info.id] = { mode: "none" };
      else settings.projects[info.id] = { ...value };
      saveSettings();
    }

    function currentSelection(info) {
      const saved = settings.projects[info.id];
      if (!saved) return "auto";
      if (saved.mode === "none") return "none";
      const match = COLORS.find((item) => item.hex === saved.hex);
      return match?.name.toLowerCase() || (saved.mode === "custom" ? "custom" : "auto");
    }

    function customMenuLabel() {
      return /^zh(?:-|$)/i.test(document.documentElement.lang || navigator.language || "") ? "自定义颜色…" : "Custom color…";
    }

    function appendProjectMenu(items, info) {
      if (!Array.isArray(items) || items.some((item) => item?.id === MENU_ID)) return items;
      const selected = currentSelection(info);
      const options = [
        { id: "auto", label: /^zh/i.test(navigator.language) ? "自动" : "Auto", hex: "#8E8E93", value: "auto" },
        { id: "none", label: /^zh/i.test(navigator.language) ? "无颜色" : "No color", hex: null, value: "none" },
        ...COLORS.map((item) => ({ id: item.name.toLowerCase(), label: item.name, hex: item.hex, value: { mode: "preset", hex: item.hex, opacity: 12, border: true, borderOpacity: 48, borderWidth: 1 } })),
        { id: "custom", label: customMenuLabel(), hex: settings.projects[info.id]?.hex || "#4C9AFF", value: "custom" },
      ];
      const labels = /^zh(?:-|$)/i.test(document.documentElement.lang || navigator.language || "");
      const submenu = options.map((option) => ({
        id: `${MENU_ID}:${option.id}`,
        message: menuMessage(`option.${option.id}`, option.label),
        icon: nativeColorIcon(option.hex),
        checked: selected === option.id,
        onSelect: () => option.value === "custom" ? openColorDialog(info) : setProjectColor(info, option.value),
      }));
      const entry = {
        id: MENU_ID,
        message: menuMessage("title", labels ? "项目颜色" : "Project Color"),
        icon: nativeColorIcon(colorFor(info.id)?.hex || null),
        submenu,
      };
      const next = [...items];
      const destructive = next.findIndex((item) => /(?:remove|delete).*(?:project|workspace)|(?:project|workspace).*(?:remove|delete)/i.test(String(item?.id || "")));
      const at = destructive > 0 && next[destructive - 1]?.type === "separator" ? destructive - 1 : destructive >= 0 ? destructive : next.length;
      next.splice(at, 0, entry);
      return next;
    }

    function patchMenus(rows) {
      const active = new Set();
      for (const row of rows) {
        const info = projectInfo(row);
        const handle = info && projectMenuHandle(row);
        if (!handle) continue;
        active.add(handle);
        const previous = patchedHandles.get(handle);
        if (previous && handle.getContextMenuItems === previous.wrapper) {
          previous.info = info;
          continue;
        }
        const original = handle.getContextMenuItems;
        const record = { original, info, wrapper: null };
        record.wrapper = function projectColorMenuItems(...args) {
          return appendProjectMenu(record.original.apply(this, args), record.info);
        };
        try {
          handle.getContextMenuItems = record.wrapper;
          if (handle.getContextMenuItems === record.wrapper) patchedHandles.set(handle, record);
        } catch (error) { log.warn("Could not extend the native project menu", error); }
      }
      for (const [handle, record] of patchedHandles) {
        if (active.has(handle)) continue;
        if (handle.getContextMenuItems === record.wrapper) handle.getContextMenuItems = record.original;
        patchedHandles.delete(handle);
      }
    }

    function projectRows(sidebar) {
      const rows = [];
      for (const node of sidebar.querySelectorAll(`${PROJECT}, div[role='listitem'][aria-label]`)) {
        const target = projectTarget(node);
        if (projectInfo(target) && !rows.includes(target)) rows.push(target);
      }
      return rows;
    }

    function queryValue(client, key) {
      try { return client?.getQueryData?.(["vscode", "get-global-state", JSON.stringify({ key })])?.value; }
      catch { return undefined; }
    }

    function projectIndex(sidebar) {
      const byId = new Map();
      const byList = new Map();
      for (const row of sidebar.querySelectorAll(PROJECT)) {
        const info = projectInfo(row);
        if (!info) continue;
        byId.set(info.id, info);
        const list = row.querySelector(PROJECT_LIST);
        const listId = normalizeId(list?.getAttribute("data-app-action-sidebar-project-list-id"));
        if (listId) byList.set(listId, info);
      }
      for (const list of sidebar.querySelectorAll(PROJECT_LIST)) {
        const listId = normalizeId(list.getAttribute("data-app-action-sidebar-project-list-id"));
        if (!listId || byList.has(listId)) continue;
        const info = projectInfo(list.closest(PROJECT));
        if (info) byList.set(listId, info);
      }
      // The sidebar assignment cache is also needed for Recents. Do not gate
      // it on a visible Pinned row: the pinned section can be empty/collapsed.
      const client = api.flags.getQueryClient();
      if (client !== queryClient) {
        queryUnsubscribe?.();
        queryClient = client;
        queryUnsubscribe = client?.getQueryCache?.().subscribe?.(({ type, query }) => {
          const keys = ["thread-project-assignments", "local-projects", "projectless-thread-ids"];
          if ((type === "updated" || type === "removed") && keys.some((key) => JSON.stringify(query.queryKey || []).includes(key))) schedule();
        }) || null;
      }
      return {
        byId,
        byList,
        assignments: queryValue(client, "thread-project-assignments") || {},
        localProjects: queryValue(client, "local-projects") || {},
        projectless: new Set(queryValue(client, "projectless-thread-ids") || []),
      };
    }

    function exactConversationMatch(rowId, conversationId) {
      if (!rowId || !conversationId) return false;
      if (rowId === conversationId) return true;
      const colon = rowId.indexOf(":");
      return colon >= 0 && rowId.slice(colon + 1) === conversationId;
    }

    function projectFromReact(row) {
      const rowId = normalizeId(row.getAttribute(THREAD_ID));
      const seen = new Set();
      for (let fiber = fiberFor(row), depth = 0; fiber && depth < 14 && !seen.has(fiber); depth += 1, fiber = fiber.return) {
        seen.add(fiber);
        for (const props of [fiber.memoizedProps, fiber.pendingProps]) {
          if (!props || typeof props !== "object" || typeof props.conversationId !== "string") continue;
          if (!exactConversationMatch(rowId, props.conversationId)) continue;
          if (!("projectId" in props)) continue;
          const projectId = normalizeId(props.projectId);
          return projectId ? { id: projectId } : false;
        }
      }
      return null;
    }

    function assignedProject(row, index) {
      const rawId = normalizeId(row.getAttribute(THREAD_ID));
      const threadId = rawId.startsWith("local:") ? rawId.slice("local:".length) : rawId;
      if (!threadId) return null;
      if (index.projectless.has(threadId)) return false;
      const projectId = normalizeId(index.assignments?.[threadId]?.projectId);
      if (!projectId) return null;
      const local = index.localProjects?.[projectId];
      const cloudId = normalizeId(local?.chatGptBacking?.projectId);
      return index.byId.get(projectId) || index.byId.get(cloudId) || { id: cloudId || projectId };
    }

    function pinnedProject(row, index) {
      if (row.getAttribute("data-app-action-sidebar-thread-pinned") !== "true") return null;
      return assignedProject(row, index);
    }

    function projectForThread(row, index) {
      const directId = normalizeId(row.getAttribute("data-project-id"));
      if (directId) return index.byId.get(directId) || { id: directId };
      const list = row.closest(PROJECT_LIST);
      const listId = normalizeId(list?.getAttribute("data-app-action-sidebar-project-list-id"));
      if (listId && index.byList.has(listId)) return index.byList.get(listId);
      const pinned = pinnedProject(row, index);
      if (pinned === false) return null;
      if (pinned) return pinned;
      const assigned = assignedProject(row, index);
      if (assigned === false) return null;
      if (assigned) return assigned;
      const fromReact = projectFromReact(row);
      if (fromReact === false) return null;
      if (fromReact?.id) return index.byId.get(fromReact.id) || fromReact;
      return null;
    }

    function clearRow(node) {
      node.removeAttribute(ROW_ATTR);
      for (const key of ["--pcm-color", "--pcm-opacity", "--pcm-border-opacity", "--pcm-border-width"]) node.style.removeProperty(key);
    }

    function paint(node, info, kind) {
      const value = colorFor(info.id);
      if (!value) { clearRow(node); return; }
      const opacity = kind === "thread" ? clamp(value.opacity ?? 12, 3, 30) : clamp(value.opacity ?? 12, 3, 42);
      node.setAttribute(ROW_ATTR, kind);
      node.style.setProperty("--pcm-color", value.hex);
      node.style.setProperty("--pcm-opacity", `${opacity}%`);
      node.style.setProperty("--pcm-border-opacity", value.border === false ? "0%" : `${clamp(value.borderOpacity ?? 48, 0, 100)}%`);
      node.style.setProperty("--pcm-border-width", value.border === false ? "0px" : `${clamp(value.borderWidth ?? 1, 0, 3)}px`);
    }

    function syncCollapseButton(sidebar, rows) {
      let button = sidebar.querySelector(`[data-pcm-collapse-all]`);
      if (!settings.collapseControl || !rows.length) { button?.remove(); return; }
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.dataset.pcmCollapseAll = "true";
        button.textContent = /^zh/i.test(navigator.language) ? "收起所有项目" : "Collapse all projects";
        button.title = button.textContent;
        button.addEventListener("click", collapseAllProjects);
        button.style.cssText = "display:block;width:calc(100% - 16px);margin:4px 8px;padding:5px 8px;border:0;border-radius:8px;background:transparent;color:var(--color-text-tertiary,inherit);font:inherit;font-size:11px;text-align:start;cursor:pointer";
      }
      const first = rows[0];
      if (button.parentElement !== first.parentElement || button.nextElementSibling !== first) first.before(button);
    }

    function collapseAllProjects() {
      const sidebar = mainSidebar();
      if (!sidebar) return;
      let collapsed = 0;
      for (const list of sidebar.querySelectorAll(`${PROJECT} [role='list'], ${PROJECT_LIST} [role='list']`)) {
        let fiber = committedFiber(list)?.return;
        for (let depth = 0; fiber && depth < 32 && typeof fiber.type !== "string"; depth += 1, fiber = fiber.return) {
          const props = fiber.memoizedProps;
          if (!Array.isArray(props?.items) || typeof props.onExpandedChange !== "function") continue;
          if (props.expanded === true) { props.onExpandedChange(false); collapsed += 1; }
          break;
        }
      }
      log.info("Collapse all projects", { count: collapsed });
    }

    function render() {
      if (stopped) return;
      const sidebar = mainSidebar();
      activeSidebar = sidebar;
      if (!sidebar) return;
      const projects = projectRows(sidebar);
      const activeProjectRows = new Set();
      for (const row of projects) {
        const info = projectInfo(row);
        if (!info) continue;
        const target = projectTarget(row);
        paint(target, info, "project");
        activeProjectRows.add(target);
      }
      for (const row of sidebar.querySelectorAll(`[${ROW_ATTR}='project']`)) if (!activeProjectRows.has(row)) clearRow(row);
      const index = projectIndex(sidebar);
      const activeThreads = new Set();
      for (const row of sidebar.querySelectorAll(THREAD)) {
        const info = projectForThread(row, index);
        if (!info?.id) { clearRow(row); continue; }
        paint(row, info, "thread");
        activeThreads.add(row);
      }
      for (const row of sidebar.querySelectorAll(`[${ROW_ATTR}='thread']`)) if (!activeThreads.has(row)) clearRow(row);
      syncCollapseButton(sidebar, projects);
      patchMenus(projects);
    }

    function schedule(delay = 80) {
      if (stopped || timer) return;
      timer = global.setTimeout(() => { timer = 0; render(); }, delay);
    }

    function findExpandedListProps(list) {
      for (let fiber = committedFiber(list)?.return; fiber && typeof fiber.type !== "string"; fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (Array.isArray(props?.items) && props.expanded === true && typeof props.onExpandedChange === "function") return props;
      }
      return null;
    }

    function colorDialogValues(info) {
      const current = settings.projects[info.id];
      const auto = colorFor(info.id);
      return current?.mode === "custom" ? { ...current } : { mode: "custom", hex: auto?.hex || "#4C9AFF", opacity: auto?.opacity || 12, border: true, borderOpacity: 48, borderWidth: 1 };
    }

    function openColorDialog(info) {
      modal?.remove();
      const value = colorDialogValues(info);
      const dialog = document.createElement("dialog");
      dialog.dataset.projectColorDialog = "true";
      dialog.setAttribute("aria-label", /^zh/i.test(navigator.language) ? "自定义项目颜色" : "Custom project color");
      dialog.innerHTML = `
        <form method="dialog" data-pcm-form>
          <h2>${/^zh/i.test(navigator.language) ? "自定义项目颜色" : "Custom project color"}</h2>
          <label class="pcm-line"><span>HEX</span><input data-pcm-hex type="text" maxlength="7" spellcheck="false"></label>
          <label class="pcm-line"><span>RGB</span><span class="pcm-rgb"><input data-pcm-r type="number" min="0" max="255" aria-label="Red"><input data-pcm-g type="number" min="0" max="255" aria-label="Green"><input data-pcm-b type="number" min="0" max="255" aria-label="Blue"></span></label>
          <label class="pcm-line"><span>${/^zh/i.test(navigator.language) ? "取色" : "Picker"}</span><input data-pcm-color type="color"></label>
          <label class="pcm-line"><span>${/^zh/i.test(navigator.language) ? "背景透明度" : "Background opacity"}</span><input data-pcm-opacity type="range" min="3" max="42"></label>
          <label class="pcm-line"><span>${/^zh/i.test(navigator.language) ? "显示边框" : "Border"}</span><input data-pcm-border type="checkbox"></label>
          <label class="pcm-line"><span>${/^zh/i.test(navigator.language) ? "边框强度" : "Border opacity"}</span><input data-pcm-border-opacity type="range" min="0" max="100"></label>
          <label class="pcm-line"><span>${/^zh/i.test(navigator.language) ? "边框宽度" : "Border width"}</span><input data-pcm-border-width type="range" min="0" max="3"></label>
          <div class="pcm-actions"><button type="button" data-pcm-cancel>${/^zh/i.test(navigator.language) ? "取消" : "Cancel"}</button><button type="submit">${/^zh/i.test(navigator.language) ? "保存" : "Save"}</button></div>
        </form>`;
      const style = document.createElement("style");
      style.textContent = `dialog[data-project-color-dialog]{width:min(360px,calc(100vw - 32px));border:1px solid var(--color-border,#8886);border-radius:16px;padding:20px;color:var(--color-text-primary,CanvasText);background:var(--color-background-panel,Canvas);box-shadow:0 12px 40px #0005}dialog[data-project-color-dialog]::backdrop{background:#0006}.pcm-line{display:grid;grid-template-columns:1fr 170px;align-items:center;gap:12px;margin:12px 0;font:13px/1.4 inherit}.pcm-line input[type=text],.pcm-rgb input{box-sizing:border-box;width:100%;min-width:0;padding:6px 8px;border:1px solid var(--color-border,#8886);border-radius:8px;background:var(--color-surface,Canvas);color:inherit;font:inherit}.pcm-rgb{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.pcm-line input[type=range]{width:100%;accent-color:var(--color-accent-blue,#4c9aff)}.pcm-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.pcm-actions button{padding:7px 12px;border:1px solid var(--color-border,#8886);border-radius:8px;background:var(--color-surface,Canvas);color:inherit;font:inherit;cursor:pointer}dialog[data-project-color-dialog] h2{margin:0 0 14px;font-size:16px}`;
      dialog.append(style);
      document.body.append(dialog);
      modal = dialog;
      const hex = dialog.querySelector("[data-pcm-hex]");
      const picker = dialog.querySelector("[data-pcm-color]");
      const rgb = ["r", "g", "b"].map((name) => dialog.querySelector(`[data-pcm-${name}]`));
      const opacity = dialog.querySelector("[data-pcm-opacity]");
      const border = dialog.querySelector("[data-pcm-border]");
      const borderOpacity = dialog.querySelector("[data-pcm-border-opacity]");
      const borderWidth = dialog.querySelector("[data-pcm-border-width]");
      const toRgb = (color) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
      const writeColor = (color) => {
        const valid = normalizeHex(color);
        if (!valid) return;
        hex.value = valid;
        picker.value = valid;
        toRgb(valid).forEach((channel, index) => rgb[index].value = String(channel));
      };
      writeColor(value.hex);
      opacity.value = String(clamp(value.opacity ?? 12, 3, 42));
      border.checked = value.border !== false;
      borderOpacity.value = String(clamp(value.borderOpacity ?? 48, 0, 100));
      borderWidth.value = String(clamp(value.borderWidth ?? 1, 0, 3));
      picker.addEventListener("input", () => writeColor(picker.value));
      hex.addEventListener("input", () => { if (normalizeHex(hex.value)) writeColor(hex.value); });
      rgb.forEach((input) => input.addEventListener("input", () => {
        if (rgb.every((field) => field.value !== "")) writeColor(`#${rgb.map((field) => Math.round(clamp(field.value, 0, 255)).toString(16).padStart(2, "0")).join("")}`);
      }));
      dialog.querySelector("[data-pcm-cancel]").addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => { dialog.remove(); if (modal === dialog) modal = null; });
      dialog.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const color = normalizeHex(hex.value);
        if (!color) { hex.focus(); return; }
        setProjectColor(info, { mode: "custom", hex: color, opacity: clamp(opacity.value, 3, 42), border: border.checked, borderOpacity: clamp(borderOpacity.value, 0, 100), borderWidth: clamp(borderWidth.value, 0, 3) });
        dialog.close();
      });
      dialog.showModal();
    }

    function apply() {
      const sidebar = mainSidebar();
      if (!sidebar) return;
      const rows = projectRows(sidebar);
      const projects = new Set();
      for (const row of rows) {
        const info = projectInfo(row);
        if (!info) continue;
        const target = projectTarget(row);
        paint(target, info, "project");
        projects.add(target);
      }
      for (const row of sidebar.querySelectorAll(`[${ROW_ATTR}='project']`)) if (!projects.has(row)) clearRow(row);
      const index = projectIndex(sidebar);
      const threads = new Set();
      for (const row of sidebar.querySelectorAll(THREAD)) {
        const info = projectForThread(row, index);
        if (!info?.id) { clearRow(row); continue; }
        paint(row, info, "thread");
        threads.add(row);
      }
      for (const row of sidebar.querySelectorAll(`[${ROW_ATTR}='thread']`)) if (!threads.has(row)) clearRow(row);
      syncCollapseButton(sidebar, rows);
      patchMenus(rows);
    }

    function ensureStyle() {
      document.getElementById(STYLE_ID)?.remove();
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        [${ROW_ATTR}='project'],[${ROW_ATTR}='thread']{box-sizing:border-box!important;background-color:color-mix(in srgb,var(--pcm-color) var(--pcm-opacity),transparent)!important;box-shadow:inset 0 0 0 var(--pcm-border-width) color-mix(in srgb,var(--pcm-color) var(--pcm-border-opacity),transparent)!important;transition:background-color .12s ease,box-shadow .12s ease}
        [${ROW_ATTR}='project']:hover,[${ROW_ATTR}='thread']:hover{background-color:color-mix(in srgb,var(--pcm-color) calc(var(--pcm-opacity) + 8%),transparent)!important}
        [${ROW_ATTR}='thread'][data-app-action-sidebar-thread-active='true'],[${ROW_ATTR}='thread'][data-app-action-sidebar-thread-selected='true'],[${ROW_ATTR}='thread'][aria-selected='true']{background-color:color-mix(in srgb,var(--pcm-color) calc(var(--pcm-opacity) + 12%),transparent)!important}
        @media(prefers-reduced-motion:reduce){[${ROW_ATTR}='project'],[${ROW_ATTR}='thread']{transition:none}}
      `;
      document.head.append(style);
    }

    function onMutation(records) {
      if (!activeSidebar?.isConnected) return schedule();
      const relevant = records.some((record) => {
        const target = record.target instanceof Element ? record.target : record.target?.parentElement;
        if (target && (target === activeSidebar || activeSidebar.contains(target))) return true;
        return [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches?.(`${PROJECT},${THREAD},${PROJECT_LIST}`) || node.querySelector?.(`${PROJECT},${THREAD},${PROJECT_LIST}`)));
      });
      if (relevant) schedule();
    }

    function start() {
      ensureStyle();
      apply();
      observer = new MutationObserver(onMutation);
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: [PROJECT_ID, THREAD_ID, "data-project-id", "data-app-action-sidebar-project-label", "data-app-action-sidebar-project-list-id", "data-app-action-sidebar-project-collapsed", "data-app-action-sidebar-thread-pinned", "data-app-action-sidebar-thread-host-id", "data-app-action-sidebar-thread-active", "data-app-action-sidebar-thread-selected"] });
      stopSidebarObserve = api.inject.observeZone("sidebar", () => schedule(0), { includeMutations: true });
      api.events.on(global, "focus", () => schedule());
      api.events.on(document, "visibilitychange", () => schedule());
      log.info("ready; project association uses stable IDs only");
    }

    function stop() {
      stopped = true;
      if (timer) global.clearTimeout(timer);
      observer?.disconnect();
      stopSidebarObserve?.();
      queryUnsubscribe?.();
      global.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", schedule);
      for (const [handle, record] of patchedHandles) if (handle.getContextMenuItems === record.wrapper) handle.getContextMenuItems = record.original;
      patchedHandles.clear();
      modal?.remove();
      document.querySelectorAll(`[${ROW_ATTR}]`).forEach(clearRow);
      document.querySelectorAll("[data-pcm-collapse-all]").forEach((node) => node.remove());
      document.getElementById(STYLE_ID)?.remove();
    }

    start();
    return stop;
  });
})(window);
