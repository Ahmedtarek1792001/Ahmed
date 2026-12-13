import React from 'react';
import { WifiOff } from 'lucide-react';
import { Language } from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 animate-pulse" />
      <span>{getTranslation(lang, 'pwaOfflineBanner')}</span>
    </div>
  );
};
