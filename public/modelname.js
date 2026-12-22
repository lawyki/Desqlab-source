// The name of a Claude model as people know it: "claude-opus-5-6" is "Claude Opus 5.6". The version may stand before or
// after the family, and a release date at the end is left out. Anything else is shown as it is (the mock grader).
const FAMILY = /^claude-(?:(\d+(?:-\d{1,2})?)-)?([a-z]+)(?:-(\d+(?:-\d{1,2})?))?(?:-\d{8}|-latest)?$/

export function modelName(id) {
  const m = FAMILY.exec(String(id || ''))
  const version = m && (m[1] || m[3])
  if (!version) return String(id || '')
  return `Claude ${m[2][0].toUpperCase()}${m[2].slice(1)} ${version.replace('-', '.')}`
}
