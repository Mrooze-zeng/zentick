<div align="center">
  <img src="assets/icon.png" alt="ZenTick Logo" width="112" height="112" />
  <h1>ZenTick</h1>
  <p><strong>极简灵动的港股 · 美股 · A 股实时看盘终端 & 桌面悬浮胶囊</strong></p>

  <p>
    <a href="https://github.com/Mrooze-zeng/zentick/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Mrooze-zeng/zentick/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" />
    </a>
    <a href="https://github.com/Mrooze-zeng/zentick/releases/latest">
      <img src="https://img.shields.io/github/v/release/Mrooze-zeng/zentick?style=flat-square&color=38bdf8" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri&logoColor=black" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Rust-Native-000000?style=flat-square&logo=rust&logoColor=white" alt="Rust" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/License-MIT-34d399?style=flat-square" alt="MIT License" />
  </p>
</div>

---

**ZenTick** 是一款基于 **Tauri v2 + Rust + React** 构建的超轻量级多市场桌面看盘软件（单文件便携版仅约 **8–12 MB**，无需 Node.js 运行时，秒开低内存）。

平时以**纯圆弧透明悬浮胶囊**置顶停留在桌面角落，静默滚动播报你的优先自选股实时价格；鼠标停留即可平滑弹性展开，一屏掌握 **中国 A 股大盘涨跌分布柱状图、港美股实时分时/K线、买卖盘口、逐笔成交与主力资金流向**，鼠标移开自动平滑收起。

## 界面预览（多平台）

### Windows / macOS 桌面端完整看盘终端
> 自选行情 · 有效时段分时/K线（含当日最高/最低与 VWAP 均价）· 五/十档盘口与逐笔成交 · 主力资金流向

![ZenTick 桌面端完整看盘终端](docs/screenshots/desktop-terminal.png)

### 桌面灵动悬浮小组件 · iOS / Android / PWA 移动端

<table>
  <thead>
    <tr>
      <th align="center">桌面悬浮小组件（展开态）</th>
      <th align="center">移动端 / PWA · 走势与快捷切股</th>
      <th align="center">移动端 / PWA · A 股大盘与全球指数</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center" width="34%">
        <img src="docs/screenshots/desktop-widget.png" alt="ZenTick 桌面悬浮小组件" width="260" />
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/mobile-chart.png" alt="ZenTick 移动端走势图" width="260" />
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/mobile-market.png" alt="ZenTick 移动端 A 股大盘" width="260" />
      </td>
    </tr>
  </tbody>
</table>

### VS Code 扩展（左侧活动栏侧边栏 + 底部状态栏实时轮播与悬停行情表）
> 支持 VS Code Marketplace 一键安装（`mrooze.zentick`），写代码时低打扰实时看盘

![ZenTick for VS Code](docs/screenshots/vscode-extension.png)

## 核心特性

### 1. 桌面灵动悬浮胶囊（Floating Capsule）
- **真·全局置顶**：Windows 原生 `HWND_TOPMOST` 层级，不会被浏览器、IDE、微信等应用遮挡。
- **实时价格滚动条**：收起态隐藏应用名，纯圆弧透明胶囊每 3 秒平滑滚动播报自选股（或已置顶优先股）的实时价格与涨跌幅。
- **类灵动岛平滑动画**：Rust 主进程 60ms 全局鼠标追踪，鼠标停留 `200ms` 沿所在屏幕角落弹性展开（快速划过不误触），移开自动平滑回缩；支持一键 **锁定展开** 与自由拖拽定位。
- **系统托盘后台常驻**：点击完整看盘窗口关闭 `×` 不会退出程序，而是自动退到后台并呼出桌面胶囊；左键单击托盘图标最大化打开完整终端并隐藏胶囊，右键菜单可彻底退出。

### 2. 港股 · 美股 · A 股全市场实时行情
- **中国 A 股大盘总览**：实时展示 **上证指数、深证成指、创业板指** 及 **A 股 9 档涨跌分布柱状图**（`跌停` → `涨停`）、涨/平/跌家数与沪深两市总成交额。
- **港美股自选与优先置顶**：内置热门港股、美股与主要指数（恒指、恒科、纳指、标普500），支持按代码/中英文名搜索添加；点击任意股票的 **图钉（Pin）** 即可设为优先显示并持久化保存，胶囊优先轮播且启动自动默认展示。
- **有效交易时段走势图**：严格按各市场交易时段过滤与绘制分时图（A 股 `09:30–11:30 / 13:00–15:00`、港股 `09:30–12:00 / 13:00–16:00`、美股 `09:30–16:00 ET`），支持 **分时（含昨收 `0.00%` 虚线与 VWAP 均价线）**、**1m / 5m / 15m / 1h / 日K / 周K**、**MA5/10/20**、**十字准星实时涨跌幅读数** 及 **价格轴 / 涨跌幅% 纵轴一键切换**。

### 3. 买卖盘口与资金流向分析
- **五档 / 十档买卖盘口**：挂单深度柱、挂单笔数、委比/委差多空比例条。
- **实时逐笔成交**：带 `B` 主买 / `S` 主卖 / `N` 中性标记与 **大单琥珀色高亮**。
- **主力资金流向**：超大单 / 大单 / 中单 / 小单流入流出对比条 + 日内主力与散户净流入趋势曲线。
- **涨跌配色一键切换**：支持 **红涨绿跌**（A 股/港股习惯）与 **绿涨红跌**（美股习惯）随时切换。

### 4. 纯 Rust 原生混合行情引擎
- 行情抓取、有效交易时段过滤、A 股涨跌分布与高仿真推演全部内置于 Rust（`src-tauri`），通过 Tauri Event 直接推送给前端，**不占本地端口、零后台子进程**。
- 优先并发拉取免费公开实时源（东方财富 / Yahoo Finance），在休市、无 Level-2 授权或离线时自动切换至高仿真推演引擎兜底。

