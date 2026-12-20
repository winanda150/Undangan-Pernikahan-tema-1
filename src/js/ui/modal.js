/**
 * ============================================================================
 * 🪟 UTILITAS PENGUNCI SCROLL MODAL
 * ============================================================================
 */

/**
 * Mengunci atau membuka scroll latar halaman sesuai status visibilitas .custom-modal.show.
 */
export function updateModalScrollLock() {
    const hasActiveModal = document.querySelector('.custom-modal.show');
    if (hasActiveModal) {
        document.body.classList.add('modal-open');
        document.documentElement.classList.add('modal-open');
    } else {
        document.body.classList.remove('modal-open');
        document.documentElement.classList.remove('modal-open');
    }
}
