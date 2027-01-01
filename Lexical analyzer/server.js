const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const root = __dirname;
const buildDir = path.join(root, "build");
const lexer = {
  name: "lexer",
  path: path.join(buildDir, "lexer.exe"),
  sources: ["main.cpp", "lexer.cpp"],
  headers: ["lexer.h", "token.h", "json.h"],
};
const parser = {
  name: "parser",
  path: path.join(buildDir, "parser.exe"),
  sources: ["parser_main.cpp", "parser.cpp", "tables.cpp", "grammar.cpp", "lexer.cpp"],
  headers: ["parser.h", "tables.h", "grammar.h", "lexer.h", "token.h", "json.h"],
};
const maxRequestBytes = 1024 * 1024;
const port = Number(process.env.PORT || 4173);
const staticFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/animation.js": ["animation.js", "text/javascript; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/dfa.js": ["dfa.js", "text/javascript; charset=utf-8"],
  "/phases.js": ["phases.js", "text/javascript; charset=utf-8"],
  "/rosette.js": ["rosette.js", "text/javascript; charset=utf-8"],
  "/scenes.js": ["scenes.js", "text/javascript; charset=utf-8"],
  "/syntax.js": ["syntax.js", "text/javascript; charset=utf-8"],
  "/tree.js": ["tree.js", "text/javascript; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/vendor/motion.js": ["vendor/motion.js", "text/javascript; charset=utf-8"],
  "/vendor/three.js": ["vendor/three.js", "text/javascript; charset=utf-8"],
  "/fonts/spline-sans.woff2": ["fonts/spline-sans.woff2", "font/woff2"],
  "/fonts/spline-sans-mono.woff2": ["fonts/spline-sans-mono.woff2", "font/woff2"],
  "/fonts/noto-nastaliq-urdu.woff2": ["fonts/noto-nastaliq-urdu.woff2", "font/woff2"],
};

function mingwBinDirectory() {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return null;
  const packagesDir = path.join(
    process.env.LOCALAPPDATA,
    "Microsoft",
    "WinGet",
    "Packages",
  );
  try {
    for (const name of fs.readdirSync(packagesDir)) {
      if (!name.startsWith("BrechtSanders.WinLibs.")) continue;
      const binDir = path.join(packagesDir, name, "mingw64", "bin");
      if (fs.existsSync(path.join(binDir, "g++.exe"))) return binDir;
    }
  } catch {
    return null;
  }
  return null;
}

function compilerCandidates() {
  const candidates = [];
  if (process.env.CXX) candidates.push(process.env.CXX);
  candidates.push("g++");

  const mingwBin = mingwBinDirectory();
  if (mingwBin) candidates.push(path.join(mingwBin, "g++.exe"));

  return [...new Set(candidates)];
}

function buildIfNeeded(program) {
  const newestSource = Math.max(
    ...[...program.sources, ...program.headers].map(
      (file) => fs.statSync(path.join(root, file)).mtimeMs,
    ),
  );

  try {
    if (fs.statSync(program.path).mtimeMs >= newestSource) return;
  } catch {
    // Build the executable when it is missing.
  }

  fs.mkdirSync(buildDir, { recursive: true });
  let lastError = "";
  for (const compiler of compilerCandidates()) {
    const result = spawnSync(
      compiler,
      [
        "-std=c++17",
        "-O1",
        "-Wall",
        "-Wextra",
        "-pedantic",
        "-I.",
        "-o",
        program.path,
        ...program.sources,
      ],
      { cwd: root, encoding: "utf8", windowsHide: true },
    );
    if (!result.error && result.status === 0) return;
    lastError = result.error
      ? result.error.message
      : (result.stderr || "Compiler exited unsuccessfully").trim();
  }

  throw new Error(`Could not build the FayZul ${program.name}. ${lastError}`);
}

function sendJson(response, status, value) {
  sendJsonText(response, status, JSON.stringify(value));
}

function sendJsonText(response, status, text) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(text);
}

// Runs a program and resolves with the JSON text it prints.
function run(program, mode, input) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    const mingwBin = mingwBinDirectory();
    if (mingwBin) {
      env.PATH = [mingwBin, env.PATH || ""]
        .filter(Boolean)
        .join(path.delimiter);
    }
    const child = spawn(program.path, [mode], {
      cwd: root,
      env,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, 10000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`The ${program.name} took too long to read the source.`));
        return;
      }
      if (code !== 0) {
        reject(
          new Error(
            stderr.trim() ||
              `The ${program.name} failed with exit code ${String(code)}.`,
          ),
        );
        return;
      }
      resolve(stdout);
    });
    // A program that stops early closes its input; its exit code says why.
    child.stdin.on("error", () => {});
    child.stdin.end(input, "utf8");
  });
}

// Sends the source in the request to a program, and its answer back.
function handleSource(program, request, response) {
  let size = 0;
  const chunks = [];
  let tooLarge = false;

  request.on("data", (chunk) => {
    size += chunk.length;
    if (size > maxRequestBytes) {
      tooLarge = true;
      return;
    }
    chunks.push(chunk);
  });

  request.on("end", async () => {
    if (tooLarge) {
      sendJson(response, 413, { error: "Source is larger than 1 MB." });
      return;
    }

    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      sendJson(response, 400, { error: "Request body must be valid JSON." });
      return;
    }

    if (!payload || typeof payload.source !== "string") {
      sendJson(response, 400, { error: "Request must include source text." });
      return;
    }

    try {
      sendJsonText(response, 200, await run(program, "--json", payload.source));
    } catch (error) {
      const message = error instanceof Error ? error.message : `The ${program.name} failed.`;
      sendJson(response, message.startsWith("[Lexer Error]") ? 422 : 500, {
        error: message,
      });
    }
  });
}

// The parsing tables depend only on the grammar, so they are built once.
const tableModes = { "/api/tables": "--tables", "/api/class-example": "--class" };
const tableTexts = {};

async function handleTables(pathname, response) {
  try {
    tableTexts[pathname] ??= await run(parser, tableModes[pathname], "");
    sendJsonText(response, 200, tableTexts[pathname]);
  } catch (error) {
    sendJson(response, 500, { error: error.message });
  }
}

function serveStatic(request, response, pathname) {
  if (request.method !== "GET" || !staticFiles[pathname]) {
    sendJson(response, 404, { error: "Not found." });
    return;
  }

  const [file, contentType] = staticFiles[pathname];
  fs.readFile(path.join(root, "web", file), (error, content) => {
    if (error) {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Could not load the web interface.");
      return;
    }
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
  });
}

try {
  buildIfNeeded(lexer);
  buildIfNeeded(parser);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
  return;
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  if (url.pathname === "/api/tokenize" && request.method === "POST") {
    handleSource(lexer, request, response);
    return;
  }
  if (url.pathname === "/api/parse" && request.method === "POST") {
    handleSource(parser, request, response);
    return;
  }
  if (tableModes[url.pathname] && request.method === "GET") {
    handleTables(url.pathname, response);
    return;
  }
  serveStatic(request, response, url.pathname);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`FayZul Compiler is running at http://127.0.0.1:${port}`);
  console.log("Press Ctrl+C to stop the server.");
});
