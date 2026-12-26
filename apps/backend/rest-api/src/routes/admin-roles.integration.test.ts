import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  prepareTestEnv,
  recreateTestDatabase,
  startTestApi,
  dropTestDatabase,
  type TestApi,
} from "../test/integration-harness.js";

const dbName = "evm_it_admin_roles";
const path = "/api/admin/roles";
let api: TestApi;
let token: string;
interface Role {
  id: number;
  name: string;
  slug: string;
  isStaff: boolean;
  permissions: { code: string }[];
}

beforeAll(async () => {
  prepareTestEnv(dbName);
  await recreateTestDatabase(dbName);
  api = await startTestApi();
  const login = await api.request<{ token: string }>("POST", "/api/login", {
    body: {
      username: process.env.ADMIN_BOOTSTRAP_USERNAME,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  expect(login.status).toBe(200);
  token = login.body.token;
});
afterAll(async () => {
  await api.close();
  await dropTestDatabase(dbName);
});

async function createRole(slug: string) {
  const res = await api.request<{ role: Role }>("POST", path, {
    token,
    body: { name: "原名称", slug },
  });
  expect(res.status).toBe(200);
  return res.body.role;
}
async function read(slug: string) {
  const res = await api.request<{ roles: Role[] }>("GET", path, { token });
  expect(res.status).toBe(200);
  return res.body.roles.find((role) => role.slug === slug);
}
function update(id: number, permissionCodes: string[]) {
  return api.request("PATCH", path + "/" + id, {
    token,
    body: { name: "新名称", isStaff: false, permissionCodes },
  });
}
describe("角色与权限的原子更新", () => {
  it("无效权限码和禁止修改的内置角色都不应留下部分修改", async () => {
    const role = await createRole("check_invalid");
    expect((await update(role.id, ["not_a_permission"])).status).toBe(400);
    expect(await read(role.slug)).toMatchObject({
      name: role.name,
      isStaff: true,
      permissions: [],
    });
    const builtin = await read("user");
    if (!builtin) throw new Error("未初始化注册用户角色");
    expect((await update(builtin.id, [])).status).toBe(400);
    expect(await read("user")).toEqual(builtin);
  });
  it("权限绑定写入失败时回滚已删除的旧权限和角色字段，随后可以重试", async () => {
    const role = await createRole("check_rollback");
    expect(
      (
        await api.request("PATCH", path + "/" + role.id, {
          token,
          body: { permissionCodes: ["admin.posts.read"] },
        })
      ).status,
    ).toBe(200);
    const before = await read(role.slug);
    const join = api.models.RolePermission;
    join.addHook("beforeBulkCreate", "simulateFailure", () => {
      throw new Error("模拟角色权限写入失败");
    });
    try {
      expect((await update(role.id, ["admin.comments.read"])).status).toBe(500);
    } finally {
      join.removeHook("beforeBulkCreate", "simulateFailure");
    }
    expect(await read(role.slug)).toEqual(before);
    expect((await update(role.id, ["admin.comments.read", "admin.comments.read"])).status).toBe(
      200,
    );
    expect(await read(role.slug)).toMatchObject({
      name: "新名称",
      isStaff: false,
      permissions: [{ code: "admin.comments.read" }],
    });
  });
});
