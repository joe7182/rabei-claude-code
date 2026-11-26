'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('huddle', {
  interactive: (on) => ipcRenderer.send('huddle:interactive', !!on),
  hide: () => ipcRenderer.send('huddle:hide'),
  drag: (phase) => ipcRenderer.send('huddle:drag', phase === 'start' || phase === 'end' ? phase : 'move'),
});
