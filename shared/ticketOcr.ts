import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  MediaResolution,
  ThinkingLevel,
  Type,
} from '@google/genai';
import {
  BACKUP_OCR_MODEL,
  computeImagesHash,
  extractJsonFromText,
  IncomingImageInput,
  isIpRateLimited,
  normalizeDriverName,
  normalizePlate,
  OcrHttpResult,
  parseDataUrlOrRaw,
  PRIMARY_OCR_MODEL,
  toWesternDigits,
} from './licenseOcr';

const TICKET_CACHE_TTL_MS = 20 * 60 * 1000;
const TICKET_CACHE_MAX_ENTRIES = 100;

export interface ExtractedTicketPayload {
  vehiclePlate: string;
  trailerPlate: string;
  driverName: string;
  vesselName: string;
  item: string;
  berth: string;
  destination: string;
  tons: number;
  date: string;
  shift: 'morning' | 'night' | '';
  ticketNumber: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanShortText(raw: unknown, maxLen = 80): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u200E\u200F\u061C]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeTicketDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = toWesternDigits(raw).trim();
  if (!cleaned) return '';

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(cleaned);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (year >= 2020 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (common in Egypt)
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(cleaned);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (year >= 2020 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function normalizeNetTons(raw: unknown): number {
  let num = 0;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string') {
    const cleaned = toWesternDigits(raw)
      .replace(/,/g, '')
      .replace(/[^\d.]/g, '');
    num = Number(cleaned);
  }
  if (!Number.isFinite(num) || num <= 0) return 0;

  // If printed in kilograms (e.g. 42500 kg), convert to metric tons
  if (num >= 500) {
    num = num / 1000;
  }
  if (num <= 0 || num > 250) return 0;
  return Number(num.toFixed(2));
}

function normalizeShift(raw: unknown): 'morning' | 'night' | '' {
  if (typeof raw !== 'string') return '';
  const v = raw.trim().toLowerCase();
  if (v === 'morning' || v.includes('صباح')) return 'morning';
  if (v === 'night' || v.includes('ليل') || v.includes('مسا')) return 'night';
  return '';
}

export function formatTicketPayload(
  parsed: Record<string, unknown>
): ExtractedTicketPayload {
  return {
    vehiclePlate: normalizePlate(parsed.vehiclePlate),
    trailerPlate: normalizePlate(parsed.trailerPlate),
    driverName: normalizeDriverName(parsed.driverName),
    vesselName: cleanShortText(parsed.vesselName, 80),
    item: cleanShortText(parsed.item, 60),
    berth: cleanShortText(parsed.berth, 40),
    destination: cleanShortText(parsed.destination, 80),
    tons: normalizeNetTons(parsed.tons),
    date: normalizeTicketDate(parsed.date),
    shift: normalizeShift(parsed.shift),
    ticketNumber: toWesternDigits(cleanShortText(parsed.ticketNumber, 30)),
  };
}

export function hasAnyTicketField(f: ExtractedTicketPayload): boolean {
  return Boolean(
    f.vehiclePlate ||
      f.trailerPlate ||
      f.tons > 0 ||
      f.vesselName ||
      f.destination ||
      f.driverName ||
      f.item
  );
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

const ticketCache = new Map<
  string,
  { formatted: ExtractedTicketPayload; expiresAt: number; createdAt: number }
>();

function readCachedTicket(
  key: string
): { formatted: ExtractedTicketPayload; createdAt: number } | null {
  const entry = ticketCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ticketCache.delete(key);
    return null;
  }
  return { formatted: entry.formatted, createdAt: entry.createdAt };
}

function writeCachedTicket(key: string, formatted: ExtractedTicketPayload): void {
  if (!hasAnyTicketField(formatted)) return;
  if (ticketCache.size >= TICKET_CACHE_MAX_ENTRIES) {
    const oldestKey = ticketCache.keys().next().value;
    if (oldestKey) ticketCache.delete(oldestKey);
  }
  const now = Date.now();
  ticketCache.set(key, {
    formatted,
    createdAt: now,
    expiresAt: now + TICKET_CACHE_TTL_MS,
  });
}

let primaryCooldownUntil = 0;
let backupCooldownUntil = 0;
let ticketQueueTail: Promise<void> = Promise.resolve();

function enqueueTicketTask<T>(task: () => Promise<T>): Promise<T> {
  const run = ticketQueueTail.then(async () => {
    try {
      return await task();
    } finally {
      await sleep(220);
    }
  });
  ticketQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

const TICKET_SYSTEM_INSTRUCTION = [
  'You are an expert Arabic & English OCR reader specializing in Egyptian port weighbridge tickets (تذكرة ميزان / وزن بسكول), bills of lading (بوليصة شحن), and truck dispatch slips (إذن صرف / أمر شغل).',
  'Images may be thermal receipts, handwritten slips, photographed at an angle, rotated (0, 90, 180, or 270 degrees), or compressed via WhatsApp.',
  'Convert all Eastern Arabic numerals (٠١٢٣٤٥٦٧٨٩) to Western digits (0-9).',
  'Output ONLY valid JSON matching the requested schema.',
].join('\n');

const TICKET_USER_PROMPT = [
  'Read the weighbridge ticket / bill of lading carefully regardless of rotation and extract:',
  '1) vehiclePlate: Truck / tractor plate number (e.g. "ل ب ع 3695") or fleet truck code if printed. Leave "" if not found.',
  '2) trailerPlate: Trailer plate number if listed separately, else "".',
  '3) driverName: Arabic driver full name if written/printed, else "".',
  '4) vesselName: Ship / vessel name (المركب / الباخرة / السفينة), else "".',
  '5) item: Commodity / cargo type (e.g. "ذرة صفراء", "بذرة صويا", "قمح", "ردة", "كسب"), else "".',
  '6) berth: Port berth / gate / warehouse number (الرصيف / المخزن / البوابة), else "".',
  '7) destination: Client / mill / factory / unloading destination (الجهة / العميل / المطحن / إلى), else "".',
  '8) tons: NET cargo weight ONLY (الوزن الصافي / الصافي / Net Weight). NEVER return Gross (القائم) or Tare (الفارغ). If printed in kg (e.g. 42500), divide by 1000 to return metric tons (42.5). If in tons (e.g. 42.50), return 42.5. Return 0 if unreadable.',
  '9) date: Receipt date formatted strictly as YYYY-MM-DD (Western digits), else "".',
  '10) shift: "morning" if time is 06:00-17:59 (or labeled صباحي), "night" if 18:00-05:59 (or labeled ليلي/مسائي), else "".',
  '11) ticketNumber: Ticket/receipt serial number if visible, else "".',
].join('\n');

const TICKET_FALLBACK_PROMPT = [
  'Carefully inspect all printed and handwritten Arabic/English text at 0, 90, 180, and 270 degree orientations.',
  'Extract JSON with keys: vehiclePlate, trailerPlate, driverName, vesselName, item, berth, destination, tons (net weight in metric tons as a number), date (YYYY-MM-DD), shift ("morning"|"night"|""), ticketNumber.',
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

const TICKET_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    vehiclePlate: {
      type: Type.STRING,
      description: 'Truck/tractor plate or truck code in Western digits, or "".',
    },
    trailerPlate: {
      type: Type.STRING,
      description: 'Trailer plate in Western digits if separately shown, else "".',
    },
    driverName: {
      type: Type.STRING,
      description: 'Driver full name if present, else "".',
    },
    vesselName: {
      type: Type.STRING,
      description: 'Ship or vessel name if present, else "".',
    },
    item: {
      type: Type.STRING,
      description: 'Commodity / cargo item name (e.g. ذرة صفراء, بذرة, قمح), else "".',
    },
    berth: {
      type: Type.STRING,
      description: 'Berth or warehouse number/name if present, else "".',
    },
    destination: {
      type: Type.STRING,
      description: 'Client, factory, mill, or destination name, else "".',
    },
    tons: {
      type: Type.NUMBER,
      description: 'Net weight in metric tons (e.g. 42.5). 0 if missing.',
    },
    date: {
      type: Type.STRING,
      description: 'Ticket date in YYYY-MM-DD format, else "".',
    },
    shift: {
      type: Type.STRING,
      description: '"morning", "night", or "".',
    },
    ticketNumber: {
      type: Type.STRING,
      description: 'Ticket or receipt serial number if visible, else "".',
    },
  },
  required: [
    'vehiclePlate',
    'trailerPlate',
    'driverName',
    'vesselName',
    'item',
    'berth',
    'destination',
    'tons',
    'date',
    'shift',
    'ticketNumber',
  ],
};

async function runSingleModelTicketOcr(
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
          systemInstruction: TICKET_SYSTEM_INSTRUCTION,
          mediaResolution,
          ...(isPrimary
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          safetySettings: SAFETY_SETTINGS,
          responseMimeType: 'application/json',
          ...(useSchema ? { responseSchema: TICKET_RESPONSE_SCHEMA } : {}),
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
      const formatted = formatTicketPayload(parsed);

      if (!hasAnyTicketField(formatted)) {
        console.warn(
          `Ticket OCR model ${model} yielded empty fields (finishReason=${String(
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

export async function handleExtractTicketPayload(options: {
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
    .slice(0, 2)
    .map(parseDataUrlOrRaw)
    .filter((img): img is IncomingImageInput => img !== null);

  if (parsedImages.length === 0) {
    return {
      status: 400,
      body: {
        error: 'يرجى رفع صورة صالحة لورقة الميزان أو البوليصة (JPG أو PNG أو WEBP).',
      },
    };
  }

  const cacheKey = `ticket:${await computeImagesHash(parsedImages)}`;
  const cached = readCachedTicket(cacheKey);
  if (cached && (!forceRefresh || Date.now() - cached.createdAt < 8000)) {
    return {
      status: 200,
      body: cached.formatted as unknown as Record<string, unknown>,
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
    const extracted = await enqueueTicketTask(async () => {
      const cachedInQueue = readCachedTicket(cacheKey);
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

      let result: Awaited<ReturnType<typeof runSingleModelTicketOcr>> | null =
        null;

      if (!primaryCooling) {
        try {
          result = await runSingleModelTicketOcr(
            ai,
            PRIMARY_OCR_MODEL,
            parsedImages,
            TICKET_USER_PROMPT,
            true
          );
        } catch (err) {
          if (getErrStatus(err) === 429) {
            const waitSec = extractRetryAfterSec(err, 25);
            primaryCooldownUntil = Date.now() + waitSec * 1000;
          } else {
            throw err;
          }
        }
      }

      if (!result || !hasAnyTicketField(result.formatted)) {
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
          try {
            const backupPrompt = result ? TICKET_FALLBACK_PROMPT : TICKET_USER_PROMPT;
            const backupUseSchema = !result;
            const backupResult = await runSingleModelTicketOcr(
              ai,
              BACKUP_OCR_MODEL,
              parsedImages,
              backupPrompt,
              backupUseSchema
            );
            if (!result || hasAnyTicketField(backupResult.formatted)) {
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
        throw new Error('Empty ticket OCR pipeline state');
      }

      writeCachedTicket(cacheKey, result.formatted);
      return result.formatted;
    });

    return {
      status: 200,
      body: extracted as unknown as Record<string, unknown>,
    };
  } catch (err) {
    const status = getErrStatus(err);
    const errMsg = err instanceof Error ? err.message : String(err ?? '');
    console.error('Ticket OCR extraction error:', status, errMsg);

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
          error: 'مفتاح خدمة القراءة التلقائية غير صالح أو غير مفعّل.',
        },
      };
    }

    return {
      status: 500,
      body: {
        error: 'تعذر قراءة ورقة الميزان حالياً. جرّب تدوير الصورة أو التقاط صورة أوضح.',
      },
    };
  }
}
