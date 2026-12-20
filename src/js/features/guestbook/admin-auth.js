/**
 * ============================================================================
 * 👑 AUTENTIKASI MODE MEMPELAI (SHA-256), SINKRONISASI URL & GUEST COUNTER
 * ============================================================================
 */

import { sha256 } from '../../core/security.js';
import { ensureFirebase, getFirebaseInstances } from '../../core/firebase.js';
import { updateGuestNameFromUrl } from '../../core/config-hydration.js';
import { showToast } from '../../ui/toast.js';
import { updateModalScrollLock } from '../../ui/modal.js';

const ADMIN_SALT = (typeof WEDDING_CONFIG !== 'undefined' && WEDDING_CONFIG.security?.adminSalt)
    ? WEDDING_CONFIG.security.adminSalt
    : "";

const MEMPELAI_HASH = (typeof WEDDING_CONFIG !== 'undefined' && WEDDING_CONFIG.security?.mempelaiHash)
    ? WEDDING_CONFIG.security.mempelaiHash
    : "";

let isMempelai = false;
try {
    isMempelai = sessionStorage.getItem('isMempelai') === 'true' && (!!sessionStorage.getItem('mToken') || !!sessionStorage.getItem('mKey'));
} catch (e) {
    isMempelai = false;
}

export function getIsMempelai() {
    return isMempelai;
}

async function generateAdminToken(plainPass) {
    return await sha256(plainPass + ADMIN_SALT);
}

/**
 * Mengambil token admin tersimpan di sessionStorage tanpa plaintext password.
 */
export async function getAdminToken() {
    let token = null;
    try {
        token = sessionStorage.getItem('mToken');
        if (!token) {
            const legacyKey = sessionStorage.getItem('mKey');
            if (legacyKey) {
                token = await generateAdminToken(legacyKey);
                sessionStorage.setItem('mToken', token);
                sessionStorage.removeItem('mKey');
            }
        }
    } catch (e) {
        token = null;
    }
    return token || null;
}

function generateAdminSessionCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const randomBytes = new Uint8Array(22);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(randomBytes);
    } else {
        for (let i = 0; i < 22; i++) {
            randomBytes[i] = Math.floor(Math.random() * 256);
        }
    }
    return Array.from(randomBytes, byte => chars[byte % chars.length]).join('');
}

/**
 * Menyelaraskan URL bilah alamat dengan status sesi Mempelai & parameter ?to=.
 */
function syncAdminUrlState(isAdminActive) {
    const pathname = window.location.pathname;
    const rawSearch = (window.location.search || '').replace(/\/+$/, '');
    const searchParams = new URLSearchParams(rawSearch);

    const hash = window.location.hash || '';
    const hashQIdx = hash.indexOf('?');
    if (hashQIdx !== -1) {
        const hashParams = new URLSearchParams(hash.slice(hashQIdx + 1));
        if (hashParams.has('to')) {
            const hashTo = hashParams.get('to');
            if (hashTo !== null) {
                searchParams.set('to', hashTo);
            }
        }
    }

    const serializedSearch = searchParams.toString();
    const search = serializedSearch ? `?${serializedSearch}` : '';

    if (isAdminActive) {
        let code = null;
        try {
            code = sessionStorage.getItem('mAdminHash');
            if (!code || code.length < 16) {
                code = generateAdminSessionCode();
                sessionStorage.setItem('mAdminHash', code);
            }
        } catch (e) {
            code = generateAdminSessionCode();
        }

        const newUrl = `${pathname}${search}#${code}`;

        const currentFullUrl = window.location.pathname + window.location.search + window.location.hash;
        if (currentFullUrl !== newUrl) {
            try {
                window.history.replaceState(null, document.title, newUrl);
            } catch (e) {}
        }
    } else {
        try {
            sessionStorage.removeItem('mAdminHash');
        } catch (e) {}

        const isAdminOrQueryHash = /^#[A-Za-z0-9]{16,}(?:\/?\?.*)?$/.test(hash) || hash.includes('?to=');
        const preservedHash = isAdminOrQueryHash ? '' : hash;
        const cleanUrl = `${pathname}${search}${preservedHash}`;
        const currentFullUrl = window.location.pathname + window.location.search + window.location.hash;
        if (currentFullUrl !== cleanUrl) {
            try {
                window.history.replaceState(null, document.title, cleanUrl);
            } catch (e) {}
        }
    }
}

let pendingGuestSyncPromise = null;

/**
 * Menghitung & menyinkronkan total tamu hadir (hanya Mode Mempelai).
 */
