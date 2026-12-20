/**
 * ============================================================================
 * 🎨 RENDERER DOM BUKU TAMU, BALASAN & INTERAKSI TAMPILAN
 * ============================================================================
 */

import { escapeHTML, getSafeLocalStorageArray } from '../../core/security.js';
import {
    applyTwemoji,
    getTruncatedText,
    isShortOrRaggedMessage,
    formatGuestbookDate
} from './text-utils.js';

/**
 * Membuat elemen DOM untuk satu item balasan.
 */
export function createReplyItemElement(rDoc, parentId, parentName) {
    const rData = rDoc.data();
    const rDocId = rDoc.id;
    const rLikes = Number(rData.likes) || 0;
    const likedReplies = getSafeLocalStorageArray('liked_replies');
    const isReplyLiked = likedReplies.includes(rDocId);

    const rMessage = rData.message || '';
    const rIsLong = rMessage.length > 180;
    const rPreviewText = rIsLong ? getTruncatedText(rMessage, 180) : rMessage;

    const rFullDate = formatGuestbookDate(rData.timestamp);

    const safeName = escapeHTML(rData.name || 'Tamu');
    const safePreview = escapeHTML(rPreviewText);
    const rIsShort = isShortOrRaggedMessage(rPreviewText);

    const cleanReplyTo = (rData.replyTo || '').replace(/^@/, '').trim();
    const mentionHTML = cleanReplyTo
        ? `<span class="reply-to-mention">@${escapeHTML(cleanReplyTo)}</span>`
        : '';

    const replyItem = document.createElement('div');
    replyItem.id = `reply-${rDocId}`;
    replyItem.dataset.parentName = parentName || '';
    replyItem.className = 'gb-reply-item fade-in-text';
    replyItem.style.marginBottom = '20px';
    replyItem.innerHTML = `
        <div class="gb-header-row">
            <div class="gb-avatar"><i class="bi bi-person-circle"></i></div>
            <div class="gb-info">
                <div class="gb-top-row">
                    <span class="gb-name">${safeName}</span>${(rData.isMempelaiReply || rData.isMempelai) ? '<i class="bi bi-patch-check-fill verified-icon"></i>' : ''}
                    <button class="delete-btn" data-id="${escapeHTML(rDocId)}" data-parent-id="${escapeHTML(parentId)}" title="Hapus Balasan" aria-label="Hapus balasan"><i class="bi bi-trash"></i></button>
                </div>
                <div class="gb-meta"><span class="gb-time">${rFullDate}</span></div>
            </div>
        </div>
        <div class="gb-message${rIsShort ? ' short-msg' : ''}">${mentionHTML}<span class="msg-text">${safePreview}</span>${rIsLong ? '<button type="button" class="read-more-btn" aria-label="Baca selengkapnya">selengkapnya</button>' : ''}</div>
        <div class="gb-actions" style="margin-top: -5px;">
            <button class="reply-btn" data-id="${escapeHTML(parentId)}" data-name="${safeName}" data-parent-name="${escapeHTML(parentName)}" data-is-subreply="true">Balas</button>
            <button class="like-btn" data-id="${escapeHTML(rDocId)}" data-parent-id="${escapeHTML(parentId)}" data-likes="${rLikes}" aria-label="${isReplyLiked ? 'Batal menyukai balasan ini' : 'Sukai balasan ini'}">
                <i class="bi ${isReplyLiked ? 'bi-heart-fill' : 'bi-heart'}"></i> <span class="like-count ${isReplyLiked ? 'liked' : ''}">${rLikes > 0 ? rLikes : ''}</span>
            </button>
        </div>
    `;
    const rMsgTextEl = replyItem.querySelector('.msg-text');
    if (rMsgTextEl) {
        rMsgTextEl.dataset.rawPreview = rPreviewText;
        if (rIsLong) rMsgTextEl.dataset.full = rMessage;
    }
    applyTwemoji(replyItem);
    return replyItem;
}

/**
 * Memperbarui elemen DOM item balasan secara in-place.
 */
