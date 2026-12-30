// ─── GET / PUT /api/user/preferences ───────────────
// 读取 / 保存当前登录用户的个性化偏好（首页快捷入口、菜单可见性等）。
// 按账号（user_id）同步，刷新或重新登录均不丢失。

import { NextRequest, NextResponse } from "next/server";
import { client } from "@/server/db";
import { getServerUser } from "@/server/auth/guard";
import { dockItems, readMenuPreferences, DEFAULT_MENU_VISIBLE } from "@/lib/menu-catalog";
import { nanoid } from "nanoid";

function safeParseArray(v: unknown): string[] | null {
  if (v == null) return null;
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string");
  if (typeof v === "string") {
    try {
      const a = JSON.parse(v);
      if (Array.isArray(a)) return a.filter((x) => typeof x === "string");
    } catch {}
  }
  return null;
}

export async function GET() {
  const user = await getServerUser();
  if (!user) {
    return NextResponse.json({ success: false, error: { message: "未登录" } }, { status: 401 });
  }
  try {
    const rows = await client.execute({
      sql: "SELECT quick_entries, menu_visibility FROM user_preference WHERE user_id = ?",
      args: [user.id],
    });
    const row = rows.rows[0] as any;
    const quickEntries = safeParseArray(row?.quick_entries);
    const { menuVisibility, mobileMenu } = readMenuPreferences(row?.menu_visibility);
    return NextResponse.json({ success: true, quickEntries, menuVisibility, mobileMenu });
  } catch (e) {
    console.error("[user/preferences GET] Error:", e);
    return NextResponse.json({ success: false, error: { message: "查询失败" } }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const user = await getServerUser();
  if (!user) {
    return NextResponse.json({ success: false, error: { message: "未登录" } }, { status: 401 });
  }
  let body: any;
  try { body = await req.json(); } catch { body = {}; }
  const now = Math.floor(Date.now() / 1000);
  try {
    // 读取已有行，保证只更新本次传入的字段、不误清空另一字段
    const exRes = await client.execute({
      sql: "SELECT quick_entries, menu_visibility FROM user_preference WHERE user_id = ?",
      args: [user.id],
    });
    const ex = exRes.rows[0] as any;

    const quickEntries = Array.isArray(body.quickEntries)
      ? body.quickEntries.filter((x: any) => typeof x === "string")
      : safeParseArray(ex?.quick_entries) ?? [];
    const previous = readMenuPreferences(ex?.menu_visibility);
    const menuVisibility = Array.isArray(body.menuVisibility)
      ? DEFAULT_MENU_VISIBLE.filter(id => body.menuVisibility.includes(id)) : previous.menuVisibility;
    const mobileMenu = Array.isArray(body.mobileMenu) ? dockItems(body.mobileMenu) : previous.mobileMenu;

    await client.execute({
      sql: `INSERT INTO user_preference (id, user_id, quick_entries, menu_visibility, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              quick_entries = excluded.quick_entries,
              menu_visibility = excluded.menu_visibility,
              updated_at = excluded.updated_at`,
      args: [
        `up${nanoid(12)}`,
        user.id,
        JSON.stringify(quickEntries),
        JSON.stringify({ sidebar: menuVisibility, dock: mobileMenu }),
        now,
      ],
    });
    return NextResponse.json({ success: true, quickEntries, menuVisibility, mobileMenu });
  } catch (e) {
    console.error("[user/preferences PUT] Error:", e);
    return NextResponse.json({ success: false, error: { message: "保存失败" } }, { status: 500 });
  }
}
