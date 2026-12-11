# OASX-tauri

基于 **Tauri v2 + Vue 3 + TypeScript + Rust** 构建的 [OnmyojiAutoScript (OAS)](https://github.com/runhey/OnmyojiAutoScript) 轻量级桌面端工作台，用于替代原 Flutter 版 OASX 客户端，提供与 OAS 后端服务对接的完整图形化管理体验。

## 功能特性

- **多实例管理与导航**：支持创建、切换、重命名与删除多个 OAS 脚本配置实例，动态加载任务分组与子菜单。
- **任务参数配置**：完整支持开关、下拉选择、数值/文本、日期时间（DateTime）、时间（Time）、时间间隔（TimeDelta）与多行配置等参数控件，修改即时同步至 OAS 后端。
- **实时调度与高性能日志**：通过 WebSocket 实时订阅各实例状态与调度队列，内置基于 `@tanstack/vue-virtual` 虚拟滚动的日志面板，支持关键等级语法高亮与一键复制。
- **本地 OAS 服务托管（Server）**：
  - 选择 OAS 根目录并自动校验 `config/deploy.yaml` 与 `deploy/installer.py`。
  - 内置 CodeMirror 6 YAML 编辑器，可直接编辑并保存 `config/deploy.yaml`。
  - 一键启动/停止本地 OAS 服务，按序执行 `python -m deploy.installer` 与 `python server.py`，实时输出服务端日志，并在应用退出时自动清理子进程。
- **实用工具与更新管理**：
  - **通知测试（Notify Test）**：直接在桌面端验证推送配置。
  - **诊断导出（Export Diagnostic）**：一键生成脱敏诊断压缩包并调用系统文件管理器定位目录。
  - **版本更新（Updater）**：查看 OAS 服务端提交历史与更新状态，支持触发在线更新。
- **双语支持与原生桌面适配**：内置简体中文（`zh-CN`）与英文（`en-US`）切换并兼容 OAS 后端附加翻译；针对 macOS 与 Windows 分别适配窗口标题栏与打包格式（`dmg` / `app` / `nsis`）。

## 技术栈

- **桌面容器 / 后端**：[Tauri v2](https://v2.tauri.app/)、Rust（`tauri-plugin-dialog`、`tauri-plugin-opener`、`tauri-plugin-store`、`serde_yaml`）
- **前端框架**：Vue 3、TypeScript、Pinia、Vite
- **核心组件库**：CodeMirror 6（YAML 编辑）、`@tanstack/vue-virtual`（日志虚拟列表）、`markdown-it` + `DOMPurify`、`lucide-vue-next`
- **测试**：Vitest、`@vue/test-utils`、jsdom、Rust `cargo test`

## 环境要求

- **Node.js** >= 18（推荐 20 LTS）与 **npm**
- **Rust** 工具链（通过 [rustup](https://rustup.rs/) 安装）
- 对应平台的 Tauri v2 系统依赖（详见 [Tauri 官方环境准备文档](https://v2.tauri.app/start/prerequisites/)）：
  - macOS：Xcode Command Line Tools
  - Windows：WebView2 与 MSVC Build Tools

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 开发模式运行

仅启动前端（浏览器预览，默认监听 `http://localhost:1420`）：

```bash
npm run dev
```

启动 Tauri 桌面端开发环境：

```bash
npm run tauri dev
```

### 3. 构建与打包

构建前端产物：

```bash
npm run build
```

构建桌面端安装包（macOS 生成 `.app` / `.dmg`，Windows 生成 NSIS 安装包）：

```bash
npm run tauri build
```

### 4. 运行测试与类型检查

```bash
# TypeScript 类型检查
npm run typecheck

# 前端单元测试
npm test

# Rust 后端单元测试
cargo test --manifest-path src-tauri/Cargo.toml
```

## 本地 OAS 服务运行环境配置

在应用的 **Server** 页面选择本地 OAS 根目录后，OASX-tauri 会读取该目录下的 `config/deploy.yaml` 并校验运行环境：

```yaml
Deploy:
  Python:
    PythonExecutable: './.venv/Scripts/python.exe'
  Git:
    GitExecutable: 'D:/software/Git/bin/git.exe'
  Adb:
    AdbExecutable: './toolkit/adb/adb.exe' # 可选
```

- `PythonExecutable` 与 `GitExecutable` 均支持绝对路径或相对于 OAS 根目录的相对路径，且指向的可执行文件必须存在。
- 使用源码 + 虚拟环境时无需额外创建 `toolkit` 目录；整合包可继续沿用原有的 `./toolkit/...` 路径配置。
- 启动服务时会先使用配置中的 Python 执行 `python -m deploy.installer`，成功后再重新校验配置并启动 `python server.py`；Python、Git 与可选的 ADB 所在目录会自动前置加入子进程的 `PATH`（并保留系统原有 `PATH`）。
- 连接到已运行的 OAS 后端时，默认地址为 `127.0.0.1:22288`，可在登录页自定义修改。

## 项目结构

```text
OASX-tauri/
├── index.html                 # 前端入口 HTML
├── package.json               # 前端依赖与脚本
├── vite.config.ts             # Vite 构建与分包配置
├── vitest.config.ts           # Vitest 测试配置
├── scripts/
│   └── sync-i18n.mjs          # 从 OASX/OAS 同步多语言词条的辅助脚本
├── src/
│   ├── components/            # 通用 UI、Shell、参数表单与日志面板组件
│   ├── constants/             # 端点与存储键常量
│   ├── i18n/                  # 中英文国际化词典与解析逻辑
│   ├── services/              # HTTP/WS 通信、日志缓冲、持久化与 Tauri 桥接
│   ├── stores/                # Pinia 状态管理（app / nav / script / args / server）
│   ├── styles/                # 设计令牌、工作台布局与响应式样式
│   ├── types/                 # TypeScript 类型定义
│   ├── views/                 # Login / MainWorkbench / Overview / Args / Server / Tool / Updater / Settings
│   └── __tests__/             # 前端单元测试
└── src-tauri/
    ├── Cargo.toml             # Rust 依赖配置
    ├── tauri.conf.json        # Tauri 应用与打包配置
    ├── capabilities/          # Tauri v2 权限配置
    ├── icons/                 # 应用图标资源
    └── src/
        ├── lib.rs             # Tauri 应用初始化与命令注册
        ├── commands.rs        # 前端可调用的原生命令
        ├── runtime.rs         # deploy.yaml 解析与运行环境校验
        └── process.rs         # OAS 本地子进程托管与日志事件流
```

## 相关项目 Relative Repositories

- [OnmyojiAutoScript (OAS)](https://github.com/runhey/OnmyojiAutoScript): 阴阳师自动化脚本，本项目对接的后端服务
- [OASX](https://github.com/runhey/OASX): 同 OAS 对接的 Flutter 全平台 GUI

## 许可证

本项目遵循 [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.html) 开源协议（与上游 OAS / OASX 保持一致）。

## 声明

本软件开源、免费，仅供学习交流使用。使用本软件产生的任何问题均由使用者自行承担。