export async function syncGuestCount(forcedCount = null, forceReconcile = false) {
    const guestCounter = document.getElementById('guest-counter');
    if (!guestCounter) return;

    if (typeof forcedCount === 'number') {
        guestCounter.innerText = Math.max(0, forcedCount);
        return;
    }

    if (!forceReconcile && pendingGuestSyncPromise) {
        return pendingGuestSyncPromise;
    }

    const runSync = async () => {
        try {
            const { db, fs } = await ensureFirebase();
            if (!db) return;

            let metaSnap = null;
            try {
                metaSnap = await fs.getDoc(fs.doc(db, "metadata", "totals"));
                if (!forceReconcile && metaSnap.exists()) {
                    const total = metaSnap.data().totalGuests || 0;
                    guestCounter.innerText = Math.max(0, total);
                    return total;
                }
            } catch (metaErr) {
                // Lanjut ke agregasi server
            }

            try {
                const qHadir = fs.query(fs.collection(db, "messages"), fs.where("status", "==", "Hadir"));
                const snapshot = await fs.getAggregateFromServer(qHadir, {
                    totalGuests: fs.sum('count')
                });
                const total = Math.max(0, snapshot.data().totalGuests || 0);
                guestCounter.innerText = total;

                try {
                    if (metaSnap && metaSnap.exists()) {
                        const existingTotal = metaSnap.data().totalGuests || 0;
                        if (existingTotal !== total && Math.abs(total - existingTotal) <= 10) {
                            await fs.updateDoc(fs.doc(db, "metadata", "totals"), { totalGuests: total });
                        }
                    } else if (total <= 10) {
                        await fs.setDoc(fs.doc(db, "metadata", "totals"), {
                            totalGuests: total
                        }, { merge: true });
                    }
                } catch (saveErr) {
                    // Abaikan pembatasan rules
                }
                return total;
            } catch (error) {
                if (metaSnap && metaSnap.exists()) {
                    const total = metaSnap.data().totalGuests || 0;
                    guestCounter.innerText = Math.max(0, total);
                    return total;
                }
                if (guestCounter && guestCounter.innerText === '') {
                    guestCounter.innerText = "0";
                }
            }
        } catch (fbErr) {
            console.warn("Guest counter sync note:", fbErr);
        } finally {
            if (!forceReconcile) {
                pendingGuestSyncPromise = null;
            }
        }
    };

    if (!forceReconcile) {
        pendingGuestSyncPromise = runSync();
        return pendingGuestSyncPromise;
    }
    return runSync();
}

async function initGuestCounter() {
    const guestStatsWrapper = document.getElementById('guest-stats-wrapper');
    const guestCounter = document.getElementById('guest-counter');

    if (isMempelai && guestStatsWrapper && guestCounter) {
        guestStatsWrapper.style.display = 'inline';

        let fbResult;
        try {
            fbResult = await ensureFirebase();
        } catch (err) {
            console.warn("Guest counter init note:", err);
            return;
        }
        const { db, fs } = fbResult || getFirebaseInstances();
        if (!db) return;

        syncGuestCount();

        if (!guestStatsWrapper.dataset.listenerActive) {
            guestStatsWrapper.dataset.listenerActive = "true";
            fs.onSnapshot(fs.doc(db, "metadata", "totals"), (docSnap) => {
                if (docSnap.exists()) {
                    const count = docSnap.data().totalGuests || 0;
                    guestCounter.innerText = Math.max(0, count);
                }
            }, (error) => console.warn("Guest counter listener error:", error));
        }
    }
}

export function openAuthModal() {
    const authModal = document.getElementById('mempelai-auth-modal');
    const pwdInput = document.getElementById('mempelai-password-input');
    const togglePwdBtn = document.getElementById('btn-toggle-mempelai-pwd');
    if (!authModal) return;

    authModal.classList.add('show');
    updateModalScrollLock();
    if (pwdInput) {
        pwdInput.value = '';
        pwdInput.type = 'password';
        requestAnimationFrame(() => pwdInput.focus());
    }
    if (togglePwdBtn) {
        const icon = togglePwdBtn.querySelector('i');
        if (icon) icon.className = 'bi bi-eye';
    }
}

function closeAuthModal() {
    const authModal = document.getElementById('mempelai-auth-modal');
    const pwdInput = document.getElementById('mempelai-password-input');
    if (!authModal) return;

    authModal.classList.remove('show');
    updateModalScrollLock();
    if (pwdInput) pwdInput.value = '';
}

/**
 * Menginisialisasi sistem autentikasi Mode Mempelai, URL hash listener, & modal sandi.
 */
