const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const root = __dirname;
const host = "127.0.0.1";
const port = 8765;
const apiPort = 8766;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp"
};

const pythonExe = path.join(root, ".venv", "Scripts", "python.exe");
let worker = null;
if (fs.existsSync(pythonExe)) {
  worker = spawn(pythonExe, [path.join(root, "ai_server.py")], {
    cwd: root,
    windowsHide: true,
    stdio: "inherit",
    env: { ...process.env, TRYON_WEIGHTS_DIR: path.join(root, "models") }
  });
  worker.on("error", error => console.error(`Local AI could not start: ${error.message}`));
  worker.on("exit", code => console.log(`Local AI stopped${code ? ` (code ${code})` : ""}.`));
} else {
  console.log("Local AI is not installed yet. Run Install Local AI.bat once.");
}

const server = http.createServer((request, response) => {
  let requestPath;
  try {
    requestPath = decodeURIComponent(new URL(request.url, `http://${host}:${port}`).pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  if (requestPath.startsWith("/api/")) {
    if (!worker || worker.exitCode !== null) {
      response.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ detail: "Local AI is not installed. Run Install Local AI.bat once, then restart this app." }));
      return;
    }
    const upstream = http.request({
      hostname: "127.0.0.1", port: apiPort, path: request.url, method: request.method,
      headers: { ...request.headers, host: `127.0.0.1:${apiPort}` }
    }, upstreamResponse => {
      response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    });
    upstream.on("error", error => {
      if (!response.headersSent) response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ detail: `Local AI is starting: ${error.message}` }));
    });
    request.pipe(upstream);
    return;
  }

  const requested = requestPath === "/" ? "index.html" : requestPath.replace(/^\/+/, "");
  const file = path.resolve(root, requested);
  if (file !== root && !file.startsWith(root + path.sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  fs.readFile(file, (error, contents) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(contents);
  });
});

server.on("error", error => {
  console.error(`Could not start local server: ${error.message}`);
  console.error("Close another Live Try-On window if one is already running.");
  process.exitCode = 1;
});

function shutdown() {
  if (worker && worker.exitCode === null) worker.kill();
  server.close(() => process.exit());
  setTimeout(() => process.exit(), 1500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(port, host, () => {
  const address = `http://${host}:${port}/`;
  console.log(`Live Try-On is running at ${address}`);
  console.log("Leave this window open while using the app. Press Ctrl+C to stop.");
  const { exec } = require("node:child_process");
  exec(`start "" "${address}"`);
});

