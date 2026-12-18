-- 圣诞树留言（D1 / SQLite）
-- 应用方式：wrangler d1 execute <DATABASE_NAME> --file=schema.sql
-- 或在 Cloudflare Dashboard 的 D1 控制台执行。

-- 圣诞树表：slug 公开分享标识，secret_code 加入暗号，owner_token 管理凭证
CREATE TABLE IF NOT EXISTS trees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    secret_code TEXT NOT NULL UNIQUE,
    owner_token TEXT NOT NULL UNIQUE,
    hide_messages INTEGER NOT NULL DEFAULT 0,   -- 0=显示留言 / 1=隐藏全部留言
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 留言挂件表：status 控制单条显隐
CREATE TABLE IF NOT EXISTS ornaments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tree_id INTEGER NOT NULL REFERENCES trees(id),
    nickname TEXT NOT NULL,
    message TEXT NOT NULL,
    ornament_type TEXT NOT NULL,
    x_percent INTEGER NOT NULL,
    y_percent INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'visible',     -- visible / hidden
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_trees_slug ON trees (slug);
CREATE INDEX IF NOT EXISTS idx_trees_secret_code ON trees (secret_code);
CREATE INDEX IF NOT EXISTS idx_ornaments_tree ON ornaments (tree_id, status);

-- 挂件提交限流表（按 IP 哈希 + tree_id 固定窗口计数）
CREATE TABLE IF NOT EXISTS rate_limits (
    ip_hash TEXT NOT NULL,
    tree_id INTEGER NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ip_hash, tree_id)
);

-- 暗号查询限流表（按 IP 哈希固定窗口计数，防暴力枚举）
CREATE TABLE IF NOT EXISTS lookup_limits (
    ip_hash TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0
);