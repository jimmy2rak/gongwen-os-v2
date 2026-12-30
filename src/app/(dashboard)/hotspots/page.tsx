// ─── 爬虫热点文章展示页（读取 hot_article）────────
// 使用 stale-while-revalidate 缓存 + 骨架屏异步加载。

"use client";

import { DocumentSummary } from "@/components/ui/DocumentSummary";

import { useEffect, useState, useRef, useMemo } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ExportMenu } from "@/components/editor/ExportMenu";
import { CategoryFilterPills } from "@/components/ui/CategoryFilterPills";
import { getAllCategories } from "@/types";
import {
  Newspaper, ExternalLink, Clock, Tag, RefreshCw, Eye, Star, FileText,
  Plus, ChevronLeft, CheckCircle,
} from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { toggleFavorite } from "@/lib/favorite-store";
import { useAuthStore } from "@/stores/auth.store";
import { getCachedData, writePreload } from "@/lib/preload-cache";
import { PreviewModal } from "@/components/editor/PreviewModal";
import { escapeText } from "@/lib/official-layout";
import { useQuotationStore } from "@/stores/quotation.store";


interface CacheItem { data: any; fetchedAt: number; }
const _cache = new Map<string, CacheItem>();
const STALE_MS = 30_000;

function cachedFetch(key: string, fetcher: () => Promise<any>): Promise<any> {
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < STALE_MS) return Promise.resolve(hit.data);
  return fetcher().then((d) => { _cache.set(key, { data: d, fetchedAt: Date.now() }); return d; });
}

interface HotArticleItem {
  id: string;
  sourceId: string | null;
  sourceName: string | null;
  columnId: string | null;
  title: string;
  contentPlain: string | null;
  contentHtml: string | null;
  pageName: string | null;
  originUrl: string | null;
  crawlDate: string | null;
  isPublished: number | boolean;
  createdAt: number;
}

// 只保留来源正文的排版结构，不把采集页的样式、脚本和事件带入应用。
function articleMarkup(item: HotArticleItem) {
  const template = document.createElement("template");
  template.innerHTML = item.contentHtml || "";
  const allowed = new Set("P BR H1 H2 H3 H4 STRONG B EM I U BLOCKQUOTE UL OL LI TABLE THEAD TBODY TR TH TD".split(" "));
  const safeUrl = (raw: string | null) => {
    if (!raw) return "";
    try {
      const url = new URL(raw, item.originUrl || undefined);
      return ["http:", "https:"].includes(url.protocol) ? escapeText(url.href).replaceAll('"', "&quot;") : "";
    } catch { return ""; }
  };
  const render = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent || "");
    if (!(node instanceof HTMLElement) || /^(SCRIPT|STYLE|NOSCRIPT|IFRAME|OBJECT|TEMPLATE)$/.test(node.tagName)) return "";
    if (node.tagName === "BR") return "<br>";
    if (node.tagName === "IMG") {
      const src = safeUrl(node.getAttribute("src"));
      const alt = escapeText(node.getAttribute("alt") || "").replaceAll('"', "&quot;");
      return src ? `<img src="${src}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer">` : alt;
    }
    const body = Array.from(node.childNodes, render).join("");
    if (node.tagName === "A") {
      const href = safeUrl(node.getAttribute("href"));
      return href ? `<a href="${href}" target="_blank" rel="noreferrer">${body}</a>` : body;
    }
    if (node.tagName === "DIV" && !node.querySelector("p,div,table,ul,ol")) return `<p>${body}</p>`;
    if (!allowed.has(node.tagName)) return body;
    const tag = node.tagName.toLowerCase();
    return `<${tag}>${body}</${tag}>`;
  };
  const first = template.content.firstElementChild;
  if (first?.textContent?.trim() === item.title.trim()) first.remove();
  let body = Array.from(template.content.childNodes, render).join("").trim();
  if (!body || !body.includes("<")) {
    const lines = (item.contentPlain || template.content.textContent || "").split(/\r?\n/).map(t => t.trim()).filter(Boolean);
    if (lines[0] === item.title.trim()) lines.shift();
    body = lines.map(t => `<p>${escapeText(t)}</p>`).join("");
  }
  return `<div data-type="doc-title" class="doc-title">${escapeText(item.title)}</div>${body || "<p>（无正文）</p>"}`;
}

