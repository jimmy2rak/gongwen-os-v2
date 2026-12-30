// ─── 菜单可见性（全局状态） ───────────────────────
// 懒加载当前用户的菜单可见配置，供侧边栏按配置过滤渲染。
// 点击「保存」后才通过 setVisible 更新本状态，从而「保存后再生效」。

import { create } from "zustand";
import { DEFAULT_MENU_VISIBLE, DEFAULT_DOCK, dockItems, getAllMenuIds } from "./menu-catalog";

interface MenuVisibilityState {
  /** 是否已从服务端加载（未加载期间按「全部可见」渲染，避免首屏闪烁） */
  loaded: boolean;
  mobileMenu: string[];
  /** 可见菜单 id 数组；null 表示尚未加载 */
  visibleIds: string[] | null;
  /** 拉取服务端配置 */
  load: () => Promise<void>;
  /** 保存后更新本地可见集合（立即生效于侧边栏） */
  setVisible: (ids: string[], mobileMenu: string[]) => void;
}

let loadingPromise: Promise<void> | null = null;

export const useMenuVisibility = create<MenuVisibilityState>((set, get) => ({
  loaded: false,
  mobileMenu: DEFAULT_DOCK,
  visibleIds: null,

  load: () => {
    if (get().loaded) return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async () => {
      try {
        const res = await fetch("/api/user/preferences");
        const b = await res.json();
        if (b.success) {
          const ids =
            Array.isArray(b.menuVisibility)
              ? b.menuVisibility.filter((x: unknown) => typeof x === "string")
              : DEFAULT_MENU_VISIBLE;
          // 兼容：过滤掉已不存在的菜单 id
          const valid = new Set(getAllMenuIds());
          set({ mobileMenu: dockItems(b.mobileMenu), visibleIds: ids.filter((id: string) => valid.has(id)), loaded: true });
        } else {
          set({ visibleIds: DEFAULT_MENU_VISIBLE, loaded: true });
        }
      } catch {
        set({ visibleIds: DEFAULT_MENU_VISIBLE, loaded: true });
      }
    })();
    return loadingPromise;
  },

  setVisible: (ids, mobileMenu) => set({ mobileMenu: dockItems(mobileMenu), visibleIds: ids, loaded: true }),
}));
