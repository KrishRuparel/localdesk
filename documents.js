// Copyright © 2026 Krish Ruparel. All rights reserved.
import { fileURLToPath } from "node:url";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import PDFDocument from "pdfkit";
import { marked } from "marked";

const authoringTool = "LocalDesk by Krish Ruparel";
const font = (weight) =>
  fileURLToPath(
    new URL(
      `./node_modules/@fontsource/noto-sans/files/noto-sans-latin-${weight}-normal.woff`,
      import.meta.url,
    ),
  );

function inlineText(tokens = []) {
  return tokens
    .map((token) =>
      token.type === "br"
        ? "\n"
        : token.tokens
          ? inlineText(token.tokens)
          : (token.text ?? token.raw ?? ""),
    )
    .join("");
}

function toBlocks(tokens, depth = 0) {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "space":
        return [];
      case "heading":
        return [
          {
            kind: "heading",
            text: inlineText(token.tokens),
            level: token.depth,
          },
        ];
      case "code":
        return [{ kind: "code", text: token.text }];
      case "list":
        return token.items.flatMap((item, index) => {
          const parts = toBlocks(item.tokens, depth + 1);
          if (!parts.length) return [];
          const [first, ...rest] = parts;
          const prefix = token.ordered
            ? `${Number(token.start) + index}. `
            : "• ";
          return [{ ...first, text: `${prefix}${first.text}`, depth }, ...rest];
        });
      case "blockquote":
        return toBlocks(token.tokens, depth + 1).map((block) => ({
          ...block,
          depth: block.depth ?? depth + 1,
        }));
      case "table":
        return [token.header, ...token.rows].map((row) => ({
          kind: "text",
          text: row.map((cell) => inlineText(cell.tokens)).join(" | "),
          depth,
        }));
      case "hr":
        return [{ kind: "text", text: "—", depth }];
      default:
        return [
          {
            kind: "text",
            text: token.tokens
              ? inlineText(token.tokens)
              : (token.text ?? token.raw),
            depth,
          },
        ];
    }
  });
}

export async function exportDocument(format, title, content) {
  const blocks = toBlocks(marked.lexer(content));
  if (blocks[0]?.kind !== "heading" || blocks[0].text !== title) {
    blocks.unshift({ kind: "heading", text: title, level: 1 });
  }
  if (format === "docx") {
    const children = blocks.flatMap(({ kind, text, level, depth = 0 }) =>
      text.split("\n").map(
        (line) =>
          new Paragraph({
            ...(kind === "heading"
              ? { heading: HeadingLevel[`HEADING_${level}`] }
              : { spacing: { after: kind === "code" ? 0 : 120 } }),
            ...(depth ? { indent: { left: depth * 300 } } : {}),
            children: [
              new TextRun({
                text: line,
                ...(kind === "code" ? { font: "Consolas", size: 20 } : {}),
              }),
            ],
          }),
      ),
    );
    return Packer.toBuffer(
      new Document({ title, creator: authoringTool, sections: [{ children }] }),
    );
  }

  const pdf = new PDFDocument({
    margin: 56,
    info: { Title: title, Creator: authoringTool },
  });
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.once("end", () => resolve(Buffer.concat(chunks)));
    pdf.once("error", reject);
  });
  pdf.registerFont("Text", process.env.LOCALDESK_PDF_FONT || font(400));
  pdf.registerFont("Heading", process.env.LOCALDESK_PDF_FONT || font(700));
  for (const { kind, text, level, depth = 0 } of blocks) {
    const heading = kind === "heading";
    const left = 56 + Math.min(depth, 6) * 16;
    pdf
      .font(heading ? "Heading" : "Text")
      .fontSize(
        heading
          ? Math.max(12, 24 - (level - 1) * 3)
          : kind === "code"
            ? 10
            : 11,
      );
    pdf.text(text, left, pdf.y, {
      width: pdf.page.width - left - 56,
      lineGap: 3,
    });
    pdf.moveDown(0.6);
  }
  pdf.end();
  return result;
}
