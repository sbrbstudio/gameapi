// SBNsGame 启动器主进程（Electron）
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let win = null;

// 自动更新：更新源是 GitHub 仓库 sbrbstudio/gameapi 的 Releases
// （package.json 里 publish 配置决定）。手动触发下载，下载完提示重启安装。
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

let silentCheck = false; // 启动时的静默检查：没新版/出错都不打扰用户
function sendUpdateEvent(payload) {
  if (win && !win.isDestroyed())
    win.webContents.send('update:event', { ...payload, silent: silentCheck });
}

autoUpdater.on('checking-for-update', () => sendUpdateEvent({ type: 'checking' }));
autoUpdater.on('update-available', info =>
  sendUpdateEvent({ type: 'available', version: info.version, notes: info.releaseNotes || '' }));
autoUpdater.on('update-not-available', () => sendUpdateEvent({ type: 'not-available' }));
autoUpdater.on('download-progress', p =>
  sendUpdateEvent({ type: 'progress', percent: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', info =>
  sendUpdateEvent({ type: 'downloaded', version: info.version }));
autoUpdater.on('error', err =>
  sendUpdateEvent({ type: 'error', message: String(err && err.message || err) }));

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#ffffff',
    title: 'SBNsGame',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // 下载渠道等外部链接用系统浏览器打开，不在启动器里跳转
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  // 启动 3 秒后静默检查一次更新，有新版才在界面里提示
  if (app.isPackaged) {
    setTimeout(() => {
      silentCheck = true;
      autoUpdater.checkForUpdates().catch(() => {});
    }, 3000);
  }
});
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('update:check', async () => {
  silentCheck = false;
  if (!app.isPackaged) return { ok: false, reason: 'dev' };
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err && err.message || err) };
  }
});
ipcMain.handle('update:download', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err && err.message || err) };
  }
});
ipcMain.handle('update:install', () => {
  autoUpdater.quitAndInstall();
});
