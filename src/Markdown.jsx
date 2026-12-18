// Small markdown renderer for stickers: headings, bold, italic, inline/fenced code, links, lists, quotes.
// It only builds React elements (never HTML strings), so sticker text cannot inject markup; links are http(s) only.
// shortcut: no nested lists, tables or images, upgrade to react-markdown if stickers need them.
const SPECIAL = /^(```|#{1,3} |\s*(?:[-*]|\d+\.) |> )/

export const inline = (t) =>
  t.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g).map((p, i) => {
    if (/^`[^`]+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>
    if (/^\*[^*]+\*$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>
    const link = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
    return link ? <a key={i} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a> : p
  })

export const blocks = (text) => {
  const lines = text.split('\n')
  const out = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]
    const key = out.length
    if (l.startsWith('```')) {
      const code = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i])
      i++
      out.push(<pre key={key}><code>{code.join('\n')}</code></pre>)
    } else if (/^#{1,3} /.test(l)) {
      const H = `h${l.indexOf(' ')}`
      out.push(<H key={key}>{inline(l.slice(l.indexOf(' ') + 1))}</H>)
      i++
    } else if (/^\s*(?:[-*]|\d+\.) /.test(l)) {
      const List = /^\s*\d/.test(l) ? 'ol' : 'ul'
      const items = []
      for (let m; i < lines.length && (m = lines[i].match(/^\s*(?:[-*]|\d+\.) (.*)/)); i++) items.push(m[1])
      out.push(<List key={key}>{items.map((it, n) => <li key={n}>{inline(it)}</li>)}</List>)
    } else if (l.startsWith('> ')) {
      const quote = []
      for (; i < lines.length && lines[i].startsWith('> '); i++) quote.push(lines[i].slice(2))
      out.push(<blockquote key={key}>{inline(quote.join(' '))}</blockquote>)
    } else if (!l.trim()) {
      i++
    } else {
      const para = []
      for (; i < lines.length && lines[i].trim() && (!para.length || !SPECIAL.test(lines[i])); i++) para.push(lines[i])
      out.push(<p key={key}>{inline(para.join(' '))}</p>)
    }
  }
  return out
}

export const Markdown = ({ text }) => <>{blocks(text)}</>
