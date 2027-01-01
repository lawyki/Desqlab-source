// The second grader. Every answer is graded twice, side by side: once with feedback (grade.mjs) and once here, for the points
// alone, by another model that knows nothing of the first (secondModel in model.mjs). When the two differ, a third
// grading settles it with both tables in front of it (settleText). Nobody takes the mean, and nobody is told who wrote the answer or what they got before.
import { cachedSystem } from './cache.mjs'
import { callTool } from './toolcall.mjs'
import { DEPARTURES, rulingText } from './departures.mjs'
import { ROW_FIELDS } from './rows.mjs'

const MARKS_TOOL = {
  name: 'submit_marks',
  description: 'Submit the points of one anonymous answer, item by item.',
  input_schema: {
    type: 'object',
    properties: {
      departures: DEPARTURES,
      items: {
        type: 'array',
        description: 'Every item that carries points, in order. The possible points of a part (or of the task) add up to its maximum.',
        items: {
          type: 'object',
          properties: {
            row: ROW_FIELDS.row,
            part: { type: 'string', description: 'The label of the part ("a"), or "" in a task without parts.' },
            criterion: { type: 'string', description: 'What the points are for, in a few words.' },
            evidence: ROW_FIELDS.evidence,
            ground: ROW_FIELDS.ground,
            basis: ROW_FIELDS.basis,
            possible: { type: 'number' },
            awarded: { type: 'number' },
          },
          required: ['row', 'part', 'criterion', 'evidence', 'ground', 'basis', 'possible', 'awarded'],
        },
      },
    },
    required: ['departures', 'items'],
  },
}

const systemOf = (rules, language) => `You mark one anonymous exam script in mathematics or physics. You give points and nothing else: nobody reads a word of yours to the person who wrote it, and you do not know who that is. Another grader marks the same script separately, and the two results are compared, so a point that you give without evidence shows, and so does one that you take without a basis.

First hold the guidelines against the question, one demand at a time, and note in departures where the two disagree. Then work through the script item by item. For each item first find the place in the answer that earns it and copy it, then check that it is right, and only then set the points. No place, no points. For each point that you do not give, name its basis: the wrong step, the words of the question that ask for what is missing, or why the solution does not hold without it. No basis, no loss.

${rules}

Where these rules speak of quality, improvements, comments or other fields that you do not have, leave them out. Write demand and reason of a departure in ${language}. Submit whole points with the submit_marks tool, exactly once.`

const points = (list) => list.reduce((a, i) => a + (Number(i.awarded) || 0), 0)
const label = (v) => String(v ?? '').replace(/\)$/, '').trim()

// -> { raw: a grading with points only, items, departures, usage, model }. Tried twice, the second time by
// `standIn`; throws when there is still nothing to compare. No setting such as effort is sent: what one model takes, another refuses.
export async function markAnswer({ rules, language = 'English', content, parts, model, standIn = model, apiKey, baseUrl, fetchImpl }) {
  // thinking counts towards max_tokens
  const body = { max_tokens: 16000, system: cachedSystem(systemOf(rules, language)), tools: [MARKS_TOOL], messages: [{ role: 'user', content }] }
  let why = ''
  for (const asked of [model, standIn]) {
    const r = await callTool({ body: { ...body, model: asked }, toolName: 'submit_marks', apiKey, baseUrl, fetchImpl }).catch((e) => ({ err: String(e?.message || e) }))
    const items = (Array.isArray(r.tool?.input?.items) ? r.tool.input.items : []).filter((i) => i && typeof i === 'object')
    // a part that no item speaks of was not marked at all: that is no 0
    if (items.length && r.data?.stop_reason !== 'max_tokens' && (parts || []).every((p) => !Number(p.maxPoints) || items.some((i) => label(i.part) === label(p.label)))) {
      const raw = { points: points(items), criteria: items, issues: [], ...(parts ? { parts: parts.map((p) => ({ label: p.label, points: points(items.filter((i) => label(i.part) === label(p.label))) })) } : {}) }
      return { raw, items, departures: r.tool.input.departures, usage: r.data.usage || null, model: r.data.model || asked }
    }
    why = r.err || 'no marks'
  }
  throw new Error(why)
}

// a difference in one part counts, also when the sums are the same
export const agree = (a, b) => a.points === b.points && (a.parts || []).every((p, i) => p.points === b.parts?.[i]?.points)

const totals = (g) => `${g.points}/${g.max_points}${g.parts?.length ? ` (${g.parts.map((p) => `${p.label}) ${p.points}/${p.max_points}`).join(', ')})` : ''}`
const table = (g, rows) => `${totals(g)}\n${rows.map((r) => `- ${r}`).join('\n')}`
const short = (v, n = 500) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

// What the third grading gets beside the answer. The lower one always stands first, so the order says nothing of who
// wrote which.
// rulings: compareDepartures, what is decided about the guidelines already.
export function settleText(first, second, items, rulings) {
  const a = { g: first, rows: [...(first.criteria || []).map((c) => `${short(c.criterion, 200)}: ${c.awarded}/${c.possible}. ${short(c.comment)}`), ...(first.issues || []).map((i) => `fault: ${short(i.step, 200)}: ${short(i.explanation)}`)] }
  const b = { g: second, rows: items.map((i) => `${label(i.part) ? `${label(i.part)}) ` : ''}${short(i.criterion, 200)}: ${i.awarded}/${i.possible}. evidence: ${short(i.evidence, 300) || 'none'}${i.ground ? `. lost (${i.ground}): ${short(i.basis)}` : ''}`) }
  const [low, high] = first.points <= second.points ? [a, b] : [b, a]
  return `\n\nTWO GRADERS marked this answer separately and do not agree on everything.
GRADER ONE: ${table(low.g, low.rows)}

GRADER TWO: ${table(high.g, high.rows)}

Settle it. Go through every point where they differ and look at the answer itself: a point stands only when you can show the place in the answer that earns it, and a loss stands only when you can name the wrong step, the item of the guidelines, the words of the question, or why the solution does not hold without it. Both can be wrong. Never take the mean, and never side with one because it is higher, lower or better worded. If it is still open whether the answer shows something, it does not count. Then submit the whole grading as your own, and do not mention the two graders anywhere in it.${rulingText(rulings)}`
}

const KEYS = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens']
export function sumUsage(list) {
  const all = list.filter(Boolean)
  return all.length ? Object.fromEntries(KEYS.map((k) => [k, all.reduce((a, u) => a + (Number(u[k]) || 0), 0)])) : null
}
