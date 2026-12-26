import { ElMessage, ElMessageBox } from "element-plus";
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

/** 编辑草稿绑定文章内容版本。客户端时间只用于显示，不参与版本比较。 */
export function usePostEditorDraft(
  state: PostEditorFormState,
  editId: number | null,
  editor: () => PostEditorBridge | null,
) {
  // 打开时固定作者与文章。登录状态变化不能把旧定时器或迟到的保存结果指向另一个人的草稿。
  const auth = useAuthStore();
  const ownerId = auth.claims?.id;
  let key =
    ownerId != null && Number.isSafeInteger(ownerId) && ownerId > 0
      ? draftStorageKey(ownerId, editId)
      : null;
  const draftSavedAt = ref<number | null>(null);
  let writtenThisSession = false;
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  const autosaveHintText = computed(() => {
    if (draftSavedAt.value == null) return "";
    return `草稿已保存 · ${formatDraftSavedAt(draftSavedAt.value)}`;
  });

  function cancelAutosave() {
    if (autosaveTimer != null) clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }

  // 新建成功后仍可能有在途修改。先写入已分配的文章 ID，再移除新建页副本。
  function persistDraft(createdId?: number) {
    cancelAutosave();
    if (!key || auth.claims?.id !== ownerId || ownerId == null || state.loading.value) return false;
    const target = createdId == null ? key : draftStorageKey(ownerId, createdId);
    const savedAt = Date.now();
    try {
      writePostEditorDraft(target, {
        title: state.form.title,
        categoryId: state.form.categoryId,
        published: state.form.published,
        coverUrl: state.coverUrl.value,
        contentHtml: editor()?.getHTML() ?? state.editorInitialContent.value,
        savedAt,
        baseVersion: state.contentVersion.value,
      });
      if (target !== key) clearPostEditorDraft(key);
      key = target;
      writtenThisSession = true;
      draftSavedAt.value = savedAt;
      return true;
    } catch {
      draftSavedAt.value = null;
      ElMessage.warning("无法写入本地草稿，请保留当前页面并重试保存");
      return false;
    }
  }

  function scheduleAutosave() {
    cancelAutosave();
    // 初始化时不覆盖已有草稿。若中间状态已写入过，撤销回初始内容也要同步。
    if (state.loading.value || (!state.dirty.value && !writtenThisSession)) return;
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

  async function restoreDraft() {
    if (!key || auth.claims?.id !== ownerId) return;
    const local = readPostEditorDraft(key);
    if (!local) return;
    if (
      editId != null &&
      (local.baseVersion == null || local.baseVersion !== state.contentVersion.value)
    ) {
      try {
        await ElMessageBox.confirm(
          "本地草稿与服务器版本不一致。选择服务器版本后，开始编辑前仍会保留本地副本。",
          "选择编辑版本",
          {
            confirmButtonText: "使用服务器版本",
            cancelButtonText: "恢复本地草稿",
            showClose: false,
            closeOnClickModal: false,
            closeOnPressEscape: false,
            distinguishCancelAndClose: true,
          },
        );
        return;
      } catch (choice) {
        if (choice !== "cancel" || auth.claims?.id !== ownerId) return;
      }
    }
    applyDraft(local);
    ElMessage.info("已恢复本地草稿");
  }

  function clearDraft() {
    cancelAutosave();
    if (key && auth.claims?.id === ownerId) clearPostEditorDraft(key);
    draftSavedAt.value = null;
    writtenThisSession = false;
  }

  // 表单字段一变就标脏并排定一次自动保存（正文的变化走编辑器 update-html 事件）
  watch(
    () => [state.form.title, state.form.categoryId, state.coverUrl.value] as const,
    () => {
      state.markDirty();
      scheduleAutosave();
    },
  );

  onBeforeUnmount(cancelAutosave);

  return {
    draftSavedAt,
    autosaveHintText,
    persistDraft,
    scheduleAutosave,
    restoreDraft,
    clearDraft,
  };
}
