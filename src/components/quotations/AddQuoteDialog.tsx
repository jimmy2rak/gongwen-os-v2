"use client";

import { useEffect, useMemo, useState } from "react";
import { Quote, X, Check, CheckSquare, Square, Plus } from "@/components/ui/icons";
import { useQuotations } from "@/lib/quotations/use-quotations";
import { useQuoteCategories, categoryColor } from "@/lib/quotations/use-categories";

type CatCtrl = ReturnType<typeof useQuoteCategories>;

interface AddQuoteDialogProps {
  open: boolean;
  onClose: () => void;
  defaultText: string;
  sourceType: string;
  sourceId?: string;
  sourceTitle?: string;
  onAdded?: () => void;
  /** 共享分类控制器：知识库页面把同一实例传给 QuoteLibrary 与对话框，保证新建后 tab 立即刷新 */
  catCtrl?: CatCtrl;
}

export function AddQuoteDialog({
  open,
  onClose,
  defaultText,
  sourceType,
  sourceId = "",
  sourceTitle = "",
  onAdded,
  catCtrl,
}: AddQuoteDialogProps) {
  const internal = useQuoteCategories();
  const { categories, addCategory } = catCtrl || internal;
  const existingNames = useMemo(() => categories.map((c) => c.name), [categories]);

  const [text, setText] = useState(defaultText);
  const [selected, setSelected] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [newInput, setNewInput] = useState("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { addQuote } = useQuotations();

  useEffect(() => {
    if (open) {
      setText(defaultText);
      setSelected([]);
      setPanelOpen(false);
      setNewInput("");
      setSearch("");
      setErr(null);
      setSaving(false);
    }
  }, [open, defaultText]);

  if (!open) return null;

  const isNew = (name: string) => !existingNames.includes(name);
  const newOnes = selected.filter(isNew);

  const toggle = (name: string) =>
    setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));

  const remove = (name: string) => setSelected((s) => s.filter((x) => x !== name));

  // 一次性建多个：逗号/中文逗号分隔
  const addNew = () => {
    const names = newInput.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    if (names.length === 0) return;
    setSelected((s) => Array.from(new Set([...s, ...names])));
    setNewInput("");
  };

  const submit = async () => {
    const c = text.trim();
    if (!c) { setErr("金句内容不能为空"); return; }
    setSaving(true);
    setErr(null);
    // 新建分类同步到用户数据（quote_categories 表），失败不阻塞保存
    const toCreate = selected.filter(isNew);
    for (const n of toCreate) {
      try { await addCategory(n); } catch { /* 忽略，金句自身仍会记录该分类名 */ }
    }
    const r = await addQuote({
      content: c,
      sourceType,
      sourceId,
      sourceTitle,
      category: selected.length ? selected : "",
    });
    setSaving(false);
    if (r.success) {
      onAdded?.();
      onClose();
    } else {
      setErr(r.error?.message || "保存失败");
    }
  };

  return (
    <div data-quote-dialog className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-[92vw] max-w-[460px] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
            <Quote className="w-4 h-4 text-amber-500" /> 添加金句
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block text-[11px] text-gray-500 mb-1">金句内容</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          autoFocus
          className="w-full text-sm text-gray-800 border border-gray-200 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-amber-300 resize-none"
          placeholder="选中的文字将自动填入，可手动调整"
        />

        {/* ── 分类多选 + 新建 ── */}
        <label className="block text-[11px] text-gray-500 mb-1 mt-3">分类（可多选，也可新建）</label>
        <div className="relative">
          {/* 已选标签 */}
          <div
            onClick={() => setPanelOpen((o) => !o)}
            className="min-h-[2.5rem] w-full flex flex-wrap items-center gap-1.5 p-2 border border-gray-200 rounded-lg cursor-pointer hover:border-amber-300 transition-colors"
          >
            {selected.length === 0 ? (
              <span className="text-xs text-gray-400">点击选择已有分类，或新建（可一次建多个）</span>
            ) : (
              selected.map((n) => (
                <span
                  key={n}
                  className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: `${categoryColor(n)}1a`, color: categoryColor(n) }}
                >
                  {n}
                  <button
                    onClick={(e) => { e.stopPropagation(); remove(n); }}
                    className="hover:text-black"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))
            )}
          </div>

          {panelOpen && (
            <>
              <div className="fixed inset-0 z-[125]" onClick={() => setPanelOpen(false)} />
              <div className="absolute z-[130] mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl p-2">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索已有分类"
                  className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 mb-1.5 focus:outline-none focus:ring-1 focus:ring-amber-300"
                />
                <div className="max-h-40 overflow-auto">
                  {categories.length === 0 && (
                    <div className="px-2 py-2 text-[10px] text-gray-300">暂无已有分类，可在下方新建</div>
                  )}
                  {categories
                    .filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
                    .map((c) => {
                      const checked = selected.includes(c.name);
                      return (
                        <button
                          key={c.id}
                          onClick={() => toggle(c.name)}
                          className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2 rounded"
                        >
                          {checked
                            ? <CheckSquare className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                            : <Square className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />}
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: categoryColor(c.name, c.color) }} />
                          <span className="text-gray-600 truncate">{c.name}</span>
                          {c.count > 0 && <span className="text-[9px] text-gray-400 ml-auto">{c.count}</span>}
                        </button>
                      );
                    })}
                </div>

                {/* 新建分类（逗号分隔可一次建多个） */}
                <div className="border-t border-gray-100 mt-1.5 pt-2 flex items-center gap-1.5">
                  <input
                    value={newInput}
                    onChange={(e) => setNewInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addNew(); } }}
                    placeholder="新建分类（逗号分隔可建多个）"
                    className="flex-1 text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-amber-300"
                  />
                  <button
                    onClick={addNew}
                    disabled={!newInput.trim()}
                    className="flex items-center gap-0.5 px-2 py-1.5 text-[11px] bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50"
                  >
                    <Plus className="w-3 h-3" /> 添加
                  </button>
                </div>

                {/* 待落库的新分类 */}
                {newOnes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] text-gray-400">将新建：</span>
                    {newOnes.map((n) => (
                      <span
                        key={n}
                        className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200"
                      >
                        {n}
                        <button onClick={() => remove(n)} className="hover:text-amber-900">
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {sourceTitle && (
          <div className="mt-3 text-[11px] text-gray-400 truncate">
            来源：{sourceTitle || "（手动录入）"}
          </div>
        )}

        {err && <div className="mt-2 text-xs text-red-500">{err}</div>}

        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose}
            className="px-4 py-2 text-xs text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">取消</button>
          <button onClick={submit} disabled={saving}
            className="flex items-center gap-1 px-4 py-2 text-xs bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-60">
            <Check className="w-3.5 h-3.5" /> {saving ? "保存中..." : "保存金句"}
          </button>
        </div>
      </div>
    </div>
  );
}
