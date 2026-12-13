import { SavedDriverLicense } from '../types/fleet';

export interface StoredLicensePhoto {
  name: string;
  dataUrl: string;
}

const DB_NAME = 'fleet_license_vault_db';
const DB_VERSION = 1;
const STORE_NAME = 'license_photos';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'licenseId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLicensePhotosLocal(
  licenseId: string,
  photos: StoredLicensePhoto[]
): Promise<void> {
  if (!licenseId || photos.length === 0) return;
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        licenseId,
        photos: photos.slice(0, 3).map((p) => ({
          name: p.name || 'license.jpg',
          dataUrl: p.dataUrl,
        })),
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getLicensePhotosLocal(
  licenseId: string
): Promise<StoredLicensePhoto[]> {
  if (!licenseId) return [];
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(licenseId);
      req.onsuccess = () => {
        const res = req.result as
          | { photos?: StoredLicensePhoto[] }
          | undefined;
        resolve(Array.isArray(res?.photos) ? res.photos : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteLicensePhotosLocal(licenseId: string): Promise<void> {
  if (!licenseId) return;
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(licenseId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listLicenseIdsWithPhotos(): Promise<Set<string>> {
  const db = await openVaultDb();
  if (!db) return new Set();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result)
          ? req.result.map((k) => String(k))
          : [];
        resolve(new Set(keys));
      };
      req.onerror = () => resolve(new Set());
    } catch {
      resolve(new Set());
    }
  });
}

async function computeSha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const bytes = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

function loadImgElement(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function computePerceptualDHash(dataUrl: string): Promise<string | null> {
  const img = await loadImgElement(dataUrl);
  if (!img) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);

  const gray = new Float32Array(72);
  for (let i = 0; i < 72; i++) {
    const o = i * 4;
    gray[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  }

  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const idx = y * 9 + x;
      const bit = gray[idx] > gray[idx + 1] ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitCount++;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }
  return hex;
}

export async function computeImageFingerprints(
  dataUrl: string,
  includeDHash = true
): Promise<string[]> {
  const sha = await computeSha256Hex(dataUrl);
  const result = [`sha256:${sha.slice(0, 40)}`];
  if (includeDHash) {
    const dhash = await computePerceptualDHash(dataUrl);
    if (dhash) {
      result.push(`dh:${dhash}`);
    }
  }
  return result;
}

function dHashHammingDistance(hexA: string, hexB: string): number {
  if (hexA.length !== 16 || hexB.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    if (Number.isNaN(xor)) return 64;
    dist +=
      (xor & 1) +
      ((xor >> 1) & 1) +
      ((xor >> 2) & 1) +
      ((xor >> 3) & 1);
  }
  return dist;
}

export function findMatchingSavedLicense(
  incomingFingerprints: string[],
  savedLicenses: SavedDriverLicense[]
): SavedDriverLicense | undefined {
  if (incomingFingerprints.length === 0 || savedLicenses.length === 0) {
    return undefined;
  }

  const incomingShas = new Set(
    incomingFingerprints.filter((f) => f.startsWith('sha256:'))
  );
  const incomingDHashes = incomingFingerprints
    .filter((f) => f.startsWith('dh:'))
    .map((f) => f.slice(3));

  // Pass 1: Exact SHA-256 or exact dHash match
  for (const lic of savedLicenses) {
    const fps = lic.photoFingerprints || [];
    for (const fp of fps) {
      if (incomingShas.has(fp)) return lic;
      if (fp.startsWith('dh:') && incomingDHashes.includes(fp.slice(3))) {
        return lic;
      }
    }
  }

  // Pass 2: Near-identical perceptual dHash match (e.g. WhatsApp recompressed copy of the same photo)
  let bestMatch: SavedDriverLicense | undefined;
  let bestDist = 3; // strict threshold <= 2 bits out of 64 to avoid matching different cards with similar framing
  for (const lic of savedLicenses) {
    const fps = lic.photoFingerprints || [];
    for (const fp of fps) {
      if (!fp.startsWith('dh:')) continue;
      const storedHex = fp.slice(3);
      for (const incHex of incomingDHashes) {
        const dist = dHashHammingDistance(incHex, storedHex);
        if (dist < bestDist) {
          bestDist = dist;
          bestMatch = lic;
        }
      }
    }
  }

  return bestMatch;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates a high-contrast, ultra-legible Arabic PNG license summary card
 * combining verified text fields and saved license photos (when available locally)
 * so sharing on WhatsApp or re-uploading later is always crisp and effortless to read.
 */
export async function renderDigitalLicenseCardPng(
  license: SavedDriverLicense,
  photos: StoredLicensePhoto[] = []
): Promise<string> {
  const validImgs = (
    await Promise.all(photos.slice(0, 3).map((p) => loadImgElement(p.dataUrl)))
  ).filter((im): im is HTMLImageElement => im !== null);

  const width = 1200;
  const headerAndFieldsHeight = 520;
  const photoSectionHeight = validImgs.length > 0 ? 390 : 0;
  const footerHeight = 70;
  const height = headerAndFieldsHeight + photoSectionHeight + footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Crisp bright white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Top Header Bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, 118);

  const companyName =
    license.company === 'bustan'
      ? 'شركة البستان للمطاحن'
      : 'شركة مناسك للإستيراد والتصدير';

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Cairo", "Tahoma", Arial, sans-serif';
  ctx.fillText('بطاقة بيانات رخصة سائق', width - 48, 54);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 22px "Cairo", "Tahoma", Arial, sans-serif';
  ctx.fillText(companyName, width - 48, 92);

  if (license.truckCode) {
    ctx.textAlign = 'left';
    drawRoundedRect(ctx, 48, 30, 175, 58, 12);
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(license.truckCode, 48 + 87.5, 68);
  }

  // Main Structured Info Card
  ctx.textAlign = 'right';
  drawRoundedRect(ctx, 44, 146, width - 88, 344, 18);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  const drawFieldRow = (
    label: string,
    value: string,
    xRight: number,
    yTop: number,
    fontSize = 32
  ) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 21px "Cairo", "Tahoma", Arial, sans-serif';
    ctx.fillText(label, xRight, yTop);

    ctx.fillStyle = '#0f172a';
    ctx.font = `bold ${fontSize}px "Cairo", "Tahoma", Arial, sans-serif`;
    ctx.fillText(value || '—', xRight, yTop + 44);
  };

  drawFieldRow('اسم السائق الكامل (رخصة القيادة)', license.driverName, width - 80, 194, 34);

  // Horizontal divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(76, 266);
  ctx.lineTo(width - 76, 266);
  ctx.stroke();

  // 2x2 Grid below Driver Name
  drawFieldRow('رقم السيارة / القاطرة', license.vehiclePlate, width - 80, 308, 32);
  drawFieldRow('رقم المقطورة', license.trailerPlate || '—', 560, 308, 32);

  drawFieldRow('الرقم القومي', license.nationalId || '—', width - 80, 412, 28);
  drawFieldRow('ملاحظات', license.notes || 'بيانات رخصة محفوظة ومعتمدة', 560, 412, 24);

  // Optional Attached Original License Photos
  if (validImgs.length > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px "Cairo", "Tahoma", Arial, sans-serif';
    ctx.fillText('صور الرخص المرفقة', width - 48, 534);

    const gap = 20;
    const totalW = width - 96 - gap * (validImgs.length - 1);
    const slotW = totalW / validImgs.length;
    const slotH = 310;
    const yStart = 556;

    validImgs.forEach((im, idx) => {
      const slotX = 48 + idx * (slotW + gap);
      drawRoundedRect(ctx, slotX, yStart, slotW, slotH, 12);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const pad = 10;
      const availW = slotW - pad * 2;
      const availH = slotH - pad * 2;
      const ratio = Math.min(availW / im.width, availH / im.height);
      const dw = im.width * ratio;
      const dh = im.height * ratio;
      const dx = slotX + (slotW - dw) / 2;
      const dy = yStart + (slotH - dh) / 2;
      ctx.drawImage(im, dx, dy, dw, dh);
    });
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px "Cairo", "Tahoma", Arial, sans-serif';
  ctx.fillText(
    'أرشيف رخص السائقين — نظام إدارة الحركة والنقل',
    width / 2,
    height - 26
  );

  return canvas.toDataURL('image/png');
}
