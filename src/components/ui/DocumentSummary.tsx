import { documentSummary } from "@/lib/document-summary";

export function DocumentSummary({ content, title }: { content?: string | null; title: string }) {
  const summary = documentSummary(content, title);
  return <small className="ink-summary" title={summary || undefined}>{summary || "（无摘要）"}</small>;
}
