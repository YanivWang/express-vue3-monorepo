import assert from "node:assert/strict";

import { chromium } from "playwright";

// 仅供 test-deployment 在全新测试库上调用。建数据也走真实 HTTP。
export async function runBrowserChecks(origin, adminPassword) {
  const password = "Smoke-user-2468";
  async function request(method, path, body, token, expected = 200) {
    const response = await fetch(origin + "/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, expected, method + " " + path + " HTTP " + response.status);
    return response.json();
  }
  const { token } = await request("POST", "/login", {
    username: "smoke_root",
    password: adminPassword,
  });
  const { category } = await request("POST", "/admin/categories/roots", { name: "一级" }, token);
  const { category: leaf } = await request(
    "POST",
    "/admin/categories/leaves",
    { name: "二级", parentId: category.id, sortOrder: 0 },
    token,
  );
  const { role } = await request(
    "POST",
    "/admin/roles",
    { name: "评论审核员", slug: "comments_only" },
    token,
  );
  await request(
    "PATCH",
    "/admin/roles/" + role.id,
    { permissionCodes: ["admin.comments.read"] },
    token,
  );
  await request(
    "POST",
    "/admin/staff",
    { username: "smoke_staff", password, roleId: role.id },
    token,
  );
  for (const username of ["smoke_author", "smoke_second"])
    await request("POST", "/register", { username, password });
  const blocked = await request(
    "POST",
    "/posts",
    { title: "测试", content: "<p>__test_sensitive__</p>", categoryId: leaf.id },
    token,
    400,
  );
  assert.match(blocked.msg, /敏感/);
  console.log("生产镜像已加载词表，真实写入被拒绝");

  const browser = await chromium.launch();
  const errors = [];
  async function newPage() {
    const page = await browser.newPage({ viewport: { width: 1480, height: 925 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    return page;
  }
  async function login(page, path, user, expected) {
    await page.goto(origin + path);
    await page.locator("input[autocomplete=username]").fill(user);
    await page.locator("input[type=password]").fill(password);
    await page.locator(".el-form button[type=submit]").click();
    await page.waitForURL(origin + expected);
  }
  try {
    const admin = await newPage();
    await login(admin, "/pc-admin/", "smoke_staff", "/pc-admin/comments");
    await admin.getByText("评论管理").first().waitFor();
    await admin.goto(origin + "/pc-admin/posts");
    await admin.waitForURL(origin + "/pc-admin/403");
    await admin.getByRole("button", { name: "返回后台" }).click();
    await admin.waitForURL(origin + "/pc-admin/comments");
    await admin.reload();
    await admin.getByText("评论管理").first().waitFor();
    assert.equal(admin.url(), origin + "/pc-admin/comments");
    await admin.close();
    console.log("受限职员登录、越权跳转、回到评论页与刷新通过");

    const page = await newPage();
    const title = page.locator(".post-editor__title-input input");
    const body = page.locator('.post-editor__body [contenteditable="true"]').first();
    const editor = "/mine/editor";
    const back = page.locator(".post-editor__back");
    async function enter(user) {
      await login(page, editor, user, editor);
      await body.waitFor();
      await page.locator(".post-editor > .el-loading-mask").waitFor({ state: "hidden" });
    }
    async function logout() {
      await page.locator("button.action-link--subtle").filter({ hasText: "退出" }).first().click();
      await page.waitForURL(origin + "/");
    }
    await enter("smoke_author");
    await title.fill("甲的本地草稿");
    await body.click();
    await page.keyboard.insertText("正文应完整保留");
    await page.locator(".post-editor__autosave").waitFor();
    const box = page.locator(".el-message-box");
    await back.click();
    await box.getByText("继续编辑").click();
    await box.waitFor({ state: "hidden" });
    assert.equal(page.url(), origin + editor);
    await back.click();
    await box.getByText("离开", { exact: true }).click();
    await page.waitForURL(origin + "/mine");
    await logout();
    await enter("smoke_second");
    assert.equal(await title.inputValue(), "");
    assert.doesNotMatch(await body.innerText(), /正文应完整保留/);
    await back.click();
    await page.waitForURL(origin + "/mine");
    await logout();
    await enter("smoke_author");
    assert.equal(await title.inputValue(), "甲的本地草稿");
    assert.match(await body.innerText(), /正文应完整保留/);
    console.log("真实编辑器、单次离开确认、同浏览器 A→B→A 草稿隔离与恢复通过");

    await page.locator(".post-editor__select .el-select__wrapper").click();
    await page.locator(".el-select-dropdown__item").filter({ hasText: "二级" }).first().click();
    await page.locator(".cover-file-input").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    const img = page.locator(".cover-preview__img");
    await img.waitFor();
    const src = await img.getAttribute("src");
    async function publish(method, pathname) {
      const response = page.waitForResponse(
        (r) => r.request().method() === method && new URL(r.url()).pathname === pathname,
      );
      await page.locator(".post-editor__header-actions .post-editor__btn--primary").click();
      const res = await response;
      assert.equal(res.status(), 200);
      await page.waitForURL(origin + "/mine");
      return (await res.json()).post;
    }
    const post = await publish("POST", "/api/posts");
    assert.match(post.content, /data-post-cover="1"/);
    await page.goto(origin + editor + "/" + post.id);
    await img.waitFor();
    assert.equal(await img.getAttribute("src"), src);
    await page.locator(".cover-preview__actions button").filter({ hasText: "移除" }).click();
    await img.waitFor({ state: "detached" });
    await publish("PUT", "/api/posts/" + post.id);
    const current = (await request("GET", "/posts/" + post.id)).post.content;
    assert.doesNotMatch(current, /data-post-cover|<img/i);
    assert.match(current, /正文应完整保留/);
    await page.goto(origin + "/posts/" + post.id);
    await page.locator(".post-body").getByText("正文应完整保留").first().waitFor();
    await page.goto(origin + editor);
    await body.waitFor();
    assert.equal(await title.inputValue(), "");
    console.log("真实封面上传、发布、回读、移除、再次发布与详情渲染通过");

    // 仅延迟发送，实际请求和响应仍来自生产网关。
    const path = "/posts/" + post.id;
    const updateUrl = origin + "/api" + path;
    await page.goto(origin + editor + "/" + post.id);
    await body.waitFor();
    await title.fill("首个版本");
    const hold = Promise.withResolvers();
    await page.route(
      updateUrl,
      async (route) => {
        await hold.promise;
        await route.continue();
      },
      { times: 1 },
    );
    const sent = page.waitForRequest(updateUrl);
    const response = page.waitForResponse(updateUrl);
    try {
      await page.locator(".post-editor__header-actions .post-editor__btn--primary").click();
      const pending = await sent;
      assert.equal(pending.method(), "PUT");
      assert.equal(pending.postDataJSON().title, "首个版本");
      await title.fill("R&D 与 AI");
      await body.click();
      await page.keyboard.press("End");
      await page.keyboard.insertText("追加正文");
    } finally {
      hold.resolve();
    }
    const saved = await response;
    assert.equal(saved.status(), 200);
    const savedPost = (await saved.json()).post;
    assert.doesNotMatch(savedPost.content, /追加正文/);
    await page.getByText("提交成功，后续修改已保存在本地，请继续编辑").waitFor();
    const viewed = (await request("GET", path)).post;
    assert.equal(viewed.contentVersion, savedPost.contentVersion);
    await page.reload();
    await body.waitFor();
    assert.equal(await title.inputValue(), "R&D 与 AI");
    assert.match(await body.innerText(), /追加正文/);

    // 另一位有权限的编辑者已修改正文，必须由作者明确选择恢复本地副本。
    await request(
      "PUT",
      path,
      { content: "<p>其他编辑者的修改</p>", contentVersion: viewed.contentVersion },
      token,
    );
    await page.reload();
    await box.getByText("恢复本地草稿", { exact: true }).click();
    await body.waitFor();
    assert.match(await body.innerText(), /追加正文/);
    const updated = await publish("PUT", "/api" + path);
    assert.equal(updated.title, "R&D 与 AI");
    assert.match(updated.content, /追加正文/);
    await request("POST", path + "/comments", { content: "1 < 2 && 3 > 2" }, token);
    await page.goto(origin + path);
    await page.getByRole("heading", { name: "R&D 与 AI", exact: true }).first().waitFor();
    await page.locator(".c-body").filter({ hasText: "1 < 2 && 3 > 2" }).first().waitFor();
    assert.deepEqual(errors, []);
    console.log("慢请求追加输入、浏览后恢复、跨版本选择、标题与评论纯文本回读通过");
  } finally {
    await browser.close();
  }
}
