import { ElMessage, ElMessageBox } from "element-plus";
import { type Ref } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from "vue-router";

import { createPost, updatePost } from "@/api/posts";
import { isPostEditorBodyEmpty, mergeCoverIntoContent } from "@/utils/postEditorCover";

import type { usePostEditorDraft } from "./usePostEditorDraft";
import type { PostEditorFormState } from "./usePostEditorForm";

/** 保存、发布，以及带未保存改动时的离开拦截 */
export function usePostEditorSave(
  state: PostEditorFormState,
  editId: Ref<number | null>,
  draft: ReturnType<typeof usePostEditorDraft>,
) {
  const router = useRouter();

  let navigatingAfterSave = false;
  // 新建已成功但本地存储不可写时，留在当前页重试也只能更新刚创建的文章。
  let createdId: number | undefined;

  async function save(published?: boolean) {
    if (state.loading.value || state.saving.value) return;
    const bodyHtml = state.getEditorContentHtml();
    const plain = state.getEditorPlainText();
    if (!state.form.title.trim() || isPostEditorBodyEmpty(bodyHtml, plain)) {
      ElMessage.warning("标题与正文不能为空");
      return;
    }
    if (state.form.categoryId == null) {
      ElMessage.warning("请选择栏目");
      return;
    }
    const willPublish = published ?? state.form.published;
    // 封面以专用段落的形式并回正文首段，服务端只存一份 content
    const content = mergeCoverIntoContent(bodyHtml, state.coverUrl.value, state.form.title.trim());
    const submitted = state.takeSnapshot(bodyHtml, willPublish);
    const id = editId.value ?? createdId;
    state.saving.value = true;
    try {
      const payload = {
        title: state.form.title.trim(),
        content,
        categoryId: state.form.categoryId,
        published: willPublish,
      };
      let result;
      try {
        result =
          id == null
            ? await createPost(payload)
            : await updatePost(id, { ...payload, contentVersion: state.contentVersion.value });
      } catch {
        // HTTP 层会显示错误（含版本冲突）。保留本次输入，重开时仍按原始版本处理。
        draft.persistDraft(createdId);
        return;
      }

      const { post } = result;
      if (id == null) createdId = post.id;
      state.contentVersion.value = post.contentVersion;
      state.form.published = willPublish;
      state.resetDirtyBaseline(submitted);
      state.markDirty();
      if (state.dirty.value) {
        // 保留请求发出后继续输入的内容。新建成功时将草稿迁到新文章名下。
        if (!draft.persistDraft(createdId)) return;
        ElMessage.info("提交成功，后续修改已保存在本地，请继续编辑");
        if (editId.value == null) {
          navigatingAfterSave = true;
          await router.replace({ name: "editor-edit", params: { id: post.id } });
        }
        return;
      }

      draft.clearDraft();
      ElMessage.success(willPublish ? (id == null ? "发布成功" : "已保存并发布") : "草稿已保存");
      navigatingAfterSave = true;
      await router.push({ name: "mine" });
    } finally {
      navigatingAfterSave = false;
      state.saving.value = false;
    }
  }

  async function saveAsDraft() {
    await save(false);
  }

  async function saveAndPublish() {
    await save(true);
  }

  async function confirmDiscardIfDirty(): Promise<boolean> {
    if (!state.dirty.value) return true;
    try {
      await ElMessageBox.confirm("有未保存的修改，确定离开？", "提示", {
        type: "warning",
        confirmButtonText: "离开",
        cancelButtonText: "继续编辑",
      });
      return true;
    } catch {
      return false;
    }
  }

  function leaveEditor() {
    void router.push({ name: "mine" });
  }

  function canLeave() {
    if (navigatingAfterSave) return true;
    if (state.saving.value) {
      ElMessage.warning("文章正在保存，请稍候");
      return false;
    }
    return confirmDiscardIfDirty();
  }
  onBeforeRouteLeave(canLeave);
  onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || canLeave());

  return { saveAsDraft, saveAndPublish, leaveEditor };
}
