import exifr from 'exifr';
import type { ImageQualitySignal, PhotoMetadata } from '../types';
import { haversineKm } from '../data/mechanicsData';

const EDITING_SOFTWARE_KEYWORDS = [
  'photoshop',
  'gimp',
  'canva',
  'snapseed',
  'picsart',
  'lightroom',
  'affinity',
  'pixelmator',
  'midjourney',
  'dall-e',
  'firefly',
  'stable diffusion',
  'rembg',
  'faceapp',
  'meitu',
  'photopea',
  'fotor',
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image for forensic analysis'));
    img.src = src;
  });
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export async function dataUrlToCompressedBlob(
  dataUrl: string,
  maxWidth = 1280,
  quality = 0.84
): Promise<{ blob: Blob; dataUrl: string }> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxWidth / Math.max(img.naturalWidth || img.width, 1));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  const outDataUrl = canvas.toDataURL('image/jpeg', quality);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode compressed JPEG'))),
      'image/jpeg',
      quality
    );
  });
  return { blob, dataUrl: outDataUrl };
}

/**
 * Computes a 64-bit Difference Hash (dHash) returned as 16-char hex string.
 * Fast, deterministic, resilient to resizing and minor compression.
 */
export async function computeDHash(dataUrl: string): Promise<{
  dHash: string;
  averageRgb: [number, number, number];
  width: number;
  height: number;
}> {
  const img = await loadImage(dataUrl);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  // 9x8 grayscale canvas for horizontal gradient comparison
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext('2d');
  if (!ctx) return { dHash: '0000000000000000', averageRgb: [128, 128, 128], width, height };
  ctx.drawImage(img, 0, 0, 9, 8);
  const data = ctx.getImageData(0, 0, 9, 8).data;

  const gray: number[] = [];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    rSum += r;
    gSum += g;
    bSum += b;
    gray.push(0.299 * r + 0.587 * g + 0.114 * b);
  }
  const pxCount = data.length / 4;

  let bits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits += gray[y * 9 + x] < gray[y * 9 + x + 1] ? '1' : '0';
    }
  }

  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }

  return {
    dHash: hex,
    averageRgb: [Math.round(rSum / pxCount), Math.round(gSum / pxCount), Math.round(bSum / pxCount)],
    width,
    height,
  };
}

/**
 * Returns Hamming distance (0..64) between two 16-char hex dHashes.
 * <= 6 indicates near-identical / duplicate / reused image.
 * <= 12 indicates highly similar framing / recycled image.
 */
export function hammingDistance(hashA: string, hashB: string): number {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hashA.length; i++) {
    const xor = parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16);
    dist += xor.toString(2).replace(/0/g, '').length;
  }
  return dist;
}

/**
 * Euclidean color distance between two RGB tuples (0..441).
 */
