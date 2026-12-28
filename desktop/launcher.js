// ADI Communications Studio - Windows launcher.
// Starts the bundled studio app on 127.0.0.1 (local only) and opens it in the default browser.
// No keys are stored here. Keys, if wanted, go in app/.env (optional).
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

// Packed .exe: files sit next to the exe. Run by node (Start ADI Studio.bat): files sit next to this script.
const exeDir = process.pkg ? path.dirname(process.execPath) : __dirname;
const appDir = path.join(exeDir, 'app');
const mainJs = path.join(appDir, 'index.js');
const PORT = Number(process.env.PORT || 3456);
const HOST = '127.0.0.1';

function findNode() {
  const winNode = path.join(exeDir, 'runtime', 'node.exe');
  const unixNode = path.join(exeDir, 'runtime', 'node');
  if (fs.existsSync(winNode)) return winNode;
  if (fs.existsSync(unixNode)) return unixNode;
  return 'node';
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (_) { /* the user can open the printed link */ }
}

function waitForServer(url, tries, done) {
  http.get(url, (res) => {
    res.resume();
    done(null);
  }).on('error', () => {
    if (tries <= 0) return done(new Error('Server did not start'));
    setTimeout(() => waitForServer(url, tries - 1, done), 500);
  });
}

console.log('ADI Communications Studio');
console.log('Starting the local studio. Keep this window open while you use it.');
console.log('Press Ctrl+C to stop.');

if (!fs.existsSync(mainJs)) {
  console.error('Missing app folder: ' + appDir);
  console.error('Keep ADI Studio.exe, the app folder and the runtime folder together.');
  process.exit(1);
}

const nodeExe = findNode();
const child = spawn(nodeExe, [mainJs], {
  cwd: appDir,
  env: Object.assign({}, process.env, { PORT: String(PORT), HOST: HOST }),
  stdio: 'inherit',
  windowsHide: false,
});

const url = 'http://' + HOST + ':' + PORT;
waitForServer(url + '/health', 80, (err) => {
  if (err) {
    console.error('The studio is taking too long to start. Check the messages above.');
    return;
  }
  console.log('Studio is ready: ' + url);
  console.log('Opening in your browser...');
  if (process.env.ADI_NO_OPEN !== '1') openBrowser(url);
});

child.on('exit', (code) => {
  console.log('Studio stopped (code ' + code + ').');
  process.exit(code || 0);
});
process.on('SIGINT', () => { try { child.kill(); } catch (_) {} process.exit(0); });
