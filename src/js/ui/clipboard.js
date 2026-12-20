/**
 * ============================================================================
 * 📋 UTILITAS SALIN PAPAN KLIP (ONE-CLICK COPY)
 * ============================================================================
 */

import { showToast } from './toast.js';

/**
 * Mengaktifkan event delegation tombol salin (.btn-copy) dengan fallback untuk browser lama.
 */
export function initClipboardCopy() {
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-copy');
        if (!btn) return;
        if (btn.classList.contains('copied')) return;

        const textToCopy = btn.dataset.copy;
        if (!textToCopy) return;

        const handleSuccess = () => {
            const originalHTML = btn.innerHTML;
            btn.classList.add('copied');
            btn.innerHTML = '<i class="bi bi-check2"></i> Berhasil!';
            showToast('Nomor rekening berhasil disalin ke papan klip!');
            if (btn._copyTimer) clearTimeout(btn._copyTimer);
            btn._copyTimer = setTimeout(() => {
                btn.innerHTML = originalHTML;
                btn.classList.remove('copied');
                btn._copyTimer = null;
            }, 2000);
        };

        const handleFallback = (text) => {
            const previousFocus = document.activeElement;
            try {
                const textArea = document.createElement('textarea');
                textArea.value = text;
                textArea.setAttribute('readonly', '');
                textArea.style.cssText = 'position:fixed;inset-block-start:0;inset-inline-start:-9999px;font-size:16px;opacity:0;';
                document.body.appendChild(textArea);
                textArea.focus({ preventScroll: true });
                textArea.setSelectionRange(0, 99999);
                textArea.select();
                const successful = document.execCommand('copy');
                document.body.removeChild(textArea);
                if (previousFocus && typeof previousFocus.focus === 'function') {
                    previousFocus.focus({ preventScroll: true });
                }
                if (successful) {
                    handleSuccess();
                } else {
                    showToast('Gagal menyalin nomor rekening. Silakan salin secara manual.', 'error');
                }
            } catch (err) {
                if (previousFocus && typeof previousFocus.focus === 'function') {
                    previousFocus.focus({ preventScroll: true });
                }
                showToast('Gagal menyalin nomor rekening. Silakan salin secara manual.', 'error');
            }
        };

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard
                .writeText(textToCopy)
                .then(handleSuccess)
                .catch(() => handleFallback(textToCopy));
        } else {
            handleFallback(textToCopy);
        }
    });
}
