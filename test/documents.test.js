// Copyright © 2026 Krish Ruparel. All rights reserved.
import assert from "node:assert/strict";
import test from "node:test";
import { exportDocument } from "../documents.js";

const content =
  '# Example\n\nA short report with café and **bold** text.\n\n1. First item\n2. Second item\n\n```js\nconsole.log("ok");\n```';

test("generates a Word document from Markdown", async () => {
  const bytes = await exportDocument("docx", "Example", content);
  assert.equal(bytes.subarray(0, 4).toString("hex"), "504b0304");
  assert.ok(bytes.includes(Buffer.from("word/document.xml")));
  assert.ok(bytes.includes(Buffer.from("docProps/core.xml")));
});

test("generates a complete PDF and paginates long answers", async () => {
  const bytes = await exportDocument(
    "pdf",
    "Example",
    `${content}\n\n${"A line of body text.\n\n".repeat(100)}`,
  );
  assert.match(bytes.subarray(0, 8).toString(), /^%PDF-/);
  assert.match(bytes.subarray(-8).toString(), /%%EOF/);
  assert.ok(
    (bytes.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length > 1,
  );
});
