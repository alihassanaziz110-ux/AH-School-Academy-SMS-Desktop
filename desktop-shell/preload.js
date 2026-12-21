const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  printHtml: (html, title) => ipcRenderer.invoke('print-html', { html, title }),
});
