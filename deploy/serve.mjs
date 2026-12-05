// 배포용 진입점: 주소 하나로 화면(dist/)과 API(/api/*)를 함께 내보낸다.
// - 화면: `npm run build`로 만든 dist/ 를 정적 파일로 제공 (없는 경로는 index.html)
// - API: server/index.ts(에이전트 A의 Express 서버)를 내부 포트에서 띄우고 /api/* 를 그쪽으로 넘긴다
// server/ 코드를 고치지 않기 위해 이렇게 분리했다. Node 기본 모듈만 쓴다.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const PUBLIC_PORT = Number(process.env.PORT) || 8080;
const API_PORT = Number(process.env.API_PORT) || 3001;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// 1) API 서버 시작 (server/index.ts 가 있을 때만)
let api = null;
if (fs.existsSync(path.join(ROOT, "server", "index.ts"))) {
  api = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(API_PORT) },
    stdio: "inherit",
  });
  api.on("exit", (code) => {
    console.error(`[deploy] API 서버가 종료됨 (code ${code})`);
    process.exit(code ?? 1);
  });
} else {
  console.warn("[deploy] server/index.ts 없음: 화면만 제공한다 (mock 모드 빌드에서만 정상 동작)");
}

// 2) /api/* 프록시
function proxy(req, res) {
  const upstream = http.request(
    { host: "127.0.0.1", port: API_PORT, path: req.url, method: req.method, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: { code: "INTERNAL", message: "서버가 아직 준비되지 않았습니다. 잠시 후 다시 시도해 주세요." } }));
  });
  req.pipe(upstream);
}

// 3) 정적 파일 (SPA 대체 경로 포함)
function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.normalize(path.join(DIST, urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(DIST, "index.html");
  }
  if (!fs.existsSync(file)) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("dist/ 가 없습니다. npm run build 를 먼저 실행하세요.");
    return;
  }
  const ext = path.extname(file);
  const cache = ext === ".html" ? "no-cache" : "public, max-age=31536000, immutable";
  res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream", "cache-control": cache });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    if (req.url === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    if (req.url?.startsWith("/api/")) {
      proxy(req, res);
      return;
    }
    serveStatic(req, res);
  })
  .listen(PUBLIC_PORT, () => {
    console.log(`[deploy] PathGuard on http://localhost:${PUBLIC_PORT} (API → 127.0.0.1:${API_PORT})`);
  });

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    api?.kill(sig);
    process.exit(0);
  });
}
