import fs from "node:fs";

import { describe, expect, it, vi } from "vitest";

import {
  SENSITIVE_CONTENT_MSG,
  assertNoSensitiveText,
  loadSensitiveWordList,
  sanitizeHtmlContentForStorage,
  sanitizePlainTextComment,
  sanitizeTitleForStorage,
} from "./content-safety.js";

describe("content-safety", () => {
  it("词表不可读时明确失败，不缓存空结果，恢复读取后仍能拦截", () => {
    const read = vi.spyOn(fs, "readFileSync").mockImplementationOnce(() => {
      throw new Error("missing sensitive-words.txt");
    });
    try {
      expect(loadSensitiveWordList).toThrow("missing sensitive-words.txt");
    } finally {
      read.mockRestore();
    }
    expect(loadSensitiveWordList()).toContain("__test_sensitive__");
  });

  it("assertNoSensitiveText hits configured token", () => {
    expect(() => assertNoSensitiveText("hello __test_sensitive__ foo")).toThrowError(
      SENSITIVE_CONTENT_MSG,
    );
  });

  it("sanitizeTitleForStorage strips HTML tags", () => {
    expect(sanitizeTitleForStorage("<b>x</b>")).toBe("x");
    expect(sanitizeTitleForStorage("  ok  ")).toBe("ok");
  });

  it("sanitizePlainTextComment removes script", () => {
    const out = sanitizePlainTextComment("<script>evil()</script>hi");
    expect(out).not.toMatch(/script/i);
    expect(out).toContain("hi");
  });

  it("sanitizeHtmlContentForStorage drops script but keeps safe tags", () => {
    const html = "<p>Hi</p><script>bad()</script>";
    const out = sanitizeHtmlContentForStorage(html);
    expect(out).toMatch(/Hi/);
    expect(out).not.toMatch(/script/i);
  });

  it("keeps table, task list, and upload media paths", () => {
    const html = [
      "<table><tr><td>cell</td></tr></table>",
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="true">',
      '<label><input type="checkbox" checked="checked" /></label><div><p>task</p></div></li></ul>',
      '<img src="/uploads/posts/2026/05/a.webp" alt="pic" />',
      '<video src="/uploads/large/2026/05/v.mp4" controls="true"></video>',
    ].join("");
    const out = sanitizeHtmlContentForStorage(html);
    expect(out).toContain("<table>");
    expect(out).toContain('data-type="taskList"');
    expect(out).toContain('type="checkbox"');
    expect(out).toContain('disabled="disabled"');
    expect(out).toContain("/uploads/posts/2026/05/a.webp");
    expect(out).toContain("/uploads/large/2026/05/v.mp4");
  });

  it("strips external and data URLs from media", () => {
    const html =
      '<p><img src="https://evil.com/x.png" /><video src="data:video/mp4;base64,abc"></video></p>';
    const out = sanitizeHtmlContentForStorage(html);
    expect(out).not.toContain("evil.com");
    expect(out).not.toContain("data:video");
  });

  it("preserves math nodes with data-latex", () => {
    const html =
      '<p><span data-type="math" data-latex="E=mc^2" class="math-node math-inline"></span></p>';
    const out = sanitizeHtmlContentForStorage(html);
    expect(out).toContain('data-latex="E=mc^2"');
    expect(out).toContain('data-type="math"');
  });
});

it("正文仅保留值为 1 的专用封面段标记，仍过滤非本站图片和多余属性", () => {
  const html = sanitizeHtmlContentForStorage(
    '<p data-post-cover="1" data-extra="2"><img src="https://example.org/a.jpg"></p><p data-post-cover="2">普通</p>',
  );
  expect(html).toContain('<p data-post-cover="1">');
  expect(html).toContain("<p>普通</p>");
  expect(html).not.toContain("data-extra");
  expect(html).not.toContain("example.org");
});

it("代码高亮只剥离标签，普通 span 与已转义的文字保留，危险标签仍丢弃", () => {
  const input =
    '<pre><code><span class="token keyword">const</span> x = <span class="hljs-number">10</span>;\n  <span class="hljs">x &gt; 1<script>bad()</script></span></code></pre><span class="plain">正文</span>';
  const clean = '<pre><code>const x = 10;\n  x &gt; 1</code></pre><span class="plain">正文</span>';
  expect(sanitizeHtmlContentForStorage(input)).toBe(clean);
  expect(sanitizeHtmlContentForStorage(clean)).toBe(clean);
});
it.each([sanitizeTitleForStorage, sanitizePlainTextComment])(
  "纯文本符号只处理一次，不把实体字面量当作 HTML",
  (fn) => {
    const text = '1 < 2 && 2 > 1 "R&D" &amp; &lt; &#60;';
    expect(fn("<b>" + text + "</b>")).toBe(text);
    expect(fn(fn(text))).toBe(text);
  },
);
