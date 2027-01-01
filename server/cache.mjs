// Prompt caching: the system prompt (and the tools before it) goes out as one block with a cache breakpoint, so later
// requests within about five minutes read it cheaper and faster. The model reads the same text. A prompt under the
// model's minimum is simply not cached.
export const cachedSystem = (text) => [{ type: 'text', text: String(text), cache_control: { type: 'ephemeral' } }]

// the plain text of a system field, whether a string or text blocks (for tests and mocks)
export const systemText = (system) => (Array.isArray(system) ? system.map((b) => b?.text || '').join('') : String(system || ''))
