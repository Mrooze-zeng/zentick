const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const isWSL = Boolean(process.env.WSL_DISTRO_NAME);

// Avoid GPU/Vulkan initialization errors under WSLg
if (isWSL || process.env.DISABLE_GPU === '1') {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-vulkan');
}

let mainWindow = null;
let widgetWindow = null;
let tray = null;
let serverProcess = null;
let isQuitting = false;
let lastActiveMode = 'widget'; // 'widget' | 'full'

let widgetExpanded = false;
let widgetLocked = false;
let widgetOrigin = 'top right';
let hoverPollTimer = null;
let collapseAnimTimer = null;
let lastResizeAt = 0;
let savedCollapsedPos = null;
let lastExpandedPos = null;

const DEV_URL = process.env.ELECTRON_START_URL || 'http://127.0.0.1:5173';
const SERVER_HEALTH_URL = 'http://127.0.0.1:3001/api/health';

const COLLAPSED_SIZE = { width: 214, height: 38 };
const EXPANDED_SIZE = { width: 416, height: 700 };

function getAppIconPath() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');
  return fs.existsSync(iconPath) ? iconPath : null;
}

function createTrayIcon() {
  const iconPath = getAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 16, height: 16 });
    }
  }

  // Fallback programmatic 16x16 BGRA bitmap
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    buf[idx] = b;
    buf[idx + 1] = g;
    buf[idx + 2] = r;
    buf[idx + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded square mask
      const corner =
        (x < 2 && y < 2) ||
        (x >= size - 2 && y < 2) ||
        (x < 2 && y >= size - 2) ||
        (x >= size - 2 && y >= size - 2);
      if (corner) {
        setPixel(x, y, 0, 0, 0, 0);
      } else if (x === 0 || x === size - 1 || y === 0 || y === size - 1) {
        setPixel(x, y, 56, 189, 248, 255); // sky-400 border
      } else {
        setPixel(x, y, 15, 23, 42, 255); // slate-900 fill
      }
    }
  }

  // Draw bright upward pulse/trend line
  const pts = [
    [3, 11], [4, 10], [5, 9], [6, 8],
    [7, 9], [8, 10],
    [9, 8], [10, 7], [11, 6], [12, 5], [12, 6], [11, 5],
  ];
  for (const [x, y] of pts) {
    setPixel(x, y, 56, 189, 248, 255);
    setPixel(x, y - 1, 125, 211, 252, 255);
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function setupTray() {
  if (tray) return;
  tray = new Tray(createTrayIcon());
  tray.setToolTip('ZenTick — 港美A股实时看盘（后台运行中）');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '打开完整看盘终端',
      click: () => {
        void createMainWindow(true);
      },
    },
    {
      label: '显示悬浮胶囊',
      click: () => {
        void createWidgetWindow();
      },
    },
    {
      label: '隐藏悬浮胶囊',
      click: () => {
        if (widgetWindow && !widgetWindow.isDestroyed()) {
          widgetWindow.hide();
          stopHoverPolling();
        }
      },
    },
    { type: 'separator' },
    {
      label: '彻底退出 ZenTick',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  // Left-click tray icon opens/maximizes the full terminal without hiding the floating capsule
  tray.on('click', () => {
    void createMainWindow(true);
  });
}

function hideAllWindows() {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.hide();
    stopHoverPolling();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
}

function checkUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureBackendRunning() {
  const alreadyUp = await checkUrl(SERVER_HEALTH_URL);
  if (alreadyUp) return;

  const serverDir = app.isPackaged
    ? path.join(process.resourcesPath, 'server')
    : path.join(__dirname, '..', 'server');
  const serverEntry = path.join(serverDir, 'dist', 'index.js');

  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: serverDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      USER_DATA_DIR: app.getPath('userData'),
    },
    stdio: 'inherit',
  });

  for (let i = 0; i < 40; i++) {
    if (await checkUrl(SERVER_HEALTH_URL)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function loadAppUrl(win, mode) {
  if (!app.isPackaged) {
    const devServerUp = await checkUrl(DEV_URL);
    if (devServerUp) {
      const url = mode === 'widget' ? `${DEV_URL}/?mode=widget` : DEV_URL;
      await win.loadURL(url);
      return;
    }
  }
  const indexHtml = path.join(__dirname, '..', 'client', 'dist', 'index.html');
  await win.loadFile(indexHtml, mode === 'widget' ? { query: { mode: 'widget' } } : undefined);
}

function hideWidgetWindow() {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.hide();
    stopHoverPolling();
  }
}

async function createMainWindow(shouldMaximize = false) {
  lastActiveMode = 'full';
  hideWidgetWindow();

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    if (shouldMaximize) mainWindow.maximize();
    mainWindow.focus();
    return;
  }

  await ensureBackendRunning();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    title: 'ZenTick — 港美A股实时看盘终端',
    icon: getAppIconPath() || undefined,
    backgroundColor: '#0b0e14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await loadAppUrl(mainWindow, 'full');
  if (shouldMaximize) {
    mainWindow.maximize();
  }

  // Close button hides the full terminal to background and shows the floating capsule
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      void createWidgetWindow();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function createWidgetWindow() {
  lastActiveMode = 'widget';
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.show();
    widgetWindow.setAlwaysOnTop(true, 'screen-saver');
    startHoverPolling();
    return;
  }

  await ensureBackendRunning();

  const primary = screen.getPrimaryDisplay().workArea;
  const startX = primary.x + primary.width - COLLAPSED_SIZE.width - 24;
  const startY = primary.y + 24;

  widgetExpanded = false;
  widgetWindow = new BrowserWindow({
    width: COLLAPSED_SIZE.width,
    height: COLLAPSED_SIZE.height,
    x: startX,
    y: startY,
    frame: false,
    transparent: !isWSL,
    backgroundColor: isWSL ? '#0f1522' : '#00000000',
    alwaysOnTop: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: isWSL,
    skipTaskbar: true,
    show: false,
    title: 'ZenTick 灵动看盘',
    icon: getAppIconPath() || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  widgetWindow.setAlwaysOnTop(true, 'screen-saver');
  widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  await loadAppUrl(widgetWindow, 'widget');
  widgetWindow.show();
  widgetWindow.focus();

  // Close hides to tray instead of quitting
  widgetWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      widgetWindow.hide();
      stopHoverPolling();
    }
  });

  widgetWindow.on('closed', () => {
    stopHoverPolling();
    widgetWindow = null;
    widgetExpanded = false;
    widgetLocked = false;
    savedCollapsedPos = null;
    lastExpandedPos = null;
  });

  startHoverPolling();
}