export function rgbDistance(a?: [number, number, number], b?: [number, number, number]): number {
  if (!a || !b) return 0;
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

/**
 * Generates an Error Level Analysis (ELA) heatmap preview + anomaly score (0-100).
 * Spliced/edited regions typically exhibit mismatched JPEG re-compression error levels.
 */
export async function computeElaForensics(dataUrl: string): Promise<{
  elaDataUrl: string;
  elaScore: number;
}> {
  try {
    const img = await loadImage(dataUrl);
    const maxW = 360;
    const scale = Math.min(1, maxW / Math.max(img.naturalWidth || img.width, 1));
    const w = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
    const h = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));

    const origCanvas = document.createElement('canvas');
    origCanvas.width = w;
    origCanvas.height = h;
    const oCtx = origCanvas.getContext('2d');
    if (!oCtx) return { elaDataUrl: dataUrl, elaScore: 10 };
    oCtx.drawImage(img, 0, 0, w, h);
    const origData = oCtx.getImageData(0, 0, w, h).data;

    // Recompress at JPEG quality 0.72 and decode back
    const recompressedUrl = origCanvas.toDataURL('image/jpeg', 0.72);
    const recompImg = await loadImage(recompressedUrl);
    const rCanvas = document.createElement('canvas');
    rCanvas.width = w;
    rCanvas.height = h;
    const rCtx = rCanvas.getContext('2d');
    if (!rCtx) return { elaDataUrl: dataUrl, elaScore: 10 };
    rCtx.drawImage(recompImg, 0, 0, w, h);
    const recompData = rCtx.getImageData(0, 0, w, h).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return { elaDataUrl: dataUrl, elaScore: 10 };
    const outImg = outCtx.createImageData(w, h);

    // Block-wise variance detects localized splicing hotspots
    const diffs: number[] = [];
    let highDiffPixels = 0;
    const blockSize = 12;
    const blockMeans: number[] = [];

    for (let i = 0; i < origData.length; i += 4) {
      const dr = Math.abs(origData[i] - recompData[i]);
      const dg = Math.abs(origData[i + 1] - recompData[i + 1]);
      const db = Math.abs(origData[i + 2] - recompData[i + 2]);
      const mag = (dr + dg + db) / 3;
      diffs.push(mag);
      if (mag > 18) highDiffPixels++;

      // False-color thermal heatmap: dark blue (clean) -> cyan -> amber -> red (anomaly)
      const amp = Math.min(255, mag * 14);
      outImg.data[i] = amp > 120 ? Math.min(255, (amp - 100) * 1.8) : Math.round(amp * 0.2);
      outImg.data[i + 1] = amp > 170 ? Math.max(0, 255 - (amp - 170) * 2.4) : Math.min(220, Math.round(amp * 1.1));
      outImg.data[i + 2] = amp < 110 ? Math.min(255, 40 + amp * 1.8) : Math.max(0, 200 - (amp - 110) * 1.8);
      outImg.data[i + 3] = 255;
    }

    for (let by = 0; by < h; by += blockSize) {
      for (let bx = 0; bx < w; bx += blockSize) {
        let sum = 0;
        let count = 0;
        for (let y = by; y < Math.min(h, by + blockSize); y++) {
          for (let x = bx; x < Math.min(w, bx + blockSize); x++) {
            sum += diffs[y * w + x];
            count++;
          }
        }
        if (count > 0) blockMeans.push(sum / count);
      }
    }

    const mean = blockMeans.reduce((a, b) => a + b, 0) / Math.max(blockMeans.length, 1);
    const variance =
      blockMeans.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(blockMeans.length, 1);
    const stdDev = Math.sqrt(variance);
    const maxBlock = Math.max(...blockMeans, 0);
    const spikeRatio = mean > 0.2 ? maxBlock / mean : 1;
    const highRatio = highDiffPixels / Math.max(diffs.length, 1);

    // Calibrated tampering anomaly score (0..100)
    let score = Math.round(Math.min(100, stdDev * 7.5 + Math.max(0, spikeRatio - 2.6) * 11 + highRatio * 220));
    score = Math.max(4, Math.min(96, score));

    outCtx.putImageData(outImg, 0, 0);
    return {
      elaDataUrl: outCanvas.toDataURL('image/jpeg', 0.8),
      elaScore: score,
    };
  } catch {
    return { elaDataUrl: dataUrl, elaScore: 12 };
  }
}

/**
 * Extracts EXIF metadata (timestamp, GPS, camera, software) and flags anomalies.
 */
export async function extractPhotoMetadata(
  file: Blob,
  width: number,
  height: number,
  source: 'upload' | 'live_camera',
  crashSite?: { lat: number; lng: number; occurredAt?: string }
): Promise<PhotoMetadata> {
  const suspiciousFlags: string[] = [];
  let parsed: Record<string, unknown> | undefined;

  try {
    parsed = (await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: false,
    })) as Record<string, unknown> | undefined;
  } catch {
    parsed = undefined;
  }

  const rawDate = parsed?.DateTimeOriginal ?? parsed?.CreateDate ?? parsed?.ModifyDate;
  const dateTimeOriginal =
    rawDate instanceof Date
      ? rawDate.toISOString()
      : typeof rawDate === 'string'
      ? rawDate
      : undefined;

  const software = typeof parsed?.Software === 'string' ? parsed.Software : undefined;
  const make = typeof parsed?.Make === 'string' ? parsed.Make : undefined;
  const model = typeof parsed?.Model === 'string' ? parsed.Model : undefined;
  const gpsLat = typeof parsed?.latitude === 'number' ? parsed.latitude : undefined;
  const gpsLng = typeof parsed?.longitude === 'number' ? parsed.longitude : undefined;

  const editedSoftwareDetected = software
    ? EDITING_SOFTWARE_KEYWORDS.some((kw) => software.toLowerCase().includes(kw))
    : false;

  if (editedSoftwareDetected && software) {
    suspiciousFlags.push(`Edited with ${software}`);
  }

  if (source === 'upload' && !dateTimeOriginal && !make && !model) {
    suspiciousFlags.push('EXIF stripped (common on WhatsApp/web downloads or screenshots)');
  }

  if (dateTimeOriginal) {
    const captureMs = new Date(dateTimeOriginal).getTime();
    if (!Number.isNaN(captureMs)) {
      const refMs = crashSite?.occurredAt ? new Date(crashSite.occurredAt).getTime() : Date.now();
      const ageDays = Math.abs(refMs - captureMs) / (1000 * 60 * 60 * 24);
      if (ageDays > 14) {
        suspiciousFlags.push(`Photo timestamp is ${Math.round(ageDays)} days away from accident date`);
      }
    }
  }

  if (gpsLat !== undefined && gpsLng !== undefined && crashSite) {
    const km = haversineKm(gpsLat, gpsLng, crashSite.lat, crashSite.lng);
    if (km > 25) {
      suspiciousFlags.push(`Photo GPS is ${km.toFixed(0)} km away from pinned crash site`);
    }
  }

  if (width < 480 || height < 320) {
    suspiciousFlags.push(`Low resolution (${width}×${height}) — possible thumbnail or scrape`);
  }

  return {
    dateTimeOriginal,
    make,
    model,
    software,
    gpsLat,
    gpsLng,
    width,
    height,
    fileSize: file.size,
    mimeType: file.type || 'image/jpeg',
    editedSoftwareDetected,
    suspiciousFlags,
  };
}

