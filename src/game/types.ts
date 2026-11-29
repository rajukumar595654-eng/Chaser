export type GamePhase = 'home' | 'intro' | 'playing' | 'won' | 'gameover';

export type MapZoneId = 'city' | 'bridge' | 'jungle' | 'ruins';

export type ObstacleKind =
  | 'roadblock_low'
  | 'roadblock_high'
  | 'stone'
  | 'branch'
  | 'cart'
  | 'dog'
  | 'bridge_gap'
  | 'river_gap';

export type KickItemKind = 'football' | 'ball' | 'bottle' | 'lathi';

export type CollectibleKind = 'gift' | 'coin' | 'diamond' | 'mango' | 'star';

export type DifficultyLevel = 'simple' | 'medium' | 'difficult';

export type GraphicsQuality = 'low' | 'high';

export interface GameSettings {
  sound: boolean;
  music: boolean;
  difficulty: DifficultyLevel;
  vibration: boolean;
  graphics: GraphicsQuality;
}

export interface HudSnapshot {
  phase: GamePhase;
  mapZone: MapZoneId;
  chorDistance: number;
  speedKmh: number;
  chorSlowTimer: number;
  chorHits: number;
  itemsHit: number;
  distanceRun: number;
  gifts: number;
  coins: number;
  diamonds: number;
  mangoes: number;
  stars: number;
}

export const MAP_META: Record<
  MapZoneId,
  {
    skyHex: number;
    fogHex: number;
    groundHex: number;
  }
> = {
  city: {
    skyHex: 0x38bdf8,
    fogHex: 0x93d5ff,
    groundHex: 0x64748b,
  },
  bridge: {
    skyHex: 0x22d3ee,
    fogHex: 0xa5f3fc,
    groundHex: 0x0284c7,
  },
  jungle: {
    skyHex: 0x60a5fa,
    fogHex: 0xbbf7d0,
    groundHex: 0x3f6212,
  },
  ruins: {
    skyHex: 0xf59e0b,
    fogHex: 0xfde68a,
    groundHex: 0x78716c,
  },
};
