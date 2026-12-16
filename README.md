# LocalDesk

LocalDesk is a local Ollama chat workspace created and maintained by **Krish Ruparel** ([@KrishRuparel](https://github.com/KrishRuparel)). Download a text model, chat with it on your computer, and export useful answers as Word or PDF documents.

## Run it

1. Install [Node.js 22 or later](https://nodejs.org/) and [Ollama](https://ollama.com/download). Start Ollama so its local API is available on `127.0.0.1:11434`.
2. From a checkout of this repository, run `npm ci` and `npm start`.
3. Open `http://127.0.0.1:3210`. In **Models**, download a suggested model or enter an Ollama model name. Choose an installed text-generation model in the toolbar.

The first install and model downloads require an internet connection. After downloading a model, LocalDesk can chat and export documents offline. For an additional runtime safeguard, disable Ollama's cloud features in [Ollama's local-only settings](https://github.com/ollama/ollama/blob/main/docs/faq.mdx). Model size and hardware requirements vary. Models are downloaded directly through Ollama and have their own licenses.

## Use it

- Switch between **Chat** and **Code** for general and coding-focused responses. Code mode can draft, explain, or review code. Use **Copy code** or **Save code** on a fenced code block. Code runs only if you choose to run it yourself.
- Attach a plain-text or source file under 60 KB for context. Messages, including attached text sent to the model, are saved in the current browser's local storage. Delete a chat from the sidebar to remove its saved history from that browser.
- Click **DOCX** or **PDF** below an assistant answer. Exports support text, headings, lists, and code blocks. The bundled PDF font covers Latin text. Set `LOCALDESK_PDF_FONT` to a local font file that covers the characters you need for other scripts. DOCX uses the document viewer's fonts.
- Select **Stop response** to cancel generation. Set `PORT` to change the default app port.

## Development

Run `npm test` to check document generation. The Node server listens on loopback and calls only the local Ollama API. The browser uses locally installed libraries and keeps its chat history in the current profile.

## Ownership

Copyright © 2026 Krish Ruparel. All rights reserved. See [PROPRIETARY.md](PROPRIETARY.md) and [AGENTS.md](AGENTS.md) for repository ownership and instructions for development tools.
