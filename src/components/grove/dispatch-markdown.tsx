import { Fragment, type ReactNode } from "react";
import { parseDispatchMarkdown, type MarkdownBlock, type MarkdownInline } from "@/lib/grove/dispatch-markdown";

export function DispatchMarkdown({ source }: { source: string }) {
  const blocks = parseDispatchMarkdown(source);
  if (blocks.length === 0) {
    return <p className="text-sm text-mute">This dispatch arrived without a written report.</p>;
  }
  return <div className="dispatch-markdown text-sm leading-6 text-ink">{blocks.map((block, index) => renderBlock(block, index))}</div>;
}

function renderBlock(block: MarkdownBlock, key: number): ReactNode {
  if (block.type === "heading") {
    const Tag = (`h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6");
    return (
      <Tag key={key} className="mt-3 font-display text-lg leading-snug first:mt-0">
        {renderInline(block.children)}
      </Tag>
    );
  }
  if (block.type === "paragraph") {
    return (
      <p key={key} className="mt-2 first:mt-0">
        {renderInline(block.children)}
      </p>
    );
  }
  if (block.type === "blockquote") {
    return (
      <blockquote key={key} className="mt-2 border-l-2 border-teal/40 pl-3 text-mute first:mt-0">
        {block.children.map((child, index) => renderBlock(child, index))}
      </blockquote>
    );
  }
  if (block.type === "list") {
    const Tag = block.ordered ? "ol" : "ul";
    return (
      <Tag key={key} className={`mt-2 space-y-1 pl-5 first:mt-0 ${block.ordered ? "list-decimal" : "list-disc"}`}>
        {block.items.map((item, index) => (
          <li key={index}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
  }
  if (block.type === "code") {
    return (
      <pre key={key} className="mt-2 overflow-x-auto rounded-2xl bg-cream px-3 py-2 font-mono text-[12px] leading-5 first:mt-0">
        <code>{block.text}</code>
      </pre>
    );
  }
  if (block.type === "table") {
    return (
      <div
        key={key}
        className="dispatch-table-wrap mt-2 first:mt-0"
        data-dispatch-table=""
        tabIndex={0}
        role="region"
        aria-label="Dispatch table"
      >
        <table className="dispatch-table">
          <thead>
            <tr>
              {block.headers.map((cell, index) => (
                <th key={index} style={{ textAlign: block.aligns[index] ?? "left" }}>
                  {renderInline(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} style={{ textAlign: block.aligns[cellIndex] ?? "left" }}>
                    {renderInline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return <hr key={key} className="mt-3 border-line first:mt-0" />;
}

function renderInline(nodes: MarkdownInline[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "text") return <Fragment key={index}>{node.text}</Fragment>;
    if (node.type === "break") return <br key={index} />;
    if (node.type === "code") {
      return (
        <code key={index} className="rounded-md bg-cream px-1 py-0.5 font-mono text-[12px]">
          {node.text}
        </code>
      );
    }
    if (node.type === "strong") return <strong key={index}>{renderInline(node.children)}</strong>;
    if (node.type === "em") return <em key={index}>{renderInline(node.children)}</em>;
    return (
      <a
        key={index}
        href={node.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-teal-deep underline decoration-teal/40 underline-offset-2"
      >
        {renderInline(node.children)}
      </a>
    );
  });
}
