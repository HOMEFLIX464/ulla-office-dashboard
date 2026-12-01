/* 울라 오피스 — 오프라인 실행용 서비스 워커
   2026-12-01: 브라우저/서비스 워커 캐시 전면 무효화(v3).
   activate 단계에서 이전 버전 캐시를 모두 삭제하고, 문서는 캐시를 쓰지 않고
   항상 네트워크에서 새로 받는다. */
const VERSION = "202612011237";
const C = "ulla-office-v3-" + VERSION;
const ASSETS = [
  "./",
  "manifest.json",
  "assets/ulla-office-hero.jpg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png"
];

/* 설치: 기다리지 않고 바로 새 워커로 전환 */
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(C).then((c) =>
      Promise.all(
        ASSETS.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {}))
      )
    )
  );
});

/* 활성화: 현재 이름이 아닌 캐시는 전부 즉시 삭제 */
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== C).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.disable(); } catch (_) {}
      }
      await self.clients.claim();
    })()
  );
});

/* 페이지에서 전환 요청이 오면 즉시 대기 해제 */
self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

const isDoc = (req) =>
  req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;

  /* 문서·manifest 는 캐시를 절대 쓰지 않고 네트워크에서 새로 받는다.
     성공본은 오프라인 대비로만 저장하고, 온라인일 때는 캐시에서 꺼내지 않는다. */
  if (isDoc(req) || url.pathname.endsWith("/manifest.json")) {
    e.respondWith(
      (async () => {
        try {
          const res = await fetch(req, { cache: "no-store" });
          const copy = res.clone();
          caches.open(C).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        } catch (_) {
          const hit = await caches.match(req, { ignoreSearch: true });
          return hit || (await caches.match("index.html")) || Response.error();
        }
      })()
    );
    return;
  }

  /* 정적 자산은 캐시 우선(대신 재배포 때 C 이름이 바뀌므로 옛 자산은 남지 않는다) */
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(C).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
    )
  );
});
