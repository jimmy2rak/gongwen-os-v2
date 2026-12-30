// ─── 菜单可见性目录 ───────────────────────────────
// 定义侧边栏「菜单可见性」设置的树状结构。
// 采用分组（branch）→ 菜单项（leaf）的二级树，便于日后扩展为真正的二级菜单。
// 叶子节点 id 与 Sidebar 导航项的 href 保持一致，供侧边栏按配置过滤渲染。

export interface MenuNode {
  id: string;
  label: string;
  href?: string;          // 叶子节点：跳转地址（同时作为稳定标识）
  children?: MenuNode[];  // 分支节点：子菜单
}

export const MENU_TREE: MenuNode[] = [
  {
    id: "grp-write",
    label: "写作",
    children: [
      { id: "/", label: "公文编辑器", href: "/" },
      { id: "/quick-draft", label: "一键初稿", href: "/quick-draft" },
      { id: "/templates", label: "模板管理", href: "/templates" },
    ],
  },
  {
    id: "grp-data",
    label: "资料库",
    children: [
      { id: "/knowledge", label: "公文知识库", href: "/knowledge" },
      { id: "/hotspots", label: "热点推送", href: "/hotspots" },
      { id: "/documents", label: "文档管理", href: "/documents" },
    ],
  },
  {
    id: "grp-sys",
    label: "其他",
    children: [
      { id: "/home", label: "首页", href: "/home" },
      { id: "/trash", label: "回收站", href: "/trash" },
      { id: "/settings", label: "系统设置", href: "/settings" },
    ],
  },
];

/** 收集所有叶子菜单 id（即稳定标识） */
export function getAllMenuIds(): string[] {
  const ids: string[] = [];
  const walk = (nodes: MenuNode[]) => {
    for (const n of nodes) {
      if (n.children?.length) walk(n.children);
      else if (n.id) ids.push(n.id);
    }
  };
  walk(MENU_TREE);
  return ids;
}

/** 默认：所有菜单均可见 */
export const DEFAULT_MENU_VISIBLE: string[] = getAllMenuIds();

/** 判断某个菜单 id 在当前可见集合里是否应显示（可见集为空/未加载时默认显示） */
export function isMenuVisible(visibleIds: string[] | null, id: string): boolean {
  if (!visibleIds) return true;
  return visibleIds.includes(id);
}

export const DEFAULT_DOCK = ["/home", "/", "/documents", "/knowledge"];
export const DOCK_LIMIT = 4;

export function dockItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_DOCK];
  return [...new Set(value.filter((id): id is string =>
    typeof id === "string" && DEFAULT_MENU_VISIBLE.includes(id)
  ))].slice(0, DOCK_LIMIT);
}

// 旧版 menu_visibility 仅保存侧栏数组。新结构将底栏与侧栏独立保存。
export function readMenuPreferences(raw: unknown) {
  let value = raw;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { value = null; }
  }
  const prefs = value && typeof value === "object" && "sidebar" in value
    ? value as { sidebar: unknown; dock?: unknown } : null;
  const sidebar = prefs ? prefs.sidebar : value;
  const menuVisibility = Array.isArray(sidebar) && (prefs || sidebar.length)
    ? DEFAULT_MENU_VISIBLE.filter(id => sidebar.includes(id)) : DEFAULT_MENU_VISIBLE;
  return { menuVisibility, mobileMenu: dockItems(prefs?.dock ?? DEFAULT_DOCK.filter(id => menuVisibility.includes(id))) };
}
