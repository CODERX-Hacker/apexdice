import React from 'react';
import { AvatarId } from '../game/profileStats';

interface AvatarEmblemProps {
  avatarId: AvatarId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

const BG_MAP: Record<AvatarId, string> = {
  crown: 'bg-amber-500/15 border-amber-500/40 text-amber-600',
  sword: 'bg-rose-500/15 border-rose-500/40 text-rose-600',
  shield: 'bg-sky-500/15 border-sky-500/40 text-sky-600',
  flame: 'bg-orange-500/15 border-orange-500/40 text-orange-600',
  dice: 'bg-slate-900/10 border-slate-400/50 text-slate-800',
  phoenix: 'bg-amber-600/15 border-amber-600/40 text-amber-700',
  titan: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600',
  wolf: 'bg-slate-600/15 border-slate-500/40 text-slate-700',
};

const DARK_BG_CLASS = 'bg-[#18332E] border-amber-400/45 text-amber-300';

export const AvatarEmblem: React.FC<AvatarEmblemProps> = ({
  avatarId,
  size = 'md',
  variant = 'light',
  className = '',
}) => {
  const paletteClass = variant === 'dark' ? DARK_BG_CLASS : BG_MAP[avatarId];
  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl border shrink-0 ${SIZE_MAP[size]} ${paletteClass} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="w-[68%] h-[68%]" fill="none">
        {avatarId === 'crown' && (
          <path
            d="M4 23L6.5 10L12.5 16L16 8L19.5 16L25.5 10L28 23H4ZM6 26H26"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'sword' && (
          <path
            d="M25 5L14 16M25 5L22 12L14 20L9 15L17 7L25 5ZM7 19L13 25M5 27L10 22"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'shield' && (
          <path
            d="M16 4L26 8V15C26 21.5 21.5 26 16 28C10.5 26 6 21.5 6 15V8L16 4ZM16 9V22M11 14H21"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'flame' && (
          <path
            d="M17 4C17 9 23 11.5 23 18C23 22.8 19.8 27 15.5 27C11.2 27 8 23.5 8 18.8C8 14.5 10.6 11.2 12.5 9.8C12.5 12.8 14.5 13.8 15.5 13.8C14.5 10 15.5 6.5 17 4Z"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'dice' && (
          <>
            <rect
              x="5"
              y="5"
              width="22"
              height="22"
              rx="4.5"
              stroke="currentColor"
              strokeWidth="2.3"
            />
            <circle cx="11" cy="11" r="1.8" fill="currentColor" />
            <circle cx="21" cy="11" r="1.8" fill="currentColor" />
            <circle cx="11" cy="16" r="1.8" fill="currentColor" />
            <circle cx="21" cy="16" r="1.8" fill="currentColor" />
            <circle cx="11" cy="21" r="1.8" fill="currentColor" />
            <circle cx="21" cy="21" r="1.8" fill="currentColor" />
          </>
        )}
        {avatarId === 'phoenix' && (
          <path
            d="M16 25V12M16 12C12.5 7.5 6 7 4 10C7 12.5 9 15 11.5 18M16 12C19.5 7.5 26 7 28 10C25 12.5 23 15 20.5 18M11 24L16 19L21 24M16 6L18 9H14L16 6Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'titan' && (
          <path
            d="M16 4L26 10V22L16 28L6 22V10L16 4ZM16 10L21 13V19L16 22L11 19V13L16 10Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {avatarId === 'wolf' && (
          <path
            d="M6 12L9 5L14 10H18L23 5L26 12L24 21L16 27L8 21L6 12ZM12 16L13.5 17M20 16L18.5 17M14 21H18"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
};
