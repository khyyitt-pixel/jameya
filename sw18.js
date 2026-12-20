var CACHE = 'jameya-v18';
var SHELL = ['./', 'index.html', 'app18.js', 'style13.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (event) {
    event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
    event.waitUntil(caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
    if (event.request.method !== 'GET') return;
    var url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;

    /* The page itself always comes from the network when it can, so a new
       version shows up on the first open instead of after two reloads. */
    if (event.request.mode === 'navigate' || event.request.destination === 'document') {
        event.respondWith(fetch(event.request).then(function (response) {
            var copy = response.clone();
            caches.open(CACHE).then(function (cache) { cache.put('index.html', copy); });
            return response;
        }).catch(function () { return caches.match('index.html'); }));
        return;
    }

    event.respondWith(caches.open(CACHE).then(function (cache) {
        return cache.match(event.request).then(function (hit) {
            var network = fetch(event.request).then(function (response) {
                if (response && response.status === 200) cache.put(event.request, response.clone());
                return response;
            }).catch(function () { return hit; });
            return hit || network;
        });
    }));
});
