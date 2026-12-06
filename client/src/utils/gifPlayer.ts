interface CachedGif {
  status: 'loading' | 'ready' | 'failed';
  frames: HTMLCanvasElement[];
  frameEnds: number[];
  totalDuration: number;
}

const gifCache = new Map<string, CachedGif>();

export const isGifSource = (src?: string): boolean => {
  if (!src) return false;
  const trimmed = src.trim();
  if (trimmed.startsWith('data:image/gif')) return true;
  if (/^https?:\/\/.+\.gif(\?|#|$)/i.test(trimmed)) return true;
  if (/^https?:\/\/(media\d*\.giphy\.com|i\.giphy\.com|media\.tenor\.com|c\.tenor\.com)\//i.test(trimmed)) {
    return true;
  }
  return false;
};

const dataUrlToArrayBuffer = (dataUrl: string): ArrayBuffer => {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
};

const hasGifMagicHeader = (buffer: ArrayBuffer): boolean => {
  if (buffer.byteLength < 6) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  // "GIF8"
  return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
};

const decodeGifFrames = async (src: string, entry: CachedGif, onReady: () => void) => {
  try {
    let buffer: ArrayBuffer;
    if (src.startsWith('data:')) {
      buffer = dataUrlToArrayBuffer(src);
    } else {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      buffer = await res.arrayBuffer();
    }

    if (!hasGifMagicHeader(buffer)) {
      entry.status = 'failed';
      return;
    }

    const { parseGIF, decompressFrames } = await import('gifuct-js');
    const parsed = parseGIF(buffer);
    const rawFrames = decompressFrames(parsed, true);
    if (!rawFrames || rawFrames.length === 0) {
      entry.status = 'failed';
      return;
    }

    const width = Math.max(1, parsed.lsd.width || rawFrames[0].dims.width);
    const height = Math.max(1, parsed.lsd.height || rawFrames[0].dims.height);

    const composite = document.createElement('canvas');
    composite.width = width;
    composite.height = height;
    const compCtx = composite.getContext('2d', { willReadFrequently: true });
    if (!compCtx) {
      entry.status = 'failed';
      return;
    }

    const patchCanvas = document.createElement('canvas');
    const patchCtx = patchCanvas.getContext('2d');
    if (!patchCtx) {
      entry.status = 'failed';
      return;
    }

    const frames: HTMLCanvasElement[] = [];
    const frameEnds: number[] = [];
    let runningTime = 0;

    for (const f of rawFrames) {
      const { left, top, width: fw, height: fh } = f.dims;
      let prevSnapshot: ImageData | null = null;
      if (f.disposalType === 3) {
        prevSnapshot = compCtx.getImageData(0, 0, width, height);
      }

      if (fw > 0 && fh > 0 && f.patch?.length) {
        patchCanvas.width = fw;
        patchCanvas.height = fh;
        const imgData = new ImageData(new Uint8ClampedArray(f.patch), fw, fh);
        patchCtx.putImageData(imgData, 0, 0);
        compCtx.drawImage(patchCanvas, left, top);
      }

      const frameOut = document.createElement('canvas');
      frameOut.width = width;
      frameOut.height = height;
      const outCtx = frameOut.getContext('2d');
      if (outCtx) {
        outCtx.drawImage(composite, 0, 0);
      }
      frames.push(frameOut);

      const delayMs = !f.delay || f.delay < 20 ? 100 : f.delay;
      runningTime += delayMs;
      frameEnds.push(runningTime);

      if (f.disposalType === 2) {
        compCtx.clearRect(left, top, fw, fh);
      } else if (f.disposalType === 3 && prevSnapshot) {
        compCtx.putImageData(prevSnapshot, 0, 0);
      }
    }

    entry.frames = frames;
    entry.frameEnds = frameEnds;
    entry.totalDuration = Math.max(1, runningTime);
    entry.status = 'ready';
    onReady();
  } catch {
    entry.status = 'failed';
  }
};

export const getActiveGifFrame = (src: string, onReady: () => void): HTMLCanvasElement | null => {
  let entry = gifCache.get(src);
  if (!entry) {
    entry = {
      status: 'loading',
      frames: [],
      frameEnds: [],
      totalDuration: 1,
    };
    gifCache.set(src, entry);
    void decodeGifFrames(src, entry, onReady);
    return null;
  }

  if (entry.status !== 'ready' || entry.frames.length === 0) {
    return null;
  }

  if (entry.frames.length === 1) {
    return entry.frames[0];
  }

  const elapsed = performance.now() % entry.totalDuration;
  const ends = entry.frameEnds;
  for (let i = 0; i < ends.length; i++) {
    if (elapsed < ends[i]) {
      return entry.frames[i];
    }
  }
  return entry.frames[0];
};
