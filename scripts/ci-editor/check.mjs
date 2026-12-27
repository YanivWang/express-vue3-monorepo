import { createHash } from "node:crypto";

/** 安装之前就检查包的完整性。即使 runner 命中旧的 pnpm 缓存也不能绕过。 */
export function checkEditorArchive(lock, data) {
  const entries = [
    ...lock.matchAll(
      /^ {2}'@yanivjs\/yaniv-editor@([\d.]+)':\s+resolution: \{integrity: (sha512-[^}]+)\}/gm,
    ),
  ];
  if (entries.length !== 1) throw new Error("锁文件必须且只能包含一个带校验值的编辑器版本");
  const [, version, integrity] = entries[0];
  const actual = "sha512-" + createHash("sha512").update(data).digest("base64");
  if (actual !== integrity)
    throw new Error(`公开源码构建包与锁定的编辑器 ${version} 不一致，请核对源码提交和构建工具版本`);
  return `/@yanivjs/yaniv-editor/-/yaniv-editor-${version}.tgz`;
}
