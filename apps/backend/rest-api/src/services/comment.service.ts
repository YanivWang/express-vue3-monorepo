import { Op, type Transaction } from "sequelize";

import { Comment, Post, User, sequelize } from "../db.js";
import { createHttpError } from "../middlewares/error.middleware.js";
import { assertNoSensitiveText, sanitizePlainTextComment } from "../utils/content-safety.js";
import { escapeMysqlLikePattern } from "../utils/escapeMysqlLike.js";
import { trimmedStringFromUnknown } from "../utils/trimmedStringFromUnknown.js";

import { findPostByIdPublic, visiblePostWhere } from "./post.service.js";
import { userHasPermissions } from "./rbac.service.js";

import type {
  CommentAttributes,
  CommentModel,
  PostAttributes,
  PostModel,
  UserModel,
} from "../models/index.js";
import type { AppJwtUser } from "../types/jwt-user.js";

const authorAttributes = ["id", "username", "avatar"];

/** `get({ plain: true })` 的运行时形态：表列 + 被 include 的关联（关联不属于表列，故需补齐） */
type PlainComment = CommentAttributes & {
  post?: Pick<PostAttributes, "id" | "title">;
};

async function canDeleteComment(
  comment: CommentModel,
  post: PostModel,
  operatorId: number,
): Promise<boolean> {
  if (comment.authorId === operatorId) return true;
  if (post.authorId === operatorId) return true;
  return userHasPermissions(operatorId, ["admin.comments.delete"], "all");
}

