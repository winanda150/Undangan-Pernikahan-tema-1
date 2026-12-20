/**
 * ============================================================================
 * 📶 PENDAFTARAN SERVICE WORKER PWA
 * ============================================================================
 */

export function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || refreshing) return;
        const hasDraft = Boolean(
            document.getElementById('att-name')?.value.trim() ||
            document.getElementById('att-message')?.value.trim()
        );
        if (hasDraft) return;
        refreshing = true;
        window.location.reload();
    });

    const registerSW = () => {
        navigator.serviceWorker
            .register('./sw.js', { updateViaCache: 'none' })
            .then((registration) => {
                registration.update().catch(() => {});
            })
            .catch(err => {
                console.log('SW registration note:', err);
            });
    };

    if (document.readyState === 'complete') {
        registerSW();
    } else {
        window.addEventListener('load', registerSW);
    }
}
