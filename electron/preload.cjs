const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
  getAlwaysOnTop: () => ipcRenderer.invoke('window:get-always-on-top'),
  openWidgetMode: () => ipcRenderer.invoke('widget:open'),
  openFullMode: () => ipcRenderer.invoke('widget:open-full'),
  hideToTray: () => ipcRenderer.invoke('widget:hide-to-tray'),
  setWidgetExpanded: (expanded) => ipcRenderer.invoke('widget:set-expanded', expanded),
  setWidgetLocked: (locked) => ipcRenderer.invoke('widget:set-locked', locked),
  onWidgetExpandedChanged: (callback) => {
    const handler = (_event, expanded) => callback(expanded);
    ipcRenderer.on('widget:expanded-changed', handler);
    return () => ipcRenderer.removeListener('widget:expanded-changed', handler);
  },
});
