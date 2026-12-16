<div align="center">
  <img src="assets/icon.png" alt="ZenTick Logo" width="112" height="112" />
  <h1>ZenTick</h1>
  <p><strong>极简灵动的港股 · 美股 · A 股实时看盘终端 & 桌面悬浮胶囊</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Electron-35-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Node.js-WebSocket-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/TradingView-Lightweight_Charts-131722?style=flat-square" alt="Lightweight Charts" />
  </p>
</div>

---

**ZenTick** 是一款专为多市场盯盘打造的轻量级桌面看盘软件。平时以**纯圆弧透明悬浮胶囊**置顶停留在桌面角落，静默滚动播报你的优先自选股实时价格；鼠标停留即可弹性展开，一屏掌握 **中国 A 股大盘涨跌分布柱状图、港美股实时分时/K线、买卖盘口、逐笔成交与主力资金流向**，鼠标移开自动平滑收起。

## 核心特性

### 1. 桌面灵动悬浮胶囊（Floating Capsule）
- **真·全局置顶**：Windows 原生 `HWND_TOPMOST` 层级，不会被浏览器、IDE、聊天软件等应用遮挡。
- **实时价格滚动条**：收起状态隐藏应用名，纯圆弧透明胶囊每 3 秒平滑滚动播报自选股（或已置顶优先股）的实时价格与涨跌幅。
- **类灵动岛平滑动画**：鼠标停留 `200ms` 沿所在屏幕角落弹性展开（快速划过不误触），移开自动平滑回缩；支持一键 **锁定展开** 与自由拖拽定位。
- **系统托盘后台常驻**：点击完整终端关闭 `×` 不会杀死进程，而是自动退到后台并呼出桌面胶囊；左键单击托盘图标最大化打开完整终端并隐藏胶囊，右键菜单可彻底退出。

### 2. 港股 · 美股 · A 股全市场实时行情
- **中国 A 股大盘总览**：实时展示 **上证指数、深证成指、创业板指** 及 **A 股 9 档涨跌分布柱状图**（`跌停` → `涨停`）、涨/平/跌家数与沪深两市总成交额。
- **港美股自选与优先置顶**：内置热门港股、美股与主要指数（恒指、恒科、纳指、标普500），支持按代码/中英文名搜索添加；点击任意股票的 **图钉（Pin）** 即可设为优先显示并持久化保存，胶囊优先轮播且启动自动默认展示。
- **有效交易时段走势图**：严格按各市场交易时段过滤与绘制分时图（A 股 `09:30–11:30 / 13:00–15:00`、港股 `09:30–12:00 / 13:00–16:00`、美股 `09:30–16:00 ET`），支持 **分时（含昨收 `0.00%` 虚线与 VWAP 均价线）**、**1m / 5m / 15m / 1h / 日K / 周K**、**MA5/10/20**、**十字准星实时涨跌幅读数** 及 **价格轴 / 涨跌幅% 纵轴一键切换**。

### 3. 买卖盘口与资金流向分析
- **五档 / 十档买卖盘口**：挂单深度柱、挂单笔数、委比/委差多空比例条。
- **实时逐笔成交**：带 `B` 主买 / `S` 主卖 / `N` 中性标记与 **大单琥珀色高亮**。
- **主力资金流向**：超大单 / 大单 / 中单 / 小单流入流出对比条 + 日内主力与散户净流入趋势曲线。
- **涨跌配色一键切换**：支持 **红涨绿跌**（A 股/港股习惯）与 **绿涨红跌**（美股习惯）随时切换。

### 4. 混合行情引擎（零门槛开箱即用 + 预留专业券商接口）
- 优先拉取免费公开实时源（东方财富 / Yahoo Finance），在休市、无 Level-2 授权或离线时自动切换至高仿真推演引擎兜底。
- 后端在 [`server/src/providers/MarketProvider.ts`](server/src/providers/MarketProvider.ts) 预留标准 `IMarketProvider` 接口，可随时扩展接入 **富途 OpenD**、**长桥 OpenAPI**、**Polygon.io** 等专业数据源。

---

## 快速开始

### 方式一：直接下载 Windows 可执行文件（推荐）
前往本仓库的 **[Releases](../../releases)** 页面下载：
- `ZenTick-Portable-x.x.x-win-x64.exe`：绿色单文件版，双击即用（无需安装）
- `ZenTick-Setup-x.x.x-win-x64.exe`：标准 Windows 安装程序

### 方式二：本地源码运行

```bash
# 1. 安装根目录、后端、前端全部依赖
npm run install:all

# 2. 启动桌面悬浮胶囊模式（推荐）
npm run dev:widget

# 或启动完整看盘终端模式
npm run dev

# 或仅启动 Web 浏览器模式（访问 http://127.0.0.1:5173）
npm run dev:web
```

> **WSL 用户提示**：如果在 Windows 11 的 WSL Ubuntu 中开发，为了让悬浮胶囊能够真正置顶在所有 Windows 应用之上并拥有透明圆角效果，执行一次以下命令安装 Windows 原生 Electron 外壳即可：
> ```bash
> npm run setup:win-electron
> npm run dev:widget
> ```

---

## 打包与云端发布

项目内置了 GitHub Actions 工作流（[`.github/workflows/release.yml`](.github/workflows/release.yml)），推送版本标签即可自动在云端打包 Windows `.exe` 并发布到 GitHub Releases：

```bash
git tag v1.0.0
git push origin v1.0.0
```

如需本地打包 Windows 版本：

```bash
npm run dist:win
```

---

## 项目结构

```text
zentick/
├── assets/
│   ├── icon.png                 # 512x512 应用图标（窗口 / 系统托盘 / Windows EXE）
│   └── logo.svg                 # 矢量 Logo
├── electron/
│   ├── main.cjs                 # Electron 主进程（置顶悬浮窗、系统托盘、自动拉起后端）
│   └── preload.cjs              # 安全 IPC 预加载桥接
├── server/                      # Node.js + TypeScript 行情与 WebSocket 服务
│   └── src/
│       ├── index.ts             # Express REST API + WebSocket 推送服务
│       ├── data/                # 默认港/美/A股标的与指数配置
│       ├── utils/               # 各市场有效交易时段计算与过滤
│       └── providers/           # EastMoney / Yahoo / Simulator / HybridMarketService
├── client/                      # React 19 + Vite + Tailwind CSS + Lightweight Charts
│   └── src/
│       ├── hooks/               # WebSocket 实时行情流与断线重连
│       └── components/          # DesktopWidget / ChartPanel / ChinaOverviewChart / OrderBook / CapitalFlow
├── scripts/                     # WSL 下调用 Windows 原生 Electron 的辅助脚本
├── render.yaml                  # 可选：Render 一键部署后端配置
└── .github/workflows/           # GitHub Actions 自动打包 Windows Release
```

## 免责声明

本项目行情数据来源于公开接口与仿真兜底引擎，仅供个人学习、看盘辅助与技术交流使用，不构成任何投资建议。
