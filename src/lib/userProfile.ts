export interface UserDisplayLike {
  displayName?: string | null;
  email?: string | null;
  uid?: string | null;
}

export function getUserDisplayName(
  user: UserDisplayLike | null | undefined,
  fallback: string
): string {
  if (!user) return fallback;
  const name = typeof user.displayName === 'string' ? user.displayName.trim() : '';
  if (name) return name;
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  if (email) return email;
  return fallback;
}

export function getUserEmail(
  user: UserDisplayLike | null | undefined
): string {
  if (!user) return '';
  return typeof user.email === 'string' ? user.email.trim() : '';
}

export function getUserUid(
  user: UserDisplayLike | null | undefined
): string {
  if (!user) return '';
  return typeof user.uid === 'string' ? user.uid : '';
}
