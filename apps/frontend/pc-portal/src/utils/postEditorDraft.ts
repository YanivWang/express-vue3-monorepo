const DRAFT_PREFIX = "pc_portal_post_editor_draft:";

export interface PostEditorDraft {
  title: string;
  categoryId: number | null;
  published: boolean;
  coverUrl: string | null;
  contentHtml: string;
  savedAt: number;
  /** 编辑时取得的服务端版本。历史草稿和新文章没有此字段。 */
  baseVersion?: number;
}

/** 旧键没有作者信息，不能把未认领的内容归给下一位登录者。 */
export function draftStorageKey(ownerId: number, postId: number | null): string {
  return `${DRAFT_PREFIX}user:${ownerId}:${postId ?? "new"}`;
}

export function readPostEditorDraft(key: string): PostEditorDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === "") return null;
    const parsed = JSON.parse(raw) as PostEditorDraft;
    if (typeof parsed.savedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writePostEditorDraft(key: string, draft: PostEditorDraft): void {
  localStorage.setItem(key, JSON.stringify(draft));
}

export function clearPostEditorDraft(key: string): void {
  localStorage.removeItem(key);
}

export function formatDraftSavedAt(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
