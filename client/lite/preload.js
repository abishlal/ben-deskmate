// The only bridge between the pet page and the app for friends. It has just what that app needs: nothing here
// can reach the clipboard, the keyboard, Outlook or OneNote.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petShell', {
  lite: true,   // pet.js: no server, no microphone, no chat
  setIgnoreMouse: (ignore) => ipcRenderer.send('pet:ignore-mouse', !!ignore),
  // Grow the window to the whole work area of a screen while the pet is held or flying (false: back to the strip).
  lift: (on, displayId) => ipcRenderer.send('pet:lift', !!on, Number(displayId) || null),
  ready: () => ipcRenderer.send('pet:ready'),
  // In place of the server connection: the app's messages to the page, and the page's messages to the app.
  connect: (handler) => {
    ipcRenderer.on('pet:message', (_event, message) => handler(message));
    ipcRenderer.send('pet:connect');
  },
  toApp: (message) => ipcRenderer.send('pet:to-app', message),
  onCommand: (handler) => ipcRenderer.on('pet:command', (_event, name, value) => handler(name, value)),
});
