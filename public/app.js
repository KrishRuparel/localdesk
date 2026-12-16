// Copyright © 2026 Krish Ruparel. All rights reserved.
import { marked } from "/vendor/marked.js";
import DOMPurify from "/vendor/purify.js";

const $ = (id) => document.getElementById(id);
const prompt = $("prompt");
const model = $("model");
const storageKey = "localdesk-history-v1";
const modelKey = "localdesk-model";
const catalog = [
  ["smollm2:135m", "SmolLM2", "Lightweight starter · about 270 MB"],
  ["llama3.2:3b", "Meta Llama 3.2", "General chat · about 2 GB"],
  ["qwen2.5-coder:3b", "Qwen 2.5 Coder", "Writing and explaining code"],
  ["gemma3:4b", "Gemma 3", "General writing and documents"],
];

function readStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

let chats = [];
try {
  const records = JSON.parse(readStorage(storageKey, "[]"));
  if (Array.isArray(records)) chats = records;
} catch {
  /* a new history remains available */
}
let active;
let mode = "chat";
let running;
let pulling;
let attachment;
let installed = [];
let preferredModel = readStorage(modelKey, "llama3.2:3b");

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function action(label, onClick) {
  const button = element("button", label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function status(text = "", error = false) {
  $("chat-status").textContent = text;
  $("chat-status").hidden = !text;
  $("chat-status").classList.toggle("error", error);
}

function save() {
  const snapshots = chats.filter((chat) => chat.messages.length).slice(0, 40);
  try {
    localStorage.setItem(storageKey, JSON.stringify(snapshots));
  } catch {
    status(
      "Browser storage is full or unavailable. Recent changes are available in this tab only.",
      true,
    );
  }
  renderHistory();
}

function navigate(page) {
  const isChat = page === "chat";
  $("chat-page").hidden = !isChat;
  $("models-page").hidden = isChat;
  for (const [id, selected] of [
    ["nav-chat", isChat],
    ["nav-models", !isChat],
  ]) {
    $(id).classList.toggle("active", selected);
    if (selected) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  $("sidebar").classList.remove("open");
  $("menu-button").setAttribute("aria-expanded", "false");
}

function setMode(value) {
  mode = value;
  if (active) active.mode = value;
  document
    .querySelectorAll("[data-mode]")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mode === value),
      ),
    );
}

function setAttachment(file) {
  attachment = file;
  $("attachment").hidden = !file;
  $("attachment").firstElementChild.textContent = file
    ? `Attached ${file.name}`
    : "";
  if (!file) $("file-input").value = "";
}

function resetChat() {
  active = null;
  prompt.value = "";
  setAttachment(null);
  setMode("chat");
  status();
  renderThread();
  renderHistory();
  navigate("chat");
  prompt.focus();
}

function renderHistory() {
  const display = $("history");
  display.replaceChildren();
  for (const chat of chats.filter((item) => item.messages.length)) {
    const row = element(
      "div",
      undefined,
      `history-item${active === chat ? " active" : ""}`,
    );
    const open = action(chat.title, () => {
      active = chat;
      setMode(chat.mode || "chat");
      prompt.value = "";
      setAttachment(null);
      status();
      renderThread();
      renderHistory();
      navigate("chat");
    });
    open.title = chat.title;
    open.disabled = !!running;
    const remove = action("×", () => {
      if (!confirm(`Delete “${chat.title}” from this browser?`)) return;
      chats = chats.filter((item) => item !== chat);
      if (active === chat) resetChat();
      save();
    });
    remove.disabled = !!running;
    remove.setAttribute("aria-label", `Delete ${chat.title}`);
    row.append(open, remove);
    display.append(row);
  }
}

