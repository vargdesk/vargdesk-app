const CACHE_NAME = "vargdesk-shell-v13";
const SHELL_ASSETS = [
    "./",
    "./index.html",
    "./style.css?v=24",
    "./app.js?v=30",
    "./nanotransition.js",
    "./logo.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => Promise.allSettled(SHELL_ASSETS.map((asset) => cache.add(asset))))
            .catch(() => { })
    );
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/")) return;
    if (url.searchParams.has("vdp")) return;

    if (req.mode === "navigate" || url.pathname.endsWith(".html")) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => { });
                    return res;
                })
                .catch(async () => (await caches.match(req)) || (await caches.match("./index.html")) || Response.error())
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((cached) => {
            const net = fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => { });
                    }
                    return res;
                })
                .catch(async () => {
                    if (cached) return cached;
                    if (req.destination === "image") {
                        const logo = await caches.match("./logo.png");
                        if (logo) return logo;
                    }
                    return Response.error();
                });
            return cached || net;
        })
    );
});