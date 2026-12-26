/**
 * 文章链路集成测试。
 *
 * 重点覆盖「授权判定」而不只是 CRUD：
 * canUpdatePost / canDeletePost 把「作者本人 or 后台权限」的判断放在 service 层，
 * 这类跨越 认证中间件 → 控制器 → service → RBAC 缓存 的逻辑，正是单测无法验证、
 * 一旦回归又会直接造成越权的部分。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  dropTestDatabase,
  prepareTestEnv,
  recreateTestDatabase,
  registerAndLogin,
  startTestApi,
  type TestApi,
} from "../test/integration-harness.js";

const DB_NAME = "evm_it_post";

let api: TestApi;
let authorToken: string;
let strangerToken: string;
let leafCategoryId: number;

/**
 * 准备「一级分类 → 叶子分类」。文章只能挂在叶子分类下。
 * 一级分类没有对应的 REST 接口（`POST /api/categories` 的 parentId 必填，只建叶子），
 * 它属于运维种子数据，因此这里直接用模型准备；叶子分类仍走接口，以覆盖权限校验路径。
 */
async function createCategoryTree(adminToken: string): Promise<number> {
  const root = await api.models.Category.create({
    name: "集成测试一级分类",
    parentId: null,
    sortOrder: 0,
  });
  const rootId = root.id;

  const leaf = await api.request<{ category: { id: number } }>("POST", "/api/categories", {
    token: adminToken,
    body: { name: "集成测试叶子分类", parentId: rootId },
  });
  if (leaf.status !== 200) {
    throw new Error(`创建叶子分类失败(${String(leaf.status)}): ${leaf.body.msg ?? ""}`);
  }
  return leaf.body.category.id;
}

/** 用 bootstrap 出来的 super_admin 登录（凭据来自 ADMIN_BOOTSTRAP_* 环境变量） */
async function loginBootstrapAdmin(): Promise<string> {
  const username = process.env.ADMIN_BOOTSTRAP_USERNAME;
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!username || !password) {
    throw new Error("集成测试需要 ADMIN_BOOTSTRAP_USERNAME / ADMIN_BOOTSTRAP_PASSWORD");
  }
  const res = await api.request<{ token: string }>("POST", "/api/login", {
    body: { username, password },
  });
  if (res.status !== 200) {
    throw new Error(`超级管理员登录失败(${String(res.status)}): ${res.body.msg ?? ""}`);
  }
  return res.body.token;
}

async function createPost(token: string, title: string): Promise<number> {
  const res = await api.request<{ post: { id: number } }>("POST", "/api/posts", {
    token,
    body: { title, content: "<p>集成测试正文</p>", categoryId: leafCategoryId, published: true },
  });
  if (res.status !== 200) {
    throw new Error(`创建文章失败(${String(res.status)}): ${res.body.msg ?? ""}`);
  }
  return res.body.post.id;
}

beforeAll(async () => {
  prepareTestEnv(DB_NAME);
  await recreateTestDatabase(DB_NAME);
  api = await startTestApi();

  const adminToken = await loginBootstrapAdmin();
  leafCategoryId = await createCategoryTree(adminToken);

  authorToken = (await registerAndLogin(api, "it_post_author")).token;
  strangerToken = (await registerAndLogin(api, "it_post_stranger")).token;
});

afterAll(async () => {
  await api.close();
  await dropTestDatabase(DB_NAME);
});

