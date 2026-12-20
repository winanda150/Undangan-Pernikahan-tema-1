/**
 * ============================================================================
 * 🖼️ GALERI FOTO, SKELETON AUTO-RETRY & LIGHTBOX INTERAKTIF
 * ============================================================================
 */

import { showToast } from '../ui/toast.js';
import { initImageRetry } from '../ui/image-retry.js';

/**
 * Menginisialisasi loading skeleton galeri, auto-retry gambar, dan seluruh interaksi Lightbox.
 */
export function initGalleryAndLightbox() {
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxClose = document.getElementById('btn-close');
    const lightboxLoader = document.getElementById('lightbox-loader');
    const btnDownload = document.getElementById('btn-download');
    const btnZoom = document.getElementById('btn-zoom');
    const btnFullscreen = document.getElementById('btn-fullscreen');
    const lightboxCounter = document.getElementById('lightbox-counter');
    const btnPrev = document.getElementById('lightbox-prev');
    const btnNext = document.getElementById('lightbox-next');

    const allGalleryImages = Array.from(document.querySelectorAll('.gallery-item img'));
    allGalleryImages.forEach(img => {
        const item = img.closest('.gallery-item');
        if (!item) return;

        const onImageDone = () => {
            img.classList.add('loaded');
            item.classList.remove('skeleton');
        };

        img._onRetryExhausted = onImageDone;

        if (img.complete && img.naturalWidth > 0) {
            onImageDone();
        } else {
            img.addEventListener('load', onImageDone, { once: true });
        }
    });

    document.querySelectorAll('img[src]:not([src=""])').forEach(initImageRetry);
    if (lightboxImg) initImageRetry(lightboxImg);

    let isZoomed = false;
    let currentScale = 1;
    let initialPinchDistance = 0;
    let initialScale = 1;
    let startX = 0, startY = 0;
    let dragStartX = 0, dragStartY = 0;
    let translateX = 0, translateY = 0;
    let isDragging = false;
    let hasDragged = false;
    let pressedOnBackdrop = false;
    let galleryImages = [];
    let isTicking = false;
    let lastTap = 0;
    let lightboxTransitionTimer = null;
    let wasPinching = false;
    let wheelTransitionTimer = null;
    let currentIndex = 0;

    const clearLightboxTransitionClasses = () => {
        if (!lightboxImg) return;
        lightboxImg.classList.remove('changing', 'slide-next-out', 'slide-next-in', 'slide-prev-out', 'slide-prev-in');
    };

    const getDistance = (touches) => {
        if (!touches || touches.length < 2) return 0;
        return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    };

    const clampPan = () => {
        if (!lightboxImg || !isZoomed) return;
        const maxX = Math.max(0, (lightboxImg.offsetWidth * currentScale - window.innerWidth) / 2);
        const maxY = Math.max(0, (lightboxImg.offsetHeight * currentScale - window.innerHeight) / 2);
        translateX = Math.min(Math.max(translateX, -maxX), maxX);
        translateY = Math.min(Math.max(translateY, -maxY), maxY);
    };

    const updateTransform = () => {
        if (lightboxImg) {
            if (isZoomed) {
                clampPan();
                lightboxImg.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${currentScale})`;
            } else {
                lightboxImg.style.transform = '';
            }
        }
        isTicking = false;
    };

    const refreshVisibleImages = () => {
        galleryImages = allGalleryImages.filter(img => {
            const parent = img.closest('.gallery-item');
            return parent && parent.offsetParent !== null;
        });
    };

    const updateZoomButtonState = (zoomed) => {
        if (!btnZoom) return;
        const label = zoomed ? "Perkecil Foto" : "Zoom Foto";
        btnZoom.innerHTML = `<i class="bi ${zoomed ? 'bi-zoom-out' : 'bi-zoom-in'}" aria-hidden="true"></i>`;
        btnZoom.title = label;
        btnZoom.setAttribute('aria-label', label);
    };

    const resetZoom = () => {
        isZoomed = false;
        currentScale = 1;
        translateX = 0;
        translateY = 0;
        isDragging = false;
        if (wheelTransitionTimer) {
            clearTimeout(wheelTransitionTimer);
            wheelTransitionTimer = null;
        }
        if (lightboxImg) {
            lightboxImg.classList.remove('zoomed');
            lightboxImg.style.transition = '';
            lightboxImg.style.transform = '';
            lightboxImg.style.cursor = 'pointer';
        }
        updateZoomButtonState(false);
    };

    const updateLightboxImage = (index, direction = null) => {
        resetZoom();
        if (lightboxTransitionTimer) {
            clearTimeout(lightboxTransitionTimer);
            lightboxTransitionTimer = null;
        }
        if (lightboxImg && typeof lightboxImg._resetRetry === 'function') {
            lightboxImg._resetRetry();
        }
        if (!galleryImages || galleryImages.length === 0 || !lightboxImg) return;

        let normalizedIndex = index;
        if (normalizedIndex < 0) normalizedIndex = galleryImages.length - 1;
        if (normalizedIndex >= galleryImages.length) normalizedIndex = 0;
        currentIndex = normalizedIndex;

        const isNext = direction === 'next';
        const isPrev = direction === 'prev';

        clearLightboxTransitionClasses();

        const outClass = isNext ? 'slide-next-out' : (isPrev ? 'slide-prev-out' : 'changing');
        const inClass = isNext ? 'slide-next-in' : (isPrev ? 'slide-prev-in' : null);

        lightboxImg.classList.add(outClass);
        if (lightboxLoader) {
            lightboxLoader.classList.add('show');
        }

        const targetIndex = currentIndex;
        const applyTargetImage = () => {
            lightboxTransitionTimer = null;
            if (!lightbox || !lightbox.classList.contains('show')) return;
            if (!galleryImages || galleryImages.length === 0 || !galleryImages[targetIndex]) return;

            if (isNext || isPrev) {
                lightboxImg.classList.remove(outClass);
                lightboxImg.classList.add(inClass);
                void lightboxImg.offsetWidth;
            }

            if (lightboxCounter) {
                lightboxCounter.textContent = `${targetIndex + 1} / ${galleryImages.length}`;
            }

            const finishErrorUI = () => {
                lightboxImg.onload = null;
                lightboxImg.onerror = null;
                lightboxImg._onRetryExhausted = null;
                clearLightboxTransitionClasses();
                if (lightboxLoader) {
                    lightboxLoader.classList.remove('show');
                }
            };

            const onImageLoaded = () => {
                lightboxImg.onload = null;
                lightboxImg.onerror = null;
                lightboxImg._onRetryExhausted = null;
                clearLightboxTransitionClasses();
                if (lightboxLoader) {
                    lightboxLoader.classList.remove('show');
                }
            };

            const onImageError = () => {
                if (lightboxImg._retryTimer) {
                    lightboxImg.classList.add('changing');
                    if (lightboxLoader) {
                        lightboxLoader.classList.add('show');
                    }
                    return;
                }
                finishErrorUI();
            };

            const nextSrc = galleryImages[targetIndex].src;
            const nextAlt = galleryImages[targetIndex].alt || 'Pratinjau Foto Galeri';
            const isSameSrc = lightboxImg.getAttribute('src') === nextSrc || lightboxImg.src === nextSrc;
            lightboxImg._onRetryExhausted = finishErrorUI;
            lightboxImg.onload = onImageLoaded;
            lightboxImg.onerror = onImageError;
            lightboxImg.src = nextSrc;
            lightboxImg.alt = nextAlt;

            if (lightboxImg.complete && lightboxImg.naturalWidth > 0) {
                onImageLoaded();
            } else if (isSameSrc && lightboxImg.complete && lightboxImg.naturalWidth === 0) {
                finishErrorUI();
            }
        };

        if (isNext || isPrev) {
            lightboxTransitionTimer = setTimeout(applyTargetImage, 300);
        } else {
            if (lightboxImg.getAttribute('src') && lightboxImg.src !== galleryImages[targetIndex].src) {
                lightboxImg.removeAttribute('src');
            }
            applyTargetImage();
        }
    };

    const toggleZoom = (mouseX = null, mouseY = null) => {
        isZoomed = !isZoomed;
        if (isZoomed) {
            const rect = lightboxImg.getBoundingClientRect();
            lightboxImg.classList.add('zoomed');
            lightboxImg.style.cursor = 'grab';
            currentScale = 2.5;

            if (mouseX !== null && mouseY !== null) {
                const centerX = rect.left + rect.width / 2;
                const centerY = rect.top + rect.height / 2;
                translateX = (centerX - mouseX) * (currentScale - 1);
                translateY = (centerY - mouseY) * (currentScale - 1);
            } else {
                translateX = 0;
                translateY = 0;
            }

            clampPan();
            lightboxImg.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${currentScale})`;
            updateZoomButtonState(true);
        } else {
            resetZoom();
        }
    };

    const handleWheelZoom = (e) => {
        if (!lightbox || !lightbox.classList.contains('show') || !lightboxImg) return;
        e.preventDefault();

        let delta = e.deltaY;
        if (e.deltaMode === 1) delta *= 30;
        else if (e.deltaMode === 2) delta *= 300;

        const zoomFactor = Math.min(Math.max(Math.exp(-delta * 0.002), 0.6), 1.6);
        const oldScale = currentScale;
        let newScale = Math.min(Math.max(oldScale * zoomFactor, 1), 4);

        if (newScale <= 1.05) {
            resetZoom();
            return;
        }

        const rect = lightboxImg.getBoundingClientRect();
        const cursorX = e.clientX;
        const cursorY = e.clientY;
        const isCursorInside = (
            cursorX >= rect.left &&
            cursorX <= rect.right &&
            cursorY >= rect.top &&
            cursorY <= rect.bottom
        );

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const focalX = isCursorInside ? cursorX : centerX;
        const focalY = isCursorInside ? cursorY : centerY;
        const scaleRatio = newScale / oldScale;

        translateX += (centerX - focalX) * (scaleRatio - 1);
        translateY += (centerY - focalY) * (scaleRatio - 1);
        currentScale = newScale;
        isZoomed = true;

        lightboxImg.style.transition = 'transform 0.08s ease-out';
        if (wheelTransitionTimer) clearTimeout(wheelTransitionTimer);
        wheelTransitionTimer = setTimeout(() => {
            if (lightboxImg && !isDragging) {
                lightboxImg.style.transition = '';
            }
            wheelTransitionTimer = null;
        }, 150);

        lightboxImg.classList.add('zoomed');
        lightboxImg.style.cursor = 'grab';
        updateZoomButtonState(true);

        if (!isTicking) {
            requestAnimationFrame(updateTransform);
            isTicking = true;
        }
    };

    if (btnZoom) {
        btnZoom.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleZoom();
        });
    }

    if (btnFullscreen && lightbox) {
        const supportsFullscreen = Boolean(lightbox.requestFullscreen || lightbox.webkitRequestFullscreen);
        if (!supportsFullscreen) {
            btnFullscreen.style.display = 'none';
        } else {
            btnFullscreen.addEventListener('click', (e) => {
                e.stopPropagation();
                const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
                if (!fsEl) {
                    const reqFs = lightbox.requestFullscreen || lightbox.webkitRequestFullscreen;
                    if (typeof reqFs === 'function') {
                        try {
                            const result = reqFs.call(lightbox);
                            if (result && typeof result.catch === 'function') {
                                result.catch(err => console.error(`Gagal mengaktifkan mode layar penuh: ${err.message}`));
                            }
                        } catch (err) {
                            console.error(`Gagal mengaktifkan mode layar penuh: ${err.message}`);
                        }
                    }
                } else {
                    const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
                    if (typeof exitFs === 'function') {
                        try {
                            const result = exitFs.call(document);
                            if (result && typeof result.catch === 'function') {
                                result.catch(err => console.error(`Gagal keluar mode layar penuh: ${err.message}`));
                            }
                        } catch (err) {
                            console.error(`Gagal keluar mode layar penuh: ${err.message}`);
                        }
                    }
                }
            });

            const updateFullscreenIcon = () => {
                const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
                const label = fsEl ? "Keluar Layar Penuh" : "Layar Penuh";
                btnFullscreen.innerHTML = `<i class="bi ${fsEl ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen'}" aria-hidden="true"></i>`;
                btnFullscreen.title = label;
                btnFullscreen.setAttribute('aria-label', label);
            };
            document.addEventListener('fullscreenchange', updateFullscreenIcon);
            document.addEventListener('webkitfullscreenchange', updateFullscreenIcon);
        }
    }

    if (lightboxImg) {
        lightboxImg.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            toggleZoom(e.clientX, e.clientY);
        });

        lightboxImg.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || !isZoomed) return;
            isDragging = true;
            hasDragged = false;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            startX = e.clientX - translateX;
            startY = e.clientY - translateY;
            lightboxImg.style.transition = 'none';
            lightboxImg.style.cursor = 'grabbing';
        });

        lightboxImg.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) {
                wasPinching = true;
                hasDragged = false;
                initialPinchDistance = getDistance(e.touches);
                initialScale = currentScale;
                isDragging = false;
                lightboxImg.style.transition = 'none';
                return;
            }

            const now = Date.now();
            const timesince = now - lastTap;
            if (timesince < 300 && timesince > 0) {
                if (e.cancelable) e.preventDefault();
                toggleZoom(e.touches[0].clientX, e.touches[0].clientY);
                lastTap = 0;
                return;
            }
            lastTap = now;

            if (!isZoomed || e.touches.length > 1) return;
            isDragging = true;
            hasDragged = false;
            dragStartX = e.touches[0].clientX;
            dragStartY = e.touches[0].clientY;
            startX = e.touches[0].clientX - translateX;
            startY = e.touches[0].clientY - translateY;
            lightboxImg.style.transition = 'none';
        }, { passive: false });

        lightboxImg.addEventListener('touchmove', (e) => {
            if (e.touches.length === 2 && initialPinchDistance > 0) {
                e.preventDefault();
                const currentDistance = getDistance(e.touches);
                const scaleFactor = currentDistance / initialPinchDistance;

                currentScale = Math.min(Math.max(initialScale * scaleFactor, 1), 4);
                isZoomed = currentScale > 1.05;

                if (isZoomed) {
                    lightboxImg.classList.add('zoomed');
                    updateZoomButtonState(true);
                } else {
                    resetZoom();
                }

                if (!isTicking) {
                    requestAnimationFrame(updateTransform);
                    isTicking = true;
                }
                return;
            }

            if (!isDragging || !isZoomed || e.touches.length > 1) return;
            if (!hasDragged && Math.hypot(e.touches[0].clientX - dragStartX, e.touches[0].clientY - dragStartY) > 4) {
                hasDragged = true;
            }
            translateX = e.touches[0].clientX - startX;
            translateY = e.touches[0].clientY - startY;
            if (!isTicking) {
                requestAnimationFrame(updateTransform);
                isTicking = true;
            }
        }, { passive: false });

        const finishTouchDrag = () => {
            isDragging = false;
            initialPinchDistance = 0;
            if (hasDragged) {
                setTimeout(() => {
                    hasDragged = false;
                }, 0);
            }
            if (lightboxImg) lightboxImg.style.transition = '';
        };

        lightboxImg.addEventListener('touchend', finishTouchDrag);
        lightboxImg.addEventListener('touchcancel', finishTouchDrag);
    }

    window.addEventListener('mousemove', (e) => {
        if (!isDragging || !isZoomed) return;
        e.preventDefault();
        if (!hasDragged && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 4) {
            hasDragged = true;
        }
        translateX = e.clientX - startX;
        translateY = e.clientY - startY;
        if (!isTicking) {
            requestAnimationFrame(updateTransform);
            isTicking = true;
        }
    });

    const stopDragging = () => {
        if (isDragging) {
            isDragging = false;
            if (hasDragged) {
                setTimeout(() => {
                    hasDragged = false;
                }, 0);
            }
            if (lightboxImg) {
                lightboxImg.style.transition = '';
                if (isZoomed) lightboxImg.style.cursor = 'grab';
            }
        }
    };

    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('blur', stopDragging);

    const downloadImage = async (url, filename) => {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                const err = new Error(`HTTP ${response.status}`);
                err.isHttpError = true;
                throw err;
            }
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch (error) {
            if (error?.isHttpError) {
                showToast('Gagal mengunduh foto. File tidak tersedia saat ini.', 'error');
                return;
            }
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    if (btnDownload) {
        btnDownload.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!galleryImages || !galleryImages[currentIndex]) return;
            const src = galleryImages[currentIndex].src;
            const rawExt = (src.split('.').pop() || '').split(/[#?]/)[0].toLowerCase();
            const extension = (rawExt.length >= 2 && rawExt.length <= 5 && /^[a-z0-9]+$/.test(rawExt)) ? rawExt : 'webp';
            downloadImage(src, `Momen_Bahagia_Ke${currentIndex + 1}.${extension}`);
        });
    }

    let lightboxResizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(lightboxResizeTimer);
        lightboxResizeTimer = setTimeout(() => {
            const prevCount = galleryImages.length;
            const activeImg = galleryImages[currentIndex] || null;
            refreshVisibleImages();
            if (lightbox && lightbox.classList.contains('show') && galleryImages.length > 0) {
                const newIdx = activeImg ? galleryImages.indexOf(activeImg) : -1;
                if (newIdx >= 0) {
                    currentIndex = newIdx;
                    if (lightboxCounter) {
                        lightboxCounter.textContent = `${currentIndex + 1} / ${galleryImages.length}`;
                    }
                } else if (prevCount !== galleryImages.length || currentIndex >= galleryImages.length) {
                    updateLightboxImage(Math.min(currentIndex, galleryImages.length - 1));
                }
                if (isZoomed) {
                    if (lightboxImg) lightboxImg.style.transition = 'none';
                    updateTransform();
                }
            }
        }, 200);
    });

    allGalleryImages.forEach((img) => {
        img.addEventListener('click', () => {
            if (!lightbox) return;
            refreshVisibleImages();

            const foundIdx = galleryImages.indexOf(img);
            currentIndex = foundIdx >= 0 ? foundIdx : 0;
            lightbox.classList.add('show');
            updateLightboxImage(currentIndex);
            document.body.classList.add('lightbox-open');
            document.documentElement.classList.add('lightbox-open');
        });
    });

    if (btnPrev) btnPrev.addEventListener('click', (e) => {
        e.stopPropagation();
        updateLightboxImage(currentIndex - 1, 'prev');
    });

    if (btnNext) btnNext.addEventListener('click', (e) => {
        e.stopPropagation();
        updateLightboxImage(currentIndex + 1, 'next');
    });

    let touchstartX = 0;
    let touchstartY = 0;
    let touchendX = 0;
    let touchendY = 0;

    if (lightbox) {
        lightbox.addEventListener('wheel', handleWheelZoom, { passive: false });

        lightbox.addEventListener('touchstart', (e) => {
            if (e.touches.length >= 2) {
                wasPinching = true;
                return;
            }
            touchstartX = e.changedTouches[0].clientX;
            touchstartY = e.changedTouches[0].clientY;
        }, { passive: true });

        lightbox.addEventListener('touchend', (e) => {
            if (wasPinching) {
                if (e.touches.length === 0) wasPinching = false;
                return;
            }
            if (isZoomed) return;

            touchendX = e.changedTouches[0].clientX;
            touchendY = e.changedTouches[0].clientY;

            const diffX = touchstartX - touchendX;
            const diffY = touchstartY - touchendY;
            const swipeThreshold = 50;

            if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > swipeThreshold) {
                if (diffX > 0) {
                    updateLightboxImage(currentIndex + 1, 'next');
                } else {
                    updateLightboxImage(currentIndex - 1, 'prev');
                }
            }
        }, { passive: true });
    }

    const closeLightbox = () => {
        if (lightboxTransitionTimer) {
            clearTimeout(lightboxTransitionTimer);
            lightboxTransitionTimer = null;
        }
        wasPinching = false;
        hasDragged = false;
        pressedOnBackdrop = false;
        resetZoom();
        clearLightboxTransitionClasses();
        if (lightboxLoader) {
            lightboxLoader.classList.remove('show');
        }
        if (lightboxImg) {
            lightboxImg._onRetryExhausted = null;
            if (typeof lightboxImg._resetRetry === 'function') {
                lightboxImg._resetRetry();
            }
        }
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
            const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
            if (typeof exitFs === 'function') {
                try {
                    const result = exitFs.call(document);
                    if (result && typeof result.catch === 'function') {
                        result.catch(err => console.log("Gagal keluar fullscreen:", err));
                    }
                } catch (err) {
                    console.log("Gagal keluar fullscreen:", err);
                }
            }
        }

        if (lightbox) lightbox.classList.remove('show');
        document.body.classList.remove('lightbox-open');
        document.documentElement.classList.remove('lightbox-open');
    };

    document.addEventListener('keydown', (e) => {
        if (!lightbox || !lightbox.classList.contains('show')) return;
        if (e.key === 'ArrowRight') {
            updateLightboxImage(currentIndex + 1, 'next');
        } else if (e.key === 'ArrowLeft') {
            updateLightboxImage(currentIndex - 1, 'prev');
        } else if (e.key === 'Escape') {
            closeLightbox();
        }
    });

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightbox) {
        lightbox.addEventListener('pointerdown', (e) => {
            pressedOnBackdrop = (e.target === lightbox);
        });
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox && pressedOnBackdrop && !hasDragged) {
                closeLightbox();
            }
            pressedOnBackdrop = false;
            hasDragged = false;
        });
    }
}
