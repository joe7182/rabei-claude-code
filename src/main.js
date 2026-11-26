'use strict';
// Rabei (ربعي) — desktop shell: a transparent always-on-top strip in the top-right corner + a tray icon.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, dialog, nativeImage, shell } = require('electron');
const path = require('path');
const { start } = require('./server');
const install = require('./install');

const WIDTH = 374;
let win = null;
let tray = null;
let srv = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// The panel sits inside the window with these margins (see #stage padding in style.css).
const PAD = { left: WIDTH - 14 - 344, right: 14, top: 12 };
let drag = null;

// Keep the panel's header reachable on whichever screen the point is on, and size the
// transparent window so it ends at the bottom of that screen.
function boundsAt(x, y) {
  const a = screen.getDisplayNearestPoint({ x: Math.round(x + WIDTH / 2), y: Math.round(y + 20) }).workArea;
  x = Math.min(Math.max(x, a.x - PAD.left), a.x + a.width - WIDTH + PAD.right);
  y = Math.min(Math.max(y, a.y - PAD.top + 4), a.y + a.height - 70);
  return { x: Math.round(x), y: Math.round(y), width: WIDTH, height: Math.max(160, a.y + a.height - Math.round(y)) };
}
function place() {
  const p = srv.prefs.pos;
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { win.setBounds(boundsAt(p.x, p.y)); return; }
  const a = screen.getPrimaryDisplay().workArea;
  win.setBounds({ x: a.x + a.width - WIDTH, y: a.y, width: WIDTH, height: a.height });
}
function resetPlace() { srv.setPref('pos', null); place(); win.showInactive(); }

function createWindow() {
  win = new BrowserWindow({
    width: WIDTH, height: 600, frame: false, transparent: true, resizable: false, movable: true,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  place();
  win.loadURL('http://127.0.0.1:' + srv.port + '/');
  win.once('ready-to-show', () => win.showInactive());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}

function menu() {
  const st = srv.state();
  const login = app.getLoginItemSettings().openAtLogin;
  return Menu.buildFromTemplate([
    { label: win.isVisible() ? 'Hide ربعي' : 'Show ربعي', click: toggle },
    { label: 'Move back to the top-right corner', click: resetPlace },
    { type: 'separator' },
    { label: st.connected ? 'Disconnect from Claude Code' : 'Connect to Claude Code', click: () => srv.act({ type: st.connected ? 'disconnect' : 'connect' }) },
    { label: 'Show Claude Code settings file', click: () => shell.showItemInFolder(install.settingsPath()) },
    { type: 'separator' },
    { label: 'Demo mode (staged agents)', type: 'checkbox', checked: st.demo, click: (i) => srv.act({ type: 'demo', on: i.checked }) },
    { label: 'Sound', type: 'checkbox', checked: st.sound, click: (i) => srv.act({ type: 'sound', on: i.checked }) },
    { label: 'Start with the computer', type: 'checkbox', checked: login, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]);
}
function toggle() { if (win.isVisible()) win.hide(); else win.showInactive(); }

app.whenReady().then(async () => {
  srv = start({ demo: process.argv.includes('--demo') });
  try { await srv.ready; }
  catch (e) {
    dialog.showErrorBox('ربعي', e.code === 'EADDRINUSE' ? 'ربعي is already running (or port ' + srv.port + ' is in use).' : 'Could not start: ' + e.message);
    quitting = true; app.quit(); return;
  }
  // Hooks live only while the widget runs: reconnect on launch, remove on quit,
  // so a closed widget never leaves Claude Code calling a server that is not there.
  if (srv.prefs.autoConnect && !srv.state().connected) await srv.act({ type: 'connect', quiet: true });
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  createWindow();

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
  tray.setToolTip('ربعي');
  tray.on('click', toggle);
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
  if (process.platform === 'darwin') tray.on('click', () => tray.popUpContextMenu(menu()));

  // An agent that needs you brings the widget back even if it was hidden.
  srv.onChange((st) => {
    if (st.sessions.some((s) => s.permission || s.question) && !win.isVisible()) win.showInactive();
  });

  ipcMain.on('huddle:interactive', (_e, on) => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!on, { forward: true }); });
  ipcMain.on('huddle:hide', () => win.hide());
  // Dragging the header moves the widget. Positions come from the OS cursor, so it tracks exactly at any display scale.
  ipcMain.on('huddle:drag', (_e, phase) => {
    if (!win || win.isDestroyed()) return;
    const c = screen.getCursorScreenPoint();
    if (phase === 'start') { const b = win.getBounds(); drag = { cx: c.x, cy: c.y, x: b.x, y: b.y, h: b.height }; return; }
    if (!drag) return;
    const b = boundsAt(drag.x + c.x - drag.cx, drag.y + c.y - drag.cy);
    if (phase === 'end') { drag = null; win.setBounds(b); srv.setPref('pos', { x: b.x, y: b.y }); }
    else win.setBounds({ x: b.x, y: b.y, width: WIDTH, height: drag.h }); // resize once, on drop
  });
  screen.on('display-metrics-changed', place);
});

app.on('second-instance', () => { if (win) win.showInactive(); });
app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  quitting = true;
  if (!srv) return;
  if (srv.prefs.autoConnect) { try { install.disconnect(srv.port); } catch { /* settings file unreadable: leave it alone */ } }
  srv.close();
});
