# pc-portal 富文本编辑器接入（Yaniv Editor）

本文说明本仓库 **pc-portal** 如何接入 [`@yanivjs/yaniv-editor`](https://www.npmjs.com/package/@yanivjs/yaniv-editor) **v0.5.5+**（Vue 3 + Tiptap 3），用于帖子新建/编辑与详情展示。

- **存储**：正文以 **HTML 字符串** 入库；封面以专用段落嵌入正文（`data-post-cover`）；图片/视频嵌入正文 HTML。
- **编辑页**：`PostEditorView` 挂载 `YanivEditor`（`mode="edit"`、`preset="full"`），仅订阅 `@update-html`（避免每次击键触发多余的 `getJSON()` 序列化），保存时通过 `getHTML()` / `getText()` 读写与校验。
- **详情页**：`PostDetailView` 挂载零编辑器内核子入口 **`@yanivjs/yaniv-editor/content`** 的 `<YanivContentView>` + `@yanivjs/yaniv-editor/content.css`，内置同构三阶段 HAST 安全清洗、代码高亮与 KaTeX 公式渲染，**不加载 ProseMirror / Tiptap**，也无需宿主手写 DOMPurify。

---

## 概览

| 项           | 说明                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| **接入应用** | `apps/frontend/pc-portal`                                                                         |
| **编辑器包** | `@yanivjs/yaniv-editor`（`package.json` 声明 `^0.5.5`）                                           |
| **发布页**   | `PostEditorView.vue` / `PostEditorCanvas.vue`（`YanivEditor`，`mode="edit"`）                     |
| **详情页**   | `PostDetailView.vue` / `PostArticleBody.vue`（`YanivContentView`，零内核只读展示）                |
| **路由**     | `/mine/editor`（新建）、`/mine/editor/:id`（编辑）；详情 `/posts/:id`                             |
| **页面布局** | 编辑器路由 `meta.blankLayout: true` — 无站点顶栏，全视口沉浸式                                    |
| **UI 框架**  | 站点壳层 **Element Plus**；`yaniv-editor` 自带无头 UI 原语，**无需**安装 Ant Design Vue           |
| **正文存储** | HTML 字符串；入库前 `rest-api` 白名单净化；详情页由 `YanivContentView` 内置同构 HAST 再次安全清洗 |
| **封面**     | 保存前 `mergeCoverIntoContent` 写入 `<p data-post-cover="1">…</p>`                                |
| **本地草稿** | `localStorage`，键 `pc_portal_post_editor_draft:user:{userId}:{id\|new}`                          |

```mermaid
flowchart LR
  subgraph portal [pc-portal]
    Entry["写文章 / 新建 / 编辑"]
    EditorPage["PostEditorView\nYanivEditor (mode=edit)"]
    DetailPage["PostDetailView\nYanivContentView (零内核)"]
    Cover["postEditorCover"]
    Draft["postEditorDraft"]
    Yaniv["@yanivjs/yaniv-editor"]
    YanivContent["@yanivjs/yaniv-editor/content"]
    Entry --> EditorPage --> Yaniv
    EditorPage --> Cover
    EditorPage --> Draft
    DetailPage --> YanivContent
  end
  subgraph api [rest-api]
    ImgUpload["POST /api/uploads"]
    LargeUpload["POST /api/uploads/large/*"]
    Posts["POST/PUT /api/posts"]
    Sanitize["sanitizeHtmlContentForStorage"]
  end
  EditorPage -->|"uploadImage"| ImgUpload
  EditorPage -->|"uploadVideo"| LargeUpload
  Cover -->|"mergeCoverIntoContent"| Posts --> Sanitize
  Sanitize --> DetailPage
```

---

## 接入清单（Checklist）

与当前代码对齐（已落地项勾选）：

- [x] `apps/frontend/pc-portal/package.json` 已声明 `@yanivjs/yaniv-editor@^0.5.5`，`pnpm install` 无报错
- [x] 仅显式声明官方核心 peer（`vue`、`@tiptap/core`、`@tiptap/vue-3`、`@tiptap/starter-kit`、`@tiptap/pm`）与按需可选 peer（`katex`、`docx`、`mammoth`、`file-saver`）；**不**冗余声明扩展包或 Ant Design Vue
- [x] 发布页引入 `@yanivjs/yaniv-editor/style.css` 与 `katex/dist/katex.min.css`；详情页引入 `@yanivjs/yaniv-editor/content.css` 与 `katex/dist/katex.min.css`
- [x] 编辑器路由 meta 含 `blankLayout: true`、`requiresAuth: true`
- [x] 发布页宿主容器使用 `.yaniv-editor-host` 高度契约；详情页自然文档流无需 `.yaniv-editor-host`
- [x] `YanivEditor` / `YanivContentView` 使用 `v-if="!loading"`（详情页另加 `:key="post.id"`）
- [x] 发布页仅订阅 `@update-html`，保存用 `getHTML()`
- [ ] 联调时后端 `rest-api` 与前台 `pc-portal` 均已启动

---

## 依赖与构建

`@yanivjs/yaniv-editor` 通过 **`apps/frontend/pc-portal/package.json`** 安装，当前范围为 `^0.5.5`。

**宿主显式声明的 peer（与上游 `peerDependencies` 精确对齐）**：

| 分类              | 依赖                                                                        | 说明                                      |
| ----------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| **必需核心 peer** | `vue`、`@tiptap/core`、`@tiptap/vue-3`、`@tiptap/starter-kit`、`@tiptap/pm` | 保证应用与编辑器共享同一套 Tiptap/PM 实例 |
| **可选功能 peer** | `katex`、`docx`、`mammoth`、`file-saver`                                    | 数学公式渲染、Word 导入导出               |

> 其余 `@tiptap/extension-*`、`linkifyjs`、`lowlight`、`reka-ui` 等由 `@yanivjs/yaniv-editor` 自身 `dependencies` 管理，宿主无需手动平铺。浮层统一挂在 `.yaniv-editor__overlay-portal`（不挂 `document.body`），可用 `:z-index-base`（默认 `1000`）与宿主层级协商；详见上游 [Z-Index 与浮层](https://yanivwang.github.io/yaniv-editor/guide/z-index.html)。

### 启动联调

```bash
pnpm rest-api:dev
pnpm pc-portal:dev
```

登录后访问：

| 场景     | 宿主 Vite                           | Docker 网关（`GATEWAY_HOST_PORT` 默认 2026） |
| -------- | ----------------------------------- | -------------------------------------------- |
| 写文章   | `http://localhost:5173/mine/editor` | `http://127.0.0.1:2026/mine/editor`          |
| 帖子详情 | `http://localhost:5173/posts/:id`   | `http://127.0.0.1:2026/posts/:id`            |

---

## 应用启动配置（main.ts）

站点壳层使用 Element Plus。启动顺序：Pinia → `bootstrapSession()` → Router → Element Plus → mount。**会话恢复必须先于 `app.use(router)`**（避免首次导航时访问令牌尚未从 HttpOnly 刷新 Cookie 恢复而被误判为未登录），且使用异步 IIFE 避免顶层 `await` 抬高浏览器构建目标：

```ts
import ElementPlus from "element-plus";
import zhCn from "element-plus/es/locale/lang/zh-cn";
// ...

const app = createApp(App as Component);
app.use(createPinia());

void (async () => {
  await useAuthStore().bootstrapSession();
  app.use(router);
  app.use(ElementPlus, { locale: zhCn });
  app.mount("#app");
})();
```

完整实现见 [`main.ts`](../apps/frontend/pc-portal/src/main.ts)。

---

## 编辑器与只读展示配置模型

| 维度     | 发布页（`PostEditorCanvas.vue`）                            | 详情页（`PostArticleBody.vue`）                          |
| -------- | ----------------------------------------------------------- | -------------------------------------------------------- |
| **组件** | `YanivEditor`（`@yanivjs/yaniv-editor`）                    | `YanivContentView`（`@yanivjs/yaniv-editor/content`）    |
| **样式** | `@yanivjs/yaniv-editor/style.css`                           | `@yanivjs/yaniv-editor/content.css`                      |
| **配置** | `mode="edit"`、`preset="full"`、`:features="{ ai: false }"` | `as="div"`、`appearance="default"`、`color-mode="light"` |
| **上传** | `upload-image` / `upload-video`                             | 无（只读）                                               |
| **事件** | `@update-html`（脏标记 / 本地草稿）                         | 无                                                       |

### 发布页

[`PostEditorCanvas.vue`](../apps/frontend/pc-portal/src/views/post-editor/components/PostEditorCanvas.vue)：

```vue
<YanivEditor
  v-if="!loading"
  ref="editorRef"
  mode="edit"
  preset="full"
  appearance="default"
  color-mode="light"
  :features="{ ai: false }"
  locale="zh-CN"
  :initial-content="initialContent"
  :upload-image="handleUploadImage"
  :upload-video="handleUploadVideo"
  @update-html="emit('contentChange', $event)"
/>
```

### 详情页

[`PostArticleBody.vue`](../apps/frontend/pc-portal/src/views/post-detail/components/PostArticleBody.vue)：剥离封面块后直接交给零内核 `<YanivContentView>`，内部完成安全清洗、代码高亮与 KaTeX 公式渲染，不加载任何编辑器内核：

```vue
<YanivContentView
  v-if="!loading"
  :key="post.id"
  as="div"
  :content="bodyHtml"
  appearance="default"
  color-mode="light"
/>
```

### 读写约定

| 操作     | 方式                                                                  |
| -------- | --------------------------------------------------------------------- |
| 加载正文 | `:initial-content` 传 HTML；编辑态经 `parseEditorContent` 剥离封面块  |
| 内容变更 | 仅订阅 `@update-html`（按需惰性序列化，避免每次击键白跑 `getJSON()`） |
| 保存正文 | `mergeCoverIntoContent(getHTML(), coverUrl, title)` 后提交            |
| 空校验   | `isPostEditorBodyEmpty(html, plain)`（含图片/表格等非文本块）         |
| 延迟挂载 | `v-if="!loading"`；详情页另用 `:key="post.id"` 切换文章时重置         |

---

## 封面

封面不单独占 API 字段，而是写入正文首部专用段落，供列表 `cardCoverUrl` 读取首张图。编辑器和详情页只将开头带有 `data-post-cover="1"` 且仅含一张图片的段落作为独立封面。没有标记的历史图片按普通正文保留。

| 函数                    | 作用                                      |
| ----------------------- | ----------------------------------------- |
| `parseEditorContent`    | 加载时分离 `coverUrl` 与 `bodyHtml`       |
| `mergeCoverIntoContent` | 保存前插入 `<p data-post-cover="1">…</p>` |
| `stripPostCoverBlock`   | 去掉首部封面段                            |
| `validateCoverFile`     | JPG/PNG，最大 5MB                         |

实现：[`postEditorCover.ts`](../apps/frontend/pc-portal/src/utils/postEditorCover.ts)

---

## 本地草稿

只读写当前账号对应的草稿。旧键无法确定归属，保留原数据，不自动恢复或清除。

| 项       | 说明                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------- |
| 存储键   | `pc_portal_post_editor_draft:user:{userId}:{postId}` 或 `…:{userId}:new`                              |
| 字段     | `title`、`categoryId`、`published`、`coverUrl`、`contentHtml`、`savedAt`、`baseVersion`（编辑态可选） |
| 读写 API | `readPostEditorDraft` / `writePostEditorDraft` / `clearPostEditorDraft`                               |
| 触发     | `@update-html` 与表单字段变更后防抖写入（约 2s）；成功保存后清除                                      |

实现：[`postEditorDraft.ts`](../apps/frontend/pc-portal/src/utils/postEditorDraft.ts)

---

## 页面布局

发布页宿主须满足 `.yaniv-editor-host` 高度契约（见 yaniv-editor `document-layout.css`），父级 flex 链每级 `min-height: 0`。详情页采用零内核 `<YanivContentView>`，按普通文档流自然排版即可。

---

## 媒体上传

| 类型 | 接口                        | 编辑器 prop                 |
| ---- | --------------------------- | --------------------------- |
| 图片 | `POST /api/uploads`         | `:upload-image`             |
| 视频 | `POST /api/uploads/large/*` | `:upload-video`（必须提供） |
| 封面 | `POST /api/uploads`         | 发布页单独上传控件          |

实现：[`usePostMediaUpload.ts`](../apps/frontend/pc-portal/src/utils/usePostMediaUpload.ts)

---

## 正文安全

- 入库：[`content-safety.ts`](../apps/backend/rest-api/src/utils/content-safety.ts)
- 详情页展示：`@yanivjs/yaniv-editor/content` 内置不可绕过的同构三阶段 HAST 清洗（剥离脚本、危险属性、危险 URL 协议与 DOM Clobbering，同时保留合法图片尺寸与表格合并单元格属性）
- 数学公式：发布页与详情页均引入 `katex/dist/katex.min.css`

---

## 路由与入口

| UI 入口              | 路由 name                    | path               | 备注                           |
| -------------------- | ---------------------------- | ------------------ | ------------------------------ |
| 顶栏「写文章」       | `editor-new`                 | `/mine/editor`     | `requiresAuth` + `blankLayout` |
| 我的文章 → 新建/编辑 | `editor-new` / `editor-edit` | 同上 / `:id`       | 同上                           |
| 详情页 → 编辑        | `editor-edit`                | `/mine/editor/:id` | 作者本人                       |
| 帖子详情             | `post-detail`                | `/posts/:id`       | `YanivContentView` 只读渲染    |

其它 pc-portal 路由（与编辑器无关，完整清单见 [`router/index.ts`](../apps/frontend/pc-portal/src/router/index.ts)）：

| path                    | name                 | 说明                                                       |
| ----------------------- | -------------------- | ---------------------------------------------------------- |
| `/`                     | `home`               | 首页                                                       |
| `/search`               | `search`             | 搜索                                                       |
| `/login` · `/register`  | `login` · `register` | `guestOnly`：已登录会被重定向到 `/`                        |
| `/mine`                 | `mine`               | 我的文章，`requiresAuth`                                   |
| `/favorites`            | `favorites`          | 我的收藏，`requiresAuth`                                   |
| `/mine/profile`         | `profile`            | 个人资料，`requiresAuth`                                   |
| `/mine/profile/edit`    | `profile-edit`       | 编辑资料，`requiresAuth`                                   |
| `/demo/category-feed`   | `category-feed-demo` | 分类 Feed UI 演示，`blankLayout`，本地 demo 数据、无需登录 |
| `/test/big-file-upload` | `big-file-upload`    | 大文件分片演示，`requiresAuth`                             |

---

## 关键源码

| 用途       | 路径                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| 发布页     | `apps/frontend/pc-portal/src/views/PostEditorView.vue`                          |
| 写作画布   | `apps/frontend/pc-portal/src/views/post-editor/components/PostEditorCanvas.vue` |
| 详情展示   | `apps/frontend/pc-portal/src/views/post-detail/components/PostArticleBody.vue`  |
| 封面       | `apps/frontend/pc-portal/src/utils/postEditorCover.ts`                          |
| 本地草稿   | `apps/frontend/pc-portal/src/utils/postEditorDraft.ts`                          |
| 路由       | `apps/frontend/pc-portal/src/router/index.ts`                                   |
| 媒体上传   | `apps/frontend/pc-portal/src/utils/usePostMediaUpload.ts`                       |
| 入库白名单 | `apps/backend/rest-api/src/utils/content-safety.ts`                             |
| 启动入口   | `apps/frontend/pc-portal/src/main.ts`                                           |

---

## 常见问题

### 画布区域塌陷

检查发布页 `.yaniv-editor-host` 与父级 `min-height: 0` flex 链。

### 编辑已有文章时正文为空

确认 `v-if="!loading"`，数据加载完再挂载编辑器。

### 媒体不显示

`src` 须为 `/uploads/...`，不能是外链或 Base64。

### 有图无字仍提示正文为空

确认使用 `isPostEditorBodyEmpty`，勿仅用 `getText().trim()`。

### 浮层被宿主 UI 挡住 / 层级错乱

浮层挂在编辑器内 overlay portal。默认 `zIndexBase=1000`，编辑器内最高约 **1100**（`base + 100`）。本仓离开确认等使用 Element Plus `ElMessageBox`（默认 z-index 从 **2000** 起），一般可盖住编辑器浮层；若自定义宿主弹层需盖住编辑器，z-index 应 **> 1100**，或调低 `:z-index-base`。

---

## 相关文档

- [yaniv-editor npm 包](https://www.npmjs.com/package/@yanivjs/yaniv-editor)
- [yaniv-editor 在线文档](https://yanivwang.github.io/yaniv-editor/)
- [OpenAPI 契约](./openapi.yaml)
