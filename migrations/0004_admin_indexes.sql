-- 圣诞树留言：管理员接口索引补强与字段名一致性说明
--
-- 字段名一致性：
--   tree_type / topper_type  由 0002_add_tree_topper.sql 引入
--   background_type          由 0003_add_tree_background.sql 引入
--   管理员接口（functions/api/admin/*）统一读写这些列，与代码完全一致，无需再次 ALTER TABLE。
--
-- 索引检查：
--   1) trees.slug 唯一性：0001 已通过「slug TEXT NOT NULL UNIQUE」约束保证
--      （SQLite 会为其自动创建唯一索引 sqlite_autoindex_trees_1）。
--   2) ornaments.tree_id 索引：0001 已有复合索引 idx_ornaments_tree(tree_id, status)，
--      其最左前缀可覆盖按 tree_id 的等值查询/统计/级联删除。
--      此处再补一个单列索引，确保只按 tree_id 过滤时稳定走索引（幂等，可重复执行）。

CREATE INDEX IF NOT EXISTS idx_ornaments_tree_id ON ornaments (tree_id);