# EShelf

A notebook app: binders hold subjects, subjects hold pages, and pages are canvases for drawing, text and mind maps.

## Language

**Binder** (pt-BR: Fichário):
A colored container that groups Subjects.
_Avoid_: Folder, notebook

**Subject** (pt-BR: Matéria):
A school subject in a Binder, made of Pages listed in its Contents. Code, database and API still call it `note`.
_Avoid_: Note, document

**Contents** (pt-BR: Sumário):
The list that organizes the Pages of a Subject into named items.
_Avoid_: Summary, index

**Page** (pt-BR: Página):
One canvas, inside a Subject or unbound.
_Avoid_: Sheet, slide

**Unbound page** (pt-BR: Página avulsa):
A Page in no Binder, which can be added to a Subject.
_Avoid_: Unbinded, standalone page

**Text**:
Free text placed at a point on a canvas, as annotation.
_Avoid_: Label

**Link**:
A curved connection on a canvas, with an arrowhead at no end, either end or both. Each end is joined to an item (stroke, Text or shape) or free, at a point of its own.
_Avoid_: Edge, connector

**Mind map**:
Text, strokes and shapes joined by Links on a Page canvas.
_Avoid_: Diagram, graph
