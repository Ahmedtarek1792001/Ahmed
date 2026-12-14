import { handleExtractLicensePayload } from './shared/licenseOcr';
import { handleExtractTicketPayload } from './shared/ticketOcr';

export interface WorkerAssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: WorkerAssetsBinding;
  GEMINI_API_KEY?: string;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const BASE_API_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers(BASE_API_HEADERS);

  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }

  return new Response(JSON.stringify(body), { status, headers });
}

function emptyResponse(
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  });

  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }

  return new Response(null, { status, headers });
}

async function resolveGeminiApiKey(env?: WorkerEnv): Promise<string> {
  const key = env?.GEMINI_API_KEY;

  return typeof key === 'string' ? key.trim() : '';
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    _ctx?: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const pathname =
      url.pathname.length > 1
        ? url.pathname.replace(/\/+$/, '')
        : url.pathname;

    const method = request.method.toUpperCase();

    if (pathname === '/api/health') {
      if (method === 'GET') {
        const apiKey = await resolveGeminiApiKey(env);

        return jsonResponse(200, {
          ok: true,
          ocrConfigured: Boolean(apiKey),
        });
      }

      if (method === 'HEAD') {
        return emptyResponse(200);
      }

      if (method === 'OPTIONS') {
        return emptyResponse(204, {
          Allow: 'GET, HEAD, OPTIONS',
        });
      }

      return jsonResponse(
        405,
        { error: 'طريقة الطلب غير مدعومة، استخدم GET لفحص الحالة.' },
        { Allow: 'GET, HEAD, OPTIONS' }
      );
    }

    if (pathname === '/api/extract-license') {
      if (method === 'OPTIONS') {
        return emptyResponse(204, {
          Allow: 'POST, OPTIONS',
        });
      }

      if (method !== 'POST') {
        return jsonResponse(
          405,
          { error: 'طريقة الطلب غير مدعومة، استخدم POST لقراءة الرخصة.' },
          { Allow: 'POST, OPTIONS' }
        );
      }

      const contentLengthHeader = request.headers.get('content-length');
      const contentLength = contentLengthHeader
        ? Number(contentLengthHeader)
        : 0;

      if (
        Number.isFinite(contentLength) &&
        contentLength > 25 * 1024 * 1024
      ) {
        return jsonResponse(413, {
          error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر أو ضغطها.',
        });
      }

      let body: unknown;

      try {
        body = await request.json();
      } catch {
        return jsonResponse(400, {
          error: 'تنسيق الطلب غير صالح (JSON غير مكتمل أو حجم الصورة كبير جداً).',
        });
      }

      const clientIp =
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'unknown';

      const apiKey = await resolveGeminiApiKey(env);

      const result = await handleExtractLicensePayload({
        body,
        apiKey,
        clientIp,
      });

      return jsonResponse(result.status, result.body, result.headers);
    }

    if (pathname === '/api/extract-ticket') {
      if (method === 'OPTIONS') {
        return emptyResponse(204, {
          Allow: 'POST, OPTIONS',
        });
      }

      if (method !== 'POST') {
        return jsonResponse(
          405,
          { error: 'طريقة الطلب غير مدعومة، استخدم POST لقراءة ورقة الميزان.' },
          { Allow: 'POST, OPTIONS' }
        );
      }

      const contentLengthHeader = request.headers.get('content-length');
      const contentLength = contentLengthHeader
        ? Number(contentLengthHeader)
        : 0;

      if (
        Number.isFinite(contentLength) &&
        contentLength > 25 * 1024 * 1024
      ) {
        return jsonResponse(413, {
          error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر أو ضغطها.',
        });
      }

      let body: unknown;

      try {
        body = await request.json();
      } catch {
        return jsonResponse(400, {
          error: 'تنسيق الطلب غير صالح (JSON غير مكتمل أو حجم الصورة كبير جداً).',
        });
      }

      const clientIp =
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'unknown';

      const apiKey = await resolveGeminiApiKey(env);

      const result = await handleExtractTicketPayload({
        body,
        apiKey,
        clientIp,
      });

      return jsonResponse(result.status, result.body, result.headers);
    }

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return jsonResponse(404, {
        error: 'نقطة النهاية غير موجودة.',
      });
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding is not configured.', {
      status: 500,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  },
};