export function updateReplyItemElement(existingReply, rDoc, parentName = '') {
    const rData = rDoc.data();
    const rLikes = Number(rData.likes) || 0;
    const likedReplies = getSafeLocalStorageArray('liked_replies');
    const isReplyLiked = likedReplies.includes(rDoc.id);

    const rMessage = rData.message || '';
    const rIsLong = rMessage.length > 180;
    const rPreviewText = rIsLong ? getTruncatedText(rMessage, 180) : rMessage;

    const rFullDate = formatGuestbookDate(rData.timestamp);

    const rHeader = existingReply.querySelector(':scope > .gb-header-row > .gb-info > .gb-top-row') || existingReply.querySelector('.gb-header-row > .gb-info > .gb-top-row');
    const rNameEl = rHeader ? rHeader.querySelector('.gb-name') : existingReply.querySelector('.gb-name');
    if (rNameEl) rNameEl.textContent = rData.name || 'Tamu';

    const rTimeEl = existingReply.querySelector('.gb-time');
    if (rTimeEl) rTimeEl.textContent = rFullDate;

    const cleanReplyTo = (rData.replyTo || '').replace(/^@/, '').trim();

    const rMsgContainer = existingReply.querySelector('.gb-message');
    const rMsgTextEl = rMsgContainer?.querySelector('.msg-text');
    const rReadMoreBtn = rMsgContainer?.querySelector('.read-more-btn');
    const rIsExpanded = Boolean(rMsgTextEl && (rMsgTextEl.dataset.expanded === 'true' || (rReadMoreBtn && rReadMoreBtn.dataset.expanded === 'true')));
    if (rMsgContainer) {
        rMsgContainer.classList.toggle('short-msg', isShortOrRaggedMessage(rIsExpanded ? rMessage : rPreviewText));
        const mentionEl = rMsgContainer.querySelector('.reply-to-mention');

        if (cleanReplyTo) {
            if (!mentionEl) {
                const newMention = document.createElement('span');
                newMention.className = 'reply-to-mention';
                newMention.textContent = `@${cleanReplyTo}`;
                rMsgContainer.prepend(newMention);
            } else {
                mentionEl.textContent = `@${cleanReplyTo}`;
            }
        } else if (mentionEl) {
            mentionEl.remove();
        }
    }

    if (rMsgTextEl) {
        if (rIsLong) {
            rMsgTextEl.dataset.full = rMessage;
            if (!rIsExpanded && rMsgTextEl.dataset.rawPreview !== rPreviewText) {
                rMsgTextEl.dataset.rawPreview = rPreviewText;
                rMsgTextEl.textContent = rPreviewText;
                applyTwemoji(rMsgTextEl);
            }
        } else {
            delete rMsgTextEl.dataset.full;
            delete rMsgTextEl.dataset.expanded;
            if (rReadMoreBtn) rReadMoreBtn.remove();
            if (rMsgTextEl.dataset.rawPreview !== rMessage) {
                rMsgTextEl.dataset.rawPreview = rMessage;
                rMsgTextEl.textContent = rMessage;
                applyTwemoji(rMsgTextEl);
            }
        }
    }

    const rReplyBtn = existingReply.querySelector('.reply-btn');
    if (rReplyBtn) {
        rReplyBtn.dataset.name = rData.name || 'Tamu';
        rReplyBtn.dataset.isSubreply = 'true';
    }

    const rLikeBtn = existingReply.querySelector('.like-btn');
    if (rLikeBtn) {
        rLikeBtn.dataset.likes = rLikes;
        rLikeBtn.setAttribute('aria-label', isReplyLiked ? 'Batal menyukai balasan ini' : 'Sukai balasan ini');
        const countSpan = rLikeBtn.querySelector('.like-count');
        if (countSpan) {
            countSpan.textContent = rLikes > 0 ? rLikes : '';
            countSpan.classList.toggle('liked', isReplyLiked);
        }
        const icon = rLikeBtn.querySelector('i');
        if (icon) icon.className = `bi ${isReplyLiked ? 'bi-heart-fill' : 'bi-heart'}`;
    }

    const rVerifiedIcon = rHeader ? rHeader.querySelector('.verified-icon') : existingReply.querySelector('.verified-icon');
    const isVerified = Boolean(rData.isMempelaiReply || rData.isMempelai);
    if (isVerified && !rVerifiedIcon && rNameEl) {
        const icon = document.createElement('i');
        icon.className = 'bi bi-patch-check-fill verified-icon';
        rNameEl.after(icon);
    } else if (!isVerified && rVerifiedIcon) {
        rVerifiedIcon.remove();
    }
}

/**
 * Membuat elemen DOM kartu ucapan buku tamu.
 */
