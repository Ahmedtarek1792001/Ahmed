import { User } from 'firebase/auth';
import { WorkspaceInfo } from './fleetFirestore';

export const OWNER_EMAIL = 'at8634030@gmail.com';

export function isFleetOwner(
  user: User | null,
  activeWorkspace: WorkspaceInfo | null
): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  if (user.email.toLowerCase() !== OWNER_EMAIL) return false;
  if (activeWorkspace && activeWorkspace.ownerId !== user.uid) return false;
  return true;
}
