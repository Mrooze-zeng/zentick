mod default_stocks;
mod market_service;
mod models;
mod providers;
mod simulator;
mod trading_session;
mod updater;

use std::sync::Arc;
use std::time::Duration;

#[cfg(desktop)]
use std::fs;
#[cfg(desktop)]
use std::path::{Path, PathBuf};
#[cfg(desktop)]
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(desktop)]
use std::sync::Mutex;
#[cfg(desktop)]
use std::time::Instant;

#[cfg(desktop)]
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
#[cfg(desktop)]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
#[cfg(desktop)]
use tauri::{LogicalPosition, LogicalSize, PhysicalPosition, WindowEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::market_service::MarketService;
#[cfg(desktop)]
use crate::models::WidgetAnimEvent;
use crate::models::{KlineResponse, Quote, SearchResult, SnapshotPayload, StockDetailPayload};

#[cfg(desktop)]
const COLLAPSED_W: f64 = 272.0;
#[cfg(desktop)]
const COLLAPSED_H: f64 = 38.0;
#[cfg(desktop)]
const EXPANDED_W: f64 = 416.0;
#[cfg(desktop)]
const EXPANDED_H: f64 = 700.0;

#[cfg(desktop)]
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct SavedWidgetPos {
    x: f64,
    y: f64,
}

#[cfg(desktop)]
fn load_widget_pos(path: &Path) -> Option<(f64, f64)> {
    let text = fs::read_to_string(path).ok()?;
    let saved: SavedWidgetPos = serde_json::from_str(&text).ok()?;
    if saved.x.is_finite() && saved.y.is_finite() {
        Some((saved.x, saved.y))
    } else {
        None
    }
}

#[cfg(desktop)]
fn save_widget_pos(path: &Path, x: f64, y: f64) {
    if !x.is_finite() || !y.is_finite() {
        return;
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let payload = SavedWidgetPos { x, y };
    if let Ok(text) = serde_json::to_string(&payload) {
        let tmp = path.with_extension("json.tmp");
        if fs::write(&tmp, &text).is_ok() {
            if fs::rename(&tmp, path).is_err() {
                let _ = fs::write(path, &text);
                let _ = fs::remove_file(&tmp);
            }
        } else {
            let _ = fs::write(path, &text);
        }
    }
}

#[cfg(desktop)]
fn resolve_initial_widget_pos(app: &tauri::App, saved: Option<(f64, f64)>) -> (f64, f64) {
    let monitors: Vec<(f64, f64, f64, f64)> = app
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .map(|m| {
            let s = m.scale_factor();
            let wa = m.work_area();
            (
                wa.position.x as f64 / s,
                wa.position.y as f64 / s,
                wa.size.width as f64 / s,
                wa.size.height as f64 / s,
            )
        })
        .collect();

    if let Some((sx, sy)) = saved {
        // Check if saved capsule position falls on any currently connected monitor
        for &(wa_x, wa_y, wa_w, wa_h) in &monitors {
            let cx = sx + COLLAPSED_W / 2.0;
            let cy = sy + COLLAPSED_H / 2.0;
            if cx >= wa_x && cx <= wa_x + wa_w && cy >= wa_y && cy <= wa_y + wa_h {
                let clamped_x = sx.clamp(wa_x + 8.0, (wa_x + wa_w - COLLAPSED_W - 8.0).max(wa_x + 8.0));
                let clamped_y = sy.clamp(wa_y + 8.0, (wa_y + wa_h - COLLAPSED_H - 8.0).max(wa_y + 8.0));
                return (clamped_x, clamped_y);
            }
        }
    }

    // Fallback to top-right corner of primary monitor (or clamp saved pos onto primary if disconnected)
    if let Some(m) = app.primary_monitor().ok().flatten() {
        let scale = m.scale_factor();
        let wa = m.work_area();
        let wa_x = wa.position.x as f64 / scale;
        let wa_y = wa.position.y as f64 / scale;
        let wa_w = wa.size.width as f64 / scale;
        let wa_h = wa.size.height as f64 / scale;
        if let Some((sx, sy)) = saved {
            return (
                sx.clamp(wa_x + 8.0, (wa_x + wa_w - COLLAPSED_W - 8.0).max(wa_x + 8.0)),
                sy.clamp(wa_y + 8.0, (wa_y + wa_h - COLLAPSED_H - 8.0).max(wa_y + 8.0)),
            );
        }
        return (wa_x + wa_w - COLLAPSED_W - 24.0, wa_y + 24.0);
    }

    saved.unwrap_or((1000.0, 24.0))
}

#[cfg(desktop)]
struct WidgetCtrl {
    expanded: bool,
    locked: bool,
    collapsing: bool,
    origin: String,
    last_resize: Instant,
    saved_collapsed_pos: Option<(f64, f64)>,
    last_expanded_pos: Option<(f64, f64)>,
    pos_path: PathBuf,
    pos_dirty: bool,
    last_move: Instant,
}

#[cfg(desktop)]
impl WidgetCtrl {
    fn new(pos_path: PathBuf, initial_pos: (f64, f64)) -> Self {
        Self {
            expanded: false,
            locked: false,
            collapsing: false,
            origin: "top right".into(),
            last_resize: Instant::now() - Duration::from_secs(5),
            saved_collapsed_pos: Some(initial_pos),
            last_expanded_pos: None,
            pos_path,
            pos_dirty: false,
            last_move: Instant::now() - Duration::from_secs(5),
        }
    }
}

struct AppState {
    market: Arc<MarketService>,
    #[cfg(desktop)]
    widget_ctrl: Arc<Mutex<WidgetCtrl>>,
    #[cfg(desktop)]
    is_quitting: Arc<AtomicBool>,
}

#[cfg(desktop)]
fn show_widget_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("widget") {
        let was_expanded = app
            .try_state::<AppState>()
            .map(|s| s.widget_ctrl.lock().unwrap().expanded)
            .unwrap_or(false);
        if was_expanded {
            resize_widget_anchored(app, false);
            let origin = app
                .state::<AppState>()
                .widget_ctrl
                .lock()
                .unwrap()
                .origin
                .clone();
            let _ = app.emit(
                "widget://expanded-changed",
                WidgetAnimEvent {
                    expanded: false,
                    phase: "collapsed".into(),
                    origin,
                },
            );
        }
        let _ = win.show();
        let _ = win.set_always_on_top(true);
    }
}

#[cfg(desktop)]
fn show_main_window(app: &AppHandle, maximize: bool) {
    if let Some(w) = app.get_webview_window("widget") {
        let _ = w.hide();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        if maximize {
            let _ = win.maximize();
        }
        let _ = win.set_focus();
    }
}

#[cfg(desktop)]
fn resize_widget_anchored(app: &AppHandle, expanded: bool) {
    let Some(win) = app.get_webview_window("widget") else {
        return;
    };
    let state = app.state::<AppState>();
    let mut ctrl = state.widget_ctrl.lock().unwrap();
    if ctrl.expanded == expanded {
        return;
    }

    let scale = win.scale_factor().unwrap_or(1.0);
    let pos = win
        .outer_position()
        .unwrap_or(PhysicalPosition::new(0, 0));
    let cur_x = pos.x as f64 / scale;
    let cur_y = pos.y as f64 / scale;
    let (cur_w, cur_h) = if ctrl.expanded {
        (EXPANDED_W, EXPANDED_H)
    } else {
        (COLLAPSED_W, COLLAPSED_H)
    };
    let (target_w, target_h) = if expanded {
        (EXPANDED_W, EXPANDED_H)
    } else {
        (COLLAPSED_W, COLLAPSED_H)
    };

    let (wa_x, wa_y, wa_w, wa_h) = win
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let s = m.scale_factor();
            let wa = m.work_area();
            (
                wa.position.x as f64 / s,
                wa.position.y as f64 / s,
                wa.size.width as f64 / s,
                wa.size.height as f64 / s,
            )
        })
        .unwrap_or((0.0, 0.0, 1920.0, 1040.0));

    let (mut next_x, mut next_y) = if expanded {
        ctrl.saved_collapsed_pos = Some((cur_x, cur_y));
        let center_x = cur_x + cur_w / 2.0;
        let center_y = cur_y + cur_h / 2.0;
        let is_right = center_x > wa_x + wa_w / 2.0;
        let is_bottom = center_y > wa_y + wa_h / 2.0;
        ctrl.origin = format!(
            "{} {}",
            if is_bottom { "bottom" } else { "top" },
            if is_right { "right" } else { "left" }
        );
        let nx = if is_right { cur_x + cur_w - target_w } else { cur_x };
        let ny = if is_bottom { cur_y + cur_h - target_h } else { cur_y };
        (nx, ny)
    } else if let (Some((sx, sy)), Some((ex, ey))) = (ctrl.saved_collapsed_pos, ctrl.last_expanded_pos) {
        (sx + (cur_x - ex), sy + (cur_y - ey))
    } else {
        (cur_x + cur_w - target_w, cur_y)
    };

    next_x = next_x.clamp(wa_x + 8.0, (wa_x + wa_w - target_w - 8.0).max(wa_x + 8.0));
    next_y = next_y.clamp(wa_y + 8.0, (wa_y + wa_h - target_h - 8.0).max(wa_y + 8.0));

    if expanded {
        ctrl.last_expanded_pos = Some((next_x, next_y));
    } else {
        ctrl.saved_collapsed_pos = Some((next_x, next_y));
        ctrl.pos_dirty = false;
        save_widget_pos(&ctrl.pos_path, next_x, next_y);
    }
    ctrl.expanded = expanded;
    ctrl.last_resize = Instant::now();

    let _ = win.set_size(LogicalSize::new(target_w, target_h));
    let _ = win.set_position(LogicalPosition::new(next_x, next_y));
    let _ = win.set_always_on_top(true);
}

