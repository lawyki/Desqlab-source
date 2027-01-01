// One Messages-API call that should end in a call to `toolName`. The tool is never forced: current models refuse a forced
// tool_choice with a 400. The caller's prompt names the tool, and a reply without a usable call is asked for once more.
const UNUSABLE = new Set(['refusal', 'schema_enforcement_failed']) // what such a reply holds is never used

// fits(input): whether the call holds what the caller can't do without. -> { ok, status, data, err, tool (or null) }
export async function callTool({ body, toolName, apiKey, baseUrl, fetchImpl = fetch, fits = () => true }) {
  const post = async () => {
    try {
      const res = await fetchImpl(`${baseUrl || 'https://api.anthropic.com'}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ ...body, tool_choice: { type: 'auto' } }),
      })
      const data = await res.json().catch(() => ({}))
      return { ok: res.ok, status: res.status, data, err: data?.error?.message || '' }
    } catch (e) {
      return { ok: false, status: 0, data: {}, err: String(e?.message || e) }
    }
  }
  const find = (r) => (r.ok && !UNUSABLE.has(r.data.stop_reason) && (r.data.content || []).find((b) => b.type === 'tool_use' && b.name === toolName && b.input && fits(b.input))) || null
  let r = await post()
  let tool = find(r)
  if (r.ok && !tool && r.data.stop_reason !== 'max_tokens') {
    r = await post()
    tool = find(r)
  }
  return { ...r, tool }
}

// The error for a call that Claude did not answer: a sentence for the page, and what the API said for the log only.
export const BUSY = (status) => !status || status === 429 || status >= 500
export function callFailed(r, message) {
  console.error(`Claude API ${r.status || 'not reached'}: ${r.err || 'no message'}`)
  return Object.assign(new Error(message), { status: BUSY(r.status) ? 503 : 502, api: r.status })
}
