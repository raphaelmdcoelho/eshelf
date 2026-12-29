// Text boxes hug their text. A text's `wrap` is the width its lines break at (set by dragging a handle), 0 when only typed
// line breaks count, and missing on texts saved before boxes were fitted: those keep their box until they are next changed.

// Size `nodes` take in the canvas font at `size` px. host: the canvas element, whose font the texts inherit.
const measure = (host, nodes, { font, size, align, wrap }) => {
  const el = document.createElement('div')
  Object.assign(el.style, { position: 'absolute', visibility: 'hidden', font: 'inherit', fontFamily: font ?? '', fontSize: `${size}px`, textAlign: align, width: wrap ? `${wrap}px` : 'max-content', whiteSpace: wrap ? 'pre-wrap' : 'pre', wordBreak: 'break-word', textRendering: 'geometricPrecision' })
  el.append(...nodes)
  host.append(el)
  const box = el.getBoundingClientRect()
  let w = box.width
  if (wrap) { // as wide as the longest line, not as the wrap width; word by word, since the spaces at a line break hang past its end
    const range = document.createRange(), rects = [...el.querySelectorAll('code')].flatMap((c) => [...c.getClientRects()])
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node; (node = walk.nextNode());) for (const m of node.data.matchAll(/\S+/g)) {
      range.setStart(node, m.index)
      range.setEnd(node, m.index + m[0].length)
      rects.push(...range.getClientRects())
    }
    w = rects.length ? Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left)) : 0
  }
  el.remove()
  return { w, h: box.height }
}

// Text t with `patch` applied and its box fitted to `nodes()`. The box grows or shrinks away from the side the text is aligned to,
// so the text stays where it is. k: the zoom to measure at (glyph widths do not scale exactly), for text shown at that zoom.
export const fitText = (host, t, patch, nodes, family, k = 1) => {
  const n = { ...t, ...patch }
  const at = (it, wrap) => measure(host, nodes(), { font: family(it.font), size: (it.size ?? 18) * k, align: it.align ?? 'left', wrap: wrap * k })
  const wrap = n.wrap ?? (at(t, 0).h < at(t, t.w).h ? t.w : 0) // an old text that was wrapping goes on wrapping at its width
  const m = at(n, wrap), w = k === 1 ? Math.ceil(m.w) : m.w / k, h = k === 1 ? Math.ceil(m.h) : m.h / k
  const fx = { left: 0, justify: 0, right: 1 }[n.align] ?? .5 // without an align, old texts are shown centered
  const fy = { middle: .5, bottom: 1 }[n.valign] ?? 0
  return { ...n, align: n.align ?? 'left', wrap, w, h, x: n.x + (n.w - w) * fx, y: n.y + (n.h - h) * fy }
}
