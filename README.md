# express-vue3-monorepo

<div align="center">

🚀 **企业级 Express + Vue 3 Monorepo 全栈模板**

基于 **pnpm workspace** 的单体仓库：**Express REST API**（`apps/backend/rest-api`）、**Vue 3 / Vite** 前台与管理端（`apps/frontend/pc-portal`、`pc-admin`），共享逻辑置于 **`packages/*`**；根目录编排脚本、Docker Compose、统一代码规范与提交约定。

[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/) [![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)](https://expressjs.com/) [![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/) [![pnpm workspace](https://img.shields.io/badge/pnpm-workspace-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/workspaces) [![Node.js ≥22](https://img.shields.io/badge/Node.js-%E2%89%A522-green?logo=node.js&logoColor=white)](https://nodejs.org/)

[**OpenAPI 契约**](docs/openapi.yaml) · [**首个管理员说明**](docs/admin-bootstrap.md) · [**权限路由对照**](docs/admin-permissions.md) · [**富文本编辑器接入**](docs/pc-portal-yaniv-editor.md)

</div>

---

## 目录

- [核心亮点](#核心亮点)
- [界面预览（pc-portal）](#界面预览pc-portal)
- [界面预览（pc-admin）](#界面预览pc-admin)
- [技术栈](#技术栈)
- [适用场景](#适用场景)
- [环境要求](#环境要求)
- [快速开始](#快速开始)
  - [首个超级管理员（bootstrap）](#首个超级管理员bootstrap)
- [常用命令](#常用命令)
- [类目种子与合成帖子（推荐）](#类目种子与合成帖子推荐)
  - [空库到完整合成数据（推荐顺序）](#空库到完整合成数据推荐顺序)
- [核心目录结构](#核心目录结构)
- [Workspace 包命名](#workspace-包命名)
- [类型检查：`typecheck` 与 `typecheck:solution`](#类型检查typecheck-与-typechecksolution)
- [代码质量与提交约定](#代码质量与提交约定)
- [API 契约与 Swagger](#api-契约与-swagger)
  - [上传接口（普通配图与大文件分片）](#上传接口普通配图与大文件分片)
- [Docker 开发 / 测试 / 生产](#docker-开发--测试--生产)
- [CODEOWNERS](#codeowners)
- [npm 镜像与安全](#npm-镜像与安全)
- [文档与契约文件](#文档与契约文件)

---

## 核心亮点

| 维度              | 说明                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo 全栈** | pnpm workspace 管理后端 REST、PC 门户、管理端与 `packages`，依赖与脚本同仓对齐                                                                                                                                              |
| **pnpm catalog**  | 在 workspace 层面集中约束版本，`pnpm-lock.yaml` 为准，降低多包漂移                                                                                                                                                          |
| **共享层**        | `shared`（前后端 PC 会话/HTTP/类型）、`request-core`（axios 核心，经 shared 封装）；`js-bridge`、`web-monitor` 为独立 workspace 库，**当前前端 app 尚未接入**                                                               |
| **契约与文档**    | OpenAPI 3.0（[`docs/openapi.yaml`](docs/openapi.yaml)）+ 运行时 Swagger UI（`/api-docs`）                                                                                                                                   |
| **Docker 网关**   | Compose 一体拉起 **MySQL**、**Redis**、**rest-api**、**pc-portal**、**pc-admin** 与 **Nginx**；浏览器单端口访问（默认网关 **2026**），门户 `/`、管理端 **`/pc-admin/`**、API `/api` 等同源                                  |
| **工程规范**      | ESLint 9 flat、typescript-eslint、Prettier、Stylelint、Husky、lint-staged、Commitlint（Conventional Commits）                                                                                                               |
| **质量门禁**      | `pnpm verify` 与生产依赖审计、独立 MySQL/Redis 集成测试、开发和生产镜像构建、生产网关 Chromium 验收                                                                                                                         |
| **数据与链路**    | Sequelize + MySQL，**表结构由 `src/migrations/*` 版本化管理**（不再使用 `sequelize.sync()`）；**Redis**（访问令牌黑名单、刷新令牌、RBAC 缓存）；**类目**与 **合成灌帖** 见 `pnpm db:seed-categories` 与 `pnpm db:seed-post` |

---

## 界面预览（pc-portal）

以下截图为 **`apps/frontend/pc-portal`**（示例站点「码笺」）运行效果，便于直观了解门户形态；主题、文案与数据以你本地环境与种子脚本为准。

### 首页 · 文章列表（最新）

![pc-portal 首页最新文章列表](docs/pc-portal-screenshots/home-feed-latest.png)

_全局导航、搜索与「最新 / 热门」切换下的文章卡片流：标题、摘要、作者、日期、分类标签、评论/收藏/点赞概览与配图。_

### 首页 · 左侧分类导航

![pc-portal 首页与分类侧栏](docs/pc-portal-screenshots/home-with-categories.png)

_「分类」侧栏快速切换 IT 子类目，列表区仍以最新/热门 Tab 展示文章卡片。_

### 文章详情

![pc-portal 文章详情页](docs/pc-portal-screenshots/article-detail.png)

_正文排版（含标题层级与列表）、元信息（作者、时间、字数、分类）、阅读/评论/收藏/点赞统计，以及赞踩/收藏操作；右侧为推荐阅读。_

### 评论与推荐阅读

![pc-portal 评论与推荐阅读](docs/pc-portal-screenshots/article-comments.png)

_评论发表、字数限制、时间正/倒序；支持回复与删除；同页继续展示推荐阅读侧栏。_

### 写文章（编辑器）

![pc-portal 写文章](docs/pc-portal-screenshots/article-editor.png)

_Yaniv Editor（`@yanivjs/yaniv-editor@^0.5.5`）：`/mine/editor` 写文章（`YanivEditor` + 本地草稿/发布），`/posts/:id` 详情以零内核 `YanivContentView`（`@yanivjs/yaniv-editor/content`）渲染；正文 HTML 入库。接入说明见 [`docs/pc-portal-yaniv-editor.md`](docs/pc-portal-yaniv-editor.md)。_

### 我的文章

![pc-portal 我的文章](docs/pc-portal-screenshots/my-articles.png)

_已发布文章列表，展示状态、时间与分类，可从列表进入编辑。_

### 我的收藏

![pc-portal 我的收藏](docs/pc-portal-screenshots/my-favorites.png)

_收藏文章以卡片形式展示摘要、作者、日期、分类与互动数据，便于回顾。_

### 门户特色 · 大文件分片上传（演示）

门户提供独立的 **大文件分片上传演示页**（`apps/frontend/pc-portal/src/views/large-file-upload/`），路由 **`/test/big-file-upload`**，**须登录**。单文件上限与后端共享常量一致（当前 **1024MB / 1GiB**，见 `LARGE_UPLOAD_MAX_FILE_BYTES`），默认 **5MB** 一片、最多 **4 路并发** 上传；合并后的资源形如 **`/uploads/large/…`**。

![pc-portal 大文件分片上传演示](docs/pc-portal-screenshots/large-upload-demo.png)

_左侧为演示表单与进度：**选择文件 → 开始上传**，分片阶段可 **暂停 / 继续**，展示 **MD5 计算耗时** 与 **自开始到结束的总耗时**，完成后给出成品链接；刷新后再次选择 **同名、同大小、同 lastModified** 的文件可依赖 **`localStorage` 中的 `uploadId`** 自动 **断点续传**。右侧开发者工具可见其调用 **`POST /api/uploads/large/init`**、**`GET …/status`** 与按索引上传分片等与 OpenAPI 一致的链路。另有类目 Feed **UI 演示**路由 **`/demo/category-feed`**（**无需登录**，当前使用本地 demo 数据，blankLayout；接入后端时可在 composable 中替换数据源）。_

**能力要点简述**

| 能力                        | 说明                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **分片 + 可控并发**         | 大文件切成小块上传，默认 5MB、并发 4，降低单次请求体积与失败后重试成本                                                  |
| **整文件 MD5（含 Worker）** | 上传前计算整文件哈希，后端可据此做校验；与 **全局秒传**（`init` 带 `fileMd5` 且命中服务端索引）对齐                     |
| **分片校验**                | 各分片附带 MD5（如请求头 **`X-Chunk-Md5`**），与 REST 实现对齐                                                          |
| **断点续传**                | 服务端 **`GET …/status`** 返回未完成分片索引；前端按 **文件名 + size + lastModified** 持久化 **`uploadId`**，刷新后可续 |
| **可观测耗时**              | 区分 **哈希阶段耗时** 与 **全流程墙钟耗时**，便于评估网络与预处理开销                                                   |

REST 契约与限额详见本文档小节 [上传接口（普通配图与大文件分片）](#上传接口普通配图与大文件分片)。

---

## 界面预览（pc-admin）

以下截图为 **`apps/frontend/pc-admin`** 管理后台运行效果，便于了解帖子、类目、评论与 RBAC 等运维能力；主题、数据与权限以你本地环境与账号为准。

### 帖子管理 · 列表与筛选

![pc-admin 帖子管理列表](docs/pc-admin-screenshots/1.png)

_侧栏进入「帖子管理」：支持关键词、公开状态、叶子分类与作者筛选；表格展示 ID、标题、分类、作者、发布开关，可对单行执行编辑、管理评论或删除；底部分页汇总条数。_

### 帖子管理 · 编辑帖子

![pc-admin 编辑帖子弹窗](docs/pc-admin-screenshots/2.png)

_「编辑」打开弹窗：维护标题、正文 HTML、叶子分类与发布状态，确认后保存。_

### 分类管理 · 树形类目

![pc-admin 分类管理](docs/pc-admin-screenshots/4.png)

_「分类管理」：可新建一级分类，在一级下新建二级叶子类目；表格展示名称、排序、层级，并支持编辑与删除，适合与门户侧栏类目结构对齐。_

### 评论管理

![pc-admin 评论管理](docs/pc-admin-screenshots/3.png)

_「评论管理」：按帖子 id、作者 id 与正文关键字筛选；列表展示评论预览、作者、所属帖子与标题，可对单条评论删除。_

### 系统管理 · 角色列表

![pc-admin 角色管理列表](docs/pc-admin-screenshots/5.png)

_「系统管理 → 角色管理」：新建自定义角色；表格列出 slug、名称、用户数、职员标识、是否内置、权限数量，可进入权限矩阵或删除（内置角色策略以实现为准）。_

### 系统管理 · 权限矩阵

![pc-admin 角色权限矩阵](docs/pc-admin-screenshots/6.png)

_「权限矩阵」弹窗：为指定角色勾选一般权限（读写类目、评论、门户用户、帖子等）与危险权限分组（删除、角色管理等），并可切换职员身份。_

---

## 技术栈

| 类别       | 技术                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 后端       | Node.js、Express（ESM）、TypeScript、Sequelize（迁移版本化）、MySQL、**Redis**（令牌黑名单 / 刷新令牌 / RBAC 缓存）、短时效 JWT + 可撤销刷新令牌、Zod                                                                                                                                                                                                                          |
| 前端       | Vue 3、Vite、TypeScript、Pinia、Vue Router（pc-portal 等与 shared 对齐的栈，含 Element Plus 等）                                                                                                                                                                                                                                                                               |
| 共享包     | `@express-vue3-monorepo/*`：`shared`、`request-core`（已用于 pc-portal / pc-admin）；`js-bridge`、`web-monitor`（workspace 库，**待接入**）                                                                                                                                                                                                                                    |
| 工程化     | pnpm workspace、pnpm catalog、ESLint、typescript-eslint、Prettier、Stylelint、Husky、lint-staged、Commitlint                                                                                                                                                                                                                                                                   |
| 契约与观测 | OpenAPI 3.0、Swagger UI；`web-monitor` 提供 Web Vitals / 客户端错误上报（可选接入）                                                                                                                                                                                                                                                                                            |
| 测试       | `pnpm test` 并行跑全仓单测（rest-api + pc-portal + pc-admin + shared + js-bridge，无外部依赖；`pnpm test:all` 追加 `scripts/ci-editor/install.test.mjs`，构成 `verify` 一环）；`pnpm test:integration` 跑集成测试，需真实 MySQL + Redis，拉起完整应用打真实 HTTP；前端两个 app 用 Vitest + `@vue/test-utils` + happy-dom 做组件行为测试，见 CONTRIBUTING「组件重构与测试基线」 |

---

## 适用场景

- 需要用 **单一仓库** 同时维护 **REST API** 与 **Vue 3 多端前台/后台**，并希望共享请求、类型与工程配置的团队或个人。
- 希望 **Compose 一键** 对齐本地/网关开发体验，或与 CI 共用同一套 `pnpm` / `docker:*` 脚本的场景。

---

## 环境要求

| 依赖             | 版本 / 说明                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Node.js          | ≥ `22.12.0`（根目录 `.nvmrc` 可为 **22**，与 Dockerfile 对齐时推荐）                                 |
| pnpm             | ≥ `10.17.0`（与根 [`package.json`](package.json) 中 `packageManager` 一致；**请勿混用** npm / yarn） |
| Docker / Compose | 使用 `pnpm docker:*` 拉起栈时需要；镜像栈内含 MySQL、Redis、网关等                                   |

---

## 快速开始

```bash
# 进入仓库根目录
cd express-vue3-monorepo

# 安装依赖
pnpm install

# 推荐：数据库 + rest-api + pc-portal + 网关（单端口浏览器访问）
pnpm docker:dev

# 或在宿主调试（须本机可达 **MySQL** 与 **Redis**，或等价连接串；参见下文 Docker 小节）
pnpm rest-api:dev
pnpm pc-portal:dev
pnpm pc-admin:dev
```

仓库根**已跟踪提交**一份 **`.env.development`**（`.gitignore` 中以 `!.env.development` 放行），可直接跑起来；**其中的口令是公开可见的示例值，仅供一次性本地试跑**，请在任何共享环境中先行替换，或改用不入库的 **`.env.development.local`** 覆盖。加载顺序与 `APP_ENV` / `NODE_ENV` 约束见 `apps/backend/rest-api/src/env.ts`。至少需要下列变量：

| 变量                                                     | 说明                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `JWT_SECRET`                                             | 必填，长度 ≥ 32                                                                                                                                                                                                                                                                                                                                  |
| `REDIS_URL`                                              | 必填；例如 `redis://:密码@127.0.0.1:6379`。Docker Compose 开发栈中 **`REDIS_URL`** 常由 [`docker-compose.base.yaml`](docker/docker-compose.base.yaml) 注入（`REDIS_PASSWORD` 来自 `.env.development`）；宿主直连 Redis 时须自填                                                                                                                  |
| `REDIS_PASSWORD`                                         | 使用 **`pnpm docker:*`** 时须在 `.env.development` 配置（供 **redis** 容器 `requirepass` 与拼接 **`REDIS_URL`**）；仅用宿主服务、`REDIS_URL` 已含口令时可不单独使用本变量                                                                                                                                                                        |
| `DB_HOST`、`DB_USER`、`DB_PWD`、`DB_NAME`                | 必填；`DB_PORT` 缺省 3306                                                                                                                                                                                                                                                                                                                        |
| `ADMIN_BOOTSTRAP_USERNAME`、`ADMIN_BOOTSTRAP_PASSWORD`   | 首个 `super_admin` 及合成链路默认登录依赖；**源码内无硬编码账号**，但仓库跟踪的 `.env.development` 已带一组示例口令，**共享环境务必替换**                                                                                                                                                                                                        |
| `DB_AUTO_MIGRATE`                                        | 可选；默认启动时自动执行迁移（多副本由 MySQL 命名锁串行化）。设为 **`0`** 则跳过，改由部署流水线执行 `pnpm db:migrate`                                                                                                                                                                                                                           |
| `ACCESS_TOKEN_TTL_SECONDS` / `REFRESH_TOKEN_TTL_SECONDS` | 可选；访问令牌与刷新令牌有效期，默认 **900**（15 分钟）/ **604800**（7 天）                                                                                                                                                                                                                                                                      |
| `AUTH_COOKIE_SECURE`                                     | 可选；刷新令牌 Cookie 是否要求 HTTPS：`1`/`true` 恒开、`0`/`false` 恒关、**`auto`** 按本次请求是否 HTTPS 判定（需配 `TRUST_PROXY` 才能识别 `X-Forwarded-Proto`）。生产默认开启；本地 http 调试默认关闭。**若生产入口只有明文 HTTP，恒开会让浏览器静默丢弃该 Cookie（表现为「能登录、刷新页面即掉登录态」），此时应在网关终止 TLS 或改用 `auto`** |
| `REFRESH_ROTATION_GRACE_SECONDS`                         | 可选；刷新令牌轮换后的并发宽限秒数，默认 **30**。多标签页/门户与管理端共用同一枚刷新 Cookie，窗口内的重复提交按**幂等重放**处理——原样返回当初那一枚继任令牌，既不判重放也不补发新的；设 **`0`** 为严格模式                                                                                                                                       |
| `REFRESH_SESSION_ABSOLUTE_TTL_SECONDS`                   | 可选；**绝对会话寿命**（秒），默认 **2592000（30 天）**，`0` 关闭。滑动过期单独用是有洞的：每轮换一次就重置一次有效期，只要保持每周刷新就能无限期续下去。这条硬线让每次登录到点必须重新输密码                                                                                                                                                    |
| `API_DOCS_ENABLED`                                       | 可选；是否挂载 `/api-docs` 与 `/openapi.yaml`。**未设置时生产关闭、其余环境开启**。openapi.yaml 是最完整的一份攻击面清单，生产需要时显式设 `1`，并让入口只经内网/鉴权后可达                                                                                                                                                                      |
| `RATE_LIMIT_GLOBAL_MAX` 等 `RATE_LIMIT_*`                | 可选；限流阈值，默认全局 15 分钟 / 1000 次、注册登录 1 分钟 / 10 次、刷新接口 1 分钟 / 30 次（只统计**携带了刷新 Cookie** 的失败请求；没带凭证的尝试不占额度，否则匿名访客的首屏会把桶吃满）。**计数存于 Redis（key 前缀 `rl:`），多副本共用同一个桶**；Redis 异常时放行并记 error 日志，不因限流把请求打成 500                                  |
| `SHUTDOWN_TIMEOUT_MS`                                    | 可选；收到 SIGTERM 后等待在途请求收尾的上限，默认 **8000**；须小于编排层宽限期（`docker stop` 默认 10s）                                                                                                                                                                                                                                         |
| `SHUTDOWN_DRAIN_MS`                                      | 可选；**摘流量等待**（毫秒），默认 **0**。收到 SIGTERM 后 `/ready` 立刻返回 503，但探针是轮询的——翻完就关监听会让编排层来不及摘除本实例，滚动更新期间出现零星 502。该值即留给编排层「看见并摘掉」的时间，取略大于一个就绪探针周期。单机 Compose 无需，K8s/多副本应显式配置                                                                       |
| `LOG_TO_FILE`                                            | 可选；设为 **`1`** 时 winston 日志额外落盘到 `apps/backend/rest-api/logs/`（见 `src/utils/logger.ts`）。默认只走 stdout（容器内写文件既看不到也留不住）                                                                                                                                                                                          |

Compose 默认将 MySQL 的 Unix socket 目录只读挂载给后端（`DB_SOCKET_PATH=/var/run/mysqld/mysqld.sock`），不共享数据目录。宿主机直接连 MySQL 8.4 时，可指定本机 socket 路径，或用 `DB_SERVER_PUBLIC_KEY_FILE` 指向通过可信途径取得的服务器公钥文件，两项互斥。项目默认保留 mysql2 的连接校验。连接本仓开发容器时可通过 `docker cp express-vue3-monorepo-mysql-dev:/var/lib/mysql/public_key.pem "$HOME/evm-dev-public.pem"` 获取该实例的公钥，然后将公钥绝对路径传给宿主机进程。重建 MySQL 数据卷后需要更新公钥。

若仅在 **宿主** 调试后端进程，可先 **`pnpm docker:dev`** 保持 **MySQL / Redis**，[`docker/docker-compose.dev.yaml`](docker/docker-compose.dev.yaml) 默认映射 **`3306:3306`** 与 **`6379:6379`** 到宿主；`.env.development` 设 **`DB_HOST=127.0.0.1`**，并配置 **`REDIS_URL`**（口令与 compose 中 **`REDIS_PASSWORD`**、本机 Redis 一致），再执行 **`pnpm rest-api:dev`**。不需要暴露端口时可自行注释对应 `ports`。

**pc-portal / pc-admin 前端环境**（各 app 目录下的 `.env.development`，示例见 [`apps/frontend/pc-portal/.env.example`](apps/frontend/pc-portal/.env.example)）：

| 变量                       | 说明                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL`        | 留空时使用相对路径 `/api`、`/uploads`（经 Vite proxy 或 Docker 网关同源）；宿主直连后端时可设为 `http://127.0.0.1:3000`              |
| `VITE_DEV_PROXY_TARGET`    | Vite dev 将 `/api`、`/uploads`、`/openapi.yaml` 反代到此 origin（默认 `http://127.0.0.1:3000`；Compose 内为 `http://rest-api:3000`） |
| `VITE_DEV_HMR_CLIENT_PORT` | Docker 网关模式下 HMR WebSocket 端口，通常与 **`GATEWAY_HOST_PORT`**（默认 **2026**）一致；Compose 开发栈会注入                      |
| `VITE_ADMIN_BASE`          | **仅 pc-admin**：生产/网关子路径 base，Compose 与生产镜像为 **`/pc-admin/`**；宿主单独 `pnpm pc-admin:dev` 时可不设（默认 `/`）      |

两前端 app 的**访问令牌只保存在内存中**（`shared` 的 `createTokenStorage`），不写 Cookie 也不写 localStorage——凡是 JS 读得到的地方，XSS 就读得到。会话延续由服务端下发的 **HttpOnly + SameSite=Strict** 刷新令牌 Cookie（`evm_refresh_token`）承担：页面加载时 `createAppPcHttp` 的 `restoreSession()` 静默换回访问令牌，令牌过期时 `request-core` 自动刷新并重放原请求。管理端 dev 端口 **5174**，门户 **5173**。

### 首个超级管理员（bootstrap）

库中尚无 `super_admin` 时，启动流程中的 `bootstrapRbacIfNeeded()` 会用根目录 **`ADMIN_BOOTSTRAP_*`** 创建首个超级管理员（bcrypt）。也可幂等补账号：根目录 **`pnpm --filter @express-vue3-monorepo/rest-api exec tsx scripts/ensure-super-admin.ts`**，或在 `apps/backend/rest-api` 执行 **`pnpm exec tsx scripts/ensure-super-admin.ts`**。**详情：** [`docs/admin-bootstrap.md`](docs/admin-bootstrap.md)。

---

## 常用命令

| 功能                                                       | 命令                                                                                                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 并行对所有含 `dev` 的包执行 dev                            | `pnpm dev`                                                                                                                             |
| 宿主运行后端                                               | `pnpm rest-api:dev` / `pnpm rest-api:dev:debug` / `pnpm rest-api:start`                                                                |
| 宿主运行前端                                               | `pnpm pc-portal:dev` / `pnpm pc-admin:dev`                                                                                             |
| 删库并重建 MySQL 库（`DROP DATABASE` + `CREATE`）          | `pnpm db:drop-create`（或 filter 同包 `db:drop-create`）                                                                               |
| 执行数据库迁移 / 查看状态 / 回滚一步                       | `pnpm db:migrate` / `pnpm db:migrate:status` / `pnpm db:migrate:undo`                                                                  |
| 仅 MySQL 索引去重（历史库补救用；新库已由迁移 0002 根治）  | `pnpm db:dedupe-indexes`                                                                                                               |
| 写入 IT 示例类目（会 `connectDatabase`；仅空类目表时写入） | `pnpm db:seed-categories`                                                                                                              |
| 幂等创建/更新超级管理员                                    | `pnpm --filter @express-vue3-monorepo/rest-api exec tsx scripts/ensure-super-admin.ts`                                                 |
| 单元测试                                                   | `pnpm test`（全仓并行：rest-api + pc-portal + pc-admin + shared + js-bridge；无需外部依赖）；`pnpm test:all` 追加 `ci-editor` 校验单测 |
| 集成测试（需 MySQL + Redis）                               | `pnpm test:integration`                                                                                                                |
| 类型检查（全仓权威入口）                                   | `pnpm typecheck`                                                                                                                       |
| 纯 TS workspace 包的 `tsc -b` 构图                         | `pnpm typecheck:solution`                                                                                                              |
| 仅 packages 并行 typecheck                                 | `pnpm typecheck:packages`                                                                                                              |
| Lint / 样式 / 格式                                         | `pnpm lint` · `pnpm lint:style` · `pnpm format`（及对应 `:fix` / `:check`）                                                            |
| 提交前全套校验                                             | `pnpm verify`                                                                                                                          |
| Docker 开发栈                                              | `pnpm docker:dev` / `pnpm docker:dev:down` / `pnpm docker:dev:debug`                                                                   |
| 容器内 pnpm                                                | `pnpm docker:install` / `pnpm docker:pnpm`                                                                                             |
| Docker 测试 / 生产                                         | `pnpm docker:test` / `pnpm docker:prod`                                                                                                |
| **清帖 + 合成灌帖（HTTP，不含类目）**                      | `pnpm db:seed-post`（须 **API 已启动** 且已 **`pnpm db:seed-categories`** 或已有等价类目）                                             |

### 公开 CI 与本地验收

- 本地默认从 Verdaccio 安装编辑器。公开 CI 取 [编辑器 v0.5.5 源码](https://github.com/YanivWang/yaniv-editor/tree/b39c814ec03ecfec3761d1dbe156dd8658569886)，按其锁文件构建，再用 `npm pack --ignore-scripts` 打包。只有 SHA-512 与本项目锁文件完全一致时，才从临时回环地址提供给 pnpm。CI 不访问开发机私仓，不需要 npm 密钥。升级编辑器时同步更新工作流里的提交、包文件名及私包白名单。
- 运行 `pnpm test:deployment` 需要 Docker Compose v2、`pnpm exec playwright install chromium` 和本地三个镜像 `evm/rest-api:ci`、`evm/pc-portal:ci`、`evm/pc-admin:ci`。可用 `SMOKE_TAG` 指定其他测试标签。脚本以随机项目名启动隔离的 MySQL、Redis 和生产网关，仅监听本机临时端口，结束时移除本次项目及匿名卷。
- 生产镜像必须带上 `apps/backend/rest-api/config/sensitive-words.txt`。缺失或不可读会阻止启动。仓库自带测试词用于验证打包和读取，正式词表由部署方维护。

### 数据库升级

本次升级包含 `0005` 和 `0006`。上线前备份数据库，暂停旧版本写入，等待迁移完成后再接入流量。默认由后端启动时执行，禁用自动迁移时使用 `pnpm db:migrate`。

- `0005` 新增文章内容版本 `contentVersion`。更新接口接受读取时的版本，冲突返回 409。门户保留本地草稿，重新打开时可选择编辑版本。旧客户端省略版本仍可更新。
- `0006` 一次性还原旧标题和评论的单层 HTML 转义，并按评论明细校正计数。文章正文不做批量改写。大库应预留扫描时间，回滚时若转义后的字段超长会拒绝截断。

迁移 `0004-expand-post-content` 将文章正文升级为 `MEDIUMTEXT`。若设置了 `DB_AUTO_MIGRATE=0`，请在启用新版本前运行 `pnpm db:migrate`。已有正文超过 65,535 字节时，迁移拒绝回滚以避免截断。

历史删号可能造成文章互动计数偏差，可在目标库执行[只读核对 SQL](apps/backend/rest-api/scripts/check-post-interactions.sql)，查看与点赞、点踩、收藏明细不符的文章。

`prepare` 会安装 Husky；未执行过 `pnpm install` 则无 Git 钩子。

---

## 类目种子与合成帖子（推荐）

**职责拆分**：**`pnpm db:seed-categories`** 只负责建表、RBAC bootstrap 与 IT 示例类目；**`pnpm db:seed-post`** 只负责清帖与经 HTTP 灌入合成内容（**不再**种类目，也不再前置索引去重；历史库去重请单独运行 `pnpm db:dedupe-indexes`）。

### 空库到完整合成数据（推荐顺序）

从 **仅执行 `db:drop-create` 后的空 MySQL 库**（尚无表、无数据）到 **类目 + RBAC + 合成帖子与评论**，建议严格按以下顺序操作（**第 3 步不可省略**：`db:seed-post` 最后一步经 **HTTP** 调 API，进程必须已监听）。

1. **`pnpm db:drop-create`** — 删除并重建 `DB_NAME` 指向的数据库（仅空库，不含表）。
2. **`pnpm db:seed-categories`** — 脚本内会 `connectDatabase()`（**建表** + **`bootstrapRbacIfNeeded`**，含首个 `super_admin` 等）并写入 [`it-category-seed.json`](apps/backend/rest-api/scripts/it-category-seed.json) 中的「IT技术」类目（**仅当类目条数为 0 时写入**）。
3. **先启动 API** — 例如 `pnpm rest-api:dev`，或 `pnpm docker:dev` 使网关/后端可达；宿主直连时请把 [`synthetic-it.env`](apps/backend/rest-api/scripts/synthetic-it.env) 中的 **`REST_API_BASE`** 与端口对齐（默认 `http://127.0.0.1:2026/api` 对应 Compose 网关）。
4. **`pnpm db:seed-post`** — **仅**负责：清帖（及 `uploads/posts/`、manifest）→ **HTTP** 灌入合成帖子与评论（**不会**再写入类目或执行索引去重）。

若跳过第 2 步，须以其它方式保证库内已有 synthetic-it 期望的分类树，否则第 4 步会失败。根目录 **`ADMIN_BOOTSTRAP_*`** 须已配置，以便 bootstrap / 合成登录。

**`pnpm db:seed-post` 执行内容**（**不含**类目）：清帖（含 `uploads/posts/` 与 manifest）→ HTTP 灌入合成帖子与评论。**仅清帖**：`pnpm --filter @express-vue3-monorepo/rest-api exec tsx scripts/synthetic-it-clear-posts.ts`。

**环境**：脚本合并 monorepo 根 dotenv 与 [`synthetic-it.env`](apps/backend/rest-api/scripts/synthetic-it.env)（`REST_API_*`、`SYNTHETIC_*` 等）；**`ADMIN_BOOTSTRAP_*` 仅来自根目录 `.env.*`**。管理员认证优先级：`REST_API_IMPORT_TOKEN` → `REST_API_IMPORT_USERNAME`/`PASSWORD` → `ADMIN_BOOTSTRAP_*` 登录；**用账号口令时，访问令牌（默认 15 分钟）过期会自动重新登录续期**，直接给 `REST_API_IMPORT_TOKEN` 则无法续期。详见 `synthetic-it-resolve-import-token.ts` 与 [`docs/admin-bootstrap.md`](docs/admin-bootstrap.md)。

---

## 核心目录结构

```
express-vue3-monorepo/
├── pnpm-workspace.yaml      # Workspace 范围（apps、packages）
├── package.json             # 根脚本、engines、lint-staged 等
├── apps/
│   ├── backend/
│   │   └── rest-api/        # Express + Sequelize（@express-vue3-monorepo/rest-api）
│   │       ├── config/
│   │       ├── scripts/
│   │       ├── src/
│   │       │   ├── app.ts
│   │       │   ├── config/
│   │       │   ├── controllers/
│   │       │   ├── db/              # 迁移运行器（migrator.ts）
│   │       │   ├── db.ts
│   │       │   ├── env.ts
│   │       │   ├── lifecycle.ts     # 优雅退出与摘流量控制
│   │       │   ├── middlewares/
│   │       │   ├── migrations/      # 版本化 DDL 迁移（0001～0006）
│   │       │   ├── models/
│   │       │   ├── rbac/
│   │       │   ├── redis.ts
│   │       │   ├── routes/
│   │       │   ├── schema/
│   │       │   ├── server.ts
│   │       │   ├── services/
│   │       │   ├── swagger.ts
│   │       │   ├── test/            # 集成测试基座
│   │       │   ├── types/
│   │       │   └── utils/
│   │       ├── nodemon.json
│   │       ├── package.json
│   │       ├── tsconfig.base.json
│   │       ├── tsconfig.build.json
│   │       ├── tsconfig.json
│   │       ├── vitest.config.ts
│   │       └── vitest.integration.config.ts
│   └── frontend/
│       ├── pc-portal/       # 门户（@express-vue3-monorepo/pc-portal）
│       └── pc-admin/        # 管理端（@express-vue3-monorepo/pc-admin；Docker 网关 `/pc-admin/`）
├── packages/
│   ├── shared/
│   ├── request-core/
│   ├── js-bridge/
│   └── web-monitor/
├── scripts/                 # 私有源守卫、CI 编辑器复现、部署/浏览器冒烟与开发脚本
├── docker/                  # Compose、Dockerfile、网关 Nginx
├── docs/
│   ├── openapi.yaml
│   ├── admin-bootstrap.md
│   ├── admin-permissions.md
│   ├── pc-portal-yaniv-editor.md
│   ├── pc-portal-screenshots/ # README 界面预览用图（pc-portal）
│   └── pc-admin-screenshots/   # README 界面预览用图（pc-admin）
└── .github/
    ├── CODEOWNERS
    ├── dependabot.yml
    └── workflows/ci.yml
```

---

## Workspace 包命名

`pnpm --filter <name>` 使用各包 **`package.json` 的 `name`**：

| 目录                      | `package.json` name                   | 主要用途                                                               |
| ------------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| `apps/backend/rest-api`   | `@express-vue3-monorepo/rest-api`     | Express REST API；引用 shared 的 `LARGE_UPLOAD_MAX_FILE_BYTES`         |
| `apps/frontend/pc-portal` | `@express-vue3-monorepo/pc-portal`    | PC 门户（Yaniv Editor 写文章/零内核详情渲染、大文件上传演示等）        |
| `apps/frontend/pc-admin`  | `@express-vue3-monorepo/pc-admin`     | 管理后台（RBAC 路由守卫、Docker 网关 `/pc-admin/`）                    |
| `packages/shared`         | `@express-vue3-monorepo/shared`       | 类型、Token 存储、`createSessionAuthActions`、`createAppPcHttp`        |
| `packages/request-core`   | `@express-vue3-monorepo/request-core` | UI 无关 HTTP 核心（axios + rest-api 响应解包）                         |
| `packages/js-bridge`      | `@express-vue3-monorepo/js-bridge`    | 多宿主 H5 Bridge（浏览器 / 小程序 / App WebView）；**前端 app 未引用** |
| `packages/web-monitor`    | `@express-vue3-monorepo/web-monitor`  | Web Vitals 与客户端错误上报；**前端 app 未引用**                       |

```bash
pnpm --filter @express-vue3-monorepo/rest-api run build
pnpm --filter @express-vue3-monorepo/pc-portal run dev
```

---

## 类型检查：`typecheck` 与 `typecheck:solution`

- **`pnpm typecheck`**：各包用自己的 `tsconfig`（后端 `tsc --noEmit`，Vue 包 `vue-tsc`）。**日常与 CI 以该命令为准**。
- **`pnpm typecheck:solution`**：根目录 **`tsc -b`**，仅引用若干 **`packages/*/tsconfig.build.json`**。**不包含** Vue 应用、`packages/shared`、`apps/backend/rest-api`。用于纯 TS workspace 库的 project references，**不能替代**全仓 `pnpm typecheck`。

---

## 代码质量与提交约定

- **ESLint**：单一 flat 配置（[`eslint.config.mjs`](eslint.config.mjs)），按路径区分 Node / Vue / packages；typescript-eslint、`eslint-plugin-vue`、`eslint-plugin-import`、Prettier 集成。
- **Prettier**：[`prettier.config.mjs`](prettier.config.mjs)（含 `endOfLine: "lf"`）。
- **Stylelint**：[`.stylelintrc.json`](.stylelintrc.json)。
- **Commitlint**：[`commitlint.config.cjs`](commitlint.config.cjs)；**scope** 建议：`rest-api`、`pc-portal`、`pc-admin`、`shared`、`request-core`、`js-bridge`、`web-monitor`、`repo`、`deps`、`docker`、`frontend`、`backend`。
- **lint-staged**：见根 [`package.json`](package.json)，由 Husky 在 pre-commit 调用。

示例：

```text
feat(rest-api): 增加评论分页参数校验
fix(pc-portal): 修正网关下 HMR 端口
chore(repo): 更新 README 与 OpenAPI
```

---

## API 契约与 Swagger

- **契约**：[`docs/openapi.yaml`](docs/openapi.yaml)（OpenAPI 3.0.3），应与 routes / schema / services 同步。
- **运行时**：`GET /openapi.yaml`；Swagger UI：`GET /api-docs`（Helmet 对该路径放宽 CSP）。
- **建议流程**：改实现 → 更新 YAML（交叉引用指向 **`*.ts`**）→ 本地打开 `/api-docs` 或用 Apifox / spectral 校验。

网关 Nginx 通常将 `/openapi.yaml`、`/api-docs` 反代到 rest-api，与站点端口一致。

### 上传接口（普通配图与大文件分片）

- **富文本插图 / 头像**：`POST /api/uploads`（编辑器内插图，**最多 9 张、单张 8MB**）、`POST /api/uploads/profiles`（头像等，**单张 8MB**）；`multipart/form-data` 字段名均为 **`files`**，类型 **jpeg / png / gif / webp**。落盘与公开 URL 规则见 [`apps/backend/rest-api/src/config/upload.config.ts`](apps/backend/rest-api/src/config/upload.config.ts)。
- **大文件分片**（单文件最大 **1024MB（1GiB）**，与 `packages/shared` 中 `LARGE_UPLOAD_MAX_FILE_BYTES` 一致）：须 **Bearer**。典型流程为 **`POST /api/uploads/large/init`**（JSON：`fileName`、`fileSize`、`chunkSize`、**`fileMd5`**，可选 `mimeType`；**命中全局索引时可秒传**）→ 多次 **`PUT /api/uploads/large/{uploadId}/chunks/{chunkIndex}`**（表单字段 **`chunk`**，请求头 **`X-Chunk-Md5`**）→ **`POST /api/uploads/large/{uploadId}/merge`**。**`GET .../status`** 用于断点续传；**`DELETE /api/uploads/large/{uploadId}`** 取消任务。分片目录 **`uploads/chunks-temp/<fileMd5>/<uploadId>/`**。分片大小 **1～8MB**，总分片数 **≤ 2000**，任务 **TTL 约 24h**（超时 **`410`**）。合并成品 URL 形如 **`/uploads/large/...`**，与日常静态一致，经 **`GET /uploads/...`** 访问。
- **实现入口**：[`apps/backend/rest-api/src/routes/upload.routes.ts`](apps/backend/rest-api/src/routes/upload.routes.ts)、[`large-upload.schema.ts`](apps/backend/rest-api/src/schema/large-upload.schema.ts)。**字段级细节与错误码**以 **[`docs/openapi.yaml`](docs/openapi.yaml)**（检索 `/api/uploads/large` 与 `LargeUpload` schema）为准。

---

## Docker 开发 / 测试 / 生产

Compose：**MySQL 8.4** + **Redis 7** + **rest-api** + **pc-portal** + **pc-admin** + **Nginx** 网关；后端 **`DB_HOST=mysql`**，**`REDIS_URL`** 由 Compose 注入（见 `docker/docker-compose.base.yaml`）。浏览器访问 **`http://127.0.0.1:2026`**（**`GATEWAY_HOST_PORT`**），由 [`docker/nginx/gateway.dev.docker.conf`](docker/nginx/gateway.dev.docker.conf) 分流：`/api`、`/uploads`、`/openapi.yaml`、`/api-docs`、`/health`、`/ready` → rest-api；**`/pc-admin/`** → 容器内 pc-admin（Vite **5174**）；其余 → pc-portal（Vite **5173**）。rest-api 容器内 **3000**；Inspector **9229** 映射在 rest-api。前端使用 **`VITE_DEV_PROXY_TARGET`**、**`VITE_DEV_HMR_CLIENT_PORT`**（默认与 **`GATEWAY_HOST_PORT`** 一致）。

开发日志（根 **`logs/`**，已 gitignore）：`logs/rest-api-dev.log`、`logs/pc-portal-dev.log`、`logs/pc-admin-dev.log`、`logs/mysql/error.log`（见 `docker/mysql-dev.cnf`）。[`docker/docker-compose.dev.yaml`](docker/docker-compose.dev.yaml) 默认将 **MySQL 3306**、**Redis 6379** 映射到宿主，便于本机工具或宿主 `pnpm rest-api:dev` 直连；不需要时可注释对应 `ports`。

```bash
pnpm docker:dev
```

调试：`pnpm docker:dev:debug`；可使用 `.vscode/launch.json` 中「Attach to Docker rest-api (9229)」。停止：`pnpm docker:dev:down`。

### Docker 测试 / 生产

需 **`.env.test`** / **`.env.production`**。结构与开发类似：网关暴露宿主端口，**pc-portal 与 pc-admin 各自构建生产镜像**（容器内 nginx 托管 SPA，见 [`Dockerfile.pc-portal`](docker/Dockerfile.pc-portal)、[`Dockerfile.pc-admin`](docker/Dockerfile.pc-admin)）；两者均使用 [`gateway.prod.docker.conf`](docker/nginx/gateway.prod.docker.conf)，其中 **`/pc-admin/`** 前缀会被网关 `rewrite` 剥离后转发到 pc-admin 容器根路径。

```bash
pnpm docker:test
pnpm docker:prod
```

---

## CODEOWNERS

[`/.github/CODEOWNERS`](.github/CODEOWNERS)：请将 **`@REPLACE_WITH_GITHUB_OWNER`** 替换为真实用户或 **`@组织/团队`**，否则无法指派所有者。可按模块拆分行（例如 `apps/backend/` 与 `apps/frontend/`）。

---

## npm 镜像与安全

- 根 [`.npmrc`](.npmrc) 若配置了镜像，CI 海外环境可按需指定 registry。
- `.gitignore` 默认忽略 `.env.*`，但**显式放行了 `.env.example` 与 `.env.development`**——后者带有可直接使用的开发口令（`JWT_SECRET`、`ADMIN_BOOTSTRAP_PASSWORD`、`DB_PWD`、`MYSQL_ROOT_PASSWORD`、`REDIS_PASSWORD`）。**这是为「clone 即可跑」做的取舍，不是安全实践**：`.env.test` / `.env.production` 仍被忽略，切勿比照办理。文件内所有值都必须是占位符；本地私有覆盖请写 `.env.development.local`。**若曾在其中填过真实口令，改文件并不能把它从 git 历史里抹掉，必须直接轮换该口令。**
- 本地私有覆盖请写入 **`.env.development.local`**（已忽略）；密钥一旦进入 Git 历史，删文件不等于撤销，须在目标环境**轮换**。
- `apps/backend/rest-api/scripts/synthetic-it.env` 同样被跟踪，其 `SYNTHETIC_PEXELS_API_KEY` 与 `SYNTHETIC_LLM_API_KEY` 保持留空；本地如需拉图或调用 LLM，请写入不入库的 `synthetic-it.env.local`（若历史提交曾包含真实 Key，请在对应平台轮换）。
- 必填项见 `apps/backend/rest-api/src/env.ts`（含 **`REDIS_URL`**）。首个后台账号见 [`docs/admin-bootstrap.md`](docs/admin-bootstrap.md)。

---

## 文档与契约文件

| 资源                           | 路径                                                               |
| ------------------------------ | ------------------------------------------------------------------ |
| 参与贡献                       | [`CONTRIBUTING.md`](CONTRIBUTING.md)                               |
| 界面截图（README · pc-portal） | [`docs/pc-portal-screenshots/`](docs/pc-portal-screenshots/)       |
| 界面截图（README · pc-admin）  | [`docs/pc-admin-screenshots/`](docs/pc-admin-screenshots/)         |
| OpenAPI                        | [`docs/openapi.yaml`](docs/openapi.yaml)                           |
| 首个超级管理员                 | [`docs/admin-bootstrap.md`](docs/admin-bootstrap.md)               |
| 权限码与路由对照               | [`docs/admin-permissions.md`](docs/admin-permissions.md)           |
| pc-portal 富文本编辑器接入     | [`docs/pc-portal-yaniv-editor.md`](docs/pc-portal-yaniv-editor.md) |
| CODEOWNERS                     | [`.github/CODEOWNERS`](.github/CODEOWNERS)                         |
| 本文档                         | [`README.md`](README.md)                                           |

建议在 [`docs/openapi.yaml`](docs/openapi.yaml) 的 `info.description` 中维护与实现一致的变更说明。
