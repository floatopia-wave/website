// Service worker for the Floatopia Staff app (scope: /staff).
// It never stores bookings or guest details: every request goes to the network as usual.
// Its only job is to show a friendly "you're offline" screen instead of the browser's error page.
const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline · Floatopia Staff</title><meta name="theme-color" content="#08233f"></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#08233f;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px">
<div><img src="/assets/app/icon-192.png" width="96" height="96" alt="" style="border-radius:20px">
<h1 style="font-size:22px;margin:20px 0 8px">No internet connection</h1>
<p style="opacity:.8;margin:0 0 24px">Bookings load once you're back online.</p>
<button onclick="location.reload()" style="background:#ffd43b;color:#08233f;border:0;border-radius:999px;padding:12px 24px;font-weight:700;font-size:16px">Try again</button></div></body></html>`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open("staff-shell-v1").then((c) => c.add("/assets/app/icon-192.png")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
  } else if (req.url.endsWith("/assets/app/icon-192.png")) {
    e.respondWith(fetch(req).catch(() => caches.match(req)));
  }
});
