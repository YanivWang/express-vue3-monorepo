import { describe, expect, it } from "vitest";

import { adminRolesCreateSchema, adminRolesPatchSchema } from "./admin.schema.js";
import { favoritePostSchema, listPostsSchema } from "./post.schema.js";

describe("listPostsSchema", () => {
  it("接受 q 搜索参数", () => {
    const result = listPostsSchema.safeParse({
      query: { page: "1", limit: "10", q: "hello" },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.query.q).toBe("hello");
    }
  });

  it("拒绝已废弃的 keyword 参数（strict）", () => {
    const result = listPostsSchema.safeParse({
      query: { page: "1", limit: "10", keyword: "hello" },
    });
    expect(result.success).toBe(false);
  });

  it("搜索模式下 hot 排序被强制为 latest", () => {
    const result = listPostsSchema.safeParse({
      query: { page: "1", limit: "10", q: "hello", sort: "hot" },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.query.sort).toBe("latest");
    }
  });
});

describe("请求体中的布尔字段", () => {
  it.each([true, false, "false", "true", 0, 1, null])("严格校验收藏与职员标记 %j", (value) => {
    const valid = typeof value === "boolean";
    const params = { id: "1" };
    expect(favoritePostSchema.safeParse({ params, body: { favorited: value } }).success).toBe(
      valid,
    );
    expect(
      adminRolesCreateSchema.safeParse({ body: { name: "角色", slug: "test", isStaff: value } })
        .success,
    ).toBe(valid);
    expect(adminRolesPatchSchema.safeParse({ params, body: { isStaff: value } }).success).toBe(
      valid,
    );
  });
});
