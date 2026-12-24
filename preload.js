// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (text) => ipcRenderer.invoke('data:save', text),
  dataPath: () => ipcRenderer.invoke('data:path'),
  backupNow: (tag) => ipcRenderer.invoke('data:backupNow', tag),
  version: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openUpdatePage: () => ipcRenderer.invoke('update:page'),
  releaseTools: () => ipcRenderer.invoke('app:releaseTools'),
  signGenKey: (pass) => ipcRenderer.invoke('sign:genkey', pass),
  signRelease: (pass) => ipcRenderer.invoke('sign:sign', pass),
  onUpdateProgress: (fn) => { ipcRenderer.removeAllListeners('update:progress'); ipcRenderer.on('update:progress', (_e, p) => fn(p)); },
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  openFile: (opts) => ipcRenderer.invoke('file:open', opts),
  openBinary: (opts) => ipcRenderer.invoke('file:openBinary', opts),
  pickDir: () => ipcRenderer.invoke('dir:pick'),
  writeToDir: (opts) => ipcRenderer.invoke('dir:write', opts),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),
  openDir: (dir) => ipcRenderer.invoke('dir:open', dir),
  openForm: (opts) => ipcRenderer.invoke('form:open', opts),
  printHtml: (html, opts) => ipcRenderer.invoke('print:html', html, opts),
  savePdf: (html, opts) => ipcRenderer.invoke('print:pdf', html, opts),
});
