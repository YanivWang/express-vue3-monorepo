import { describe, expect, it } from "vitest";

import { mysqlTransport } from "./mysql-transport.js";

describe("MySQL 连接选项", () => {
  it("默认保留驱动校验，同机可显式选择 Unix socket", () => {
    expect(mysqlTransport({})).toEqual({});
    expect(mysqlTransport({ DB_SOCKET_PATH: " /run/mysqld/mysqld.sock " })).toEqual({
      socketPath: "/run/mysqld/mysqld.sock",
    });
  });
  it("公钥路径不可读或配置冲突均不能静默回退到未验证连接", () => {
    expect(() => mysqlTransport({ DB_SERVER_PUBLIC_KEY_FILE: "/missing-test-key.pem" })).toThrow(
      /ENOENT/,
    );
    expect(() =>
      mysqlTransport({ DB_SOCKET_PATH: "/tmp/test.sock", DB_SERVER_PUBLIC_KEY_FILE: "/test.pem" }),
    ).toThrow(/只能配置一项/);
  });
});
