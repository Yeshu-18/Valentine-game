/**
 * Centralized Photo Locations Configuration & Safe Image URL Resolver
 *
 * Every photo slot across all 3 chapters of the game has a dedicated static file path
 * under `/public/assets/photos/...` or `/public/assets/harsha/...` with automatic
 * fallback to the existing bundled/reference photographs.
 */

const verifiedImageCache = new Map<string, boolean>();

/**
 * Checks whether an image file actually exists at `url` (verifying `content-type: image/*`
 * so Vite's SPA HTML fallback never triggers a false positive when a custom file is not uploaded yet).
 */
export async function isImageAssetAvailable(url: string): Promise<boolean> {
  if (!url) return false;
  if (verifiedImageCache.has(url)) {
    return verifiedImageCache.get(url)!;
  }
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const ok = res.ok && contentType.startsWith('image/');
    verifiedImageCache.set(url, ok);
    return ok;
  } catch {
    verifiedImageCache.set(url, false);
    return false;
  }
}

/**
 * Resolves the first available image URL from a list of candidate paths.
 */
export async function resolveFirstAvailableImageUrl(
  candidates: readonly string[],
): Promise<string | null> {
  for (const url of candidates) {
    if (await isImageAssetAvailable(url)) {
      return url;
    }
  }
  return null;
}

interface StaggeredLoadTask {
  candidates: readonly string[];
  onLoaded: (img: HTMLImageElement, resolvedUrl: string) => void;
}

const staggeredLoadQueue: StaggeredLoadTask[] = [];
let isProcessingStaggeredQueue = false;

/**
 * Loads and decodes a single candidate list off the main thread using `img.decode()`,
 * trying candidates in order without blocking the 3D render loop.
 */
async function loadAndDecodeFirstCandidate(
  candidates: readonly string[],
): Promise<{ img: HTMLImageElement; url: string } | null> {
  if (typeof Image === 'undefined') return null;

  for (const url of candidates) {
    if (!url) continue;
    // Fast-path known uploaded `.png` / `.jpg` / `.jpeg` assets without an extra HEAD round-trip,
    // while still verifying content-type if an unknown path fails.
    const cached = verifiedImageCache.get(url);
    if (cached === false) continue;

    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          verifiedImageCache.set(url, true);
          resolve(img);
        } else {
          verifiedImageCache.set(url, false);
          resolve(null);
        }
      };
      img.onerror = () => {
        verifiedImageCache.set(url, false);
        resolve(null);
      };
      img.src = url;
    });

    if (loaded) {
      if (typeof loaded.decode === 'function') {
        try {
          await loaded.decode();
        } catch {
          // Already decoded by onload
        }
      }
      return { img: loaded, url };
    }
  }
  return null;
}

function processNextStaggeredLoad(): void {
  if (isProcessingStaggeredQueue || staggeredLoadQueue.length === 0) {
    return;
  }
  isProcessingStaggeredQueue = true;
  const task = staggeredLoadQueue.shift()!;

  loadAndDecodeFirstCandidate(task.candidates)
    .then((result) => {
      if (result) {
        // Schedule canvas draw + WebGL texture upload on its own animation frame
        requestAnimationFrame(() => {
          task.onLoaded(result.img, result.url);
        });
      }
    })
    .finally(() => {
      // Leave an 85ms breathing gap (~5 frames at 60fps) between large texture uploads
      window.setTimeout(() => {
        isProcessingStaggeredQueue = false;
        processNextStaggeredLoad();
      }, 85);
    });
}

/**
 * Enqueues an image slot to be loaded and decoded asynchronously off the main thread
 * (`img.decoding = 'async'` + `img.decode()`), pacing GPU texture uploads to at most
 * 1 texture every 85ms so gameplay never stutters or drops frames.
 */
export function enqueueStaggeredImageLoad(
  candidates: readonly string[],
  onLoaded: (img: HTMLImageElement, resolvedUrl: string) => void,
): void {
  staggeredLoadQueue.push({ candidates, onLoaded });
  processNextStaggeredLoad();
}

// ============================================================================
// 1. CHAPTER I (PREQUEL) — CELL 04: THE AWAKENING
// ============================================================================
export const CELL04_DESK_PHOTO_CANDIDATES: readonly string[] = [
  '/assets/photos/cell04/desk-photo.jpg',
  '/assets/photos/cell04/desk-photo.png',
  '/assets/harsha/cell04-desk-photo.jpg',
  '/assets/harsha/photo-treasured.jpg',
];

