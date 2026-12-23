export type MarkdownInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: MarkdownInline[] }
  | { type: "em"; children: MarkdownInline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: MarkdownInline[] }
  | { type: "break" };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: MarkdownInline[] }
  | { type: "paragraph"; children: MarkdownInline[] }
  | { type: "blockquote"; children: MarkdownBlock[] }
  | { type: "list"; ordered: boolean; items: MarkdownInline[][] }
  | { type: "code"; lang: string; text: string }
  | { type: "hr" };

const SAFE_HREF = /^(https?:\/\/|mailto:)/i;

export function isSafeMarkdownHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (/[\s<>"]/.test(trimmed)) return false;
  return SAFE_HREF.test(trimmed);
}

export function parseDispatchMarkdown(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = /^```([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const lang = fence[1] ?? "";
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index] ?? "")) {
        body.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", lang, text: body.join("\n") });
      continue;
    }

    if (/^ {0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading?.[1] && heading[2]) {
      blocks.push({
        type: "heading",
        level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
        children: parseInline(heading[2]),
      });
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index] ?? "")) {
        quoted.push((lines[index] ?? "").replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "blockquote", children: parseDispatchMarkdown(quoted.join("\n")) });
      continue;
    }

    const unordered = /^\s*[-*+]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (unordered || ordered) {
      const isOrdered = Boolean(ordered);
      const items: MarkdownInline[][] = [];
      while (index < lines.length) {
        const current = lines[index] ?? "";
        const match = isOrdered ? /^\s*\d+[.)]\s+(.+)$/.exec(current) : /^\s*[-*+]\s+(.+)$/.exec(current);
        if (!match?.[1]) break;
        items.push(parseInline(match[1]));
        index += 1;
      }
      blocks.push({ type: "list", ordered: isOrdered, items });
      continue;
    }

    const paragraph: string[] = [line];
    index += 1;
    while (index < lines.length) {
      const next = lines[index] ?? "";
      if (!next.trim()) break;
      if (/^```/.test(next) || /^(#{1,6})\s+/.test(next) || /^>\s?/.test(next)) break;
      if (/^\s*[-*+]\s+/.test(next) || /^\s*\d+[.)]\s+/.test(next)) break;
      if (/^ {0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(next)) break;
      paragraph.push(next);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(paragraph.join("\n")) });
  }

  return blocks;
}

export function parseInline(source: string): MarkdownInline[] {
  const nodes: MarkdownInline[] = [];
  let index = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const last = nodes[nodes.length - 1];
    if (last?.type === "text") last.text += text;
    else nodes.push({ type: "text", text });
  };

  while (index < source.length) {
    if (source[index] === "\n") {
      nodes.push({ type: "break" });
      index += 1;
      continue;
    }

    if (source[index] === "`") {
      const end = source.indexOf("`", index + 1);
      if (end > index + 1) {
        nodes.push({ type: "code", text: source.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    if (source.startsWith("**", index) || source.startsWith("__", index)) {
      const mark = source.slice(index, index + 2);
      const end = source.indexOf(mark, index + 2);
      if (end > index + 2) {
        nodes.push({ type: "strong", children: parseInline(source.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    if ((source[index] === "*" || source[index] === "_") && source[index + 1] !== source[index]) {
      const mark = source[index]!;
      const end = source.indexOf(mark, index + 1);
      if (end > index + 1) {
        nodes.push({ type: "em", children: parseInline(source.slice(index + 1, end)) });
        index = end + 1;
        continue;
      }
    }

    if (source[index] === "[") {
      const close = source.indexOf("]", index + 1);
      if (close > index + 1 && source[close + 1] === "(") {
        const hrefEnd = source.indexOf(")", close + 2);
        if (hrefEnd > close + 2) {
          const label = source.slice(index + 1, close);
          const href = source.slice(close + 2, hrefEnd).trim();
          if (isSafeMarkdownHref(href)) {
            nodes.push({ type: "link", href, children: parseInline(label) });
            index = hrefEnd + 1;
            continue;
          }
        }
      }
    }

    pushText(source[index] ?? "");
    index += 1;
  }

  return nodes;
}

export function markdownPlainText(blocks: MarkdownBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "code") return block.text;
      if (block.type === "hr") return "";
      if (block.type === "list") return block.items.map((item) => inlinePlainText(item)).join("\n");
      if (block.type === "blockquote") return markdownPlainText(block.children);
      return inlinePlainText(block.children);
    })
    .filter(Boolean)
    .join("\n");
}

function inlinePlainText(nodes: MarkdownInline[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return node.text;
      if (node.type === "code") return node.text;
      if (node.type === "break") return "\n";
      if (node.type === "link" || node.type === "strong" || node.type === "em") return inlinePlainText(node.children);
      return "";
    })
    .join("");
}
