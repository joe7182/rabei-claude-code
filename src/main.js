'use strict';
// Rabei (ربعي) — desktop shell: a transparent always-on-top strip in the top-right corner + a tray icon.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, dialog, nativeImage, shell, globalShortcut } = require('electron');
const path = require('path');
const { migrate } = require('./datadir');
const { cleanRect, hoverPoll } = require('./hover');
const { start, defaultPort, portFree } = require('./server');
const install = require('./install');
const shortcuts = require('./shortcuts');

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
let panelRect = null; // where the panel sits in the window, as the page last reported it
let hover = null;

// Keep the panel's header reachable on whichever screen the point is on, and size the
// transparent window so it ends at the bottom of that screen.
function boundsAt(x, y) {
  const a = screen.getDisplayNearestPoint({ x: Math.round(x + WIDTH / 2), y: Math.round(y + 20) }).workArea;
  x = Math.min(Math.max(x, a.x - PAD.left), a.x + a.width - WIDTH + PAD.right);
  y = Math.min(Math.max(y, a.y - PAD.top + 4), a.y + a.height - 70);
  return { x: Math.round(x), y: Math.round(y), width: WIDTH, height: Math.max(160, a.y + a.height - Math.round(y)) };
}
function place() {
  if (srv.prefs.island) { // the pill hangs from the top edge, centred
    const a = screen.getPrimaryDisplay().workArea;
    win.setBounds({ x: a.x + Math.round((a.width - WIDTH) / 2), y: a.y, width: WIDTH, height: a.height });
    return;
  }
  const p = srv.prefs.pos;
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { win.setBounds(boundsAt(p.x, p.y)); return; }
  const a = screen.getPrimaryDisplay().workArea;
  win.setBounds({ x: a.x + a.width - WIDTH, y: a.y, width: WIDTH, height: a.height });
}
function resetPlace() { srv.setPref('pos', null); if (srv.prefs.island) srv.act({ type: 'island', on: false }); place(); win.showInactive(); }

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
  // Saving the weekly recap image: Windows' own Save dialog, opened in Pictures with a readable title.
  win.webContents.session.on('will-download', (_e, item) => {
    if (!/^blob:http:\/\/127\.0\.0\.1:/.test(item.getURL())) return;
    const ar = srv.state().lang === 'ar';
    item.setSaveDialogOptions({ title: ar ? 'حفظ ملخّص الأسبوع' : 'Save the weekly recap', defaultPath: path.join(app.getPath('pictures'), item.getFilename()), filters: [{ name: 'PNG', extensions: ['png'] }] });
  });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}

function menu() {
  const st = srv.state();
  const login = app.getLoginItemSettings().openAtLogin;
  const L = (en, ar) => (st.lang === 'ar' ? ar : en);
  return Menu.buildFromTemplate([
    { label: win.isVisible() ? L('Hide ربعي', 'إخفاء ربعي') : L('Show ربعي', 'إظهار ربعي'), click: toggle },
    { label: L('Character', 'الشخصية'), submenu: [['tamra', 'Tamra · تمرة'], ['falcon', 'Falcon · صقّور'], ['dallah', 'Dallah · دلّة'], ['cat', 'Sand cat · قطّ الرمال'], ['camel', 'Camel · جمل'], ['istikan', 'Istikan · استكان'], ['ayn', 'Ayn · عين'], ['robot', 'Robot · ربعي بوت']].map(([id, label]) => ({ label, type: 'radio', checked: (st.character || 'tamra') === id, click: () => srv.act({ type: 'character', id }) })) },
    { label: 'العربية · Arabic interface', type: 'checkbox', checked: st.lang === 'ar', click: (i) => srv.act({ type: 'lang', lang: i.checked ? 'ar' : 'en' }) },
    { label: L('Plan usage (adds a status line to Claude Code)', 'استخدام الخطة (يضيف سطر حالة إلى Claude Code)'), type: 'checkbox', checked: !!(st.usage && st.usage.on), click: (i) => srv.act({ type: 'usage', on: i.checked }) },
    { label: L('Pill at the top of the screen', 'شريط أعلى الشاشة'), type: 'checkbox', checked: st.island, click: (i) => srv.act({ type: 'island', on: i.checked }) },
    { label: L('Move back to the top-right corner', 'إعادته إلى الزاوية العليا'), click: resetPlace },
    { label: L('Keyboard shortcuts…', 'اختصارات لوحة المفاتيح…'), click: () => command({ type: 'keys' }, true) },
    { type: 'separator' },
    { label: st.connected ? L('Disconnect from Claude Code', 'فصل الربط مع Claude Code') : L('Connect to Claude Code', 'الربط مع Claude Code'), click: () => srv.act({ type: st.connected ? 'disconnect' : 'connect' }) },
    { label: L('Show Claude Code settings file', 'إظهار ملف إعدادات Claude Code'), click: () => shell.showItemInFolder(install.settingsPath()) },
    // Other agents: off until chosen here; each edits only that agent's own hooks file (docs/agents.md).
    { label: L('Read posts on this computer', 'قراءة المنشورات على هذا الحاسوب'), type: 'checkbox', checked: !!(st.reader && st.reader.on), click: (i) => srv.act({ type: 'reader', on: i.checked }) },
    { label: L('Other agents', 'وكلاء آخرون'), submenu: [
      ['codex', L('Codex — approvals from ربعي', 'Codex — الموافقات من ربعي')],
      ['gemini', L('Gemini CLI — watch only', 'Gemini CLI — للمتابعة فقط')],
      ['cursor', L('Cursor — watch only', 'Cursor — للمتابعة فقط')],
    ].map(([name, label]) => ({ label, type: 'checkbox', checked: !!(st.agents && st.agents[name] && st.agents[name].connected), click: (i) => srv.act({ type: 'agent-connect', name, on: i.checked }) })) },
    { type: 'separator' },
    { label: L('Demo mode (staged agents)', 'وضع العرض التجريبي'), type: 'checkbox', checked: st.demo, click: (i) => srv.act({ type: 'demo', on: i.checked }) },
    { label: L('Sound', 'الصوت'), type: 'checkbox', checked: st.sound, click: (i) => srv.act({ type: 'sound', on: i.checked }) },
    { label: L('Sound volume', 'مستوى الصوت'), submenu: [20, 40, 60, 80, 100].map((v) => ({ label: v + '%', type: 'checkbox', checked: !!st.sounds && st.sounds.volume === v, click: () => srv.act({ type: 'sound-volume', volume: v }) })) },
    { label: L('Sounds…', 'الأصوات…'), click: () => command({ type: 'sounds' }) },
    { label: L('Start with the computer', 'التشغيل مع بدء الحاسوب'), type: 'checkbox', checked: login, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: L('Quit', 'إنهاء'), click: () => { quitting = true; app.quit(); } },
  ]);
}
function toggle() { if (win.isVisible()) win.hide(); else win.showInactive(); }
// Ask the widget page to do something (open a view, New task…). `focus` gives it the keyboard.
function command(c, focus) {
  if (!win || win.isDestroyed()) return;
  if (focus) { // Windows may refuse the first request to come to the front; ask once more
    const front = () => { win.show(); win.focus(); win.webContents.focus(); };
    front(); if (!win.isFocused()) setTimeout(front, 120);
  } else if (!win.isVisible()) win.showInactive();
  win.webContents.send('rabei:command', c);
}