async function request(route, data, signal) {
  const response = await fetch(`/api/${route}`, {
    method: data ? "POST" : "GET",
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (HTTP ${response.status}).`);
  }
  return response;
}

async function* readEvents(response) {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of response.body) {
    pending += decoder.decode(chunk, { stream: true });
    const rows = pending.split("\n");
    pending = rows.pop();
    for (const row of rows) if (row.trim()) yield JSON.parse(row);
  }
  pending += decoder.decode();
  if (pending.trim()) yield JSON.parse(pending);
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = element("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportMessage(format, content) {
  const heading = marked.lexer(content).find((token) => token.type !== "space");
  const title =
    heading?.type === "heading"
      ? heading.text
      : active?.title || "LocalDesk document";
  try {
    const response = await request("export", { format, title, content });
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const filename =
      /filename="([^"]+)"/.exec(disposition)?.[1] ??
      /filename=([^;\s]+)/.exec(disposition)?.[1];
    download(await response.blob(), filename || `localdesk.${format}`);
    status(`${format.toUpperCase()} downloaded.`);
  } catch (error) {
    status(error.message, true);
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    status("Copied to clipboard.");
  } catch {
    status("Could not copy. Select the text and copy it manually.", true);
  }
}

function renderMessage(message, streaming = false) {
  const node = element("article", undefined, `message ${message.role}`);
  node.setAttribute(
    "aria-label",
    message.role === "user" ? "You" : "Assistant",
  );
  if (message.role === "user") {
    node.textContent = message.display ?? message.content;
    return node;
  }
  const body = element("div", undefined, streaming ? "body streaming" : "body");
  node.append(body);
  if (streaming) {
    body.textContent = message.content || "Waiting for the model…";
    return node;
  }
  body.append(
    DOMPurify.sanitize(marked.parse(message.content), {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: [
        "p",
        "br",
        "strong",
        "em",
        "s",
        "blockquote",
        "code",
        "pre",
        "ul",
        "ol",
        "li",
        "table",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "hr",
        "a",
      ],
      ALLOWED_ATTR: ["href", "class", "start"],
      ALLOW_DATA_ATTR: false,
    }),
  );
  for (const link of body.querySelectorAll("a")) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  for (const block of body.querySelectorAll("pre > code")) {
    const text = block.textContent;
    const language = [...block.classList]
      .find((name) => name.startsWith("language-"))
      ?.slice(9);
    const extensions = {
      python: "py",
      javascript: "js",
      typescript: "ts",
      bash: "sh",
      powershell: "ps1",
      rust: "rs",
      go: "go",
      java: "java",
      json: "json",
      html: "html",
      css: "css",
      sql: "sql",
    };
    const controls = element("div", undefined, "message-actions");
    controls.append(
      action("Copy code", () => copy(text)),
      action("Save code", () =>
        download(
          new Blob([text], { type: "text/plain" }),
          `snippet.${Object.hasOwn(extensions, language) ? extensions[language] : "txt"}`,
        ),
      ),
    );
    block.parentElement.after(controls);
  }
  const controls = element("div", undefined, "message-actions");
  controls.append(
    action("Copy", () => copy(message.content)),
    action("DOCX", () => exportMessage("docx", message.content)),
    action("PDF", () => exportMessage("pdf", message.content)),
  );
  node.append(controls);
  return node;
}

function renderThread() {
  const messages = active?.messages ?? [];
  $("welcome").hidden = !!messages.length;
  $("thread").replaceChildren(
    ...messages.map((message) =>
      renderMessage(message, running?.answer === message),
    ),
  );
  if (messages.length)
    $("chat-scroll").scrollTop = $("chat-scroll").scrollHeight;
}

function renderModels() {
  const installedList = $("installed");
  const suggestions = $("catalog");
  const names = new Set(installed.map((item) => item.name));
  model.replaceChildren();
  if (!installed.length) model.append(new Option("No local models", ""));
  for (const { name } of installed) model.append(new Option(name, name));
  if (names.has(preferredModel)) model.value = preferredModel;
  installedList.replaceChildren();
  if (!installed.length)
    installedList.append(
      element("p", "No models found. Start Ollama or download a model below."),
    );
  for (const { name, size } of installed) {
    const row = element("div", undefined, "model-row");
    const label = element("div");
    label.append(element("strong", name));
    if (size > 0)
      label.append(
        element(
          "small",
          size >= 1e9
            ? `${(size / 1e9).toFixed(1)} GB`
            : `${Math.round(size / 1e6)} MB`,
        ),
      );
    row.append(
      label,
      action("Use model", () => {
        model.value = name;
        rememberModel();
        navigate("chat");
      }),
    );
    installedList.append(row);
  }
  suggestions.replaceChildren();
  for (const [name, label, description] of catalog) {
    const row = element("div", undefined, "model-row");
    const caption = element("div");
    caption.append(
      element("strong", label),
      element("small", `${name} · ${description}`),
    );
    const button = action(names.has(name) ? "Installed" : "Download", () =>
      pullModel(name),
    );
    button.disabled = !!pulling || names.has(name);
    row.append(caption, button);
    suggestions.append(row);
  }
  $("pull-form").querySelector("button").disabled = !!pulling;
}

function rememberModel() {
  preferredModel = model.value;
  try {
    localStorage.setItem(modelKey, preferredModel);
  } catch {
    /* current selection remains available */
  }
}

async function refreshModels() {
  let connected = false;
  try {
    installed = await (await request("models"))
      .json()
      .then((data) => data.models);
    connected = true;
  } catch {
    installed = [];
  }
  $("connection").classList.toggle("online", connected);
  $("connection").lastElementChild.textContent = connected
    ? "Ollama connected"
    : "Ollama offline";
  renderModels();
  return connected;
}

async function pullModel(name) {
  if (pulling) return;
  const progress = $("progress");
  const display = $("pull-status");
  const controller = new AbortController();
  pulling = controller;
  $("pull-progress").hidden = false;
  $("cancel-pull").hidden = false;
  progress.hidden = false;
  progress.removeAttribute("value");
  display.classList.remove("error");
  display.textContent = `Connecting to Ollama for ${name}…`;
  renderModels();
  try {
    let complete = false;
    for await (const event of readEvents(
      await request("pull", { model: name }, controller.signal),
    )) {
      if (event.error) throw new Error(event.error);
      if (event.status === "success") complete = true;
      const percent =
        event.total > 0 && Number.isFinite(event.completed)
          ? Math.min(100, Math.floor((100 * event.completed) / event.total))
          : null;
      if (percent === null) progress.removeAttribute("value");
      else progress.value = percent;
      display.textContent = `${name} · ${event.status || "Downloading"}${percent === null ? "" : ` · ${percent}% of current layer`}`;
    }
    if (!complete)
      throw new Error(
        "Download ended before Ollama reported success. Retry to resume.",
      );
    preferredModel = name;
    await refreshModels();
    if (model.value === name) rememberModel();
    display.textContent = `${name} is ready to use.`;
  } catch (error) {
    display.textContent = controller.signal.aborted
      ? "Download canceled."
      : error.message;
    display.classList.toggle("error", !controller.signal.aborted);
  } finally {
    pulling = null;
    progress.hidden = true;
    $("cancel-pull").hidden = true;
    renderModels();
  }
}

async function sendMessage() {
  if (running) {
    running.controller.abort();
    return;
  }
  const text = prompt.value.trim();
  const file = attachment;
  if (!text && !file) return;
  if (!model.value) {
    status(
      "Choose a local chat model. Open Models to download one or refresh Ollama.",
      true,
    );
    return;
  }
  if (!active) {
    active = {
      title: (text || file.name).replace(/\s+/g, " ").slice(0, 55),
      mode,
      messages: [],
    };
    chats.unshift(active);
  }
  const display = [text, file ? `[Attached ${file.name}]` : ""]
    .filter(Boolean)
    .join("\n");
  const user = {
    role: "user",
    display,
    content: file
      ? `${text || "Review the attached text."}\n\nAttached file: ${file.name}\n${file.content}`
      : text,
  };
  const answer = { role: "assistant", content: "" };
  const controller = new AbortController();
  const messages = active.messages;
  messages.push(user, answer);
  const history = messages.slice(0, -1).slice(-40);
  // Bound the cumulative request while retaining whole recent messages.
  let characters = 0;
  const recent = [];
  for (const message of history.reverse()) {
    if (characters + message.content.length > 300000) break;
    recent.unshift({ role: message.role, content: message.content });
    characters += message.content.length;
  }
  running = { controller, answer };
  prompt.value = "";
  setAttachment(null);
  $("new-chat").disabled = true;
  $("send-button").setAttribute("aria-label", "Stop response");
  $("send-button").title = "Stop response";
  $("send-button").querySelector("use").setAttribute("href", "#stop");
  status("Generating locally…");
  renderHistory();
  renderThread();
  const liveBody = $("thread").lastElementChild.firstElementChild;
  let notice = "";
  let failed = false;
  try {
    let done = false;
    for await (const event of readEvents(
      await request(
        "chat",
        { model: model.value, mode, messages: recent },
        controller.signal,
      ),
    )) {
      if (event.error) throw new Error(event.error);
      if (event.done) done = true;
      if (event.message?.content) {
        const scroller = $("chat-scroll");
        const atBottom =
          scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <
          90;
        answer.content += event.message.content;
        liveBody.textContent = answer.content;
        if (atBottom) scroller.scrollTop = scroller.scrollHeight;
      }
    }
    if (!done || !answer.content.trim())
      throw new Error(
        "The model ended the response without a complete answer. Try again.",
      );
  } catch (error) {
    failed = !controller.signal.aborted;
    notice = failed ? error.message : "Response stopped.";
    if (!answer.content.trim()) {
      messages.splice(-2);
      prompt.value = text;
      setAttachment(file);
    }
  } finally {
    running = null;
    $("new-chat").disabled = false;
    $("send-button").setAttribute("aria-label", "Send message");
    $("send-button").title = "Send message";
    $("send-button").querySelector("use").setAttribute("href", "#send");
    status(notice, failed);
    renderThread();
    save();
  }
}

$("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  void sendMessage();
});
prompt.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!running) $("composer").requestSubmit();
  }
});
$("attach").onclick = () => $("file-input").click();
$("file-input").onchange = async () => {
  const file = $("file-input").files[0];
  if (!file) return;
  if (file.size > 60000) {
    $("file-input").value = "";
    status("Choose a text or source file under 60 KB.", true);
    return;
  }
  const content = await file.text();
  if (content.includes("\0")) {
    $("file-input").value = "";
    status("Choose a plain-text or source file.", true);
    return;
  }
  setAttachment({ name: file.name, content });
  status();
};
$("attachment").querySelector("button").onclick = () => setAttachment(null);
$("nav-chat").onclick = () => navigate("chat");
$("nav-models").onclick = () => {
  navigate("models");
  void refreshModels();
};
$("new-chat").onclick = resetChat;
$("menu-button").onclick = () =>
  $("menu-button").setAttribute(
    "aria-expanded",
    String($("sidebar").classList.toggle("open")),
  );
$("refresh").onclick = refreshModels;
$("pull-form").onsubmit = (event) => {
  event.preventDefault();
  void pullModel($("model-name").value.trim());
};
$("cancel-pull").onclick = () => pulling?.abort();
model.onchange = rememberModel;
document.querySelectorAll("[data-mode]").forEach((button) => {
  button.onclick = () => setMode(button.dataset.mode);
});
document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.onclick = () => {
    prompt.value = button.dataset.prompt;
    if (button.hasAttribute("data-code")) setMode("code");
    prompt.focus();
    const start = prompt.value.indexOf("[");
    if (start !== -1)
      prompt.setSelectionRange(start, prompt.value.indexOf("]", start) + 1);
  };
});

renderHistory();
void refreshModels().then((connected) => {
  if (!connected || !installed.length) navigate("models");
});
