/**
 * ============================================================================
 * ⚙️ HIDRASI DATA CONFIG.JS & PERSONALISASI NAMA TAMU (?to=)
 * ============================================================================
 */

import { escapeHTML } from './security.js';

function sanitizeUrl(rawUrl, { allowRelative = true, allowMailTel = false } = {}) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    const blockedScheme = /^(?:javascript|vbscript|data):/i;
    if (blockedScheme.test(trimmed)) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
        const allowed = allowMailTel ? /^(?:https?|mailto|tel):/i : /^https?:/i;
        return allowed.test(trimmed) ? trimmed : '';
    }
    return allowRelative ? trimmed : '';
}

function resolveConfigPath(cfg, pathStr) {
    const keyPath = pathStr.split('.');
    let val = cfg;
    for (const key of keyPath) {
        if (val && typeof val === 'object' && key in val) {
            val = val[key];
        } else {
            return null;
        }
    }
    return val;
}

/**
 * Memetakan seluruh nilai WEDDING_CONFIG (config.js) ke DOM, metadata, dan komponen dinamis.
 */
export function applyWeddingConfig() {
    const cfg = typeof WEDDING_CONFIG !== 'undefined' ? WEDDING_CONFIG : null;
    if (!cfg) return;

    // 0. Sinkronkan Judul Dokumen, Meta Deskripsi & Open Graph
    if (cfg.couple?.shortName) {
        document.title = `Undangan Pawiwahan | ${cfg.couple.shortName}`;
        const metaOgTitle = document.querySelector('meta[property="og:title"]');
        if (metaOgTitle) metaOgTitle.setAttribute('content', `Undangan Pawiwahan | ${cfg.couple.shortName}`);
        const metaTwTitle = document.querySelector('meta[name="twitter:title"]');
        if (metaTwTitle) metaTwTitle.setAttribute('content', `Undangan Pawiwahan | ${cfg.couple.shortName}`);
        const metaSiteName = document.querySelector('meta[property="og:site_name"]');
        if (metaSiteName) metaSiteName.setAttribute('content', `Undangan Pawiwahan ${cfg.couple.shortName}`);
        const metaAuthor = document.querySelector('meta[name="author"]');
        if (metaAuthor) metaAuthor.setAttribute('content', cfg.couple.shortName);
    }

    const coupleFullName = cfg.couple?.fullName || (cfg.mempelai?.groom?.fullName && cfg.mempelai?.bride?.fullName ? `${cfg.mempelai.groom.fullName} & ${cfg.mempelai.bride.fullName}` : '');
    if (coupleFullName) {
        const descContent = `Undangan Pernikahan Digital ${coupleFullName}. Mohon doa restu dan kehadiran Bapak/Ibu/Saudara/i pada hari bahagia kami.`;
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute('content', descContent);
        const metaOgDesc = document.querySelector('meta[property="og:description"]');
        if (metaOgDesc) metaOgDesc.setAttribute('content', descContent);
        const metaTwDesc = document.querySelector('meta[name="twitter:description"]');
        if (metaTwDesc) metaTwDesc.setAttribute('content', descContent);
    }

    // 1. Teks sederhana [data-bind]
    document.querySelectorAll('[data-bind]').forEach(el => {
        const val = resolveConfigPath(cfg, el.getAttribute('data-bind'));
        if (val !== null && val !== undefined) {
            el.textContent = val;
        }
    });

    // 2. Atribut gambar/media [data-bind-src] dengan dukungan skeleton
    document.querySelectorAll('[data-bind-src]').forEach(el => {
        const val = resolveConfigPath(cfg, el.getAttribute('data-bind-src'));
        if (!val) return;

        if (el.tagName.toLowerCase() === 'img') {
            const onImageLoad = () => {
                el.classList.add('loaded');
                const coverBg = el.closest('.cover-bg');
                if (coverBg && (el.classList.contains('img-1') || !coverBg.querySelector('.img-1'))) {
                    coverBg.classList.remove('skeleton');
                }
                const mempelaiWrapper = el.closest('.mempelai-img-wrapper');
                if (mempelaiWrapper) mempelaiWrapper.classList.remove('skeleton');
            };

            el._onRetryExhausted = () => {
                const coverBg = el.closest('.cover-bg');
                if (coverBg && el.classList.contains('img-1')) coverBg.classList.remove('skeleton');
                const mempelaiWrapper = el.closest('.mempelai-img-wrapper');
                if (mempelaiWrapper) {
                    mempelaiWrapper.classList.remove('skeleton');
                    el.classList.add('loaded');
                }
            };

            el.addEventListener('load', onImageLoad, { once: true });

            if (el.getAttribute('src') !== val) {
                const mempelaiWrapper = el.closest('.mempelai-img-wrapper');
                if (mempelaiWrapper) mempelaiWrapper.classList.add('skeleton');
                el.classList.remove('loaded');
                el.src = val;
            }

            if (el.complete && el.naturalWidth > 0) {
                onImageLoad();
            }
        } else if (el.getAttribute('src') !== val) {
            el.src = val;
        }
    });

    // 2b. Status loading skeleton foto profil mempelai (hanya jika tidak di-handle [data-bind-src])
    document.querySelectorAll('.mempelai-img').forEach(img => {
        if (img.hasAttribute('data-bind-src')) return;
        const wrapper = img.closest('.mempelai-img-wrapper');
        if (!wrapper) return;

        const onDone = () => {
            img.classList.add('loaded');
            wrapper.classList.remove('skeleton');
        };

        img._onRetryExhausted = onDone;

        if (img.complete && img.naturalWidth > 0) {
            onDone();
        } else {
            img.addEventListener('load', onDone, { once: true });
        }
    });

    // 3. Alt teks [data-bind-alt]
    document.querySelectorAll('[data-bind-alt]').forEach(el => {
        const val = resolveConfigPath(cfg, el.getAttribute('data-bind-alt'));
        if (val) el.alt = val;
    });

    // 4. Tautan [data-bind-href]
    document.querySelectorAll('[data-bind-href]').forEach(el => {
        const val = resolveConfigPath(cfg, el.getAttribute('data-bind-href'));
        const safeHref = sanitizeUrl(val, { allowRelative: true, allowMailTel: true });
        if (safeHref) el.href = safeHref;
    });

    // 5. Render Dinamis Kartu Rekening Bank
    const bankContainer = document.querySelector('.bank-card-container-stacked');
    if (bankContainer && Array.isArray(cfg.gifts?.bankAccounts) && cfg.gifts.bankAccounts.length > 0) {
        bankContainer.innerHTML = cfg.gifts.bankAccounts.map(b => `
            <div class="bank-card">
                <div class="bank-logo">${escapeHTML(b.bank || '')}</div>
                <div class="bank-details-flex-wrapper">
                    <div class="bank-number-display">
                        <div class="bank-number">${escapeHTML(b.number || '')}</div>
                    </div>
                    <div class="bank-name">${escapeHTML(b.holder || '')}</div>
                    <button class="btn-copy" data-copy="${escapeHTML(b.number || '')}" aria-label="Salin nomor rekening ${escapeHTML(b.bank || '')}">
                        <i class="bi bi-copy" aria-hidden="true"></i> Salin Nomor
                    </button>
                </div>
            </div>
        `).join('');
    }

    // 6. Render Dinamis Kartu Rangkaian Acara
    const eventGrid = document.querySelector('.event-grid');
    if (eventGrid && Array.isArray(cfg.events?.list) && cfg.events.list.length > 0) {
        eventGrid.innerHTML = cfg.events.list.map((ev, idx) => {
            const cal = ev.calendar || {};
            const eventTitle = ev.title || 'Acara Pernikahan';
            const calTitle = cal.title || eventTitle;
            const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(calTitle)}&dates=${encodeURIComponent(cal.dates || '')}&details=${encodeURIComponent(cal.details || '')}&location=${encodeURIComponent(cal.location || ev.address || '')}`;
            const delay = (idx + 1) * 200;
            return `
                <div class="event-card" data-aos="fade-up" data-aos-delay="${delay}">
                    <div class="event-arch">
                        <i class="bi ${escapeHTML(ev.icon || 'bi-calendar-event')} event-icon-top" aria-hidden="true"></i>
                        <h3 class="cinzel-font">${escapeHTML(eventTitle)}</h3>
                        <div class="event-info">
                            <div class="info-item">
                                <p>${escapeHTML(ev.dayDate || '')}</p>
                            </div>
                            <div class="info-item">
                                <p>${escapeHTML(ev.time || '')}</p>
                            </div>
                            <div class="info-item">
                                <p><span>Bertempat di</span><br>${escapeHTML(ev.address || '')}</p>
                            </div>
                        </div>
                        <div class="event-buttons">
                            <a href="${calUrl}" target="_blank" rel="noopener noreferrer" class="btn-event" aria-label="Simpan Jadwal ${escapeHTML(eventTitle)} ke Kalender">
                                <i class="bi bi-calendar-plus" aria-hidden="true"></i> Simpan Kalender
                            </a>
                            <a href="${escapeHTML(sanitizeUrl(ev.mapsUrl) || '#')}" target="_blank" rel="noopener noreferrer" class="btn-event outline" aria-label="Lihat Lokasi ${escapeHTML(eventTitle)} di Google Maps">
                                <i class="bi bi-geo-alt-fill" aria-hidden="true"></i> Lihat Lokasi
                            </a>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // 7. Render Dinamis Galeri Foto Momen Bahagia
    const galleryGrid = document.querySelector('#gallery .gallery-grid');
    const gallerySection = document.getElementById('gallery');
    if (galleryGrid && Array.isArray(cfg.gallery)) {
        if (cfg.gallery.length === 0) {
            galleryGrid.replaceChildren();
            if (gallerySection) gallerySection.style.display = 'none';
        } else {
            if (gallerySection) gallerySection.style.display = '';
            const fragment = document.createDocumentFragment();
            cfg.gallery.forEach((entry, idx) => {
                const isString = typeof entry === 'string';
                const rawSrc = isString ? entry : entry?.src;
                if (!rawSrc || typeof rawSrc !== 'string') return;
                const trimmedSrc = sanitizeUrl(rawSrc, { allowRelative: true, allowMailTel: false });
                if (!trimmedSrc) return;

                const orientation = (!isString && entry?.orientation === 'landscape') ? 'landscape' : 'portrait';
                const extraClasses = (!isString && typeof entry?.extraClass === 'string')
                    ? entry.extraClass.split(/\s+/).map(c => c.replace(/[^a-zA-Z0-9_-]/g, '')).filter(Boolean)
                    : [];

                const itemEl = document.createElement('div');
                itemEl.className = 'gallery-item';
                itemEl.classList.add(orientation, ...extraClasses, 'skeleton');
                itemEl.setAttribute('data-aos', 'zoom-in');

                const imgEl = document.createElement('img');
                imgEl.src = trimmedSrc;
                imgEl.alt = (!isString && entry?.alt) ? String(entry.alt) : `Foto Galeri ${idx + 1}`;
                imgEl.loading = 'lazy';
                imgEl.decoding = 'async';

                itemEl.appendChild(imgEl);
                fragment.appendChild(itemEl);
            });

            if (fragment.childElementCount > 0) {
                galleryGrid.replaceChildren(fragment);
            } else {
                galleryGrid.replaceChildren();
                if (gallerySection) gallerySection.style.display = 'none';
            }
        }
    }
}

/**
 * Mengecilkan ukuran font nama tamu secara otomatis apabila terlalu panjang.
 */
export function adjustGuestNameSize() {
    const guestNameElement = document.getElementById('guest-name');
    if (!guestNameElement) return;
    const text = guestNameElement.textContent ? guestNameElement.textContent.trim() : '';
    const len = text.length;
    if (len > 35) {
        guestNameElement.style.fontSize = "1.1rem";
    } else if (len > 24) {
        guestNameElement.style.fontSize = "1.3rem";
    } else {
        guestNameElement.style.fontSize = "";
    }
}

/**
 * Memperbarui nama tamu pada sampul berdasarkan query parameter ?to= (URLSearchParams).
 */
export function updateGuestNameFromUrl() {
    const guestNameElement = document.getElementById('guest-name');
    if (!guestNameElement) return;

    let rawGuestParam = null;
    const hash = window.location.hash || '';
    const hashQIdx = hash.indexOf('?');
    if (hashQIdx !== -1) {
        const hashParams = new URLSearchParams(hash.slice(hashQIdx + 1));
        if (hashParams.has('to')) {
            rawGuestParam = hashParams.get('to');
        }
    }

    if (!rawGuestParam) {
        const urlParams = new URLSearchParams(window.location.search);
        rawGuestParam = urlParams.get('to');
    }

    const guestParam = rawGuestParam ? rawGuestParam.replace(/\/+$/, '').trim() : '';
    const targetText = (guestParam && guestParam !== "") ? guestParam : "Tamu Undangan";

    guestNameElement.textContent = targetText;
    adjustGuestNameSize();
}
