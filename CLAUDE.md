# EShelf

## Worktree per task (mandatory)

Before the first file change of a request, move into a worktree of its own: other agents may be working in this repository at the same time.

1. Run `git worktree list`. If another worktree already covers the same feature, stop and tell the user.
2. `git fetch origin`, then `git worktree add .claude/worktrees/<slug> -b <type>/<slug> origin/main` (base it on the feature's branch instead when the request builds on unmerged work).
3. Switch into it with `EnterWorktree` (`path`), then run `npm install`.

Follow-ups on the same feature (fixes, commit, PR) stay in its worktree. Requests that change no files need none.

## Prompt history

For every request the user sends, append the user's prompt message verbatim to `prompt-history.md` (one entry per request, oldest first) before doing the work. The file is untracked and lives only in the main checkout: from a worktree, append to that copy.

## Penpot layout sync

Whenever the app's layout is added or changed (pages, components, structure, styling), update the matching layout in Penpot through the `penpot` MCP server in the same request.

## Manual sync

Whenever the app changes (tools, options, shortcuts, behavior, pages), update the manual (`src/Help.jsx`, plus the pt-BR strings in `src/i18n.js`) in the same request.
