// 仅取开头一小段，避免在每次列表渲染时解析整篇长文。
export function documentSummary(content?: string | null, title = "") {
  if (!content) return "";
  const plain = content.slice(0, 6000)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<div\b[^>]*data-type=["'](?:doc-title|red-header)["'][^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<\/?(?:p|h[1-6]|div|li|tr|br)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:nbsp|#160);/gi, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const lines = plain.split(/[\r\n]+/).map(s => s.replace(/^\s*#{1,6}\s*/, "").replace(/\s+/g, " ").trim())
    .filter(s => s && s.replace(/\s/g, "") !== title.replace(/\s/g, ""));
  const first = lines.find(s => !/^(?:各|尊敬的|有关|全体)[^。！？]{0,50}[：:]$/.test(s) &&
    !/^(?:[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）).{1,24}$/.test(s)) ?? lines[0];
  if (!first) return "";
  const sentence = first.match(/^[^。！？]*[。！？]/)?.[0] || first;
  return sentence.length > 120 ? sentence.slice(0, 119) + "…" : sentence;
}
