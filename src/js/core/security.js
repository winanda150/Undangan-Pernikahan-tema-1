/**
 * ============================================================================
 * 🛡️ KEAMANAN SISI KLIEN, SANITASI HTML & KRIPTOGRAFI SHA-256
 * ============================================================================
 */

export const VALID_NAME_REGEX = /^[a-zA-Z0-9 .,'’&\/()+\-]{2,50}$/;

/**
 * Mengaktifkan proteksi klik kanan, drag gambar, dan pintasan inspect element.
 */
export function initClientProtections() {
    document.addEventListener('contextmenu', (e) => {
        if (e.target.closest('input, textarea')) return;
        e.preventDefault();
    });

    document.addEventListener('dragstart', (e) => {
        if (e.target.tagName === 'IMG') e.preventDefault();
    });

    document.addEventListener('keydown', (e) => {
        const key = e.key ? e.key.toLowerCase() : '';
        const isDevtoolsShortcut = (e.ctrlKey && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'))
            || (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c'));
        if (
            e.key === 'F12' ||
            isDevtoolsShortcut ||
            ((e.ctrlKey || e.metaKey) && key === 'u')
        ) {
            e.preventDefault();
        }
    });
}

/**
 * Mengamankan string dari XSS dengan meng-escape karakter spesial HTML.
 */
export function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Menormalisasi tanda petik lengkung/smart punctuation dan spasi ke karakter ASCII standar.
 */
export function normalizeNameInputStr(val) {
    return String(val || '')
        .replace(/[‘’`]/g, "'")
        .replace(/[“”]/g, "'")
        .replace(/[–—]/g, '-')
        .replace(/\s/g, ' ')
        .replace(/[^a-zA-Z0-9 .,'&\/()+\-]/g, '');
}

/**
 * Membaca array dari localStorage secara aman (tahan data rusak / Private Mode).
 */
export function getSafeLocalStorageArray(key) {
    try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

/**
 * Implementasi Pure JS SHA-256 sebagai fallback pada konteks non-HTTPS lokal.
 */
function jsSha256(ascii) {
    function rightRotate(value, amount) {
        return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isPrime = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
        if (!isPrime[candidate]) {
            for (let i = 0; i < 313; i += candidate) {
                isPrime[i] = true;
            }
            hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
            k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
        }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
        const j = ascii.charCodeAt(i);
        words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((asciiBitLength / maxWord) | 0);
    words[words.length] = (asciiBitLength | 0);
    for (let j = 0; j < words.length;) {
        const w = words.slice(j, j += 16);
        const oldHash = hash.slice(0);
        for (let i = 0; i < 64; i++) {
            const w15 = w[i - 15], w2 = w[i - 2];
            const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
            const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
            w[i] = (i < 16) ? w[i] : (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            const ch = (hash[4] & hash[5]) ^ (~hash[4] & hash[6]);
            const maj = (hash[0] & hash[1]) ^ (hash[0] & hash[2]) ^ (hash[1] & hash[2]);
            const s0_h = rightRotate(hash[0], 2) ^ rightRotate(hash[0], 13) ^ rightRotate(hash[0], 22);
            const s1_h = rightRotate(hash[4], 6) ^ rightRotate(hash[4], 11) ^ rightRotate(hash[4], 25);
            const t1 = hash[7] + s1_h + ch + k[i] + w[i];
            const t2 = s0_h + maj;
            hash[7] = hash[6];
            hash[6] = hash[5];
            hash[5] = hash[4];
            hash[4] = (hash[3] + t1) | 0;
            hash[3] = hash[2];
            hash[2] = hash[1];
            hash[1] = hash[0];
            hash[0] = (t1 + t2) | 0;
        }
        for (let i = 0; i < 8; i++) {
            hash[i] = (hash[i] + oldHash[i]) | 0;
        }
    }
    for (let i = 0; i < 8; i++) {
        for (let j = 3; j + 1; j--) {
            const b = (hash[i] >> (j * 8)) & 255;
            result += ((b < 16) ? 0 : '') + b.toString(16);
        }
    }
    return result;
}

/**
 * Menghitung hash SHA-256 menggunakan Web Crypto API dengan fallback Pure JS.
 */
export async function sha256(str) {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
        try {
            const buffer = new TextEncoder().encode(str);
            const digest = await crypto.subtle.digest('SHA-256', buffer);
            return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            // Lanjut ke fallback Pure JS
        }
    }
    const utf8Bytes = new TextEncoder().encode(str);
    let utf8Str = '';
    for (let i = 0; i < utf8Bytes.length; i++) {
        utf8Str += String.fromCharCode(utf8Bytes[i]);
    }
    return jsSha256(utf8Str);
}
