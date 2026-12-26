import { QueryTypes, type QueryInterface } from "sequelize";

/** TEXT 不能容纳 JSON 请求上限内的长篇 UTF-8 正文。只调整文章列。 */
export async function up({ sequelize }: QueryInterface): Promise<void> {
  await sequelize.query(
    "ALTER TABLE Posts MODIFY COLUMN content MEDIUMTEXT NOT NULL COMMENT '内容'",
  );
}

export async function down({ sequelize }: QueryInterface): Promise<void> {
  const tooLong = await sequelize.query(
    "SELECT id FROM Posts WHERE OCTET_LENGTH(content) > 65535 LIMIT 1",
    {
      type: QueryTypes.SELECT,
    },
  );
  if (tooLong.length) {
    throw new Error("已有文章正文超过 TEXT 的 65535 字节，拒绝截断回滚");
  }
  await sequelize.query("ALTER TABLE Posts MODIFY COLUMN content TEXT NOT NULL COMMENT '内容'");
}
