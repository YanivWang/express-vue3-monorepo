import { readFileSync } from "node:fs";

import type { ConnectionOptions } from "mysql2/promise";

/** Sequelize、迁移辅助脚本和集成测试统一使用同一条可信连接路径。 */
export function mysqlTransport(
  env: NodeJS.ProcessEnv = process.env,
): Pick<ConnectionOptions, "socketPath" | "serverPublicKey"> {
  const socketPath = env.DB_SOCKET_PATH?.trim();
  const keyFile = env.DB_SERVER_PUBLIC_KEY_FILE?.trim();
  if (socketPath && keyFile) {
    throw new Error("DB_SOCKET_PATH 和 DB_SERVER_PUBLIC_KEY_FILE 只能配置一项");
  }
  if (socketPath) return { socketPath };
  if (keyFile) return { serverPublicKey: readFileSync(keyFile, "utf8") };
  return {};
}
