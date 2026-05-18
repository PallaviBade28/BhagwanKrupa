const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  call: (channel, ...args) => ipcRenderer.invoke(channel, ...args)
});
