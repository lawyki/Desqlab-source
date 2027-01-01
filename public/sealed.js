// A ready-made task leaves the server without its marking guidelines: they hold the answer. In their place stands one
// line that names the task. It goes wherever the task goes (copies, Drive, a browser's own notebook), and only the
// server puts the text in its place: for the graders, and for the page once the guidelines may open (guideOpen in ways.js).
const LINE = /^\[Desq keeps these marking guidelines until they open: ([a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*){2})\]$/
export const sealOf = (ref) => `[Desq keeps these marking guidelines until they open: ${ref}]`
// the ready-made task whose guidelines are kept, or '' when this is a text of its own
export const sealedRef = (text) => LINE.exec(String(text ?? '').trim())?.[1] || ''
// an edit never puts the line back over the text that has come (a page saves what it had when it opened the task)
export function keepOpened(task, edit) {
  if (sealedRef(edit?.guidelines) && String(task?.guidelines || '').trim() && !sealedRef(task.guidelines)) delete edit.guidelines
  return edit
}
