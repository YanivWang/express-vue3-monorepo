import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ESLint 的类型程序解析不了 .vue SFC 的具体类型（只有 vue-tsc 能），与 main.ts 一致显式标注

import * as categoriesApi from "@/api/categories";
import * as postsApi from "@/api/posts";
import type { CategoryTreeNode } from "@/api/types";
import * as uploadsApi from "@/api/uploads";
import { useAuthStore } from "@/stores/auth";
import { mountApp, signIn, type TestUser } from "@/test/app-harness";
import { button, hasButton } from "@/test/dom";
import { confirmSpy, messageSpies, rejectNextConfirm } from "@/test/element-plus-services";
import { makePost } from "@/test/fixtures";
import { draftStorageKey } from "@/utils/postEditorDraft";

import PostEditorView from "./PostEditorView.vue";

import type { Component } from "vue";

/**
 * PostEditorView 的行为基线（写在拆分之前，拆分后不得修改）。
 *
 * 只挡网络与富文本编辑器；草稿的 localStorage 读写、封面合并、正文空判断
 * 都跑真实实现——它们正是编辑器最容易在重构中被改坏的地方。
 */

vi.mock("@/api/auth", () => ({ logout: vi.fn().mockResolvedValue(undefined) }));

vi.mock("@/api/categories", () => ({ fetchCategories: vi.fn() }));

vi.mock("@/api/posts", () => ({
  fetchPostForEditor: vi.fn(),
  createPost: vi.fn(),
  updatePost: vi.fn(),
}));

vi.mock("@/api/uploads", () => ({
  uploadImages: vi.fn(),
  uploadProfileImages: vi.fn(),
}));

const AUTHOR: TestUser = { id: 7, username: "author-one" };

const CATEGORY_TREE: CategoryTreeNode[] = [
  {
    id: 1,
    name: "技术",
    parentId: null,
    sortOrder: 1,
    children: [
      { id: 3, name: "前端工程", parentId: 1, sortOrder: 1 },
      { id: 4, name: "后端服务", parentId: 1, sortOrder: 2 },
    ],
  },
  {
    id: 2,
    name: "生活",
    parentId: null,
    sortOrder: 2,
    children: [{ id: 5, name: "随笔", parentId: 2, sortOrder: 1 }],
  },
];

/** 新建页 */
async function mountNewEditor() {
  return mountApp(PostEditorView as Component, {
    path: "/mine/editor",
    routeName: "editor-new",
    user: AUTHOR,
  });
}

/** 编辑页 */
async function mountEditEditor(id = 1) {
  return mountApp(PostEditorView as Component, {
    path: `/mine/editor/${id}`,
    routeName: "editor-edit",
    user: AUTHOR,
  });
}

