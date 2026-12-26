import { hasAnyPermission } from "@/utils/permissions";

/** 顺序与侧栏一致，路由注册与默认入口共用同一份权限定义。 */
export const adminPages = [
  {
    path: "posts",
    name: "posts",
    meta: { title: "帖子管理", permissions: ["admin.posts.read"] },
    component: () => import("@/views/posts/PostsView.vue"),
  },
  {
    path: "categories",
    name: "categories",
    meta: {
      title: "分类管理",
      permissions: ["admin.categories.write", "admin.categories.delete"],
    },
    component: () => import("@/views/categories/CategoriesView.vue"),
  },
  {
    path: "portal-users",
    name: "portal-users",
    meta: { title: "注册用户", permissions: ["admin.portal_users.read"] },
    component: () => import("@/views/portal/PortalUsersView.vue"),
  },
  {
    path: "comments",
    name: "comments",
    meta: { title: "评论管理", permissions: ["admin.comments.read"] },
    component: () => import("@/views/comments/CommentsView.vue"),
  },
  {
    path: "system/roles",
    name: "roles",
    meta: { title: "角色管理", permissions: ["admin.roles.manage"] },
    component: () => import("@/views/system/RolesView.vue"),
  },
  {
    path: "system/staff",
    name: "staff",
    meta: { title: "管理员账号", permissions: ["admin.staff.read"] },
    component: () => import("@/views/system/StaffView.vue"),
  },
];

export function adminLanding(permissions: readonly string[], redirect?: unknown): string {
  const allowed = adminPages.filter((page) => hasAnyPermission(permissions, page.meta.permissions));
  if (typeof redirect === "string") {
    const [path] = redirect.split(/[?#]/, 1);
    if (allowed.some((page) => "/" + page.path === path)) return redirect;
  }
  return allowed.length ? "/" + allowed[0].path : "/403";
}
