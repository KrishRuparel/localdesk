# LocalDesk

LocalDesk is a local Ollama chat workspace created and maintained by **Krish Ruparel** ([@KrishRuparel](https://github.com/KrishRuparel)). Download a text model, chat with it on your computer, and export useful answers as Word or PDF documents.

## Get started on Windows

1. [Download LocalDesk.zip](https://github.com/KrishRuparel/localdesk/releases/latest/download/LocalDesk.zip) and choose **Extract All**.
2. Open the extracted **LocalDesk** folder and double-click **Start LocalDesk.cmd**. Follow the Windows prompts if it needs to install Node.js or Ollama. The launcher installs the app dependencies, starts the local services, and opens LocalDesk in your browser.
3. In **Models**, click **Download** next to a model. Try **SmolLM2** for a smaller first download, **Llama 3.2** for general chat, or **Qwen 2.5 Coder** for code. Once installed, click **Use model** or choose a different model in the toolbar.

Keep the launcher window open while using LocalDesk. Start it the same way next time. If Windows Package Manager is unavailable, the launcher opens the official installer page for the missing prerequisite. Run the launcher again after installing it.

## macOS and Linux

Install [Node.js 22 or later](https://nodejs.org/en/download) and [Ollama](https://ollama.com/download). Download and extract the release source archive. On macOS, open **Start LocalDesk.command**. On Linux, open a terminal in the extracted folder and run `sh 'Start LocalDesk.command'`. The launcher installs dependencies, starts Ollama when needed, and opens the same visual model picker. If a browser does not open, visit `http://127.0.0.1:3210`.

The first install and model downloads require an internet connection. After downloading a model, LocalDesk can chat and export documents offline. For an additional runtime safeguard, disable Ollama's cloud features in [Ollama's local-only settings](https://github.com/ollama/ollama/blob/main/docs/faq.mdx). Model size and hardware requirements vary. Models are downloaded directly through Ollama and have their own licenses.

## Use it

- Switch between **Chat** and **Code** for general and coding-focused responses. Code mode can draft, explain, or review code. Use **Copy code** or **Save code** on a fenced code block. Code runs only if you choose to run it yourself.
- Attach a plain-text or source file under 60 KB for context. Messages, including attached text sent to the model, are saved in the current browser's local storage. Delete a chat from the sidebar to remove its saved history from that browser.
- Click **DOCX** or **PDF** below an assistant answer. Exports support text, headings, lists, and code blocks. The bundled PDF font covers Latin text. Set `LOCALDESK_PDF_FONT` to a local font file that covers the characters you need for other scripts. DOCX uses the document viewer's fonts.
- Select **Stop response** to cancel generation. Set `PORT` to change the default app port.

## Development

With Ollama running, use `npm ci` followed by `npm start` for a manual launch. Run `npm test` to check document generation. The Node server listens on loopback and calls only the local Ollama API. The browser uses locally installed libraries and keeps its chat history in the current profile.

## Custom builds and development

For a customized LocalDesk build or to hire **Krest** to develop a solution for your team, email [krish.ruparel@krestholdings.com](mailto:krish.ruparel@krestholdings.com?subject=LocalDesk%20or%20Krest%20development).

## Ownership

Copyright © 2026 Krish Ruparel. Anyone can download and use LocalDesk free of charge under the [public use license](LICENSE). See [PROPRIETARY.md](PROPRIETARY.md) and [AGENTS.md](AGENTS.md) for ownership and instructions for development tools.