export function createMessageElement(docSnap, isInitial = false, isPinnedContainer = false) {
    const data = docSnap.data();
    const docId = docSnap.id;
    const likedMessages = getSafeLocalStorageArray('liked_messages');
    const isPinned = data.isPinned === true;

    const date = formatGuestbookDate(data.timestamp);

    const statusClass = data.status === 'Hadir' ? 'status-hadir' : 'status-absen';
    const message = data.message || '';
    const isLong = message.length > 180;
    const previewText = isLong ? getTruncatedText(message, 180) : message;
    const likes = Number(data.likes) || 0;
    const replyCount = Number(data.replyCount) || 0;
    const isAlreadyLiked = likedMessages.includes(docId);

    const safeName = escapeHTML(data.name || 'Tamu');
    const safeStatus = escapeHTML(data.status || 'Hadir');
    const safePreview = escapeHTML(previewText);
    const safeDocId = escapeHTML(docId);
    const isShort = isShortOrRaggedMessage(previewText);

    const item = document.createElement('div');
    item.id = isPinnedContainer ? `pinned-msg-${docId}` : `msg-${docId}`;
    item.dataset.id = docId;
    item.className = `guestbook-item ${isPinned ? 'is-pinned ' : ''}${isInitial ? 'fade-in-up' : ''}`;
    item.innerHTML = `
        <div class="gb-header-row">
            <div class="gb-avatar">
                <i class="bi bi-person-circle" aria-hidden="true"></i>
            </div>
            <div class="gb-info">
                <div class="gb-top-row">
                    <span class="gb-name">${safeName}</span>${data.isMempelai ? '<i class="bi bi-patch-check-fill verified-icon" aria-hidden="true"></i>' : ''}
                    <span class="status-badge ${statusClass}">${safeStatus}</span>
                    <span class="gb-pinned-icon ${isPinned ? 'show' : ''}" title="Pesan Disematkan" aria-label="Pesan Disematkan"><i class="bi bi-pin-angle-fill" aria-hidden="true"></i></span>
                    <div class="gb-admin-actions">
                        <button class="pin-btn ${isPinned ? 'pinned' : ''}" data-id="${safeDocId}" data-pinned="${isPinned}" title="${isPinned ? 'Lepas Sematan' : 'Sematkan Ucapan'}" aria-label="${isPinned ? 'Lepas sematan ucapan' : 'Sematkan ucapan'}">
                            <i class="bi ${isPinned ? 'bi-pin-angle-fill' : 'bi-pin-angle'}" aria-hidden="true"></i>
                        </button>
                        <button class="delete-btn" data-id="${safeDocId}" title="Hapus Ucapan" aria-label="Hapus ucapan"><i class="bi bi-trash" aria-hidden="true"></i></button>
                    </div>
                </div>
                <div class="gb-meta">
                    <span class="gb-time">${date}</span>
                </div>
            </div>
        </div>
        <div class="gb-message${isShort ? ' short-msg' : ''}"><span class="msg-text">${safePreview}</span>${isLong ? '<button type="button" class="read-more-btn" aria-label="Baca selengkapnya">selengkapnya</button>' : ''}</div>
        <div class="gb-actions">
            <button class="reply-btn" data-id="${safeDocId}" data-name="${safeName}" data-is-subreply="false">Balas</button>
            <button class="like-btn" data-id="${safeDocId}" data-likes="${likes}" aria-label="${isAlreadyLiked ? 'Batal menyukai ucapan ini' : 'Sukai ucapan ini'}">
                <i class="bi ${isAlreadyLiked ? 'bi-heart-fill' : 'bi-heart'}" aria-hidden="true"></i> <span class="like-count ${isAlreadyLiked ? 'liked' : ''}">${likes > 0 ? likes : ''}</span>
            </button>
        </div>
        ${(replyCount > 0) ? `
        <div class="reply-toggle-container">
            <div id="reply-content-${safeDocId}" class="gb-reply fade-in-text" style="display: none;"></div>
            <button class="view-reply-btn" data-id="${safeDocId}" data-count="${replyCount}" data-parent-name="${safeName}">
                <i class="bi bi-arrow-return-right" aria-hidden="true"></i> Lihat ${replyCount} balasan lainnya
            </button>
        </div>
        ` : ''}
    `;
    const msgTextEl = item.querySelector('.msg-text');
    if (msgTextEl) {
        msgTextEl.dataset.rawPreview = previewText;
        if (isLong) msgTextEl.dataset.full = message;
    }
    applyTwemoji(item);
    return item;
}

/**
 * Memperbarui elemen DOM kartu ucapan secara in-place.
 */
