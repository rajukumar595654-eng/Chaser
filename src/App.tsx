import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { HomeOverlay } from './components/HomeOverlay';
import { ResultModal } from './components/ResultModal';
import { ChorPoliceEngine } from './game/ChorPoliceEngine';
import { GameSettings, HudSnapshot } from './game/types';

const SETTINGS_STORAGE_KEY = 'chor_run_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  sound: true,
  music: true,
  difficulty: 'medium',
  vibration: true,
  graphics: 'high',
};

function loadInitialSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'home',
  mapZone: 'city',
  chorDistance: 28,
  speedKmh: 68,
  chorSlowTimer: 0,
  chorHits: 0,
  itemsHit: 0,
  distanceRun: 0,
  gifts: 0,
  coins: 0,
  diamonds: 0,
  mangoes: 0,
  stars: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChorPoliceEngine | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(loadInitialSettings);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new ChorPoliceEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    });
    engine.applySettings(settings);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Silent keyboard fallback alongside primary swipe controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engine.moveLeft();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engine.moveRight();
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        engine.jump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        engine.slide();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Swipe Controls (Touch & Mouse Drag)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !engineRef.current) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < 22) return;

    if (absX > absY) {
      if (dx < 0) engineRef.current.moveLeft();
      else engineRef.current.moveRight();
    } else {
      if (dy < 0) engineRef.current.jump();
      else engineRef.current.slide();
    }
  };

  const handleStartIntro = () => {
    engineRef.current?.startIntro();
  };

  const handleReplay = () => {
    engineRef.current?.startGameplay();
  };

  const handleHome = () => {
    engineRef.current?.goHome();
  };

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-slate-950"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Top HUD ALWAYS visible during Home, Intro, and Gameplay */}
      <GameHUD hud={hud} />

      {hud.phase === 'home' && (
        <HomeOverlay
          onPlay={handleStartIntro}
          settings={settings}
          onChangeSettings={setSettings}
        />
      )}

      {(hud.phase === 'won' || hud.phase === 'gameover') && (
        <ResultModal hud={hud} onReplay={handleReplay} onHome={handleHome} />
      )}
    </main>
  );
}
