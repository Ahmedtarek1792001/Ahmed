import React, { useEffect, useState } from 'react';

export const SAFE_LOGO_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeLogoDataUrl(val: string | undefined | null): boolean {
  if (!val || val.length > 80000) return false;
  return SAFE_LOGO_DATA_URL_REGEX.test(val);
}

export const BrandFleetEmblem: React.FC<{ className?: string }> = ({
  className = 'h-7 w-7',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="14" fill="#0F172A" />
    <rect
      x="1.5"
      y="1.5"
      width="61"
      height="61"
      rx="12.5"
      stroke="#334155"
      strokeWidth="1.5"
    />
    <path
      d="M12 22C12 19.7909 13.7909 18 16 18H36.5C38.7091 18 40.5 19.7909 40.5 22V39H12V22Z"
      fill="#2563EB"
    />
    <path
      d="M40.5 25.5H47.8C48.9 25.5 49.9 25.9 50.7 26.7L53.6 29.6C54.4 30.4 54.8 31.4 54.8 32.5V39H40.5V25.5Z"
      fill="#3B82F6"
    />
    <path d="M43.5 28.5H47.5L51 32V34.5H43.5V28.5Z" fill="#DBEAFE" />
    <rect x="9.5" y="39" width="47.5" height="3" rx="1.5" fill="#E2E8F0" />
    <circle
      cx="19.8"
      cy="43.5"
      r="5.2"
      fill="#0F172A"
      stroke="#F8FAFC"
      strokeWidth="2"
    />
    <circle cx="19.8" cy="43.5" r="1.8" fill="#60A5FA" />
    <circle
      cx="46"
      cy="43.5"
      r="5.2"
      fill="#0F172A"
      stroke="#F8FAFC"
      strokeWidth="2"
    />
    <circle cx="46" cy="43.5" r="1.8" fill="#60A5FA" />
    <rect x="16" y="22.5" width="20.5" height="2" rx="1" fill="#93C5FD" />
    <rect
      x="16"
      y="27"
      width="14"
      height="2"
      rx="1"
      fill="#BFDBFE"
      opacity="0.85"
    />
  </svg>
);

interface BrandLogoProps {
  logoDataUrl?: string;
  alt?: string;
  className?: string;
  roundedClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoDataUrl,
  alt = '',
  className = 'h-7 w-7',
  roundedClassName = 'rounded-xl',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoDataUrl]);

  if (isSafeLogoDataUrl(logoDataUrl) && !imgFailed) {
    return (
      <img
        src={logoDataUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} ${roundedClassName} object-contain bg-white/95 p-0.5 shadow-xs`}
      />
    );
  }

  return <BrandFleetEmblem className={className} />;
};