export function updateMessageElement(existingItem, docSnap, onCleanupReplyListener) {
    const data = docSnap.data();
    const isPinned = data.isPinned === true;
    const date = formatGuestbookDate(data.timestamp);

    const statusClass = data.status === 'Hadir' ? 'status-hadir' : 'status-absen';
    const message = data.message || '';
    const isLong = message.length > 180;
    const previewText = isLong ? getTruncatedText(message, 180) : message;
    const likes = Number(data.likes) || 0;
    const replyCount = Number(data.replyCount) || 0;
    const safeDocId = escapeHTML(docSnap.id);
    const likedMessages = getSafeLocalStorageArray('liked_messages');
    const isAlreadyLiked = likedMessages.includes(docSnap.id);

    existingItem.classList.toggle('is-pinned', isPinned);

    let pinnedIcon = existingItem.querySelector('.gb-pinned-icon');
    if (!pinnedIcon) {
        const topRow = existingItem.querySelector(':scope > .gb-header-row > .gb-info > .gb-top-row') || existingItem.querySelector('.gb-header-row > .gb-info > .gb-top-row');
        const adminActions = topRow?.querySelector('.gb-admin-actions');
        if (topRow) {
            pinnedIcon = document.createElement('span');
            pinnedIcon.className = `gb-pinned-icon ${isPinned ? 'show' : ''}`;
            pinnedIcon.title = 'Pesan Disematkan';
            pinnedIcon.setAttribute('aria-label', 'Pesan Disematkan');
            pinnedIcon.innerHTML = '<i class="bi bi-pin-angle-fill"></i>';
            if (adminActions) {
                topRow.insertBefore(pinnedIcon, adminActions);
            } else {
                topRow.appendChild(pinnedIcon);
            }
        }
    } else {
        pinnedIcon.classList.toggle('show', isPinned);
    }

    const pinBtn = existingItem.querySelector('.pin-btn');
    if (pinBtn) {
        pinBtn.dataset.pinned = isPinned;
        pinBtn.classList.toggle('pinned', isPinned);
        pinBtn.title = isPinned ? 'Lepas Sematan' : 'Sematkan Ucapan';
        pinBtn.setAttribute('aria-label', isPinned ? 'Lepas sematan ucapan' : 'Sematkan ucapan');
        const pinIcon = pinBtn.querySelector('i');
        if (pinIcon) {
            pinIcon.className = `bi ${isPinned ? 'bi-pin-angle-fill' : 'bi-pin-angle'}`;
        }
    }

    const mainHeader = existingItem.querySelector(':scope > .gb-header-row > .gb-info > .gb-top-row') || existingItem.querySelector('.gb-header-row > .gb-info > .gb-top-row');
    const nameEl = mainHeader ? mainHeader.querySelector('.gb-name') : existingItem.querySelector('.gb-name');
    if (nameEl) nameEl.textContent = data.name;

    const verifiedIcon = mainHeader ? mainHeader.querySelector('.verified-icon') : null;
    if (data.isMempelai && !verifiedIcon && nameEl) {
        const icon = document.createElement('i');
        icon.className = 'bi bi-patch-check-fill verified-icon';
        nameEl.after(icon);
    } else if (!data.isMempelai && verifiedIcon) {
        verifiedIcon.remove();
    }

    const badgeEl = mainHeader ? mainHeader.querySelector('.status-badge') : existingItem.querySelector('.status-badge');
    if (badgeEl) {
        badgeEl.textContent = data.status;
        badgeEl.className = `status-badge ${statusClass}`;
    }

    const timeEl = existingItem.querySelector(':scope > .gb-header-row > .gb-info > .gb-meta > .gb-time') || existingItem.querySelector('.gb-time');
    if (timeEl) timeEl.textContent = date;

    const msgContainer = existingItem.querySelector(':scope > .gb-message') || existingItem.querySelector('.gb-message');
    const msgTextEl = msgContainer?.querySelector('.msg-text');
    const readMoreBtn = msgContainer?.querySelector('.read-more-btn');
    const isExpanded = Boolean(msgTextEl && (msgTextEl.dataset.expanded === 'true' || (readMoreBtn && readMoreBtn.dataset.expanded === 'true')));
    if (msgContainer) {
        msgContainer.classList.toggle('short-msg', isShortOrRaggedMessage(isExpanded ? message : previewText));
    }
    if (msgTextEl) {
        if (isLong) {
            msgTextEl.dataset.full = message;
            if (!isExpanded && msgTextEl.dataset.rawPreview !== previewText) {
                msgTextEl.dataset.rawPreview = previewText;
                msgTextEl.textContent = previewText;
                applyTwemoji(msgTextEl);
            }
        } else {
            delete msgTextEl.dataset.full;
            delete msgTextEl.dataset.expanded;
            if (readMoreBtn) readMoreBtn.remove();
            if (msgTextEl.dataset.rawPreview !== message) {
                msgTextEl.dataset.rawPreview = message;
                msgTextEl.textContent = message;
                applyTwemoji(msgTextEl);
            }
        }
    }

    const likeBtn = existingItem.querySelector(':scope > .gb-actions > .like-btn') || existingItem.querySelector('.like-btn');
    if (likeBtn) {
        likeBtn.dataset.likes = likes;
        likeBtn.setAttribute('aria-label', isAlreadyLiked ? 'Batal menyukai ucapan ini' : 'Sukai ucapan ini');
        const countSpan = likeBtn.querySelector('.like-count');
        if (countSpan) {
            countSpan.textContent = likes > 0 ? likes : '';
            countSpan.classList.toggle('liked', isAlreadyLiked);
        }
        const icon = likeBtn.querySelector('i');
        if (icon) icon.className = `bi ${isAlreadyLiked ? 'bi-heart-fill' : 'bi-heart'}`;
    }

    const replyBtn = existingItem.querySelector(':scope > .gb-actions > .reply-btn') || existingItem.querySelector('.reply-btn');
    if (replyBtn) {
        replyBtn.dataset.name = data.name || 'Tamu';
        replyBtn.dataset.isSubreply = 'false';
    }

    const viewReplyBtn = existingItem.querySelector(':scope > .reply-toggle-container > .view-reply-btn') || existingItem.querySelector('.view-reply-btn');
    if (viewReplyBtn) {
        viewReplyBtn.dataset.count = replyCount;
        viewReplyBtn.dataset.parentName = data.name || '';
        const replyContent = existingItem.querySelector('.gb-reply');
        const isVisible = replyContent && replyContent.style.display !== 'none';
        viewReplyBtn.innerHTML = isVisible
            ? `<i class="bi bi-chevron-up" aria-hidden="true"></i> Sembunyikan balasan`
            : `<i class="bi bi-arrow-return-right" aria-hidden="true"></i> Lihat ${replyCount} balasan lainnya`;

        if (replyCount <= 0) {
            if (typeof onCleanupReplyListener === 'function') {
                onCleanupReplyListener(docSnap.id);
            }
            existingItem.querySelector('.reply-toggle-container')?.remove();
        }
    } else if (replyCount > 0) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = `
            <div class="reply-toggle-container">
                <div id="reply-content-${safeDocId}" class="gb-reply fade-in-text" style="display: none;"></div>
                <button class="view-reply-btn" data-id="${safeDocId}" data-count="${replyCount}" data-parent-name="${escapeHTML(data.name || 'Tamu')}">
                    <i class="bi bi-arrow-return-right" aria-hidden="true"></i> Lihat ${replyCount} balasan lainnya
                </button>
            </div>
        `;
        const toggleContainer = tempDiv.firstElementChild;
        if (toggleContainer) existingItem.appendChild(toggleContainer);
    }
}

