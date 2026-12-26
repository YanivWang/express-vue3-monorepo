import { Transaction } from "sequelize";

import { Category, Post, PostFavorite, User, sequelize } from "../db.js";
import { createHttpError } from "../middlewares/error.middleware.js";

import { visiblePostWhere } from "./post.service.js";

const authorAttributes = ["id", "username", "avatar"];
const categoryAttributes = ["id", "name"];

const postIncludeAuthor = { model: User, as: "author" as const, attributes: authorAttributes };
const postIncludeCategory = {
  model: Category,
  as: "category" as const,
  attributes: categoryAttributes,
};

export async function setPostFavorite(userId: number, postId: number, favorited: boolean) {
  const post = await Post.findByPk(postId);
  if (!post || !post.published) {
    throw createHttpError(404, "文章不存在");
  }

  await sequelize.transaction(async (t: Transaction) => {
    const row = await PostFavorite.findOne({
      where: { postId, userId },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (favorited) {
      if (!row) {
        await PostFavorite.create({ postId, userId }, { transaction: t });
        await Post.increment("favoriteCount", {
          silent: true,
          by: 1,
          where: { id: postId },
          transaction: t,
        });
      }
    } else if (row) {
      await row.destroy({ transaction: t });
      await Post.increment("favoriteCount", {
        silent: true,
        by: -1,
        where: { id: postId },
        transaction: t,
      });
    }
  });
}

export async function findFavoritePostsPage(userId: number, page: number, limit: number) {
  const offset = (page - 1) * limit;
  // 在分页前过滤关联文章，避免空页，并让计数查询与明细查询共用相同条件。
  const { count: total, rows } = await PostFavorite.findAndCountAll({
    where: { userId },
    order: [
      ["createdAt", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset,
    include: [
      {
        model: Post,
        as: "post",
        required: true,
        where: visiblePostWhere(userId),
        include: [postIncludeAuthor, postIncludeCategory],
      },
    ],
  });
  // include 的 required: true 保证 post 必然存在；这里做一次显式收窄以满足类型
  const posts = rows.flatMap((r) => (r.post ? [r.post] : []));
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return { posts, total, totalPages };
}
