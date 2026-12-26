// CI 无法访问开发机的 Verdaccio。只为冻结安装提供已验证的那一个公开源码构建包。
// 不改写 lockfile，不代理任何外部请求，也不需要私仓凭据。
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

import { checkEditorArchive } from "./check.mjs";

const data = readFileSync(new URL("./editor.tgz", import.meta.url));
const path = checkEditorArchive(readFileSync("pnpm-lock.yaml", "utf8"), data);
console.log("编辑器与锁文件校验值一致", path);
const server = createServer((req, res) => {
  if (req.method !== "GET" || req.url !== path) {
    res.writeHead(404).end();
    return;
  }
  console.log("通过回环地址提供锁定的公开编辑器包");
  res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": data.length });
  res.end(data);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const registry = `http://127.0.0.1:${server.address().port}/`;
  const child = spawn("pnpm", ["install", "--frozen-lockfile", ...process.argv.slice(2)], {
    stdio: "inherit",
    // 启动 pnpm 的 shell 可能丢弃包含 @ 或冒号的环境变量。由项目 .npmrc 展开普通变量。
    env: { ...process.env, YANIV_EDITOR_REGISTRY: registry },
  });
  const [code] = await once(child, "close");
  process.exitCode = code ?? 1;
} finally {
  server.close();
}