/**
 * Mengaktifkan tombol "selengkapnya" dan sinkronisasi tinggi kotak ucapan.
 */
export function initGuestbookInteractionsUI() {
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.read-more-btn');
        if (btn) {
            const msgContainer = btn.closest('.gb-message');
            const msgEl = msgContainer?.querySelector('.msg-text');
            if (!msgEl) return;

            const fullText = msgEl.dataset.full || '';
            msgEl.dataset.expanded = 'true';

            msgEl.classList.remove('fade-in-text');
            void msgEl.offsetWidth;

            msgEl.textContent = fullText;
            msgEl.classList.add('fade-in-text');
            applyTwemoji(msgEl);

            if (msgContainer) {
                msgContainer.classList.toggle('short-msg', isShortOrRaggedMessage(fullText));
            }

            btn.remove();
        }
    });

    const formContainer = document.querySelector('.attendance-form-container');
    const listContainer = document.querySelector('.attendance-list-container');

    if (formContainer && listContainer) {
        const syncHeight = () => {
            if (window.innerWidth >= 768) {
                listContainer.style.height = `${formContainer.offsetHeight}px`;
            } else {
                listContainer.style.height = 'auto';
            }
        };

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(syncHeight);
            ro.observe(formContainer);
        }
        window.addEventListener('resize', syncHeight);
    }
}
