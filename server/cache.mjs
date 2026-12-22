// Prompt caching for the Claude calls (grading, extract, typeset, topics, translate, Lean). The system prompt (and,
// before it, the tools) is the same for many requests, so it is sent as one text block with a cache breakpoint:
// the first request writes it, later ones within about five minutes read it at a fraction of the input price and
// start answering sooner. The text the model reads is exactly the same as before, so answers and grades don't
// change. A prefix under the model's minimum (512 tokens on current models) simply isn't cached; no error.
export const cachedSystem = (text) => [{ type: 'text', text: String(text), cache_control: { type: 'ephemeral' } }]

// the plain text of a system field, whether a string or text blocks (for tests and mocks)
export const systemText = (system) => (Array.isArray(system) ? system.map((b) => b?.text || '').join('') : String(system || ''))
