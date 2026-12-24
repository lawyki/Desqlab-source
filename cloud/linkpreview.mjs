// The card that Teams, chats and other sites show for a link to Desq: Open Graph tags in the app page. A lobby or a
// topic is named (/alg1, /alg1/01, /alg1/expanding); every other address gets the site's own card, so an address that
// names somebody's task (/t/6254cb) says nothing about it.
import { idOf } from '../public/paths.js'

const SITE = { title: 'Desq', text: 'Write full solutions in mathematics and physics. Every step is checked, and the answer is graded when you ask.' }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const tasksIn = (topic) => (topic.sets || []).reduce((n, s) => n + (s.refs || []).length, 0)

// whether the address may name a lobby at all, so other pages never wait for the catalog
export const mayName = (path) => String(idOf(path) || '').startsWith('lobby=') || /^\/[a-z0-9]+\/\d{1,3}\/?$/.test(path)

// catalog: lobby-data/index.json (public lobbies only)
export function previewOf(path, catalog = []) {
  const id = idOf(path, { topics: (l) => catalog.find((x) => x.id === l)?.topics?.map((t) => t.id) || null })
  if (!id?.startsWith('lobby=')) return SITE
  const [l, t] = id.slice(6).split('/')
  const lobby = catalog.find((x) => x.id === l)
  if (!lobby) return SITE
  if (!t) return { title: `${lobby.title} · Desq`, text: lobby.blurb || SITE.text }
  const topic = lobby.topics.find((x) => x.id === t)
  if (!topic) return SITE
  const n = tasksIn(topic)
  return { title: `${topic.title} · Desq`, text: `${lobby.title}, topic ${lobby.topics.indexOf(topic) + 1} of ${lobby.topics.length}.${n ? ` ${n} ${n === 1 ? 'task' : 'tasks'} with every step checked.` : ''} Free, and you can start without an account.` }
}

export function previewTags({ title, text }, origin, path) {
  const tag = (p, c) => `<meta property="og:${p}" content="${esc(c)}" />`
  return [
    tag('site_name', 'Desq'), tag('type', 'website'), tag('title', title), tag('description', text), tag('url', origin + path),
    tag('image', `${origin}/share-card.jpg`), tag('image:width', '1200'), tag('image:height', '630'),
    '<meta name="twitter:card" content="summary_large_image" />',
  ].map((x) => `  ${x}`).join('\n')
}
