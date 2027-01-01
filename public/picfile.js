// A picture in an answer is <img src="/images/<name>#320x240">: the stored file (cloud/worker.js) and, after the #, the size
// it is shown at, which no request carries. A visitor's is a data: URL with the same ending. No DOM: the servers and the
// grader read this too.
export const PICTURE_NAME = /^[a-f0-9]{16}\.(?:png|jpg|gif|webp)$/
const SIZE = /#(\d{1,4})x(\d{1,4})$/
const PICTURE = /^(?:data:image\/(?:png|jpe?g|gif|webp);base64,|(?:.*\/)?images\/[A-Za-z0-9._-]+(?:#\d{1,4}x\d{1,4})?$)/i
export const PICTURE_TAG = /<img\b[^>]*\bsrc="(?:data:image\/(?:png|jpe?g|gif|webp);base64,|(?:[^"?]*\/)?images\/[A-Za-z0-9._-]+(?:#\d{1,4}x\d{1,4})?")/i

export const isPicture = (src) => PICTURE.test(String(src || ''))
export const plainSrc = (src) => String(src || '').replace(SIZE, '')
export const nameOfPicture = (src) => plainSrc(src).match(/(?:^|\/)images\/([A-Za-z0-9._-]+)$/)?.[1] || null
// the size it is shown at where there is room: [w, h], null when none is written
export function sizeOfPicture(src) {
  const m = String(src || '').match(SIZE)
  return m && Number(m[1]) && Number(m[2]) ? [Number(m[1]), Number(m[2])] : null
}
export const withSize = (src, w, h) => `${plainSrc(src)}#${Math.max(1, Math.min(9999, Math.round(w)))}x${Math.max(1, Math.min(9999, Math.round(h)))}`
// w and h made smaller, never larger, until they are inside the box
export function fitInto([w, h], [mw, mh]) {
  const k = Math.min(1, mw / w, mh / h)
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]
}

// What the first bytes say a file is, whatever its name or the sender claims (null: no picture that Desq takes)
export function typeOfBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0)
  const is = (at, ...want) => want.every((v, i) => b[at + i] === v)
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (is(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (is(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  return null
}
