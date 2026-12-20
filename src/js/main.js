/**
 * ============================================================================
 * ⚡ PAWIWAHAN THEME 1 - ENTRY POINT MODULAR (MAIN.JS)
 * ============================================================================
 * Mengorkestrasi seluruh modul inti, antarmuka pengguna, fitur undangan,
 * galeri Lightbox, Buku Tamu Cloud Firestore, dan Service Worker PWA.
 * ============================================================================
 */

import { initClientProtections } from './core/security.js';
import { applyWeddingConfig, updateGuestNameFromUrl } from './core/config-hydration.js';
import { initCountdown } from './core/time-sync.js';
import { registerServiceWorker } from './core/sw-register.js';
import { initClipboardCopy } from './ui/clipboard.js';
import { initCoverAndMusic } from './features/cover-music.js';
import { initGalleryAndLightbox } from './features/gallery-lightbox.js';
import { initAdminAuth } from './features/guestbook/admin-auth.js';
import { initGuestbookInteractionsUI } from './features/guestbook/guestbook-ui.js';
import { initGuestbookSystem } from './features/guestbook/guestbook-api.js';

initClientProtections();

if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
}
window.scrollTo(0, 0);

document.addEventListener('DOMContentLoaded', () => {
    applyWeddingConfig();
    updateGuestNameFromUrl();
    initCountdown();

    initAdminAuth();
    initGuestbookInteractionsUI();
    const triggerGuestbookLoad = initGuestbookSystem();

    initCoverAndMusic({ onOpen: triggerGuestbookLoad });
    initGalleryAndLightbox();
    initClipboardCopy();

    const yearSpan = document.getElementById('current-year');
    if (yearSpan) {
        yearSpan.textContent = new Date().getFullYear();
    }

    registerServiceWorker();
});
