const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    title: 'A.H. School & Academy (Kacha Khuh Campus)',
    icon: path.join(__dirname, 'assets/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, 'app-dist/index.html'));
  } else {
    win.loadURL(devUrl);
  }
}

ipcMain.handle('print-html', async (_event, { html, title }) => {
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const tmpHtml = path.join(os.tmpdir(), `ah-sms-print-${Date.now()}.html`);
  const safeName = String(title || 'document').replace(/[^a-z0-9_-]/gi, '_');
  const tmpPdf = path.join(os.tmpdir(), `${safeName}-${Date.now()}.pdf`);

  fs.writeFileSync(tmpHtml, html, 'utf8');
  await printWin.loadFile(tmpHtml);
  await new Promise((r) => setTimeout(r, 350));

  const pdfBuffer = await printWin.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: { top: 0.35, bottom: 0.35, left: 0.35, right: 0.35 },
  });

  fs.writeFileSync(tmpPdf, pdfBuffer);
  printWin.destroy();
  try { fs.unlinkSync(tmpHtml); } catch {}

  await shell.openPath(tmpPdf);
  return tmpPdf;
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