// Global shortcuts. Every press shows something: an action that cannot be done says why in a toast.
const keyActions = {
  toggle,
  expand: () => { if (!win.isVisible()) win.showInactive(); srv.act({ type: 'fold', on: false }); },
  jump: () => {
    const s = srv.state().sessions.find((x) => x.permission || x.question);
    if (!s) { srv.say('No agent is waiting for you'); if (!win.isVisible()) win.showInactive(); return; }
    command({ type: 'open', id: s.id });
    if (!s.demo && s.canJump) srv.act({ type: 'focus', id: s.id }); // its terminal, when its window is known
  },
  allow: () => { if (!win.isVisible()) win.showInactive(); srv.act({ type: 'keyboard-allow' }); },
  newTask: () => command({ type: 'compose' }, true),
};
let keysApplied = '';
let keysPaused = false;
function applyKeys(force) {
  const cfg = srv.state().shortcuts.keys; const k = JSON.stringify(cfg);
  if (!force && k === keysApplied) return;
  keysApplied = k;
  if (keysPaused) return;
  srv.setShortcutStatus(shortcuts.apply(globalShortcut, cfg, keyActions));
}

app.whenReady().then(async () => {
  // A data folder from an older version moves to ~/.rabei before anything reads it, but only when no other copy
  // is running: moving it from under a running one would split the data.
  const moved = (await portFree(defaultPort())) ? migrate() : {};
  srv = start({ demo: process.argv.includes('--demo'), notice: moved.notice || '' });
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

  applyKeys(true);
  // An agent that needs you brings the widget back even if it was hidden.
  let wasIsland = srv.prefs.island;
  srv.onChange((st) => {
    applyKeys(false);
    if (st.island !== wasIsland) { wasIsland = st.island; place(); }
    if (st.sessions.some((s) => s.permission || s.question) && !win.isVisible()) win.showInactive();
  });

  ipcMain.on('rabei:interactive', (_e, on) => { if (win && !win.isDestroyed()) { win.setIgnoreMouseEvents(!on, { forward: true }); if (hover) hover.seen(on); } });
  // A file dragged from another app sends no mousemove, so the page alone cannot catch it (see hover.js).
  ipcMain.on('rabei:panel-rect', (_e, r) => { panelRect = cleanRect(r); });
  hover = hoverPoll({
    cursor: () => screen.getCursorScreenPoint(),
    bounds: () => win.getContentBounds(),
    rect: () => (win.isVisible() ? panelRect : null),
    busy: () => !!drag || !win || win.isDestroyed(),
    set: (on) => win.setIgnoreMouseEvents(!on, { forward: true }),
  });
  ipcMain.on('rabei:hide', () => win.hide());
  // While the Shortcuts view records new keys, the current ones are let go so pressing them is captured, not run.
  ipcMain.on('rabei:keys-pause', (_e, on) => {
    keysPaused = !!on;
    if (keysPaused) { globalShortcut.unregisterAll(); srv.setShortcutStatus(null); if (win && !win.isDestroyed()) win.focus(); } else applyKeys(true);
  });
  // Dragging the header moves the widget. Positions come from the OS cursor, so it tracks exactly at any display scale.
  ipcMain.on('rabei:drag', (_e, phase) => {
    if (!win || win.isDestroyed() || srv.prefs.island) return; // the pill stays docked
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
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch { /* not ready */ } });
app.on('before-quit', () => {
  quitting = true;
  if (!srv) return;
  if (srv.prefs.autoConnect) { try { install.disconnect(srv.port); } catch { /* settings file unreadable: leave it alone */ } }
  srv.close();
});
