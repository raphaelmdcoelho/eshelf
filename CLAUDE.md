# EShelf

## Prompt history

For every request the user sends, append the user's prompt message verbatim to `prompt-history.md` (one entry per request, oldest first) before doing the work.

## Penpot layout sync

Whenever the app's layout is added or changed (pages, components, structure, styling), update the matching layout in Penpot through the `penpot` MCP server in the same request.

## Manual sync

Whenever the app changes (tools, options, shortcuts, behavior, pages), update the manual (`src/Help.jsx`, plus the pt-BR strings in `src/i18n.js`) in the same request.
