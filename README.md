# Project Color Manager

为 macOS 版 ChatGPT / Codex 桌面客户端侧栏添加项目颜色管理。右键原生项目即可选择颜色；属于项目的 Recents 和 Pinned 对话会继承该项目的颜色。

> 本项目是社区维护的本地插件，与 OpenAI 无官方关联。它依赖桌面客户端的内部界面结构，客户端更新后可能需要适配。

文档语言：中文。英文说明暂未提供。

## 功能

- 在原生项目右键菜单中增加 **Project Color** 子菜单。
- 提供预设颜色、Auto、No color 和自定义颜色。
- 自定义颜色支持 HEX、RGB、背景透明度、边框开关、边框透明度和边框宽度。
- Recents 和 Pinned 对话按稳定的项目 ID、项目列表 ID 或精确 conversation ID 归属，继承所属项目颜色。
- 支持 ChatGPT 云端项目的本地 backing project ID 映射。
- 仅在识别到明确项目归属时着色；无法确认归属时保留原样。
- 增加一键 **Collapse all projects** 控件。
- 颜色偏好保存在本机，支持浅色和深色外观。

插件不修改项目、对话内容、对话排序或官方 App 文件，也不会读取对话正文。项目启动器只将 Project Color Manager 提供给 Explodex；它不会加载 Explodex 自带的其他插件。用户已有的其他 Explodex 插件文件会保留，但不会由本启动器加载。

## 兼容性与要求

- macOS。
- ChatGPT 或 Codex 桌面客户端，应用 Bundle ID 为 `com.openai.codex`。
- Node.js 22 或更新版本。安装脚本会使用已安装的 `pnpm`、`npm`、`bun` 或 `yarn` 之一安装 Explodex。
- 初次安装需要网络连接，以便从 npm 下载固定版本的 Explodex（`0.2.2`）。插件运行时使用本机回环 DevTools 端口，不会向第三方发送项目或对话数据。

脚本会自动查找以下位置：

- `/Applications/ChatGPT.app`
- `/Applications/Codex.app`
- `~/Applications/ChatGPT.app`
- `~/Applications/Codex.app`

如果客户端安装在其他路径，可通过 `CODEX_APP_PATH` 指定。安装器会检查 Bundle ID，不匹配时停止安装。

### 已知限制

- 客户端内部 DOM、React 数据和全局状态接口不是稳定的公开 API。客户端升级后，插件可能需要更新。
- 已在 ChatGPT.app `26.1120.50957` 上验证项目菜单钩子、项目行颜色、Recents 继承和折叠控件。
- 当前实时验证中，有明确项目归属的 11 条可见 Recents 均继承了颜色；无归属的条目保持默认样式。
- 验证时没有 Pinned 条目，因此 Pinned 继承尚未完成真实界面测试。

## 安装教程

### 1. 安装 Node.js

在终端运行：

```sh
node --version
```

