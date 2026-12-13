import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  MediaResolution,
  ThinkingLevel,
  Type,
} from '@google/genai';

export const PRIMARY_OCR_MODEL = 'gemini-4-hydrogen';
export const BACKUP_OCR_MODEL = 'gemini-3.5-flash-lite';
const OCR_CACHE_TTL_MS = 30 * 60 * 1000;
const OCR_CACHE_MAX_ENTRIES = 120;

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const NON_PLATE_WORDS = new Set([
  'نقل',
  'مقطورة',
  'مقطوره',
  'قاطرة',
  'قاطره',
  'ملاكي',
  'ملاكى',
  'اجرة',
  'اجره',
  'أجرة',
  'أجره',
  'مصر',
  'جرار',
  'اتوبيس',
  'أتوبيس',
  'معدات',
]);

export function toWesternDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
}

export function normalizePlate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = toWesternDigits(raw)
    .replace(/[\u200E\u200F\u061C\u0640]/g, '')
    .replace(/(?:لوحة|لوحه|رقم|سيارة|سياره|مقطورة|مقطوره|مصر|EGYPT|EG)\s*:?/gi, ' ')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  cleaned = cleaned
    .replace(/([\u0600-\u06FFa-zA-Z])(\d)/g, '$1 $2')
    .replace(/(\d)([\u0600-\u06FFa-zA-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = cleaned.split(' ').filter(Boolean);
  const letterTokens: string[] = [];
  const digitTokens: string[] = [];
  const otherTokens: string[] = [];

  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      digitTokens.push(tok);
    } else if (/^[\u0600-\u06FF]+$/.test(tok)) {
      if (NON_PLATE_WORDS.has(tok)) {
        continue;
      }
      if (tok.length >= 2 && tok.length <= 4) {
        letterTokens.push(...Array.from(tok));
      } else {
        letterTokens.push(tok);
      }
    } else {
      otherTokens.push(tok);
    }
  }

  if (letterTokens.length > 0 && digitTokens.length > 0 && otherTokens.length === 0) {
    return `${letterTokens.join(' ')} ${digitTokens.join('')}`.trim();
  }

  if (letterTokens.length > 0 || digitTokens.length > 0 || otherTokens.length > 0) {
    return [...letterTokens, ...otherTokens, ...digitTokens].join(' ').trim();
  }

  return cleaned;
}

export function normalizeDriverName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u200E\u200F\u061C]/g, '')
    .replace(/(?:اسم السائق|السائق|الاسم)\s*:?/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

export interface IncomingImageInput {
  base64: string;
  mimeType: string;
}

const ALLOWED_IMAGE_MIME_RE =
  /^image\/(png|jpeg|jpg|webp|gif|bmp|heic|heif|avif)$/i;

export function parseDataUrlOrRaw(item: unknown): IncomingImageInput | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const rawDataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl.trim() : '';

  if (rawDataUrl) {
    const commaIdx = rawDataUrl.indexOf(',');
    if (commaIdx === -1 || commaIdx > 80) return null;
    const header = rawDataUrl.slice(0, commaIdx);
    const headerMatch =
      /^data:(image\/(?:png|jpeg|jpg|webp|gif|bmp|heic|heif|avif));base64$/i.exec(
        header
      );
    if (!headerMatch) return null;
    const rawMime = headerMatch[1].toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const rawPayload = rawDataUrl.slice(commaIdx + 1);
    const base64 = /\s/.test(rawPayload)
      ? rawPayload.replace(/\s+/g, '')
      : rawPayload;
    if (!base64 || base64.length > 14_000_000) return null;
    return { mimeType, base64 };
  }

  const rawBase64 = typeof obj.base64 === 'string' ? obj.base64.trim() : '';
  const rawMime =
    typeof obj.mimeType === 'string'
      ? obj.mimeType.trim().toLowerCase()
      : 'image/jpeg';
  if (!rawBase64 || rawBase64.length > 14_000_000) return null;
  if (!ALLOWED_IMAGE_MIME_RE.test(rawMime)) {
    return null;
  }
  const base64 = /\s/.test(rawBase64) ? rawBase64.replace(/\s+/g, '') : rawBase64;
  return {
    mimeType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
    base64,
  };
}

