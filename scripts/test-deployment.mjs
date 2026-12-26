import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { runBrowserChecks } from "./test-browser.mjs";

const secret = () => randomBytes(24).toString("hex");
const project = "evm-smoke-" + secret().slice(0, 12);
const env = {
  ...process.env,
  SMOKE_DB_PASSWORD: secret(),
  SMOKE_SECRET: secret(),
  SMOKE_ADMIN_PASSWORD: secret(),
};
function compose(...args) {
  return execFileSync(
    "docker",
    ["compose", "-p", project, "-f", "docker/compose.ci.yaml", ...args],
    {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    },
  ).trim();
}

try {
  compose("up", "-d", "--wait", "--wait-timeout", "180");
  const address = compose("port", "gateway", "2026");
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const origin = "http://" + address;
  for (let i = 0; i < 30; i++) {
    const ready = await fetch(origin + "/ready").catch(() => null);
    if (ready?.ok) break;
    await delay(1000);
  }
  for (const [path, status] of [
    ["/health", 200],
    ["/ready", 200],
    ["/openapi.yaml", 404],
  ]) {
    assert.equal((await fetch(origin + path)).status, status, path);
  }
  console.log("通过生产网关验证存活、就绪、API 文档默认关闭");
  await runBrowserChecks(origin, env.SMOKE_ADMIN_PASSWORD);
} catch (err) {
  console.error(compose("logs", "--tail", "60", "rest-api", "gateway"));
  throw err;
} finally {
  // 仅删除本次随机项目及其匿名卷。
  compose("down", "--volumes", "--timeout", "5");
}