---

## 快速开始

### 方式一：iPhone / 手机无线使用（GitHub Pages PWA，免数据线、永不过期）
- 在 iPhone **Safari** 直接打开：**https://mrooze-zeng.github.io/zentick/**
- 点击底部 **分享 → 添加到主屏幕**，桌面即刻生成带 ZenTick 图标的全屏独立看盘 App（支持港/美/A 股实时行情、分时/K线、A 股涨跌柱状图、盘口与资金流、自选股本地持久化）。

### 方式二：直接下载安装包（Windows / macOS / Android / iOS / VS Code）
前往 **[Releases](https://github.com/Mrooze-zeng/zentick/releases/latest)** 下载：
- `ZenTick-Portable-x.x.x-win-x64.exe`：Windows 单文件绿色免安装版，双击即用
- `ZenTick-Setup-x.x.x-win-x64.exe`：Windows 标准安装程序
- `ZenTick-x.x.x-macos-universal.dmg`：macOS 通用镜像（同时支持 Apple Silicon M1–M4 与 Intel 芯片；首次打开如遇未签名提示，可执行 `xattr -cr /Applications/ZenTick.app` 后打开）
- `ZenTick-x.x.x-android-arm64.apk`：Android 手机端安装包（已签名，支持竖屏四栏看盘）
- `ZenTick-x.x.x-ios-unsigned.ipa`：iOS 未签名真机包（可用 Sideloadly / AltStore / 个人 UDID 证书安装）
- `ZenTick-x.x.x-vscode.vsix`：VS Code / Cursor / Windsurf 扩展插件（状态栏实时轮播 + 悬停行情表 + 侧边栏分时/K线与 A 股涨跌分布，支持 `code --install-extension` 一键安装）

### 方式三：本地源码开发与打包

前置依赖：
- **Node.js 20+** 与 **Rust 工具链（`rustup` / `cargo`）**
- **Windows 本机编译**：需安装 Visual Studio C++ Build Tools（MSVC 链接器）：
  ```powershell
  winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  ```
- **Ubuntu / WSL Linux 编译**：需安装 GTK3、WebKit2GTK 与托盘开发库：
  ```bash
  sudo apt update && sudo apt install -y \
    libwebkit2gtk-4.1-dev build-essential curl wget file \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
  ```

```bash
# 1. 安装依赖
npm install && npm --prefix client install

# 2. 启动 Tauri v2 桌面端（默认以置顶悬浮胶囊启动）
npm run dev

# 3. 本地打包超轻量 Windows EXE
npm run build
```

---

## 常见问题（FAQ）

- **Q：盘口五档/十档或休市时的数据来自哪里？**
  免费公开接口在盘中提供实时/准实时报价、分时、K 线与 A 股涨跌家数；对于交易所收费的 Level-2 挂单深度或休市/断网时段，内置 Rust 引擎会自动无缝切换为高仿真推演兜底，保证看盘界面始终流畅可用。
- **Q：点击关闭 `×` 后如何彻底退出程序？**
  点击完整终端关闭 `×` 会隐藏窗口并呼出桌面悬浮胶囊；如需彻底退出，右键点击屏幕右下角系统托盘中的 ZenTick 图标，选择 **「彻底退出 ZenTick」** 即可。
- **Q：如何让悬浮胶囊只滚动我最关注的几只股票？**
  在自选股列表中点击任意股票左侧的 **图钉（Pin）** 图标设为「优先显示」，悬浮胶囊会自动优先轮播已置顶的股票，且配置会自动持久化保存。

---

## 云端自动打包与发布

项目内置 GitHub Actions 工作流（[`.github/workflows/release.yml`](.github/workflows/release.yml)），推送版本标签即可自动在云端 Windows 环境构建 Tauri v2 便携版与安装包并发布到 GitHub Releases：

```bash
git tag v2.0.1
git push origin v2.0.1
```

---

## 项目结构

```text
zentick/
├── assets/
│   ├── icon.png                 # 512x512 应用图标
│   └── logo.svg                 # 矢量 Logo
├── src-tauri/                   # Tauri v2 + Rust 原生桌面端与行情引擎
│   ├── Cargo.toml
│   ├── tauri.conf.json          # 窗口、托盘与 Windows 打包配置
│   ├── capabilities/            # Tauri v2 安全权限配置
│   ├── icons/                   # icon.ico / icon.png
│   └── src/
│       ├── lib.rs               # 置顶悬浮胶囊、60ms 鼠标追踪、系统托盘、IPC 命令
│       ├── market_service.rs    # 混合行情调度、优先股持久化与事件广播
│       ├── providers.rs         # 东方财富 / Yahoo Finance 并发抓取
│       ├── trading_session.rs   # A/港/美有效交易时段计算与过滤
│       └── simulator.rs         # 盘口 / 逐笔 / 资金流 / K 线仿真兜底引擎
├── client/                      # React 19 + Vite + Tailwind CSS + Lightweight Charts
│   └── src/
│       ├── services/            # desktopBridge（Tauri v2 IPC 与事件桥接）
│       ├── hooks/               # useMarketStream / useAppUpdater
│       └── components/          # DesktopWidget / FullTerminal / MobileTerminal / ChartPanel / ChinaOverviewChart / OrderBook / CapitalFlow
└── .github/workflows/           # CI 类型检查 + Windows/Android/iOS 自动打包发布
```

## 免责声明

本项目行情数据来源于公开接口与仿真兜底引擎，仅供个人学习、看盘辅助与技术交流使用，不构成任何投资建议。