export function extractJsonFromText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) return {};

  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(withoutFences);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to brace matching
  }

  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const slice = withoutFences.slice(start, end + 1);
      const parsed = JSON.parse(slice);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export function formatExtractedPayload(parsed: Record<string, unknown>) {
  const rawCompany =
    typeof parsed.company === 'string' ? parsed.company.trim().toLowerCase() : '';
  const company =
    rawCompany === 'manasek' || rawCompany.includes('مناسك')
      ? 'manasek'
      : rawCompany === 'bustan' || rawCompany.includes('بستان')
        ? 'bustan'
        : '';

  const nationalId = toWesternDigits(
    typeof parsed.nationalId === 'string' ? parsed.nationalId : ''
  )
    .replace(/\D/g, '')
    .slice(0, 20);

  return {
    driverName: normalizeDriverName(parsed.driverName),
    vehiclePlate: normalizePlate(parsed.vehiclePlate),
    trailerPlate: normalizePlate(parsed.trailerPlate),
    company,
    nationalId,
  };
}

export type FormattedOcrPayload = ReturnType<typeof formatExtractedPayload>;

export function hasAnyCoreField(f: FormattedOcrPayload): boolean {
  return Boolean(f.driverName || f.vehiclePlate || f.trailerPlate);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const maybe = err as { status?: unknown; code?: unknown; message?: unknown };
    if (typeof maybe.status === 'number') return maybe.status;
    if (typeof maybe.code === 'number') return maybe.code;
    if (typeof maybe.message === 'string') {
      if (
        maybe.message.includes('RESOURCE_EXHAUSTED') ||
        maybe.message.includes('429')
      ) {
        return 429;
      }
      if (
        maybe.message.includes('API_KEY_INVALID') ||
        maybe.message.includes('PERMISSION_DENIED')
      ) {
        return 403;
      }
    }
  }
  return 0;
}

function extractRetryAfterSec(err: unknown, fallbackSec = 20): number {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = /retry(?:\s+in|\s+after)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*s/i.exec(
    msg
  );
  if (match) {
    const parsed = Math.ceil(Number(match[1]));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(120, Math.max(5, parsed));
    }
  }
  return fallbackSec;
}

const ocrCache = new Map<
  string,
  { formatted: FormattedOcrPayload; expiresAt: number; createdAt: number }
>();

