/**
 * ============================================================================
 * 💌 SAMPUL UNDANGAN, PARTIKEL EMAS, ENGINE AOS & KONTROLER MUSIK
 * ============================================================================
 */

import { adjustGuestNameSize } from '../core/config-hydration.js';

let aosInitialized = false;

/**
 * Menginisialisasi Animate On Scroll (AOS) secara dinamis sesuai ukuran layar.
 */
function initAOS() {
    const width = window.innerWidth;
    let aosDuration = 1100;
    let aosOffset = 90;

    if (width < 768) {
        aosOffset = 50;
        aosDuration = 900;
    } else if (width <= 1024) {
        aosOffset = 80;
        aosDuration = 900;
    }

    if (typeof AOS !== 'undefined') {
        document.documentElement.classList.remove('aos-fallback');
        AOS.init({
            duration: aosDuration,
            once: true,
            offset: aosOffset,
            easing: 'ease-in-out',
            mirror: false
        });
        aosInitialized = true;
    }
}

/**
 * Menginisialisasi tata letak cover, orientasi, animasi AOS, tombol buka undangan & musik.
 * @param {{ onOpen?: () => void }} options
 */
export function initCoverAndMusic({ onOpen } = {}) {
    const btnOpen = document.getElementById('btn-open');
    const cover = document.getElementById('cover');
    const music = document.getElementById('bg-music');
    const particlesContainer = document.getElementById('particles-container');
    const musicControl = document.getElementById('music-control');
    const musicIcon = musicControl?.querySelector('i');
    const musicStatusText = document.getElementById('music-status-text');
    let statusTimeout = null;

    const showMusicStatus = (text) => {
        if (!musicStatusText) return;
        musicStatusText.textContent = text;
        musicStatusText.classList.add('show');
        if (statusTimeout) clearTimeout(statusTimeout);
        statusTimeout = setTimeout(() => {
            musicStatusText.classList.remove('show');
        }, 2000);
    };

    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => {
            initAOS();
        }, { timeout: 2500 });
    } else {
        setTimeout(() => {
            initAOS();
        }, 1000);
    }

    window.addEventListener('load', () => {
        if (typeof AOS === 'undefined') {
            document.documentElement.classList.add('aos-fallback');
        } else if (!aosInitialized) {
            initAOS();
        }
    });

    let lastWidth = window.innerWidth;
    let lastHeight = window.innerHeight;
    let pendingOrientationSync = false;
    let resizeTimer = null;

    const handleOrientationChange = () => {
        if (!cover) return;

        const currentWidth = window.innerWidth;
        const currentHeight = window.innerHeight;
        const isOpened = cover.classList.contains('opened');
        const isWidthChanged = currentWidth !== lastWidth;
        const activeTag = document.activeElement?.tagName;
        const isFormFieldFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
        const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
        const isSignificantHeightChange = !isFormFieldFocused && !isCoarsePointer && Math.abs(currentHeight - lastHeight) > 150;
        const isRotation = isWidthChanged || pendingOrientationSync;

        if (isOpened && !isRotation && !isSignificantHeightChange) return;

        if (isOpened) {
            cover.style.height = `${currentHeight}px`;
        }

        if (window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches) {
            cover.classList.add('is-landscape');
        } else {
            cover.classList.remove('is-landscape');
        }

        adjustGuestNameSize();

        if (isWidthChanged) {
            if (!aosInitialized) {
                initAOS();
            } else if (typeof AOS !== 'undefined') {
                if (typeof AOS.refreshHard === 'function') {
                    AOS.refreshHard();
                } else if (typeof AOS.refresh === 'function') {
                    AOS.refresh();
                }
            }
        }

        if (!isOpened) {
            window.scrollTo(0, 0);
        }

        lastWidth = currentWidth;
        lastHeight = currentHeight;
        pendingOrientationSync = false;
    };

    handleOrientationChange();
    window.addEventListener('orientationchange', () => {
        pendingOrientationSync = true;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(handleOrientationChange, 250);
    });

    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(handleOrientationChange, 250);
    });

    const lowerPageSections = ['main-content', 'event-details', 'gallery', 'attendance', 'gift', 'main-footer']
        .map(id => document.getElementById(id))
        .filter(Boolean);
    const setLowerSectionsInert = (isInert) => {
        lowerPageSections.forEach(sec => {
            sec.inert = isInert;
        });
    };
    if (cover && !cover.classList.contains('opened')) {
        setLowerSectionsInert(true);
    }

    if (btnOpen && cover && music) {
        btnOpen.addEventListener('click', () => {
            music.play().catch(error => console.log("Musik tertunda oleh kebijakan browser:", error));

            if ('mediaSession' in navigator) {
                try {
                    const cfgCouple = (typeof WEDDING_CONFIG !== 'undefined' && WEDDING_CONFIG.couple) ? WEDDING_CONFIG.couple : {};
                    const coverArt = cfgCouple.mediaSessionCover || cfgCouple.coverImage1 || '';

                    const sessionMetadata = {
                        title: 'Undangan Pawiwahan',
                        artist: cfgCouple.shortName || 'Undangan Pernikahan',
                        album: 'Wedding Invitation'
                    };

                    if (coverArt) {
                        let resolvedArtUrl = coverArt;
                        try {
                            resolvedArtUrl = new URL(coverArt, window.location.href).href;
                        } catch (e) {
                            resolvedArtUrl = coverArt;
                        }
                        let mimeType = 'image/webp';
                        const artExt = (coverArt.split('.').pop() || '').split(/[#?]/)[0].toLowerCase();
                        if (artExt === 'png') mimeType = 'image/png';
                        else if (artExt === 'jpg' || artExt === 'jpeg') mimeType = 'image/jpeg';
                        sessionMetadata.artwork = [
                            { src: resolvedArtUrl, sizes: '512x512', type: mimeType }
                        ];
                    }

                    navigator.mediaSession.metadata = new MediaMetadata(sessionMetadata);
                    navigator.mediaSession.setActionHandler('play', () => {
                        music.play().catch(err => console.log("MediaSession play note:", err));
                    });
                    navigator.mediaSession.setActionHandler('pause', () => music.pause());
                } catch (mediaErr) {
                    console.log("MediaSession setup note:", mediaErr);
                }
            }

            if (musicControl) {
                musicControl.classList.add('visible');
            }

            if (particlesContainer && particlesContainer.innerHTML === "") {
                const particleCount = 40;
                const fragment = document.createDocumentFragment();
                for (let i = 0; i < particleCount; i++) {
                    const particle = document.createElement('div');
                    particle.className = 'particle';

                    const size = Math.random() * 4 + 2 + 'px';
                    const left = Math.random() * 100 + '%';
                    const duration = Math.random() * 8 + 8 + 's';
                    const delay = (Math.random() * 8) + 's';

                    particle.style.width = size;
                    particle.style.height = size;
                    particle.style.left = left;
                    particle.style.animation = `fall ${duration} linear infinite`;
                    particle.style.animationDelay = delay;

                    fragment.appendChild(particle);
                }
                particlesContainer.appendChild(fragment);
            }

            const currentHeight = cover.offsetHeight;
            cover.style.height = currentHeight + 'px';

            cover.classList.add('opened');
            setLowerSectionsInert(false);

            document.documentElement.classList.add('allow-scroll');
            document.body.classList.add('allow-scroll');

            if (typeof onOpen === 'function') {
                onOpen();
            }

            const openScrollY = window.scrollY;
            setTimeout(() => {
                if (!aosInitialized) {
                    initAOS();
                }
                if (typeof AOS !== 'undefined' && typeof AOS.refresh === 'function') {
                    AOS.refresh();
                } else {
                    document.documentElement.classList.add('aos-fallback');
                }

                const nextSection = document.getElementById('main-content');
                if (nextSection && Math.abs(window.scrollY - openScrollY) < 20) {
                    nextSection.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                }
            }, 600);
        });
    }

    if (music && musicControl && musicIcon) {
        music.addEventListener('play', () => {
            musicIcon.className = 'bi bi-volume-up-fill';
            musicControl.classList.add('playing');
            showMusicStatus('Music On');
        });
        music.addEventListener('pause', () => {
            musicIcon.className = 'bi bi-volume-mute-fill';
            musicControl.classList.remove('playing');
            showMusicStatus('Music Off');
        });

        musicControl.addEventListener('click', (e) => {
            e.stopPropagation();
            if (music.paused) {
                music.play().catch(err => console.log("Audio playback note:", err));
            } else {
                music.pause();
            }
        });
    }
}
