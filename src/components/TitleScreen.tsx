import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Crown,
  ExternalLink,
  GraduationCap,
  KeyRound,
  LogIn,
  Megaphone,
  SlidersHorizontal,
  Swords,
  UserCheck,
  Users,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import { createLogoTapState, registerLogoTap } from '../game/adminGate';
import {
  AnnouncementStyle,
  ArenaThemePreset,
  DEFAULT_ARENA_GLOBAL_CONFIG,
  formatKdRatio,
  getAnnouncementStyleSpec,
  getArenaRankFromRating,
  getArenaThemeSpec,
  getCharmSpec,
  getNameStyleSpec,
  getRoleSpec,
  PlayerProfile,
} from '../game/profileStats';
import { AiDifficulty } from '../game/types';
import { getFirebaseAuthConsoleUrl } from '../services/profileService';
import { AvatarEmblem } from './AvatarEmblem';

interface TitleScreenProps {
  aiDifficulty: AiDifficulty;
  profile: PlayerProfile | null;
  authBusy: boolean;
  authError?: string;
  appTitle?: string;
  appSubtitle?: string;
  heroDescription?: string;
  themePreset?: ArenaThemePreset;
  announcementBanner?: string;
  announcementBadge?: string;
  announcementStyle?: AnnouncementStyle;
  maintenanceMode?: boolean;
  friendsEnabled?: boolean;
  leaderboardEnabled?: boolean;
  onDismissAuthError?: () => void;
  onChangeAiDifficulty: (diff: AiDifficulty) => void;
  onGuestLogin: () => Promise<void>;
  onOpenGuestAuth: (mode?: 'register' | 'login') => void;
  onGoogleLogin: () => Promise<void>;
  onOpenProfile: (tab?: 'overview' | 'leaderboard') => void;
  onStartAi: () => void;
  onStartLocal: () => void;
  onStartDemo: () => void;
  onOpenOnline: () => void;
  onOpenFriends: () => void;
  pendingFriendActionsCount?: number;
  onOpenCustom: () => void;
  onOpenGuide: () => void;
  onOpenAdmin?: () => void;
}

