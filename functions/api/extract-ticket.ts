import { handleExtractTicketPayload } from '../../shared/ticketOcr';

interface PagesEnv {
  GEMINI_API_KEY?: string;
}

interface PagesEventContext {
  request: Request;
  env: PagesEnv;
}

function buildJsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(body), { status, headers });
}

export async function onRequestPost(
  context: PagesEventContext
): Promise<Response> {
  const { request, env } = context;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return buildJsonResponse(400, {
      error: 'تنسيق الطلب غير صالح (JSON غير مكتمل أو حجم الصورة كبير جداً).',
    });
  }

  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';

  const result = await handleExtractTicketPayload({
    body,
    apiKey: env?.GEMINI_API_KEY,
    clientIp,
  });

  return buildJsonResponse(result.status, result.body, result.headers);
}

export function onRequestOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}

export function onRequest(): Response {
  return buildJsonResponse(
    405,
    { error: 'طريقة الطلب غير مدعومة، استخدم POST لقراءة ورقة الميزان.' },
    { Allow: 'POST, OPTIONS' }
  );
}
