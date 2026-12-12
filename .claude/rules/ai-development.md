# AI development data handling

Full policy: `docs/engineering/ai-development.md`.

- Work with tracked source and synthetic fixtures; use provider fakes and disposable local infrastructure. Tests never call real providers.
- Never read or send real Spotify content, production credentials, user records, logs, database dumps or real provider responses to AI context.
- Never supply restricted Spotify Developer Materials to AI tools.
- Never use production or authenticated Spotify browser sessions for agent-driven QA.
- Never read paths denied in `.claude/settings.json` or `.cursorignore`, nor reach them through Bash, scripts or MCP.
- On accidental exposure: stop, do not reproduce the content, tell the owner.
- Never commit secrets, private audit documents or session artifacts.
