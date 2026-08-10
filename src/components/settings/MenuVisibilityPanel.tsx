// ─── 菜单可见性设置面板 ───────────────────────────
// 树状列表（分组 → 菜单项），每行一个开关；本地草稿，点击「保存」后才生效。
// 按账号独立设置，保存后侧边栏立即按新配置渲染（通过 menu-visibility store）。

"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Check, AlertCircle } from "lucide-react";
import { MENU_TREE, DEFAULT_MENU_VISIBLE, type MenuNode } from "@/lib/menu-catalog";
import { useMenuVisibility } from "@/lib/menu-visibility";

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[#163f3a]" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export default function MenuVisibilityPanel() {
  const load = useMenuVisibility((s) => s.load);
  const setVisible = useMenuVisibility((s) => s.setVisible);

  // 本地草稿：可见菜单 id 集合（打开时从全局状态初始化）
  const [draft, setDraft] = useState<Set<string>>(new Set(DEFAULT_MENU_VISIBLE));
  const [initialized, setInitialized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    load().then(() => {
      const st = useMenuVisibility.getState();
      const ids = st.visibleIds && st.visibleIds.length ? st.visibleIds : DEFAULT_MENU_VISIBLE;
      setDraft(new Set(ids));
      setInitialized(true);
    });
  }, [load]);

  const toggle = (id: string) => {
    setMsg(null);
    setDraft((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleGroup = (group: MenuNode, selectAll: boolean) => {
    setMsg(null);
    const childIds = (group.children || []).map((c) => c.id).filter(Boolean);
    setDraft((prev) => {
      const n = new Set(prev);
      if (selectAll) childIds.forEach((id) => n.add(id));
      else childIds.forEach((id) => n.delete(id));
      return n;
    });
  };

  const reset = () => {
    setMsg(null);
    setDraft(new Set(DEFAULT_MENU_VISIBLE));
  };

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menuVisibility: Array.from(draft) }),
      });
      const b = await res.json();
      if (b.success) {
        const ids = Array.isArray(b.menuVisibility) && b.menuVisibility.length ? b.menuVisibility : Array.from(draft);
        setVisible(ids);
        setMsg({ type: "success", text: "已保存，侧边栏菜单已更新" });
      } else {
        setMsg({ type: "error", text: b.error?.message || "保存失败" });
      }
    } catch {
      setMsg({ type: "error", text: "网络错误，保存失败" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">菜单可见性</h3>
          <p className="text-xs text-gray-400 mt-1">
            勾选需要在左侧导航栏显示的菜单。设置按当前账号独立保存，点击「保存」后生效。
          </p>
        </div>
        <button
          onClick={reset}
          className="flex items-center gap-1 px-2 py-1.5 text-[11px] text-gray-500 hover:bg-gray-100 rounded-lg flex-shrink-0"
          title="恢复默认（全部显示）"
        >
          <RotateCcw className="w-3.5 h-3.5" /> 默认
        </button>
      </div>

      {/* 树状列表 */}
      <div className="space-y-4">
        {MENU_TREE.map((group) => {
          const leaves = group.children || [];
          const visibleCount = leaves.filter((l) => draft.has(l.id)).length;
          const allOn = leaves.length > 0 && visibleCount === leaves.length;
          return (
            <div key={group.id} className="rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50/80 border-b border-gray-100">
                <span className="text-[13px] font-medium text-gray-700">{group.label}</span>
                <button
                  onClick={() => toggleGroup(group, !allOn)}
                  className="text-[11px] px-2 py-0.5 rounded text-gray-400 hover:text-[#163f3a] hover:bg-[#163f3a]/5 transition-colors"
                >
                  {allOn ? "全部隐藏" : "全部显示"}
                </button>
              </div>
              <div className="divide-y divide-gray-50">
                {leaves.map((leaf) => {
                  const on = draft.has(leaf.id);
                  return (
                    <label
                      key={leaf.id}
                      className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50/60 transition-colors"
                    >
                      <Switch checked={on} onChange={() => toggle(leaf.id)} label={`显示${leaf.label}`} />
                      <span className={`text-sm ${on ? "text-gray-800" : "text-gray-400"}`}>{leaf.label}</span>
                      {leaf.href && (
                        <span className="text-[10px] text-gray-300 font-mono ml-auto">{leaf.href}</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 提示 */}
      {msg && (
        <div
          className={`mt-4 flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg ${
            msg.type === "success"
              ? "text-[#163f3a] bg-[#163f3a]/8 border border-[#163f3a]/15"
              : "text-red-600 bg-red-50 border border-red-100"
          }`}
        >
          {msg.type === "error" && <AlertCircle className="w-3.5 h-3.5" />}
          {msg.type === "success" && <Check className="w-3.5 h-3.5" />}
          {msg.text}
        </div>
      )}

      {/* 保存 */}
      <div className="mt-5 flex justify-end">
        <button
          onClick={save}
          disabled={saving || !initialized}
          className="px-5 py-2.5 text-sm bg-[#163f3a] text-white rounded-xl hover:bg-[#163f3a]/85 disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </div>
  );
}
