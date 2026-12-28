const { app, BrowserWindow } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const http = require("http");

const PORT = 3100;
let serverProcess = null;

function serverDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app", ".next", "standalone");
  }
  return path.join(__dirname, "..", ".next", "standalone");
}

function startServer() {
  const dir = serverDir();
  const serverJs = path.join(dir, "server.js");
  serverProcess = spawn(process.execPath, [serverJs], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      POS_DATA_DIR: path.join(app.getPath("userData"), "data"),
      NODE_ENV: "production",
    },
    stdio: "inherit",
  });
  serverProcess.on("exit", (code) => {
    console.log("Server exited with code", code);
  });
}

function waitForServer(tries = 60) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      const req = http.get(`http://127.0.0.1:${PORT}/login`, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (n <= 0) return reject(new Error("Server did not start"));
        setTimeout(() => attempt(n - 1), 500);
      });
      req.setTimeout(1000, () => req.destroy());
    };
    attempt(tries);
  });
}

async function createWindow() {
  startServer();
  await waitForServer();
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true },
  });
  win.loadURL(`http://127.0.0.1:${PORT}`);
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  app.quit();
});

app.on("before-quit", () => {
  if (serverProcess) serverProcess.kill();
});
