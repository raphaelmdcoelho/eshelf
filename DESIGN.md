# Design principles

How EShelf looks and behaves. What it is for is in [PRODUCT.md](PRODUCT.md); the words it uses are in [GLOSSARY.md](GLOSSARY.md).

## 1. The design system decides

Colors, fonts, type and components come from [grass-ds](https://www.npmjs.com/package/@grass-ds/react). `src/index.css` holds only page layout and what grass-ds lacks.

- Reach for a grass-ds component before writing one.
- Use its tokens (`--gr-*`) instead of literal colors. The exception is the ink a person picks on the canvas, which must stay the same in every theme.

## 2. The content is the screen

In the editor the canvas fills the page and the controls float over it. Toolbars stay slim, and options show only when they apply.

## 3. A bookshelf, not a file manager

Binders and subjects are objects with color that react when you touch them. Motion says what is interactive; it never delays an action.

## 4. Light and dark are equal

Check every change in both themes. The default ink follows the theme; exports are always on white.

## 5. Works without a mouse or without motion

- Every control is reachable by keyboard, and icon-only buttons have an `aria-label` and a `title`.
- Actions revealed on hover also appear on keyboard focus, and stay visible on touch screens.
- Animation stops under `prefers-reduced-motion`.

## 6. Say what happened

Loading, empty, saved and failed states each have their own message. Actions that cannot be undone ask first and say so.

## 7. Two languages, same layout

Every visible string goes through `t()`, with a pt-BR entry in `src/i18n.js`. Portuguese runs longer than English: check that it fits.

## Keeping it in sync

A change to the layout updates Penpot, and a change to behavior updates the manual, in the same request (see [CLAUDE.md](CLAUDE.md)).