describe("文章读写", () => {
  it("创建后可在公开列表与详情中读到", async () => {
    const postId = await createPost(authorToken, "集成测试文章A");

    const detail = await api.request<{ post: { id: number; title: string } }>(
      "GET",
      `/api/posts/${String(postId)}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.post.title).toBe("集成测试文章A");

    const list = await api.request<{ posts: { id: number }[] }>(
      "GET",
      "/api/posts?page=1&limit=50",
    );
    expect(list.status).toBe(200);
    expect(list.body.posts.some((p) => p.id === postId)).toBe(true);
  });

  it("不存在的文章返回 404", async () => {
    const res = await api.request("GET", "/api/posts/99999999");
    expect(res.status).toBe(404);
  });

  it("非法 id 被 Zod 拦截为 400", async () => {
    const res = await api.request("GET", "/api/posts/abc");
    expect(res.status).toBe(400);
  });

  it("作者本人可以更新自己的文章", async () => {
    const postId = await createPost(authorToken, "集成测试文章B");
    const res = await api.request("PUT", `/api/posts/${String(postId)}`, {
      token: authorToken,
      body: { title: "集成测试文章B-已改" },
    });
    expect(res.status).toBe(200);
  });
});

describe("越权防护", () => {
  it("他人不能修改我的文章", async () => {
    const postId = await createPost(authorToken, "集成测试文章C");
    const res = await api.request("PUT", `/api/posts/${String(postId)}`, {
      token: strangerToken,
      body: { title: "被别人改掉了" },
    });
    expect(res.status).toBe(403);
  });

  it("他人不能删除我的文章", async () => {
    const postId = await createPost(authorToken, "集成测试文章D");
    const res = await api.request("DELETE", `/api/posts/${String(postId)}`, {
      token: strangerToken,
    });
    expect(res.status).toBe(403);

    // 确认确实没被删掉
    const stillThere = await api.request("GET", `/api/posts/${String(postId)}`);
    expect(stillThere.status).toBe(200);
  });

  it("普通用户不能创建分类（缺少 admin.categories.write）", async () => {
    const res = await api.request("POST", "/api/categories", {
      token: strangerToken,
      body: { name: "普通用户不该建出来的分类" },
    });
    expect(res.status).toBe(403);
  });

  it("未登录不能创建文章", async () => {
    const res = await api.request("POST", "/api/posts", {
      body: { title: "匿名投稿", content: "x", categoryId: leafCategoryId },
    });
    expect(res.status).toBe(401);
  });
});

describe("互动计数", () => {
  it("点赞与收藏会真实落库并反映在详情里", async () => {
    const postId = await createPost(authorToken, "集成测试文章E");

    const voted = await api.request<{ post: { likeCount: number } }>(
      "PUT",
      `/api/posts/${String(postId)}/vote`,
      { token: strangerToken, body: { vote: "like" } },
    );
    expect(voted.status).toBe(200);
    expect(voted.body.post.likeCount).toBe(1);

    const favorited = await api.request<{ post: { favoriteCount: number } }>(
      "PUT",
      `/api/posts/${String(postId)}/favorite`,
      { token: strangerToken, body: { favorited: true } },
    );
    expect(favorited.status).toBe(200);
    expect(favorited.body.post.favoriteCount).toBe(1);

    const favorites = await api.request<{ posts: { id: number }[] }>(
      "GET",
      "/api/posts/favorites?page=1&limit=50",
      { token: strangerToken },
    );
    expect(favorites.body.posts.some((p) => p.id === postId)).toBe(true);
  });

  it("重复点赞不会把计数叠加成 2", async () => {
    const postId = await createPost(authorToken, "集成测试文章F");
    await api.request("PUT", `/api/posts/${String(postId)}/vote`, {
      token: strangerToken,
      body: { vote: "like" },
    });
    const second = await api.request<{ post: { likeCount: number } }>(
      "PUT",
      `/api/posts/${String(postId)}/vote`,
      { token: strangerToken, body: { vote: "like" } },
    );
    expect(second.body.post.likeCount).toBe(1);
  });
});

describe("收藏可见性与分页", () => {
  it("详情初次读取后作者撤稿，浏览计数的二次读取不能返回新草稿", async () => {
    const id = await createPost(authorToken, "读取期间撤回");
    const { Post } = api.models;
    // 将撤回精确放在两次读取之间，不依赖并发请求的时间差。
    let withdrawn = false;
    Post.addHook("afterFind", "withdrawDuringRead", async () => {
      if (withdrawn) return;
      withdrawn = true;
      await Post.update({ published: false, content: "<p>仅作者可见</p>" }, { where: { id } });
    });
    try {
      const res = await api.request("GET", `/api/posts/${id}`, { token: strangerToken });
      expect(withdrawn).toBe(true);
      expect(res.status).toBe(404);
      expect(res.body).not.toHaveProperty("post");
    } finally {
      Post.removeHook("afterFind", "withdrawDuringRead");
    }
  });

  it("撤回后仅作者可见，其他人的收藏数和分页同步变化，重新发布时恢复", async () => {
    const reader = await registerAndLogin(api, "it_favorite_reader");
    const kept = await createPost(authorToken, "继续公开");
    const hidden = await createPost(authorToken, "即将撤回");
    for (const [token, id] of [
      [reader.token, kept],
      [reader.token, hidden],
      [authorToken, hidden],
    ] as const) {
      expect(
        (
          await api.request("PUT", `/api/posts/${id}/favorite`, {
            token,
            body: { favorited: true },
          })
        ).status,
      ).toBe(200);
    }
    async function page(token: string, n = 1) {
      const res = await api.request<{
        posts: { id: number; content: string }[];
        pagination: { total: number; totalPages: number; hasNext: boolean };
      }>("GET", `/api/posts/favorites?limit=1&page=${n}`, { token });
      expect(res.status).toBe(200);
      return res.body;
    }
    expect((await page(reader.token)).pagination.total).toBe(2);
    const url = `/api/posts/${hidden}`;
    const update = (body: { published?: boolean; content?: string }) =>
      api.request("PUT", url, { token: authorToken, body });
    expect((await update({ published: false })).status).toBe(200);
    expect((await update({ content: "<p>撤回后修改的草稿</p>" })).status).toBe(200);
    expect((await api.request("GET", url, { token: reader.token })).status).toBe(404);
    expect((await page(authorToken)).posts[0].content).toContain("撤回后修改");
    const first = await page(reader.token);
    expect(first.pagination).toMatchObject({ total: 1, totalPages: 1, hasNext: false });
    expect(first.posts.map((p) => p.id)).toEqual([kept]);
    expect((await page(reader.token, 2)).posts).toEqual([]);
    expect((await update({ published: true })).status).toBe(200);
    expect((await page(reader.token)).posts[0].id).toBe(hidden);
    expect((await page(reader.token, 2)).posts[0].id).toBe(kept);
  });
});

describe("文章写入契约", () => {
  const submit = (content: string, published?: unknown) =>
    api.request<{ post: { id: number; content: string; published: boolean } }>(
      "POST",
      "/api/posts",
      {
        token: authorToken,
        body: { title: "正文往返", categoryId: leafCategoryId, content, published },
      },
    );

  it("长中文正文可新建、修改和回读，超过请求上限给出明确提示", async () => {
    const text = "<p>" + "文".repeat(22000) + "</p>";
    const created = await submit(text);
    expect(created.status).toBe(200);
    const url = `/api/posts/${created.body.post.id}`;
    const change = (content: string) =>
      api.request("PUT", url, { token: authorToken, body: { content } });
    const edited = text + "<p>后记</p>";
    expect((await change(edited)).status).toBe(200);
    const oversized = await change("文".repeat(35000));
    expect(oversized.status).toBe(413);
    expect(oversized.body.msg).toContain("100 KiB");
    const detail = await api.request<{ post: { content: string } }>("GET", url, {
      token: authorToken,
    });
    expect(detail.body.post.content).toBe(edited);
  });

  it("存在长正文时，0004 拒绝降级为 TEXT，原文保持完整", async () => {
    const content = "<p>" + "字".repeat(22000) + "</p>";
    const created = await submit(content);
    expect(created.status).toBe(200);
    const { down } = await import("../migrations/0004-expand-post-content.js");
    await expect(down(api.models.sequelize.getQueryInterface())).rejects.toThrow(/65535/);
    const saved = await api.models.Post.findByPk(created.body.post.id);
    expect(saved?.content).toBe(content);
  });

  it("清洗后膨胀的 HTML 也按 UTF-8 字节校验，超限不落库", async () => {
    const content = "<p>" + "&".repeat(22000) + "</p>";
    expect(Buffer.byteLength(content)).toBeLessThan(102400);
    const before = await api.models.Post.count();
    const result = await submit(content);
    expect(result.status).toBe(413);
    expect(result.body.msg).toContain("100 KiB");
    expect(await api.models.Post.count()).toBe(before);
  });

  it("专用封面段可入库、回读和移除，保留普通正文图", async () => {
    const body = '<p>正文</p><p><img src="/uploads/inline.jpg" alt="插图" /></p>';
    const created = await submit(
      '<p data-post-cover="1"><img src="/uploads/cover.jpg" alt="题图" loading="lazy"/></p>' + body,
    );
    expect(created.status).toBe(200);
    const url = `/api/posts/${created.body.post.id}`;
    const read = async () =>
      (await api.request<{ post: { content: string } }>("GET", url, { token: authorToken })).body
        .post.content;
    expect(await read()).toContain('<p data-post-cover="1"><img src="/uploads/cover.jpg"');
    expect(
      (await api.request("PUT", url, { token: authorToken, body: { content: body } })).status,
    ).toBe(200);
    expect(await read()).toBe(body);
  });

  it("仅接受 JSON 布尔值，默认草稿，错误的更新不改变发布状态", async () => {
    expect((await submit("测试", "false")).status).toBe(400);
    const created = await submit("测试");
    expect(created.body.post.published).toBe(false);
    const url = `/api/posts/${created.body.post.id}`;
    for (const published of ["true", "false", 1, null]) {
      expect(
        (await api.request("PUT", url, { token: authorToken, body: { published } })).status,
      ).toBe(400);
    }
    expect((await api.request("GET", url)).status).toBe(404);
    for (const published of [true, false]) {
      const result = await api.request<{ post: { published: boolean } }>("PUT", url, {
        token: authorToken,
        body: { published },
      });
      expect(result.body.post.published).toBe(published);
    }
  });
});

describe("删除注册用户与互动计数", () => {
  it("注销时同步更新涉及的多篇文章，保留其他人的赞、踩和收藏", async () => {
    const admin = await loginBootstrapAdmin();
    const user = await registerAndLogin(api, "it_delete_reactions");
    const first = await createPost(authorToken, "点赞和收藏");
    const second = await createPost(authorToken, "点踩");
    for (const token of [user.token, strangerToken]) {
      for (const [id, vote] of [
        [first, "like"],
        [second, "dislike"],
      ] as const) {
        expect(
          (await api.request("PUT", `/api/posts/${id}/vote`, { token, body: { vote } })).status,
        ).toBe(200);
      }
      expect(
        (
          await api.request("PUT", `/api/posts/${first}/favorite`, {
            token,
            body: { favorited: true },
          })
        ).status,
      ).toBe(200);
    }
    const url = `/api/admin/portal-users/${user.userId}`;
    expect((await api.request("DELETE", url, { token: admin })).status).toBe(200);
    expect((await api.request("DELETE", url, { token: admin })).status).toBe(404);
    expect(await api.models.PostVote.count({ where: { userId: user.userId } })).toBe(0);
    expect(await api.models.PostFavorite.count({ where: { userId: user.userId } })).toBe(0);
    expect((await api.models.Post.findByPk(first))?.get({ plain: true })).toMatchObject({
      likeCount: 1,
      dislikeCount: 0,
      favoriteCount: 1,
    });
    expect((await api.models.Post.findByPk(second))?.get({ plain: true })).toMatchObject({
      dislikeCount: 1,
      likeCount: 0,
      favoriteCount: 0,
    });
  });

  it("仍有文章的用户无法删除，互动明细和计数均保持原样", async () => {
    const user = await registerAndLogin(api, "it_keep_reactions");
    const id = await createPost(user.token, "不可删除的作者");
    expect(
      (
        await api.request("PUT", `/api/posts/${id}/favorite`, {
          token: user.token,
          body: { favorited: true },
        })
      ).status,
    ).toBe(200);
    const result = await api.request("DELETE", `/api/admin/portal-users/${user.userId}`, {
      token: await loginBootstrapAdmin(),
    });
    expect(result.status).toBe(400);
    expect(await api.models.PostFavorite.count({ where: { postId: id } })).toBe(1);
    expect((await api.models.Post.findByPk(id))?.favoriteCount).toBe(1);
  });
});
