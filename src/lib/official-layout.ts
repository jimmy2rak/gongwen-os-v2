import type { DocMetaInfo } from "@/types";

export type MetaInput = Partial<DocMetaInfo> | string | null | undefined;

function readMeta(input: MetaInput) {
  if (typeof input !== "string") return input;
  try { return JSON.parse(input) as Partial<DocMetaInfo> | null; }
  catch { return null; }
}

export function escapeText(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function date(value: string) {
  return value.replace(/^(\d{4})[年./-]0?(\d{1,2})[月./-]0?(\d{1,2})日?$/, "$1年$2月$3日");
}

export function officialLayout(mode: string, input: MetaInput, title: string, content: string) {
  if (mode !== "gb" && mode !== "official") return null;
  const meta = readMeta(input);
  const field = (key: keyof DocMetaInfo) => {
    const value = meta?.[key];
    return typeof value === "string" ? value.trim() : "";
  };
  // 旧工具栏插入的是独立节点，只迁移开头的版头和独立文号，不改动正文中的引用。
  const oldHead = content.match(/^\s*<div\b[^>]*data-type=["']red-header["'][^>]*>\s*<div[^>]*>([^<]*)<\/div>\s*<div[^>]*><\/div>\s*<\/div>/i);
  if (oldHead) content = content.slice(oldHead[0].length);
  const oldNumber = content.match(/^\s*<p\b[^>]*>\s*<span\b[^>]*data-type=["']doc-number["'][^>]*>([^<]*)<\/span>\s*<\/p>/i);
  if (oldNumber) content = content.slice(oldNumber[0].length);
  const legacyCount = Number(!!oldHead) + Number(!!oldNumber);
  const unit = field("submitUnit");
  const signer = field("signer").replace(/^签发人[：:]\s*/, "");
  const copyNumber = field("copyNumber").replace(/^\d{1,6}$/, digits => digits.padStart(6,"0"));
  const header = field("redHeader") || oldHead?.[1] || (mode === "official" && unit ? unit.replace(/文件$/, "") + "文件" : "");
  const number = (field("docNumber") || oldNumber?.[1] || "").replace(/[【\[]([0-9]{4})[】\]]/, "〔$1〕").replace(/〕\s*第?0*(\d+)号/, "〕$1号");
  const flags = [field("secrecy"), field("level")].filter(Boolean);
  const signed = date(field("submitDate"));
  const copy = field("drawer").replace(/^抄送[：:]\s*/, "").replace(/[。，,；;]+$/, "");
  const printed = date(field("printDate").replace(/印发$/, "").trim());
  const printer = field("issuingAuthority");
  const recipient = field("recipient").replace(/^主送[：:]\s*/, "").replace(/[：:]+$/, "");
  const titleMatch = content.match(/^\s*<(div|h1)\b[^>]*data-type=["']doc-title["'][^>]*>[\s\S]*?<\/\1>/i);
  let body = content.slice(titleMatch?.[0].length || 0);
  // 只识别标题下独立成段的称呼，保留原稿，清空字段即可恢复。
  const first = body.match(/^\s*<p\b[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>/i);
  const opening = first?.[1].replace(/<[^>]+>/g, "").trim() || "";
  const salutation = /^[^。！？：:]{1,100}[：:]$/.test(opening) && !/如下[：:]$/.test(opening) &&
    (opening.slice(0,-1) === recipient || /^(?:各有关单位|各单位|各部门)[：:]$|(?:单位|部门|学院|机关|办公室|人民政府|委员会|同志们)[：:]$/.test(opening));
  const replaceOpening = !!recipient && salutation;
  if (replaceOpening) body = body.slice(first![0].length);
  const hasTitle = !!titleMatch;
  const fallback = !hasTitle && title && title !== "未命名公文" ? title : "";
  const titleHtml = titleMatch?.[0] || (fallback ? '<div data-type="doc-title">' + escapeText(fallback) + '</div>' : "");
  const recipientText = recipient ? recipient + "：" : "";
  const copyText = copy ? "抄送：" + copy + "。" : "";
  const printText = printed ? printed + "印发" : "";
  const headerSize = Math.max(22, Math.min(42, Math.floor(438 / Math.max(1, Array.from(header).length))));
  const row = (name: string, text: string) => text ? '<div class="gw-' + name + '">' + escapeText(text) + '</div>' : "";
  const numberHtml = signer ? '<span>' + escapeText(number) + '</span><span>签发人：<em>' + escapeText(signer) + '</em></span>' : escapeText(number);
  const top = '<div class="gw-head">' + row("serial", copyNumber) + flags.map(t => row("flag", t)).join("") + '</div>' +
    (header ? '<div class="gw-letter" style="--letter-size:' + headerSize + 'pt;--letter-width:' + (headerSize / 4.43).toFixed(2) + 'cqi">' + escapeText(header) + '</div>' : "") +
    (header || number || signer ? '<div class="gw-number">' + numberHtml + '</div>' : "");
  const bottom = (unit || signed ? '<div class="gw-sign">' + row("unit",unit) + row("date",signed) + '</div>' : "") +
    (copyText || printer || printText ? '<div class="gw-imprint">' + row("copy",copyText) +
      (printer || printText ? '<div class="gw-print"><span>' + escapeText(printer) + '</span><span>' + escapeText(printText) + '</span></div>' : "") + '</div>' : "");
  const displayBody = salutation && !recipientText
    ? body.replace(/^\s*<p\b/, '<p data-gw-salutation="true"') : body;
  const html = top + titleHtml + row("recipient",recipientText) + displayBody + bottom;
  return { legacyCount, signer, copyNumber, header, headerSize, number, flags, unit, signed, copyText, printer, printText, recipientText,
    top, bottom, body, titleHtml, fallback, hasTitle, salutation, replaceOpening, html };
}
export type OfficialLayout = NonNullable<ReturnType<typeof officialLayout>>;
