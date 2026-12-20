/**
 * ============================================================================
 * 📶 PAWIWAHAN THEME 1 - SERVICE WORKER & SISTEM CACHING PWA
 * ============================================================================
 * Menyediakan ketahanan akses luring (offline), strategi caching bertingkat
 * cerdas (Network-First untuk kode dinamis, Cache-First untuk aset media),
 * serta pembersihan otomatis cache versi lama.
 *
 * @versi 10.0.0
 * @penulis WinandaDev
 * ============================================================================
 */

/* ==========================================================================
   01. DAFTAR ASET CACHE & KONFIGURASI
   ========================================================================== */
const CACHE_NAME = 'pawiwahan-v35';
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './config.js',
    './assets/icons/favicon.ico',
    './src/css/base.css',
    './src/css/cover.css',
    './src/css/couple-event.css',
    './src/css/gallery.css',
    './src/css/guestbook.css',
    './src/css/gift-footer.css',
    './src/css/overlays.css',
    './src/css/responsive.css',
    './src/js/main.js',
    './src/js/core/config-hydration.js',
    './src/js/core/firebase.js',
    './src/js/core/security.js',
    './src/js/core/sw-register.js',
    './src/js/core/time-sync.js',
    './src/js/ui/clipboard.js',
    './src/js/ui/image-retry.js',
    './src/js/ui/modal.js',
    './src/js/ui/toast.js',
    './src/js/features/cover-music.js',
    './src/js/features/gallery-lightbox.js',
    './src/js/features/guestbook/admin-auth.js',
    './src/js/features/guestbook/guestbook-actions.js',
    './src/js/features/guestbook/guestbook-api.js',
    './src/js/features/guestbook/guestbook-feed.js',
    './src/js/features/guestbook/guestbook-ui.js',
    './src/js/features/guestbook/text-utils.js'
];

/* ==========================================================================
   02. MANAJEMEN SIKLUS HIDUP SERVICE WORKER
   ========================================================================== */

/**
 * Event: Install
 * Menyimpan aset dasar ke dalam cache dan langsung mengaktifkan Service Worker.
 */
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
});

/**
 * Event: Activate
 * Membersihkan cache versi usang secara otomatis saat Service Worker baru aktif.
 */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cache) => {
                        if (cache !== CACHE_NAME) {
                            return caches.delete(cache);
                        }
                    })
                );
            })
            .then(() => self.clients.claim())
    );
});

/* ==========================================================================
   03. INTERSEPSI PERMINTAAN & ROUTER STRATEGI CACHE
   ========================================================================== */

self.addEventListener('fetch', (event) => {
    // 1. Abaikan permintaan non-GET dan skema non-HTTP (misal chrome-extension)
    if (event.request.method !== 'GET' || !event.request.url.startsWith('http')) return;

    // 2. Abaikan API eksternal, Firebase, Analytics, dan audio Range Requests (mencegah isu audio Safari/iOS)
    if (
        event.request.url.includes('googleapis.com') ||
        event.request.url.includes('firebaseio.com') ||
        event.request.url.includes('google-analytics.com') ||
        event.request.url.includes('googletagmanager.com') ||
        event.request.headers.get('range') ||
        event.request.url.match(/\.mp3(\?.*)?$/i)
    ) {
        return;
    }

    // 3. Strategi: Network-First untuk File Kode (HTML, CSS, JS) & Navigasi
    // Memastikan user selalu mendapatkan update UI terbaru, dengan fallback cache saat offline.
    if (event.request.url.match(/\.(html|css|js)(\?.*)?$/i) || event.request.mode === 'navigate') {
        const isDocument = event.request.mode === 'navigate' || Boolean(event.request.url.match(/\.html(\?.*)?$/i));
        event.respondWith(
            fetch(event.request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
                        const responseToCache = networkResponse.clone();
                        caches
                            .open(CACHE_NAME)
                            .then((cache) => {
                                // Normalisasi kunci cache dokumen navigasi/HTML agar tidak membengkak karena query ?to=...
                                // Sinkronkan ke './index.html' dan './' agar offline fallback selalu identik & segar
                                if (isDocument) {
                                    return Promise.all([
                                        cache.put('./index.html', responseToCache.clone()),
                                        cache.put('./', responseToCache)
                                    ]);
                                }
                                return cache.put(event.request, responseToCache);
                            })
                            .catch(() => {});
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cached = await caches.match(event.request, { ignoreSearch: true });
                    if (cached) return cached;
                    if (isDocument) {
                        return (
                            (await caches.match('./index.html')) ||
                            (await caches.match('./')) ||
                            new Response('Offline', { status: 503, statusText: 'Offline' })
                        );
                    }
                    return Response.error();
                })
        );
        return;
    }

    // 4. Strategi: Cache-First untuk Media Statis (WebP, JPG, PNG, SVG, Font WOFF/WOFF2, Favicon)
    // Mengoptimalkan LCP, rendering super cepat, dan menghemat kuota internet pengguna.
    const isRetryReq = /[?&]retry=/i.test(event.request.url);
    const fetchAndCacheMedia = () =>
        fetch(event.request)
            .then((response) => {
                if (
                    response &&
                    response.status === 200 &&
                    !response.redirected &&
                    event.request.url.match(/\.(webp|jpg|jpeg|png|svg|woff|woff2|ico)(\?.*)?$/i)
                ) {
                    const responseToCache = response.clone();
                    let cacheKey = event.request;
                    if (isRetryReq) {
                        try {
                            const cleanUrl = new URL(event.request.url);
                            cleanUrl.searchParams.delete('retry');
                            cleanUrl.searchParams.delete('t');
                            cacheKey = cleanUrl.toString();
                        } catch (e) {
                            cacheKey = null;
                        }
                    }
                    if (cacheKey) {
                        caches
                            .open(CACHE_NAME)
                            .then((cache) => cache.put(cacheKey, responseToCache))
                            .catch(() => {});
                    }
                }
                return response;
            })
            .catch(async () => {
                return (await caches.match(event.request, { ignoreSearch: true })) || Response.error();
            });

    event.respondWith(
        isRetryReq
            ? fetchAndCacheMedia()
            : caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
                  return cachedResponse || fetchAndCacheMedia();
              })
    );
});