export function initAdminAuth() {
    if (isMempelai) {
        document.getElementById('guestbook-list')?.classList.add('mempelai-mode');
    }
    syncAdminUrlState(isMempelai);
    initGuestCounter();

    window.addEventListener('hashchange', () => {
        updateGuestNameFromUrl();
        syncAdminUrlState(isMempelai);
    });

    window.addEventListener('popstate', () => {
        updateGuestNameFromUrl();
        syncAdminUrlState(isMempelai);
    });

    const authModal = document.getElementById('mempelai-auth-modal');
    const authForm = document.getElementById('mempelai-auth-form');
    const pwdInput = document.getElementById('mempelai-password-input');
    const togglePwdBtn = document.getElementById('btn-toggle-mempelai-pwd');
    const cancelAuthBtn = document.getElementById('btn-cancel-auth');

    if (togglePwdBtn && pwdInput) {
        togglePwdBtn.addEventListener('click', () => {
            const isPassword = pwdInput.type === 'password';
            pwdInput.type = isPassword ? 'text' : 'password';
            const icon = togglePwdBtn.querySelector('i');
            if (icon) icon.className = isPassword ? 'bi bi-eye-slash' : 'bi bi-eye';
            pwdInput.focus();
        });
    }

    if (cancelAuthBtn) {
        cancelAuthBtn.addEventListener('click', closeAuthModal);
    }

    if (authModal) {
        authModal.addEventListener('click', (e) => {
            if (e.target === authModal) closeAuthModal();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && authModal && authModal.classList.contains('show')) {
            closeAuthModal();
        }
    });

    let authFailedAttempts = 0;
    let inMemoryTotalFails = 0;
    let inMemoryLockoutUntil = 0;
    let isAuthSubmitting = false;

    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isAuthSubmitting) return;

            const now = Date.now();
            let storedLockout = inMemoryLockoutUntil;
            try {
                storedLockout = Math.max(storedLockout, Number(localStorage.getItem('auth_lockout_until') || '0'));
            } catch (err) {}

            if (now < storedLockout) {
                const remaining = Math.ceil((storedLockout - now) / 1000);
                showToast(`Akses sementara dinonaktifkan. Silakan coba kembali dalam ${remaining} detik.`, "error");
                return;
            }

            const pass = pwdInput ? pwdInput.value.trim() : '';
            if (!pass) return;

            const submitAuthBtn = document.getElementById('btn-submit-auth');
            isAuthSubmitting = true;
            if (submitAuthBtn) submitAuthBtn.disabled = true;

            try {
                await new Promise(res => setTimeout(res, 350));
                const plainHash = await sha256(pass);
                const saltedToken = await generateAdminToken(pass);

                if (MEMPELAI_HASH && (plainHash === MEMPELAI_HASH || saltedToken === MEMPELAI_HASH)) {
                    authFailedAttempts = 0;
                    inMemoryTotalFails = 0;
                    inMemoryLockoutUntil = 0;
                    try {
                        localStorage.removeItem('auth_lockout_until');
                        localStorage.removeItem('auth_total_fails');
                        sessionStorage.setItem('isMempelai', 'true');
                        sessionStorage.setItem('mToken', saltedToken);
                        sessionStorage.removeItem('mKey');
                    } catch (err) {}
                    const wasAlreadyAdmin = Boolean(isMempelai);
                    isMempelai = true;
                    document.getElementById('guestbook-list')?.classList.add('mempelai-mode');
                    initGuestCounter();
                    syncAdminUrlState(true);
                    if (wasAlreadyAdmin) {
                        showToast("Sesi Aktif: Anda telah terautentikasi dalam Mode Mempelai");
                    } else {
                        showToast("Autentikasi Berhasil: Mode Mempelai Aktif");
                    }
                    closeAuthModal();
                } else {
                    authFailedAttempts++;
                    inMemoryTotalFails++;
                    let totalFails = inMemoryTotalFails;
                    try {
                        totalFails = Math.max(inMemoryTotalFails, Number(localStorage.getItem('auth_total_fails') || '0') + 1);
                        inMemoryTotalFails = totalFails;
                        localStorage.setItem('auth_total_fails', String(totalFails));
                    } catch (err) {}

                    if (authFailedAttempts >= 5 || totalFails >= 5) {
                        let lockoutDuration = 30000;
                        if (totalFails >= 10) lockoutDuration = 300000;
                        else if (totalFails >= 7) lockoutDuration = 60000;

                        const lockoutUntil = Date.now() + lockoutDuration;
                        inMemoryLockoutUntil = lockoutUntil;
                        try {
                            localStorage.setItem('auth_lockout_until', String(lockoutUntil));
                        } catch (err) {}
                        authFailedAttempts = 0;
                        showToast(`Batas percobaan terlampaui. Akses ditangguhkan selama ${lockoutDuration / 1000} detik.`, "error");
                    } else {
                        const attemptsLeft = Math.max(1, 5 - authFailedAttempts);
                        showToast(`Kata sandi tidak sesuai. Sisa kesempatan: ${attemptsLeft}`, "error");
                    }

                    const modalBox = authModal?.querySelector('.auth-modal-content');
                    if (modalBox) {
                        modalBox.classList.remove('shake');
                        void modalBox.offsetWidth;
                        modalBox.classList.add('shake');
                    }
                    if (pwdInput) {
                        pwdInput.select();
                        pwdInput.focus();
                    }
                }
            } finally {
                isAuthSubmitting = false;
                if (submitAuthBtn) submitAuthBtn.disabled = false;
            }
        });
    }

    const sectionTitle = document.querySelector('#attendance .section-title');
    let clickCount = 0;
    let clickResetTimer = null;
    if (sectionTitle) {
        sectionTitle.addEventListener('click', () => {
            clickCount++;
            clearTimeout(clickResetTimer);
            if (clickCount >= 5) {
                openAuthModal();
                clickCount = 0;
            } else {
                clickResetTimer = setTimeout(() => {
                    clickCount = 0;
                }, 2000);
            }
        });
    }
}
