import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/export/route";
import { officialLayout } from "../src/lib/official-layout";

const title = "关于工作安排的通知";
const content = '<div data-type="doc-title">' + title + '</div><p>各有关单位：</p><p>请认真落实。</p>';
const meta = { submitUnit: "示例学院", docNumber: "院办【2026】第03号", submitDate: "2026-01-03",
  recipient: "各部门", drawer: "教务处", printDate: "2026年01月05日印发", issuingAuthority: "办公室",
  level: "加急", secrecy: "秘密★5年", copyNumber: "1", signer: "示例姓名" };

test("切换模式保留原文，字段安全转义，已有红头不重复", () => {
  assert.equal(officialLayout("simple", meta, title, content), null);
  const gb = officialLayout("gb", JSON.stringify(meta), title, content)!;
  assert.equal(gb.header, "");
  assert.equal(gb.body, "<p>请认真落实。</p>");
  assert.equal(gb.copyNumber, "000001");
  const legacy = '<div data-type="red-header"><div class="red-header-text">原机关文件</div><div class="red-header-separator"></div></div>';
  const layout = officialLayout("official", { ...meta, redHeader: "新机关<文件>" }, title, legacy + content)!;
  assert.match(layout.html, /新机关&lt;文件&gt;/);
  assert.doesNotMatch(layout.html, /原机关|各有关单位/);
  assert.equal(layout.html.split(title).length, 2);
  assert.match(officialLayout("gb", meta, title, "<p>各项要求如下：</p>")!.body, /各项要求如下/);
});

async function word(docMode: string, fields: object) {
  return POST(new NextRequest("http://localhost/api/export", { method: "POST",
    body: JSON.stringify({ format: "docx", docMode, title, content, meta: fields }) }));
}

test("Word 实际导出包含版头、正文、版记和页码，简易版保持原格式", async () => {
  assert.equal((await word("official", {})).status, 400);
  for (const mode of ["simple", "gb", "official"]) {
    const res = await word(mode, meta);
    assert.equal(res.status, 200);
    const zip = await JSZip.loadAsync(await res.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("text");
    assert.match(xml, /方正小标宋简体/);
    assert.match(xml, /请认真落实。/);
    if (mode === "simple") {
      assert.match(xml, /各有关单位：/);
      assert.match(xml, /w:line="560"/);
      assert.doesNotMatch(xml, /示例学院|签发人|CC0000/);
      continue;
    }
    const text = xml.replace(/<[^>]*>/g, "");
    assert.equal(text, "000001秘密★5年加急" + (mode === "official" ? "示例学院文件" : "") +
      "院办〔2026〕3号签发人：示例姓名" + title + "各部门：请认真落实。示例学院2026年1月3日抄送：教务处。办公室2026年1月5日印发");
    assert.match(xml, /w:bottom[^>]+CC0000/);
    assert.match(xml, /w:yAlign="bottom"/);
    assert.match(xml, /w:docGrid[^>]+linesAndChars/);
    for (const i of [1, 2]) assert.match(await zip.file("word/footer" + i + ".xml")!.async("text"), /PAGE/);
  }
});
