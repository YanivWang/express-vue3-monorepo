import { describe, expect, it } from "vitest";

import { mergeCoverIntoContent, parseEditorContent } from "./postEditorCover";

describe("专用封面和普通正文图", () => {
  const src = "/uploads/inline.png";
  const body = '<p><img src="/uploads/inline.png" alt="插图" /></p><p>正文</p>';
  it("正文图片与封面同地址时移除封面也不删除正文图片", () => {
    const withCover = mergeCoverIntoContent(body, src, "标题");
    expect(parseEditorContent(withCover)).toEqual({ coverUrl: src, bodyHtml: body });
    expect(mergeCoverIntoContent(withCover, null, "标题")).toBe(body);
    expect(mergeCoverIntoContent(withCover, src, "标题")).toBe(withCover);
  });
  it("含正文的段落即使带有标记也不能被当作专用封面删除", () => {
    const ordinary = '<p data-post-cover="1"><img src="/uploads/inline.png" />图注</p>';
    expect(parseEditorContent(ordinary)).toEqual({ coverUrl: null, bodyHtml: ordinary });
    expect(mergeCoverIntoContent(ordinary, null, "标题")).toBe(ordinary);
  });
});
