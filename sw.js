// меняй номер, когда заменяешь audio.mp3 или cover.png
const CACHE = 'dawn-v1';
const FONTS = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&display=swap';

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(['./', 'cover.png']);
  await cache.add('audio.mp3').catch(() => {});
  try {
    const css = await fetch(FONTS);
    const text = await css.clone().text();
    await cache.put(FONTS, css);
    await cache.addAll([...text.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]));
  } catch (err) {}
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('dawn-') && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));

// плеер просит запись кусками, из кэша отдаём так же
async function sound(request) {
  const saved = await caches.match(request.url, { ignoreSearch: true });
  if (!saved) return fetch(request);
  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  if (!range) return saved;
  const blob = await saved.blob();
  let start = Number(range[1]), end = range[2] ? Number(range[2]) : blob.size - 1;
  if (!range[1]) { start = blob.size - Number(range[2]); end = blob.size - 1; }
  end = Math.min(end, blob.size - 1);
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Accept-Ranges': 'bytes'
    }
  });
}

// страница: сначала сеть, чтобы правки приходили сразу
async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put('./', fresh.clone());
    return fresh;
  } catch (err) {
    return (await cache.match('./')) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (new URL(request.url).pathname.endsWith('/audio.mp3')) e.respondWith(sound(request));
  else if (request.mode === 'navigate') e.respondWith(page(request));
  else e.respondWith(caches.match(request).then(hit => hit || fetch(request)));
});