export default function HotArticlesPage() {
  const router = useRouter();
  const [items, setItems] = useState<HotArticleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSrc, setActiveSrc] = useState<string>("");
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // 全屏文档预览
  const [preview, setPreview] = useState<HotArticleItem | null>(null);
  // 收藏转文档弹窗
  const [favDialog, setFavDialog] = useState<HotArticleItem | null>(null);
  const [favCat, setFavCat] = useState<string>("通知");

  const [locateContent, setLocateContent] = useState("");
  const pendingRef = useRef<{ sourceId: string; content: string } | null>(null);
  const locatedRef = useRef(false);

  const allCats = getAllCategories();
  const mounted = useRef(true);

  const showToast = (type: "success" | "error", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 2500);
  };

  const loadData = (skipCache = false) => {
    const userId = useAuthStore.getState().user?.id;
    // 先读本地预加载缓存，秒开
    const cached = getCachedData<{ data: HotArticleItem[] }>(userId, "hotspots");
    if (cached?.data?.length) {
      setItems(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const fetchFn = () => fetch("/api/hot-articles").then((r) => r.json());
    const promise = skipCache ? fetchFn() : cachedFetch("/api/hot-articles", fetchFn);
    promise
      .then((b) => {
        if (mounted.current && b.success) {
          const list = (b.data as HotArticleItem[]) || [];
          setItems(list);
          writePreload(userId, "hotspots", { success: true, data: list });
        }
      })
      .catch(() => {})
      .finally(() => { if (mounted.current) setLoading(false); });
  };
  useEffect(() => { mounted.current = true; loadData(); return () => { mounted.current = false; };   }, []);

  // 从金句库跳转定位：读取 pendingLocate，文章加载后自动打开并定位
  useEffect(() => {
    const pl = useQuotationStore.getState().pendingLocate;
    if (pl) { pendingRef.current = pl; useQuotationStore.getState().clearPendingLocate(); }
  }, []);
  useEffect(() => {
    if (pendingRef.current && !locatedRef.current && items.length && !preview) {
      const art = items.find((i) => i.id === pendingRef.current!.sourceId);
      if (art) { locatedRef.current = true; setLocateContent(pendingRef.current.content); setPreview(art); }
    }
  }, [items]);

  // 去重后的筛选选项：来源（人民日报 / 新华网 等大分类）
  const srcs = Array.from(new Set(items.map((i) => i.sourceName).filter(Boolean) as string[])).sort();
  // 客户端按来源筛选（不依赖 API 的 source_id 字段，保证 pill 一定生效）
  const visibleItems = activeSrc ? items.filter((i) => i.sourceName === activeSrc) : items;

  // ── 收藏转文档（收藏到文档管理） ──
  const handleFavToDoc = async () => {
    if (!favDialog) return;
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: favDialog.title,
          category: favCat,
          content: articleMarkup(favDialog),
          format: "simple",
        }),
      });
      const b = await res.json();
      if (b.success) {
        // 同步收藏到文档管理（favorite-store）
        toggleFavorite(b.data.id);
        showToast("success", "已转入文档管理并收藏");
        if (b.data?.id) router.push(`/documents/${b.data.id}`);
      } else {
        showToast("error", "创建文档失败");
      }
    } catch {
      showToast("error", "网络错误");
    }
    setFavDialog(null);
  };

  // ── 仅保存到文档管理（不收藏） ──
  const handleSaveAsDocWithoutFav = async (item: HotArticleItem) => {
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          category: item.columnId || "通知",
          content: articleMarkup(item),
          format: "simple",
        }),
      });
      const b = await res.json();
      if (b.success) {
        showToast("success", "已保存到文档管理");
        if (b.data?.id) router.push(`/documents/${b.data.id}`);
      } else {
        showToast("error", "创建文档失败");
      }
    } catch {
      showToast("error", "网络错误");
    }
  };

  // ── 编辑为文档（旧逻辑：创建+收藏） ──
  const handleEditAsDoc = async (item: HotArticleItem) => {
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          category: item.columnId || "通知",
          content: articleMarkup(item),
          format: "simple",
        }),
      });
      const b = await res.json();
      if (b.success && b.data?.id) {
        showToast("success", "已创建文档");
        router.push(`/documents/${b.data.id}`);
      }
    } catch {
      showToast("error", "创建文档失败");
    }
  };

  const fmtTime = (ts: number) => {
    const d = new Date(ts * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const article = useMemo(() => preview ? articleMarkup(preview) : "", [preview]);
  const openPreview = (item: HotArticleItem) => {
    setLocateContent("");
    setPreview(item);
  };

  useEffect(() => {
    if (!preview) return;
    const previous = document.activeElement;
    const back = document.getElementById("reader-back");
    back?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [preview]);

  useEffect(() => {
    if (!preview) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("[data-quote-dialog]")) return;
      if (favDialog) setFavDialog(null);
      else setPreview(null);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [preview, favDialog]);

  return (
    <DashboardLayout title="热点推送">
      {preview && (
        <PreviewModal
          open
          onClose={() => setPreview(null)}
          title={preview.title}
          content={article}
          docId={preview.id}
          sourceType="hotspot"
          locateText={locateContent}
          fullscreenToolbar={
            <div className="ink-reader-bar">
              <button id="reader-back" type="button" aria-label="返回热点推送" title="返回热点推送" onClick={() => setPreview(null)}>
                <ChevronLeft /><span>热点推送</span>
              </button>
              <div className="ink-reader-source">{[preview.sourceName, preview.crawlDate].filter(Boolean).join(" · ")}</div>
              {preview.originUrl && /^https?:\/\//i.test(preview.originUrl) && (
                <a href={preview.originUrl} target="_blank" rel="noreferrer" aria-label="查看原文" title="查看原文">
                  <ExternalLink /><span>原文</span>
                </a>
              )}
              <ExportMenu title={preview.title} content={article} size="sm" />
              <button title="收藏" aria-label="收藏" onClick={() => { setFavCat(preview.columnId || "通知"); setFavDialog(preview); }}>
                <Star /><span>收藏</span>
              </button>
              <button className="ink-reader-create" onClick={() => handleEditAsDoc(preview)}>
                <FileText />创建为文档
              </button>
            </div>
          }
        />
      )}
      <div className="ink-news ink-section space-y-4" inert={!!preview}>
        {/* 头部 — 统一标题 "热点推送"，无副标题 */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-800">热点推送</h2>
          <button onClick={() => loadData(true)}
            className="flex items-center gap-1 px-3 py-1.5 text-xs text-gray-500 bg-white border border-gray-200 rounded-lg hover:bg-gray-50">
            <RefreshCw className="w-3 h-3" /> 刷新
          </button>
        </div>

        {/* 筛选栏 — 来源 pill 菜单（人民日报 / 新华网 等大分类） */}
        <div className="flex items-center gap-2 flex-wrap">
          <CategoryFilterPills
            active={activeSrc}
            items={srcs}
            onChange={(cat) => setActiveSrc(cat)}
            allLabel="全部来源"
          />
        </div>

        {/* 列表 */}
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-white rounded-xl border border-rule p-4 animate-pulse">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                    <div className="h-3 bg-gray-100 rounded w-full mb-1" />
                    <div className="h-3 bg-gray-100 rounded w-1/2" />
                    <div className="flex gap-3 mt-2">
                      <div className="h-3 w-20 bg-gray-100 rounded" />
                      <div className="h-3 w-16 bg-gray-100 rounded" />
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <div className="w-7 h-7 bg-gray-100 rounded" />
                    <div className="w-7 h-7 bg-gray-100 rounded" />
                    <div className="w-7 h-7 bg-gray-100 rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="text-center py-16 bg-gray-50/80 rounded-xl border border-dashed border-gray-200">
            <Newspaper className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="text-sm text-gray-400">暂无热点文章，请等待超管运行爬虫入库</p>
          </div>
        ) : (
          <div>
            {visibleItems.map((item) => (
              <div
                key={item.id}
                className="ink-story cursor-pointer"
                onClick={() => openPreview(item)}
              >
                <div className="flex flex-col md:flex-row md:items-start gap-2 md:gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-gray-800 leading-relaxed">{item.title}</h3>
                    <DocumentSummary title={item.title} content={item.contentPlain || item.contentHtml} />
                    <div className="flex items-center gap-3 mt-2 flex-wrap text-[10px] text-gray-400">
                      {item.crawlDate && <span className="flex items-center gap-1"><Clock className="w-2.5 h-2.5" />{item.crawlDate}</span>}
                      {item.sourceName && <span className="flex items-center gap-1"><Tag className="w-2.5 h-2.5" />{item.sourceName}</span>}
                      {item.columnId && <span className="px-1.5 py-0.5 bg-seal/10 text-seal rounded">{item.columnId}</span>}
                    </div>
                  </div>
                  {/* 操作按钮 — 阻止点击冒泡，以免触发行点击预览 */}
                  <div className="flex items-center gap-1 flex-shrink-0 mt-2 md:mt-0 justify-end md:justify-start" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => openPreview(item)}
                      className="p-1.5 rounded text-gray-400 hover:text-cyan-600 hover:bg-cyan-50" title="阅读">
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <ExportMenu title={item.title} content={item.contentPlain || item.title} size="sm" />
                    <button onClick={() => handleEditAsDoc(item)}
                      className="p-1.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-50" title="创建为文档">
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    {/* 加号图标：仅保存到文档管理，不收藏 */}
                    <button onClick={() => handleSaveAsDocWithoutFav(item)}
                      className="p-1.5 rounded text-gray-400 hover:text-green-600 hover:bg-green-50" title="仅保存到文档管理（不收藏）">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {/* 星星图标：收藏（和文档管理一致） */}
                    <button onClick={() => { setFavCat(item.columnId || "通知"); setFavDialog(item); }}
                      className="p-1.5 rounded text-gray-300 hover:text-amber-400 hover:bg-amber-50" title="收藏为文档">
                      <Star className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* ── 收藏转文档弹窗 ── */}
      {favDialog && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40" onClick={() => setFavDialog(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                <Star className="w-5 h-5 text-amber-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-gray-800">收藏为公文文档</h3>
                <p className="text-xs text-gray-500 mt-1 line-clamp-1">{favDialog.title}</p>
              </div>
            </div>
            <label className="block mb-4">
              <span className="text-xs text-gray-500">选择公文类型</span>
              <select value={favCat} onChange={(e) => setFavCat(e.target.value)}
                className="mt-1 w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-1 focus:ring-red-300">
                {allCats.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <div className="flex gap-2">
              <button onClick={handleFavToDoc}
                className="flex-1 px-4 py-2 text-xs bg-amber-600 text-white rounded-lg hover:bg-amber-700">
                确认收藏
              </button>
              <button onClick={() => setFavDialog(null)}
                className="flex-1 px-4 py-2 text-xs bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200">
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-[100] px-4 py-2.5 rounded-xl shadow-lg text-xs flex items-center gap-2 ${
          toast.type === "success" ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"
        }`}>
          {toast.type === "success" ? <CheckCircle className="w-4 h-4" /> : "✗"} {toast.msg}
        </div>
      )}

    </DashboardLayout>
  );
}