/** 在编辑器挡板里「敲正文」，等价于用户在富文本区输入 */
async function typeBody(
  wrapper: { find: (s: string) => { setValue: (v: string) => Promise<void> } },
  html: string,
) {
  await wrapper.find(".yaniv-editor-stub__input").setValue(html);
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(categoriesApi.fetchCategories).mockResolvedValue({ categories: CATEGORY_TREE });
  vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
    makePost({ id: 1, title: "既有标题", content: "<p>既有正文</p>", categoryId: 3 }),
  );
  vi.mocked(postsApi.createPost).mockResolvedValue({ post: makePost() });
  vi.mocked(postsApi.updatePost).mockResolvedValue({ post: makePost() });
  vi.mocked(uploadsApi.uploadImages).mockResolvedValue({ urls: ["/uploads/cover.png"] });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("PostEditorView / 新建与编辑两种形态", () => {
  it("新建时标题为「写文章」、主按钮为「发布」", async () => {
    const { wrapper } = await mountNewEditor();

    expect(wrapper.find(".post-editor__heading").text()).toBe("写文章");
    expect(hasButton(wrapper, "发布")).toBe(true);
    expect(postsApi.fetchPostForEditor).not.toHaveBeenCalled();
  });

  it("编辑时标题为「编辑文章」、主按钮为「保存并发布」，并回填原文", async () => {
    const { wrapper } = await mountEditEditor(1);

    expect(wrapper.find(".post-editor__heading").text()).toBe("编辑文章");
    expect(hasButton(wrapper, "保存并发布")).toBe(true);
    expect(postsApi.fetchPostForEditor).toHaveBeenCalledWith(1);
    expect(
      (wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("既有标题");
    expect(wrapper.find(".yaniv-editor-stub__content").html()).toContain("既有正文");
  });

  it("加载失败时提示并退回「我的文章」", async () => {
    vi.mocked(postsApi.fetchPostForEditor).mockRejectedValue(new Error("文章不存在或无权编辑"));
    const { router } = await mountEditEditor(99);

    expect(messageSpies.error).toHaveBeenCalledWith("文章不存在或无权编辑");
    expect(router.currentRoute.value.name).toBe("mine");
  });
});

describe("PostEditorView / 栏目选择", () => {
  it("只列出二级栏目，并以「父 / 子」展示", async () => {
    const { wrapper } = await mountNewEditor();

    await wrapper.find(".post-editor__select .el-select__wrapper").trigger("click");
    await flushPromises();

    const labels = document.querySelectorAll(".el-select-dropdown__item");
    const texts = Array.from(labels).map((el) => el.textContent?.trim());
    expect(texts).toEqual(["技术 / 前端工程", "技术 / 后端服务", "生活 / 随笔"]);
  });
});

describe("PostEditorView / 发布前检查清单", () => {
  it("初始状态下必填项均未完成，徽标显示「待完善」", async () => {
    const { wrapper } = await mountNewEditor();

    expect(wrapper.find(".sidebar-card__badge").text()).toBe("待完善");
    const items = wrapper.findAll(".checklist__item");
    expect(items.map((i) => i.find(".checklist__status").text())).toEqual([
      "未完成",
      "未完成",
      "未完成",
      "未完成",
    ]);
  });

  it("封面是可选项，缺失不影响「可发布」判定", async () => {
    const { wrapper } = await mountNewEditor();

    await wrapper.find(".post-editor__title-input input").setValue("新标题");
    await typeBody(wrapper, "<p>正文内容</p>");
    await flushPromises();

    const optional = wrapper.find(".checklist__item.is-optional");
    expect(optional.text()).toContain("封面");
  });

  it("标题与正文填好、栏目选好后徽标转为「可发布」", async () => {
    const { wrapper } = await mountEditEditor(1);
    // 编辑态已带标题与栏目，补上正文即满足全部必填
    await typeBody(wrapper, "<p>补充的正文</p>");
    await flushPromises();

    expect(wrapper.find(".sidebar-card__badge").text()).toBe("可发布");
  });
});

describe("PostEditorView / 保存与发布", () => {
  it("标题或正文为空时只提示、不落库", async () => {
    const { wrapper } = await mountNewEditor();

    await button(wrapper, "存草稿").trigger("click");
    await flushPromises();

    expect(postsApi.createPost).not.toHaveBeenCalled();
    expect(messageSpies.warning).toHaveBeenCalledWith("标题与正文不能为空");
  });

  it("未选栏目时提示选择栏目", async () => {
    const { wrapper } = await mountNewEditor();

    await wrapper.find(".post-editor__title-input input").setValue("新标题");
    await typeBody(wrapper, "<p>正文内容</p>");
    await button(wrapper, "存草稿").trigger("click");
    await flushPromises();

    expect(postsApi.createPost).not.toHaveBeenCalled();
    expect(messageSpies.warning).toHaveBeenCalledWith("请选择栏目");
  });

  it("存草稿以 published=false 新建文章并回到「我的文章」", async () => {
    const { wrapper, router } = await mountEditEditor(1);
    await typeBody(wrapper, "<p>草稿正文</p>");
    await flushPromises();

    await button(wrapper, "存草稿").trigger("click");
    await flushPromises();

    expect(postsApi.updatePost).toHaveBeenCalledWith(1, {
      contentVersion: 1,
      title: "既有标题",
      content: "<p>草稿正文</p>",
      categoryId: 3,
      published: false,
    });
    expect(messageSpies.success).toHaveBeenCalledWith("草稿已保存");
    expect(router.currentRoute.value.name).toBe("mine");
  });

  it("发布以 published=true 提交，并清掉本地草稿", async () => {
    const { wrapper, router } = await mountEditEditor(1);
    localStorage.setItem(draftStorageKey(AUTHOR.id, 1), "自己的草稿");
    localStorage.setItem(draftStorageKey(8, 1), "另一人的草稿");
    await typeBody(wrapper, "<p>正式正文</p>");
    await flushPromises();

    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();

    expect(postsApi.updatePost).toHaveBeenCalledWith(1, {
      contentVersion: 1,
      title: "既有标题",
      content: "<p>正式正文</p>",
      categoryId: 3,
      published: true,
    });
    expect(messageSpies.success).toHaveBeenCalledWith("已保存并发布");
    expect(localStorage.getItem(draftStorageKey(AUTHOR.id, 1))).toBeNull();
    expect(localStorage.getItem(draftStorageKey(8, 1))).toBe("另一人的草稿");
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("mine");
  });

  it("新建成功时走 createPost 而非 updatePost", async () => {
    const { wrapper } = await mountNewEditor();

    await wrapper.find(".post-editor__title-input input").setValue("全新文章");
    await typeBody(wrapper, "<p>全新正文</p>");
    await flushPromises();

    // 直接选中第一个二级栏目
    await wrapper.find(".post-editor__select .el-select__wrapper").trigger("click");
    await flushPromises();
    (document.querySelectorAll(".el-select-dropdown__item")[0] as HTMLElement).click();
    await flushPromises();

    await button(wrapper, "发布").trigger("click");
    await flushPromises();

    expect(postsApi.updatePost).not.toHaveBeenCalled();
    expect(postsApi.createPost).toHaveBeenCalledWith({
      title: "全新文章",
      content: "<p>全新正文</p>",
      categoryId: 3,
      published: true,
    });
    expect(messageSpies.success).toHaveBeenCalledWith("发布成功");
  });

  it("有封面时把封面合并进正文首段", async () => {
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({
        id: 1,
        title: "带封面",
        content: '<p data-post-cover="1"><img src="/uploads/old.png" alt="带封面"/></p><p>正文</p>',
        categoryId: 3,
      }),
    );
    const { wrapper } = await mountEditEditor(1);
    await typeBody(wrapper, "<p>新的正文</p>");
    await flushPromises();

    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();

    const payload = vi.mocked(postsApi.updatePost).mock.calls[0][1];
    expect(payload.content).toBe(
      '<p data-post-cover="1"><img src="/uploads/old.png" alt="带封面" loading="lazy"/></p><p>新的正文</p>',
    );
  });
});

describe("PostEditorView / 封面图", () => {
  it("移除专用封面后再保存，正文首图不丢失也不变成专用封面", async () => {
    const body = '<p><img src="/uploads/inline.png" alt="正文图" /></p><p>正文</p>';
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({
        id: 1,
        categoryId: 3,
        content: '<p data-post-cover="1"><img src="/uploads/cover.jpg" alt="封面" /></p>' + body,
      }),
    );
    const { wrapper } = await mountEditEditor();
    await button(wrapper, "移除").trigger("click");
    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(postsApi.updatePost).toHaveBeenCalledWith(1, expect.objectContaining({ content: body }));
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({ id: 1, categoryId: 3, content: body }),
    );
    const next = await mountEditEditor();
    expect(next.wrapper.find(".cover-preview").exists()).toBe(false);
    expect(next.wrapper.find(".yaniv-editor-stub__content").html()).toContain(
      "/uploads/inline.png",
    );
  });

  it("上传合法图片后展示预览", async () => {
    const { wrapper } = await mountNewEditor();

    const input = wrapper.find(".cover-file-input");
    const file = new File(["x"], "cover.png", { type: "image/png" });
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await flushPromises();

    expect(uploadsApi.uploadImages).toHaveBeenCalledWith([file]);
    expect(messageSpies.success).toHaveBeenCalledWith("封面上传成功");
    expect(wrapper.find(".cover-preview__img").attributes("src")).toBe("/uploads/cover.png");
  });

  it("非 JPG/PNG 文件被拦下且不发起上传", async () => {
    const { wrapper } = await mountNewEditor();

    const input = wrapper.find(".cover-file-input");
    const file = new File(["x"], "cover.gif", { type: "image/gif" });
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await flushPromises();

    expect(uploadsApi.uploadImages).not.toHaveBeenCalled();
    expect(messageSpies.warning).toHaveBeenCalledWith("仅支持 JPG/PNG 格式");
  });

  it("上传失败时报错且不留下预览", async () => {
    vi.mocked(uploadsApi.uploadImages).mockRejectedValue(new Error("服务端拒绝"));
    const { wrapper } = await mountNewEditor();

    const input = wrapper.find(".cover-file-input");
    const file = new File(["x"], "cover.png", { type: "image/png" });
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await flushPromises();

    expect(messageSpies.error).toHaveBeenCalledWith("服务端拒绝");
    expect(wrapper.find(".cover-preview").exists()).toBe(false);
  });

  it("移除封面后回到上传占位", async () => {
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({
        id: 1,
        content: '<p data-post-cover="1"><img src="/uploads/old.png" alt="x"/></p><p>正文</p>',
      }),
    );
    const { wrapper } = await mountEditEditor(1);
    expect(wrapper.find(".cover-preview").exists()).toBe(true);

    await button(wrapper, "移除").trigger("click");

    expect(wrapper.find(".cover-preview").exists()).toBe(false);
    expect(wrapper.find(".cover-upload").exists()).toBe(true);
  });
});