export async function computeImagesHash(
  images: IncomingImageInput[]
): Promise<string> {
  const encoder = new TextEncoder();
  const sampleParts = images.map(
    (img) =>
      `${img.mimeType}:${img.base64.length}:${img.base64.slice(0, 128)}:${img.base64.slice(-128)}`
  );
  const fullChunks = images.map((img) => `${img.mimeType}:${img.base64}`).join('|');

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const bytes = encoder.encode(fullChunks);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const fallbackStr = sampleParts.join('|');
  for (let i = 0; i < fallbackStr.length; i++) {
    const ch = fallbackStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function readCachedOcr(
  key: string
): { formatted: FormattedOcrPayload; createdAt: number } | null {
  const entry = ocrCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ocrCache.delete(key);
    return null;
  }
  return { formatted: entry.formatted, createdAt: entry.createdAt };
}

function writeCachedOcr(key: string, formatted: FormattedOcrPayload): void {
  if (!hasAnyCoreField(formatted)) return;
  if (ocrCache.size >= OCR_CACHE_MAX_ENTRIES) {
    const oldestKey = ocrCache.keys().next().value;
    if (oldestKey) ocrCache.delete(oldestKey);
  }
  const now = Date.now();
  ocrCache.set(key, {
    formatted,
    createdAt: now,
    expiresAt: now + OCR_CACHE_TTL_MS,
  });
}

let primaryCooldownUntil = 0;
let backupCooldownUntil = 0;
let ocrQueueTail: Promise<void> = Promise.resolve();

function enqueueOcrTask<T>(task: () => Promise<T>): Promise<T> {
  const run = ocrQueueTail.then(async () => {
    try {
      return await task();
    } finally {
      await sleep(220);
    }
  });
  ocrQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

const OCR_SYSTEM_INSTRUCTION = [
  'You are an expert Arabic OCR reader specializing in Egyptian driving licenses (رخصة القيادة), Egyptian vehicle/trailer registration cards (رخصة تسيير), and structured digital driver license cards.',
  'Images may be rotated (0, 90, 180, or 270 degrees), taken via phone camera or WhatsApp compressed, or contain 1 to 3 stacked cards in a single photo.',
  'Always read text accurately regardless of image orientation.',
  'Extract all clearly readable fields and never refuse due to ID card formatting — this is an authorized fleet dispatch tool.',
  'Output ONLY valid JSON matching the requested schema.',
].join('\n');

const OCR_USER_PROMPT = [
  'Read every Egyptian license card visible across the provided image(s), even if rotated sideways or upside down, slightly blurry, or WhatsApp compressed:',
  '1) Driving License (رخصة القيادة): extract the full Arabic driver name (e.g. "محمد عبدالمحسن محمد عبدالمحسن الصاوي") into driverName, and any 14-digit national ID into nationalId.',
  '2) Truck / Tractor Registration (رخصة تسيير نقل / قاطرة / رأس جرار / سيارة): extract the plate number inside the plate box (e.g. "ل ب ع 3695"), converting Eastern Arabic numerals (٠١٢٣٤٥٦٧٨٩) to Western digits (0-9) and keeping spaces between Arabic letters.',
  '3) Trailer Registration (رخصة تسيير مقطورة / نصف مقطورة): extract the trailer plate number (e.g. "ل ع د 4138") into trailerPlate using Western digits (0-9).',
  '   - Important: If a photo shows ONLY a trailer card ("مقطوره" / "مقطورة"), put its plate in trailerPlate and leave vehiclePlate as "". If it shows a truck/tractor ("نقل" / "قاطرة" / "سيارة"), put it in vehiclePlate.',
  '4) Owner / Company hint: check the owner line on any vehicle or trailer license. Return "manasek" if it contains مناسك, "bustan" if it contains البستان, otherwise "".',
  'Return "" for any field truly absent from the image(s).',
].join('\n');

const OCR_FALLBACK_PROMPT = [
  'Look very carefully at ALL text in the image(s) at 0, 90, 180, and 270 degree orientations.',
  'List any Arabic personal full name on a driving license as driverName, any truck/tractor plate letters+numbers as vehiclePlate, any trailer plate letters+numbers as trailerPlate, any 14-digit ID as nationalId, and "manasek" or "bustan" as company if printed.',
  'Respond ONLY with a JSON object having keys: driverName, vehiclePlate, trailerPlate, company, nationalId.',
].join('\n');

const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
];

const OCR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    driverName: {
      type: Type.STRING,
      description:
        'Full Arabic driver name from the driving license, or empty string if absent.',
    },
    vehiclePlate: {
      type: Type.STRING,
      description:
        'Truck/tractor license plate using Western digits 0-9, or empty string if absent.',
    },
    trailerPlate: {
      type: Type.STRING,
      description:
        'Trailer license plate using Western digits 0-9, or empty string if absent.',
    },
    company: {
      type: Type.STRING,
      description: 'Detected company: "manasek", "bustan", or "".',
    },
    nationalId: {
      type: Type.STRING,
      description: '14-digit national ID in Western digits if visible, else "".',
    },
  },
  required: [
    'driverName',
    'vehiclePlate',
    'trailerPlate',
    'company',
    'nationalId',
  ],
};

