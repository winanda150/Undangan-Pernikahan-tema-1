/**
 * ============================================================================
 * 🖋️ UTILITAS TEKS BUKU TAMU, TWEMOJI & FORMAT TANGGAL
 * ============================================================================
 */

/**
 * Mengubah emoji Unicode menjadi SVG vektor seragam ala WhatsApp via Twemoji.
 */
export function applyTwemoji(el) {
    if (typeof twemoji !== 'undefined' && el) {
        try {
            twemoji.parse(el, {
                folder: 'svg',
                ext: '.svg',
                base: 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/'
            });
        } catch (e) {
            console.warn('Twemoji parse note:', e);
        }
    }
}

/**
 * Memotong teks panjang pada batas kata secara aman (menjaga surrogate pair emoji).
 */
export function getTruncatedText(str, maxLength = 180) {
    if (!str || str.length <= maxLength) return str || '';
    const sub = str.substring(0, maxLength);
    const lastSpace = sub.lastIndexOf(' ');
    let end = (lastSpace > maxLength - 35) ? lastSpace : maxLength;
    if (end > 0) {
        const lastCode = str.charCodeAt(end - 1);
        if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
            end--;
        }
    }
    return str.substring(0, end) + '...';
}

/**
 * Menentukan apakah pesan sebaiknya rata kiri agar bebas celah renggang (gapless typography).
 */
export function isShortOrRaggedMessage(text) {
    if (!text) return true;
    const trimmed = text.trim();
    if (trimmed.length <= 85) return true;
    const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length > 1 && lines.some(l => l.length < 35)) return true;
    return false;
}

/**
 * Memformat timestamp Firestore menjadi tanggal & jam lokal Indonesia (WIB/WITA/WIT/GMT).
 */
export function formatGuestbookDate(rawTimestamp) {
    if (!rawTimestamp) return 'Baru saja';
    try {
        const dateObj = rawTimestamp.toDate ? rawTimestamp.toDate() : new Date(rawTimestamp);
        if (isNaN(dateObj.getTime())) return 'Baru saja';

        const offset = -dateObj.getTimezoneOffset();
        let tzLabel = 'WITA';
        if (offset === 420) {
            tzLabel = 'WIB';
        } else if (offset === 480) {
            tzLabel = 'WITA';
        } else if (offset === 540) {
            tzLabel = 'WIT';
        } else {
            const sign = offset >= 0 ? '+' : '-';
            const hours = Math.floor(Math.abs(offset) / 60);
            const mins = Math.abs(offset) % 60;
            tzLabel = `GMT${sign}${hours}${mins ? `:${mins}` : ''}`;
        }

        const dateStr = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
        const timeStr = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
        return `${dateStr} pukul ${timeStr} ${tzLabel}`;
    } catch (e) {
        return 'Baru saja';
    }
}
