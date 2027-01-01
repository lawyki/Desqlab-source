// The lobbies' formulas are drawn at build time, one picture each in FOLDER: the container that draws the others sleeps
// and takes seconds to wake.
export const FOLDER = 'formula-svg'

// every formula in the built lobby data: the pictures in its HTML and the $…$ in its plain texts
export function formulasIn(data) {
  const out = new Set()
  const walk = (v) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(/\/math\.svg\?latex=([^"&\s]+)/g)) {
        try {
          out.add(decodeURIComponent(m[1]))
        } catch {} // not an address the page could ask for either
      }
      for (const m of v.matchAll(/\$([^$]+)\$/g)) if (!m[1].includes('<')) out.add(m[1])
    } else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(data)
  return out
}

// the name of a formula's file: a hash of its LaTeX
export async function formulaFile(latex) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(latex)))
  return `${FOLDER}/${[...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')}.svg`
}
