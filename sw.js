// اسم التخزين المؤقت لتحديثات التطبيق
const CACHE_NAME = 'library-cache-v2';

// الملفات التي ترغب في حفظها لتعمل بسرعة
const assetsToCache = [
  './',
  './index.html',
  './script.js'
];

// 1. حدث التثبيت (Install)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(assetsToCache);
    })
  );
  self.skipWaiting();
});

// 2. حدث الجلب (Fetch) لتقديم الملفات بسرعة
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
