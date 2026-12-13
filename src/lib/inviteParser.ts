export interface ParsedInvite {
  workspaceId: string;
  ownerId: string;
}

export function parseJoinCodeOrLink(rawInput: string): ParsedInvite | null {
  const cleanedInput = rawInput.trim();
  if (!cleanedInput) return null;

  let wsId = '';
  let ownerId = '';

  try {
    if (
      cleanedInput.startsWith('http://') ||
      cleanedInput.startsWith('https://')
    ) {
      const parsedUrl = new URL(cleanedInput);
      wsId = parsedUrl.searchParams.get('join')?.trim() ?? '';
      ownerId = parsedUrl.searchParams.get('owner')?.trim() ?? '';
    }
  } catch {
    // Fallback to direct workspace code parsing
  }

  if (!wsId && cleanedInput.startsWith('ws-')) {
    wsId = cleanedInput;
    ownerId = wsId.slice(3);
  }

  if (
    !wsId ||
    !ownerId ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(wsId) ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(ownerId)
  ) {
    return null;
  }

  return { workspaceId: wsId, ownerId };
}
