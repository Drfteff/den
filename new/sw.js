// «День»: работает без интернета — показывает последнее, что успело загрузиться.
const CACHE = "den-53f8b187135e";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("den-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// сначала сеть (свежие данные), нет сети за 6 секунд — то, что сохранено
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const key = u.origin + u.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await Promise.race([
        fetch(e.request, {cache: "no-store"}),
        new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 6000)),
      ]);
      if (r.ok) cache.put(key, r.clone());
      return r;
    } catch (err) {
      const hit = await cache.match(key) || (u.pathname.endsWith("/") && await cache.match(u.origin + u.pathname + "index.html"));
      if (hit) return hit;
      throw err;
    }
  })());
});

// пуш с Mac: напоминание о деле, «Вышел?», сообщение от Claude
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = {body: e.data ? e.data.text() : ""}; }
  e.waitUntil(self.registration.showNotification(d.title || "День", {
    body: d.body || "", tag: d.tag || "den", renotify: true, icon: "icon-180.png", badge: "icon-180.png",
    data: {tab: d.tab || "today", url: d.url || ""}}));
});

// нажал на пуш — открыть «День» на нужной вкладке (уже открыт — переключить и обновить)
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const tab = (e.notification.data && e.notification.data.tab) || "today";
  const url = e.notification.data && e.notification.data.url;   // «Claude ждёт» — сразу в чат (10.12)
  if (url && /^https:\/\/claude\.ai\//.test(url)) return e.waitUntil(self.clients.openWindow(url));
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    for (const c of cs) {
      if ("focus" in c) { c.postMessage({go: tab}); return c.focus(); }
    }
    return self.clients.openWindow("./?tab=" + tab);
  })());
});