#[cfg(desktop)]
fn trigger_smooth_expand(app: &AppHandle) {
    resize_widget_anchored(app, true);
    let state = app.state::<AppState>();
    let origin = {
        let mut c = state.widget_ctrl.lock().unwrap();
        c.collapsing = false;
        c.origin.clone()
    };
    let _ = app.emit(
        "widget://expanded-changed",
        WidgetAnimEvent {
            expanded: true,
            phase: "expanded".into(),
            origin,
        },
    );
}

#[cfg(desktop)]
fn trigger_smooth_collapse(app: &AppHandle) {
    let state = app.state::<AppState>();
    let origin = {
        let mut c = state.widget_ctrl.lock().unwrap();
        if !c.expanded || c.collapsing {
            return;
        }
        c.collapsing = true;
        c.last_resize = Instant::now();
        c.origin.clone()
    };

    let _ = app.emit(
        "widget://expanded-changed",
        WidgetAnimEvent {
            expanded: true,
            phase: "collapsing".into(),
            origin: origin.clone(),
        },
    );

    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(185)).await;
        resize_widget_anchored(&handle, false);
        let st = handle.state::<AppState>();
        let orig = {
            let mut c = st.widget_ctrl.lock().unwrap();
            c.collapsing = false;
            c.origin.clone()
        };
        let _ = handle.emit(
            "widget://expanded-changed",
            WidgetAnimEvent {
                expanded: false,
                phase: "collapsed".into(),
                origin: orig,
            },
        );
    });
}

