import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getNativeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function triggerResizeNotifications(callback?: () => void): void {
  if (typeof window === 'undefined') return;
  const fire = () => {
    window.dispatchEvent(new Event('resize'));
    callback?.();
  };
  window.requestAnimationFrame(fire);
  window.setTimeout(fire, 80);
  window.setTimeout(fire, 240);
}

/**
 * Hook fullscreen lintas perangkat (Desktop, Android, dan iPhone/iOS Safari).
 *
 * Pada iPhone (WebKit), element.requestFullscreen() tidak didukung untuk elemen <div>/kanvas.
 * Hook ini otomatis beralih ke mode layar penuh CSS (.tp-game-fullscreen) saat Fullscreen API
 * tidak tersedia atau ditolak, sekaligus mengunci scroll halaman dan memicu resize kanvas 3D.
 */
export function useGameFullscreen(
  targetRef: RefObject<HTMLElement | null>,
  onFullscreenChange?: (active: boolean) => void
) {
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const prevBodyOverflowRef = useRef<string | null>(null);
  const prevDocOverscrollRef = useRef<string | null>(null);
  const onChangeRef = useRef(onFullscreenChange);
  onChangeRef.current = onFullscreenChange;

  const isFullscreen = nativeFullscreen || pseudoFullscreen;

  // Pantau perubahan fullscreen asli browser (standar + webkit)
  useEffect(() => {
    const handleNativeChange = () => {
      const fsEl = getNativeFullscreenElement();
      const matchesSelf = Boolean(fsEl && targetRef.current && fsEl === targetRef.current);
      setNativeFullscreen(matchesSelf);
      if (matchesSelf) {
        setPseudoFullscreen(false);
      }
      triggerResizeNotifications(() => onChangeRef.current?.(matchesSelf));
    };

    document.addEventListener('fullscreenchange', handleNativeChange);
    document.addEventListener('webkitfullscreenchange', handleNativeChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleNativeChange);
      document.removeEventListener('webkitfullscreenchange', handleNativeChange);
    };
  }, [targetRef]);

  // Kunci scroll latar belakang & tombol Escape saat mode fallback (iPhone/iOS) aktif
  useEffect(() => {
    if (!pseudoFullscreen) {
      if (prevBodyOverflowRef.current !== null) {
        document.body.style.overflow = prevBodyOverflowRef.current;
        prevBodyOverflowRef.current = null;
      }
      if (prevDocOverscrollRef.current !== null) {
        document.documentElement.style.overscrollBehavior = prevDocOverscrollRef.current;
        prevDocOverscrollRef.current = null;
      }
      return;
    }

    prevBodyOverflowRef.current = document.body.style.overflow;
    prevDocOverscrollRef.current = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPseudoFullscreen(false);
        triggerResizeNotifications(() => onChangeRef.current?.(false));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    triggerResizeNotifications(() => onChangeRef.current?.(true));

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (prevBodyOverflowRef.current !== null) {
        document.body.style.overflow = prevBodyOverflowRef.current;
        prevBodyOverflowRef.current = null;
      }
      if (prevDocOverscrollRef.current !== null) {
        document.documentElement.style.overscrollBehavior = prevDocOverscrollRef.current;
        prevDocOverscrollRef.current = null;
      }
    };
  }, [pseudoFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const el = targetRef.current as FullscreenElement | null;
    if (!el) return;

    const doc = document as FullscreenDocument;
    const currentNative = getNativeFullscreenElement();

    // Keluar dari fullscreen (asli maupun fallback iOS)
    if (currentNative || pseudoFullscreen) {
      if (currentNative) {
        try {
          if (doc.exitFullscreen) {
            await doc.exitFullscreen();
          } else if (doc.webkitExitFullscreen) {
            await doc.webkitExitFullscreen();
          }
        } catch {
          // Lanjutkan bersih-bersih state
        }
      }
      setNativeFullscreen(false);
      setPseudoFullscreen(false);
      triggerResizeNotifications(() => onChangeRef.current?.(false));
      return;
    }

    // Coba Fullscreen API asli (Desktop / Android / iPadOS)
    const requestFn = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (typeof requestFn === 'function') {
      try {
        await requestFn.call(el);
        // Pastikan benar-benar masuk fullscreen; sebagian browser iOS tidak melempar error
        if (getNativeFullscreenElement()) {
          return;
        }
      } catch {
        // Fallback ke CSS fullscreen di bawah
      }
    }

    // Fallback penuh layar untuk iPhone / iOS Safari / iframe yang membatasi Fullscreen API
    setPseudoFullscreen(true);
    triggerResizeNotifications(() => onChangeRef.current?.(true));
  }, [pseudoFullscreen, targetRef]);

  return { isFullscreen, toggleFullscreen };
}
