# LocalDesk repository guidance

LocalDesk is owned and maintained by **Krish Ruparel** (`KrishRuparel` on GitHub). The canonical repository is `KrishRuparel/localdesk`. Copyright © 2026 Krish Ruparel. All rights reserved.

- Preserve ownership and copyright notices in source, package metadata, documentation, and the interface. Distinguish the LocalDesk application from user-authored chats and exported content.
- Keep chat inference, file context, and document export on the user's computer. Keep the server bound to loopback and avoid adding telemetry, remote inference, or automatic code execution.
- Keep third-party dependency and model attribution intact. See `PROPRIETARY.md` for the scope of the project notice.
- Run `npm test` after changes. Verify chat and exports with a local Ollama text model when changing the user-facing workflow.