/**
 * Analyzes pixel-level visual texture, edge/crack density, entropy, rust cues,
 * and screenshot/blank-image heuristics for spam detection & damage estimation.
 */
export async function analyzeImageQualitySignal(dataUrl: string): Promise<ImageQualitySignal> {
  try {
    const img = await loadImage(dataUrl);
    const w = 160;
    const h = Math.max(80, Math.round(((img.naturalHeight || img.height) / Math.max(img.naturalWidth || img.width, 1)) * w));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) {
      return {
        entropyScore: 50,
        edgeDensity: 35,
        redRustRatio: 5,
        darkFractureRatio: 15,
        aspectIsScreenshot: false,
        isBlankOrLowInfo: false,
        brightnessMean: 120,
        visualHashTag: 'sig-default',
      };
    }
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const total = w * h;
    const hist = new Uint32Array(256);
    const lum = new Float32Array(total);

    let brightSum = 0;
    let redRust = 0;
    let darkPx = 0;

    for (let i = 0; i < total; i++) {
      const r = px[i * 4];
      const g = px[i * 4 + 1];
      const b = px[i * 4 + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = y;
      brightSum += y;
      hist[Math.min(255, Math.max(0, Math.round(y)))]++;
      if (y < 42) darkPx++;
      if (r > 110 && r > g * 1.45 && r > b * 1.6) redRust++;
    }

    let entropy = 0;
    for (let b = 0; b < 256; b++) {
      if (!hist[b]) continue;
      const p = hist[b] / total;
      entropy -= p * Math.log2(p);
    }

    // Sobel-lite gradient density indicates scratches, cracks, smashed edges
    let strongEdges = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
        const gy = Math.abs(lum[idx + w] - lum[idx - w]);
        if (gx + gy > 46) strongEdges++;
      }
    }

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const ratio = natW / Math.max(natH, 1);
    const aspectIsScreenshot = (ratio > 1.72 && ratio < 1.82 && natW >= 1080) || (ratio < 0.5 && natH >= 1500);
    const entropyScore = Math.min(100, Math.round((entropy / 7.8) * 100));
    const edgeDensity = Math.min(100, Math.round((strongEdges / total) * 320));
    const redRustRatio = Math.min(100, Math.round((redRust / total) * 280));
    const darkFractureRatio = Math.min(100, Math.round((darkPx / total) * 220));
    const brightnessMean = Math.round(brightSum / total);
    const isBlankOrLowInfo = entropyScore < 22 || edgeDensity < 6;

    return {
      entropyScore,
      edgeDensity,
      redRustRatio,
      darkFractureRatio,
      aspectIsScreenshot,
      isBlankOrLowInfo,
      brightnessMean,
      visualHashTag: `e${entropyScore}-g${edgeDensity}-d${darkFractureRatio}`,
    };
  } catch {
    return {
      entropyScore: 55,
      edgeDensity: 35,
      redRustRatio: 6,
      darkFractureRatio: 16,
      aspectIsScreenshot: false,
      isBlankOrLowInfo: false,
      brightnessMean: 120,
      visualHashTag: 'sig-fallback',
    };
  }
}