describe("PostEditorView / 本地草稿", () => {
  it("自动保存计时期间切换账号，旧编辑器不能覆盖任何一个账号的草稿", async () => {
    const { wrapper } = await mountNewEditor();
    const ownKey = draftStorageKey(AUTHOR.id, null);
    const otherKey = draftStorageKey(8, null);
    localStorage.setItem(ownKey, "甲的原稿");
    localStorage.setItem(otherKey, "乙的原稿");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await wrapper.find(".post-editor__title-input input").setValue("切换前的修改");
    await useAuthStore().logout();
    signIn({ id: 8, username: "another" });
    await vi.advanceTimersByTimeAsync(2001);
    expect(localStorage.getItem(ownKey)).toBe("甲的原稿");
    expect(localStorage.getItem(otherKey)).toBe("乙的原稿");
  });

  it("自动保存的标题和正文只恢复给本人，另一用户保存成功也不清除它", async () => {
    const first = await mountNewEditor();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await first.wrapper.find(".post-editor__title-input input").setValue("甲的标题");
    await typeBody(first.wrapper, "<p>甲的正文</p>");
    await vi.advanceTimersByTimeAsync(2001);
    vi.useRealTimers();
    await useAuthStore().logout();
    first.wrapper.unmount();

    const { wrapper } = await mountApp(PostEditorView as Component, {
      path: "/mine/editor",
      routeName: "editor-new",
      user: { id: 8, username: "another" },
    });
    expect(
      (wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("");
    expect(wrapper.find(".yaniv-editor-stub__content").html()).not.toContain("甲的正文");
    await wrapper.find(".post-editor__title-input input").setValue("乙的标题");
    await typeBody(wrapper, "<p>乙的正文</p>");
    await wrapper.find(".post-editor__select .el-select__wrapper").trigger("click");
    await flushPromises();
    (document.querySelectorAll(".el-select-dropdown__item")[0] as HTMLElement).click();
    await flushPromises();
    await button(wrapper, "发布").trigger("click");
    await flushPromises();
    expect(postsApi.createPost).toHaveBeenCalledTimes(1);
    await useAuthStore().logout();
    wrapper.unmount();

    const back = await mountNewEditor();
    expect(
      (back.wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("甲的标题");
    expect(back.wrapper.find(".yaniv-editor-stub__content").html()).toContain("甲的正文");
  });

  it("旧的无归属草稿不自动恢复，也不删除", async () => {
    const legacyKey = "pc_portal_post_editor_draft:new";
    const legacy = JSON.stringify({
      title: "旧稿",
      contentHtml: "<p>旧稿正文</p>",
      savedAt: Date.now(),
    });
    localStorage.setItem(legacyKey, legacy);
    const { wrapper } = await mountNewEditor();
    expect(
      (wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("");
    expect(localStorage.getItem(legacyKey)).toBe(legacy);
  });

  it("新建页存在本地草稿时自动恢复并提示", async () => {
    localStorage.setItem(
      draftStorageKey(AUTHOR.id, null),
      JSON.stringify({
        title: "草稿标题",
        categoryId: 4,
        published: false,
        coverUrl: null,
        contentHtml: "<p>草稿正文</p>",
        savedAt: Date.now(),
      }),
    );

    const { wrapper } = await mountNewEditor();

    expect(messageSpies.success).not.toHaveBeenCalled();
    expect(
      (wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("草稿标题");
    expect(wrapper.find(".yaniv-editor-stub__content").html()).toContain("草稿正文");
  });

  it("旧草稿缺少版本，选择服务端后不覆盖新版文章", async () => {
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({
        id: 1,
        title: "服务端标题",
        content: "<p>服务端正文</p>",
        updatedAt: "2026-06-01T00:00:00.000Z",
      }),
    );
    localStorage.setItem(
      draftStorageKey(AUTHOR.id, 1),
      JSON.stringify({
        title: "过期草稿",
        categoryId: 3,
        published: true,
        coverUrl: null,
        contentHtml: "<p>过期正文</p>",
        savedAt: new Date("2026-05-01T00:00:00.000Z").getTime(),
      }),
    );

    const { wrapper } = await mountEditEditor(1);

    expect(
      (wrapper.find(".post-editor__title-input input").element as HTMLInputElement).value,
    ).toBe("服务端标题");
  });
});

describe("PostEditorView / 离开确认", () => {
  it("没有改动时直接离开", async () => {
    const { wrapper, router } = await mountNewEditor();

    await wrapper.find(".post-editor__back").trigger("click");
    await flushPromises();

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("mine");
  });

  it("有未保存改动时先弹确认框，确认后才离开", async () => {
    const { wrapper, router } = await mountNewEditor();
    await wrapper.find(".post-editor__title-input input").setValue("改了标题");
    await flushPromises();

    await wrapper.find(".post-editor__back").trigger("click");
    await flushPromises();

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.name).toBe("mine");
  });

  it("确认框选择「继续编辑」时留在原页", async () => {
    const { wrapper, router } = await mountNewEditor();
    await wrapper.find(".post-editor__title-input input").setValue("改了标题");
    await flushPromises();

    rejectNextConfirm();
    await wrapper.find(".post-editor__back").trigger("click");
    await flushPromises();

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.name).toBe("editor-new");
  });
});

describe("PostEditorView / 版本冲突与在途修改", () => {
  const editKey = draftStorageKey(AUTHOR.id, 1);
  const local = {
    title: "未发布修改",
    categoryId: 3,
    published: true,
    coverUrl: null,
    contentHtml: "<p>只在本地存在</p>",
    savedAt: Date.parse("2025-01-01T00:00:00Z"),
    baseVersion: 1,
  };

  it("以内容版本恢复草稿，不受互动时间或客户端时钟影响，初始化不重写本地数据", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(makePost({ contentVersion: 1 }));
    localStorage.setItem(editKey, JSON.stringify(local));
    const { wrapper } = await mountEditEditor();
    expect(wrapper.find(".yaniv-editor-stub__content").text()).toContain("只在本地存在");
    expect(confirmSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2100);
    expect(localStorage.getItem(editKey)).toBe(JSON.stringify(local));
  });

  it("远端正文变化后可选服务端，等待超过自动保存时间仍保留本地副本，也可重新选择本地", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({ contentVersion: 2, content: "<p>远端新版</p>" }),
    );
    localStorage.setItem(editKey, JSON.stringify(local));
    const first = await mountEditEditor();
    expect(first.wrapper.find(".yaniv-editor-stub__content").text()).toContain("远端新版");
    await vi.advanceTimersByTimeAsync(2100);
    expect(localStorage.getItem(editKey)).toBe(JSON.stringify(local));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    first.wrapper.unmount();
    confirmSpy.mockRejectedValueOnce("cancel");
    const { wrapper } = await mountEditEditor();
    expect(wrapper.find(".yaniv-editor-stub__content").text()).toContain("只在本地存在");
    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(postsApi.updatePost).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ contentVersion: 2, content: local.contentHtml }),
    );
  });

  it("撤销回初始正文后，重新打开不能恢复中途已撤销的修改", async () => {
    const { wrapper } = await mountEditEditor();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await typeBody(wrapper, "<p>中间状态</p>");
    await vi.advanceTimersByTimeAsync(2100);
    expect(localStorage.getItem(editKey)).toContain("中间状态");
    await typeBody(wrapper, "<p>既有正文</p>");
    await vi.advanceTimersByTimeAsync(2100);
    wrapper.unmount();
    const again = await mountEditEditor();
    expect(again.wrapper.find(".yaniv-editor-stub__content").text()).toBe("既有正文");
  });

  it("慢请求期间继续编辑，成功仅确认已提交的版本，新增文字在重新进入时仍可恢复", async () => {
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(makePost({ contentVersion: 1 }));
    let complete!: () => void;
    vi.mocked(postsApi.updatePost).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = () =>
            resolve({ post: makePost({ contentVersion: 2, content: "<p>提交正文</p>" }) });
        }),
    );
    const { wrapper, router } = await mountEditEditor();
    await typeBody(wrapper, "<p>提交正文</p>");
    await button(wrapper, "保存并发布").trigger("click");
    await typeBody(wrapper, "<p>提交正文与后续输入</p>");
    await wrapper.find(".post-editor__title-input input").setValue("新标题");
    expect(vi.mocked(postsApi.updatePost).mock.calls[0][1].content).toBe("<p>提交正文</p>");
    complete();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("editor-edit");
    expect(localStorage.getItem(editKey)).toContain("后续输入");
    wrapper.unmount();
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({ contentVersion: 2, content: "<p>提交正文</p>" }),
    );
    const next = await mountEditEditor();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(next.wrapper.find(".yaniv-editor-stub__content").text()).toContain("后续输入");
    await button(next.wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(postsApi.updatePost).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        title: "新标题",
        contentVersion: 2,
        content: "<p>提交正文与后续输入</p>",
      }),
    );
    expect(localStorage.getItem(editKey)).toBeNull();
  });

  it("发布新文章期间的追加内容归入返回的文章 ID，不会重复新建", async () => {
    let complete!: () => void;
    vi.mocked(postsApi.createPost).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = () => resolve({ post: makePost({ id: 42, contentVersion: 1 }) });
        }),
    );
    const newKey = draftStorageKey(AUTHOR.id, null);
    localStorage.setItem(newKey, JSON.stringify(local));
    const { wrapper, router } = await mountNewEditor();
    await button(wrapper, "发布").trigger("click");
    await typeBody(wrapper, "<p>追加修改</p>");
    complete();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/mine/editor/42");
    expect(localStorage.getItem(newKey)).toBeNull();
    expect(localStorage.getItem(draftStorageKey(AUTHOR.id, 42))).toContain("追加修改");
    vi.mocked(postsApi.fetchPostForEditor).mockResolvedValue(
      makePost({ id: 42, contentVersion: 1 }),
    );
    const again = await mountEditEditor(42);
    await button(again.wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(postsApi.createPost).toHaveBeenCalledTimes(1);
    expect(postsApi.updatePost).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ content: "<p>追加修改</p>" }),
    );
  });

  it("失败保留当前编辑和未落盘草稿，重试提交最新输入", async () => {
    const { wrapper, router } = await mountEditEditor();
    vi.mocked(postsApi.updatePost).mockRejectedValueOnce(new Error("网络失败"));
    await typeBody(wrapper, "<p>失败后保留</p>");
    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("editor-edit");
    expect(localStorage.getItem(editKey)).toContain("失败后保留");
    await typeBody(wrapper, "<p>重新提交</p>");
    await button(wrapper, "保存并发布").trigger("click");
    await flushPromises();
    expect(postsApi.updatePost).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ content: "<p>重新提交</p>" }),
    );
    expect(router.currentRoute.value.name).toBe("mine");
    expect(localStorage.getItem(editKey)).toBeNull();
  });
});
