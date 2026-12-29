// An export sheet (an <svg> with a viewBox) drawn to a JPEG or PNG. An svg drawn as an image loads nothing from outside itself,
// so the styles, fonts and pictures it needs are copied into it first.
const dataUrl = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(res.status)
  const blob = await res.blob()
  return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob) })
}

// Every style rule of the app, with the font files written into them.
export async function styles() {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => ({ rule, base: sheet.href ?? location.href })))
  const css = await Promise.all(rules.map(async ({ rule, base }) => {
    let text = rule.cssText
    if (!(rule instanceof CSSFontFaceRule)) return text
    for (const [all, url] of text.matchAll(/url\("?([^")]+)"?\)/g)) {
      if (!url.startsWith('data:')) text = text.replace(all, `url("${await dataUrl(new URL(url, base)).catch(() => url)}")`)
    }
    return text
  }))
  return css.join('\n')
}

const MAX = 8000 // px: canvases past a browser's size limit come out blank

export async function toImage(svg, css, type) { // type: 'jpeg' | 'png'
  const { width: w, height: h } = svg.viewBox.baseVal, k = Math.min(2, MAX / Math.max(w, h)) // twice the size on screen, to stay sharp
  const copy = svg.cloneNode(true)
  copy.setAttribute('width', Math.round(w * k))
  copy.setAttribute('height', Math.round(h * k))
  copy.setAttribute('data-theme', 'light') // the copy is its own :root
  const { fontFamily, fontSize, lineHeight, letterSpacing } = getComputedStyle(svg)
  Object.assign(copy.style, { width: '', height: '', maxWidth: '', maxHeight: '', color: '#000', fontFamily, fontSize, lineHeight, letterSpacing })
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = css
  copy.prepend(style)
  copy.querySelectorAll('input:checked').forEach((box) => box.setAttribute('checked', '')) // a tick is state, not markup
  await Promise.all([...copy.querySelectorAll('img')].map(async (img) => {
    try { img.setAttribute('src', await dataUrl(img.getAttribute('src'))) } catch { img.remove() }
  }))
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}` // a blob: url would taint the canvas
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // JPEG has no transparency, and dark lines on a transparent PNG vanish in dark viewers
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0)
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('canvas'))), `image/${type}`, 0.92)) // the quality only applies to JPEG
}
