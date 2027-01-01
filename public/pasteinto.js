// A paste that Desq makes itself: how figures, graphs, calculators and tables get into an answer. Firefox hands the
// editor an empty copy of the data, and nothing was put in, so the event holds the data itself there.
export function pasteOf(data) {
  const e = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
  if ((e.clipboardData?.types.length || 0) < data.types.length) Object.defineProperty(e, 'clipboardData', { value: data })
  return e
}
