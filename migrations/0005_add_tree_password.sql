-- 圣诞树留言：新增登录密码列（用户创建树时自行设置，用于「树名称 + 密码」登录）
-- 存储格式：salt:sha256(salt + ":" + password) 十六进制，salt 为 16 字节随机 hex
-- 默认空字符串表示历史树未设置密码（仍可用原暗号进入）
ALTER TABLE trees ADD COLUMN password TEXT NOT NULL DEFAULT '';