export const CELL04_CONFESSION_SCREENSHOT_CANDIDATES: readonly string[] = [
  '/assets/photos/cell04/confession-screenshot.jpg',
  '/assets/photos/cell04/confession-screenshot.png',
  '/assets/harsha/confession-screenshot.jpg',
  '/assets/harsha/confession-screenshot.png',
];

// ============================================================================
// 2. CHAPTER II (DREAM WORLD) — ROMANTIC CARNIVAL MIDWAY, FOREST & CASTLE
// ============================================================================
export const CARNIVAL_PHOTO_BOOTH_PATHS = {
  romantic: '/assets/harsha/photo-romantic.jpg',
  playful: '/assets/harsha/photo-playful.jpg',
  treasured: '/assets/harsha/photo-treasured.jpg',
} as const;

export const CASTLE_FOUNTAIN_PORTRAIT_CANDIDATES: readonly string[] = [
  '/assets/harsha/fountain-portrait.jpg',
  '/assets/harsha/fountain-portrait.png',
  '/assets/harsha/photo-romantic.jpg',
];

export const HEARTWOOD_LAKE_MEMORY_CANDIDATES: readonly string[] = [
  '/assets/harsha/lake-memory.jpg',
  '/assets/harsha/lake-memory.png',
  '/assets/vistas/art_aurora_lake.jpg',
];

export const PORTRAIT_ATELIER_BACKDROP_CANDIDATES: readonly string[] = [
  '/assets/harsha/atelier-backdrop.jpg',
  '/assets/harsha/atelier-backdrop.png',
];

// ============================================================================
// 3. CHAPTER II (DREAM WORLD) — CASTLE FLOOR 3: THE HEART GALLERY (11 FRAMES, 1200x1600 3:4)
// ============================================================================
export const HEART_GALLERY_PORTRAIT_CANDIDATES: ReadonlyArray<readonly string[]> =
  Array.from({ length: 11 }, (_, idx) => {
    const n = idx + 1;
    return [
      `/assets/photos/heart-gallery/${n}.png`,
      `/assets/photos/heart-gallery/${n}.jpg`,
      `/assets/photos/heart-gallery/${n}.jpeg`,
      `/assets/photos/heart-gallery/portrait-${n}.jpg`,
      `/assets/photos/heart-gallery/portrait-${n}.png`,
      `/assets/photos/heart-gallery/portrait-${n}.jpeg`,
    ];
  });

// ============================================================================
// 4. CHAPTER III (SEQUEL / PRIVATE WORLD) — 360° MEMORY SKY (29 ORBITAL PHOTOS, 1600x1200 4:3)
// ============================================================================
const MEMORY_SKY_FALLBACK_POOL: readonly string[] = [
  '/assets/harsha/photo-romantic.jpg',
  '/assets/harsha/photo-treasured.jpg',
  '/assets/harsha/photo-playful.jpg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_11.55.38_0d91e902.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.07.27_38c04f45.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.07.43_45c8be2a.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.07.54_deb94ac6.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.08.06_4a77344d.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.08.16_c459e503.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.08.34_fb260cf3.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.08.47_c4696d67.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_12.09.06_4b307a0f.jpeg',
];

/**
 * 29 Orbital Memory Photographs (1600x1200 px, 4:3 landscape):
 * - 1.png .. 8.png   (or orbit-1..8,   8 photos):  Layer 1 — Inner Orbit (closest to floral arch, slow clockwise)
 * - 9.png .. 18.png  (or orbit-9..18,  10 photos): Layer 2 — Middle Orbit (wider ring, staggered heights, slow counterclockwise)
 * - 19.png .. 29.png (or orbit-19..29, 11 photos): Layer 3 — Outer Celestial Orbit (high in the sky, gentle float)
 */
export const MEMORY_SKY_ORBIT_CANDIDATES: ReadonlyArray<readonly string[]> =
  Array.from({ length: 29 }, (_, idx) => {
    const n = idx + 1;
    const fallback =
      MEMORY_SKY_FALLBACK_POOL[idx % MEMORY_SKY_FALLBACK_POOL.length];
    return [
      `/assets/photos/memory-sky/${n}.png`,
      `/assets/photos/memory-sky/${n}.jpg`,
      `/assets/photos/memory-sky/${n}.jpeg`,
      `/assets/photos/memory-sky/orbit-${n}.jpg`,
      `/assets/photos/memory-sky/orbit-${n}.png`,
      `/assets/photos/memory-sky/orbit-${n}.jpeg`,
      fallback,
    ];
  });


