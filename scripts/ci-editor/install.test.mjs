import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { checkEditorArchive } from "./check.mjs";

const archive = Buffer.from("original editor archive");
const digest = createHash("sha512").update(archive).digest("base64");
const entry = `  '@yanivjs/yaniv-editor@0.5.5':
    resolution: {integrity: sha512-${digest}}
`;

test("只为锁定版本提供包，校验内容发生变化时拒绝安装", () => {
  assert.equal(
    checkEditorArchive(entry, archive),
    "/@yanivjs/yaniv-editor/-/yaniv-editor-0.5.5.tgz",
  );
  assert.throws(() => checkEditorArchive(entry, Buffer.from("changed")), /不一致/);
});

test("没有编辑器校验值或出现多个版本时拒绝猜测", () => {
  assert.throws(() => checkEditorArchive("", archive), /只能包含一个/);
  assert.throws(
    () => checkEditorArchive(entry + entry.replace("0.5.5", "0.6.0"), archive),
    /只能包含一个/,
  );
});