function stopHoverPolling() {
  if (hoverPollTimer) {
    clearInterval(hoverPollTimer);
    hoverPollTimer = null;
  }
  if (collapseAnimTimer) {
    clearTimeout(collapseAnimTimer);
    collapseAnimTimer = null;
  }
}

function sendWidgetState(expanded, phase) {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  widgetWindow.webContents.send('widget:expanded-changed', {
    expanded,
    phase,
    origin: widgetOrigin,
  });
}

function triggerSmoothExpand() {
  if (collapseAnimTimer) {
    clearTimeout(collapseAnimTimer);
    collapseAnimTimer = null;
  }
  resizeWidgetAnchored(true);
  sendWidgetState(true, 'expanded');
}

function triggerSmoothCollapse() {
  if (!widgetExpanded || collapseAnimTimer) return;
  lastResizeAt = Date.now();
  sendWidgetState(true, 'collapsing');
  collapseAnimTimer = setTimeout(() => {
    collapseAnimTimer = null;
    resizeWidgetAnchored(false);
    sendWidgetState(false, 'collapsed');
  }, 185);
}

function startHoverPolling() {
  stopHoverPolling();
  let insideSince = null;
  let outsideSince = null;

  hoverPollTimer = setInterval(() => {
    if (!widgetWindow || widgetWindow.isDestroyed() || !widgetWindow.isVisible()) {
      return;
    }

    const now = Date.now();
    // Ignore transient jitter right after a resize or while collapsing
    if (now - lastResizeAt < 320 || collapseAnimTimer) return;

    const pt = screen.getCursorScreenPoint();
    const b = widgetWindow.getBounds();
    if (isWSL && pt.x === 0 && pt.y === 0) return;

    const pad = widgetExpanded ? 14 : 4;
    const isInside =
      pt.x >= b.x - pad &&
      pt.x <= b.x + b.width + pad &&
      pt.y >= b.y - pad &&
      pt.y <= b.y + b.height + pad;

    if (isInside) {
      outsideSince = null;
      if (!widgetExpanded) {
        if (insideSince === null) insideSince = now;
        if (now - insideSince >= 200) {
          triggerSmoothExpand();
          insideSince = null;
        }
      }
    } else {
      insideSince = null;
      if (widgetExpanded && !widgetLocked) {
        if (outsideSince === null) outsideSince = now;
        if (now - outsideSince >= 320) {
          triggerSmoothCollapse();
          outsideSince = null;
        }
      }
    }
  }, 60);
}