版本需要是 `v22` 或更新版本。如果终端提示找不到 `node`，先从 [nodejs.org](https://nodejs.org/) 安装 Node.js，再重新打开终端。安装脚本还需要 `npm`、`pnpm`、`bun` 或 `yarn` 中至少一个包管理器；Node.js 安装通常会附带 npm。

### 2. 下载项目

在 GitHub 仓库页面选择 **Code → Download ZIP**，下载并解压。也可以用 Git 克隆仓库：

```sh
git clone <你的 GitHub 仓库地址>
cd <仓库目录>
```

如果是从 ZIP 解压，打开终端后输入 `cd `（末尾留一个空格），再把解压后的 `project-color-manager` 文件夹拖进终端窗口，按回车。这样可以避免手动输入路径出错。

### 3. 安装插件

在项目目录运行：

```sh
chmod +x install.sh launch.sh recover.sh uninstall.sh
./install.sh
```

如果 ChatGPT.app/Codex.app 安装在标准位置，脚本会自动识别。若自动识别失败，按实际路径执行，例如：

```sh
CODEX_APP_PATH="/Applications/ChatGPT.app" ./install.sh
```

安装器会：

1. 检查 macOS、Node.js 版本和桌面客户端 Bundle ID。
2. 在 `~/Library/Application Support/Project Color Manager/runtime` 安装 Explodex `0.2.2`。
3. 将插件复制到 `~/.explodex/plugins/project-color-manager`。
4. 将启动、恢复和卸载脚本复制到 `~/Library/Application Support/Project Color Manager/`。

如果之前存在同 ID 的插件目录，安装器会先将其备份到 `~/Library/Application Support/Project Color Manager/backups/`。

### 4. 启动客户端并加载插件

先正常退出 ChatGPT/Codex，然后在终端运行：

```sh
"$HOME/Library/Application Support/Project Color Manager/launch.sh"
```

**每次需要加载插件时，都通过这个脚本启动客户端。** 它会使用本机回环地址 `127.0.0.1:9333` 启动客户端，再调用 Explodex 注入插件。脚本不会强制关闭客户端。

若客户端已经通过该启动脚本运行，重复执行脚本会再次注入当前插件。如果客户端是普通方式启动、没有调试端口，脚本会提示先正常退出，再重新运行脚本。

### 5. 使用颜色管理

1. 在侧栏找到一个原生项目。
2. 右键项目，打开 **Project Color**。
3. 选择预设颜色、**Auto**、**No color** 或 **Custom color…**。
4. 自定义颜色时可填写 HEX/RGB，并调整透明度和边框设置。

已明确归属到该项目的 Recents 和 Pinned 对话会自动同步颜色。修改项目颜色后，侧栏中的关联行会自动更新。没有可靠归属的对话保持原始样式，不会按标题猜测。

**Collapse all projects** 控件会折叠项目列表；折叠只影响项目区域的展开状态，不改变 Recents 排序或对话数据。

## 更新插件

下载新版仓库文件后，在解压的新版本目录运行：

```sh
./install.sh
```

安装器会备份已有的 `project-color-manager` 插件目录，再安装新文件。然后正常退出客户端并通过 `launch.sh` 重新启动。

## 禁用、恢复与卸载

### 临时禁用

运行恢复脚本：

```sh
"$HOME/Library/Application Support/Project Color Manager/recover.sh"
```

该脚本会把插件文件移至 `~/Library/Application Support/Project Color Manager/disabled-plugin/`，保留运行时和文件以便排查。正常退出客户端后，直接按平时方式重新打开即可。

要重新启用，将插件目录移回 Explodex 插件目录，然后通过启动脚本打开客户端：

```sh
mkdir -p "$HOME/.explodex/plugins"
mv "$HOME/Library/Application Support/Project Color Manager/disabled-plugin" \
  "$HOME/.explodex/plugins/project-color-manager"
"$HOME/Library/Application Support/Project Color Manager/launch.sh"
```

### 完全卸载

运行卸载脚本：

```sh
"$HOME/Library/Application Support/Project Color Manager/uninstall.sh"
```

它会移除本插件和为它单独安装的 Explodex 运行时，不会删除其他 `~/.explodex/plugins/` 插件、官方 App 或任何对话。安装备份会保留在 `backups/`。如果之前运行过 `recover.sh`，禁用副本也会保留在 `disabled-plugin/`，可在确认不再需要后手动删除该目录。

卸载后正常退出客户端，并像平时一样打开 ChatGPT/Codex。保存在客户端本地存储中的颜色偏好不会由卸载脚本删除；没有插件时它不会生效，重新安装后可继续使用。

## 故障排除

### 找不到客户端

确认 `.app` 路径后显式指定：

```sh
CODEX_APP_PATH="/实际路径/ChatGPT.app" ./install.sh
```

### 客户端已经运行，但插件没有加载

正常退出 ChatGPT/Codex，再执行 `launch.sh`。不要通过强制退出或修改官方 App 来解决。

### 端口 9333 被其他程序占用

可以为本次启动换一个本机调试端口：

```sh
PROJECT_COLOR_MANAGER_DEBUG_PORT=9334 \
  "$HOME/Library/Application Support/Project Color Manager/launch.sh"
```

每次使用自定义端口时都要带上这个环境变量。启动器会先检查端口的监听进程；若端口不是目标 ChatGPT/Codex 客户端，不会执行注入。

### Recents 中部分对话没有颜色

插件只根据稳定 ID 和客户端提供的项目分配信息识别归属。如果客户端没有提供关联，条目会保持默认样式。插件不会通过对话标题推测所属项目。

### 客户端升级后插件失效

先尝试正常退出客户端，再通过 `launch.sh` 重启。如果仍未加载，请在 GitHub 仓库提交客户端版本、macOS 版本和复现步骤；不要附带对话正文、账号令牌或私人项目标题。

## 隐私与安全

- 颜色设置保存在本机客户端的 Explodex 持久化存储中。
- 插件仅读取侧栏所需的项目 ID、conversation ID、Pinned 标记和客户端内存中的项目归属索引，不读取对话正文。
- 插件不发送遥测数据，不调用第三方网络服务。
- 网络仅用于首次安装时从 npm 获取 Explodex 包。项目启动器将本插件单独交给注入器，不加载 Explodex 自带的其他插件。
- `launch.sh` 通过本机回环调试端口与客户端通信；不要把调试端口暴露到局域网或互联网，也不要使用端口转发。
- 脚本不会编辑、移动、重签名官方 App，也不会改动、移动或删除项目和对话。

## 项目结构

```text
project-color-manager/
├── index.js                 # Explodex 插件
├── plugin.json              # 插件元信息
├── install.sh               # 安装脚本
├── launch.sh                # 启动和注入脚本
├── recover.sh               # 临时禁用脚本
├── uninstall.sh             # 卸载脚本
├── README.md                # 使用与安装说明
├── LICENSE                  # 本项目许可证
└── THIRD-PARTY-NOTICES.md   # 第三方版权和许可证声明
```

## 来源与许可证

项目颜色交互参考了 [Better UI Improvements for Codex](https://github.com/JHees/better-ui-improvements-for-codex) 中的项目颜色模块，并使用 [Explodex](https://github.com/dan-dr/explodex) SDK 作为插件宿主。此项目没有移植 Better UI 的其他无关功能。

版权和许可证详情见 [`LICENSE`](LICENSE) 与 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。使用、修改或再分发时请保留相应版权与许可证声明。

