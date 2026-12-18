# ZenTick for VS Code

极简灵动的 **港股 · 美股 · A 股** VS Code 实时看盘扩展。

## 核心功能
- **状态栏实时轮播**：底部状态栏每 3 秒静默轮播自选股（优先轮播已置顶股票），鼠标悬停即可查看上证/深证/创业板指与全部自选实时行情表。
- **侧边栏实时看盘面板**：
  - 中国 A 股核心指数 + 9 档涨跌分布柱状图
  - 实时分时 / 5 分 / 日 K 走势图（含当日最高/最低价）
  - 自选股列表（港股 / 美股 / A 股分类、走势缩略图、星标置顶、一键搜索添加/移除）
  - 红涨绿跌 / 绿涨红跌一键切换，配置自动持久化
- **三重实时行情兜底**：东方财富 → 腾讯财经 → Yahoo Finance，零外部依赖，即装即用。

## 安装方式
1. 从 [ZenTick GitHub Releases](https://github.com/Mrooze-zeng/zentick/releases/latest) 下载 `ZenTick-x.x.x-vscode.vsix`
2. 在 VS Code / Cursor / Windsurf 扩展面板右上角点击 `...` → **从 VSIX 安装...**，或命令行执行：
   ```bash
   code --install-extension ZenTick-x.x.x-vscode.vsix
   ```
