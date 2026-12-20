/**
 * ============================================================================
 * ⚡ AKSI BUKU TAMU: RSVP, BALASAN, LIKE, PIN & MODERASI HAPUS
 * ============================================================================
 */

import { ensureFirebase, getFirebaseInstances } from '../../core/firebase.js';
import {
    escapeHTML,
    getSafeLocalStorageArray,
    normalizeNameInputStr,
    VALID_NAME_REGEX
} from '../../core/security.js';
import { showToast } from '../../ui/toast.js';
import { updateModalScrollLock } from '../../ui/modal.js';
import {
    getIsMempelai,
    getAdminToken,
    openAuthModal,
    syncGuestCount
} from './admin-auth.js';
import {
    createReplyItemElement,
    updateReplyItemElement
} from './guestbook-ui.js';

/**
 * Menginisialisasi validasi formulir RSVP serta seluruh aksi interaksi buku tamu.
 */
export function initGuestbookActions(ctx, feed) {
    const { dom, state, cleanupReplyListener } = ctx;
    const { hybridForm, statusSelect, countGroup, nameInput, messageInput, charCounter, gbList } = dom;
    const { updateTotalCount, loadGuestbook } = feed;

    // --- Validasi Input Form & Counter Karakter ---
    if (nameInput) {
        const sanitizeNameField = () => {
            const prevVal = nameInput.value;
            const start = nameInput.selectionStart;
            const end = nameInput.selectionEnd;
            const normalized = normalizeNameInputStr(prevVal);
            if (normalized !== prevVal) {
                nameInput.value = normalized;
                if (typeof start === 'number' && typeof end === 'number') {
                    const nextStart = normalizeNameInputStr(prevVal.slice(0, start)).length;
                    const nextEnd = normalizeNameInputStr(prevVal.slice(0, end)).length;
                    nameInput.setSelectionRange(nextStart, nextEnd);
                }
            }
        };

        nameInput.addEventListener('input', (e) => {
            if (e.isComposing) return;
            sanitizeNameField();
        });
        nameInput.addEventListener('compositionend', sanitizeNameField);
    }

    if (messageInput && charCounter) {
        messageInput.addEventListener('input', function () {
            const length = this.value.length;
            charCounter.textContent = `${length} / 500`;
            if (length >= 500) {
                charCounter.style.color = '#e74c3c';
                charCounter.style.fontWeight = 'bold';
            } else {
                charCounter.style.color = '#999';
                charCounter.style.fontWeight = 'normal';
            }
        });
    }

    if (statusSelect && countGroup) {
        countGroup.style.display = statusSelect.value === 'Tidak Hadir' ? 'none' : 'block';
        statusSelect.addEventListener('change', (e) => {
            countGroup.style.display = e.target.value === 'Tidak Hadir' ? 'none' : 'block';
        });
    }

    // --- Pengiriman Formulir RSVP & Balasan ---
    if (hybridForm) {
        hybridForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (state.isFormSubmitting) return;

            const honeypotVal = (document.getElementById('att-honeypot')?.value || '').trim();
            if (honeypotVal !== '') {
                console.warn("Security Alert: Automated bot submission intercepted and dropped.");
                showToast('Doa & ucapan hangat Anda berhasil terkirim.');
                hybridForm.reset();
                return;
            }

            const submitBtn = hybridForm.querySelector('button[type="submit"]');

            const rawName = (document.getElementById('att-name')?.value || '')
                .replace(/[‘’`]/g, "'")
                .replace(/[“”]/g, "'")
                .replace(/[–—]/g, '-')
                .replace(/\s/g, ' ')
                .trim();
            const rawMessage = (document.getElementById('att-message')?.value || '').trim();

            if (rawName.length < 2 || rawName.length > 50 || !VALID_NAME_REGEX.test(rawName)) {
                showToast('Mohon masukkan nama yang valid (2–50 karakter).', 'error');
                return;
            }

            if (rawMessage.length < 1 || rawMessage.length > 500) {
                showToast('Mohon tuliskan ucapan doa restu antara 1 hingga 500 karakter.', 'error');
                return;
            }

            const isAdmin = getIsMempelai();
            let adminSecretHash = null;
            if (isAdmin) {
                adminSecretHash = await getAdminToken();
                if (!adminSecretHash) {
                    showToast('Sesi Mempelai telah berakhir. Silakan verifikasi ulang kata sandi Anda.', 'error');
                    openAuthModal();
                    return;
                }
            }

            if (!isAdmin) {
                let lastSub = null;
                try {
                    lastSub = localStorage.getItem('last_gb_submission');
                } catch (err) {}
                const now = Date.now();
                const COOLDOWN_MS = 15000;
                if (lastSub && (now - Number(lastSub)) < COOLDOWN_MS) {
                    const remainingSec = Math.ceil((COOLDOWN_MS - (now - Number(lastSub))) / 1000);
                    showToast(`Mohon tunggu ${remainingSec} detik sebelum mengirimkan ucapan berikutnya.`, 'error');
                    return;
                }
            }

            state.isFormSubmitting = true;
            if (submitBtn) submitBtn.disabled = true;

            try {
                const { db, fs } = await ensureFirebase();
                if (!db || !fs.doc || !fs.collection || !fs.setDoc) {
                    throw new Error("Layanan buku tamu belum terkonfigurasi.");
                }

                if (state.replyingToId) {
                    const docRef = fs.doc(db, "messages", state.replyingToId);
                    const repliesRef = fs.collection(db, "messages", state.replyingToId, "replies");
                    const newReplyRef = fs.doc(repliesRef);
                    const isSubReply = Boolean(state.replyingToIsSubReply);
                    const targetName = (state.replyingToTargetName || (document.getElementById('replying-to-name')?.innerText || ''))
                        .replace(/^@/, '')
                        .replace(/[‘’`]/g, "'")
                        .replace(/[“”]/g, "'")
                        .replace(/[–—]/g, '-')
                        .trim() || 'Tamu';
                    const sanitizedTargetName = isSubReply
                        ? (targetName.substring(0, 50).replace(/[^a-zA-Z0-9 .,'’&\/()+\-]/g, '').trim() || 'Tamu')
                        : '';

                    const replyData = {
                        name: rawName,
                        message: rawMessage,
                        replyTo: sanitizedTargetName,
                        isMempelaiReply: Boolean(isAdmin),
                        timestamp: fs.serverTimestamp(),
                        likes: 0
                    };

                    if (isAdmin && adminSecretHash) {
                        await fs.setDoc(fs.doc(db, "admin_actions", `${newReplyRef.id}_reply`), {
                            secret: adminSecretHash,
                            timestamp: fs.serverTimestamp()
                        });
                    }

                    try {
                        if (typeof fs.writeBatch === 'function') {
                            const batch = fs.writeBatch(db);
                            batch.set(newReplyRef, replyData);
                            batch.update(docRef, { replyCount: fs.increment(1) });
                            await batch.commit();
                        } else {
                            await fs.setDoc(newReplyRef, replyData);
                            await fs.updateDoc(docRef, { replyCount: fs.increment(1) });
                        }
                    } finally {
                        if (isAdmin) {
                            fs.deleteDoc(fs.doc(db, "admin_actions", `${newReplyRef.id}_reply`)).catch(() => { });
                        }
                    }

                    showToast('Balasan ucapan berhasil dikirimkan.');

                    state.replyingToId = null;
                    state.replyingToTargetName = '';
                    state.replyingToIsSubReply = false;
                    const replyModeEl = document.getElementById('reply-mode-indicator');
                    if (replyModeEl) replyModeEl.style.display = 'none';
                } else {
                    const newDocRef = fs.doc(fs.collection(db, "messages"));
                    const rawStatus = document.getElementById('att-status')?.value || 'Hadir';
                    const isAttending = rawStatus === 'Hadir';
                    const parsedCount = parseInt(document.getElementById('att-count')?.value || '1', 10) || 1;
                    const guestCount = isAttending ? Math.min(10, Math.max(1, parsedCount)) : 0;

                    const messageData = {
                        name: rawName,
                        status: isAttending ? 'Hadir' : 'Tidak Hadir',
                        count: guestCount,
                        message: rawMessage,
                        timestamp: fs.serverTimestamp(),
                        likes: 0,
                        replyCount: 0,
                        isMempelai: Boolean(isAdmin)
                    };

                    const currentCount = parseInt(document.getElementById('message-counter')?.innerText || '0', 10) || 0;
                    updateTotalCount(currentCount + 1);

                    if (isAdmin && adminSecretHash) {
                        await fs.setDoc(fs.doc(db, "admin_actions", `${newDocRef.id}_create`), {
                            secret: adminSecretHash,
                            timestamp: fs.serverTimestamp()
                        });
                    }

                    try {
                        await fs.setDoc(newDocRef, messageData);
                    } finally {
                        if (isAdmin) {
                            fs.deleteDoc(fs.doc(db, "admin_actions", `${newDocRef.id}_create`)).catch(() => { });
                        }
                    }

                    const postSubmitTasks = [updateTotalCount()];
                    if (guestCount > 0) {
                        postSubmitTasks.push(
                            fs.setDoc(fs.doc(db, "metadata", "totals"), {
                                totalGuests: fs.increment(guestCount)
                            }, { merge: true }).catch(err => console.warn("Metadata update note:", err))
                        );
                    }
                    await Promise.all(postSubmitTasks);

                    if (state.currentPage > 1) {
                        loadGuestbook(1);
                    }
                    if (gbList) gbList.scrollTop = 0;

                    showToast('Terima kasih! Doa dan konfirmasi kehadiran Anda telah tersimpan.');
                }

                if (!isAdmin) {
                    try {
                        localStorage.setItem('last_gb_submission', Date.now());
                    } catch (err) {}
                }

                hybridForm.reset();
                if (charCounter) {
                    charCounter.textContent = '0 / 500';
                    charCounter.style.color = '#999';
                    charCounter.style.fontWeight = 'normal';
                }
                if (messageInput) messageInput.placeholder = "Tuliskan ucapan manis Anda...";

                const formRow = statusSelect?.closest('.form-row');
                if (formRow) formRow.style.display = 'flex';
                if (statusSelect) {
                    statusSelect.value = '';
                    statusSelect.required = true;
                }
                if (countGroup) countGroup.style.display = 'block';
            } catch (error) {
                console.error("Error submitting form: ", error);
                updateTotalCount();
                if (error.code === 'permission-denied' || error.message?.includes('permission')) {
                    let msg;
                    if (isAdmin) {
                        msg = state.replyingToId
                            ? 'Tidak dapat mengirim balasan (ucapan mungkin sudah dihapus, format tidak sesuai, atau otorisasi Mempelai ditolak).'
                            : 'Otorisasi Mempelai ditolak server atau format data tidak sesuai. Silakan periksa kesesuaian kata sandi.';
                    } else {
                        msg = state.replyingToId
                            ? 'Tidak dapat mengirim balasan (ucapan mungkin sudah dihapus atau format tidak sesuai).'
                            : 'Format data tidak memenuhi kriteria validasi. Silakan periksa kembali.';
                    }
                    showToast(msg, 'error');
                } else {
                    showToast('Tidak dapat mengirim saat ini. Periksa koneksi internet Anda dan coba lagi.', 'error');
                }
            } finally {
                state.isFormSubmitting = false;
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }

    // --- Event Delegation Interaksi Buku Tamu (Balas, Like, Hapus, Pin, Lihat Balasan) ---
    document.addEventListener('click', async (e) => {
        const confirmModal = document.getElementById('custom-confirm-modal');

        // 1. Tombol Balas
        if (e.target.classList.contains('reply-btn') || e.target.closest('.reply-btn')) {
            const btn = e.target.classList.contains('reply-btn') ? e.target : e.target.closest('.reply-btn');
            const docId = btn.dataset.id;
            const docName = (btn.dataset.name || 'Tamu').trim();
            const isSubReply = btn.dataset.isSubreply === 'true';

            state.replyingToId = docId;
            state.replyingToIsSubReply = isSubReply;
            state.replyingToTargetName = docName.replace(/^@/, '').trim();

            const indicator = document.getElementById('reply-mode-indicator');
            const nameSpan = document.getElementById('replying-to-name');
            if (indicator) indicator.style.display = 'flex';
            if (nameSpan) nameSpan.innerText = `@${state.replyingToTargetName}`;

            document.querySelector('.attendance-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

            if (messageInput) {
                messageInput.placeholder = `Tulis balasan untuk @${state.replyingToTargetName}...`;
                messageInput.focus();
            }

            const formRow = statusSelect?.closest('.form-row');
            if (formRow) formRow.style.display = 'none';
            if (statusSelect) statusSelect.required = false;
        }

        // 2. Batalkan Balas
        if (e.target.id === 'cancel-reply' || e.target.closest('#cancel-reply')) {
            state.replyingToId = null;
            state.replyingToTargetName = '';
            state.replyingToIsSubReply = false;
            const cancelIndicator = document.getElementById('reply-mode-indicator');
            if (cancelIndicator) cancelIndicator.style.display = 'none';
            if (messageInput) messageInput.placeholder = "Tuliskan ucapan manis Anda...";

            const formRow = statusSelect?.closest('.form-row');
            if (formRow) formRow.style.display = 'flex';
            if (statusSelect) {
                statusSelect.required = true;
                if (countGroup) countGroup.style.display = statusSelect.value === 'Tidak Hadir' ? 'none' : 'block';
            }
        }

        // 3. Tombol Like
        const likeBtn = e.target.closest('.like-btn');
        if (likeBtn) {
            const docId = likeBtn.dataset.id;
            const parentId = likeBtn.dataset.parentId;
            const likeLockKey = parentId ? `${parentId}_${docId}` : docId;

            if (state.likeLocks.has(likeLockKey)) return;
            state.likeLocks.add(likeLockKey);

            const currentLikes = parseInt(likeBtn.dataset.likes || '0', 10);
            const likeCountSpan = likeBtn.querySelector('.like-count');
            const likeIcon = likeBtn.querySelector('i');

            const storageKey = parentId ? 'liked_replies' : 'liked_messages';
            let likedItems = getSafeLocalStorageArray(storageKey);
            const isAlreadyLiked = likedItems.includes(docId);

            const spawnHearts = (el) => {
                const rect = el.getBoundingClientRect();
                const heartCount = 6;
                for (let i = 0; i < heartCount; i++) {
                    const heart = document.createElement('i');
                    heart.className = 'bi bi-heart-fill floating-heart';
                    const tx = (Math.random() - 0.5) * 80;
                    const rot = (Math.random() - 0.5) * 45;
                    const duration = 0.6 + Math.random() * 0.4;
                    const size = (8 + Math.random() * 6) + 'px';
                    const opacity = 0.4 + Math.random() * 0.6;

                    heart.style.setProperty('--tx', `${tx}px`);
                    heart.style.setProperty('--rot', `${rot}deg`);
                    heart.style.setProperty('--op', opacity);
                    heart.style.setProperty('--duration', `${duration}s`);
                    heart.style.setProperty('--size', size);
                    heart.style.left = `${rect.left + rect.width / 2}px`;
                    heart.style.top = `${rect.top + rect.height / 2}px`;

                    document.body.appendChild(heart);
                    setTimeout(() => heart.remove(), duration * 1000);
                }
            };

            likeBtn.disabled = true;
            const prevLikedItems = [...likedItems];

            try {
                const { db, fs } = await ensureFirebase();
                if (!db || !fs.doc || !fs.updateDoc || !fs.increment) {
                    throw new Error("Firebase belum siap.");
                }

                const docRef = parentId
                    ? fs.doc(db, "messages", parentId, "replies", docId)
                    : fs.doc(db, "messages", docId);

                if (isAlreadyLiked) {
                    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    if (!prefersReducedMotion) {
                        likeBtn.classList.add('shiver-effect');
                        const clearShiver = () => likeBtn.classList.remove('shiver-effect');
                        likeBtn.addEventListener('animationend', clearShiver, { once: true });
                        setTimeout(clearShiver, 450);
                    }

                    likeIcon.classList.remove('bi-heart-fill');
                    likeIcon.classList.add('bi-heart');

                    likeCountSpan.classList.remove('liked');
                    const newLikes = Math.max(0, currentLikes - 1);
                    likeCountSpan.textContent = newLikes > 0 ? newLikes : '';
                    likeBtn.dataset.likes = newLikes;
                    likeBtn.setAttribute('aria-label', parentId ? 'Sukai balasan ini' : 'Sukai ucapan ini');

                    likedItems = likedItems.filter(id => id !== docId);
                    try {
                        localStorage.setItem(storageKey, JSON.stringify(likedItems));
                    } catch (storageErr) { }

                    if (currentLikes > 0) {
                        await fs.updateDoc(docRef, { likes: fs.increment(-1) });
                    }
                } else {
                    spawnHearts(likeBtn);

                    likeIcon.classList.remove('bi-heart');
                    likeIcon.classList.add('bi-heart-fill');

                    likeCountSpan.classList.add('liked');
                    const newLikes = currentLikes + 1;
                    likeCountSpan.textContent = newLikes > 0 ? newLikes : '';
                    likeBtn.dataset.likes = newLikes;
                    likeBtn.setAttribute('aria-label', parentId ? 'Batal menyukai balasan ini' : 'Batal menyukai ucapan ini');

                    likedItems.push(docId);
                    try {
                        localStorage.setItem(storageKey, JSON.stringify(likedItems));
                    } catch (storageErr) { }

                    await fs.updateDoc(docRef, { likes: fs.increment(1) });
                }
            } catch (error) {
                console.error("Error liking message:", error);
                let serverLikesZero = false;
                if (isAlreadyLiked && (error.code === 'permission-denied' || error.message?.includes('permission'))) {
                    try {
                        const { db, fs } = getFirebaseInstances();
                        if (db && fs.doc && fs.getDoc) {
                            const docRef = parentId
                                ? fs.doc(db, "messages", parentId, "replies", docId)
                                : fs.doc(db, "messages", docId);
                            const snap = await fs.getDoc(docRef);
                            if (snap.exists() && (snap.data().likes || 0) === 0) {
                                serverLikesZero = true;
                            }
                        }
                    } catch (err) {}
                }
                if (serverLikesZero) {
                    likeCountSpan.textContent = '';
                    likeBtn.dataset.likes = 0;
                    return;
                }
                showToast("Tidak dapat memperbarui tanda suka. Silakan coba lagi.", "error");
                if (isAlreadyLiked) {
                    likeCountSpan.classList.add('liked');
                    likeIcon.classList.remove('bi-heart');
                    likeIcon.classList.add('bi-heart-fill');
                    likeBtn.setAttribute('aria-label', parentId ? 'Batal menyukai balasan ini' : 'Batal menyukai ucapan ini');
                } else {
                    likeIcon.classList.remove('bi-heart-fill');
                    likeIcon.classList.add('bi-heart');
                    likeCountSpan.classList.remove('liked');
                    likeBtn.setAttribute('aria-label', parentId ? 'Sukai balasan ini' : 'Sukai ucapan ini');
                }
                likeCountSpan.textContent = currentLikes > 0 ? currentLikes : '';
                likeBtn.dataset.likes = currentLikes;
                try {
                    localStorage.setItem(storageKey, JSON.stringify(prevLikedItems));
                } catch (storageErr) { }
            } finally {
                setTimeout(() => {
                    likeBtn.disabled = false;
                    state.likeLocks.delete(likeLockKey);
                }, 800);
            }
        }

        // 4. Tombol Hapus (Mempelai)
        const deleteBtn = e.target.closest('.delete-btn');
        if (deleteBtn) {
            if (!confirmModal) return;

            const adminToken = await getAdminToken();
            if (!getIsMempelai() || !adminToken) {
                state.docIdToDelete = null;
                state.parentIdForReply = null;
                showToast("Sesi telah berakhir. Silakan masuk kembali untuk melanjutkan.", "error");
                openAuthModal();
                return;
            }

            state.docIdToDelete = deleteBtn.dataset.id;
            state.parentIdForReply = deleteBtn.dataset.parentId || null;

            const modalTitle = confirmModal.querySelector('h3');
            const modalDesc = confirmModal.querySelector('p');
            if (modalTitle && modalDesc) {
                if (state.parentIdForReply) {
                    modalTitle.textContent = "Hapus Balasan?";
                    modalDesc.textContent = "Apakah Anda yakin ingin menghapus balasan ini? Tindakan ini tidak dapat dibatalkan.";
                } else {
                    modalTitle.textContent = "Hapus Ucapan?";
                    modalDesc.textContent = "Apakah Anda yakin ingin menghapus ucapan ini? Tindakan ini tidak dapat dibatalkan.";
                }
            }

            confirmModal.classList.add('show');
            updateModalScrollLock();
        }

        if (e.target.id === 'btn-delete-confirm' && state.docIdToDelete) {
            if (state.isDeleting) return;
            state.isDeleting = true;

            const confirmDeleteBtn = e.target;
            confirmDeleteBtn.disabled = true;

            const targetDocId = state.docIdToDelete;
            const targetParentId = state.parentIdForReply;

            try {
                const { db, fs } = await ensureFirebase();
                if (!db) throw new Error("Firebase belum siap.");

                const adminSecretHash = await getAdminToken();
                if (!adminSecretHash) {
                    showToast("Sesi autentikasi telah kedaluwarsa. Silakan verifikasi ulang kata sandi Anda.", "error");
                    confirmModal?.classList.remove('show');
                    updateModalScrollLock();
                    openAuthModal();
                    return;
                }

                if (targetParentId) {
                    const replyRef = fs.doc(db, "messages", targetParentId, "replies", targetDocId);
                    await fs.setDoc(fs.doc(db, "admin_actions", `${targetDocId}_delete_reply`), {
                        secret: adminSecretHash,
                        timestamp: fs.serverTimestamp()
                    });
                    try {
                        await fs.deleteDoc(replyRef);
                    } finally {
                        fs.deleteDoc(fs.doc(db, "admin_actions", `${targetDocId}_delete_reply`)).catch(() => { });
                    }
                    try {
                        await fs.updateDoc(fs.doc(db, "messages", targetParentId), {
                            replyCount: fs.increment(-1)
                        });
                    } catch (cntErr) {
                        console.warn("Reply count update note:", cntErr);
                    }
                } else {
                    const currentCount = parseInt(document.getElementById('message-counter')?.innerText || '0', 10) || 0;
                    updateTotalCount(Math.max(0, currentCount - 1));

                    const msgRef = fs.doc(db, "messages", targetDocId);
                    const msgSnap = await fs.getDoc(msgRef);
                    let guestCountToRemove = 0;

                    if (msgSnap.exists()) {
                        const msgData = msgSnap.data();
                        if (msgData.status === 'Hadir' && msgData.count > 0) {
                            guestCountToRemove = msgData.count;
                            const currentGuests = parseInt(document.getElementById('guest-counter')?.innerText || '0', 10) || 0;
                            syncGuestCount(Math.max(0, currentGuests - guestCountToRemove));
                        }

                        const repliesSnap = await fs.getDocs(fs.collection(db, "messages", targetDocId, "replies"));
                        const replyDeleteResults = await Promise.allSettled(repliesSnap.docs.map(async (rDoc) => {
                            try {
                                await fs.setDoc(fs.doc(db, "admin_actions", `${rDoc.id}_delete_reply`), {
                                    secret: adminSecretHash,
                                    timestamp: fs.serverTimestamp()
                                });
                                await fs.deleteDoc(rDoc.ref);
                            } finally {
                                fs.deleteDoc(fs.doc(db, "admin_actions", `${rDoc.id}_delete_reply`)).catch(() => { });
                            }
                        }));

                        const deletedReplyCount = replyDeleteResults.filter(r => r.status === 'fulfilled').length;
                        const reconcileDeletedReplies = async (count) => {
                            for (let i = 0; i < count; i++) {
                                try {
                                    await fs.updateDoc(msgRef, { replyCount: fs.increment(-1) });
                                } catch (cntErr) {
                                    console.warn("Partial replyCount reconcile note:", cntErr);
                                    break;
                                }
                            }
                        };

                        const failedReplyResult = replyDeleteResults.find(r => r.status === 'rejected');
                        if (failedReplyResult) {
                            await reconcileDeletedReplies(deletedReplyCount);
                            throw failedReplyResult.reason;
                        }

                        msgRef._reconcileDeletedReplies = deletedReplyCount > 0 ? () => reconcileDeletedReplies(deletedReplyCount) : null;
                    }

                    cleanupReplyListener(targetDocId);

                    await fs.setDoc(fs.doc(db, "admin_actions", `${targetDocId}_delete`), {
                        secret: adminSecretHash,
                        timestamp: fs.serverTimestamp()
                    });
                    try {
                        await fs.deleteDoc(msgRef);
                    } catch (delParentErr) {
                        if (typeof msgRef._reconcileDeletedReplies === 'function') {
                            await msgRef._reconcileDeletedReplies();
                        }
                        throw delParentErr;
                    } finally {
                        delete msgRef._reconcileDeletedReplies;
                        fs.deleteDoc(fs.doc(db, "admin_actions", `${targetDocId}_delete`)).catch(() => { });
                    }

                    if (guestCountToRemove > 0) {
                        try {
                            const metaRef = fs.doc(db, "metadata", "totals");
                            const metaSnap = await fs.getDoc(metaRef);
                            if (metaSnap.exists()) {
                                const curTotal = metaSnap.data().totalGuests || 0;
                                if (curTotal >= guestCountToRemove) {
                                    await fs.updateDoc(metaRef, {
                                        totalGuests: fs.increment(-guestCountToRemove)
                                    });
                                } else {
                                    await syncGuestCount(null, true);
                                }
                            }
                        } catch (metaErr) {
                            console.warn("Metadata total update note:", metaErr);
                        }
                    }

                    await updateTotalCount();
                    if (getIsMempelai()) {
                        await syncGuestCount(null, true);
                    }
                }
                showToast("Ucapan berhasil dihapus dari buku tamu.");
            } catch (error) {
                console.error("Gagal menghapus pesan:", error);
                updateTotalCount();
                if (getIsMempelai()) {
                    syncGuestCount();
                }
                if (error.code === 'permission-denied' || error.message?.includes('permission')) {
                    showToast("Akses ditolak: Anda tidak memiliki izin untuk menghapus ucapan ini.", "error");
                } else {
                    showToast("Gagal menghapus ucapan. Silakan periksa koneksi Anda dan coba lagi.", "error");
                }
            } finally {
                state.isDeleting = false;
                confirmDeleteBtn.disabled = false;
                confirmModal?.classList.remove('show');
                updateModalScrollLock();
                state.docIdToDelete = null;
                state.parentIdForReply = null;
            }
        }

        if (confirmModal && (e.target.id === 'btn-cancel-confirm' || e.target === confirmModal)) {
            if (state.isDeleting) return;
            confirmModal.classList.remove('show');
            updateModalScrollLock();
            state.docIdToDelete = null;
            state.parentIdForReply = null;
        }

        // 5. Tombol Pin / Unpin (Mempelai)
        const pinBtn = e.target.closest('.pin-btn');
        if (pinBtn) {
            const docId = pinBtn.dataset.id;
            const isCurrentlyPinned = pinBtn.dataset.pinned === 'true';

            const adminSecretHash = await getAdminToken();
            if (!getIsMempelai() || !adminSecretHash) {
                showToast("Sesi telah berakhir. Silakan masuk kembali untuk menyematkan ucapan.", "error");
                openAuthModal();
                return;
            }

            pinBtn.disabled = true;
            try {
                const { db, fs } = await ensureFirebase();
                if (!db) throw new Error("Firebase belum siap.");

                const msgRef = fs.doc(db, "messages", docId);
                await fs.setDoc(fs.doc(db, "admin_actions", `${docId}_pin`), {
                    secret: adminSecretHash,
                    timestamp: fs.serverTimestamp()
                });

                try {
                    if (isCurrentlyPinned) {
                        await fs.updateDoc(msgRef, { isPinned: false });
                        showToast("Sematan ucapan berhasil dilepas.");
                    } else {
                        await fs.updateDoc(msgRef, {
                            isPinned: true,
                            pinnedAt: fs.serverTimestamp()
                        });
                        showToast("Ucapan berhasil disematkan di posisi teratas.");
                    }
                } finally {
                    fs.deleteDoc(fs.doc(db, "admin_actions", `${docId}_pin`)).catch(() => { });
                }
            } catch (error) {
                console.error("Error toggling pin status:", error);
                if (error.code === 'permission-denied' || error.message?.includes('permission')) {
                    showToast("Akses ditolak: Anda tidak memiliki izin untuk mengubah status sematan.", "error");
                } else {
                    showToast("Gagal memperbarui sematan ucapan. Silakan coba lagi.", "error");
                }
            } finally {
                setTimeout(() => { pinBtn.disabled = false; }, 500);
            }
        }

        // 6. Tombol Lihat / Sembunyikan Balasan
        if (e.target.classList.contains('view-reply-btn') || e.target.closest('.view-reply-btn')) {
            const btn = e.target.classList.contains('view-reply-btn') ? e.target : e.target.closest('.view-reply-btn');
            if (btn.dataset.loading === 'true') return;
            const docId = btn.dataset.id;
            const parentName = btn.dataset.parentName || '';
            const parentItem = btn.closest('.guestbook-item');
            const replyContent = parentItem ? parentItem.querySelector('.gb-reply') : document.getElementById(`reply-content-${docId}`);

            if (replyContent) {
                const isHidden = replyContent.style.display === 'none';

                if (isHidden) {
                    if (!state.replyUnsubscribers[docId] || replyContent.children.length === 0) {
                        cleanupReplyListener(docId);

                        replyContent.innerHTML = `
                            <div class="text-center" style="padding: 10px 0;">
                                <div class="spinner" style="width: 20px; height: 20px; border-width: 2px; margin: 0 auto;"></div>
                                <p style="color: #999; margin-top: 5px; font-size: 0.75rem; font-style: italic;">Memuat balasan...</p>
                            </div>
                        `;

                        btn.dataset.loading = 'true';
                        let fbResult;
                        try {
                            fbResult = await ensureFirebase();
                        } catch (fbErr) {
                            console.warn("Reply Firebase init note:", fbErr);
                        } finally {
                            delete btn.dataset.loading;
                        }
                        const { db, fs } = fbResult || getFirebaseInstances();
                        if (!db || !fs.collection || !fs.query || !fs.orderBy || !fs.onSnapshot) {
                            replyContent.innerHTML = '<p style="color: #dc3545; font-size: 0.8rem; margin: 5px 0;">Gagal memuat balasan.</p>';
                            replyContent.style.display = 'block';
                            return;
                        }

                        const repliesRef = fs.collection(db, "messages", docId, "replies");
                        const qReplies = fs.query(repliesRef, fs.orderBy("timestamp", "asc"));
                        let isInitialReply = true;

                        state.replyUnsubscribers[docId] = fs.onSnapshot(qReplies, (snapshot) => {
                            if (snapshot.empty) {
                                replyContent.innerHTML = '<p style="color: #999; font-style: italic; font-size: 0.8rem; margin: 5px 0;">Belum ada balasan.</p>';
                                return;
                            }

                            if (isInitialReply) {
                                replyContent.innerHTML = '';
                                snapshot.docs.forEach((rDoc) => {
                                    const replyItem = createReplyItemElement(rDoc, docId, parentName);
                                    replyContent.appendChild(replyItem);
                                });
                                isInitialReply = false;
                            } else {
                                const activeIds = new Set(snapshot.docs.map(d => d.id));
                                replyContent.querySelectorAll(':scope > .gb-reply-item').forEach((el) => {
                                    const rId = el.id.replace(/^reply-/, '');
                                    if (!activeIds.has(rId)) el.remove();
                                });
                                snapshot.docs.forEach((rDoc, index) => {
                                    const rDocId = rDoc.id;
                                    let replyItem = replyContent.querySelector(`#reply-${rDocId}`);
                                    if (replyItem) {
                                        updateReplyItemElement(replyItem, rDoc, parentName);
                                    } else {
                                        replyItem = createReplyItemElement(rDoc, docId, parentName);
                                    }
                                    const childAtIdx = replyContent.children[index];
                                    if (childAtIdx !== replyItem) {
                                        replyContent.insertBefore(replyItem, childAtIdx || null);
                                    }
                                });
                            }
                        }, (error) => {
                            console.warn("Reply listener error:", error);
                            replyContent.innerHTML = '<p style="color: #dc3545; font-size: 0.8rem; margin: 5px 0;">Gagal memuat balasan.</p>';
                        });
                    }
                    replyContent.style.display = 'block';
                    btn.innerHTML = `<i class="bi bi-chevron-up"></i> Sembunyikan balasan`;
                } else {
                    cleanupReplyListener(docId);
                    replyContent.style.display = 'none';
                    replyContent.innerHTML = '';
                    const safeCount = escapeHTML(String(Math.max(0, parseInt(btn.dataset.count || '0', 10) || 0)));
                    btn.innerHTML = `<i class="bi bi-arrow-return-right"></i> Lihat ${safeCount} balasan lainnya`;
                }
            }
        }
    });

    // Escape key untuk menutup modal konfirmasi hapus
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const confirmModal = document.getElementById('custom-confirm-modal');
        if (confirmModal && confirmModal.classList.contains('show') && !state.isDeleting) {
            confirmModal.classList.remove('show');
            state.docIdToDelete = null;
            state.parentIdForReply = null;
            updateModalScrollLock();
        }
    });
}
