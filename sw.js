const CACHE_NAME = "step-quiz-kr-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./icon.svg",
  "./questions.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          APP_SHELL.map((url) =>
            cache
              .add(new Request(url, { cache: "no-cache" }))
              .catch(() => cache.add(url))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  let networkResponse = null;

  try {
    const networkRequest = new Request(request.url, { cache: "no-cache" });
    networkResponse = await fetch(networkRequest);
    if (networkResponse && networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
      return networkResponse;
    }
    if (networkResponse && networkResponse.status < 500) {
      return networkResponse;
    }
  } catch (_) {
    // 오프라인 또는 네트워크 연결이 불안정할 때만 캐시를 사용합니다.
  }

  const cached =
    (await cache.match(request)) ||
    (await cache.match(request, { ignoreSearch: true }));
  if (cached) {
    return cached;
  }

  if (request.mode === "navigate") {
    const shellFallback =
      (await cache.match("./index.html")) || (await cache.match("./"));
    if (shellFallback) {
      return shellFallback;
    }
  }

  if (networkResponse) {
    return networkResponse;
  }

  return Response.error();
}
