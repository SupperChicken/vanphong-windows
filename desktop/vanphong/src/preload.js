const { contextBridge, ipcRenderer, webFrame } = require('electron');
let listener = null;
const toFile = o => new File([o.data], o.name, { type: o.type || '' });
contextBridge.exposeInMainWorld('__vpgNative', {
  take: () => ipcRenderer.invoke('vpg:take'),
  onFiles: cb => { listener = cb; },
});
ipcRenderer.on('vpg:files', async () => { const f = await ipcRenderer.invoke('vpg:take'); if (f && f.length && listener) listener(f); });
// Cầu nối launchQueue (API file handler của PWA mà hub/các công cụ đang dùng sẵn).
webFrame.executeJavaScript(`(function(){
  if (window.launchQueue) return;
  var N = window.__vpgNative, consumer = null;
  var mk = function(l){ return l.map(function(o){ var f = new File([o.data], o.name, {type:o.type||''}); return {getFile: function(){ return Promise.resolve(f); }}; }); };
  var push = function(l){ if (consumer && l && l.length) consumer({files: mk(l)}); };
  window.launchQueue = { setConsumer: function(cb){ consumer = cb; N.take().then(push); } };
  N.onFiles(push);
})();`);
