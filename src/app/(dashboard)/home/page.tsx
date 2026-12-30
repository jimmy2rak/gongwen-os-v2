// ─── 首页总览仪表盘 ────────────────────────────
// 使用 stale-while-revalidate 本地缓存，导航回首页不闪烁加载。

"use client";

import { DocumentSummary } from "@/components/ui/DocumentSummary";

import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import Link from "next/link";
import { useAuthStore } from "@/stores/auth.store";
import { getCachedData, writePreload } from "@/lib/preload-cache";
import {
  FileText, FileSearch, CheckCircle, LayoutTemplate, Sparkles,
  TrendingUp, Clock, ArrowRight, BookOpen, Settings,
} from "@/components/ui/icons";
import { resolveEntries, DEFAULT_QUICK_ENTRIES } from "@/lib/quick-entries";
import { QuickEntryManager } from "@/components/home/QuickEntryManager";

interface CacheItem {
  data: any;
  fetchedAt: number;
}
const _cache = new Map<string, CacheItem>();
const STALE_MS = 30_000; // 30 秒内不重新请求

function cachedFetch(key: string, fetcher: () => Promise<any>): Promise<any> {
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < STALE_MS) {
    return Promise.resolve(hit.data);
  }
  return fetcher().then((d) => {
    _cache.set(key, { data: d, fetchedAt: Date.now() });
    return d;
  });
}

