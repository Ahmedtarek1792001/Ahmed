import React from 'react';
import { DistributionStatus, Language } from '../types/fleet';

/**
 * Custom handwritten-style crossed-checkmark SVG for "جاري التعتيق"
 * Matching the exact manual ledger symbol: steep left downstroke, upward-right
 * diagonal arm, and a slanted vertical cross-stroke intersecting the diagonal arm.
 */
export const UnloadingStatusIcon: React.FC<{
  className?: string;
  strokeWidth?: number;
}> = ({ className = 'h-4 w-4', strokeWidth = 2.35 }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4.5 6.8 L5.6 16.6 L19.8 7.8" />
    <path d="M12.3 3.6 L14.5 19.2" />
  </svg>
);

export interface DistributionStatusMeta {
  id: DistributionStatus;
  symbolText: string;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
  pillClasses: string;
  buttonClasses: string;
  accentTextClasses: string;
  printTextColor: string;
}

export const DISTRIBUTION_STATUSES: DistributionStatusMeta[] = [
  {
    id: 'loading_vessel',
    symbolText: '△',
    labelAr: 'السيارة تحمل أو على المركب',
    labelEn: 'Loading / At Vessel',
    shortAr: 'تحمل / على المركب',
    shortEn: 'Loading / Vessel',
    pillClasses:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200',
    buttonClasses:
      'hover:border-amber-400 hover:bg-amber-50 dark:hover:border-amber-600 dark:hover:bg-amber-950/40',
    accentTextClasses: 'text-amber-700 dark:text-amber-300',
    printTextColor: '#92400e',
  },
  {
    id: 'en_route',
    symbolText: '—',
    labelAr: 'السيارة في الطريق إلى العميل',
    labelEn: 'En Route to Client',
    shortAr: 'في الطريق للعميل',
    shortEn: 'En Route',
    pillClasses:
      'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-200',
    buttonClasses:
      'hover:border-sky-400 hover:bg-sky-50 dark:hover:border-sky-600 dark:hover:bg-sky-950/40',
    accentTextClasses: 'text-sky-700 dark:text-sky-300',
    printTextColor: '#075985',
  },
  {
    id: 'unloading',
    symbolText: '',
    labelAr: 'جاري التعتيق',
    labelEn: 'Unloading in Progress',
    shortAr: 'جاري التعتيق',
    shortEn: 'Unloading',
    pillClasses:
      'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700/70 dark:bg-indigo-950/50 dark:text-indigo-200',
    buttonClasses:
      'hover:border-indigo-400 hover:bg-indigo-50 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/40',
    accentTextClasses: 'text-indigo-700 dark:text-indigo-300',
    printTextColor: '#3730a3',
  },
  {
    id: 'returning',
    symbolText: '↓',
    labelAr: 'تم التعتيق والسيارة في طريق العودة',
    labelEn: 'Unloaded & Returning',
    shortAr: 'تم التعتيق · العودة',
    shortEn: 'Returning',
    pillClasses:
      'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200',
    buttonClasses:
      'hover:border-emerald-400 hover:bg-emerald-50 dark:hover:border-emerald-600 dark:hover:bg-emerald-950/40',
    accentTextClasses: 'text-emerald-700 dark:text-emerald-300',
    printTextColor: '#065f46',
  },
];

export function getDistributionStatusMeta(
  status: DistributionStatus | ''
): DistributionStatusMeta {
  return (
    DISTRIBUTION_STATUSES.find((s) => s.id === status) ??
    DISTRIBUTION_STATUSES[0]
  );
}

export const DistributionStatusGlyph: React.FC<{
  status: DistributionStatus;
  className?: string;
  iconClassName?: string;
  strokeWidth?: number;
}> = ({
  status,
  className = '',
  iconClassName = 'h-4 w-4',
  strokeWidth = 2.4,
}) => {
  if (status === 'unloading') {
    return (
      <span
        className={`inline-flex items-center justify-center leading-none ${className}`}
        title="جاري التعتيق"
      >
        <UnloadingStatusIcon
          className={iconClassName}
          strokeWidth={strokeWidth}
        />
      </span>
    );
  }

  const symbol =
    status === 'loading_vessel' ? '△' : status === 'en_route' ? '—' : '↓';

  return (
    <span
      className={`inline-flex items-center justify-center font-extrabold leading-none select-none ${className}`}
    >
      {symbol}
    </span>
  );
};

export function formatDurationCompact(ms: number, lang: Language): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalMinutes = Math.floor(safeMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (lang === 'ar') {
    if (totalMinutes < 1) return 'أقل من دقيقة';
    if (hours === 0) return `${minutes} د`;
    if (minutes === 0) return `${hours} س`;
    return `${hours} س ${minutes} د`;
  }

  if (totalMinutes < 1) return '<1m';
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatTimeShort(ms: number, lang: Language): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTimeShort(ms: number, lang: Language): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
