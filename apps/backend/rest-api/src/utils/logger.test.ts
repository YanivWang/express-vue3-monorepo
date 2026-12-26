import { describe, expect, it } from "vitest";

import { serializeError } from "./logger.js";

describe("异常日志", () => {
  it("数据库异常不写入 SQL、参数、底层错误和包含用户内容的消息", () => {
    const driver = Object.assign(new Error("包含文章正文"), {
      code: "ER_DATA_TOO_LONG",
      sql: "包含文章正文",
      parameters: ["包含文章正文"],
    });
    const error = Object.assign(new Error(driver.message, { cause: driver }), {
      name: "SequelizeDatabaseError",
      sql: driver.sql,
      parameters: driver.parameters,
      parent: driver,
      original: driver,
    });
    const result = serializeError(error);
    expect(result).toMatchObject({ name: "SequelizeDatabaseError", code: "ER_DATA_TOO_LONG" });
    expect(JSON.stringify(result)).not.toContain("文章正文");
  });
  it("普通异常保留定位信息，不展开业务对象", () => {
    const error = Object.assign(new Error("operation failed"), {
      body: "不要记录",
      request: { payload: "不要记录" },
    });
    const result = serializeError(error);
    expect(result).toMatchObject({ name: "Error", message: "operation failed" });
    expect(result.stack).toBeTypeOf("string");
    expect(JSON.stringify(result)).not.toContain("不要记录");
  });
});