export default function HomePage() {
  const userId = useAuthStore((s) => s.user?.id);
  const [stats, setStats] = useState({
    totalDocs: 0, pendingReview: 0, reviewed: 0, templates: 0, skills: 0,
  });
  const [loading, setLoading] = useState(true);
  const [recentDocs, setRecentDocs] = useState<any[]>([]);
  const mounted = useRef(true);

  // ── 首页快捷入口（按账号同步）──
  const [quickIds, setQuickIds] = useState<string[]>(DEFAULT_QUICK_ENTRIES);
  const [quickLoading, setQuickLoading] = useState(true);
  const [mgrOpen, setMgrOpen] = useState(false);

  useEffect(() => {
    mounted.current = true;
    // 先读本地预加载缓存（首页数字秒开）
    const cachedStats = getCachedData<typeof stats>(userId, "home:stats");
    if (cachedStats) {
      setStats(cachedStats);
      setLoading(false);
    }
    // 拉取当前用户的快捷入口配置（按账号同步）
    fetch("/api/user/preferences").then((r) => r.json()).then((b) => {
      if (mounted.current && b.success && Array.isArray(b.quickEntries) && b.quickEntries.length) {
        setQuickIds(b.quickEntries);
      }
    }).catch(() => {}).finally(() => { if (mounted.current) setQuickLoading(false); });

    Promise.all([
      cachedFetch("docs:5", () => fetch("/api/documents?pageSize=5").then((r) => r.json())),
      cachedFetch("docs:reviewed", () => fetch("/api/documents?reviewed=true&pageSize=100").then((r) => r.json()).catch(() => ({ success: false }))),
      cachedFetch("docs:pending", () => fetch("/api/documents?reviewed=false&pageSize=100").then((r) => r.json()).catch(() => ({ success: false }))),
      cachedFetch("templates", () => fetch("/api/templates").then((r) => r.json())),
      cachedFetch("skills", () => fetch("/api/skills").then((r) => r.json())),
    ]).then(([docRes, reviewedRes, pendingRes, tplRes, skillRes]) => {
      if (!mounted.current) return;
      const allDocs = docRes.success ? (docRes.data?.items || docRes.data || []) : [];
      const docTotal = docRes.meta?.total ?? allDocs.length;
      const reviewedDocs = reviewedRes.success ? (reviewedRes.data?.items || reviewedRes.data || []) : [];
      const pendingDocs = pendingRes.success ? (pendingRes.data?.items || pendingRes.data || []) : [];
      const allTpls = tplRes.success ? (tplRes.data?.custom || []) : [];
      const allSkills = skillRes.success ? (skillRes.data || []) : [];

      const nextStats = {
        totalDocs: docTotal,
        pendingReview: pendingDocs.length,
        reviewed: reviewedDocs.length,
        templates: 11 + allTpls.length,
        skills: allSkills.length,
      };
      setStats(nextStats);
      writePreload(userId, "home:stats", nextStats); // 写入预加载缓存
      setRecentDocs(allDocs.slice(0, 5));
      setLoading(false);
    }).catch(() => { if (mounted.current) setLoading(false); });
    return () => { mounted.current = false; };
  }, []);

  const cards = [
    { label: "文档总数", value: stats.totalDocs, icon: FileText, color: "#2563eb", bg: "#eff6ff", href: "/documents" },
    { label: "待审阅", value: stats.pendingReview, icon: FileSearch, color: "#d97706", bg: "#fffbeb", href: "/documents" },
    { label: "已审阅", value: stats.reviewed, icon: CheckCircle, color: "#059669", bg: "#f0fdf4", href: "/knowledge" },
    { label: "模板", value: stats.templates, icon: LayoutTemplate, color: "#7c3aed", bg: "#f5f3ff", href: "/templates" },
    { label: "Skill 规范", value: stats.skills, icon: Sparkles, color: "#0891b2", bg: "#ecfeff", href: "/settings?tab=skill" },
  ];

  const SkeletonCard = () => (
    <div className="bg-white rounded-xl border border-rule p-4 animate-pulse">
      <div className="w-8 h-8 rounded-lg bg-gray-200 mb-3" />
      <div className="h-7 w-16 bg-gray-200 rounded mb-1" />
      <div className="h-3 w-12 bg-gray-100 rounded" />
    </div>
  );

  // 保存快捷入口配置（按账号同步）
  const handleSaveQuick = async (ids: string[]) => {
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quickEntries: ids }),
      });
      const b = await res.json();
      if (b.success) {
        setQuickIds(ids);
        setMgrOpen(false);
      }
    } catch { /* 忽略，保留本地顺序 */ }
  };

  const quickEntries = resolveEntries(quickIds);

  return (
    <DashboardLayout title="首页">
      <div className="ink-home">
        {/* 统计卡片 */}
        <div className="ink-stats">
          {loading ? (
            <>
              <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
            </>
          ) : cards.map((c) => (
            <Link key={c.label} href={c.href}
              className="block bg-white rounded-xl border border-rule p-4 hover:shadow-sm transition-shadow group">
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: c.bg }}>
                  <c.icon className="w-4 h-4" style={{ color: c.color }} />
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-gray-200 group-hover:text-gray-400 transition-colors" />
              </div>
              <p className="text-2xl font-bold text-gray-800">{c.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{c.label}</p>
            </Link>
          ))}
        </div>

        {/* 第二行：最近文档 + 快捷入口 */}
        <div className="ink-desk">
          {/* 最近文档 */}
          <div className="bg-white rounded-xl border border-rule p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-medium text-gray-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" /> 最近文档
              </h3>
              <Link href="/documents" className="text-[10px] text-seal hover:underline">查看全部</Link>
            </div>
            {loading ? (
              <div className="text-xs text-gray-400 py-4 text-center">加载中...</div>
            ) : recentDocs.length === 0 ? (
              <div className="ink-empty">
                <FileText size={32} strokeWidth={1.25} />暂无文档
                <Link href="/">打开公文编辑器<ArrowRight size={16} /></Link>
              </div>
            ) : (
              <div className="ink-recents">
                {recentDocs.map((doc: any, index: number) => (
                  <Link key={doc.id} href={`/documents/${doc.id}`}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 transition-colors group">
                    <small aria-hidden="true">{String(index + 1).padStart(2, "0")}</small>
                    <span className="min-w-0 flex-1">{doc.title}<DocumentSummary title={doc.title} content={doc.content} /></span>
                    <span className="text-[10px] text-gray-400">
                      {doc.updatedAt ? new Date(doc.updatedAt).toLocaleDateString("zh-CN") : ""}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* 快捷入口 */}
          <div className="bg-white rounded-xl border border-rule p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-medium text-gray-700 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-gray-400" /> 快捷入口
              </h3>
              <button
                onClick={() => setMgrOpen(true)}
                title="管理快捷入口"
                className="p-1.5 -mr-1.5 text-gray-400 hover:text-seal hover:bg-seal/5 rounded-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
            {quickLoading ? (
              <div className="grid grid-cols-2 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-9 bg-gray-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : quickEntries.length === 0 ? (
              <button onClick={() => setMgrOpen(true)}
                className="w-full text-xs text-gray-400 py-3 text-center border border-dashed border-gray-200 rounded-lg hover:bg-gray-50">
                暂无入口，点击右上角齿轮添加
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {quickEntries.map((e) => {
                  const Icon = e.icon;
                  return (
                    <Link key={e.id} href={e.href}
                      className="flex items-center gap-2 px-3 py-2.5 rounded-lg transition-colors text-xs font-medium"
                      style={{ backgroundColor: `${e.bg}14`, color: e.color }}>
                      <Icon className="w-4 h-4" /> {e.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 底部：使用提示 */}
        <div className="ink-note">
          <div className="flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-seal mt-0.5" />
            <div>
              <p className="text-xs font-medium text-gray-700">使用提示</p>
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                在左侧编辑器中选中文字可使用 AI 助手进行续写/润色/缩写/扩写/解释/翻译。
                「一键初稿」可快速生成公文初稿并保存为文档。右侧「模板管理」中可设置当前使用的模板和写作规范 Skill。
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 快捷入口管理面板 */}
      {mgrOpen && (
        <QuickEntryManager
          value={quickIds}
          onSave={handleSaveQuick}
          onClose={() => setMgrOpen(false)}
        />
      )}
    </DashboardLayout>
  );
}
