import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  CollectibleInstance,
  createBirdMesh,
  createBoyModel,
  createBridgeSideProp,
  createChorModel,
  createCitySideProp,
  createCollectibleModel,
  createGirlfriendModel,
  createHandbagMesh,
  createJungleSideProp,
  createKickItemModel,
  createMarketBystander,
  createMonkeyMesh,
  createObstacleModel,
  createRuinsSideProp,
  HumanRig,
  KickItemInstance,
  ObstacleInstance,
} from './models';
import { createTextureBundle, TextureBundle } from './textures';
import {
  CollectibleKind,
  DifficultyLevel,
  GamePhase,
  GameSettings,
  HudSnapshot,
  KickItemKind,
  MAP_META,
  MapZoneId,
  ObstacleKind,
} from './types';

const LANE_X = [-2.45, 0, 2.45];
const CHUNK_LEN = 12;
const NUM_CHUNKS = 10;
const ROAD_WIDTH = 9.2;
const MAP_SEGMENT_METERS = 160;
const GRAVITY = 27.5;

const _targetBg = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetGround = new THREE.Color();
const _lookAt = new THREE.Vector3();

interface RoadChunk {
  group: THREE.Group;
  roadMesh: THREE.Mesh;
  zone: MapZoneId;
  cityProps: THREE.Group[];
  bridgeProps: THREE.Group[];
  jungleProps: THREE.Group[];
  ruinsProps: THREE.Group[];
  bystanders: { mesh: THREE.Group; baseX: number; side: number }[];
  loosePlank: THREE.Mesh;
  plankFalling: boolean;
  plankVelY: number;
  monkey: THREE.Group;
  bird: THREE.Group;
  z: number;
}

interface FlyingProjectile {
  mesh: THREE.Object3D;
  kind: KickItemKind;
  startPos: THREE.Vector3;
  progress: number;
  duration: number;
  state: 'flying' | 'bouncing';
  vel: THREE.Vector3;
  bounceLife: number;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface WindStreak {
  mesh: THREE.Mesh;
  speedMul: number;
}

export class ChorPoliceEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  public sound: SoundEngine;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: TextureBundle;

  private roadMats!: Record<MapZoneId, THREE.MeshStandardMaterial>;
  private groundMat!: THREE.MeshStandardMaterial;

  // Characters & Dropped World Bag
  private boy!: HumanRig;
  private girlfriend!: HumanRig;
  private chor!: HumanRig;
  private droppedBag!: THREE.Group;
  private droppedBagVel = new THREE.Vector3();
  private droppedBagActive = false;

  private chunks: RoadChunk[] = [];
  private obstacles: ObstacleInstance[] = [];
  private kickItems: KickItemInstance[] = [];
  private collectibles: CollectibleInstance[] = [];
  private projectiles: FlyingProjectile[] = [];
  private particlePool: PooledParticle[] = [];
  private particleGeo = new THREE.SphereGeometry(0.14, 7, 7);
  private windStreaks: WindStreak[] = [];
  private windGeo = new THREE.CylinderGeometry(0.015, 0.015, 2.6, 5);
  private fallingLeaves: { mesh: THREE.Mesh; phase: number; speedY: number }[] = [];

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;

  // Game State
  private phase: GamePhase = 'home';
  private introTime = 0;
  private introScene: 1 | 2 | 3 = 1;
  private introSpeed = 3.8;
  private slapTriggered = false;

  private mapZone: MapZoneId = 'city';
  private distanceRun = 0;
  private chorDistance = 28;
  private chorHits = 0;
  private chorSlowTimer = 0;
  private chorFallTimer = 0;
  private chorFallIsHit = false;
  private itemsHit = 0;

  // Persistent HUD Collectibles
  private gifts = 0;
  private coins = 0;
  private diamonds = 0;
  private mangoes = 0;
  private stars = 0;

  // Settings
  private difficulty: DifficultyLevel = 'medium';
  private vibrationEnabled = true;

  // Rare Weapon Pacing (150-200m gap!)
  private nextWeaponDist = 75;
  private weaponOnRoad = false;
  private riverSpawnCooldown = 0;

  // Boy Kinematics & Physics
  private targetLane = 1;
  private playerX = 0;
  private playerY = 0;
  private jumpVel = 0;
  private isJumping = false;
  private slideTimer = 0;
  private boyFallTimer = 0;
  private slowTimer = 0;
  private invulnTimer = 0;
  private kickAnimTimer = 0;
  private throwAnimTimer = 0;

  // Chor AI Kinematics & Physics
  private chorLane = 1;
  private chorX = 0;
  private chorY = 0;
  private chorJumpVel = 0;
  private chorIsJumping = false;
  private chorSlideTimer = 0;
  private chorInvulnTimer = 0;
  private chorLaneTimer = 1.2;

  // Spawning & Cadence
  private spawnAccum = 0;
  private nextSpawnGap = 15;
  private waveCount = 0;
  private stridePhase = 0;
  private lastFootstepSide = 0;
  private hudSyncTimer = 0;
  private dustAccum = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.sound = new SoundEngine();
    this.isSoftwareGl = this.detectSoftwareGl();
    this.loadCollectibles();

    this.initScene();
    this.bindEvents();
    this.setupHomeScene();
    this.emitHud();

