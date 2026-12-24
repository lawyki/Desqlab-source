// "Share to Teams" on a lobby and a topic (public/app.js). It opens Teams' own share window, where the person picks the
// chat or channel; a teacher can make an assignment of the link there. The address is the one Microsoft's button opens
// (learn.microsoft.com/microsoftteams/platform/concepts/build-and-test/share-to-teams-from-web-apps), made here, so
// their script is not loaded and Microsoft hears nothing before the press. No DOM: tested in Node.
const SHARE = 'https://teams.microsoft.com/share'
// Teams' own limits; it cuts longer texts in the middle of a word
const MAX = { text: 200, title: 50, note: 200 }

const cut = (s, n) => {
  const x = String(s || '').trim()
  if (x.length <= n) return x
  const head = x.slice(0, n - 1)
  const at = head.lastIndexOf(' ')
  return (at > n / 2 ? head.slice(0, at) : head).trimEnd() + '…'
}

// href: the page to share. text: the message. title and note: the assignment's title and instructions.
export function shareUrl({ href, text, title, note, from }) {
  const q = new URLSearchParams({ href, msgText: cut(text, MAX.text), assignTitle: cut(title, MAX.title), assignInstr: cut(note, MAX.note), referrer: from })
  // a "+" would be read as a plus sign, not a space
  return `${SHARE}?${q.toString().replace(/\+/g, '%20')}`
}

// Teams' share window works in Chrome and Edge on a computer only (Microsoft's own limit)
export const worksIn = (ua) => /\b(Chrome|Edg)\//.test(ua) && !/Mobile|Android|iPhone|iPad|OPR\//.test(ua)
