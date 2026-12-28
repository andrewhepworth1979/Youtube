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
const logFile = path.join(exeDir, 'ADI-Studio.log');
const PORT = Number(process.env.PORT || 3456);
const HOST = '127.0.0.1';

function log(line) {
  const text = '[' + new Date().toISOString() + '] ' + line;
  console.log(line);
  try { fs.appendFileSync(logFile, text + '\n'); } catch (_) { /* log file is optional */ }
}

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
      spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (error) { log('Could not open the browser: ' + error.message + '. Open ' + url + ' yourself.'); }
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

log('ADI Communications Studio');
log('Starting the local studio. Keep this window open while you use it.');
log('Press Ctrl+C to stop.');

if (!fs.existsSync(mainJs)) {
  log('Missing app folder: ' + appDir);
  log('Keep ADI Studio.exe, the app folder and the runtime folder together.');
  process.exit(1);
}

const nodeExe = findNode();
log('Using Node runtime: ' + nodeExe);
const child = spawn(nodeExe, [mainJs], {
  cwd: appDir,
  env: Object.assign({}, process.env, { PORT: String(PORT), HOST: HOST }),
  stdio: 'inherit',
  windowsHide: false,
});

child.on('error', (error) => {
  log('Could not start the app: ' + error.message);
  if (process.platform === 'win32') {
    log('Check that runtime\\node.exe and the app folder are in the same folder as this program.');
  }
  process.exit(1);
});

const url = 'http://' + HOST + ':' + PORT;
waitForServer(url + '/health', 80, (err) => {
  if (err) {
    log('The studio is taking too long to start. Check the messages above.');
    return;
  }
  log('Studio is ready: ' + url);
  log('Opening in your browser...');
  if (process.env.ADI_NO_OPEN !== '1') openBrowser(url);
});

child.on('exit', (code) => {
  log('Studio stopped (code ' + code + ').');
  process.exit(code || 0);
});
process.on('SIGINT', () => { try { child.kill(); } catch (_) {} process.exit(0); });
