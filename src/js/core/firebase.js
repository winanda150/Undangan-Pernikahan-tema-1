/**
 * ============================================================================
 * 🔥 INISIALISASI FIREBASE & CLOUD FIRESTORE (LAZY LOADED)
 * ============================================================================
 */

const firebaseConfig = (typeof WEDDING_CONFIG !== 'undefined' && WEDDING_CONFIG.firebase)
    ? WEDDING_CONFIG.firebase
    : null;

let app = null;
let db = null;
let fs = {};
let firebaseInitialized = false;
let firebaseInitPromise = null;

/**
 * Memuat Firebase SDK & menginisialisasi Firestore secara asinkron saat dibutuhkan.
 * @returns {Promise<{app: any, db: any, fs: object}>}
 */
export async function ensureFirebase() {
    if (firebaseInitialized) return { app, db, fs };
    if (!firebaseConfig || !firebaseConfig.apiKey) {
        console.warn("⚠️ Konfigurasi Firebase belum ditentukan di config.js. Fitur RSVP & Buku Tamu real-time dinonaktifkan.");
        return { app: null, db: null, fs };
    }
    if (firebaseInitPromise) return firebaseInitPromise;

    firebaseInitPromise = (async () => {
        try {
            const [appMod, fsMod] = await Promise.all([
                import("https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js"),
                import("https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js")
            ]);

            app = appMod.initializeApp(firebaseConfig);
            db = fsMod.initializeFirestore(app, {
                experimentalAutoDetectLongPolling: true,
            });

            fs = {
                collection: fsMod.collection,
                query: fsMod.query,
                orderBy: fsMod.orderBy,
                onSnapshot: fsMod.onSnapshot,
                serverTimestamp: fsMod.serverTimestamp,
                limit: fsMod.limit,
                doc: fsMod.doc,
                updateDoc: fsMod.updateDoc,
                deleteDoc: fsMod.deleteDoc,
                increment: fsMod.increment,
                startAfter: fsMod.startAfter,
                getCountFromServer: fsMod.getCountFromServer,
                getDoc: fsMod.getDoc,
                getDocs: fsMod.getDocs,
                setDoc: fsMod.setDoc,
                where: fsMod.where,
                getAggregateFromServer: fsMod.getAggregateFromServer,
                sum: fsMod.sum,
                writeBatch: fsMod.writeBatch
            };

            firebaseInitialized = true;
            return { app, db, fs };
        } catch (err) {
            firebaseInitPromise = null;
            throw err;
        }
    })();

    return firebaseInitPromise;
}

/**
 * Mengambil referensi instance Firebase/Firestore saat ini (tanpa inisialisasi ulang).
 */
export function getFirebaseInstances() {
    return { app, db, fs, isInitialized: firebaseInitialized };
}
