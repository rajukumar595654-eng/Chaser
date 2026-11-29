import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Gauge,
  HelpCircle,
  Monitor,
  Music,
  Play,
  Settings,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DifficultyLevel, GameSettings, GraphicsQuality } from '../game/types';

interface HomeOverlayProps {
  onPlay: () => void;
  settings: GameSettings;
  onChangeSettings: (next: GameSettings) => void;
}

function FootballPicture() {
  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0" aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill="#f8fafc" stroke="#1e293b" strokeWidth="2.2" />
      <polygon points="18,9 23,13 21,19 15,19 13,13" fill="#0f172a" />
      <polygon points="7,15 11,13 10,19 6,20" fill="#0f172a" />
      <polygon points="29,15 25,13 26,19 30,20" fill="#0f172a" />
      <polygon points="12,26 15,22 21,22 24,26 18,30" fill="#0f172a" />
    </svg>
  );
}

function ChorTargetPicture() {
  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0" aria-hidden="true">
      <circle cx="18" cy="18" r="14" fill="#1e293b" stroke="#f43f5e" strokeWidth="2.2" />
      <rect x="7" y="13" width="22" height="7" rx="3.5" fill="#090d16" />
      <circle cx="13.5" cy="16.5" r="2" fill="#fde047" />
      <circle cx="22.5" cy="16.5" r="2" fill="#fde047" />
    </svg>
  );
}

export function HomeOverlay({ onPlay, settings, onChangeSettings }: HomeOverlayProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'settings' | 'rules'>('none');

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end p-5 sm:p-8">
      {/* HOME SCREEN — 3 BUTTONS ONLY: Left Settings · Center Big PLAY · Right Rules (?) */}
      {activePanel === 'none' && (
        <div className="mx-auto mb-4 sm:mb-8 flex w-full max-w-lg items-center justify-between gap-4">
          {/* Left: Settings Gear Button */}
          <button
            type="button"
            onClick={() => setActivePanel('settings')}
            aria-label="Settings"
            className="pointer-events-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 border-cyan-300/70 bg-slate-950/90 text-cyan-200 shadow-xl glow-cyan transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <Settings className="h-8 w-8 sm:h-9 sm:w-9" />
          </button>

          {/* Center: Very BIG Glowing PLAY Button */}
          <button
            type="button"
            onClick={onPlay}
            aria-label="Play"
            className="pointer-events-auto flex h-24 sm:h-28 flex-1 max-w-[260px] items-center justify-center gap-3 rounded-3xl border-4 border-yellow-200 bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-8 font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-slate-950 glow-gold transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <Play className="h-10 w-10 sm:h-12 sm:w-12 fill-slate-950" />
            <span>PLAY</span>
          </button>

          {/* Right: Rules (?) Button */}
          <button
            type="button"
            onClick={() => setActivePanel('rules')}
            aria-label="Rules"
            className="pointer-events-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 border-amber-300/70 bg-slate-950/90 text-amber-200 shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <HelpCircle className="h-8 w-8 sm:h-9 sm:w-9" />
          </button>
        </div>
      )}

      {/* SETTINGS PANEL (Icons + Small Labels ONLY) */}
      {activePanel === 'settings' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-cyan-400/60 bg-slate-950/95 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5 text-lg font-extrabold text-cyan-200">
                <Settings className="h-6 w-6 text-cyan-300" />
                <span>SETTINGS</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Close Settings"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {/* Sound ON/OFF */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-100">
                  {settings.sound ? (
                    <Volume2 className="h-5 w-5 text-cyan-300" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-rose-400" />
                  )}
                  <span>Sound</span>
                </div>
                <button
                  type="button"
                  onClick={() => update('sound', !settings.sound)}
                  className={`h-10 min-w-20 rounded-xl px-4 text-xs font-extrabold transition-colors cursor-pointer ${
                    settings.sound
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 border border-white/15'
                  }`}
                >
                  {settings.sound ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Music ON/OFF */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-100">
                  <Music className={`h-5 w-5 ${settings.music ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span>Music</span>
                </div>
                <button
                  type="button"
                  onClick={() => update('music', !settings.music)}
                  className={`h-10 min-w-20 rounded-xl px-4 text-xs font-extrabold transition-colors cursor-pointer ${
                    settings.music
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 border border-white/15'
                  }`}
                >
                  {settings.music ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Difficulty: Simple / Medium / Difficult */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-100">
                  <Gauge className="h-5 w-5 text-amber-300" />
                  <span>Difficulty</span>
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1">
                  {(['simple', 'medium', 'difficult'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => update('difficulty', lvl)}
                      className={`h-9 rounded-lg px-2.5 text-xs font-bold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        settings.difficulty === lvl
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vibration ON/OFF */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-100">
                  <Smartphone
                    className={`h-5 w-5 ${settings.vibration ? 'text-pink-300' : 'text-slate-500'}`}
                  />
                  <span>Vibration</span>
                </div>
                <button
                  type="button"
                  onClick={() => update('vibration', !settings.vibration)}
                  className={`h-10 min-w-20 rounded-xl px-4 text-xs font-extrabold transition-colors cursor-pointer ${
                    settings.vibration
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 border border-white/15'
                  }`}
                >
                  {settings.vibration ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Graphics: Low / High */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-100">
                  <Monitor className="h-5 w-5 text-cyan-300" />
                  <span>Graphics</span>
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1">
                  {(['low', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => update('graphics', q)}
                      className={`h-9 min-w-14 rounded-lg px-3 text-xs font-bold capitalize transition-colors cursor-pointer ${
                        settings.graphics === q
                          ? 'bg-cyan-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RULES PANEL (ONLY Pictures & Icons — NO Long Text) */}
      {activePanel === 'rules' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-amber-400/60 bg-slate-950/95 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5 text-lg font-extrabold text-amber-200">
                <HelpCircle className="h-6 w-6 text-amber-300" />
                <span>RULES</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Close Rules"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {/* Swipe Up = Jump */}
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/20 border border-cyan-400/50">
                  <ArrowUp className="h-6 w-6 text-cyan-300" />
                </div>
                <span className="text-sm font-extrabold tracking-wider text-slate-200">JUMP</span>
              </div>

              {/* Swipe Down = Slide */}
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/50">
                  <ArrowDown className="h-6 w-6 text-amber-300" />
                </div>
                <span className="text-sm font-extrabold tracking-wider text-slate-200">SLIDE</span>
              </div>

              {/* Swipe Left/Right = Change Lane */}
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pink-500/20 border border-pink-400/50">
                  <ArrowLeftRight className="h-6 w-6 text-pink-300" />
                </div>
                <span className="text-sm font-extrabold tracking-wider text-slate-200">LANE</span>
              </div>

              {/* Football = Hit Chor */}
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3">
                <div className="flex items-center gap-2">
                  <FootballPicture />
                  <span className="text-lg font-extrabold text-amber-300">→</span>
                  <ChorTargetPicture />
                </div>
                <span className="text-sm font-extrabold tracking-wider text-amber-300">HIT CHOR</span>
              </div>

              {/* 2 Hits = Catch Chor */}
              <div className="flex items-center justify-between rounded-2xl border border-emerald-400/40 bg-emerald-950/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-base font-extrabold text-slate-950">
                    2×
                  </span>
                  <span className="text-lg font-extrabold text-emerald-300">→</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/25 border border-emerald-400/60">
                    <Trophy className="h-6 w-6 text-emerald-300" />
                  </div>
                </div>
                <span className="text-sm font-extrabold tracking-wider text-emerald-300">
                  CATCH CHOR
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
