import { ElMessage } from "element-plus";
import { computed, onBeforeUnmount, ref, watch } from "vue";

import { useAuthStore } from "@/stores/auth";
import {
  clearPostEditorDraft,
  draftStorageKey,
  formatDraftSavedAt,
  type PostEditorDraft,
  readPostEditorDraft,
  writePostEditorDraft,
} from "@/utils/postEditorDraft";

import type { PostEditorBridge, PostEditorFormState } from "./usePostEditorForm";

const AUTOSAVE_DEBOUNCE_MS = 2000;

/**
 * 本地草稿：定时落 localStorage，并在进入页面时按需恢复。
 *
 * 恢复策略对新建与编辑不同：新建页只要有草稿就用；编辑页只有当草稿比
 * 服务端版本新时才覆盖，否则会拿旧草稿盖掉别处已经保存的内容。
 */
export function usePostEditorDraft(
  state: PostEditorFormState,
  editId: number | null,
  editor: () => PostEditorBridge | null,
) {
  // 打开时固定作者与文章。登录状态变化不能把旧定时器或迟到的保存结果指向另一个人的草稿。
  const auth = useAuthStore();
  const ownerId = auth.claims?.id;
  const key =
    ownerId != null && Number.isSafeInteger(ownerId) && ownerId > 0
      ? draftStorageKey(ownerId, editId)
      : null;
  const draftSavedAt = ref<number | null>(null);
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  const autosaveHintText = computed(() => {
    if (draftSavedAt.value == null) return "";
    return `草稿已保存 · ${formatDraftSavedAt(draftSavedAt.value)}`;
  });

  function persistDraft() {
    // 加载中或正在提交时落盘没有意义，还可能把中间态写进去
    if (!key || auth.claims?.id !== ownerId || state.loading.value || state.saving.value) return;
    const contentHtml = editor()?.getHTML() ?? state.editorInitialContent.value;
    const savedAt = Date.now();
    writePostEditorDraft(key, {
      title: state.form.title,
      categoryId: state.form.categoryId,
      published: state.form.published,
      coverUrl: state.coverUrl.value,
      contentHtml,
      savedAt,
    });
    draftSavedAt.value = savedAt;
    state.markDirty();
  }

  function scheduleAutosave() {
    if (autosaveTimer != null) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      persistDraft();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  function applyDraft(draft: PostEditorDraft) {
    state.form.title = draft.title;
    state.form.categoryId = draft.categoryId;
    state.form.published = draft.published;
    state.coverUrl.value = draft.coverUrl;
    state.editorInitialContent.value = draft.contentHtml?.trim() || "<p></p>";
    draftSavedAt.value = draft.savedAt;
  }

  function restoreDraft(serverUpdatedAt?: string) {
    if (!key || auth.claims?.id !== ownerId) return;
    const local = readPostEditorDraft(key);
    if (!local) return;
    if (editId != null) {
      const serverTime = Date.parse(serverUpdatedAt ?? "");
      if (!Number.isFinite(serverTime) || local.savedAt <= serverTime) return;
    }
    applyDraft(local);
    ElMessage.info("已恢复本地草稿");
  }

  function clearDraft() {
    if (autosaveTimer != null) clearTimeout(autosaveTimer);
    if (key) clearPostEditorDraft(key);
    draftSavedAt.value = null;
  }

  // 表单字段一变就标脏并排定一次自动保存（正文的变化走编辑器 update-html 事件）
  watch(
    () =>
      [
        state.form.title,
        state.form.categoryId,
        state.form.published,
        state.coverUrl.value,
      ] as const,
    () => {
      state.markDirty();
      scheduleAutosave();
    },
  );

  onBeforeUnmount(() => {
    if (autosaveTimer != null) clearTimeout(autosaveTimer);
  });

  return {
    draftSavedAt,
    autosaveHintText,
    persistDraft,
    scheduleAutosave,
    restoreDraft,
    clearDraft,
  };
}
