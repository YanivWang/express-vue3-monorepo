import NProgress from "nprogress";
import "nprogress/nprogress.css";
import { createRouter, createWebHistory } from "vue-router";

import { useAuthStore } from "@/stores/auth";
import { hasAnyPermission, hasStaffEntry } from "@/utils/permissions";

import { adminLanding, adminPages } from "./pages";

NProgress.configure({ showSpinner: false });

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/login",
      name: "login",
      meta: { title: "登录" },
      component: () => import("@/views/LoginView.vue"),
    },
    {
      path: "/403",
      name: "forbidden",
      meta: { title: "无权访问" },
      component: () => import("@/views/ForbiddenView.vue"),
    },
    {
      path: "/",
      component: () => import("@/views/layout/AdminLayout.vue"),
      name: "admin",
      children: adminPages,
    },
  ],
});

router.beforeEach(async (to) => {
  NProgress.start();
  const auth = useAuthStore();
  if (to.name === "forbidden") return true;
  if (auth.isLoggedIn) await auth.bootstrapSession();
  if (to.name === "login") {
    return auth.isLoggedIn ? adminLanding(auth.permissions, to.query.redirect) : true;
  }
  if (!auth.isLoggedIn) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (to.name === "admin") return adminLanding(auth.permissions);

  if (!hasStaffEntry(auth.permissions)) {
    return { path: "/403" };
  }

  const need = (to.meta?.permissions ?? []) as string[];
  if (need.length > 0 && !hasAnyPermission(auth.permissions, need)) {
    return { path: "/403" };
  }

  return true;
});

router.afterEach(() => {
  NProgress.done();
});

export default router;
