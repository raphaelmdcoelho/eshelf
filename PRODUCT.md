# Product principles

EShelf is a digital bookshelf for school notes: binders hold subjects, subjects hold pages listed in their contents, and pages are canvases for drawing, text and mind maps. Terms are defined in [GLOSSARY.md](GLOSSARY.md).

Use these principles to decide what to build and what to leave out. When two of them conflict, the one listed first wins.

## 1. The student's notes are never lost

Changes save on their own, and the app says when saving fails. Deleting a binder, subject or page asks first, and edits on the canvas can be undone.

*A change that can lose or silently overwrite notes does not ship.*

## 2. Each person's notes are their own

Signing in is required, and each person sees only what they own. There is no sharing today; adding it is a product decision that starts with [SECURITY.md](SECURITY.md).

## 3. Organized the way school is

One structure, from large to small: binder, subject, contents, page. It uses the words a student already knows.

*A new way of grouping or labeling must earn its place next to this one, not replace it quietly.*

## 4. Writing comes before filing

A student in a hurry writes on an unbound page and files it later. Nothing should demand a name, a folder or a setting before the first stroke.

## 5. Notes help you study again

The review schedule and the activity charts exist to bring the student back to what they wrote. Features that help to revise beat features that only decorate.

## 6. The canvas stays simple

Few tools that combine well. Options appear only when the current tool or selection supports them, and frequent actions have a shortcut.

## 7. Notes can leave

Pages export to PDF, JPEG and PNG. A student is never locked in.

## 8. Explained in the student's language

Every screen works in English and Brazilian Portuguese, and the manual describes what the app does now.

## Not goals

- A general-purpose whiteboard or diagram editor.
- Real-time collaboration.
- A replacement for a word processor.
