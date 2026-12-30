import {
  AlignmentType, BorderStyle, Footer, LineRuleType, PageNumber, Paragraph, Tab,
  TabStopType, TextRun, type IFrameOptions,
} from "docx";
import type { OfficialLayout } from "./official-layout";

const width = 8844; // 156 mm
const line = 580; // 225 mm 版心，22 行
const spacing = { line, lineRule: LineRuleType.EXACT, before: 0, after: 0 };
const font = { ascii: "Times New Roman", hAnsi: "Times New Roman", eastAsia: "仿宋_GB2312" };
const rule = (size: number) => ({ style: BorderStyle.SINGLE, color: "000000", size, space: 0 });

function footer(even: boolean) {
  return new Footer({ children: [new Paragraph({
    alignment: even ? AlignmentType.LEFT : AlignmentType.RIGHT,
    indent: even ? { left: 280 } : { right: 280 },
    children: [new TextRun({ children: ["— ", PageNumber.CURRENT, " —"], font: "宋体", size: 28 })],
  })] });
}

export function officialSection(data: OfficialLayout, body: Paragraph[]) {
  const children: Paragraph[] = [];
  if (data.copyNumber) {
    children.push(new Paragraph({ children: [new TextRun({ text: data.copyNumber, font: "Times New Roman", size: 32 })], spacing, keepNext: true }));
  }
  for (const text of data.flags) {
    children.push(new Paragraph({ children: [new TextRun({ text, font: "黑体", size: 32 })], spacing, keepNext: true }));
  }
  if (data.header) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, keepLines: true,
      spacing: { ...spacing, before: Math.max(0, 1984 - (data.flags.length + Number(!!data.copyNumber)) * line), line: data.headerSize * 24 },
      children: [new TextRun({ text: data.header, font: "方正小标宋简体", color: "CC0000", size: data.headerSize * 2 })],
    }));
  }
  if (data.header || data.number || data.signer) {
    children.push(new Paragraph({
      alignment: data.signer ? AlignmentType.LEFT : AlignmentType.CENTER, keepNext: true,
      indent: data.signer ? { left: 320, right: 320 } : undefined,
      tabStops: data.signer ? [{ type: TabStopType.RIGHT, position: width - 320 }] : undefined,
      spacing: { ...spacing, before: data.header ? 2 * line : 0, after: 2 * line + 227 },
      border: { bottom: { ...rule(12), color: "CC0000", space: 11 } },
      children: [new TextRun({ text: data.number, font, size: 32 }),
        ...(data.signer ? [
          new TextRun({ children: [new Tab(), "签发人："], font, size: 32 }),
          new TextRun({ text: data.signer, font: "楷体_GB2312", size: 32 }),
        ] : [])],
    }));
  }
  if (data.titleHtml) {
    const text = data.titleHtml.replace(/<[^>]+>/g, "").replace(/&nbsp;/g," ").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, keepLines: true,
      spacing: { ...spacing, line: 640, after: line },
      children: [new TextRun({ text, font: "方正小标宋简体", size: 44 })],
    }));
  }
  if (data.recipientText) {
    children.push(new Paragraph({ children: [new TextRun({ text: data.recipientText, font, size: 32 })], spacing, keepNext: true }));
  }
  children.push(...body);
  // 单一机关、不加盖印章。日期首字从署名首字右移两字。
  const measure = (s: string) => Array.from(s).reduce((sum, c) => sum + (/^[\x00-\x7f]$/.test(c) ? 160 : 320), 0);
  const offset = data.unit && data.signed ? 640 : 0;
  const left = Math.max(0, width - 640 - Math.max(measure(data.unit), measure(data.signed) + offset));
  for (const [i, text] of [data.unit, data.signed].entries()) {
    if (!text) continue;
    children.push(new Paragraph({
      children: [new TextRun({ text, font, size: 32 })],
      spacing: { ...spacing, before: i && data.unit ? 0 : line },
      indent: { left: left + (i ? offset : 0) }, keepNext: !i && !!data.signed,
    }));
  }

  // 相同定位的连续段落在 Word 中形成一个版心底端的框架，只随文末出现。
  const frame: IFrameOptions = {
    type: "alignment", alignment: { x: "center", y: "bottom" },
    anchor: { horizontal: "margin", vertical: "margin" }, width, height: 0, rule: "auto", wrap: "around",
  };
  const hasPrint = !!(data.printer || data.printText);
  if (data.copyText) {
    children.push(new Paragraph({
      frame, spacing, keepLines: true, keepNext: hasPrint,
      border: { top: rule(12), bottom: rule(hasPrint ? 6 : 12) },
      indent: { left: 1120, hanging: 840, right: 280 },
      children: [new TextRun({ text: data.copyText, font, size: 28 })],
    }));
  }
  if (hasPrint) {
    children.push(new Paragraph({
      frame, spacing, keepLines: true,
      border: { top: rule(data.copyText ? 6 : 12), bottom: rule(12) },
      indent: { left: 280, right: 280 },
      tabStops: [{ type: TabStopType.RIGHT, position: width - 280 }],
      children: [new TextRun({ children: [data.printer, new Tab(), data.printText], font, size: 28 })],
    }));
  }
  return {
    properties: {
      // 每行 28 个字，charSpace 以 1/4096 磅表示与默认字号的差。
      grid: { type: "linesAndChars" as const, linePitch: line, charSpace: Math.floor((width / 20 / 28 - 16) * 4096) },
      page: { size: { width: 11906, height: 16838 },
      margin: { top: 2098, bottom: 1985, left: 1588, right: 1474, footer: 1300 } } },
    footers: { default: footer(false), even: footer(true) }, children,
  };
}
