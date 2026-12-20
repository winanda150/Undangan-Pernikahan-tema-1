/**
 * ============================================================================
 * ⏳ SINKRONISASI WAKTU SERVER & PENGHITUNG WAKTU MUNDUR ACARA
 * ============================================================================
 */

let serverTimeOffset = 0;
let lastServerSyncAt = 0;
const SERVER_SYNC_COOLDOWN_MS = 60000;

/**
 * Mengambil waktu server (header Date) agar countdown tetap akurat walau jam perangkat meleset.
 */
async function syncTimeWithServer() {
    if (!window.location.protocol.startsWith('http')) return;
    try {
        const start = Date.now();
        const response = await fetch(window.location.href, {
            method: 'HEAD',
            cache: 'no-store'
        });
        const serverDateStr = response.headers.get('Date');
        if (serverDateStr) {
            const serverTime = new Date(serverDateStr).getTime();
            if (!isNaN(serverTime)) {
                const end = Date.now();
                serverTimeOffset = serverTime - (start + end) / 2;
                lastServerSyncAt = end;
            }
        }
    } catch (e) {
        console.error("Gagal sinkronisasi waktu server, menggunakan waktu lokal:", e);
    }
}

function getCountdownTargetDate() {
    const eventsConfig = (typeof WEDDING_CONFIG !== 'undefined') ? WEDDING_CONFIG.events : null;
    if (!eventsConfig || !eventsConfig.countdown || typeof eventsConfig.countdown !== 'object') return 0;

    const cd = eventsConfig.countdown;
    const dateStr = (cd.date || '').trim();
    if (!dateStr) return 0;

    const timeMatch = (cd.time || '08:00').match(/(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?/);
    const timeStr = timeMatch
        ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}:${timeMatch[3] || '00'}`
        : '08:00:00';

    let tzOffset = '+08:00';
    const tzUpper = String(cd.timezone || '').trim().toUpperCase();
    if (tzUpper === 'WIB') tzOffset = '+07:00';
    else if (tzUpper === 'WITA') tzOffset = '+08:00';
    else if (tzUpper === 'WIT') tzOffset = '+09:00';
    else {
        const offsetMatch = tzUpper.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/);
        if (offsetMatch) {
            tzOffset = `${offsetMatch[1]}${offsetMatch[2].padStart(2, '0')}:${offsetMatch[3] || '00'}`;
        }
    }

    const dateParts = dateStr.split(/[-/]/);
    let normalizedDate = dateStr;
    if (dateParts.length === 3) {
        let year, month, day;
        if (dateParts[0].length === 4) {
            year = dateParts[0];
            month = dateParts[1].padStart(2, '0');
            day = dateParts[2].padStart(2, '0');
        } else if (dateParts[2].length === 4) {
            year = dateParts[2];
            month = dateParts[1].padStart(2, '0');
            day = dateParts[0].padStart(2, '0');
        } else {
            year = dateParts[0].padStart(4, '0');
            month = dateParts[1].padStart(2, '0');
            day = dateParts[2].padStart(2, '0');
        }
        normalizedDate = `${year}-${month}-${day}`;
        const yNum = Number(year);
        const mNum = Number(month);
        const dNum = Number(day);
        const checkDate = new Date(Date.UTC(yNum, mNum - 1, dNum));
        if (
            checkDate.getUTCFullYear() !== yNum ||
            checkDate.getUTCMonth() !== mNum - 1 ||
            checkDate.getUTCDate() !== dNum
        ) {
            return 0;
        }
    }

    const isoString = `${normalizedDate}T${timeStr}${tzOffset}`;
    const parsed = new Date(isoString).getTime();
    return !isNaN(parsed) ? parsed : 0;
}

/**
 * Menginisialisasi hitung mundur acara serta sinkronisasi waktu server real-time.
 */
export function initCountdown() {
    const targetDate = getCountdownTargetDate();
    const daysEl = document.getElementById("days");
    const hoursEl = document.getElementById("hours");
    const minsEl = document.getElementById("minutes");
    const secsEl = document.getElementById("seconds");
    let countdownInterval = null;

    const stopCountdownInterval = () => {
        if (countdownInterval) {
            clearInterval(countdownInterval);
            countdownInterval = null;
        }
    };

    const ensureCountdownInterval = () => {
        if (!countdownInterval) {
            countdownInterval = setInterval(updateCountdown, 1000);
        }
    };

    function updateCountdown() {
        if (!targetDate) {
            stopCountdownInterval();
            if (daysEl) daysEl.innerText = "00";
            if (hoursEl) hoursEl.innerText = "00";
            if (minsEl) minsEl.innerText = "00";
            if (secsEl) secsEl.innerText = "00";
            return;
        }

        const correctedNow = Date.now() + serverTimeOffset;
        const distance = targetDate - correctedNow;

        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        if (distance < 0) {
            stopCountdownInterval();
            if (daysEl) daysEl.innerText = "00";
            if (hoursEl) hoursEl.innerText = "00";
            if (minsEl) minsEl.innerText = "00";
            if (secsEl) secsEl.innerText = "00";
        } else {
            if (daysEl) daysEl.innerText = days.toString().padStart(2, '0');
            if (hoursEl) hoursEl.innerText = hours.toString().padStart(2, '0');
            if (minsEl) minsEl.innerText = minutes.toString().padStart(2, '0');
            if (secsEl) secsEl.innerText = seconds.toString().padStart(2, '0');
            ensureCountdownInterval();
        }
    }

    updateCountdown();

    syncTimeWithServer().then(() => {
        updateCountdown();
    });

    document.addEventListener('visibilitychange', () => {
        if (
            document.visibilityState === 'visible' &&
            targetDate &&
            (targetDate - (Date.now() + serverTimeOffset)) > 0 &&
            (Date.now() - lastServerSyncAt) >= SERVER_SYNC_COOLDOWN_MS
        ) {
            syncTimeWithServer().then(() => updateCountdown());
        }
    });
}
