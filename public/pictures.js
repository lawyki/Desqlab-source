// Pictures a person brings: checked, made smaller and stored, for an answer (public/app.js) and for the paper of the two
// builders, where one draws on top of them. Each is drawn anew, so what a camera writes into a file (the place, the time,
// the phone) never leaves the computer.
import { picturesOfFigure } from './figure.js'
import { fitInto, nameOfPicture } from './picfile.js'

// Longest side in pixels. Handwriting stays readable, and reading one costs the grader about 2 500 tokens at most.
export const LONGEST = 1600
const BIGGEST = 40 * 1024 * 1024 // a file the browser is asked to open
const PNG_UP_TO = 900 * 1024 // a photo is far more as PNG, and then becomes a JPEG
export const MOST_AT_ONCE = 10

let save = null // (blob) -> its address: /images/<name>, or a data: URL for a visitor
let load = null // (name) -> the stored file as a blob
let signedIn = () => false
export function setup(hooks) {
  ;({ save, load, signedIn } = hooks)
}

export const picturesIn = (data) => [...(data?.files || [])].filter((f) => /^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name || ''))
export const bringsFiles = (data) => [...(data?.types || [])].includes('Files')

const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q))
// a file -> { blob, w, h } ready to store. Throws an Error with the sentence to show.
export async function prepare(file) {
  if (/^image\/svg/.test(file.type)) throw new Error('SVG drawings can’t be added. Save it as PNG first.')
  if (file.size > BIGGEST) throw new Error('This picture is too large (over 40 MB).')
  let bitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(/hei[cf]/i.test(file.type + file.name) ? 'This browser can’t open HEIC photos. Save it as JPEG first.' : 'This file can’t be opened as a picture. PNG, JPEG, WebP and GIF work.')
  }
  const [w, h] = fitInto([bitmap.width, bitmap.height], [LONGEST, LONGEST])
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  g.fillStyle = '#fff' // dark ink on nothing would be gone in the dark theme
  g.fillRect(0, 0, w, h)
  g.imageSmoothingQuality = 'high'
  g.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  let blob = file.type === 'image/jpeg' ? null : await toBlob(canvas, 'image/png')
  if (!blob || blob.size > PNG_UP_TO) {
    const jpeg = await toBlob(canvas, 'image/jpeg', 0.88)
    if (jpeg && (!blob || jpeg.size < blob.size)) blob = jpeg
  }
  if (!blob) throw new Error('This file can’t be opened as a picture. PNG, JPEG, WebP and GIF work.')
  return { blob, w, h }
}

// what is on its way into an answer: a grading waits for it
const going = new Set()
export const settled = () => Promise.allSettled([...going])
export function wait(work) {
  going.add(work)
  work.catch(() => {}).finally(() => going.delete(work))
  return work
}
// a file -> { src: its address, w, h }, for an answer
export function store(file) {
  return wait(prepare(file).then(async ({ blob, w, h }) => ({ src: await save(blob), blob, w, h })))
}

// ---------------------------------------------------------------- under a drawing
const blobs = new Map() // name -> blob, for as long as the page is open
const shown = new Map() // name -> blob: address
const keep = (name, blob) => {
  blobs.set(name, blob)
  if (!shown.has(name)) shown.set(name, URL.createObjectURL(blob))
  return shown.get(name)
}
export const mayLayer = () => signedIn()
// a file -> { src, address, w, h }: src goes into the figure's item, address shows it at once
export async function addPicture(file) {
  if (!mayLayer()) throw new Error('Sign in to draw on a picture. In the answer itself you can add one now.')
  const { src, blob, w, h } = await store(file)
  const name = nameOfPicture(src)
  if (!name) throw new Error('The picture could not be saved. Try again.')
  return { src: name, address: keep(name, blob), w, h }
}
async function blobOf(name) {
  if (!blobs.has(name)) keep(name, await load(name))
  return blobs.get(name)
}
// figure -> Map(src -> address) for render(): what can't be fetched is missing, and shows as an empty frame
export async function picturesOf(fig, { data = false } = {}) {
  const out = new Map()
  await Promise.all(picturesOfFigure(fig).map(async (name) => {
    try {
      const blob = await blobOf(name)
      out.set(name, data ? await dataUrl(blob) : shown.get(name))
    } catch {}
  }))
  return out
}
// the ones that are here already
export const picturesHere = (fig) => new Map(picturesOfFigure(fig).filter((n) => shown.has(n)).map((n) => [n, shown.get(n)]))
export const dataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
