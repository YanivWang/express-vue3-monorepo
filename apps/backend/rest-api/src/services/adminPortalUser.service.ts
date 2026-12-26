import { ForeignKeyConstraintError, Op, type Transaction } from "sequelize";

import { Role, User, UserProfile, sequelize } from "../db.js";
import { createHttpError } from "../middlewares/error.middleware.js";
import { ROLE_SLUG_USER } from "../rbac/permission-codes.js";
import { escapeMysqlLikePattern } from "../utils/escapeMysqlLike.js";
import { trimmedStringFromUnknown } from "../utils/trimmedStringFromUnknown.js";

import { revokeAllSessionsForUser } from "./refresh-token.service.js";

const roleBrief = ["id", "slug", "name", "isStaff"] as const;

async function loadPortalTargetOrThrow(userId: number, transaction?: Transaction) {
  const row = await User.findByPk(userId, {
    transaction,
    lock: transaction?.LOCK.UPDATE,
    include: [{ model: Role, as: "role", attributes: [...roleBrief] }],
  });
  if (!row) {
    throw createHttpError(404, "用户不存在");
  }
  if (row.role?.slug !== ROLE_SLUG_USER) {
    throw createHttpError(400, "仅可维护前台注册用户（普通客户角色）");
  }
  return row;
}

export async function findPortalUsersPage(page: number, limit: number, q?: string | null) {
  const offset = (page - 1) * limit;
  const where: Record<string, unknown> = {};
  const kw = q?.trim();
  if (kw) {
    const pattern = `%${escapeMysqlLikePattern(kw)}%`;
    where.username = { [Op.like]: pattern };
  }

  const [rows, total] = await Promise.all([
    User.findAll({
      where,
      limit,
      offset,
      order: [["id", "DESC"]],
      include: [
        {
          model: Role,
          as: "role",
          where: { slug: ROLE_SLUG_USER },
          required: true,
          attributes: [...roleBrief],
        },
      ],
      attributes: { exclude: ["password"] },
    }),
    User.count({
      where,
      include: [
        {
          model: Role,
          as: "role",
          where: { slug: ROLE_SLUG_USER },
          required: true,
        },
      ],
    }),
  ]);
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return { users: rows, total, totalPages };
}

export async function updatePortalUserById(
  id: number,
  payload: { username?: unknown; avatar?: unknown },
) {
  const row = await loadPortalTargetOrThrow(id);
  const next: Record<string, unknown> = {};
  if (payload.username !== undefined) {
    const u = trimmedStringFromUnknown(payload.username);
    if (!u) {
      throw createHttpError(400, "用户名不能为空");
    }
    next.username = u;
  }
  if (payload.avatar !== undefined) {
    next.avatar = trimmedStringFromUnknown(payload.avatar) || null;
  }
  if (Object.keys(next).length === 0) {
    throw createHttpError(400, "没有要更新的字段");
  }
  await row.update(next);
  if (payload.avatar !== undefined) {
    await UserProfile.update({ avatar: next.avatar as string | null }, { where: { userId: id } });
  }
  return User.findByPk(id, {
    attributes: { exclude: ["password"] },
    include: [{ model: Role, as: "role", attributes: [...roleBrief] }],
  });
}

export async function removePortalUserById(id: number) {
  try {
    await sequelize.transaction(async (transaction) => {
      const user = await loadPortalTargetOrThrow(id, transaction);
      // 每张明细表都以 (postId, userId) 唯一。级联删除前按实际明细原子扣减，
      // 不改文章编辑时间。若有文章或评论阻止删号，两次扣减一起回滚。
      const options = { transaction, replacements: { userId: id } };
      await sequelize.query(
        `UPDATE Posts p JOIN PostVotes v ON v.postId = p.id
         SET p.likeCount = p.likeCount - (v.value = 1),
             p.dislikeCount = p.dislikeCount - (v.value = -1)
         WHERE v.userId = :userId`,
        options,
      );
      await sequelize.query(
        `UPDATE Posts p JOIN PostFavorites f ON f.postId = p.id
         SET p.favoriteCount = p.favoriteCount - 1
         WHERE f.userId = :userId`,
        options,
      );
      await user.destroy({ transaction });
    });
  } catch (error) {
    if (!(error instanceof ForeignKeyConstraintError)) throw error;
    throw createHttpError(400, "该用户仍有关联文章或评论等数据，无法删除");
  }
  /**
   * 账号没了，会话也必须跟着没。
   *
   * 光靠「刷新时重新读库、读不到就 401」是不够的：那条路只在**下一次刷新**才触发，
   * 而对方手里的访问令牌在此之前一直有效（默认 15 分钟），RBAC 快照还额外缓存 5 分钟。
   * 删号是个明确动作，就该有明确的即时效果。
   */
  await revokeAllSessionsForUser(id);
}
