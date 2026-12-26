<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";

import { adminLanding } from "@/router/pages";
import { useAuthStore } from "@/stores/auth";

const router = useRouter();
const auth = useAuthStore();
const landing = computed(() => adminLanding(auth.permissions));

async function returnToLogin() {
  await auth.logout();
  await router.replace("/login");
}
</script>

<template>
  <div style="padding: 24px">
    <el-result
      icon="warning"
      title="无权访问此页面"
      :sub-title="
        landing === '/403'
          ? '当前账号没有可访问的后台页面，请联系管理员。'
          : '请选择您有权限访问的页面。'
      "
    >
      <template #extra>
        <el-button v-if="landing !== '/403'" type="primary" @click="router.replace(landing)"
          >返回后台</el-button
        >
        <el-button @click="returnToLogin">{{
          auth.isLoggedIn ? "退出并重新登录" : "返回登录"
        }}</el-button>
      </template>
    </el-result>
  </div>
</template>