function resizeWidgetAnchored(expanded) {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  if (widgetExpanded === expanded) return;
  widgetExpanded = expanded;
  lastResizeAt = Date.now();

  const target = expanded ? EXPANDED_SIZE : COLLAPSED_SIZE;
  const bounds = widgetWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const work = display.workArea;

  let nextX;
  let nextY;

  if (expanded) {
    savedCollapsedPos = { x: bounds.x, y: bounds.y };

    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    const isRightHalf = centerX > work.x + work.width / 2;
    const isBottomHalf = centerY > work.y + work.height / 2;
    widgetOrigin = `${isBottomHalf ? 'bottom' : 'top'} ${isRightHalf ? 'right' : 'left'}`;

    nextX = isRightHalf ? bounds.x + bounds.width - target.width : bounds.x;
    nextY = isBottomHalf ? bounds.y + bounds.height - target.height : bounds.y;

    nextX = Math.max(work.x + 8, Math.min(nextX, work.x + work.width - target.width - 8));
    nextY = Math.max(work.y + 8, Math.min(nextY, work.y + work.height - target.height - 8));
    lastExpandedPos = { x: Math.round(nextX), y: Math.round(nextY) };
  } else {
    if (savedCollapsedPos && lastExpandedPos) {
      const dx = bounds.x - lastExpandedPos.x;
      const dy = bounds.y - lastExpandedPos.y;
      nextX = savedCollapsedPos.x + dx;
      nextY = savedCollapsedPos.y + dy;
    } else {
      nextX = bounds.x + bounds.width - target.width;
      nextY = bounds.y;
    }
    nextX = Math.max(work.x + 8, Math.min(nextX, work.x + work.width - target.width - 8));
    nextY = Math.max(work.y + 8, Math.min(nextY, work.y + work.height - target.height - 8));
  }

  widgetWindow.setBounds(
    {
      x: Math.round(nextX),
      y: Math.round(nextY),
      width: target.width,
      height: target.height,
    },
    false
  );
  widgetWindow.setAlwaysOnTop(true, 'screen-saver');
}

ipcMain.handle('window:toggle-always-on-top', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isAlwaysOnTop();
  mainWindow.setAlwaysOnTop(next);
  return next;
});

ipcMain.handle('window:get-always-on-top', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isAlwaysOnTop();
});

ipcMain.handle('widget:open', async () => {
  await createWidgetWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
  return true;
});

ipcMain.handle('widget:open-full', async () => {
  await createMainWindow(true);
  return true;
});

ipcMain.handle('widget:hide-to-tray', () => {
  hideAllWindows();
  return true;
});

ipcMain.handle('widget:set-expanded', (_event, expanded) => {
  if (expanded) {
    triggerSmoothExpand();
  } else {
    triggerSmoothCollapse();
  }
  return widgetExpanded;
});

ipcMain.handle('widget:set-locked', (_event, locked) => {
  widgetLocked = Boolean(locked);
  return widgetLocked;
});

app.whenReady().then(() => {
  setupTray();

  const forceFull = process.argv.includes('--full');
  const startInWidget =
    !forceFull &&
    (app.isPackaged || process.argv.includes('--widget') || process.env.START_WIDGET === '1');
  if (startInWidget) {
    void createWidgetWindow();
  } else {
    void createMainWindow();
  }

  app.on('activate', () => {
    if (lastActiveMode === 'full') {
      void createMainWindow();
    } else {
      void createWidgetWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  stopHoverPolling();
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});

// Keep running in background tray even when all windows are hidden/closed
app.on('window-all-closed', (event) => {
  if (!isQuitting) {
    event.preventDefault();
  }
});