#[tauri::command]
async fn get_snapshot(state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    Ok(state.market.get_snapshot().await)
}

#[tauri::command]
async fn get_stock_detail(
    symbol: String,
    state: State<'_, AppState>,
) -> Result<Option<StockDetailPayload>, String> {
    Ok(state.market.get_stock_detail(&symbol).await)
}

#[tauri::command]
async fn get_klines(
    symbol: String,
    interval: String,
    state: State<'_, AppState>,
) -> Result<KlineResponse, String> {
    Ok(state.market.get_klines(&symbol, &interval).await)
}

#[tauri::command]
async fn search_stocks(
    query: String,
    state: State<'_, AppState>,
) -> Result<Vec<SearchResult>, String> {
    Ok(state.market.search_stocks(&query).await)
}

#[tauri::command]
async fn add_watchlist(
    stock: SearchResult,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Quote>, String> {
    let wl = state.market.add_watchlist(stock).await;
    let _ = app.emit("market://watchlist", &wl);
    Ok(wl)
}

#[tauri::command]
async fn remove_watchlist(
    symbol: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Quote>, String> {
    let wl = state.market.remove_watchlist(&symbol).await;
    let _ = app.emit("market://watchlist", &wl);
    Ok(wl)
}

#[tauri::command]
async fn toggle_pin(
    symbol: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Quote>, String> {
    let wl = state.market.toggle_pin(&symbol).await;
    let _ = app.emit("market://watchlist", &wl);
    Ok(wl)
}

#[tauri::command]
async fn set_active_symbol(symbol: String, state: State<'_, AppState>) -> Result<(), String> {
    state.market.set_active_symbol(symbol).await;
    Ok(())
}

#[tauri::command]
async fn open_widget_mode(_app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        show_widget_window(&_app);
        if let Some(m) = _app.get_webview_window("main") {
            let _ = m.hide();
        }
        return Ok(true);
    }
    #[cfg(mobile)]
    {
        Ok(false)
    }
}

#[tauri::command]
async fn open_full_mode(_app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        show_main_window(&_app, true);
        return Ok(true);
    }
    #[cfg(mobile)]
    {
        Ok(true)
    }
}

#[tauri::command]
async fn hide_to_tray(_app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        if let Some(w) = _app.get_webview_window("widget") {
            let _ = w.hide();
        }
        if let Some(m) = _app.get_webview_window("main") {
            let _ = m.hide();
        }
        return Ok(true);
    }
    #[cfg(mobile)]
    {
        Ok(false)
    }
}

