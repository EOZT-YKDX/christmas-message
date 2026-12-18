-- 圣诞树留言：新增树型与树顶饰列，支持多树型 / 多顶饰选择
ALTER TABLE trees ADD COLUMN tree_type TEXT NOT NULL DEFAULT 'snow';
ALTER TABLE trees ADD COLUMN topper_type TEXT NOT NULL DEFAULT 'star';