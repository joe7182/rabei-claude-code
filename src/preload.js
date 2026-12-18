'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('rabei', {
  interactive: (on) => ipcRenderer.send('rabei:interactive', !!on),
  panelRect: (r) => ipcRenderer.send('rabei:panel-rect', r && typeof r === 'object' ? { x: +r.x, y: +r.y, width: +r.width, height: +r.height } : null),
  hide: () => ipcRenderer.send('rabei:hide'),
  drag: (phase) => ipcRenderer.send('rabei:drag', phase === 'start' || phase === 'end' ? phase : 'move'),
  // The full path of a file dropped or pasted on the widget (only the path: the file itself is not read).
  pathForFile: (f) => { try { return String(webUtils.getPathForFile(f) || ''); } catch { return ''; } },
  pauseKeys: (on) => ipcRenderer.send('rabei:keys-pause', !!on),
  onCommand: (fn) => ipcRenderer.on('rabei:command', (_e, c) => fn(c && typeof c === 'object' ? { type: String(c.type || ''), id: c.id ? String(c.id) : undefined } : {})),
});