// 每篇文章共用一个串行化点。事务的第一条查询先锁文章，再读评论，避免
// MySQL REPEATABLE READ 在等待前创建旧快照。级联删除后按实际剩余行数计数。
async function withCommentWrite<T>(
  postId: number,
  writer: (transaction: Transaction) => Promise<T>,
  viewerId?: number,
) {
  return sequelize.transaction(async (transaction) => {
    const post = await Post.findOne({
      attributes: ["id"],
      where: { id: postId, ...(viewerId === undefined ? {} : visiblePostWhere(viewerId)) },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!post) throw createHttpError(404, "文章不存在");
    const result = await writer(transaction);
    const total = await Comment.count({ where: { postId }, transaction });
    await Post.update(
      { commentCount: total },
      { where: { id: postId }, transaction, silent: true },
    );
    return result;
  });
}

type PostAuthorDto = { id: number; username: string; avatar?: string | null };

function toAuthorDto(user: UserModel | null | undefined): PostAuthorDto | undefined {
  if (!user) return undefined;
  return {
    id: user.id,
    username: user.username,
    avatar: user.avatar,
  };
}

/** API 普通对象；回复行带 replyToUser（被直接回复一方的作者快照） */
function commentRowToJson(
  row: CommentModel,
  replyToUser: PostAuthorDto | null = null,
): Record<string, unknown> {
  const rootRaw = row.rootId;
  return {
    id: row.id,
    postId: row.postId,
    authorId: row.authorId,
    parentId: row.parentId == null ? null : row.parentId,
    rootId: rootRaw,
    content: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    author: toAuthorDto(row.author),
    replyToUser,
  };
}

export async function findCommentsPageByPost(
  postId: string | number,
  viewerUserId: number | null,
  page: number,
  limit: number,
) {
  await findPostByIdPublic(postId, viewerUserId);

  const offset = (page - 1) * limit;
  const rootWhere = { postId, parentId: null };

  const [threadTotal, commentTotal, rows] = await Promise.all([
    Comment.count({ where: rootWhere }),
    Comment.count({ where: { postId } }),
    Comment.findAll({
      where: rootWhere,
      limit,
      offset,
      order: [["id", "DESC"]],
      include: [{ model: User, as: "author", attributes: authorAttributes }],
    }),
  ]);

  const totalPages = threadTotal === 0 ? 0 : Math.ceil(threadTotal / limit);
  const rootIds = rows.map((r) => r.id);

  if (rootIds.length === 0) {
    return {
      comments: [] as Record<string, unknown>[],
      threadTotal,
      commentTotal,
      totalPages,
    };
  }

  const flatRows = await Comment.findAll({
    where: {
      postId,
      rootId: { [Op.in]: rootIds },
      parentId: { [Op.ne]: null },
    },
    order: [
      ["createdAt", "ASC"],
      ["id", "ASC"],
    ],
    include: [{ model: User, as: "author", attributes: authorAttributes }],
  });

  // 上面的查询条件已排除 parentId 为 null 的行；这里显式收窄而非断言，
  // 使「回复必然有父评论」这一不变量在类型层面成立。
  const parentIds: number[] = [
    ...new Set(flatRows.map((r) => r.parentId).filter((id): id is number => id !== null)),
  ];
  const parents = parentIds.length
    ? await Comment.findAll({
        where: { id: { [Op.in]: parentIds } },
        include: [{ model: User, as: "author", attributes: authorAttributes }],
      })
    : [];

  const parentById = new Map<number, CommentModel>();
  for (const p of parents) {
    parentById.set(p.id, p);
  }

  const replyToByParentId = new Map<number, PostAuthorDto | null>();
  for (const pid of parentIds) {
    const pRow = parentById.get(pid);
    replyToByParentId.set(pid, toAuthorDto(pRow?.author) ?? null);
  }

  const byRoot = new Map<number, Record<string, unknown>[]>();
  for (const rid of rootIds) {
    byRoot.set(rid, []);
  }
  for (const replyRow of flatRows) {
    const rid = replyRow.rootId;
    const pid = replyRow.parentId;
    // rootId / parentId 在本查询下均不应为 null；为 null 说明数据异常，跳过而不是让它污染分组
    if (rid == null || pid == null) continue;
    const list = byRoot.get(rid);
    if (!list) continue;
    const replyToUser = replyToByParentId.get(pid) ?? null;
    list.push(commentRowToJson(replyRow, replyToUser));
  }

  const comments = rows.map((root) => {
    const rid = root.id;
    const rootJson = commentRowToJson(root, null);
    rootJson.replies = byRoot.get(rid) ?? [];
    return rootJson;
  });

  return { comments, threadTotal, commentTotal, totalPages };
}

export async function createComment(
  postId: string | number,
  authorId: number,
  payload: Record<string, unknown>,
) {
  const contentRaw = trimmedStringFromUnknown(payload.content);
  if (!contentRaw) {
    throw createHttpError(400, "评论内容不能为空");
  }
  assertNoSensitiveText(contentRaw);
  const content = sanitizePlainTextComment(contentRaw);
  if (!content) {
    throw createHttpError(400, "评论内容不能为空");
  }

  return withCommentWrite(
    Number(postId),
    async (transaction) => {
      let parentId: number | null = null;
      let rootId: number | null = null;
      let replyToUser: PostAuthorDto | null = null;
      const include = [{ model: User, as: "author", attributes: authorAttributes }];
      if (payload.parentId != null) {
        const parent = await Comment.findByPk(payload.parentId as number, { transaction, include });
        if (!parent || parent.postId !== Number(postId)) {
          throw createHttpError(400, "父评论不存在或不属于该文章");
        }
        parentId = parent.id;
        rootId = parent.parentId == null ? parent.id : parent.rootId;
        if (rootId == null) throw createHttpError(500, "父评论缺少 rootId，数据异常");
        replyToUser = toAuthorDto(parent.author) ?? null;
      }

      const comment = await Comment.create(
        { postId: Number(postId), authorId, parentId, content, rootId },
        { transaction },
      );
      if (parentId == null) {
        await comment.update({ rootId: comment.id }, { transaction });
      }
      const fresh = await Comment.findByPk(comment.id, { transaction, include });
      if (!fresh) throw createHttpError(500, "评论创建后读取失败");
      return commentRowToJson(fresh, replyToUser);
    },
    authorId,
  );
}

export async function removeComment(
  postId: string | number,
  commentId: string | number,
  operator: AppJwtUser | undefined,
) {
  const post = await Post.findByPk(postId);
  if (!post) {
    throw createHttpError(404, "文章不存在");
  }

  const user = await User.findByPk(operator?.id);
  if (!user) {
    throw createHttpError(401, "未登录或登录已过期");
  }

  const comment = await Comment.findByPk(commentId);
  if (!comment || comment.postId !== Number(postId)) {
    throw createHttpError(404, "评论不存在");
  }

  if (!(await canDeleteComment(comment, post, user.id))) {
    throw createHttpError(403, "无权删除该评论");
  }

  await withCommentWrite(post.id, async (transaction) => {
    // 鉴权完成后可能有其他请求先删除了父评论。
    const removed = await Comment.destroy({
      where: { id: comment.id, postId: post.id },
      transaction,
    });
    if (!removed) throw createHttpError(404, "评论不存在");
  });
}

/** 全站评论巡查（管理端） */
export async function findCommentsPageAdmin(
  page: number,
  limit: number,
  {
    postId,
    authorId,
    q,
  }: {
    postId?: number | null;
    authorId?: number | null;
    q?: string | null;
  } = {},
) {
  const offset = (page - 1) * limit;
  const where: Record<string, unknown> = {};
  if (postId != null) {
    where.postId = postId;
  }
  if (authorId != null) {
    where.authorId = authorId;
  }
  const kw = q?.trim();
  if (kw) {
    const pattern = `%${escapeMysqlLikePattern(kw)}%`;
    where.content = { [Op.like]: pattern };
  }

  const [rows, total] = await Promise.all([
    Comment.findAll({
      where,
      limit,
      offset,
      order: [["id", "DESC"]],
      include: [
        { model: User, as: "author", attributes: authorAttributes },
        { model: Post, as: "post", attributes: ["id", "title"] },
      ],
    }),
    Comment.count({ where }),
  ]);
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const list = rows.map((r) => {
    const plain: PlainComment = r.get({ plain: true });
    const excerpt = trimmedStringFromUnknown(plain.content);
    return {
      ...commentRowToJson(r, null),
      postTitle: plain.post?.title ?? null,
      contentExcerpt: excerpt.length > 160 ? `${excerpt.slice(0, 160)}…` : excerpt,
    };
  });
  return { comments: list, total, totalPages };
}
