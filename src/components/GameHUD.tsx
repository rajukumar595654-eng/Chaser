import { Gift, Star } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
}

function CoinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#facc15" stroke="#ca8a04" strokeWidth="2" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="#fef08a" strokeWidth="1.5" />
    </svg>
  );
}

function DiamondIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true">
      <polygon points="12,2 21,9 12,22 3,9" fill="#22d3ee" stroke="#0891b2" strokeWidth="1.6" />
      <polygon points="12,2 17,9 12,22 7,9" fill="#67e8f9" opacity="0.65" />
    </svg>
  );
}

function MangoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true">
      <path
        d="M15 4c2.8 0 5 2.4 5 5.6 0 4.8-3.8 10.4-8.8 10.4-3.1 0-5.2-2.1-5.2-5 0-3.2 2.4-4.7 4.4-7C12 6.2 13 4 15 4z"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="1.5"
      />
      <path d="M14.5 4.2c1.6-1.8 4-2.1 5-1.2-.5 1.4-2.2 2.2-4.2 1.9z" fill="#22c55e" />
    </svg>
  );
}

function ChorIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#1e293b" stroke="#f43f5e" strokeWidth="1.8" />
      <rect x="5" y="9" width="14" height="5" rx="2.5" fill="#0f172a" />
      <circle cx="9.2" cy="11.5" r="1.3" fill="#fde047" />
      <circle cx="14.8" cy="11.5" r="1.3" fill="#fde047" />
    </svg>
  );
}

export function GameHUD({ hud }: GameHUDProps) {
  const highSpeed = hud.phase === 'playing' && hud.speedKmh >= 68;

  return (
    <>
      {highSpeed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(56,189,248,0.14) 88%, rgba(255,255,255,0.22) 100%)',
          }}
        />
      )}

      {/* ALWAYS VISIBLE TOP HUD: Gift Box · Gold Coin · Diamond · Mango · Star · Chor Distance */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-center p-2.5 sm:p-3.5">
        <div className="flex w-full max-w-2xl items-center justify-between gap-1.5 sm:gap-3 rounded-2xl border border-white/15 bg-slate-950/88 px-2.5 py-2 sm:px-4 shadow-xl">
          {/* 1. Gift Box */}
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-rose-500/20 border border-rose-400/50">
              <Gift className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-rose-400" />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-white">
              {hud.gifts}
            </span>
          </div>

          {/* 2. Gold Coin */}
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-amber-500/20 border border-amber-400/50">
              <CoinIcon />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-200">
              {hud.coins}
            </span>
          </div>

          {/* 3. Diamond (Heera) */}
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-cyan-500/20 border border-cyan-400/50">
              <DiamondIcon />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-cyan-200">
              {hud.diamonds}
            </span>
          </div>

          {/* 4. Mango */}
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-orange-500/20 border border-orange-400/50">
              <MangoIcon />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-orange-200">
              {hud.mangoes}
            </span>
          </div>

          {/* 5. Star */}
          <div className="flex items-center gap-1.5">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-yellow-500/20 border border-yellow-300/50">
              <Star className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-yellow-300 text-yellow-300" />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-bold text-yellow-200">
              {hud.stars}
            </span>
          </div>

          {/* 6. Distance to Chor */}
          <div className="flex items-center gap-1.5 pl-1 border-l border-white/15">
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-rose-500/25 border border-rose-400/60">
              <ChorIcon />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-extrabold text-amber-300 whitespace-nowrap">
              {Math.round(hud.chorDistance)}m
            </span>
          </div>
        </div>
      </header>
    </>
  );
}
