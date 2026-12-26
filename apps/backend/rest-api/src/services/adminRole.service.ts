import { Permission, Role, User, sequelize } from "../db.js";
import { createHttpError } from "../middlewares/error.middleware.js";
import {
  ROLE_SLUG_MODERATOR,
  ROLE_SLUG_SUPER_ADMIN,
  ROLE_SLUG_USER,
} from "../rbac/permission-codes.js";
import { trimmedStringFromUnknown } from "../utils/trimmedStringFromUnknown.js";

import { clearRbacSnapshotCacheForRole } from "./rbac.service.js";

import type { PermissionModel, RoleAttributes, RoleModel } from "../models/index.js";

/** 枚举全部权限 definition（前端矩阵） */
export async function findAllPermissions() {
  return Permission.findAll({
    attributes: ["id", "code", "description"],
    order: [["code", "ASC"]],
  });
}

export async function findRolesDetailed() {
  const roles = await Role.findAll({
    order: [["id", "ASC"]],
    include: [
      {
        model: Permission,
        as: "permissions",
        through: { attributes: [] },
        attributes: ["id", "code", "description"],
      },
    ],
  });

  const out: (RoleAttributes & { userCount: number })[] = [];
  for (const r of roles) {
    const nUser = await User.count({ where: { roleId: r.id } });
    out.push({ ...r.get({ plain: true }), userCount: nUser });
  }
  return out;
}

function assertNonSystem(role: RoleModel) {
  if (role.isSystem) {
    throw createHttpError(400, "系统内置角色不可删除");
  }
}

/**
 * 两个内置角色的权限绑定不接受外部写入：
 * - `user` 是所有注册用户的默认角色，任何 `admin.*` 绑定都会让全站前台用户拿到后台入口（`hasStaffEntry`）。
 * - `super_admin` 由 `rbac.service` 按 slug 直接视为拥有全部权限码，绑定表改了也不生效，
 *   且会在下次启动被 `bootstrapRbacIfNeeded()` 重新同步回全量——放行只会让管理端显示与实际不符。
 *
 * 需要可配置权限的后台角色请新建自定义角色（`POST /api/admin/roles`）。
 */
function assertPermissionsAssignable(role: RoleModel) {
  const slug = role.slug;
  if (slug === ROLE_SLUG_USER) {
    throw createHttpError(400, "注册用户角色不可绑定后台权限，请新建自定义角色");
  }
  if (slug === ROLE_SLUG_SUPER_ADMIN) {
    throw createHttpError(400, "超级管理员恒定拥有全部权限，无需也不可修改其权限绑定");
  }
}

export async function createCustomRole(payload: {
  name: unknown;
  slug: unknown;
  isStaff?: unknown;
}) {
  const name = trimmedStringFromUnknown(payload.name);
  const slug = trimmedStringFromUnknown(payload.slug)?.toLowerCase();
  const isStaff = payload.isStaff === undefined ? true : Boolean(payload.isStaff);

  if (!name || !slug) {
    throw createHttpError(400, "角色名称与 slug 不能为空");
  }
  if ([ROLE_SLUG_USER, ROLE_SLUG_SUPER_ADMIN, ROLE_SLUG_MODERATOR].includes(slug)) {
    throw createHttpError(400, "slug 与系统预留冲突");
  }

  const exists = await Role.findOne({ where: { slug } });
  if (exists) {
    throw createHttpError(400, "slug 已存在");
  }

  const row = await Role.create({
    name,
    slug,
    isStaff,
    isSystem: false,
  });
  // 新建角色一律从「无权限」起步，由管理端在权限矩阵里逐项勾选
  await row.setPermissions([]);
  return Role.findByPk(row.id, {
    include: [
      {
        model: Permission,
        as: "permissions",
        through: { attributes: [] },
        attributes: ["id", "code", "description"],
      },
    ],
  });
}

export async function updateRoleById(
  roleId: number,
  payload: { name?: unknown; isStaff?: unknown; permissionCodes?: unknown },
) {
  const next: Partial<Pick<RoleAttributes, "name" | "isStaff">> = {};
  if (payload.name !== undefined) {
    const name = trimmedStringFromUnknown(payload.name);
    if (!name) throw createHttpError(400, "名称不能为空");
    next.name = name;
  }
  if (payload.isStaff !== undefined) {
    if (typeof payload.isStaff !== "boolean") throw createHttpError(400, "职员身份须为布尔值");
    next.isStaff = payload.isStaff;
  }
  const hasMeta = Object.keys(next).length > 0;
  const { permissionCodes } = payload;
  if (!hasMeta && permissionCodes === undefined) throw createHttpError(400, "没有要更新的字段");

  const updated = await sequelize.transaction(async (transaction) => {
    // 串行化同一角色的整组替换，避免两个请求分别按旧的权限集合计算差异。
    const row = await Role.findByPk(roleId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) throw createHttpError(404, "角色不存在");

    let permissions: PermissionModel[] | undefined;
    if (permissionCodes !== undefined) {
      assertPermissionsAssignable(row);
      if (!Array.isArray(permissionCodes))
        throw createHttpError(400, "permissionCodes 须为字符串数组");
      const codes = [...new Set(permissionCodes.map(trimmedStringFromUnknown))];
      permissions = await Permission.findAll({ where: { code: codes }, transaction });
      if (permissions.length !== codes.length) throw createHttpError(400, "存在无效的权限码");
    }

    if (hasMeta) await row.update(next, { transaction });
    if (permissions) await row.setPermissions(permissions, { transaction });
    return row.reload({
      transaction,
      include: [
        {
          model: Permission,
          as: "permissions",
          through: { attributes: [] },
          attributes: ["id", "code", "description"],
        },
      ],
    });
  });

  // 数据库提交后再使权限快照失效。
  if (permissionCodes !== undefined) await clearRbacSnapshotCacheForRole(roleId);
  return updated;
}

export async function removeRoleById(roleId: number) {
  const row = await Role.findByPk(roleId);
  if (!row) {
    throw createHttpError(404, "角色不存在");
  }
  assertNonSystem(row);
  const slug = row.slug;
  if (slug === ROLE_SLUG_SUPER_ADMIN) {
    throw createHttpError(400, "禁止删除超级管理员角色");
  }
  const nUser = await User.count({ where: { roleId } });
  if (nUser > 0) {
    throw createHttpError(400, "仍有用户绑定该角色，无法删除");
  }
  await row.destroy();
}
