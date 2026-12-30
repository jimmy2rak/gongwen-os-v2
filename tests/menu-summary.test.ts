import { test } from "node:test";
import assert from "node:assert/strict";
import { documentSummary } from "../src/lib/document-summary";
import { DEFAULT_DOCK, DEFAULT_MENU_VISIBLE, dockItems, readMenuPreferences } from "../src/lib/menu-catalog";

test("摘要跳过标题、称呼和章节，保留正文第一句", () => {
  assert.equal(documentSummary('<div data-type="doc-title">标题</div><p>各有关单位：</p><h1>一、安排</h1><p>今天<strong>开会</strong>。请参加。</p>'), "今天开会。");
  assert.equal(documentSummary("# 会议\n\n讨论 A &amp; B", "会议"), "讨论 A & B");
  assert.equal(documentSummary("<p>标题</p>", "标题"), "");
});

test("菜单旧格式兼容，允许空底栏，过滤重复和未知路径", () => {
  assert.deepEqual(readMenuPreferences(null), { menuVisibility: DEFAULT_MENU_VISIBLE, mobileMenu: DEFAULT_DOCK });
  assert.deepEqual(readMenuPreferences('["/home","/trash"]'), { menuVisibility: ["/home","/trash"], mobileMenu: ["/home"] });
  assert.deepEqual(readMenuPreferences('{"sidebar":[],"dock":[]}'), { menuVisibility: [], mobileMenu: [] });
  assert.deepEqual(dockItems(["/trash","/trash","invalid","/","/settings","/home","/documents"]), ["/trash","/","/settings","/home"]);
});
