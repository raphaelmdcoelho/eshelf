# EShelf

A notebook app: binders hold notes, notes hold sheets, and sheets are canvases for drawing, text and mind maps.

## Language

**Binder**:
A colored container that groups Notes.
_Avoid_: Folder, notebook

**Note**:
A titled item in a Binder, made of one or more Sheets.
_Avoid_: Document

**Sheet**:
One canvas inside a Note.
_Avoid_: Page (reserved for the standalone item), slide

**Page**:
A standalone, unbound item with a single canvas, which can be added to a Note.
_Avoid_: Sheet

**Text**:
Free text placed at a point on a canvas, as annotation.
_Avoid_: Label

**Node**:
A box with editable text on a canvas, which Links can attach to.
_Avoid_: Bubble, topic

**Link**:
An undirected curved connection between two Nodes.
_Avoid_: Edge, arrow, connector

**Mind map**:
Nodes joined by Links on a Sheet or Page canvas, alongside strokes and Text.
_Avoid_: Diagram, graph
