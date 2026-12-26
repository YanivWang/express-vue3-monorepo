import type { QueryInterface } from "sequelize";

// 独立于计数与 DATETIME 的精度。只有文章写入会递增，旧文章从版本 1 开始。
export async function up({ sequelize }: QueryInterface): Promise<void> {
  await sequelize.query(
    "ALTER TABLE Posts ADD COLUMN contentVersion INT UNSIGNED NOT NULL DEFAULT 1",
  );
}

export async function down({ sequelize }: QueryInterface): Promise<void> {
  await sequelize.query("ALTER TABLE Posts DROP COLUMN contentVersion");
}
