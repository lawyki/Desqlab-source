// The keys of an open builder (figureui.js, graphui.js) work wherever the focus is. A button that is gone leaves it on
// the page behind, and the task's window or Desq AI's mark can hold it: true when such a key is still the builder's.
export function strayKey(e, root) {
  const at = e.target
  if (root.contains(at)) return false
  if (at === document.body || at === document.documentElement) return true
  const written = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey
  return written && !/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && !at.isContentEditable && !at.closest('.palette')
}
