/**
 * ============================================================================
 * 🖼️ UTILITAS AUTO-RETRY GAMBAR & SINKRONISASI SKELETON
 * ============================================================================
 */

/**
 * Mengaktifkan auto-retry hingga 10x apabila gambar gagal dimuat.
 * @param {HTMLImageElement} img
 */
export function initImageRetry(img) {
    if (!img) return;

    let retries = 0;
    const maxRetries = 10;

    img._resetRetry = () => {
        if (img._retryTimer) {
            clearTimeout(img._retryTimer);
            img._retryTimer = null;
        }
        retries = 0;
    };

    img.addEventListener('error', function handleError() {
        if (!this.src || this.src === window.location.href || this.src.startsWith('data:')) return;

        const currentSrc = this.src.split(/[?&]retry=/)[0].split(/[?&]t=/)[0];
        if (!currentSrc || currentSrc === window.location.href) return;

        if (this._retryTimer) {
            clearTimeout(this._retryTimer);
            this._retryTimer = null;
        }

        if (retries < maxRetries) {
            retries++;
            console.warn(`[Retry] Gagal memuat: ${currentSrc}. Mencoba lagi (${retries}/${maxRetries})...`);

            this._retryTimer = setTimeout(() => {
                this._retryTimer = null;
                const separator = currentSrc.includes('?') ? '&' : '?';
                this.src = `${currentSrc}${separator}retry=${retries}&t=${Date.now()}`;
            }, 2000);
        } else if (typeof this._onRetryExhausted === 'function') {
            this._onRetryExhausted();
        }
    });

    img.addEventListener('load', () => {
        if (img._retryTimer) {
            clearTimeout(img._retryTimer);
            img._retryTimer = null;
        }
        if (retries > 0) console.log(`[Retry] Berhasil memuat gambar setelah ${retries} percobaan.`);
        retries = 0;
        const coverBg = img.closest('.cover-bg');
        if (coverBg) {
            img.classList.add('loaded');
            if (img.classList.contains('img-1') || !coverBg.querySelector('.img-1')) {
                coverBg.classList.remove('skeleton');
            }
        }
        const mempelaiWrapper = img.closest('.mempelai-img-wrapper');
        if (mempelaiWrapper) {
            mempelaiWrapper.classList.remove('skeleton');
            img.classList.add('loaded');
        }
        const galleryItem = img.closest('.gallery-item');
        if (galleryItem) {
            galleryItem.classList.remove('skeleton');
            img.classList.add('loaded');
        }
    });

    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
        img.dispatchEvent(new Event('error'));
    }
}