    this.lastTime = performance.now();
    this.startLoop();
  }

  private loadCollectibles(): void {
    try {
      const raw = localStorage.getItem('chor_run_loot_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Record<CollectibleKind, number>>;
      this.gifts = Number(parsed.gift) || 0;
      this.coins = Number(parsed.coin) || 0;
      this.diamonds = Number(parsed.diamond) || 0;
      this.mangoes = Number(parsed.mango) || 0;
      this.stars = Number(parsed.star) || 0;
    } catch {
      // ignore storage errors
    }
  }

  private saveCollectibles(): void {
    try {
      localStorage.setItem(
        'chor_run_loot_v1',
        JSON.stringify({
          gift: this.gifts,
          coin: this.coins,
          diamond: this.diamonds,
          mango: this.mangoes,
          star: this.stars,
        }),
      );
    } catch {
      // ignore storage errors
    }
  }

  private vibrate(ms: number | number[]): void {
    if (!this.vibrationEnabled) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // ignore unsupported
    }
  }

  public applySettings(settings: GameSettings): void {
    this.sound.setMuted(!settings.sound);
    this.sound.setMusicEnabled(settings.music);
    this.difficulty = settings.difficulty;
    this.vibrationEnabled = settings.vibration;

    if (this.renderer) {
      const useHigh = settings.graphics === 'high' && !this.isSoftwareGl;
      this.renderer.setPixelRatio(useHigh ? Math.min(window.devicePixelRatio, 2) : 1);
      this.renderer.shadowMap.enabled = useHigh;
      this.handleResize();
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initMeta = MAP_META.city;
    this.scene.background = new THREE.Color(initMeta.skyHex);
    this.scene.fog = new THREE.Fog(initMeta.fogHex, 38, 98);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 165);
    this.camera.position.set(3.4, 2.8, 5.4);
    this.camera.lookAt(0, 1.3, -6);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 0.88);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    sunLight.position.set(14, 24, 12);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 75;
      const d = 19;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-10, 8, -18);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureBundle(maxAniso);

    this.roadMats = {
      city: new THREE.MeshStandardMaterial({ map: this.textures.roadCity, roughness: 0.75, metalness: 0.04 }),
      bridge: new THREE.MeshStandardMaterial({ map: this.textures.roadBridge, roughness: 0.78, metalness: 0.03 }),
      jungle: new THREE.MeshStandardMaterial({ map: this.textures.roadJungle, roughness: 0.82, metalness: 0.02 }),
      ruins: new THREE.MeshStandardMaterial({ map: this.textures.roadRuins, roughness: 0.86, metalness: 0.04 }),
    };
    this.groundMat = new THREE.MeshStandardMaterial({
      color: initMeta.groundHex,
      roughness: 0.9,
    });

    this.buildChunks();
    this.initParticlePool();
    this.initWindAndLeaves();

    this.boy = createBoyModel(this.textures);
    this.scene.add(this.boy.group);

    this.girlfriend = createGirlfriendModel(this.textures);
    this.scene.add(this.girlfriend.group);

    this.chor = createChorModel(this.textures);
    this.scene.add(this.chor.group);

    this.droppedBag = createHandbagMesh();
    this.droppedBag.scale.setScalar(1.25);
    this.droppedBag.visible = false;
    this.scene.add(this.droppedBag);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initParticlePool(): void {
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  private initWindAndLeaves(): void {
    // 3D Wind Speed Lines along camera periphery
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this.windGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      const side = i % 2 === 0 ? -1 : 1;
      mesh.position.set(side * (3.6 + Math.random() * 3.5), 0.7 + Math.random() * 3.4, -Math.random() * 42);
      this.scene.add(mesh);
      this.windStreaks.push({ mesh, speedMul: 1.35 + Math.random() * 0.65 });
    }

    // Jungle drifting leaves
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.14);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfacc15 : 0x4ade80,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(leafGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 10, 2.2 + Math.random() * 3.5, -Math.random() * 36);
      mesh.visible = false;
      this.scene.add(mesh);
      this.fallingLeaves.push({ mesh, phase: Math.random() * Math.PI * 2, speedY: 0.9 + Math.random() * 0.8 });
    }
  }

  private buildChunks(): void {
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, CHUNK_LEN);
    const groundGeo = new THREE.PlaneGeometry(48, CHUNK_LEN);
    const plankGeo = new THREE.BoxGeometry(2.1, 0.12, 0.65);
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });

    for (let i = 0; i < NUM_CHUNKS; i++) {
      const z = 12 - i * CHUNK_LEN;
      const group = new THREE.Group();
      group.position.z = z;

      const roadMesh = new THREE.Mesh(roadGeo, this.roadMats.city);
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.receiveShadow = true;
      group.add(roadMesh);

      const groundL = new THREE.Mesh(groundGeo, this.groundMat);
      groundL.rotation.x = -Math.PI / 2;
      groundL.position.set(-ROAD_WIDTH / 2 - 24, -0.05, 0);
      groundL.receiveShadow = true;

      const groundR = new THREE.Mesh(groundGeo, this.groundMat);
      groundR.rotation.x = -Math.PI / 2;
      groundR.position.set(ROAD_WIDTH / 2 + 24, -0.05, 0);
      groundR.receiveShadow = true;
      group.add(groundL, groundR);

      const cityProps: THREE.Group[] = [];
      const bridgeProps: THREE.Group[] = [];
      const jungleProps: THREE.Group[] = [];
      const ruinsProps: THREE.Group[] = [];
      const bystanders: { mesh: THREE.Group; baseX: number; side: number }[] = [];

      ([-1, 1] as const).forEach((side, sIdx) => {
        const xBase = side * (ROAD_WIDTH / 2 + 2.3);

        const cProp = createCitySideProp(side, i);
        cProp.position.set(xBase, 0, 0);
        group.add(cProp);
        cityProps.push(cProp);

        // Market bystander on sidewalk who steps aside
        const ped = createMarketBystander(i + sIdx);
        const baseX = side * 3.85;
        ped.position.set(baseX, 0, (sIdx - 0.5) * 4);
        ped.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        group.add(ped);
        bystanders.push({ mesh: ped, baseX, side });

        const bProp = createBridgeSideProp(side);
        bProp.position.set(xBase - side * 0.4, 0, 0);
        bProp.visible = false;
        group.add(bProp);
        bridgeProps.push(bProp);

        const jProp = createJungleSideProp(side, i);
        jProp.position.set(xBase, 0, 0);
        jProp.visible = false;
        group.add(jProp);
        jungleProps.push(jProp);

        const rProp = createRuinsSideProp(side, i);
        rProp.position.set(xBase, 0, 0);
        rProp.visible = false;
        group.add(rProp);
        ruinsProps.push(rProp);
      });

      // Loose bridge plank for Collapsing Bridge adventure
      const loosePlank = new THREE.Mesh(plankGeo, plankMat);
      loosePlank.position.set((i % 2 === 0 ? -1 : 1) * 3.3, 0.08, 0);
      loosePlank.visible = false;
      group.add(loosePlank);

      // Jungle monkey & bird
      const monkey = createMonkeyMesh();
      monkey.position.set((i % 2 === 0 ? -1 : 1) * 4.5, 2.2, 0);
      monkey.visible = false;
      group.add(monkey);

      const bird = createBirdMesh();
      bird.position.set((i % 2 === 0 ? -1 : 1) * 3.0, 4.4, -2);
      bird.visible = false;
      group.add(bird);

      this.scene.add(group);
      this.chunks.push({
        group,
        roadMesh,
        zone: 'city',
        cityProps,
        bridgeProps,
        jungleProps,
        ruinsProps,
        bystanders,
        loosePlank,
        plankFalling: false,
        plankVelY: 0,
        monkey,
        bird,
        z,
      });
    }
  }

  private configureChunkZone(chunk: RoadChunk, zone: MapZoneId): void {
    chunk.zone = zone;
    chunk.roadMesh.material = this.roadMats[zone];
    chunk.cityProps.forEach((p) => (p.visible = zone === 'city'));
    chunk.bystanders.forEach((b) => {
      b.mesh.visible = zone === 'city';
      b.mesh.position.x = b.baseX;
    });
    chunk.bridgeProps.forEach((p) => (p.visible = zone === 'bridge'));
    chunk.loosePlank.visible = zone === 'bridge';
    chunk.loosePlank.position.y = 0.08;
    chunk.loosePlank.rotation.set(0, 0, 0);
    chunk.plankFalling = false;
    chunk.plankVelY = 0;

    chunk.jungleProps.forEach((p) => (p.visible = zone === 'jungle'));
    chunk.monkey.visible = zone === 'jungle';
    chunk.bird.visible = zone === 'jungle';

    chunk.ruinsProps.forEach((p) => {
      p.visible = zone === 'ruins';
      p.userData.fallen = false;
      const wall = p.userData.fallWall as THREE.Group | undefined;
      if (wall) wall.rotation.z = 0;
    });
  }

  private getZoneAtDistance(distMeters: number): MapZoneId {
    const idx = Math.floor(Math.max(0, distMeters) / MAP_SEGMENT_METERS) % 4;
    return idx === 0 ? 'city' : idx === 1 ? 'bridge' : idx === 2 ? 'jungle' : 'ruins';
  }

  private applyAllChunksInstant(zone: MapZoneId): void {
    this.mapZone = zone;
    const meta = MAP_META[zone];
    this.chunks.forEach((c) => this.configureChunkZone(c, zone));
    (this.scene.background as THREE.Color).setHex(meta.skyHex);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(meta.fogHex);
    }
    this.groundMat.color.setHex(meta.groundHex);
  }

  private setupHomeScene(): void {
    this.applyAllChunksInstant('city');
    this.girlfriend.group.visible = false;
    this.droppedBag.visible = false;
    this.droppedBagActive = false;

    this.boy.group.visible = true;
    this.boy.group.rotation.set(0, 0, 0);
    this.resetPose(this.boy);

    this.chor.group.visible = true;
    this.chor.group.rotation.set(0, 0, 0);
    this.resetPose(this.chor);
    if (this.chor.bagProp) this.chor.bagProp.visible = true;
  }

  // ONE-TAKE CONTINUOUS SHOT: No scene cuts! Camera smoothly glides behind couple,
  // Chor runs in from behind camera, slaps Girlfriend, snatches bag, Boy chases seamlessly!
  public startIntro(): void {
    this.sound.unlock();
    this.clearDynamicEntities();
    this.applyAllChunksInstant('city');

    this.phase = 'intro';
    this.introTime = 0;
    this.introScene = 1;
    this.introSpeed = 3.8;
    this.slapTriggered = false;
    this.droppedBag.visible = false;
    this.droppedBagActive = false;

    this.distanceRun = 0;
    this.chorDistance = 26;
    this.chorHits = 0;
    this.chorSlowTimer = 0;
    this.chorFallTimer = 0;
    this.chorFallIsHit = false;
    this.itemsHit = 0;
    this.nextWeaponDist = 75;
    this.weaponOnRoad = false;

    this.targetLane = 1;
    this.playerX = -0.55;
    this.playerY = 0;
    this.jumpVel = 0;
    this.isJumping = false;
    this.slideTimer = 0;
    this.boyFallTimer = 0;
    this.slowTimer = 0;
    this.invulnTimer = 0;

    this.chorLane = 1;
    this.chorX = 1.35;
    this.chorY = 0;
    this.chorJumpVel = 0;
    this.chorIsJumping = false;
    this.chorSlideTimer = 0;
    this.chorInvulnTimer = 0;

    // Boy & Girlfriend BOTH walk forward (-Z, away from camera) in ONE continuous shot
    this.boy.group.visible = true;
    this.boy.group.position.set(this.playerX, 0, -1.0);
    this.boy.group.rotation.set(0, Math.PI, 0);
    this.resetPose(this.boy);

    this.girlfriend.group.visible = true;
    this.girlfriend.group.position.set(0.55, 0, -1.0);
    this.girlfriend.group.rotation.set(0, Math.PI, 0);
    if (this.girlfriend.bagProp) this.girlfriend.bagProp.visible = true;
    this.resetPose(this.girlfriend);

    // Chor approaches from BEHIND the camera (+Z -> -Z)
    this.chor.group.visible = true;
    this.chor.group.position.set(1.35, 0, 8.2);
    this.chor.group.rotation.set(0, Math.PI, 0);
    if (this.chor.bagProp) this.chor.bagProp.visible = false;
    this.resetPose(this.chor);

    this.emitHud();
  }

  // Seamless handoff from Intro -> Playing WITHOUT cutting camera or resetting positions!
  private seamlessEnterGameplay(): void {
    this.phase = 'playing';
    this.spawnAccum = 0;
    this.nextSpawnGap = 13;
    this.waveCount = 0;
    this.riverSpawnCooldown = 0;
    this.sound.startMusic();
    this.emitHud();
  }

  public startGameplay(): void {
    this.sound.unlock();
    // If skipping mid-intro, do NOT cut—just accelerate seamlessly into gameplay!
    if (this.phase === 'intro') {
      if (!this.slapTriggered) {
        if (this.girlfriend.bagProp) this.girlfriend.bagProp.visible = false;
        if (this.chor.bagProp) this.chor.bagProp.visible = true;
      }
      this.boy.group.rotation.set(0, Math.PI, 0);
      this.chor.group.rotation.set(0, Math.PI, 0);
      this.playerX = this.boy.group.position.x;
      this.chorX = this.chor.group.position.x;
      this.seamlessEnterGameplay();
      return;
    }

    this.clearDynamicEntities();
    this.applyAllChunksInstant('city');

    this.phase = 'playing';
    this.girlfriend.group.visible = false;
    this.droppedBag.visible = false;
    this.droppedBagActive = false;

    this.distanceRun = 0;
    this.chorDistance = 26;
    this.chorHits = 0;
    this.chorSlowTimer = 0;
    this.chorFallTimer = 0;
    this.chorFallIsHit = false;
    this.itemsHit = 0;
    this.nextWeaponDist = 75;
    this.weaponOnRoad = false;
    this.riverSpawnCooldown = 0;

    this.targetLane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.jumpVel = 0;
    this.isJumping = false;
    this.slideTimer = 0;
    this.boyFallTimer = 0;
    this.slowTimer = 0;
    this.invulnTimer = 0;
    this.kickAnimTimer = 0;
    this.throwAnimTimer = 0;

    this.chorLane = 1;
    this.chorX = 0;
    this.chorY = 0;
    this.chorJumpVel = 0;
    this.chorIsJumping = false;
    this.chorSlideTimer = 0;
    this.chorInvulnTimer = 0;
    this.chorLaneTimer = 1.2;

    this.spawnAccum = 0;
    this.nextSpawnGap = 13;
    this.waveCount = 0;

    this.boy.group.visible = true;
    this.boy.group.position.set(0, 0, 0);
    this.boy.group.rotation.set(0, Math.PI, 0);
    this.resetPose(this.boy);

    this.chor.group.visible = true;
    this.chor.group.rotation.set(0, Math.PI, 0);
    if (this.chor.bagProp) this.chor.bagProp.visible = true;
    this.resetPose(this.chor);

    this.sound.startMusic();
    this.emitHud();
  }

  public goHome(): void {
    this.sound.stopMusic();
    this.clearDynamicEntities();
    this.phase = 'home';
    this.distanceRun = 0;
    this.chorDistance = 28;
    this.chorHits = 0;
    this.chorSlowTimer = 0;
    this.chorFallTimer = 0;
    this.boyFallTimer = 0;
    this.windStreaks.forEach((w) => ((w.mesh.material as THREE.MeshBasicMaterial).opacity = 0));
    this.fallingLeaves.forEach((l) => (l.mesh.visible = false));
    this.setupHomeScene();
    this.emitHud();
  }

  public moveLeft(): void {
    if (this.phase !== 'playing' || this.boyFallTimer > 0) return;
    if (this.targetLane > 0) {
      this.targetLane -= 1;
      this.sound.playLaneSwitch();
    }
  }

  public moveRight(): void {
    if (this.phase !== 'playing' || this.boyFallTimer > 0) return;
    if (this.targetLane < 2) {
      this.targetLane += 1;
      this.sound.playLaneSwitch();
    }
  }

  public jump(): void {
    if (this.phase !== 'playing' || this.boyFallTimer > 0) return;
    if (!this.isJumping) {
      this.isJumping = true;
      this.jumpVel = 12.2;
      this.slideTimer = 0;
      this.sound.playJump();
      this.spawnBurst(this.playerX, 0.15, 0, 0xe5d3b3, 6);
    }
  }

  public slide(): void {
    if (this.phase !== 'playing' || this.boyFallTimer > 0) return;
    if (this.isJumping) {
      this.jumpVel = Math.min(this.jumpVel, -18.5);
    }
    if (this.slideTimer <= 0.15) {
      this.slideTimer = 0.64;
      this.sound.playSlide();
      this.spawnBurst(this.playerX, 0.15, 0.2, 0xd6c3a5, 5);
    }
  }

  public toggleMute(): boolean {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.emitHud();
    return next;
  }

  public toggleMusic(): boolean {
    const next = !this.sound.isMusicEnabled();
    this.sound.setMusicEnabled(next);
    this.emitHud();
    return next;
  }

  private resetPose(rig: HumanRig): void {
    rig.bodyPivot.position.set(0, 0, 0);
    rig.bodyPivot.rotation.set(0, 0, 0);
    rig.torsoGroup.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, 0, 0);
    rig.leftShoulder.rotation.set(0, 0, 0);
    rig.leftElbow.rotation.set(0, 0, 0);
    rig.rightShoulder.rotation.set(0, 0, 0);
    rig.rightElbow.rotation.set(0, 0, 0);
    rig.leftHip.rotation.set(0, 0, 0);
    rig.leftKnee.rotation.set(0, 0, 0);
    rig.rightHip.rotation.set(0, 0, 0);
    rig.rightKnee.rotation.set(0, 0, 0);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.cancelLoop();
  };

  private handleContextRestored = (): void => {
    this.lastTime = performance.now();
    this.startLoop();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private clearDynamicEntities(): void {
    this.obstacles.forEach((o) => this.scene.remove(o.group));
    this.obstacles = [];
    this.kickItems.forEach((k) => this.scene.remove(k.group));
    this.kickItems = [];
    this.collectibles.forEach((c) => this.scene.remove(c.group));
    this.collectibles = [];
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    this.particlePool.forEach((p) => {
      p.active = false;
      p.mesh.visible = false;
    });
  }

  // +30% faster base running speed scaled by Difficulty setting!
  private computePlayerSpeed(): number {
    const diffBase = this.difficulty === 'simple' ? 19.5 : this.difficulty === 'difficult' ? 25.5 : 22.5;
    const base = diffBase + Math.min(8.5, this.distanceRun * 0.005);
    if (this.boyFallTimer > 0.35) return 7.0;
    if (this.boyFallTimer > 0 || this.slowTimer > 0) return Math.max(13.5, base * 0.62);
    return base;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.045);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private cancelLoop(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private update(dt: number): void {
    const nowSec = performance.now() * 0.001;

    if (this.phase === 'home') {
      this.updateHome(dt, nowSec);
      return;
    }

    if (this.phase === 'intro') {
      this.updateIntro(dt, nowSec);
      return;
    }

    if (this.phase === 'won' || this.phase === 'gameover') {
      this.updateEndState(dt, nowSec);
      return;
    }

    // === PLAYING ===
    const playerSpeed = this.computePlayerSpeed();

    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.kickAnimTimer > 0) this.kickAnimTimer -= dt;
    if (this.throwAnimTimer > 0) this.throwAnimTimer -= dt;
    if (this.chorInvulnTimer > 0) this.chorInvulnTimer -= dt;
    if (this.riverSpawnCooldown > 0) this.riverSpawnCooldown -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    // Girlfriend cleanly finishes scrolling past behind camera if skipped mid-intro
    if (this.girlfriend.group.visible) {
      this.girlfriend.group.position.z += playerSpeed * dt;
      if (this.girlfriend.group.position.z > 10) {
        this.girlfriend.group.visible = false;
      }
    }

    if (this.boyFallTimer > 0) {
      this.boyFallTimer = Math.max(0, this.boyFallTimer - dt);
      this.dustAccum += dt;
      if (this.dustAccum >= 0.07) {
        this.dustAccum = 0;
        this.spawnBurst(this.playerX, 0.25, 0.2, 0xd6c3a5, 3);
      }
    }

    if (this.chorFallTimer > 0) {
      this.chorFallTimer = Math.max(0, this.chorFallTimer - dt);
      if (this.chorFallTimer === 0 && this.droppedBagActive) {
        this.droppedBagActive = false;
        this.droppedBag.visible = false;
        if (this.chor.bagProp) this.chor.bagProp.visible = true;
      }
    }

    if (this.chorSlowTimer > 0) {
      this.chorSlowTimer -= dt;
      if (this.chorSlowTimer <= 0) {
        this.chorSlowTimer = 0;
        this.chorHits = 0;
        this.sound.playSpeedBack();
        this.emitHud();
      }
    }

    // Automatic Continuous 4-Adventure Map Rotation (no text banners!)
    this.distanceRun += playerSpeed * dt;
    const desiredZone = this.getZoneAtDistance(this.distanceRun);
    if (desiredZone !== this.mapZone) {
      this.mapZone = desiredZone;
    }

    const zMeta = MAP_META[this.mapZone];
    _targetBg.setHex(zMeta.skyHex);
    _targetFog.setHex(zMeta.fogHex);
    _targetGround.setHex(zMeta.groundHex);
    (this.scene.background as THREE.Color).lerp(_targetBg, 1 - Math.exp(-2.8 * dt));
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.lerp(_targetFog, 1 - Math.exp(-2.8 * dt));
    }
    this.groundMat.color.lerp(_targetGround, 1 - Math.exp(-2.8 * dt));

    // Distance-to-Chor Physics (scaled by difficulty)
    const escapeMul = this.difficulty === 'simple' ? 0.8 : this.difficulty === 'difficult' ? 1.25 : 1.0;
    if (this.chorFallTimer > 0) {
      this.chorDistance = Math.max(5.5, this.chorDistance - 5.6 * dt);
    } else if (this.chorSlowTimer > 0) {
      this.chorDistance = Math.max(6.5, this.chorDistance - 2.6 * dt);
    } else if (this.boyFallTimer > 0 || this.slowTimer > 0) {
      this.chorDistance += 5.2 * escapeMul * dt;
    } else {
      const drift = this.chorDistance < 24 ? 0.65 * escapeMul : -0.15;
      this.chorDistance = THREE.MathUtils.clamp(this.chorDistance + drift * dt, 10, 95);
    }

    if (this.chorDistance >= 95) {
      this.phase = 'gameover';
      this.sound.stopMusic();
      this.sound.playGameOver();
      this.emitHud();
      return;
    }

    // Dynamic Chase Music Tempo: faster when Chor is close, slower when Chor is far!
    const intensity = 1 - THREE.MathUtils.clamp((this.chorDistance - 8) / 70, 0, 1);
    this.sound.setChaseIntensity(intensity);

    this.scrollChunks(playerSpeed, dt, nowSec, true);
    this.updateWindAndLeaves(playerSpeed, dt, nowSec);

    // Smooth Boy Lane Turning & Snappy Jump Gravity
    const targetX = LANE_X[this.targetLane];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 14.5, dt);
    const lateralVel = (this.playerX - prevX) / Math.max(0.001, dt);

    if (this.isJumping) {
      this.playerY += this.jumpVel * dt;
      this.jumpVel -= GRAVITY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.jumpVel = 0;
        this.isJumping = false;
        this.spawnBurst(this.playerX, 0.12, 0, 0xd6c3a5, 5);
      }
    }
    if (this.slideTimer > 0) this.slideTimer -= dt;

    // Boy ALWAYS runs forward (-Z) away from camera!
    this.boy.group.rotation.set(0, Math.PI, 0);
    this.boy.group.position.x = this.playerX;
    this.boy.group.position.y = this.playerY;
    this.boy.group.position.z = THREE.MathUtils.damp(this.boy.group.position.z, 0, 8, dt);

    this.boy.contactShadow.position.y = 0.025 - this.playerY;
    this.boy.contactShadow.scale.setScalar(
      THREE.MathUtils.clamp(1 - this.playerY * 0.22, 0.45, 1),
    );

    this.stridePhase += dt * (playerSpeed * 0.56);

    if (this.boyFallTimer > 0) {
      this.animateRagdollFall(this.boy, 1 - this.boyFallTimer / 1.15, true, dt);
    } else {
      if (!this.isJumping && this.slideTimer <= 0) {
        const stepSide = Math.sin(this.stridePhase) >= 0 ? 1 : -1;
        if (stepSide !== this.lastFootstepSide) {
          this.lastFootstepSide = stepSide;
          this.sound.playFootstep((playerSpeed - 22) / 10);
        }
      }
      const boyLean = this.slowTimer > 0 ? -0.04 : 0.2;
      this.animateHumanRunner(
        this.boy,
        this.stridePhase,
        this.isJumping,
        this.slideTimer > 0,
        lateralVel,
        boyLean,
        dt,
      );

      if (this.kickAnimTimer > 0) {
        this.boy.rightHip.rotation.x = -1.35;
        this.boy.rightKnee.rotation.x = 0.15;
        this.boy.leftShoulder.rotation.x = -0.65;
      } else if (this.throwAnimTimer > 0) {
        this.boy.rightShoulder.rotation.x = -1.85;
        this.boy.rightElbow.rotation.x = -0.2;
      }
    }

    // === CHOR AI ===
    const visualChorZ = -THREE.MathUtils.clamp(this.chorDistance * 0.55 + 2.5, 4.5, 34);
    this.chor.group.rotation.set(0, Math.PI, 0);
    this.updateChorAI(visualChorZ, dt);

    this.updateDroppedBag(dt);

    // Spawn waves (gap adjusted slightly by difficulty)
    this.spawnAccum += playerSpeed * dt;
    if (this.spawnAccum >= this.nextSpawnGap) {
      this.spawnAccum = 0;
      const diffGap = this.difficulty === 'simple' ? 2.8 : this.difficulty === 'difficult' ? -2.2 : 0;
      this.nextSpawnGap = THREE.MathUtils.clamp(18.5 + diffGap - this.distanceRun * 0.002, 12.8, 22.0);
      this.spawnWave(-88);
    }

    this.updateObstacles(playerSpeed, visualChorZ, dt, nowSec);
    this.updateKickItems(playerSpeed, dt, nowSec);
    this.updateCollectibles(playerSpeed, dt, nowSec);
    this.updateProjectiles(dt);
    this.updateParticles(dt);

    // Ultra-smooth Camera strictly BEHIND Boy + speed & adventure shake!
    const speedRatio = THREE.MathUtils.clamp((playerSpeed - 20) / 11, 0, 1);
    let totalShake = 0.024 * speedRatio;
    if (this.mapZone === 'bridge') totalShake += 0.055;
    if (this.shakeTimer > 0) totalShake += this.shakeStrength;

    const sx = (Math.sin(nowSec * 41) + Math.cos(nowSec * 57)) * 0.5 * totalShake;
    const sy = (Math.cos(nowSec * 47) + Math.sin(nowSec * 63)) * 0.5 * totalShake;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX * 0.52, 6.2, dt) + sx;
    this.camera.position.y =
      THREE.MathUtils.damp(this.camera.position.y, 3.85 + this.playerY * 0.38, 6.2, dt) + sy;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 6.2, 5.5, dt);
    _lookAt.set(this.playerX * 0.35, 1.45 + this.playerY * 0.25, -13);
    this.camera.lookAt(_lookAt);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.065) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateChorAI(visualChorZ: number, dt: number): void {
    if (this.chorIsJumping) {
      this.chorY += this.chorJumpVel * dt;
      this.chorJumpVel -= GRAVITY * dt;
      if (this.chorY <= 0) {
        this.chorY = 0;
        this.chorJumpVel = 0;
        this.chorIsJumping = false;
      }
    }
    if (this.chorSlideTimer > 0) this.chorSlideTimer -= dt;

    this.chor.group.position.set(this.chorX, this.chorY, visualChorZ);
    this.chor.contactShadow.position.y = 0.025 - this.chorY;
    this.chor.contactShadow.scale.setScalar(
      THREE.MathUtils.clamp(1 - this.chorY * 0.22, 0.45, 1),
    );

    if (this.chorFallTimer > 0) {
      const total = this.chorFallIsHit ? 2.0 : 1.15;
      const progress = 1 - this.chorFallTimer / total;
      if (this.chorFallIsHit && progress < 0.22) {
        const sp = progress / 0.22;
        this.chor.bodyPivot.rotation.x = THREE.MathUtils.lerp(0.15, 0.72, sp);
        this.chor.bodyPivot.rotation.z = Math.sin(sp * 18) * 0.25;
        this.chor.leftShoulder.rotation.x = -1.1;
        this.chor.rightShoulder.rotation.x = -0.9;
      } else {
        const rem = this.chorFallIsHit ? (progress - 0.22) / 0.78 : progress;
        this.animateRagdollFall(this.chor, rem, !this.chorFallIsHit, dt);
      }
      return;
    }

    // Look ahead for obstacles (including full-width river_gap!)
    let threat: ObstacleInstance | null = null;
    let closestDist = 999;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.hit) continue;
      const isSameLane = o.kind === 'river_gap' || o.lane === this.chorLane || Math.abs(o.group.position.x - this.chorX) < 1.25;
      if (!isSameLane) continue;
      const dz = visualChorZ - o.group.position.z;
      if (dz > 0.5 && dz < 8.5 && dz < closestDist) {
        closestDist = dz;
        threat = o;
      }
    }

    if (threat && closestDist < 6.8) {
      const dodgeSkill = this.chorSlowTimer > 0 ? 0.72 : 0.9;
      if (threat.kind === 'river_gap' || threat.kind === 'bridge_gap') {
        if (!this.chorIsJumping && this.chorSlideTimer <= 0 && Math.random() < 0.94) {
          this.chorIsJumping = true;
          this.chorJumpVel = 12.2;
        }
      } else if (threat.clearanceY > 0) {
        if (this.chorSlideTimer <= 0 && !this.chorIsJumping && Math.random() < dodgeSkill) {
          this.chorSlideTimer = 0.64;
        }
      } else if (Math.random() < 0.52) {
        if (!this.chorIsJumping && this.chorSlideTimer <= 0 && Math.random() < dodgeSkill) {
          this.chorIsJumping = true;
          this.chorJumpVel = 12.0;
        }
      } else if (Math.random() < dodgeSkill) {
        const candidates = [0, 1, 2].filter(
          (l) =>
            l !== this.chorLane &&
            !this.obstacles.some(
              (o) =>
                o.lane === l && Math.abs(o.group.position.z - threat!.group.position.z) < 5.0,
            ),
        );
        if (candidates.length > 0) {
          this.chorLane = candidates[Math.floor(Math.random() * candidates.length)];
          this.chorLaneTimer = 1.0;
        }
      }
    } else {
      this.chorLaneTimer -= dt;
      if (this.chorLaneTimer <= 0) {
        this.chorLaneTimer = 1.0 + Math.random() * 1.1;
        this.chorLane = Math.floor(Math.random() * 3);
      }
    }

    const prevChorX = this.chorX;
    this.chorX = THREE.MathUtils.damp(this.chorX, LANE_X[this.chorLane], 11.0, dt);
    const chorLatVel = (this.chorX - prevChorX) / Math.max(0.001, dt);
    this.chor.group.position.x = this.chorX;

    const chorStride = this.chorSlowTimer > 0 ? this.stridePhase * 0.65 : this.stridePhase * 1.05;
    const chorLean = this.chorSlowTimer > 0 ? -0.05 : 0.24;
    this.animateHumanRunner(
      this.chor,
      chorStride + 1.1,
      this.chorIsJumping,
      this.chorSlideTimer > 0,
      chorLatVel,
      chorLean,
      dt,
    );
  }

  private updateHome(dt: number, nowSec: number): void {
    this.scrollChunks(15, dt, nowSec, false);
    this.stridePhase += dt * 9.5;
    const sway = Math.sin(nowSec * 1.1) * 1.3;
    const swayVel = Math.cos(nowSec * 1.1) * 1.3 * 1.1;

    // On Home screen ONLY, characters face camera so user sees their faces clearly
    this.chor.group.rotation.set(0, 0, 0);
    this.boy.group.rotation.set(0, 0, 0);
    this.chor.group.position.set(sway, 0, -6.5);
    this.boy.group.position.set(sway * 0.85, 0, -0.5);
    this.animateHumanRunner(this.chor, this.stridePhase + 0.8, false, false, -swayVel, 0.14, dt);
    this.animateHumanRunner(this.boy, this.stridePhase, false, false, -swayVel * 0.85, 0.14, dt);

    const camX = 3.6 + Math.sin(nowSec * 0.45) * 0.65;
    this.camera.position.set(camX, 2.7, 5.4);
    this.camera.lookAt(sway * 0.45, 1.35, -3.5);
  }

  // ONE-TAKE CONTINUOUS CAMERA SHOT: Intro -> Chase with ZERO scene cut!
  private updateIntro(dt: number, nowSec: number): void {
    this.introTime += dt;
    this.updateParticles(dt);

    const t = this.introTime;
    let nextScene: 1 | 2 | 3 = 1;
    if (t >= 5.1) nextScene = 3;
    else if (t >= 2.6) nextScene = 2;

    if (nextScene !== this.introScene) {
      this.introScene = nextScene;
      this.emitHud();
    }

    // Continuous smooth speed ramp during Scene 3 from walking (3.8) -> sprint!
    const targetSpeed = this.introScene === 3 ? this.computePlayerSpeed() : 3.8;
    const accelRate = this.introScene === 3 ? 2.4 : 6.0;
    this.introSpeed = THREE.MathUtils.damp(this.introSpeed, targetSpeed, accelRate, dt);
    this.scrollChunks(this.introSpeed, dt, nowSec, true);

    if (this.introScene === 1) {
      // Boy & Girlfriend walking forward (-Z) while camera smoothly glides behind them
      this.boy.group.rotation.set(0, Math.PI, 0);
      this.girlfriend.group.rotation.set(0, Math.PI, 0);
      this.boy.group.position.set(-0.55, 0, -1.0);
      this.girlfriend.group.position.set(0.55, 0, -1.0);
      this.animateHumanRunner(this.boy, t * 5.4, false, false, 0, 0.05, dt);
      this.animateHumanRunner(this.girlfriend, t * 5.4 + 0.45, false, false, 0, 0.05, dt);

      // Chor enters from behind camera after 1.3s
      const chorP = THREE.MathUtils.clamp((t - 1.2) / 1.4, 0, 1);
      this.chor.group.position.set(1.25, 0, THREE.MathUtils.lerp(8.2, 2.2, chorP));
      this.animateHumanRunner(this.chor, nowSec * 9.5, false, false, 0, 0.16, dt);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0, 4.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.65, 4.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 4.6, 4.5, dt);
      _lookAt.set(0, 1.35, -7);
      this.camera.lookAt(_lookAt);
    }

    if (this.introScene === 2) {
      const local = t - 2.6;
      this.animateHumanRunner(this.boy, t * 5.4, false, false, 0, 0.05, dt);

      if (local < 0.65) {
        const p = local / 0.65;
        this.chor.group.position.set(
          THREE.MathUtils.lerp(1.25, 0.95, p),
          0,
          THREE.MathUtils.lerp(2.2, -0.85, p),
        );
        this.animateHumanRunner(this.chor, nowSec * 10.5, false, false, 0, 0.18, dt);
        this.chor.rightShoulder.rotation.x = -1.7 * p;
        this.animateHumanRunner(this.girlfriend, t * 5.4 + 0.45, false, false, 0, 0.05, dt);
      } else {
        if (!this.slapTriggered) {
          this.slapTriggered = true;
          this.sound.playSlap();
          this.vibrate(90);
          if (this.girlfriend.bagProp) this.girlfriend.bagProp.visible = false;
          if (this.chor.bagProp) this.chor.bagProp.visible = true;
          this.spawnBurst(0.65, 1.45, -1.0, 0xfacc15, 16);
          this.spawnBurst(0.65, 1.45, -1.0, 0xef4444, 10);
        }
        const p = THREE.MathUtils.clamp((local - 0.65) / 1.85, 0, 1);
        // Girlfriend reels right & stops while holding cheek
        this.girlfriend.group.position.set(
          THREE.MathUtils.damp(this.girlfriend.group.position.x, 1.85, 7, dt),
          0,
          this.girlfriend.group.position.z + 2.2 * dt,
        );
        this.girlfriend.bodyPivot.rotation.set(-0.22, 0, -0.25);
        this.girlfriend.rightShoulder.rotation.x = -1.7;
        this.girlfriend.rightElbow.rotation.x = -0.9;

        // Chor sprints ahead down the road (-Z) & chase music kicks in seamlessly!
        this.sound.startMusic();
        this.chor.group.position.set(
          THREE.MathUtils.lerp(0.95, 0, p),
          0,
          THREE.MathUtils.lerp(-0.85, -14.5, p),
        );
        this.animateHumanRunner(this.chor, nowSec * 12.5, false, false, 0, 0.24, dt);
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0.15, 4.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.9, 4.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 5.0, 4.5, dt);
      _lookAt.set(0.15, 1.4, -8);
      this.camera.lookAt(_lookAt);
    }

    if (this.introScene === 3) {
      const local = t - 5.1;
      const p = THREE.MathUtils.clamp(local / 2.1, 0, 1);

      // Girlfriend naturally falls behind as Boy sprints away!
      if (this.girlfriend.group.visible) {
        this.girlfriend.group.position.z += this.introSpeed * dt;
        if (this.girlfriend.group.position.z > 9) {
          this.girlfriend.group.visible = false;
        }
      }

      // Boy glides seamlessly to center lane (x: -0.55 -> 0, z: -1 -> 0) and accelerates!
      const prevBx = this.boy.group.position.x;
      this.playerX = THREE.MathUtils.damp(this.boy.group.position.x, 0, 4.2, dt);
      this.boy.group.position.x = this.playerX;
      this.boy.group.position.z = THREE.MathUtils.damp(this.boy.group.position.z, 0, 3.8, dt);
      const bLatVel = (this.playerX - prevBx) / Math.max(0.001, dt);
      this.stridePhase += dt * (this.introSpeed * 0.56);
      this.animateHumanRunner(this.boy, this.stridePhase, false, false, bLatVel, 0.2, dt);

      // Chor accelerates smoothly to chase distance (-14.5 -> -17)
      this.chorX = THREE.MathUtils.damp(this.chor.group.position.x, 0, 5, dt);
      this.chor.group.position.x = this.chorX;
      this.chor.group.position.z = THREE.MathUtils.lerp(-14.5, -17.0, p);
      this.animateHumanRunner(this.chor, this.stridePhase * 1.05 + 1.1, false, false, 0, 0.24, dt);

      // Camera smoothly rises into full gameplay chase framing — ZERO CUT!
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX * 0.52, 5.0, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 3.85, 4.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 6.2, 4.0, dt);
      _lookAt.set(this.playerX * 0.35, 1.45, -13);
      this.camera.lookAt(_lookAt);
    }

    if (t >= 7.2) {
      this.seamlessEnterGameplay();
    }
  }

  private updateEndState(dt: number, nowSec: number): void {
    this.updateParticles(dt);
    this.updateProjectiles(dt);
    this.updateDroppedBag(dt);

    if (this.phase === 'won') {
      this.boy.group.position.set(-0.7, Math.abs(Math.sin(nowSec * 4.5)) * 0.1, -1.7);
      this.boy.group.rotation.set(0, 0.35, 0);
      this.resetPose(this.boy);
      this.boy.leftShoulder.rotation.x = -2.2;
      this.boy.rightShoulder.rotation.x = -2.2;

      this.chor.group.position.set(0.6, 0, -2.1);
      this.chor.group.rotation.set(0, 0, 0);
      this.chor.bodyPivot.position.y = 0.22;
      this.chor.bodyPivot.rotation.set(-Math.PI / 2, 0.25, 0.35);
      this.chor.leftHip.rotation.x = -0.45;
      this.chor.leftKnee.rotation.x = 0.65;
      this.chor.rightHip.rotation.x = -0.25;
      this.chor.rightKnee.rotation.x = 0.45;
      this.chor.leftShoulder.rotation.z = -0.7;
      this.chor.rightShoulder.rotation.z = 0.7;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0.25, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.5, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 3.8, 4, dt);
      this.camera.lookAt(0, 0.9, -1.9);
    } else {
      this.chor.group.position.z -= 18 * dt;
      this.animateHumanRunner(this.chor, nowSec * 11, false, false, 0, 0.2, dt);
      this.boy.bodyPivot.rotation.x = 0.22;
      this.camera.lookAt(0, 1.2, -12);
    }
  }

  private scrollChunks(speed: number, dt: number, nowSec: number, animateAdventures: boolean): void {
    const totalLen = NUM_CHUNKS * CHUNK_LEN;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      c.z += speed * dt;
      if (c.z > 22) {
        c.z -= totalLen;
        if (this.phase === 'playing') {
          // Seamless horizon biome transition: chunk adopts the zone 90m ahead!
          const horizonZone = this.getZoneAtDistance(this.distanceRun + 92);
          this.configureChunkZone(c, horizonZone);
        }
      }
      c.group.position.z = c.z;

      if (!animateAdventures) continue;

      // Adventure 1: Market people step aside as player approaches
      if (c.zone === 'city') {
        for (let b = 0; b < c.bystanders.length; b++) {
          const ped = c.bystanders[b];
          const near = c.z > -18 && c.z < 6 ? 1 : 0;
          const targetX = ped.baseX + ped.side * near * 1.15;
          ped.mesh.position.x = THREE.MathUtils.damp(ped.mesh.position.x, targetX, 7, dt);
        }
      }

      // Adventure 2: Collapsing Bridge shaking & falling planks!
      if (c.zone === 'bridge') {
        if (!c.plankFalling && c.z > -16 && c.z < -4) {
          c.plankFalling = true;
          c.plankVelY = -1.5;
        }
        if (c.plankFalling && c.loosePlank.visible) {
          c.plankVelY -= 16 * dt;
          c.loosePlank.position.y += c.plankVelY * dt;
          c.loosePlank.rotation.z += 2.8 * dt;
          c.loosePlank.rotation.x += 1.9 * dt;
          if (c.loosePlank.position.y < -3.5) {
            c.loosePlank.visible = false;
          }
        } else {
          c.loosePlank.position.y = 0.08 + Math.sin(nowSec * 36 + i) * 0.03;
        }
      }

      // Adventure 4: Jungle monkeys jump & birds flap overhead!
      if (c.zone === 'jungle') {
        c.monkey.position.y = 2.0 + Math.abs(Math.sin(nowSec * 3.8 + i * 1.3)) * 1.45;
        c.monkey.rotation.y = Math.sin(nowSec * 2 + i) * 0.4;

        c.bird.position.x = Math.sin(nowSec * 1.5 + i) * 4.5;
        c.bird.position.y = 4.2 + Math.sin(nowSec * 4 + i) * 0.45;
        const wingL = c.bird.userData.wingL as THREE.Mesh | undefined;
        const wingR = c.bird.userData.wingR as THREE.Mesh | undefined;
        const flap = Math.sin(nowSec * 16 + i) * 0.55;
        if (wingL) wingL.rotation.z = flap;
        if (wingR) wingR.rotation.z = -flap;
      }

      // Adventure 5: Khandar old walls crumble/tilt & puff dust!
      if (c.zone === 'ruins') {
        for (let r = 0; r < c.ruinsProps.length; r++) {
          const rp = c.ruinsProps[r];
          const wall = rp.userData.fallWall as THREE.Group | undefined;
          const side = (rp.userData.side as number) || 1;
          if (!rp.userData.fallen && c.z > -20 && c.z < -4) {
            rp.userData.fallen = true;
            this.shakeTimer = 0.28;
            this.shakeStrength = 0.075;
            this.sound.playCrumble();
            this.spawnBurst(side * 5.2, 1.2, c.z, 0xa8a29e, 10);
          }
          if (rp.userData.fallen && wall) {
            wall.rotation.z = THREE.MathUtils.damp(wall.rotation.z, side * 0.36, 4.5, dt);
          }
        }
      }
    }
  }

  private updateWindAndLeaves(speed: number, dt: number, nowSec: number): void {
    const speedRatio = THREE.MathUtils.clamp((speed - 19) / 11, 0, 1);
    for (let i = 0; i < this.windStreaks.length; i++) {
      const w = this.windStreaks[i];
      w.mesh.position.z += speed * w.speedMul * dt;
      if (w.mesh.position.z > 8) {
        w.mesh.position.z = -40 - Math.random() * 14;
      }
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = speedRatio * 0.42;
    }

    const showLeaves = this.mapZone === 'jungle';
    for (let i = 0; i < this.fallingLeaves.length; i++) {
      const l = this.fallingLeaves[i];
      l.mesh.visible = showLeaves;
      if (!showLeaves) continue;
      l.mesh.position.z += speed * 0.85 * dt;
      l.mesh.position.y -= l.speedY * dt;
      l.mesh.position.x += Math.sin(nowSec * 3.5 + l.phase) * 1.4 * dt;
      l.mesh.rotation.x += 2.4 * dt;
      l.mesh.rotation.z += 3.1 * dt;
      if (l.mesh.position.y < 0.1 || l.mesh.position.z > 8) {
        l.mesh.position.set((Math.random() - 0.5) * 9.5, 4.2 + Math.random() * 2.5, -34 - Math.random() * 12);
      }
    }
  }

  private animateHumanRunner(
    rig: HumanRig,
    phase: number,
    isJumping: boolean,
    isSliding: boolean,
    lateralVel: number,
    forwardLean: number,
    dt: number,
  ): void {
    if (isSliding) {
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.04, 14, dt);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -1.22, 14, dt);
      rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, 0, 12, dt);
      rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, 0, 12, dt);
      rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, -0.35, 14, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.95, 14, dt);
      rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, -0.45, 14, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.25, 14, dt);
      rig.leftShoulder.rotation.x = 0.65;
      rig.rightShoulder.rotation.x = 0.65;
      rig.leftElbow.rotation.x = -0.4;
      rig.rightElbow.rotation.x = -0.4;
      return;
    }

    const turnYaw = THREE.MathUtils.clamp(-lateralVel * 0.03, -0.42, 0.42);
    const bankRoll = THREE.MathUtils.clamp(lateralVel * 0.016, -0.22, 0.22);
    rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, turnYaw, 12, dt);
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, bankRoll, 12, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, forwardLean, 10, dt);

    if (isJumping) {
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 12, dt);
      rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, -0.85, 10, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 1.25, 10, dt);
      rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, 0.45, 10, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.55, 10, dt);
      rig.leftShoulder.rotation.x = -1.2;
      rig.rightShoulder.rotation.x = -0.85;
      rig.leftElbow.rotation.x = -0.7;
      rig.rightElbow.rotation.x = -0.7;
      return;
    }

    const s = Math.sin(phase);
    const c = Math.cos(phase);

    rig.bodyPivot.position.y = Math.abs(c) * 0.095;
    rig.torsoGroup.rotation.y = -s * 0.08;

    rig.leftHip.rotation.x = s * 0.85;
    rig.rightHip.rotation.x = -s * 0.85;
    rig.leftKnee.rotation.x = Math.max(0.08, -c * 1.15);
    rig.rightKnee.rotation.x = Math.max(0.08, c * 1.15);

    rig.leftShoulder.rotation.x = -s * 0.78;
    rig.rightShoulder.rotation.x = s * 0.78;
    rig.leftElbow.rotation.x = -0.95 + Math.max(0, s) * 0.35;
    rig.rightElbow.rotation.x = -0.95 + Math.max(0, -s) * 0.35;
  }

  private animateRagdollFall(rig: HumanRig, progress: number, isForwardTrip: boolean, dt: number): void {
    if (progress < 0.72) {
      const p = progress / 0.72;
      const bounce = Math.abs(Math.sin(p * Math.PI * 2)) * 0.24;
      const dir = isForwardTrip ? 1 : -1;
      const rotX = dir * (p * Math.PI * 1.65);
      const targetComY = THREE.MathUtils.lerp(0.9, 0.34 + bounce, Math.min(1, p * 3.2));
      rig.bodyPivot.position.y = targetComY - 0.9 * Math.cos(rotX);
      rig.bodyPivot.rotation.x = rotX;
      rig.bodyPivot.rotation.z = Math.sin(p * Math.PI * 2) * 0.42;
      rig.leftHip.rotation.x = -1.25 + Math.sin(p * 12) * 0.4;
      rig.rightHip.rotation.x = -0.95 + Math.cos(p * 12) * 0.4;
      rig.leftKnee.rotation.x = 0.75;
      rig.rightKnee.rotation.x = 0.6;
      rig.leftShoulder.rotation.x = -1.8 + Math.sin(p * 14) * 0.5;
      rig.rightShoulder.rotation.x = -1.5 + Math.cos(p * 14) * 0.5;
    } else {
      const recover = (progress - 0.72) / 0.28;
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 10, dt);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0.12, 10, dt);
      rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, 0, 10, dt);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(-0.4, 0, recover);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(-0.4, 0, recover);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(0.5, 0.1, recover);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(0.5, 0.1, recover);
    }
  }

  private spawnWave(zPos: number): void {
    this.waveCount += 1;
    const spawnZone = this.getZoneAtDistance(this.distanceRun + 88);

    // Special Adventure Moment: Full-width River Jump in Bridge/Jungle!
    if (
      (spawnZone === 'bridge' || spawnZone === 'jungle') &&
      this.riverSpawnCooldown <= 0 &&
      Math.random() < 0.28
    ) {
      this.riverSpawnCooldown = 5.5;
      const river = createObstacleModel('river_gap', this.textures);
      river.lane = 1;
      river.group.position.set(0, 0, zPos);
      this.scene.add(river.group);
      this.obstacles.push(river);
      return;
    }

    const laneIndices = [0, 1, 2];
    for (let i = laneIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [laneIndices[i], laneIndices[j]] = [laneIndices[j], laneIndices[i]];
    }

    // Zone-specific themed obstacles!
    let obsKinds: ObstacleKind[];
    if (spawnZone === 'city') {
      obsKinds = ['cart', 'dog', 'roadblock_low', 'roadblock_high'];
    } else if (spawnZone === 'bridge') {
      obsKinds = ['bridge_gap', 'roadblock_low', 'roadblock_high'];
    } else if (spawnZone === 'jungle') {
      obsKinds = ['stone', 'branch', 'roadblock_low'];
    } else {
      obsKinds = ['stone', 'roadblock_high', 'roadblock_low'];
    }

    const numObstacles = Math.random() < 0.42 ? 2 : 1;
    for (let i = 0; i < numObstacles; i++) {
      const lane = laneIndices[i];
      const kind = obsKinds[Math.floor(Math.random() * obsKinds.length)];
      const obs = createObstacleModel(kind, this.textures);
      obs.lane = lane;
      obs.group.position.set(LANE_X[lane], 0, zPos);
      this.scene.add(obs.group);
      this.obstacles.push(obs);
    }

    // RARE WEAPON OBJECTS: Only spawn after 150-200m distance gap!
    if (!this.weaponOnRoad && this.distanceRun >= this.nextWeaponDist) {
      this.weaponOnRoad = true;
      const safeLane = laneIndices[2];
      const itemKinds: KickItemKind[] = ['football', 'ball', 'bottle', 'lathi'];
      const kind = itemKinds[Math.floor(Math.random() * itemKinds.length)];
      const item = createKickItemModel(kind, this.textures);
      item.lane = safeLane;
      item.group.position.set(LANE_X[safeLane], 0, zPos);
      this.scene.add(item.group);
      this.kickItems.push(item);
    } else if (this.waveCount % 2 === 0) {
      // Spawn Top-HUD Collectibles (Coins, Mangoes, Stars, Diamonds, Gift Boxes) in safe lane!
      const safeLane = laneIndices[2];
      const roll = Math.random();
      if (roll < 0.52) {
        for (let c = 0; c < 3; c++) {
          const item = createCollectibleModel('coin');
          item.group.position.set(LANE_X[safeLane], 0, zPos - c * 2.1);
          this.scene.add(item.group);
          this.collectibles.push(item);
        }
      } else {
        const specialKind: CollectibleKind =
          roll < 0.7 ? 'mango' : roll < 0.84 ? 'star' : roll < 0.94 ? 'diamond' : 'gift';
        const item = createCollectibleModel(specialKind);
        item.group.position.set(LANE_X[safeLane], 0, zPos);
        this.scene.add(item.group);
        this.collectibles.push(item);
      }
    }
  }

  private scheduleNextWeapon(): void {
    this.weaponOnRoad = false;
    // After Hit #1 slow window, ensure next weapon is ~150m ahead so 2nd hit is tense yet achievable
    const gap = this.chorSlowTimer > 0 ? 145 + Math.random() * 20 : 150 + Math.random() * 50;
    this.nextWeaponDist = this.distanceRun + gap;
  }

  private updateObstacles(speed: number, visualChorZ: number, dt: number, nowSec: number): void {
    const playerHalfW = 0.34;
    const playerHeight = this.slideTimer > 0 ? 0.84 : 1.72;
    const playerBottom = this.playerY;
    const playerTop = playerBottom + playerHeight;

    const chorHeight = this.chorSlideTimer > 0 ? 0.84 : 1.72;
    const chorBottom = this.chorY;
    const chorTop = chorBottom + chorHeight;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      // Carts roll slightly toward player; Dogs run laterally across lanes!
      const extraZ = obs.kind === 'cart' && obs.moveSpeed ? obs.moveSpeed * dt : 0;
      obs.group.position.z += speed * dt + extraZ;

      if (obs.kind === 'dog' && obs.moveDir && obs.moveSpeed) {
        obs.group.position.x += obs.moveDir * obs.moveSpeed * dt;
        if (obs.group.position.x > 3.2) {
          obs.group.position.x = 3.2;
          obs.moveDir = -1;
          obs.group.rotation.y = Math.PI;
        } else if (obs.group.position.x < -3.2) {
          obs.group.position.x = -3.2;
          obs.moveDir = 1;
          obs.group.rotation.y = 0;
        }
        if (obs.legs) {
          obs.legs.forEach((leg, idx) => {
            leg.rotation.z = Math.sin(nowSec * 18 + idx * 1.6) * 0.55;
          });
        }
      }

      const oz = obs.group.position.z;
      const ox = obs.group.position.x;
      const halfD = obs.depth * 0.44;
      const halfW = obs.width * 0.45;

      // 1. Check Boy collision
      if (!obs.hit && this.invulnTimer <= 0 && this.boyFallTimer <= 0) {
        if (Math.abs(oz) < halfD + 0.32 && Math.abs(this.playerX - ox) < halfW + playerHalfW) {
          const hitsBottom = playerBottom < obs.height - 0.1;
          const hitsTop = playerTop > obs.clearanceY + 0.05;
          if (hitsBottom && hitsTop) {
            obs.hit = true;
            const isWater = obs.kind === 'river_gap' || obs.kind === 'bridge_gap';
            if (!isWater) {
              obs.group.rotation.x = 0.45;
              obs.group.position.z -= 0.7;
              this.sound.playBoyFall();
            } else {
              this.sound.playWaterFall();
              this.spawnBurst(this.playerX, 0.35, 0, 0x38bdf8, 18);
            }

            this.boyFallTimer = 1.15;
            this.slowTimer = 1.5;
            this.invulnTimer = 1.7;
            this.isJumping = false;
            this.playerY = 0;
            this.jumpVel = 0;
            this.slideTimer = 0;
            this.chorDistance = Math.min(95, this.chorDistance + 7);
            this.vibrate([120, 40, 80]);
            this.spawnBurst(this.playerX, 0.4, 0, 0xd6c3a5, 14);
            this.emitHud();
          }
        }
      }

      // 2. Check Chor collision
      if (!obs.hit && this.chorInvulnTimer <= 0 && this.chorFallTimer <= 0) {
        if (
          Math.abs(oz - visualChorZ) < halfD + 0.32 &&
          Math.abs(this.chorX - ox) < halfW + playerHalfW
        ) {
          const hitsBottom = chorBottom < obs.height - 0.1;
          const hitsTop = chorTop > obs.clearanceY + 0.05;
          if (hitsBottom && hitsTop) {
            obs.hit = true;
            const isWater = obs.kind === 'river_gap' || obs.kind === 'bridge_gap';
            if (!isWater) {
              obs.group.rotation.x = 0.45;
              this.sound.playObstacleHit();
            } else {
              this.sound.playWaterFall();
              this.spawnBurst(this.chorX, 0.35, visualChorZ, 0x38bdf8, 16);
            }
            this.chorFallTimer = 1.15;
            this.chorFallIsHit = false;
            this.chorInvulnTimer = 1.6;
            this.chorIsJumping = false;
            this.chorY = 0;
            this.chorJumpVel = 0;
            this.chorSlideTimer = 0;
            this.spawnBurst(this.chorX, 0.4, visualChorZ, 0xd6c3a5, 12);
          }
        }
      }

      if (oz > 14) {
        this.scene.remove(obs.group);
        this.obstacles.splice(i, 1);
      }
    }
  }

  private updateKickItems(speed: number, dt: number, nowSec: number): void {
    for (let i = this.kickItems.length - 1; i >= 0; i--) {
      const item = this.kickItems[i];
      item.group.position.z += speed * dt;
      item.visualPivot.rotation.y = nowSec * 3.0;

      const iz = item.group.position.z;
      const ix = item.group.position.x;

      if (
        !item.triggered &&
        this.boyFallTimer <= 0 &&
        Math.abs(iz) < 1.15 &&
        Math.abs(this.playerX - ix) < 0.95
      ) {
        item.triggered = true;
        this.launchProjectileTowardChor(item);
        this.scene.remove(item.group);
        this.kickItems.splice(i, 1);
        this.scheduleNextWeapon();
        continue;
      }

      if (iz > 14) {
        this.scene.remove(item.group);
        this.kickItems.splice(i, 1);
        this.scheduleNextWeapon();
      }
    }
  }

  private updateCollectibles(speed: number, dt: number, nowSec: number): void {
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.group.position.z += speed * dt;
      col.group.rotation.y = nowSec * 4.2;

      const cz = col.group.position.z;
      const cx = col.group.position.x;

      if (
        !col.collected &&
        this.boyFallTimer <= 0 &&
        Math.abs(cz) < 1.0 &&
        Math.abs(this.playerX - cx) < 0.9
      ) {
        col.collected = true;
        this.sound.playCoin();

        if (col.kind === 'coin') {
          this.coins += 1;
          this.chorDistance = Math.max(8, this.chorDistance - 0.35);
          this.spawnBurst(cx, 0.7, 0, 0xfacc15, 6);
        } else if (col.kind === 'diamond') {
          this.diamonds += 1;
          this.chorDistance = Math.max(8, this.chorDistance - 0.8);
          this.spawnBurst(cx, 0.75, 0, 0x22d3ee, 10);
        } else if (col.kind === 'mango') {
          this.mangoes += 1;
          this.chorDistance = Math.max(8, this.chorDistance - 0.7);
          this.spawnBurst(cx, 0.7, 0, 0xf59e0b, 8);
        } else if (col.kind === 'star') {
          this.stars += 1;
          this.chorDistance = Math.max(8, this.chorDistance - 0.55);
          this.spawnBurst(cx, 0.75, 0, 0xfde047, 8);
        } else {
          this.gifts += 1;
          this.chorDistance = Math.max(8, this.chorDistance - 1.1);
          this.spawnBurst(cx, 0.75, 0, 0xe11d48, 12);
        }

        this.saveCollectibles();
        this.emitHud();
        this.scene.remove(col.group);
        this.collectibles.splice(i, 1);
        continue;
      }

      if (cz > 14) {
        this.scene.remove(col.group);
        this.collectibles.splice(i, 1);
      }
    }
  }

  private launchProjectileTowardChor(item: KickItemInstance): void {
    this.sound.playKick();
    this.vibrate(45);
    if (item.kind === 'football' || item.kind === 'ball') {
      this.kickAnimTimer = 0.34;
    } else {
      this.throwAnimTimer = 0.34;
    }

    const projMesh = item.visualPivot;
    const startPos = new THREE.Vector3(this.playerX, 0.85, -0.4);
    projMesh.position.copy(startPos);
    this.scene.add(projMesh);

    this.spawnBurst(this.playerX, 0.45, -0.3, 0x22d3ee, 8);
    this.projectiles.push({
      mesh: projMesh,
      kind: item.kind,
      startPos,
      progress: 0,
      duration: 0.42,
      state: 'flying',
      vel: new THREE.Vector3(),
      bounceLife: 1.5,
    });
  }

  private updateProjectiles(dt: number): void {
    const chorTarget = this.chor.group.position;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      if (p.state === 'flying') {
        p.progress += dt / p.duration;
        if (p.progress >= 1) {
          p.state = 'bouncing';
          p.mesh.position.set(chorTarget.x, 1.35, chorTarget.z + 0.3);
          p.vel.set((Math.random() - 0.5) * 7.5 + 2.0, 5.6, 8.5);
          this.handleChorStruck(p.kind);
          continue;
        }

        const t = p.progress;
        p.mesh.position.x = THREE.MathUtils.lerp(p.startPos.x, chorTarget.x, t);
        p.mesh.position.z = THREE.MathUtils.lerp(p.startPos.z, chorTarget.z, t);
        const baseY = THREE.MathUtils.lerp(p.startPos.y, 1.3, t);
        p.mesh.position.y = baseY + Math.sin(t * Math.PI) * 2.0;
        p.mesh.rotation.x += 18 * dt;
        p.mesh.rotation.z += 12 * dt;
      } else {
        p.bounceLife -= dt;
        p.vel.y -= GRAVITY * dt;
        p.mesh.position.x += p.vel.x * dt;
        p.mesh.position.y += p.vel.y * dt;
        p.mesh.position.z += p.vel.z * dt;
        p.mesh.rotation.x += 14 * dt;
        p.mesh.rotation.z += 10 * dt;

        if (p.mesh.position.y < 0.25) {
          p.mesh.position.y = 0.25;
          p.vel.y = Math.abs(p.vel.y) * 0.58;
          p.vel.x *= 0.84;
          p.vel.z *= 0.88;
        }

        if (p.bounceLife <= 0 || p.mesh.position.z > 10) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private handleChorStruck(_kind: KickItemKind): void {
    this.itemsHit += 1;
    this.vibrate([70, 30, 90]);
    const cx = this.chor.group.position.x;
    const cz = this.chor.group.position.z;
    this.spawnBurst(cx, 1.3, cz, 0xfacc15, 14);
    this.spawnBurst(cx, 0.5, cz, 0xd6c3a5, 10);

    if (this.chor.bagProp) this.chor.bagProp.visible = false;
    this.droppedBag.visible = true;
    this.droppedBag.position.set(cx + 0.35, 1.3, cz);
    this.droppedBagVel.set(2.2, 4.2, 1.2);
    this.droppedBagActive = true;

    if (this.chorSlowTimer > 0 && this.chorHits >= 1) {
      this.chorHits = 2;
      this.chorSlowTimer = 0;
      this.chorFallTimer = 0;
      this.chorDistance = 0;
      this.phase = 'won';
      this.stars += 3;
      this.gifts += 1;
      this.saveCollectibles();
      this.sound.stopMusic();
      this.sound.playChorHit(true);
      this.emitHud();
    } else {
      this.chorHits = 1;
      this.chorFallTimer = 2.0;
      this.chorFallIsHit = true;
      // ~9s slow window so next rare weapon (~150m away) can be reached for Hit #2!
      this.chorSlowTimer = 9.0;
      this.chorInvulnTimer = 2.0;
      this.nextWeaponDist = Math.min(this.nextWeaponDist, this.distanceRun + 145 + Math.random() * 20);
      this.sound.playChorHit(false);
      this.emitHud();
    }
  }

  private updateDroppedBag(dt: number): void {
    if (!this.droppedBagActive) return;
    this.droppedBagVel.y -= 20 * dt;
    this.droppedBag.position.x += this.droppedBagVel.x * dt;
    this.droppedBag.position.y += this.droppedBagVel.y * dt;
    this.droppedBag.position.z += this.droppedBagVel.z * dt;
    if (this.droppedBag.position.y < 0.2) {
      this.droppedBag.position.y = 0.2;
      this.droppedBagVel.y = Math.abs(this.droppedBagVel.y) * 0.4;
      this.droppedBagVel.x *= 0.65;
      this.droppedBagVel.z *= 0.65;
    }
    if (this.phase === 'won') {
      this.droppedBag.position.x = THREE.MathUtils.damp(this.droppedBag.position.x, -0.05, 4, dt);
      this.droppedBag.position.z = THREE.MathUtils.damp(this.droppedBag.position.z, -1.85, 4, dt);
    } else {
      this.droppedBag.position.z = this.chor.group.position.z + 0.35;
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.3;
      p.vx = (Math.random() - 0.5) * 5.2;
      p.vy = 1.6 + Math.random() * 4.2;
      p.vz = (Math.random() - 0.5) * 3.5;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(1);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
      p.mesh.visible = true;
      spawned++;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 12 * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(0.4 + t * 0.9);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.85;
    }
  }

  private emitHud(): void {
    const speed = this.phase === 'intro' ? this.introSpeed : this.computePlayerSpeed();
    const speedKmh = Math.round(speed * 3.1);

    this.onHudUpdate({
      phase: this.phase,
      mapZone: this.mapZone,
      chorDistance: Number(this.chorDistance.toFixed(1)),
      speedKmh,
      chorSlowTimer: Number(this.chorSlowTimer.toFixed(1)),
      chorHits: this.chorHits,
      itemsHit: this.itemsHit,
      distanceRun: Math.floor(this.distanceRun),
      gifts: this.gifts,
      coins: this.coins,
      diamonds: this.diamonds,
      mangoes: this.mangoes,
      stars: this.stars,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelLoop();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.clearDynamicEntities();
    this.particleGeo.dispose();
    this.windGeo.dispose();
    this.textures.dispose();
    this.sound.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
