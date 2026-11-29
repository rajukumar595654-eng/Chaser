import { Home, RotateCcw, ShieldAlert, ShoppingBag, Target, Trophy, Route } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface ResultModalProps {
  hud: HudSnapshot;
  onReplay: () => void;
  onHome: () => void;
}

export function ResultModal({ hud, onReplay, onHome }: ResultModalProps) {
  const isWin = hud.phase === 'won';

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-950/55 p-4">
      <div
        className={`w-full max-w-md rounded-3xl border-2 bg-slate-950/95 p-6 text-center shadow-2xl ${
          isWin ? 'border-amber-300 glow-gold' : 'border-rose-500 glow-siren'
        }`}
      >
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 ${
            isWin
              ? 'border-amber-300 bg-amber-500/20 text-amber-300'
              : 'border-rose-400 bg-rose-500/20 text-rose-400'
          }`}
        >
          {isWin ? <Trophy className="h-9 w-9" /> : <ShieldAlert className="h-9 w-9" />}
        </div>

        <h2
          className={`mt-3 font-display text-3xl sm:text-4xl font-extrabold arcade-text-shadow ${
            isWin ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {isWin ? 'CHOR PAKDA GAYA!' : 'GAME OVER'}
        </h2>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="flex flex-col items-center gap-1 rounded-2xl border border-white/10 bg-slate-900/90 p-3">
            <Route className="h-5 w-5 text-cyan-300" />
            <div className="font-mono-num text-lg font-extrabold text-cyan-300">
              {hud.distanceRun}m
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-2xl border border-white/10 bg-slate-900/90 p-3">
            <Target className="h-5 w-5 text-amber-300" />
            <div className="font-mono-num text-lg font-extrabold text-amber-300">
              {hud.itemsHit}
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-2xl border border-white/10 bg-slate-900/90 p-3">
            <ShoppingBag className={`h-5 w-5 ${isWin ? 'text-pink-300' : 'text-slate-500'}`} />
            <div className={`text-sm font-extrabold ${isWin ? 'text-pink-300' : 'text-slate-500'}`}>
              {isWin ? 'WIN' : 'LOST'}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            aria-label="Replay"
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-yellow-200 bg-gradient-to-b from-amber-400 to-orange-500 px-5 py-3.5 font-display text-xl font-extrabold text-slate-950 glow-gold transition-transform active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-6 w-6" />
          </button>

          <button
            type="button"
            onClick={onHome}
            aria-label="Home"
            className="flex h-14 w-16 items-center justify-center rounded-2xl border border-white/20 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Home className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
