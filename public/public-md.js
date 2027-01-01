// A small Markdown for the public lobby pages and the in-app lobby intro: paragraphs, "- " lists, **bold**, *italic*,
// `code` and [links](https://...). Math stays as $...$ / $$...$$ for KaTeX's auto-render.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
function inline(s) {
  // keep math untouched: take it out first and put it back last, so **bold** may stand around a formula
  const math = []
  return esc(s)
    .replace(/\uE000|\uE001/g, '')
    .replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, (m) => `\uE000${math.push(m) - 1}\uE001`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|#[^\s)]*)\)/g, '<a href="$2">$1</a>')
    .replace(/\uE000(\d+)\uE001/g, (_, i) => math[i])
}
export function mini(md) {
  const blocks = String(md || '').replace(/\r\n/g, '\n').split(/\n\s*\n/)
  return blocks
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const lines = b.split('\n')
      if (lines.every((l) => /^\s*[-*]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('')}</ul>`
      if (/^\$\$[\s\S]*\$\$$/.test(b)) return `<div class="display">${esc(b)}</div>`
      return `<p>${lines.map(inline).join('<br>')}</p>`
    })
    .join('')
}