#[tauri::command]
async fn toggle_always_on_top(_app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        if let Some(m) = _app.get_webview_window("main") {
            let next = !m.is_always_on_top().unwrap_or(false);
            let _ = m.set_always_on_top(next);
            return Ok(next);
        }
    }
    Ok(false)
}

#[tauri::command]
async fn get_always_on_top(_app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        return Ok(_app
            .get_webview_window("main")
            .and_then(|m| m.is_always_on_top().ok())
            .unwrap_or(false));
    }
    #[cfg(mobile)]
    {
        Ok(false)
    }
}

#[tauri::command]
async fn set_widget_expanded(_expanded: bool, _app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        if _expanded {
            trigger_smooth_expand(&_app);
        } else {
            trigger_smooth_collapse(&_app);
        }
        return Ok(_expanded);
    }
    #[cfg(mobile)]
    {
        Ok(false)
    }
}

#[tauri::command]
async fn set_widget_locked(_locked: bool, _state: State<'_, AppState>) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let mut ctrl = _state.widget_ctrl.lock().unwrap();
        ctrl.locked = _locked;
        return Ok(_locked);
    }
    #[cfg(mobile)]
    {
        Ok(false)
    }
}

#[tauri::command]
async fn check_update() -> Result<updater::UpdateInfo, String> {
    updater::fetch_latest_release().await
}

