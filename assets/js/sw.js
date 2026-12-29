/* CodeCal Service Worker — 静态资源缓存与离线降级 */
importScripts('pwa-core.js');

var CACHE_NAME = CodeCalPwaCore.CACHE_NAME;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.allSettled(CodeCalPwaCore.APP_SHELL.map(function (path) {
        return cache.add(new Request(new URL(path, self.registration.scope), { cache: 'reload' }));
      }));
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        var stale = CodeCalPwaCore.pruneCaches(keys, CodeCalPwaCore.CACHE_PREFIX, CACHE_NAME);
        return Promise.all(stale.map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function cacheFirst(event) {
  var request = event.request;
  return caches.match(request).then(function (cached) {
    var revalidate = fetch(request)
      .then(function (response) {
        if (response && (response.ok || response.type === 'opaque')) {
          return caches.open(CACHE_NAME).then(function (cache) {
            return cache.put(request, response.clone());
          });
        }
        return undefined;
      })
      .catch(function () { return undefined; });
    event.waitUntil(revalidate);
    if (cached) return cached;
    return revalidate.then(function () {
      return caches.match(request).then(function (response) {
        return response || new Response('', { status: 503, statusText: 'Offline' });
      });
    });
  });
}

function networkFirst(event) {
  var request = event.request;
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
          return cache.put(request, response.clone());
        })
      );
    }
    return response;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      if (request.mode === 'navigate') {
        return caches.match(new URL('index.html', self.registration.scope));
      }
      return new Response('', { status: 503, statusText: 'Offline' });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (!CodeCalPwaCore.isCacheable(request, self.location.origin)) return;
  var strategy = CodeCalPwaCore.strategyFor(request, self.location.origin);
  if (strategy === 'cache-first') {
    event.respondWith(cacheFirst(event));
  } else if (strategy === 'network-first') {
    event.respondWith(networkFirst(event));
  }
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
