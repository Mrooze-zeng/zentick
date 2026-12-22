# ZenTick for VS Code

极简灵动的 **港股 · 美股 · A 股** VS Code 实时看盘扩展（零外部依赖，即装即用）。

## 界面预览

### 完整 IDE 视图（左侧活动栏 + 实时看盘侧边栏 + 底部状态栏轮播与悬停行情表）

![ZenTick for VS Code 完整界面](https://raw.githubusercontent.com/Mrooze-zeng/zentick/main/docs/screenshots/vscode-extension.png)

### 侧边栏实时看盘面板

<p align="center">
  <img src="https://raw.githubusercontent.com/Mrooze-zeng/zentick/main/docs/screenshots/vscode-sidebar.png" alt="ZenTick VS Code 侧边栏" width="320" />
</p>

## 在哪里显示 & 如何使用

1. **底部状态栏（右侧）**：每 3 秒静默轮播自选股实时价格与涨跌幅（置顶星标股优先）；鼠标悬停弹出上证/深证/创业板指与全部自选实时行情表；单击直接呼出侧边栏。
2. **左侧活动栏（Activity Bar）**：点击左侧折线图图标（`ZenTick 看盘`）展开侧边栏面板，查看 A 股 9 档涨跌分布柱状图、分时/5分/日K 走势图（含当日最高/最低价）与自选股走势缩略图。
3. **命令面板（`Ctrl + Shift + P` / `Cmd + Shift + P`）**：输入 `ZenTick` 可直接打开侧边栏、快速搜索添加港/美/A 股、切换红涨/绿涨或隐藏/显示状态栏行情。

## 核心特性
- **状态栏实时轮播与悬停卡片**：写代码时低打扰看盘，无需切窗口。
- **全市场覆盖**：港股、美股、A 股实时行情，支持星标置顶与本地持久化保存。
- **三重实时行情源自动兜底**：东方财富 → 腾讯财经（含港股专用 `hkMinute`）→ Yahoo Finance，稳定不掉线。

## 安装方式
- **VS Code Marketplace 商店安装**：在 VS Code 扩展商店搜索 **`ZenTick`**（`mrooze.zentick`），或命令行执行：
  ```bash
  code --install-extension mrooze.zentick
  ```
- **手动 VSIX 安装**：从 [GitHub Releases](https://github.com/Mrooze-zeng/zentick/releases/latest) 下载 `ZenTick-x.x.x-vscode.vsix`，在扩展面板右上角 `...` → **从 VSIX 安装...**。
