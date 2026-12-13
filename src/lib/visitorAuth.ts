export type VisitorDurationPreset = '1h' | '24h' | '3d' | '7d';

const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const USERNAME_REGEX = /^[a-zA-Z0-9_.\-]{1,40}$/;

function getRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let value = 0;
  do {
    crypto.getRandomValues(arr);
    value = arr[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function generateVisitorUsername(): string {
  const num = 1000 + getRandomInt(9000);
  return `visit-${num}`;
}

export function generateVisitorPassword(): string {
  const chars: string[] = [];
  for (let i = 0; i < 12; i++) {
    chars.push(PASSWORD_ALPHABET[getRandomInt(PASSWORD_ALPHABET.length)]);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function isValidVisitorUsername(raw: string): boolean {
  return USERNAME_REGEX.test(raw.trim());
}

export function getVisitorDurationMs(preset: VisitorDurationPreset): number {
  switch (preset) {
    case '1h':
      return 60 * 60 * 1000;
    case '24h':
      return 24 * 60 * 60 * 1000;
    case '3d':
      return 3 * 24 * 60 * 60 * 1000;
    case '7d':
      return 7 * 24 * 60 * 60 * 1000;
  }
}

export async function deriveVisitorVaultToken(
  username: string,
  password: string
): Promise<string> {
  const normalizedUser = username.trim().toLowerCase();
  const cleanPass = password.trim();
  const payload = `fleet-visit-v1:${normalizedUser}:${cleanPass}`;
  const encoded = new TextEncoder().encode(payload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseVisitorCredentialsFromText(raw: string): {
  username?: string;
  password?: string;
} | null {
  const text = raw.trim();
  if (!text) return null;

  const withoutUrls = text.replace(/https?:\/\/\S+/gi, ' ').trim();

  const userMatch = withoutUrls.match(
    /(?:اسم المستخدم|المستخدم|اليوزر(?:\s*نيم)?|username|user)\s*[:：\-]\s*([a-zA-Z0-9_.\-]{1,40})/i
  );
  const passMatch = withoutUrls.match(
    /(?:كلمة المرور|كلمة السر|الباسورد|password|pass)\s*[:：\-]\s*([^\s\r\n]{6,64})/i
  );

  if (userMatch?.[1] || passMatch?.[1]) {
    return {
      username: userMatch?.[1]?.trim(),
      password: passMatch?.[1]?.trim(),
    };
  }

  const lines = withoutUrls
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 2) {
    const [first, second] = lines;
    if (isValidVisitorUsername(first) && second.length >= 6 && !/\s/.test(second)) {
      return { username: first, password: second };
    }
  }

  const tokens = withoutUrls.split(/\s+/).filter(Boolean);
  if (
    tokens.length === 2 &&
    isValidVisitorUsername(tokens[0]) &&
    tokens[1].length >= 6
  ) {
    return { username: tokens[0], password: tokens[1] };
  }

  return null;
}
