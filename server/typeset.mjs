// Typeset with Claude: the task in semi-LaTeX -> a LaTeX body laid out for an A4 page (public/typeset.js has the
// prompt, the preamble and the checks). Shared by the Worker (cloud/worker.js) and the local server (server/index.js);
// the key stays on the server.
//
// compile(body) -> { ok, error, log, ... } is the caller's: the container's pdflatex around documentOf(body). When the first
// body does not compile, Claude gets the error once to fix it; a body that still fails is kept with its error, so
// it can be fixed by hand.
import { SYSTEM, userMessage, bodyFrom, checkBody, errorsOf, plainBody } from '../public/typeset.js'
import { cachedSystem } from './cache.mjs'
import { DEFAULT_MODEL } from './model.mjs'

export const TYPESET_MODEL = DEFAULT_MODEL

async function ask({ messages, apiKey, model, baseUrl, fetchImpl }) {
  const res = await fetchImpl(`${baseUrl || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 16000, system: cachedSystem(SYSTEM), messages }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(`Typesetting failed (${res.status}): ${data?.error?.message || 'API error'}`), { status: 502 })
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
  return { text, usage: data.usage || null, model: data.model || model }
}

// input: typesetInput()/cleanInput() from public/typeset.js. mock: no Claude, the plain layout.
// Returns { latex, model, usage, compiled } (compiled: what compile() returned for the final body).
export async function typesetTask({ input, apiKey, model, baseUrl, compile, mock = false, fetchImpl = fetch }) {
  if (mock) {
    const latex = plainBody(input)
    return { latex, model: 'plain layout (no AI)', usage: null, compiled: checkBody(latex) ? null : await compile(latex) }
  }
  if (!apiKey) throw Object.assign(new Error('No ANTHROPIC_API_KEY: typesetting is off.'), { status: 503 })
  const use = model || TYPESET_MODEL
  const messages = [{ role: 'user', content: userMessage(input) }]
  const first = await ask({ messages, apiKey, model: use, baseUrl, fetchImpl })
  let latex = bodyFrom(first.text)
  const usage = { ...(first.usage || {}) }
  let why = checkBody(latex)
  let compiled = why ? null : await compile(latex)
  if (why || (compiled && !compiled.ok && !compiled.unavailable)) {
    // one repair: the same conversation, with what went wrong
    const errors = why || errorsOf(compiled.log).map((e) => `${e.line ? `line ${e.line}: ` : ''}${e.message}`).join('\n') || compiled.error
    messages.push({ role: 'assistant', content: first.text }, { role: 'user', content: `That body does not compile:\n${errors}\nWrite the corrected body in full, with the same content and rules.` })
    const second = await ask({ messages, apiKey, model: use, baseUrl, fetchImpl })
    for (const k of ['input_tokens', 'output_tokens']) usage[k] = (usage[k] || 0) + (second.usage?.[k] || 0)
    const fixed = bodyFrom(second.text)
    const whyFixed = checkBody(fixed)
    if (!whyFixed) {
      latex = fixed
      why = null
      compiled = await compile(latex)
    }
  }
  if (why) latex = plainBody(input) // never hand back LaTeX that may not be compiled: the plain layout instead
  if (why) compiled = await compile(latex)
  return { latex, model: first.model, usage, compiled }
}
