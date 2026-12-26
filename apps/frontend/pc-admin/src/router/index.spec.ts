import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";

import * as userApi from "@/api/user";
import { useAuthStore } from "@/stores/auth";
import { profileFor } from "@/test/app-harness";

import router from "./index";

vi.mock("@/api/auth", () => ({ login: vi.fn().mockResolvedValue({ token: "test" }) }));
vi.mock("@/api/user", () => ({ fetchCurrentUser: vi.fn() }));

async function signIn(permissions: string[]) {
  setActivePinia(createPinia());
  const auth = useAuthStore();
  auth.clearSession();
  await router.replace("/login");
  vi.mocked(userApi.fetchCurrentUser).mockResolvedValue({
    user: profileFor({ id: 3, username: "editor", permissions }),
  });
  await auth.login({ username: "editor", password: "test" });
}

describe("后台路由按可访问页面选择入口", () => {
  // NProgress.done() 会串行排队执行淡出和 DOM 清理。让真实回调在本用例的
  // document 仍然可用时完成，防止异步清理泄漏到其他用例或环境销毁之后。
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(async () => {
    try {
      await vi.runAllTimersAsync();
      expect(document.getElementById("nprogress")).toBeNull();
      expect(document.documentElement.classList.contains("nprogress-busy")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("仅有评论权限时默认进入评论页，越权直达仍为 403，返回登录可恢复", async () => {
    await signIn(["admin.comments.read"]);
    await router.replace("/");
    expect(router.currentRoute.value.path).toBe("/comments");
    await router.push("/posts");
    expect(router.currentRoute.value.path).toBe("/403");
    await router.replace("/login");
    expect(router.currentRoute.value.path).toBe("/comments");
  });
  it("登录目标有权限时保留查询参数，否则回退到第一个授权菜单", async () => {
    await signIn(["admin.comments.read", "admin.posts.read"]);
    await router.replace({ path: "/login", query: { redirect: "/comments?page=3" } });
    expect(router.currentRoute.value.fullPath).toBe("/comments?page=3");
    await router.replace({ path: "/login", query: { redirect: "/system/staff" } });
    expect(router.currentRoute.value.path).toBe("/posts");
  });
  it("无可用菜单时显示 403，匿名入口仍要求登录", async () => {
    await signIn(["admin.staff.invite"]);
    await router.replace("/");
    expect(router.currentRoute.value.path).toBe("/403");
    useAuthStore().clearSession();
    await router.push("/comments");
    expect(router.currentRoute.value.path).toBe("/login");
    expect(router.currentRoute.value.query.redirect).toBe("/comments");
  });
});