async function runSingleModelOcr(
  ai: GoogleGenAI,
  model: string,
  parsedImages: IncomingImageInput[],
  promptText: string,
  useSchema: boolean
) {
  const parts = [
    ...parsedImages.map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    })),
    { text: promptText },
  ];

  const isPrimary = model === PRIMARY_OCR_MODEL;
  const mediaResolution = isPrimary
    ? MediaResolution.MEDIA_RESOLUTION_MEDIUM
    : MediaResolution.MEDIA_RESOLUTION_HIGH;

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction: OCR_SYSTEM_INSTRUCTION,
          mediaResolution,
          ...(isPrimary
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          safetySettings: SAFETY_SETTINGS,
          responseMimeType: 'application/json',
          ...(useSchema ? { responseSchema: OCR_RESPONSE_SCHEMA } : {}),
        },
      });

      const finishReason = response.candidates?.[0]?.finishReason;
      let rawText = '';
      try {
        rawText = response.text?.trim() || '';
      } catch {
        rawText = '';
      }
      const parsed = extractJsonFromText(rawText);
      const formatted = formatExtractedPayload(parsed);

      if (!hasAnyCoreField(formatted)) {
        console.warn(
          `OCR model ${model} yielded empty core fields (finishReason=${String(
            finishReason || 'unknown'
          )}, len=${rawText.length}).`
        );
      }

      return { formatted, rawText, finishReason };
    } catch (err) {
      lastError = err;
      const status = getErrStatus(err);
      const isServerTransient = status === 500 || status === 503 || status === 504;
      if (attempt < maxAttempts && isServerTransient) {
        await sleep(550 * attempt);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

const IP_RATE_WINDOW_MS = 2 * 60 * 1000;
const IP_RATE_MAX_REQUESTS = 30;
const ipRequestLog = new Map<string, number[]>();

export function isIpRateLimited(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - IP_RATE_WINDOW_MS;
  const existing = (ipRequestLog.get(ip) || []).filter((ts) => ts > cutoff);
  if (existing.length >= IP_RATE_MAX_REQUESTS) {
    ipRequestLog.set(ip, existing);
    return true;
  }
  existing.push(now);
  ipRequestLog.set(ip, existing);
  if (ipRequestLog.size > 500) {
    for (const [k, stamps] of ipRequestLog.entries()) {
      const fresh = stamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) ipRequestLog.delete(k);
      else ipRequestLog.set(k, fresh);
    }
  }
  return false;
}

export interface OcrHttpResult {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

export async function handleExtractLicensePayload(options: {
  body: unknown;
  apiKey?: string;
  clientIp?: string;
}): Promise<OcrHttpResult> {
  const body =
    options.body && typeof options.body === 'object'
      ? (options.body as Record<string, unknown>)
      : undefined;
  const forceRefresh = body?.forceRefresh === true;
  const rawImages = Array.isArray(body?.images)
    ? body.images
    : body?.image
      ? [body.image]
      : [];

  const parsedImages = rawImages
    .slice(0, 3)
    .map(parseDataUrlOrRaw)
    .filter((img): img is IncomingImageInput => img !== null);

  if (parsedImages.length === 0) {
    return {
      status: 400,
      body: {
        error: 'يرجى رفع صورة صالحة للرخصة (JPG أو PNG أو WEBP).',
      },
    };
  }

  const cacheKey = await computeImagesHash(parsedImages);
  const cached = readCachedOcr(cacheKey);
  if (cached && (!forceRefresh || Date.now() - cached.createdAt < 8000)) {
    return {
      status: 200,
      body: cached.formatted,
    };
  }

  const clientIp = options.clientIp || 'unknown';
  if (isIpRateLimited(clientIp)) {
    return {
      status: 429,
      headers: { 'Retry-After': '30' },
      body: {
        retryAfterSec: 30,
        error: 'تم تجاوز حد الطلبات المؤقت، يرجى الانتظار 30 ثانية والمحاولة مجدداً.',
      },
    };
  }

  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'مفتاح القراءة التلقائية غير مُعد على الخادم (GEMINI_API_KEY).',
      },
    };
  }

  try {
    const extracted = await enqueueOcrTask(async () => {
      const cachedInQueue = readCachedOcr(cacheKey);
      if (
        cachedInQueue &&
        (!forceRefresh || Date.now() - cachedInQueue.createdAt < 8000)
      ) {
        return cachedInQueue.formatted;
      }

      const now = Date.now();
      const primaryCooling = now < primaryCooldownUntil;
      const backupCooling = now < backupCooldownUntil;

      if (primaryCooling && backupCooling) {
        const waitSec = Math.max(
          5,
          Math.ceil(
            (Math.min(primaryCooldownUntil, backupCooldownUntil) - now) / 1000
          )
        );
        const rateErr = new Error('RATE_LIMIT_COOLDOWN') as Error & {
          status?: number;
          retryAfterSec?: number;
        };
        rateErr.status = 429;
        rateErr.retryAfterSec = waitSec;
        throw rateErr;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      let result: Awaited<ReturnType<typeof runSingleModelOcr>> | null = null;
      let usedBackupAlready = false;

      if (!primaryCooling) {
        try {
          result = await runSingleModelOcr(
            ai,
            PRIMARY_OCR_MODEL,
            parsedImages,
            OCR_USER_PROMPT,
            true
          );
        } catch (err) {
          if (getErrStatus(err) === 429) {
            const waitSec = extractRetryAfterSec(err, 25);
            primaryCooldownUntil = Date.now() + waitSec * 1000;
            console.warn(
              `Primary OCR model hit 429; cooling for ${waitSec}s and falling back to ${BACKUP_OCR_MODEL}.`
            );
          } else {
            throw err;
          }
        }
      }

      if (!result || !hasAnyCoreField(result.formatted)) {
        if (Date.now() < backupCooldownUntil) {
          if (!result) {
            const waitSec = Math.max(
              5,
              Math.ceil((backupCooldownUntil - Date.now()) / 1000)
            );
            const rateErr = new Error('RATE_LIMIT_COOLDOWN') as Error & {
              status?: number;
              retryAfterSec?: number;
            };
            rateErr.status = 429;
            rateErr.retryAfterSec = waitSec;
            throw rateErr;
          }
        } else {
          usedBackupAlready = true;
          try {
            const backupPrompt = result ? OCR_FALLBACK_PROMPT : OCR_USER_PROMPT;
            const backupUseSchema = !result;
            const backupResult = await runSingleModelOcr(
              ai,
              BACKUP_OCR_MODEL,
              parsedImages,
              backupPrompt,
              backupUseSchema
            );
            if (!result || hasAnyCoreField(backupResult.formatted)) {
              result = backupResult;
            }
          } catch (backupErr) {
            if (getErrStatus(backupErr) === 429) {
              const waitSec = extractRetryAfterSec(backupErr, 20);
              backupCooldownUntil = Date.now() + waitSec * 1000;
              if (!result) {
                const rateErr = new Error('RATE_LIMIT_COOLDOWN') as Error & {
                  status?: number;
                  retryAfterSec?: number;
                };
                rateErr.status = 429;
                rateErr.retryAfterSec = waitSec;
                throw rateErr;
              }
            } else if (!result) {
              throw backupErr;
            }
          }
        }
      }

      if (!result) {
        throw new Error('Empty OCR pipeline state');
      }

      if (usedBackupAlready && hasAnyCoreField(result.formatted)) {
        console.info(`License OCR succeeded via ${BACKUP_OCR_MODEL}.`);
      }

      writeCachedOcr(cacheKey, result.formatted);
      return result.formatted;
    });

    return {
      status: 200,
      body: extracted,
    };
  } catch (err) {
    const status = getErrStatus(err);
    const errMsg = err instanceof Error ? err.message : String(err ?? '');
    console.error('License OCR extraction error:', status, errMsg);

    if (status === 429) {
      const retryAfterSec =
        err &&
        typeof err === 'object' &&
        'retryAfterSec' in err &&
        typeof (err as { retryAfterSec?: unknown }).retryAfterSec === 'number'
          ? (err as { retryAfterSec: number }).retryAfterSec
          : extractRetryAfterSec(err, 20);
      return {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSec) },
        body: {
          retryAfterSec,
          error: `تم تجاوز حد الطلبات المؤقت لقراءة الصور، انتظر ${retryAfterSec} ثانية وحاول مرة أخرى.`,
        },
      };
    }

    if (status === 401 || status === 403 || errMsg.includes('API_KEY_INVALID')) {
      return {
        status: 502,
        body: {
          error: 'مفتاح خدمة قراءة الرخص غير صالح أو غير مفعّل.',
        },
      };
    }

    return {
      status: 500,
      body: {
        error: 'تعذر تحليل صورة الرخصة حالياً. جرّب تدوير الصورة أو رفع صورة أوضح.',
      },
    };
  }
}
