// Shared by the Worker (through cloud/guard.mjs) and the local server. It lives here because the container's image
// holds only the folders the Dockerfile copies (server/, checker/, public/): the server must not import from cloud/.

// A request that changes something and was sent by a page of another site. Browsers say where such a request comes
// from (Origin, Sec-Fetch-Site); scripts and backups (Apps Script, extras/sync-from-cloud.js) send neither and pass.
export function crossSiteWrite(request, host = new URL(request.url).host) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return false
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      return new URL(origin).host !== host
    } catch {
      return true // "null": a sandboxed frame or a file
    }
  }
  return request.headers.get('sec-fetch-site') === 'cross-site'
}
