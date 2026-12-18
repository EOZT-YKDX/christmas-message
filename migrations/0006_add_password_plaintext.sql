-- 圣诞树留言：新增创建者密码明文列，仅供管理员在 CMS 后台查看（协助找回密码）
-- password 仍为加盐哈希用于登录校验；password_plaintext 明文存储，历史树默认为空
ALTER TABLE trees ADD COLUMN password_plaintext TEXT NOT NULL DEFAULT '';