import React from 'react';
import { getCountry } from '../data/countries';

interface AvatarProps {
  name: string;
  src?: string | null;
  countryCode?: string | null;
  isOnline?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showFlag?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const TONES = [
  'bg-red-600 text-white',
  'bg-teal-600 text-white',
  'bg-indigo-600 text-white',
  'bg-sky-600 text-white',
  'bg-slate-700 text-white',
  'bg-cyan-700 text-white',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'AX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getTone(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return TONES[sum % TONES.length];
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  countryCode,
  isOnline,
  size = 'md',
  showFlag = false,
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);
  const country = getCountry(countryCode);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src && !imgError ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${SIZE_MAP[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700/80`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_MAP[size]} ${getTone(name)} rounded-full flex items-center justify-center font-display font-semibold tracking-tight border border-white/10 select-none`}
        >
          {getInitials(name)}
        </div>
      )}

      {isOnline && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-teal-500 ring-2 ring-white dark:ring-slate-900"
        />
      )}

      {showFlag && country && (
        <span
          title={country.name}
          className="absolute -top-0.5 -right-0.5 text-xs leading-none bg-white dark:bg-slate-900 rounded-full p-0.5 shadow-sm border border-slate-200 dark:border-slate-700"
        >
          {country.flag}
        </span>
      )}
    </div>
  );
};
