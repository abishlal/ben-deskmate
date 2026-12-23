// Is another app using the microphone right now, e.g. a Teams call? Shared by your Ben (main.js) and the app for
// friends (lite/main.js). Windows records which apps are using it (LastUsedTimeStop = 0); this only reads that
// record and never opens the microphone.
const { execFile } = require('child_process');
const path = require('path');

const MIC_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const SELF = path.basename(process.execPath).toLowerCase();

/** Calls done(true or false), or done(null) when Windows does not say. The pet itself does not count. */
function micInUse(done) {
  execFile('reg.exe', ['query', MIC_KEY, '/s', '/v', 'LastUsedTimeStop'], { windowsHide: true, timeout: 5000 }, (err, out) => {
    if (err || !out) { done(null); return; }
    let key = '', busy = false;
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith('HKEY_')) key = line.toLowerCase();
      else if (/LastUsedTimeStop\s+REG_QWORD\s+0x0\s*$/i.test(line) && !key.includes(SELF)) busy = true;
    }
    done(busy);
  });
}

module.exports = { micInUse };
