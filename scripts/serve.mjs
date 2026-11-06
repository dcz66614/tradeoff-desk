// P013 取舍台静态服务脚本（T001）。
// 只绑定 127.0.0.1，只提供静态文件，不带任何业务 API，不接受上传。
// 用法：node scripts/serve.mjs --host 127.0.0.1 --port 4173 --root dist
import { createReadStream, stat } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const MIME = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
]);

function parseArgs(argv) {
  const args = { host: "127.0.0.1", port: 4173, root: "dist" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--host" && argv[i + 1] !== undefined) args.host = argv[++i];
    else if (argv[i] === "--port" && argv[i + 1] !== undefined) args.port = Number(argv[++i]);
    else if (argv[i] === "--root" && argv[i + 1] !== undefined) args.root = argv[++i];
    else {
      console.error(`serve.mjs: 未知参数 ${argv[i]}`);
      process.exit(2);
    }
  }
  return args;
}

const { host, port, root } = parseArgs(process.argv.slice(2));

// 只允许回环地址；任何非回环绑定请求直接拒绝。
if (host !== "127.0.0.1" && host !== "localhost") {
  console.error(`serve.mjs: 拒绝绑定非回环地址 ${host}（只允许 127.0.0.1）`);
  process.exit(2);
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`serve.mjs: 无效端口 ${port}`);
  process.exit(2);
}

const rootDir = resolve(process.cwd(), root);

const server = createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed\n");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
  } catch {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    res.end("Bad Request\n");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  // 根目录约束：解析后路径必须仍在 rootDir 内，禁止 ../ 穿越。
  const filePath = resolve(rootDir, `.${sep}${normalize(pathname)}`);
  if (filePath !== rootDir && !filePath.startsWith(rootDir + sep)) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    res.end("Forbidden\n");
    return;
  }
  stat(filePath, (err, stats) => {
    if (err !== null || !stats.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not Found\n");
      return;
    }
    res.writeHead(200, {
      "content-length": stats.size,
      "content-type": MIME.get(extname(filePath).toLowerCase()) ?? "application/octet-stream",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath).pipe(res);
  });
});

server.listen(port, host, () => {
  console.log(`serve.mjs: listening http://${host}:${port}/ root=${rootDir}`);
});

server.on("error", (err) => {
  console.error(`serve.mjs: ${err.message}`);
  process.exit(1);
});
