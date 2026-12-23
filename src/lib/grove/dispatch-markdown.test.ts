import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isSafeMarkdownHref,
  markdownPlainText,
  parseDispatchMarkdown,
  parseInline,
} from "./dispatch-markdown.ts";

describe("dispatch markdown", () => {
  it("parses headings, emphasis, lists, quotes, code, and links", () => {
    const blocks = parseDispatchMarkdown(`# Field report

Pip kept the brief **short** and *calm*.

- Transit note
- Materials paper

1. File the links
2. Stop there

> Two sources, no noise.

Use \`grove\` next.

\`\`\`md
keep this fence
\`\`\`

See [notes](https://example.com/notes).
`);
    assert.equal(blocks[0]?.type, "heading");
    assert.equal(blocks.some((block) => block.type === "list" && !block.ordered), true);
    assert.equal(blocks.some((block) => block.type === "list" && block.ordered), true);
    assert.equal(blocks.some((block) => block.type === "blockquote"), true);
    assert.equal(blocks.some((block) => block.type === "code" && block.text === "keep this fence"), true);
    const paragraph = blocks.find((block) => block.type === "paragraph" && markdownPlainText([block]).includes("notes"));
    assert.ok(paragraph && paragraph.type === "paragraph");
    assert.equal(paragraph.children.some((node) => node.type === "link" && node.href === "https://example.com/notes"), true);
  });

  it("keeps raw HTML as text and drops unsafe links", () => {
    const blocks = parseDispatchMarkdown(`<script>alert(1)</script> and [bad](javascript:alert(1))`);
    assert.equal(blocks[0]?.type, "paragraph");
    if (blocks[0]?.type !== "paragraph") throw new Error("expected paragraph");
    assert.equal(markdownPlainText(blocks).includes("<script>alert(1)</script>"), true);
    assert.equal(blocks[0].children.some((node) => node.type === "link"), false);
    assert.equal(isSafeMarkdownHref("javascript:alert(1)"), false);
    assert.equal(isSafeMarkdownHref("https://grove.example/log"), true);
  });

  it("turns single newlines into line breaks", () => {
    const nodes = parseInline("first line\nsecond line");
    assert.equal(nodes.some((node) => node.type === "break"), true);
  });

  it("parses GitHub-style tables with alignment", () => {
    const blocks = parseDispatchMarkdown(`| Source | Keep | Why |
| --- | :---: | ---: |
| Shade trees | yes | canopy |
| Noise | no | skip |
`);
    assert.equal(blocks[0]?.type, "table");
    if (blocks[0]?.type !== "table") throw new Error("expected table");
    assert.equal(blocks[0].headers.length, 3);
    assert.deepEqual(blocks[0].aligns, [null, "center", "right"]);
    assert.equal(blocks[0].rows.length, 2);
    assert.equal(markdownPlainText(blocks).includes("Shade trees"), true);
  });
});
