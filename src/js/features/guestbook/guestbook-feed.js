/**
 * ============================================================================
 * 📡 FEED BUKU TAMU REAL-TIME, PESAN DISEMATKAN & PAGINASI FIRESTORE
 * ============================================================================
 */

import { ensureFirebase, getFirebaseInstances } from '../../core/firebase.js';
import { escapeHTML } from '../../core/security.js';
import { getIsMempelai, syncGuestCount } from './admin-auth.js';
import { createMessageElement, updateMessageElement } from './guestbook-ui.js';

/**
 * Membuat pengendali feed real-time, pesan pinned, total counter, & paginasi buku tamu.
 */
export function createGuestbookFeed(ctx) {
    const { dom, state, cleanupReplyListener } = ctx;
    const { gbList, messageCounter, btnPrevGb, btnNextGb } = dom;

    async function updateTotalCount(forcedCount = null) {
        const counterEl = messageCounter || document.getElementById('message-counter');
        const paginationControls = document.getElementById('pagination-controls');
        const pinnedCount = state.pinnedIds ? state.pinnedIds.size : 0;
        const page1Capacity = pinnedCount + Math.max(1, 10 - pinnedCount);

        if (typeof forcedCount === 'number') {
            if (counterEl) counterEl.innerText = forcedCount;
            if (paginationControls) {
                paginationControls.style.display = (state.currentPage > 1 || forcedCount > page1Capacity) ? 'flex' : 'none';
            }
            return forcedCount;
        }

        if (state.pendingTotalCountPromise) return state.pendingTotalCountPromise;

        state.pendingTotalCountPromise = (async () => {
            try {
                const { db, fs } = await ensureFirebase();
                if (!db || !fs.collection || !fs.getCountFromServer) return;

                const coll = fs.collection(db, "messages");
                const snapshot = await fs.getCountFromServer(coll);
                const total = snapshot.data().count;
                if (counterEl) counterEl.innerText = total;

                if (paginationControls) {
                    paginationControls.style.display = (state.currentPage > 1 || total > page1Capacity) ? 'flex' : 'none';
                }
                return total;
            } catch (error) {
                console.error("Gagal mengambil total ucapan:", error);
            } finally {
                state.pendingTotalCountPromise = null;
            }
        })();

        return state.pendingTotalCountPromise;
    }

    function getPinnedTimestamp(docSnap) {
        const data = docSnap.data({ serverTimestamps: 'estimate' });
        if (data.pinnedAt) {
            if (typeof data.pinnedAt.toMillis === 'function') return data.pinnedAt.toMillis();
            if (data.pinnedAt instanceof Date) return data.pinnedAt.getTime();
            if (typeof data.pinnedAt === 'number') return data.pinnedAt;
        }
        if (data.timestamp) {
            if (typeof data.timestamp.toMillis === 'function') return data.timestamp.toMillis();
            if (data.timestamp instanceof Date) return data.timestamp.getTime();
            if (typeof data.timestamp === 'number') return data.timestamp;
        }
        return Date.now();
    }

    function initPinnedMessagesListener() {
        if (state.unsubscribePinned) state.unsubscribePinned();
        const pinnedContainer = document.getElementById('pinned-messages-list');
        const { db, fs } = getFirebaseInstances();
        if (!pinnedContainer || !db) return Promise.resolve();

        let initialResolved = false;
        let resolveInitial;
        let initialTimeoutTimer = null;
        const initialPromise = new Promise((resolve) => {
            resolveInitial = resolve;
        });
        const finishInitial = () => {
            if (initialTimeoutTimer) {
                clearTimeout(initialTimeoutTimer);
                initialTimeoutTimer = null;
            }
            if (!initialResolved) {
                initialResolved = true;
                resolveInitial();
            }
        };
        initialTimeoutTimer = setTimeout(finishInitial, 3500);

        const qPinned = fs.query(fs.collection(db, "messages"), fs.where("isPinned", "==", true));
        state.unsubscribePinned = fs.onSnapshot(qPinned, (snapshot) => {
            const prevPinnedSize = state.pinnedIds.size;
            state.pinnedIds.clear();
            const hasStructuralChange = snapshot.docChanges().some(c => c.type === 'added' || c.type === 'removed');
            if (!snapshot.metadata.hasPendingWrites && hasStructuralChange) {
                updateTotalCount();
            }
            if (snapshot.empty) {
                pinnedContainer.querySelectorAll('.guestbook-item').forEach(el => {
                    cleanupReplyListener(el.dataset.id);
                });
                pinnedContainer.style.display = 'none';
                pinnedContainer.innerHTML = '';
                const wasFirstInit = !initialResolved;
                finishInitial();
                if (!wasFirstInit && state.currentPage === 1 && prevPinnedSize > 0) {
                    loadGuestbook(1);
                }
                return;
            }

            const sortedDocs = snapshot.docs.slice().sort((a, b) => {
                return getPinnedTimestamp(b) - getPinnedTimestamp(a);
            });

            const currentPinnedIds = new Set();
            sortedDocs.forEach(docSnap => {
                state.pinnedIds.add(docSnap.id);
                currentPinnedIds.add(docSnap.id);
            });

            pinnedContainer.querySelectorAll('.guestbook-item').forEach(el => {
                const id = el.dataset.id;
                if (!currentPinnedIds.has(id)) {
                    cleanupReplyListener(id);
                    el.remove();
                }
            });

            sortedDocs.forEach((docSnap, index) => {
                const docId = docSnap.id;
                let item = pinnedContainer.querySelector(`#pinned-msg-${docId}`);
                if (item) {
                    updateMessageElement(item, docSnap, cleanupReplyListener);
                } else {
                    item = createMessageElement(docSnap, true, true);
                }

                const currentChildAtIndex = pinnedContainer.children[index];
                if (currentChildAtIndex !== item) {
                    pinnedContainer.insertBefore(item, currentChildAtIndex || null);
                }
            });

            pinnedContainer.style.display = state.currentPage === 1 ? 'flex' : 'none';

            sortedDocs.forEach(docSnap => {
                const regItem = document.querySelector(`#regular-messages-list #msg-${docSnap.id}`);
                if (regItem) {
                    cleanupReplyListener(docSnap.id);
                    regItem.remove();
                }
            });

            const wasFirstInit = !initialResolved;
            finishInitial();
            if (!wasFirstInit && state.currentPage === 1 && state.pinnedIds.size !== prevPinnedSize) {
                loadGuestbook(1);
            }

            if (typeof AOS !== 'undefined') {
                clearTimeout(state.aosRefreshTimer);
                state.aosRefreshTimer = setTimeout(() => {
                    AOS.refresh();
                }, 250);
            }
        }, (error) => {
            console.warn("Pinned messages listener error:", error);
            finishInitial();
        });

        return initialPromise;
    }

    function getQueryForPage(page) {
        const { db, fs } = getFirebaseInstances();
        const pinnedCount = state.pinnedIds ? state.pinnedIds.size : 0;
        const pageLimit = (page === 1) ? Math.max(1, 10 - pinnedCount) : 10;
        const fetchLimit = pageLimit + pinnedCount + 1;
        if (page === 1 || !state.pageCursors[page]) {
            return fs.query(fs.collection(db, "messages"), fs.orderBy("timestamp", "desc"), fs.limit(fetchLimit));
        }
        return fs.query(fs.collection(db, "messages"), fs.orderBy("timestamp", "desc"), fs.startAfter(state.pageCursors[page]), fs.limit(fetchLimit));
    }

    function loadGuestbook(page = 1) {
        const { db, fs } = getFirebaseInstances();
        if (!db) return;

        if (state.unsubscribeGb) state.unsubscribeGb();
        if (state.offlineFallbackTimer) {
            clearTimeout(state.offlineFallbackTimer);
            state.offlineFallbackTimer = null;
        }
        Object.keys(state.replyUnsubscribers).forEach((id) => {
            const keepPinnedListener = page === 1 && state.pinnedIds.has(id) && Boolean(document.querySelector(`#pinned-messages-list #pinned-msg-${id} .gb-reply`));
            if (!keepPinnedListener) {
                cleanupReplyListener(id);
            }
        });

        state.currentPage = page;
        let isInitialLoad = true;
        const targetList = document.getElementById('regular-messages-list') || gbList;

        const showConnectionFallback = (messageText) => {
            if (!isInitialLoad) return;
            targetList.innerHTML = `<div id="gb-offline-msg" class="guestbook-item text-center empty-msg"><p style="color: #999; font-style: italic; font-size: 0.85rem; margin-bottom: 0;">${escapeHTML(messageText)}</p></div>`;
            targetList.style.opacity = '1';
            if (btnPrevGb) btnPrevGb.disabled = (state.currentPage === 1);
            if (btnNextGb) btnNextGb.disabled = true;
        };

        const pinnedContainer = document.getElementById('pinned-messages-list');
        if (btnNextGb) btnNextGb.disabled = true;
        if (btnPrevGb) btnPrevGb.disabled = true;

        if (window.innerWidth <= 767 && gbList) {
            const h = gbList.offsetHeight;
            if (h > state.lastRecordedMobileHeight) {
                state.lastRecordedMobileHeight = h;
            }
            if (state.lastRecordedMobileHeight > 0) {
                gbList.style.minHeight = `${state.lastRecordedMobileHeight}px`;
            }
        } else if (gbList) {
            gbList.style.minHeight = '';
        }

        const hasExistingMessages = targetList.children.length > 0 && !targetList.querySelector('#gb-loading') && !targetList.querySelector('.empty-msg');

        if (pinnedContainer) {
            if (state.currentPage === 1) {
                if (hasExistingMessages) {
                    pinnedContainer.style.opacity = '0.35';
                    pinnedContainer.style.transition = 'opacity 0.2s ease';
                }
                pinnedContainer.style.display = (state.pinnedIds && state.pinnedIds.size > 0) ? 'flex' : 'none';
            } else {
                pinnedContainer.style.display = 'none';
            }
        }

        let spinnerTimer = null;
        if (hasExistingMessages) {
            targetList.style.opacity = '0.35';
            targetList.style.transition = 'opacity 0.2s ease';
            spinnerTimer = setTimeout(() => {
                if (isInitialLoad) {
                    targetList.innerHTML = `
                        <div id="gb-loading" class="text-center" style="padding: 40px 0; min-height: 200px; display: flex; flex-direction: column; justify-content: center; align-items: center;">
                            <div class="spinner" style="margin: 0 auto;"></div>
                            <p style="color: #999; margin-top: 15px; font-size: 0.9rem; font-style: italic;">Memuat ucapan...</p>
                        </div>
                    `;
                    targetList.style.opacity = '1';
                }
            }, 250);
        } else {
            targetList.innerHTML = `
                <div id="gb-loading" class="text-center" style="padding: 40px 0; min-height: 200px; display: flex; flex-direction: column; justify-content: center; align-items: center;">
                    <div class="spinner" style="margin: 0 auto;"></div>
                    <p style="color: #999; margin-top: 15px; font-size: 0.9rem; font-style: italic;">Memuat ucapan...</p>
                </div>
            `;
            targetList.style.opacity = '1';
        }

        const q = getQueryForPage(state.currentPage);
        state.offlineFallbackTimer = setTimeout(() => {
            state.offlineFallbackTimer = null;
            if (isInitialLoad) {
                if (state.currentPage === 1 && state.pinnedIds.size > 0) {
                    targetList.innerHTML = '';
                    targetList.style.opacity = '1';
                    if (pinnedContainer) {
                        pinnedContainer.style.display = 'flex';
                        pinnedContainer.style.opacity = '1';
                    }
                    if (btnPrevGb) btnPrevGb.disabled = true;
                    if (btnNextGb) btnNextGb.disabled = true;
                } else {
                    showConnectionFallback(navigator.onLine === false
                        ? 'Anda sedang offline. Ucapan akan dimuat otomatis saat koneksi kembali.'
                        : 'Gagal memuat ucapan tepat waktu. Silakan periksa koneksi internet Anda.');
                }
            }
        }, 6000);

        state.unsubscribeGb = fs.onSnapshot(q, (snapshot) => {
            if (spinnerTimer) clearTimeout(spinnerTimer);

            const hasStructuralChange = snapshot.docChanges().some(c => c.type === 'added' || c.type === 'removed');
            if (!snapshot.metadata.hasPendingWrites && hasStructuralChange) {
                updateTotalCount();
                if (getIsMempelai()) {
                    syncGuestCount();
                }
            }

            const unpinnedDocs = snapshot.docs.filter(docSnap => docSnap.data().isPinned !== true);
            const pinnedCount = state.pinnedIds ? state.pinnedIds.size : 0;
            const pageLimit = (state.currentPage === 1) ? Math.max(1, 10 - pinnedCount) : 10;

            if (unpinnedDocs.length === 0) {
                if (snapshot.metadata.fromCache) {
                    if (state.currentPage === 1 && pinnedCount > 0) {
                        if (state.offlineFallbackTimer) {
                            clearTimeout(state.offlineFallbackTimer);
                            state.offlineFallbackTimer = null;
                        }
                        targetList.innerHTML = '';
                        targetList.style.opacity = '1';
                        if (pinnedContainer) {
                            pinnedContainer.style.display = 'flex';
                            pinnedContainer.style.opacity = '1';
                        }
                    } else if (navigator.onLine === false) {
                        if (state.offlineFallbackTimer) {
                            clearTimeout(state.offlineFallbackTimer);
                            state.offlineFallbackTimer = null;
                        }
                        showConnectionFallback('Anda sedang offline. Ucapan akan dimuat otomatis saat koneksi kembali.');
                    }
                    return;
                }

                if (state.offlineFallbackTimer) {
                    clearTimeout(state.offlineFallbackTimer);
                    state.offlineFallbackTimer = null;
                }

                if (state.currentPage > 1) {
                    loadGuestbook(state.currentPage - 1);
                    return;
                }

                const actualPinnedCount = Math.max(pinnedCount, snapshot.docs.length);

                if (actualPinnedCount === 0) {
                    updateTotalCount(0);
                    if (getIsMempelai()) {
                        syncGuestCount(0);
                    }
                    targetList.innerHTML = '<div class="guestbook-item text-center empty-msg"><p style="color: #999; font-style: italic; margin-bottom: 0;">Belum ada ucapan. Jadilah yang pertama memberikan ucapan!</p></div>';
                } else {
                    targetList.innerHTML = '';
                    if (pinnedContainer) {
                        pinnedContainer.style.display = 'flex';
                        pinnedContainer.style.opacity = '1';
                    }
                    updateTotalCount(actualPinnedCount);
                }

                targetList.style.opacity = '1';
                isInitialLoad = false;
                if (btnNextGb) btnNextGb.disabled = true;
                if (btnPrevGb) btnPrevGb.disabled = true;
                const paginationControls = document.getElementById('pagination-controls');
                if (paginationControls) {
                    paginationControls.style.display = 'none';
                }
                return;
            }

            const visibleDocs = unpinnedDocs.slice(0, pageLimit);

            if (state.offlineFallbackTimer) {
                clearTimeout(state.offlineFallbackTimer);
                state.offlineFallbackTimer = null;
            }

            if (visibleDocs.length > 0) {
                state.pageCursors[state.currentPage + 1] = visibleDocs[visibleDocs.length - 1];
            }

            const hasNextPage = unpinnedDocs.length > pageLimit;
            if (btnNextGb) btnNextGb.disabled = !hasNextPage;
            if (btnPrevGb) btnPrevGb.disabled = state.currentPage === 1;

            const paginationControls = document.getElementById('pagination-controls');
            if (paginationControls) {
                paginationControls.style.display = (state.currentPage > 1 || hasNextPage) ? 'flex' : 'none';
            }

            const pageIndicator = document.getElementById('page-indicator');
            if (pageIndicator) {
                pageIndicator.textContent = `Halaman ${state.currentPage}`;
            }

            if (isInitialLoad) {
                targetList.innerHTML = '';
                visibleDocs.forEach((docSnap) => {
                    const item = createMessageElement(docSnap, true, false);
                    targetList.appendChild(item);
                });
                targetList.style.opacity = '1';
                if (pinnedContainer && state.currentPage === 1) {
                    pinnedContainer.style.display = (state.pinnedIds && state.pinnedIds.size > 0) ? 'flex' : 'none';
                    pinnedContainer.style.opacity = '1';
                }
                isInitialLoad = false;

                if (window.innerWidth <= 767 && gbList) {
                    requestAnimationFrame(() => {
                        const h = gbList.offsetHeight;
                        if (h > state.lastRecordedMobileHeight) {
                            state.lastRecordedMobileHeight = h;
                        }
                        if (state.lastRecordedMobileHeight > 0) {
                            gbList.style.minHeight = `${state.lastRecordedMobileHeight}px`;
                        }
                    });
                } else if (gbList) {
                    gbList.style.minHeight = '';
                }
            } else {
                const emptyMsg = targetList.querySelector('.empty-msg');
                if (emptyMsg) emptyMsg.remove();

                const visibleIds = new Set(visibleDocs.map(d => d.id));

                targetList.querySelectorAll(':scope > .guestbook-item').forEach((el) => {
                    const id = el.dataset.id;
                    if (!id || !visibleIds.has(id)) {
                        cleanupReplyListener(id);
                        el.remove();
                    }
                });

                visibleDocs.forEach((docSnap, index) => {
                    const docId = docSnap.id;
                    let item = targetList.querySelector(`#msg-${docId}`);
                    if (item) {
                        updateMessageElement(item, docSnap, cleanupReplyListener);
                    } else {
                        item = createMessageElement(docSnap, true, false);
                    }

                    const currentChildAtIndex = targetList.children[index];
                    if (currentChildAtIndex !== item) {
                        targetList.insertBefore(item, currentChildAtIndex || null);
                    }
                });
            }

            if (typeof AOS !== 'undefined') {
                clearTimeout(state.aosRefreshTimer);
                state.aosRefreshTimer = setTimeout(() => {
                    AOS.refresh();
                }, 250);
            }
        }, (error) => {
            console.warn("Guestbook listener error:", error);
            if (spinnerTimer) clearTimeout(spinnerTimer);
            if (state.offlineFallbackTimer) {
                clearTimeout(state.offlineFallbackTimer);
                state.offlineFallbackTimer = null;
            }
            if (state.currentPage > 1) {
                loadGuestbook(1);
            } else {
                targetList.innerHTML = '<div class="guestbook-item text-center empty-msg"><p style="color: #dc3545; font-size: 0.85rem; margin-bottom: 0;">Gagal memuat ucapan. Silakan periksa koneksi internet Anda.</p></div>';
                targetList.style.opacity = '1';
            }
            if (btnPrevGb) btnPrevGb.disabled = (state.currentPage === 1);
            if (btnNextGb) btnNextGb.disabled = !state.pageCursors[state.currentPage + 1];
        });
    }

    // --- Lazy Initialization & Paginasi ---
    let isGuestbookInitialized = false;
    const initGuestbook = async () => {
        if (isGuestbookInitialized) return;
        isGuestbookInitialized = true;

        let fbResult;
        try {
            fbResult = await ensureFirebase();
        } catch (err) {
            isGuestbookInitialized = false;
            console.warn("Guestbook Firebase init note:", err);
            return;
        }
        if (!fbResult?.db) {
            isGuestbookInitialized = false;
            return;
        }

        if (gbList) {
            await initPinnedMessagesListener();
            loadGuestbook(1);

            if (btnNextGb && !btnNextGb.dataset.listenerAttached) {
                btnNextGb.dataset.listenerAttached = "true";
                btnNextGb.addEventListener('click', () => {
                    if (btnNextGb.disabled) return;
                    btnNextGb.disabled = true;
                    if (btnPrevGb) btnPrevGb.disabled = true;
                    if (window.innerWidth <= 767 && gbList) {
                        const h = gbList.offsetHeight;
                        if (h > state.lastRecordedMobileHeight) state.lastRecordedMobileHeight = h;
                        if (state.lastRecordedMobileHeight > 0) gbList.style.minHeight = `${state.lastRecordedMobileHeight}px`;
                    }
                    loadGuestbook(state.currentPage + 1);
                    gbList.scrollTop = 0;
                });
            }

            if (btnPrevGb && !btnPrevGb.dataset.listenerAttached) {
                btnPrevGb.dataset.listenerAttached = "true";
                btnPrevGb.addEventListener('click', () => {
                    if (btnPrevGb.disabled || state.currentPage <= 1) return;
                    btnPrevGb.disabled = true;
                    if (btnNextGb) btnNextGb.disabled = true;
                    if (window.innerWidth <= 767 && gbList) {
                        const h = gbList.offsetHeight;
                        if (h > state.lastRecordedMobileHeight) state.lastRecordedMobileHeight = h;
                        if (state.lastRecordedMobileHeight > 0) gbList.style.minHeight = `${state.lastRecordedMobileHeight}px`;
                    }
                    loadGuestbook(state.currentPage - 1);
                    gbList.scrollTop = 0;
                });
            }

            window.addEventListener('resize', () => {
                if (window.innerWidth > 767 && gbList) {
                    gbList.style.minHeight = '';
                } else if (window.innerWidth <= 767 && gbList && state.lastRecordedMobileHeight > 0) {
                    gbList.style.minHeight = `${state.lastRecordedMobileHeight}px`;
                }
            });
        }
    };

    const attendanceSection = document.getElementById('attendance');
    if (attendanceSection && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    initGuestbook();
                    observer.disconnect();
                }
            });
        }, { rootMargin: '300px' });
        observer.observe(attendanceSection);
    } else {
        window.addEventListener('scroll', () => {
            if (window.scrollY > 200) initGuestbook();
        }, { passive: true, once: true });
    }

    return {
        updateTotalCount,
        loadGuestbook,
        initGuestbook
    };
}