const TITLE_BG_SRC = './src/assets/images/title_arena_bg_1797080699393.jpg';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  aiDifficulty,
  profile,
  authBusy,
  authError = '',
  appTitle = DEFAULT_ARENA_GLOBAL_CONFIG.appTitle,
  appSubtitle = DEFAULT_ARENA_GLOBAL_CONFIG.appSubtitle,
  heroDescription = DEFAULT_ARENA_GLOBAL_CONFIG.heroDescription,
  themePreset = DEFAULT_ARENA_GLOBAL_CONFIG.themePreset,
  announcementBanner = '',
  announcementBadge = DEFAULT_ARENA_GLOBAL_CONFIG.announcementBadge,
  announcementStyle = DEFAULT_ARENA_GLOBAL_CONFIG.announcementStyle,
  maintenanceMode = false,
  friendsEnabled = true,
  leaderboardEnabled = true,
  onDismissAuthError,
  onChangeAiDifficulty,
  onGuestLogin,
  onOpenGuestAuth,
  onGoogleLogin,
  onOpenProfile,
  onStartAi,
  onStartLocal,
  onStartDemo,
  onOpenOnline,
  onOpenFriends,
  pendingFriendActionsCount = 0,
  onOpenCustom,
  onOpenGuide,
  onOpenAdmin,
}) => {
  const [imgError, setImgError] = useState(false);
  const logoTapRef = useRef(createLogoTapState());

  const handleLogoTap = () => {
    if (!onOpenAdmin) return;
    const { next, triggered } = registerLogoTap(logoTapRef.current);
    logoTapRef.current = next;
    if (triggered) {
      onOpenAdmin();
    }
  };

  const rank = profile ? getArenaRankFromRating(profile.rating) : null;
  const kdText = profile ? formatKdRatio(profile.kills, profile.deaths) : '0.00';
  const equippedCharm = getCharmSpec(profile?.equippedCharmId);
  const roleSpec = profile ? getRoleSpec(profile.role) : null;
  const nameStyleSpec = profile ? getNameStyleSpec(profile.nameStyle) : null;
  const themeSpec = getArenaThemeSpec(themePreset);
  const bannerSpec = getAnnouncementStyleSpec(announcementStyle);

  return (
    <div className={`relative min-h-screen w-full overflow-hidden ${themeSpec.bgClass} flex flex-col justify-between`}>
      {/* Full-bleed illustrated tabletop key art */}
      <div className="absolute inset-0 pointer-events-none">
        {!imgError ? (
          <img
            src={TITLE_BG_SRC}
            alt="Luxury emerald tabletop dice arena with brass triangular die and carved ivory cube die"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="h-full w-full felt-surface" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: themeSpec.overlayGradient,
          }}
        />
      </div>

      {/* Main Left-Third Composition over Calm Negative Space */}
      <main className="relative z-10 flex-1 flex items-center px-6 sm:px-12 lg:px-20 py-8 max-w-7xl w-full mx-auto">
        <div className="w-full max-w-lg space-y-6 animate-panel-enter">
          {/* Bespoke inline SVG crest + Title Lockup */}
          <div className="space-y-3">
            <button
              type="button"
              data-testid="app-logo-trigger"
              aria-label="DiceFight logo"
              onClick={handleLogoTap}
              className="flex items-center gap-3.5 text-left select-none bg-transparent border-0 p-0 focus:outline-none"
            >
              <svg
                width="52"
                height="52"
                viewBox="0 0 64 64"
                aria-hidden="true"
                className="shrink-0 drop-shadow-[0_0_16px_rgba(245,158,11,0.55)] transition-transform hover:scale-110"
              >
                <defs>
                  <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FBBF24" />
                    <stop offset="50%" stopColor="#D97706" />
                    <stop offset="100%" stopColor="#B45309" />
                  </linearGradient>
                  <linearGradient id="emeraldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#065F46" />
                    <stop offset="100%" stopColor="#022C22" />
                  </linearGradient>
                </defs>
                <polygon
                  points="32,2 62,56 2,56"
                  fill="url(#goldGrad)"
                  stroke="#FDE68A"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <polygon
                  points="32,11 54,50 10,50"
                  fill="url(#emeraldGrad)"
                  stroke="#F59E0B"
                  strokeWidth="1.8"
                />
                <rect x="23" y="23" width="18" height="18" rx="3.5" fill="#FFFBEB" stroke="#B45309" strokeWidth="1.8" transform="rotate(45 32 32)" />
                <circle cx="27" cy="27" r="2.2" fill="#022C22" />
                <circle cx="37" cy="37" r="2.2" fill="#022C22" />
                <circle cx="32" cy="32" r="3" fill="#D97706" />
              </svg>
              <div>
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#F6F1E5] leading-[1.06] [text-wrap:balance]">
                  {appTitle}
                </h1>
                <p className={`font-mono text-sm ${themeSpec.subtitleClass} tracking-wide mt-0.5`}>
                  {appSubtitle}
                </p>
              </div>
            </button>

            <p className="text-sm sm:text-[15px] leading-relaxed text-[#C9D3CE] max-w-md">
              {heroDescription}
            </p>
          </div>

          {announcementBanner && (
            <div
              data-testid="title-announcement-banner"
              className={`rounded-lg border px-3.5 py-2 text-xs flex items-center gap-2 ${bannerSpec.boxClass}`}
            >
              <Megaphone className={`w-4 h-4 shrink-0 ${bannerSpec.iconClass}`} aria-hidden="true" />
              {announcementBadge && (
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold uppercase shrink-0 ${bannerSpec.badgeClass}`}
                >
                  {announcementBadge}
                </span>
              )}
              <span>{announcementBanner}</span>
            </div>
          )}

          {maintenanceMode && (
            <div className="rounded-lg bg-slate-900/90 border border-amber-400/35 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Online multiplayer rooms are paused for maintenance. Offline modes remain open.</span>
            </div>
          )}

          {profile?.isBanned && (
            <div className="rounded-lg bg-rose-950/85 border border-rose-400/45 px-3.5 py-2 text-xs text-rose-100">
              <strong>Account Suspended:</strong>{' '}
              {profile.banReason || 'Online features are currently disabled by an Arena Administrator.'}
            </div>
          )}

          {/* Duelist Identity / Guest Login / K/D Career Strip */}
          <section
            aria-label="Duelist Account and K/D Career"
            className="rounded-xl bg-[#0F1F1C]/95 border border-[#F1ECE1]/14 p-3.5"
          >
            {profile && rank ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarEmblem
                    avatarId={profile.avatarId}
                    size="sm"
                    variant="dark"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`font-display font-bold text-sm truncate ${
                          nameStyleSpec ? nameStyleSpec.darkClass : 'text-[#F6F1E5]'
                        }`}
                      >
                        {profile.displayName}
                      </span>
                      {roleSpec && (
                        <span
                          title={roleSpec.powerSummary}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${roleSpec.badgeDarkClass}`}
                        >
                          {roleSpec.shortTag}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#8AA198] shrink-0">
                        {profile.titleTag}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[#C9D3CE] tabular-nums truncate">
                      <span className="text-amber-300">{rank.name}</span> · {profile.rating} MMR ·{' '}
                      <span className="text-emerald-300 font-bold">{kdText} K/D</span> (
                      {profile.kills}/{profile.deaths})
                      {equippedCharm && (
                        <span className="text-amber-200/90"> · Charm: {equippedCharm.name}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="title-open-profile-btn"
                  onClick={() => onOpenProfile('overview')}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1A3530] hover:bg-[#234740] border border-[#F1ECE1]/15 text-xs font-semibold text-[#F6F1E5] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Profile &amp; Stats
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs text-[#C9D3CE]">
                  Track your <strong className="text-[#F6F1E5]">K/D, MMR &amp; Online Rooms</strong>:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    data-testid="title-guest-login-btn"
                    onClick={() => onOpenGuestAuth('register')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#13110C] font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Guest Login
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    data-testid="title-quick-guest-btn"
                    onClick={() => void onGuestLogin()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A3530] hover:bg-[#234740] border border-[#F1ECE1]/15 text-xs font-semibold text-[#F6F1E5] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    Quick Guest
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    data-testid="title-google-login-btn"
                    onClick={() => void onGoogleLogin()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A3530] hover:bg-[#234740] border border-[#F1ECE1]/15 text-xs font-semibold text-[#F6F1E5] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {authBusy ? 'Signing in...' : 'Google'}
                  </button>
                </div>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                data-testid="title-auth-error"
                className="mt-2.5 rounded-lg bg-rose-950/75 border border-rose-400/35 px-3 py-2 text-xs text-rose-100 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="leading-relaxed">{authError}</span>
                  {onDismissAuthError && (
                    <button
                      type="button"
                      onClick={onDismissAuthError}
                      aria-label="Dismiss sign-in notice"
                      className="text-rose-200 hover:text-white p-0.5 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {authError.includes('Authorized domains') && (
                  <a
                    href={getFirebaseAuthConsoleUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-2"
                  >
                    Open Firebase Authorized Domains
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Primary Play CTAs */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onStartAi}
                className={`flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg ${themeSpec.primaryBtnClass} font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-black/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400`}
              >
                <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />
                Play vs Robot AI
              </button>

              <button
                type="button"
                onClick={onOpenOnline}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-[#162D28] hover:bg-[#1E3B35] text-[#F1ECE1] border border-[#F1ECE1]/15 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                Online Room
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onStartDemo}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#132522] hover:bg-[#1B3430] text-[#E6DFD1] border border-amber-500/30 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                Guided Demo Tutor
              </button>

              <button
                type="button"
                onClick={onStartLocal}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#132522] hover:bg-[#1B3430] text-[#E6DFD1] border border-[#F1ECE1]/12 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                <Users className="w-4 h-4 text-[#C9D3CE] shrink-0" aria-hidden="true" />
                Local 2 Players
              </button>
            </div>
          </div>

          {/* AI Difficulty Selector */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-xs text-[#9BB0A8]">
              <span>Robot AI Level</span>
              <span className="font-mono text-[#D8D0C0]">
                {aiDifficulty === 'apprentice'
                  ? 'Beginner'
                  : aiDifficulty === 'tactician'
                  ? 'Balanced'
                  : 'Optimal'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0F1F1C] border border-[#F1ECE1]/10">
              {(['apprentice', 'tactician', 'grandmaster'] as AiDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onChangeAiDifficulty(diff)}
                  className={`py-2 px-3 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    aiDifficulty === diff
                      ? 'bg-[#203D37] text-[#F8F3E8]'
                      : 'text-[#9BB0A8] hover:text-[#F1ECE1]'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* Clean Unboxed Utility Links (Custom Match, Friends, Codex & Leaderboard) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-2 border-t border-[#F1ECE1]/10 text-xs sm:text-[12.5px]">
            <button
              type="button"
              onClick={onOpenCustom}
              className="inline-flex items-center gap-1.5 text-[#E6DFD1] hover:text-amber-400 transition-colors cursor-pointer font-medium whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-amber-400/90" aria-hidden="true" />
              Custom Match
            </button>
            {friendsEnabled && (
              <>
                <span className="text-[#4F6860]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  data-testid="title-friends-btn"
                  onClick={onOpenFriends}
                  className="inline-flex items-center gap-1.5 text-[#E6DFD1] hover:text-amber-400 transition-colors cursor-pointer font-medium whitespace-nowrap"
                >
                  <Swords className="w-4 h-4 text-amber-400/90" aria-hidden="true" />
                  Friends &amp; 1v1
                  {pendingFriendActionsCount > 0 && (
                    <span className="font-mono text-xs font-bold text-amber-300">
                      ({pendingFriendActionsCount})
                    </span>
                  )}
                </button>
              </>
            )}
            <span className="text-[#4F6860]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1.5 text-[#E6DFD1] hover:text-amber-400 transition-colors cursor-pointer font-medium whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-emerald-400/90" aria-hidden="true" />
              Codex (1.1–4.5)
            </button>
            {leaderboardEnabled && (
              <>
                <span className="text-[#4F6860]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  data-testid="title-leaderboard-btn"
                  onClick={() => onOpenProfile('leaderboard')}
                  className="inline-flex items-center gap-1.5 text-[#E6DFD1] hover:text-amber-400 transition-colors cursor-pointer font-medium whitespace-nowrap"
                >
                  <Crown className="w-4 h-4 text-amber-400/90" aria-hidden="true" />
                  Leaderboard
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Single flat borderless footer with creator credit and keyboard hints */}
      <footer className="relative z-10 px-6 sm:px-12 lg:px-20 pb-5 text-xs text-[#8AA198] max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="font-medium text-[#C6D5CF]">Made by Krishna</span>
        <span className="whitespace-nowrap">Enter Start vs AI · G Rulebook &amp; Codex · M Sound</span>
      </footer>
    </div>
  );
};
