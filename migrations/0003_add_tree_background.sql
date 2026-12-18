-- 圣诞树留言：新增场景背景列，支持成品页背景图
-- 默认空字符串表示无背景，保证历史树外观不变
ALTER TABLE trees ADD COLUMN background_type TEXT NOT NULL DEFAULT '';