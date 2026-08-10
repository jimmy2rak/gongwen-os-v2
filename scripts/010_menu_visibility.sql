-- 010_menu_visibility.sql
-- 用户偏好表新增「菜单可见性」列（按账号独立设置侧边栏菜单显示）。
-- 在已有的 user_preference 表上追加一列，重复执行安全（脚本容错跳过重复列）。

ALTER TABLE user_preference ADD COLUMN menu_visibility TEXT;  -- JSON：可见侧边栏菜单 id 数组
