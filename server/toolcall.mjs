// One Messages-API call that should end in a call to `toolName`. It first forces the tool; models that refuse a forced
// tool_choice (reasoning models, or a model with thinking on) get tool_choice auto instead, with the system prompt
// already telling them to answer by calling the tool. If the answer then has no tool call, it asks once more.
// Models seen refusing a forced tool_choice (Opus 5.5, Fable 5.x and others return a 400 for it): later calls go
// straight to tool_choice auto, instead of spending one refused request each time. Per Worker instance; harmless
// when empty, the first call simply finds out again.
export const forcedRefused = new Set()
const refusesForced = (r) => !r.ok && /tool_choice|thinking/i.test(r.err)

export async function callTool({ body, toolName, apiKey, baseUrl, fetchImpl = fetch }) {
  const url = `${baseUrl || 'https://api.anthropic.com'}/v1/messages`
  const post = async (tool_choice) => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ ...body, tool_choice }),
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, status: res.status, data, err: data?.error?.message || '' }
  }
  const find = (r) => (r.data.content || []).find((b) => b.type === 'tool_use' && b.name === toolName)
  let r = forcedRefused.has(body.model) ? await post({ type: 'auto' }) : await post({ type: 'tool', name: toolName })
  if (refusesForced(r) && !forcedRefused.has(body.model)) {
    forcedRefused.add(body.model)
    r = await post({ type: 'auto' })
  }
  if (r.ok && !find(r) && r.data.stop_reason !== 'max_tokens') r = await post({ type: 'auto' })
  return { ...r, tool: r.ok ? find(r) : null }
}
