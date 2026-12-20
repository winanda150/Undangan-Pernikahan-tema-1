/**
 * ============================================================================
 * 🔔 KOMPONEN NOTIFIKASI TOAST
 * ============================================================================
 */

import { escapeHTML } from '../core/security.js';

/**
 * Menampilkan notifikasi toast di sudut layar.
 * @param {string} message
 * @param {'success'|'error'} type
 */
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icon = type === 'success' ? 'check-circle-fill' : 'exclamation-triangle-fill';
    toast.innerHTML = `<i class="bi bi-${icon}" style="margin-right: 12px; font-size: 1.2rem; color: ${type === 'success' ? '#28a745' : '#dc3545'}"></i> ${escapeHTML(message)}`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toastFadeOut 0.5s ease forwards';
        setTimeout(() => toast.remove(), 500);
    }, 4000);
}
