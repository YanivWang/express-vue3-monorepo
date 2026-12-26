import { QueryTypes, type QueryInterface, type Sequelize, type Transaction } from "sequelize";

// 只转换旧清洗器输出的三个实体。& 必须最后还原，避免把 &amp;lt; 解两次。
// 和 SequelizeMeta 一起提交，进程中断后不会二次解码。文章 HTML 正文不参与。
export const transactional = true;

export async function up(
  _qi: QueryInterface,
  db: Sequelize,
  transaction: Transaction,
): Promise<void> {
  await db.query(
    `UPDATE Posts SET title = REPLACE(REPLACE(REPLACE(title, '&lt;', '<'), '&gt;', '>'), '&amp;', '&')
    WHERE INSTR(title, '&') > 0`,
    { transaction },
  );
  await db.query(
    `UPDATE Comments SET content = REPLACE(REPLACE(REPLACE(content, '&lt;', '<'), '&gt;', '>'), '&amp;', '&')
    WHERE INSTR(content, '&') > 0`,
    { transaction },
  );
  await db.query(
    `UPDATE Posts p LEFT JOIN
    (SELECT postId, COUNT(*) AS total FROM Comments GROUP BY postId) c ON c.postId = p.id
    SET p.commentCount = COALESCE(c.total, 0)
    WHERE p.commentCount <> COALESCE(c.total, 0)`,
    { transaction },
  );
}

// 恢复旧版字段编码。保留已经校正的事实计数。
export async function down(
  _qi: QueryInterface,
  db: Sequelize,
  transaction: Transaction,
): Promise<void> {
  const title = "REPLACE(REPLACE(REPLACE(title, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')";
  const comment = "REPLACE(REPLACE(REPLACE(content, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')";
  const options = { transaction, type: QueryTypes.SELECT } as const;
  const longTitle = await db.query(
    `SELECT id FROM Posts WHERE CHAR_LENGTH(${title}) > 255 LIMIT 1`,
    options,
  );
  const longComment = await db.query(
    `SELECT id FROM Comments WHERE OCTET_LENGTH(${comment}) > 65535 LIMIT 1`,
    options,
  );
  if (longTitle.length || longComment.length)
    throw new Error("还原实体后超出历史字段容量，拒绝截断回滚");
  await db.query(`UPDATE Posts SET title = ${title}`, { transaction });
  await db.query(`UPDATE Comments SET content = ${comment}`, { transaction });
}