#[tauri::command]
async fn perform_update(
    download_url: Option<String>,
    asset_name: Option<String>,
    html_url: String,
    app: AppHandle,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        if let (Some(url), Some(name)) = (download_url.as_deref(), asset_name.as_deref()) {
            if name.to_lowercase().ends_with(".exe") {
                let handle = app.clone();
                let dest = updater::download_asset_to_temp(url, name, move |progress| {
                    let _ = handle.emit("update://progress", &progress);
                })
                .await?;

                let executable = std::env::current_exe()
                    .map_err(|e| format!("获取应用程序路径失败: {}", e))?;
                let helper_path = std::env::temp_dir()
                    .join(format!("zentick-updater-{}.ps1", std::process::id()));
                let helper_script = r#"
param([int]$ParentProcessId, [string]$InstallerPath, [string]$ExecutablePath)
while (Get-Process -Id $ParentProcessId -ErrorAction SilentlyContinue) {
  Start-Sleep -Milliseconds 300
}
try {
  Start-Process -FilePath $InstallerPath -ArgumentList '/S' -Wait | Out-Null
} catch {}
Start-Sleep -Milliseconds 500
try {
  Start-Process -FilePath $ExecutablePath | Out-Null
} catch {}
Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue
"#;
                tokio::fs::write(&helper_path, helper_script)
                    .await
                    .map_err(|e| format!("创建更新脚本失败: {}", e))?;

                use std::os::windows::process::CommandExt;
                std::process::Command::new("powershell.exe")
                    .args([
                        "-NoProfile",
                        "-NonInteractive",
                        "-ExecutionPolicy",
                        "Bypass",
                        "-WindowStyle",
                        "Hidden",
                        "-File",
                    ])
                    .arg(&helper_path)
                    .arg(std::process::id().to_string())
                    .arg(&dest)
                    .arg(&executable)
                    .creation_flags(0x08000000) // CREATE_NO_WINDOW
                    .spawn()
                    .map_err(|e| format!("启动后台更新程序失败: {}", e))?;

                if let Some(st) = app.try_state::<AppState>() {
                    st.is_quitting.store(true, Ordering::Relaxed);
                }
                app.exit(0);

                return Ok("installing".into());
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let (Some(url), Some(name)) = (download_url.as_deref(), asset_name.as_deref()) {
            if name.to_lowercase().ends_with(".dmg") {
                let handle = app.clone();
                let dest = updater::download_asset_to_temp(url, name, move |progress| {
                    let _ = handle.emit("update://progress", &progress);
                })
                .await?;

                std::process::Command::new("open")
                    .arg(&dest)
                    .spawn()
                    .map_err(|e| format!("打开 DMG 安装镜像失败: {}", e))?;

                return Ok("installing".into());
            }
        }
    }

    let target = download_url.unwrap_or(html_url);
    let _ = updater::open_url_in_browser(&target);
    let _ = app;
    Ok(target)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let prefs_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());
            let prefs_path = prefs_dir.join(".user-prefs.json");
            let market = Arc::new(MarketService::new(prefs_path));

            #[cfg(desktop)]
            let (start_x, start_y) = {
                let pos_path = prefs_dir.join(".widget-pos.json");
                let saved = load_widget_pos(&pos_path);
                let initial_pos = resolve_initial_widget_pos(app, saved);
                let widget_ctrl = Arc::new(Mutex::new(WidgetCtrl::new(pos_path, initial_pos)));
                let is_quitting = Arc::new(AtomicBool::new(false));
                app.manage(AppState {
                    market: market.clone(),
                    widget_ctrl,
                    is_quitting,
                });
                initial_pos
            };

            #[cfg(mobile)]
            {
                app.manage(AppState {
                    market: market.clone(),
                });
            }

            // Mobile: single full-screen main WebviewWindow
            #[cfg(mobile)]
            {
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .initialization_script("window.__ZENTICK_MODE__ = 'mobile';")
                    .build()?;
            }

            // Desktop: pre-create BOTH widget capsule and main terminal + system tray + hover polling
            #[cfg(desktop)]
            {
                let force_full = std::env::args().any(|a| a == "--full");

                let is_wsl = std::env::var("WSL_DISTRO_NAME").is_ok();
                let widget_win = WebviewWindowBuilder::new(
                    app,
                    "widget",
                    WebviewUrl::App("index.html".into()),
                )
                .title("ZenTick 灵动看盘")
                .inner_size(COLLAPSED_W, COLLAPSED_H)
                .position(start_x, start_y)
                .decorations(false)
                .transparent(!is_wsl)
                .shadow(false)
                .always_on_top(true)
                .resizable(false)
                .skip_taskbar(true)
                .visible(!force_full)
                .initialization_script("window.__ZENTICK_MODE__ = 'widget';")
                .build()?;

                let app_for_widget = app.handle().clone();
                widget_win.on_window_event(move |event| match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        let quitting = app_for_widget
                            .try_state::<AppState>()
                            .map(|s| s.is_quitting.load(Ordering::Relaxed))
                            .unwrap_or(false);
                        if !quitting {
                            api.prevent_close();
                            if let Some(w) = app_for_widget.get_webview_window("widget") {
                                let _ = w.hide();
                            }
                        }
                    }
                    WindowEvent::Moved(phys_pos) => {
                        let Some(st) = app_for_widget.try_state::<AppState>() else {
                            return;
                        };
                        let Some(w) = app_for_widget.get_webview_window("widget") else {
                            return;
                        };
                        let scale = w.scale_factor().unwrap_or(1.0);
                        let lx = phys_pos.x as f64 / scale;
                        let ly = phys_pos.y as f64 / scale;
                        let mut ctrl = st.widget_ctrl.lock().unwrap();
                        if ctrl.collapsing || ctrl.last_resize.elapsed() < Duration::from_millis(350) {
                            return;
                        }
                        if !ctrl.expanded {
                            ctrl.saved_collapsed_pos = Some((lx, ly));
                            ctrl.pos_dirty = true;
                            ctrl.last_move = Instant::now();
                        } else if let (Some((sx, sy)), Some((ex, ey))) =
                            (ctrl.saved_collapsed_pos, ctrl.last_expanded_pos)
                        {
                            let shifted = (sx + (lx - ex), sy + (ly - ey));
                            ctrl.saved_collapsed_pos = Some(shifted);
                            ctrl.last_expanded_pos = Some((lx, ly));
                            ctrl.pos_dirty = true;
                            ctrl.last_move = Instant::now();
                        }
                    }
                    _ => {}
                });

                let main_win = WebviewWindowBuilder::new(
                    app,
                    "main",
                    WebviewUrl::App("index.html".into()),
                )
                .title("ZenTick — 港美A股实时看盘终端")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1120.0, 700.0)
                .center()
                .visible(force_full)
                .initialization_script("window.__ZENTICK_MODE__ = 'full';")
                .build()?;

                let app_for_main = app.handle().clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        let quitting = app_for_main
                            .try_state::<AppState>()
                            .map(|s| s.is_quitting.load(Ordering::Relaxed))
                            .unwrap_or(false);
                        if !quitting {
                            api.prevent_close();
                            if let Some(m) = app_for_main.get_webview_window("main") {
                                let _ = m.hide();
                            }
                            show_widget_window(&app_for_main);
                        }
                    }
                });

                let open_full_i = MenuItem::with_id(app, "open_full", "打开完整看盘终端", true, None::<&str>)?;
                let show_widget_i = MenuItem::with_id(app, "show_widget", "显示悬浮胶囊", true, None::<&str>)?;
                let hide_widget_i = MenuItem::with_id(app, "hide_widget", "隐藏悬浮胶囊", true, None::<&str>)?;
                let sep = PredefinedMenuItem::separator(app)?;
                let quit_i = MenuItem::with_id(app, "quit", "彻底退出 ZenTick", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&open_full_i, &show_widget_i, &hide_widget_i, &sep, &quit_i])?;

                let mut tray_builder = TrayIconBuilder::new()
                    .menu(&menu)
                    .tooltip("ZenTick — 港美A股实时看盘（后台运行中）")
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "open_full" => {
                            show_main_window(app, true);
                        }
                        "show_widget" => {
                            show_widget_window(app);
                        }
                        "hide_widget" => {
                            if let Some(w) = app.get_webview_window("widget") {
                                let _ = w.hide();
                            }
                        }
                        "quit" => {
                            if let Some(st) = app.try_state::<AppState>() {
                                let mut ctrl = st.widget_ctrl.lock().unwrap();
                                if let Some((x, y)) = ctrl.saved_collapsed_pos {
                                    save_widget_pos(&ctrl.pos_path, x, y);
                                    ctrl.pos_dirty = false;
                                }
                                drop(ctrl);
                                st.is_quitting.store(true, Ordering::Relaxed);
                            }
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            show_main_window(tray.app_handle(), true);
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }
                let _tray = tray_builder.build(app)?;

                // Global cursor hover polling for smooth capsule expand/collapse
                // Uses adaptive sleep: 60ms when capsule is visible, 400ms when hidden to save CPU
                let handle_hover = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let mut inside_since: Option<Instant> = None;
                    let mut outside_since: Option<Instant> = None;
                    loop {
                        let Some(win) = handle_hover.get_webview_window("widget") else {
                            tokio::time::sleep(Duration::from_millis(400)).await;
                            continue;
                        };
                        if !win.is_visible().unwrap_or(false) {
                            inside_since = None;
                            outside_since = None;
                            tokio::time::sleep(Duration::from_millis(400)).await;
                            continue;
                        }
                        tokio::time::sleep(Duration::from_millis(60)).await;

                        let (expanded, locked, collapsing, last_resize, last_move) = {
                            let st = handle_hover.state::<AppState>();
                            let mut c = st.widget_ctrl.lock().unwrap();
                            if c.pos_dirty && c.last_move.elapsed() >= Duration::from_millis(400) {
                                if let Some((x, y)) = c.saved_collapsed_pos {
                                    save_widget_pos(&c.pos_path, x, y);
                                }
                                c.pos_dirty = false;
                            }
                            (c.expanded, c.locked, c.collapsing, c.last_resize, c.last_move)
                        };
                        if collapsing || last_resize.elapsed() < Duration::from_millis(320) {
                            continue;
                        }

                        let Ok(cursor) = handle_hover.cursor_position() else {
                            continue;
                        };
                        if std::env::var("WSL_DISTRO_NAME").is_ok() && cursor.x == 0.0 && cursor.y == 0.0 {
                            continue;
                        }
                        let Ok(pos) = win.outer_position() else {
                            continue;
                        };
                        let Ok(size) = win.outer_size() else {
                            continue;
                        };

                        let scale = win.scale_factor().unwrap_or(1.0);
                        let is_inside = if expanded {
                            let pad = 14.0 * scale;
                            cursor.x >= pos.x as f64 - pad
                                && cursor.x <= (pos.x as f64 + size.width as f64) + pad
                                && cursor.y >= pos.y as f64 - pad
                                && cursor.y <= (pos.y as f64 + size.height as f64) + pad
                        } else {
                            // When collapsed, ONLY hovering over the stock content area (to the right of
                            // the 34px drag handle and inside the capsule rim) triggers expansion.
                            // Hovering the left drag handle or outer rim lets the user freely drag the capsule.
                            let left_drag_zone = 34.0 * scale;
                            let rim_x = 10.0 * scale;
                            let rim_y = 6.0 * scale;
                            last_move.elapsed() >= Duration::from_millis(500)
                                && cursor.x >= pos.x as f64 + left_drag_zone
                                && cursor.x <= (pos.x as f64 + size.width as f64) - rim_x
                                && cursor.y >= pos.y as f64 + rim_y
                                && cursor.y <= (pos.y as f64 + size.height as f64) - rim_y
                        };

                        if is_inside {
                            outside_since = None;
                            if !expanded {
                                let start = inside_since.get_or_insert_with(Instant::now);
                                if start.elapsed() >= Duration::from_millis(200) {
                                    trigger_smooth_expand(&handle_hover);
                                    inside_since = None;
                                }
                            }
                        } else {
                            inside_since = None;
                            if expanded && !locked {
                                let start = outside_since.get_or_insert_with(Instant::now);
                                if start.elapsed() >= Duration::from_millis(320) {
                                    trigger_smooth_collapse(&handle_hover);
                                    outside_since = None;
                                }
                            }
                        }
                    }
                });
            }

            // Shared Background Task 1 (Desktop + Mobile): Poll live EastMoney / Yahoo quotes every 8s
            let handle_live = app.handle().clone();
            let market_live = market.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    let (quotes, ov, status) = market_live.sync_live_batch().await;
                    if !quotes.is_empty() {
                        let _ = handle_live.emit("market://quotes", &quotes);
                    }
                    if let Some(overview) = ov {
                        let _ = handle_live.emit("market://cn-overview", &overview);
                    }
                    let _ = handle_live.emit("market://status", &status);
                    tokio::time::sleep(Duration::from_secs(8)).await;
                }
            });

            // Shared Background Task 2 (Desktop + Mobile): Push live ticks / order book / capital flow every 1.2s
            // Automatically throttles when all desktop windows are hidden in tray to minimize idle CPU
            let handle_tick = app.handle().clone();
            let market_tick = market.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    #[cfg(desktop)]
                    {
                        let widget_vis = handle_tick
                            .get_webview_window("widget")
                            .and_then(|w| w.is_visible().ok())
                            .unwrap_or(false);
                        let main_vis = handle_tick
                            .get_webview_window("main")
                            .and_then(|w| w.is_visible().ok())
                            .unwrap_or(false);
                        if !widget_vis && !main_vis {
                            tokio::time::sleep(Duration::from_secs(3)).await;
                            continue;
                        }
                    }

                    tokio::time::sleep(Duration::from_millis(1200)).await;
                    let (quotes, detail, sim_ov) = market_tick.tick_step().await;
                    if !quotes.is_empty() {
                        let _ = handle_tick.emit("market://quotes", &quotes);
                    }
                    if let Some(d) = detail {
                        let _ = handle_tick.emit("market://detail", &d);
                    }
                    if let Some(ov) = sim_ov {
                        let _ = handle_tick.emit("market://cn-overview", &ov);
                    }
                }
            });

            // Shared Background Task 3 (Desktop + Mobile): Auto-check GitHub Releases on startup & every 6h
            let handle_update = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_secs(8)).await;
                loop {
                    if let Ok(info) = updater::fetch_latest_release().await {
                        if info.has_update {
                            let _ = handle_update.emit("app://update-available", &info);
                        }
                    }
                    tokio::time::sleep(Duration::from_secs(6 * 3600)).await;
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            get_stock_detail,
            get_klines,
            search_stocks,
            add_watchlist,
            remove_watchlist,
            toggle_pin,
            set_active_symbol,
            open_widget_mode,
            open_full_mode,
            hide_to_tray,
            toggle_always_on_top,
            get_always_on_top,
            set_widget_expanded,
            set_widget_locked,
            check_update,
            perform_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ZenTick");
}
