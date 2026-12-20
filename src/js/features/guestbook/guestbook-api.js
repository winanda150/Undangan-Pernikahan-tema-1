/**
 * ============================================================================
 * 💬 BUKU TAMU REAL-TIME FIRESTORE - ORKESTRATOR MODUL
 * ============================================================================
 */

import { createGuestbookFeed } from './guestbook-feed.js';
import { initGuestbookActions } from './guestbook-actions.js';

/**
 * Menginisialisasi formulir RSVP, listener Firestore real-time, moderasi & paginasi.
 * @returns {() => Promise<void>} Fungsi pemicu lazy-load buku tamu.
 */
export function initGuestbookSystem() {
    const dom = {
        hybridForm: document.getElementById('hybrid-form'),
        statusSelect: document.getElementById('att-status'),
        countGroup: document.getElementById('count-group'),
        nameInput: document.getElementById('att-name'),
        messageInput: document.getElementById('att-message'),
        charCounter: document.getElementById('char-counter'),
        gbList: document.getElementById('guestbook-list'),
        messageCounter: document.getElementById('message-counter'),
        btnPrevGb: document.getElementById('btn-prev-gb'),
        btnNextGb: document.getElementById('btn-next-gb')
    };

    const state = {
        replyUnsubscribers: {},
        likeLocks: new Set(),
        pinnedIds: new Set(),
        replyingToId: null,
        replyingToTargetName: '',
        replyingToIsSubReply: false,
        docIdToDelete: null,
        parentIdForReply: null,
        isDeleting: false,
        isFormSubmitting: false,
        unsubscribeGb: null,
        unsubscribePinned: null,
        aosRefreshTimer: null,
        offlineFallbackTimer: null,
        pendingTotalCountPromise: null,
        currentPage: 1,
        pageCursors: [null],
        lastRecordedMobileHeight: 0
    };

    const cleanupReplyListener = (id) => {
        if (id && state.replyUnsubscribers[id]) {
            state.replyUnsubscribers[id]();
            delete state.replyUnsubscribers[id];
        }
    };

    const ctx = { dom, state, cleanupReplyListener };
    const feed = createGuestbookFeed(ctx);
    initGuestbookActions(ctx, feed);

    return feed.initGuestbook;
}
