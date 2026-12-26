/** 封面图最大 5MB（与发布页提示一致） */
export const POST_COVER_MAX_BYTES = 5 * 1024 * 1024;

export const POST_COVER_ACCEPT = "image/jpeg,image/png,image/jpg";

const EMPTY_PARAGRAPH_RE = /<p[^>]*>\s*(<br[^>]*\/?>\s*)*<\/p>/gi;
const MEANINGFUL_BLOCK_RE = /<(img|video|table|iframe|figure|blockquote|pre|ul|ol|hr|h[1-6])\b/i;

function escapeHtmlAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// 只识别首段专用标记且仅含一张图的封面。未标记的历史图片仍属于正文。
const COVER_BLOCK =
  /^\s*<p\b[^>]*\sdata-post-cover=["']1["'][^>]*>\s*<img\b[^>]*\ssrc=["']([^"']+)["'][^>]*>\s*<\/p>\s*/i;

export function stripPostCoverBlock(html: string): string {
  return html.replace(COVER_BLOCK, "").trim();
}

export function parseEditorContent(html: string): { coverUrl: string | null; bodyHtml: string } {
  const trimmed = (html ?? "").trim();
  const cover = trimmed.match(COVER_BLOCK);
  return {
    coverUrl: cover?.[1] ?? null,
    bodyHtml: trimmed.slice(cover?.[0].length ?? 0) || "<p></p>",
  };
}

/** 保存前将封面插入正文首部，供列表 cardCoverUrl 读取首张图 */
export function mergeCoverIntoContent(
  html: string,
  coverUrl: string | null,
  title: string,
): string {
  const body = stripPostCoverBlock(html);
  const src = coverUrl?.trim();
  if (!src) return body || "<p></p>";
  const alt = escapeHtmlAttr(title.trim() || "封面");
  const safeSrc = escapeHtmlAttr(src);
  const block = `<p data-post-cover="1"><img src="${safeSrc}" alt="${alt}" loading="lazy"/></p>`;
  return `${block}${body}`;
}

/** 判断编辑器正文是否为空（纯文本，或图片/表格等非文本块均视为有内容） */
export function isPostEditorBodyEmpty(html: string, plainText = ""): boolean {
  if (plainText.trim().length > 0) return false;

  const body = stripPostCoverBlock((html ?? "").trim());
  if (!body) return true;

  const withoutEmptyParagraphs = body.replace(EMPTY_PARAGRAPH_RE, "").trim();
  if (!withoutEmptyParagraphs) return true;

  const textOnly = withoutEmptyParagraphs
    .replace(/<[^>]+>/g, "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (textOnly.length > 0) return false;

  return !MEANINGFUL_BLOCK_RE.test(withoutEmptyParagraphs);
}

export function validateCoverFile(file: File): string | null {
  if (!/^image\/(jpeg|png|jpg)$/i.test(file.type)) {
    return "仅支持 JPG/PNG 格式";
  }
  if (file.size > POST_COVER_MAX_BYTES) {
    return "封面图大小不能超过 5MB";
  }
  return null;
}
