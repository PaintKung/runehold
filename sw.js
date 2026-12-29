// Keeps the game on the device, so the app installed from the website opens offline.
// build.mjs puts the build's own name in place of the name below: a new build means a new
// cache, so the next visit online fetches the new game and drops the old one.
const CACHE = 'runehold-0.7.0.2-94dcadd527'
// The first ten signs of the game file's SHA-1 (build.mjs).
const STAMP = 'cdcc775853'
const SIZE = Number('28766071')
const REST = ['manifest.webmanifest', 'app-192.png', 'app-512.png', 'app-mask.png', 'icon-192.png']

// The game file of this very build. The browser and the website's own stores may still hold the
// game before it for ten minutes: kept under the new name it would never be replaced, and the
// update button would call it the newest. So what comes is checked against the stamp; first the
// copy the page itself has just loaded, then one asked for past every store, a few times over.
// Tells the page how much of it has come.
let told = 0
async function tell(share) {
  if (share < 1 && Date.now() - told < 120) return
  told = Date.now()
  const all = (await self.clients?.matchAll?.({ includeUncontrolled: true, type: 'window' }).catch(() => [])) || []
  for (const c of all) c.postMessage({ stored: share })
}
async function read(r) {
  if (!r.body?.getReader) return r.arrayBuffer()
  const parts = [],
    from = r.body.getReader()
  let n = 0
  for (;;) {
    const { done, value } = await from.read()
    if (done) break
    parts.push(value)
    n += value.length
    tell(Math.min(0.99, n / SIZE))
  }
  return new Blob(parts).arrayBuffer()
}
async function game() {
  for (let n = 0; n < 7; n++) {
    if (n > 1) await new Promise((r) => setTimeout(r, 2000 * n))
    try {
      const r = n ? await fetch('index.html?v=' + STAMP + '-' + n, { cache: 'reload' }) : await fetch('./')
      if (!r.ok) continue
      const data = await read(r),
        sum = new Uint8Array(await crypto.subtle.digest('SHA-1', data))
      if ([...sum].map((b) => b.toString(16).padStart(2, '0')).join('').startsWith(STAMP)) return data
    } catch (e) {}
  }
  // Nothing is stored; the browser tries again at a later visit.
  throw new Error('The website does not hand out this build yet')
}
self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const data = await game(),
        cache = await caches.open(CACHE),
        page = () => new Response(data, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      await cache.addAll(REST.map((f) => new Request(f, { cache: 'reload' })))
      await cache.put('./', page())
      await cache.put('index.html', page())
      await tell(1)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// The saved copy first (it is the whole game), the network for anything else.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)))
})
