// Copyright © 2026 Krish Ruparel. All rights reserved.
import express from "express";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { exportDocument } from "./documents.js";

const app = express();
const folder = (name) => fileURLToPath(new URL(name, import.meta.url));
const ollama = "http://127.0.0.1:11434";
const port = Number(process.env.PORT ?? 3210);
const modelPattern =
  /^(?:[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?::[a-z0-9][a-z0-9._-]*)?$/i;
const isLocalName = (name) =>
  typeof name === "string" &&
  name.length <= 128 &&
  modelPattern.test(name) &&
  !/[:.-]cloud(?:$|[:.-])/i.test(name);

app.disable("x-powered-by");
app.use((req, res, next) => {
  const host = req.get("host");
  const origin = req.get("origin");
  if (!["localhost", "127.0.0.1"].some((name) => host === `${name}:${port}`)) {
    return res.status(403).json({ error: "Use LocalDesk on localhost." });
  }
  if (origin && origin !== `http://${host}`) {
    return res
      .status(403)
      .json({ error: "Cross-origin requests are disabled." });
  }
  res.set({
    "Content-Security-Policy":
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "2mb" }));
app.get("/vendor/marked.js", (_req, res) =>
  res.sendFile(folder("./node_modules/marked/lib/marked.esm.js")),
);
app.get("/vendor/purify.js", (_req, res) =>
  res.sendFile(folder("./node_modules/dompurify/dist/purify.es.mjs")),
);
app.use(express.static(folder("./public")));

async function callOllama(route, { data, signal } = {}) {
  let response;
  try {
    response = await fetch(`${ollama}/api/${route}`, {
      method: data ? "POST" : "GET",
      headers: data ? { "Content-Type": "application/json" } : undefined,
      body: data ? JSON.stringify(data) : undefined,
      signal,
      redirect: "error",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw Object.assign(
      new Error("Ollama is unavailable. Start it and try again."),
      { status: 503 },
    );
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw Object.assign(
      new Error(body?.error || `Ollama returned HTTP ${response.status}.`),
      { status: response.status },
    );
  }
  return response;
}

app.get("/api/health", (_req, res) => res.json({ app: "localdesk" }));

app.get("/api/models", async (_req, res) => {
  const response = await callOllama("tags", {
    signal: AbortSignal.timeout(5000),
  });
  const { models = [] } = await response.json();
  res.json({
    models: models
      .filter(
        (model) =>
          isLocalName(model.name) && !model.remote_model && !model.remote_host,
      )
      .map(({ name, size }) => ({ name, size })),
  });
});

async function streamOllama(res, run) {
  const controller = new AbortController();
  const onClose = () => controller.abort();
  res.once("close", onClose);
  try {
    const upstream = await run(controller.signal);
    res.type("application/x-ndjson");
    for await (const chunk of upstream.body) {
      if (!res.write(chunk))
        await once(res, "drain", { signal: controller.signal });
    }
    res.end();
  } catch (error) {
    if (controller.signal.aborted) return;
    if (!res.headersSent) throw error;
    res.end(
      `\n${JSON.stringify({ error: "The Ollama connection ended unexpectedly." })}\n`,
    );
  } finally {
    res.off("close", onClose);
  }
}

app.post("/api/pull", async (req, res) => {
  const { model } = req.body ?? {};
  if (!isLocalName(model))
    return res
      .status(400)
      .json({ error: "Enter a local Ollama model name such as llama3.2:3b." });
  await streamOllama(res, (signal) =>
    callOllama("pull", { data: { model, stream: true }, signal }),
  );
});

app.post("/api/chat", async (req, res) => {
  const { model, mode, messages } = req.body ?? {};
  if (
    !isLocalName(model) ||
    !["chat", "code"].includes(mode) ||
    !Array.isArray(messages) ||
    !messages.length ||
    messages.length > 80 ||
    messages.at(-1)?.role !== "user" ||
    messages.some(
      (item) =>
        !item ||
        !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" ||
        !item.content.trim(),
    )
  ) {
    return res
      .status(400)
      .json({ error: "Choose an installed local model and enter a message." });
  }
  await streamOllama(res, async (signal) => {
    const details = await (
      await callOllama("show", { data: { model }, signal })
    ).json();
    if (
      details.remote_model ||
      details.remote_host ||
      details.details?.family === "cloud" ||
      /^FROM\s+.*(?:-cloud|:cloud)\s*$/im.test(details.modelfile ?? "")
    ) {
      throw Object.assign(new Error("Choose a model that runs locally."), {
        status: 400,
      });
    }
    if (
      Array.isArray(details.capabilities) &&
      !details.capabilities.includes("completion")
    ) {
      throw Object.assign(
        new Error(
          "This model does not support chat. Choose a text generation model.",
        ),
        { status: 400 },
      );
    }
    const system =
      mode === "code"
        ? "Help write, explain, debug, or review code. Use fenced code blocks with language names, state assumptions, and never claim to have executed code."
        : "Answer clearly. Use Markdown headings and lists for documents when helpful.";
    const history = messages.map(({ role, content }) => ({ role, content }));
    return callOllama("chat", {
      data: {
        model,
        messages: [{ role: "system", content: system }, ...history],
        stream: true,
      },
      signal,
    });
  });
});

app.post("/api/export", async (req, res) => {
  const { format, content, title } = req.body ?? {};
  if (
    !["pdf", "docx"].includes(format) ||
    typeof content !== "string" ||
    !content.trim() ||
    content.length > 250000
  ) {
    return res
      .status(400)
      .json({ error: "Select an answer under 250,000 characters to export." });
  }
  const documentTitle =
    typeof title === "string"
      ? title
          .replace(/[\x00-\x1f\x7f]/g, "")
          .trim()
          .slice(0, 100) || "LocalDesk document"
      : "LocalDesk document";
  const filename =
    documentTitle
      .replace(/[^a-zA-Z0-9 -]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "localdesk-document";
  const result = await exportDocument(format, documentTitle, content);
  res.attachment(`${filename}.${format}`).send(result);
});

app.use((error, _req, res, _next) => {
  if (res.headersSent) return res.end();
  const status = error.status >= 400 && error.status < 600 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({
    error:
      status === 500
        ? "LocalDesk could not finish this request."
        : error.message,
  });
});

app.listen(port, "127.0.0.1", () =>
  console.log(`LocalDesk by Krish Ruparel · http://127.0.0.1:${port}`),
);
