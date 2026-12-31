import { AudioEngine } from './audio';
import {
  COMBO_DURATION,
  DIFFICULTIES,
  HIT_INVULNERABILITY_DURATION,
  MAX_LIVES,
  MILESTONES,
  PLAYER_FIRE_COOLDOWN,
  SCORE_ASTEROID_LARGE,
  SCORE_ASTEROID_SMALL,
  SCORE_CRYSTAL,
  SCORE_ENEMY_HEAVY,
  SCORE_ENEMY_SCOUT,
  SCORE_ENEMY_SNIPER,
  getSkinById,
} from './config';
import { checkNewUnlocks, writeSaveData } from './storage';
import type {
  DifficultyId,
  GameState,
  HudSnapshot,
  MilestoneEvent,
  SaveData,
  ShipSkin,
} from './types';

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
  color: string;
  layer: number; // 0 far, 1 mid, 2 near
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  phase: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  fromPlayer: boolean;
  life: number;
  angle: number;
}

interface Crystal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  spin: number;
  pulsePhase: number;
  value: number;
  rare: boolean;
}

interface Asteroid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  spin: number;
  hp: number;
  maxHp: number;
  isLarge: boolean;
  vertices: { angle: number; r: number }[];
  craters: { x: number; y: number; r: number }[];
  hitFlash: number;
  hue: number;
}

type EnemyKind = 'scout' | 'sniper' | 'heavy';

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  age: number;
  baseX: number;
  phase: number;
  state: 'enter' | 'engage' | 'leave';
  targetY: number;
  fireTimer: number;
  chargeProgress: number; // 0..1 telegraph before shooting
  aimAngle: number;
  hitFlash: number;
  playedChargeSfx: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'glow' | 'shard';
  rotation: number;
  spin: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  lineWidth: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_PARTICLES = 420;
const STAR_COLORS = ['#ffffff', '#e0f2fe', '#c4b5fd', '#67e8f9', '#f5d0fe'];

export class NeonRushEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: AudioEngine;
  private saveData: SaveData;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private time = 0;
  private disposed = false;

  // State machine
  private state: GameState = 'TITLE_MENU';
  private difficulty: DifficultyId;
  private selectedSkinId: string;

  // Run stats
  private score = 0;
  private runHighScore = 0;
  private isNewBest = false;
  private lives = MAX_LIVES;
  private crystalsCollected = 0;
  private enemiesDestroyed = 0;
  private combo = 1;
  private maxCombo = 1;
  private comboTimer = 0;
  private survivalSeconds = 0;
  private nextMilestoneIndex = 0;
  private activeMilestone: MilestoneEvent | null = null;
  private milestoneBannerTimer = 0;
  private milestoneIdCounter = 1;
  private newlyUnlockedSkins: string[] = [];

  // Player state
  private player = {
    x: 640,
    y: 560,
    vx: 0,
    vy: 0,
    radius: 17,
    bank: 0, // -1..1 tilt
    stretch: 1,
    fireCooldown: 0,
    muzzleFlash: 0,
    invulnTimer: 0,
    hitFlash: 0,
    trailTimer: 0,
    autopilotPhase: 0,
  };

  // Game feel timers
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private damageFlash = 0;
  private celebrationFlash = 0;
  private speedLevel = 1;
  private scoreTickAccumulator = 0;
  private entityIdCounter = 1;

  // Spawners
  private asteroidTimer = 0.8;
  private crystalTimer = 1.2;
  private enemyTimer = 2.6;

  // Entities
  private stars: Star[] = [];
  private dust: DustMote[] = [];
  private projectiles: Projectile[] = [];
  private crystals: Crystal[] = [];
  private asteroids: Asteroid[] = [];
  private enemies: Enemy[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];

  // Input tracking
  private heldKeys = new Set<string>();
  private touchActive = false;
  private touchPointerId: number | null = null;
  private touchLastX = 0;
  private touchLastY = 0;
  private touchFireHeld = false;
  private modalOpen = false;

  // HUD throttle
  private lastHudPush = 0;
  private forceHudPush = true;

  // Bound listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;
  private handleVisibilityBound: () => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    saveData: SaveData,
    audio: AudioEngine,
    onHudChange: (snapshot: HudSnapshot) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.saveData = saveData;
    this.audio = audio;
    this.onHudChange = onHudChange;
    this.difficulty = saveData.difficulty;
    this.selectedSkinId = saveData.selectedSkinId;
    this.runHighScore = saveData.bestByDifficulty[this.difficulty] ?? saveData.bestScore;

    // Pre-allocate particle pool
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        color: '#22d3ee',
        alpha: 1,
        life: 0,
        maxLife: 1,
        drag: 0.96,
        kind: 'spark',
        rotation: 0,
        spin: 0,
      });
    }

    this.handleResizeBound = () => this.resize();
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleBlurBound = () => this.clearInputs();
    this.handleVisibilityBound = () => {
      if (document.hidden) {
        this.clearInputs();
        if (this.state === 'PLAYING') {
          this.pause();
        }
      }
    };
    this.handlePointerDownBound = (e) => this.onPointerDown(e);
    this.handlePointerMoveBound = (e) => this.onPointerMove(e);
    this.handlePointerUpBound = (e) => this.onPointerUp(e);

    this.resize();
    this.initBackdropEntities();
    this.seedTitleAmbientCrystals();
    this.attachEvents();
    this.pushHud(true);

    this.lastTimestamp = performance.now();
    this.loop(this.lastTimestamp);
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent
      ? parent.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(320, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Clamp player within new bounds
    this.player.x = Math.min(Math.max(this.player.x, 28), this.width - 28);
    this.player.y = Math.min(Math.max(this.player.y, 48), this.height - 42);
    if (this.stars.length === 0) {
      this.initBackdropEntities();
    }
  }

  private initBackdropEntities(): void {
    this.stars = [];
    const starCount = Math.min(180, Math.max(90, Math.floor((this.width * this.height) / 7200)));
    for (let i = 0; i < starCount; i++) {
      const layer = i % 3;
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: layer === 0 ? 0.9 + Math.random() * 0.7 : layer === 1 ? 1.2 + Math.random() * 1 : 1.7 + Math.random() * 1.4,
        speed: layer === 0 ? 28 + Math.random() * 20 : layer === 1 ? 65 + Math.random() * 35 : 135 + Math.random() * 65,
        alpha: 0.35 + layer * 0.22 + Math.random() * 0.22,
        color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
        layer,
      });
    }

    this.dust = [];
    const dustColors = ['#22d3ee', '#a855f7', '#ec4899', '#3b82f6'];
    for (let i = 0; i < 24; i++) {
      this.dust.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 18,
        vy: 14 + Math.random() * 22,
        radius: 1.5 + Math.random() * 2.5,
        color: dustColors[i % dustColors.length],
        alpha: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private seedTitleAmbientCrystals(): void {
    this.crystals = [];
    for (let i = 0; i < 4; i++) {
      this.crystals.push({
        x: this.width * (0.15 + Math.random() * 0.7),
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 12,
        vy: 42 + Math.random() * 22,
        radius: 11,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.2,
        pulsePhase: Math.random() * Math.PI * 2,
        value: SCORE_CRYSTAL,
        rare: i === 0,
      });
    }
  }

  // ---- Public API called by UI ----

  public startGame(): void {
    this.audio.unlock();
    this.audio.playStart();

    this.state = 'PLAYING';
    this.score = 0;
    this.runHighScore = this.saveData.bestByDifficulty[this.difficulty] ?? this.saveData.bestScore;
    this.isNewBest = false;
    this.lives = MAX_LIVES;
    this.crystalsCollected = 0;
    this.enemiesDestroyed = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.survivalSeconds = 0;
    this.nextMilestoneIndex = 0;
    this.activeMilestone = null;
    this.milestoneBannerTimer = 0;
    this.newlyUnlockedSkins = [];
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.damageFlash = 0;
    this.celebrationFlash = 0.28;
    this.speedLevel = 1;
    this.scoreTickAccumulator = 0;

    // Reset spawners so player has a crisp opening rhythm
    this.asteroidTimer = 0.65;
    this.crystalTimer = 0.85;
    this.enemyTimer = 2.4;

    // Reset entities
    this.projectiles = [];
    this.crystals = [];
    this.asteroids = [];
    this.enemies = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    for (const p of this.particles) p.active = false;

    // Reset player near lower center
    this.player.x = this.width / 2;
    this.player.y = Math.max(this.height * 0.78, this.height - 130);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.bank = 0;
    this.player.stretch = 1;
    this.player.fireCooldown = 0;
    this.player.muzzleFlash = 0;
    this.player.invulnTimer = 1.1; // brief launch grace shield
    this.player.hitFlash = 0;
    this.clearInputs();

    // Launch burst
    const skin = getSkinById(this.selectedSkinId);
    this.spawnShockwave(this.player.x, this.player.y, 130, skin.glow, 3);
    this.spawnBurst(this.player.x, this.player.y + 16, skin.glow, 22, 210);

    // Seed an inviting early crystal so reward loop starts within 2 seconds
    this.spawnCrystal(this.width * (0.3 + Math.random() * 0.4), -30, false);

    this.pushHud(true);
  }

  public pause(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.clearInputs();
    this.audio.playUiClick();
    this.pushHud(true);
  }

  public resume(): void {
    if (this.state !== 'PAUSED') return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.state = 'PLAYING';
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  public returnToMenu(): void {
    this.audio.playUiClick();
    this.state = 'TITLE_MENU';
    this.clearInputs();
    this.projectiles = [];
    this.enemies = [];
    this.asteroids = [];
    this.floatingTexts = [];
    this.shockwaves = [];
    this.activeMilestone = null;
    this.milestoneBannerTimer = 0;
    this.speedLevel = 1;
    this.runHighScore = this.saveData.bestByDifficulty[this.difficulty] ?? this.saveData.bestScore;
    this.seedTitleAmbientCrystals();
    this.pushHud(true);
  }

  public setDifficulty(id: DifficultyId): void {
    this.difficulty = id;
    this.saveData.difficulty = id;
    this.runHighScore = this.saveData.bestByDifficulty[id] ?? 0;
    writeSaveData(this.saveData);
    this.audio.playUiClick();
    this.pushHud(true);
  }

  public setSkin(skinId: string): void {
    if (!this.saveData.unlockedSkinIds.includes(skinId)) return;
    this.selectedSkinId = skinId;
    this.saveData.selectedSkinId = skinId;
    writeSaveData(this.saveData);
    this.audio.playUiClick();
    const skin = getSkinById(skinId);
    this.spawnShockwave(this.player.x, this.player.y, 90, skin.glow, 2.5);
    this.spawnBurst(this.player.x, this.player.y, skin.glow, 16, 170);
    this.pushHud(true);
  }

  public toggleMute(): void {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.saveData.muted = next;
    writeSaveData(this.saveData);
    if (!next) {
      this.audio.unlock();
      this.audio.playUiClick();
    }
    this.pushHud(true);
  }

  public setTouchFire(held: boolean): void {
    this.audio.unlock();
    this.touchFireHeld = held;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.clearInputs();
    }
  }

  // ---- Input Handling ----

  private clearInputs(): void {
    this.heldKeys.clear();
    this.touchActive = false;
    this.touchPointerId = null;
    this.touchFireHeld = false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const gameCodes = [
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
    ];
    if (gameCodes.includes(code)) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (e.repeat) {
      this.heldKeys.add(code);
      return;
    }

    if (this.modalOpen) {
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'PLAYING') this.pause();
      else if (this.state === 'PAUSED') this.resume();
      return;
    }

    if (this.state === 'TITLE_MENU' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.state === 'GAME_OVER' && code === 'Enter') {
      this.startGame();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    this.heldKeys.add(code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.state !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.audio.unlock();
    this.touchActive = true;
    this.touchPointerId = e.pointerId;
    this.touchLastX = e.clientX;
    this.touchLastY = e.clientY;
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.touchActive || this.touchPointerId !== e.pointerId || this.state !== 'PLAYING') return;
    const dx = e.clientX - this.touchLastX;
    const dy = e.clientY - this.touchLastY;
    this.touchLastX = e.clientX;
    this.touchLastY = e.clientY;

    this.player.x += dx * 1.15;
    this.player.y += dy * 1.15;
    this.player.vx = dx * 28;
    this.player.vy = dy * 28;
  }

  private onPointerUp(e: PointerEvent): void {
    if (this.touchPointerId === e.pointerId) {
      this.touchActive = false;
      this.touchPointerId = null;
    }
  }

  // ---- Main Loop ----

  private loop(timestamp: number): void {
    if (this.disposed) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.time += dt;

    if (this.state !== 'PAUSED') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        // Still decay flash & shake subtly for crisp feel
        this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 16);
      } else {
        this.update(dt);
      }
    }

    this.render();

    if (this.forceHudPush || timestamp - this.lastHudPush > 90) {
      this.pushHud(false);
      this.lastHudPush = timestamp;
    }

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private getSpeedFactor(): number {
    const diff = DIFFICULTIES[this.difficulty];
    // Smooth logarithmic-feeling speed escalation with score
    const progression = 1 + Math.min(1.45, Math.pow(this.score / 2800, 0.72));
    return diff.speedMultiplier * progression;
  }

  private update(dt: number): void {
    const speedFactor = this.state === 'PLAYING' ? this.getSpeedFactor() : 0.75;
    this.speedLevel = Math.max(1, Math.floor(1 + this.score / 600));

    // Decay global effects
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.celebrationFlash = Math.max(0, this.celebrationFlash - dt * 1.15);

    if (this.milestoneBannerTimer > 0) {
      this.milestoneBannerTimer -= dt;
      if (this.milestoneBannerTimer <= 0) {
        this.activeMilestone = null;
        this.forceHudPush = true;
      }
    }

    // Update stars & ambient dust
    for (const s of this.stars) {
      s.y += s.speed * speedFactor * dt;
      if (s.y > this.height + 12) {
        s.y = -12;
        s.x = Math.random() * this.width;
      }
    }

    for (const d of this.dust) {
      d.phase += dt * 1.4;
      d.x += (d.vx + Math.sin(d.phase) * 14) * dt;
      d.y += d.vy * speedFactor * dt;
      if (d.y > this.height + 20) {
        d.y = -20;
        d.x = Math.random() * this.width;
      }
      if (d.x < -20) d.x = this.width + 20;
      if (d.x > this.width + 20) d.x = -20;
    }

    // Update title/gameover autopilot background scene
    if (this.state === 'TITLE_MENU' || this.state === 'GAME_OVER') {
      this.updateTitleAutopilot(dt);
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      return;
    }

    // Active PLAYING simulation
    this.survivalSeconds += dt;
    this.scoreTickAccumulator += dt * DIFFICULTIES[this.difficulty].scoreMultiplier;
    if (this.scoreTickAccumulator >= 0.25) {
      this.scoreTickAccumulator -= 0.25;
      this.addScore(4, false);
    }

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
        this.forceHudPush = true;
      }
    }

    this.updatePlayer(dt);
    this.updateSpawners(dt, speedFactor);
    this.updateProjectiles(dt);
    if (this.state !== 'PLAYING') return;
    this.updateCrystals(dt, speedFactor);
    this.updateAsteroids(dt, speedFactor);
    if (this.state !== 'PLAYING') return;
    this.updateEnemies(dt, speedFactor);
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateFloatingTexts(dt);
  }

  private updateTitleAutopilot(dt: number): void {
    this.player.autopilotPhase += dt * 0.72;
    const isDesktop = this.width >= 900;
    const targetX = isDesktop
      ? this.width * 0.5 + Math.sin(this.player.autopilotPhase) * (this.width * 0.14)
      : this.width * 0.5 + Math.sin(this.player.autopilotPhase) * (this.width * 0.18);
    const targetY = this.height * 0.79 + Math.sin(this.player.autopilotPhase * 1.9) * 18;

    const prevX = this.player.x;
    this.player.x += (targetX - this.player.x) * Math.min(1, dt * 4);
    this.player.y += (targetY - this.player.y) * Math.min(1, dt * 4);
    const dx = (this.player.x - prevX) / dt;
    this.player.bank += (Math.max(-1, Math.min(1, dx / 220)) - this.player.bank) * Math.min(1, dt * 8);
    this.player.invulnTimer = 0;
    this.player.hitFlash = 0;

    // Gentle thruster trail
    this.player.trailTimer += dt;
    if (this.player.trailTimer >= 0.025) {
      this.player.trailTimer = 0;
      const skin = getSkinById(this.selectedSkinId);
      const glow = skin.prismatic ? this.getPrismaticColor(this.time * 120) : skin.thruster;
      this.spawnThrusterParticle(this.player.x - 8, this.player.y + 20, glow);
      this.spawnThrusterParticle(this.player.x + 8, this.player.y + 20, glow);
    }

    // Drift ambient crystals
    for (const c of this.crystals) {
      c.y += c.vy * dt;
      c.x += Math.sin(this.time + c.pulsePhase) * 14 * dt;
      c.rotation += c.spin * dt;
      if (c.y > this.height + 30) {
        c.y = -30;
        c.x = this.width * (0.1 + Math.random() * 0.8);
      }
    }
  }

  private updatePlayer(dt: number): void {
    const accel = 2600;
    const maxSpeed = 490;
    let ix = 0;
    let iy = 0;

    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) ix -= 1;
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) ix += 1;
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) iy -= 1;
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) iy += 1;

    if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }

    if (!this.touchActive) {
      if (ix !== 0) {
        this.player.vx += ix * accel * dt;
      } else {
        this.player.vx *= Math.pow(0.0012, dt);
      }

      if (iy !== 0) {
        this.player.vy += iy * accel * dt;
      } else {
        this.player.vy *= Math.pow(0.0012, dt);
      }

      const speed = Math.hypot(this.player.vx, this.player.vy);
      if (speed > maxSpeed) {
        this.player.vx = (this.player.vx / speed) * maxSpeed;
        this.player.vy = (this.player.vy / speed) * maxSpeed;
      }

      this.player.x += this.player.vx * dt;
      this.player.y += this.player.vy * dt;
    } else {
      // Smoothly decay visual velocity when finger pauses
      this.player.vx *= Math.pow(0.004, dt);
      this.player.vy *= Math.pow(0.004, dt);
    }

    // Clamp to playfield margins
    const marginX = 28;
    const topMargin = 62;
    const bottomMargin = 42;
    this.player.x = Math.min(Math.max(this.player.x, marginX), this.width - marginX);
    this.player.y = Math.min(Math.max(this.player.y, topMargin), this.height - bottomMargin);

    // Banking tilt & subtle squash/stretch
    const targetBank = Math.max(-1, Math.min(1, this.player.vx / 380));
    this.player.bank += (targetBank - this.player.bank) * Math.min(1, dt * 12);
    const targetStretch = 1 + Math.max(-0.08, Math.min(0.14, -this.player.vy / 2600));
    this.player.stretch += (targetStretch - this.player.stretch) * Math.min(1, dt * 12);

    // Invulnerability & hit flash
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.hitFlash > 0) this.player.hitFlash = Math.max(0, this.player.hitFlash - dt * 5);
    if (this.player.muzzleFlash > 0) this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt * 14);

    // Thruster trail particles
    this.player.trailTimer += dt;
    if (this.player.trailTimer >= 0.018) {
      this.player.trailTimer = 0;
      const skin = getSkinById(this.selectedSkinId);
      const trailColor = skin.prismatic ? this.getPrismaticColor(this.time * 180) : skin.thruster;
      const spread = 8 * (1 - Math.abs(this.player.bank) * 0.28);
      this.spawnThrusterParticle(this.player.x - spread, this.player.y + 19, trailColor);
      this.spawnThrusterParticle(this.player.x + spread, this.player.y + 19, trailColor);
    }

    // Firing
    this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    const firing = this.heldKeys.has('Space') || this.touchFireHeld;
    if (firing && this.player.fireCooldown <= 0) {
      this.firePlayerLaser();
    }
  }

  private firePlayerLaser(): void {
    this.player.fireCooldown = PLAYER_FIRE_COOLDOWN;
    this.player.muzzleFlash = 1;

    const skin = getSkinById(this.selectedSkinId);
    const color = skin.prismatic ? this.getPrismaticColor(this.time * 220) : skin.laser;
    const offset = 11 * (1 - Math.abs(this.player.bank) * 0.22);
    const speed = -920;

    this.projectiles.push(
      {
        x: this.player.x - offset,
        y: this.player.y - 14,
        vx: 0,
        vy: speed,
        radius: 4.5,
        color,
        fromPlayer: true,
        life: 1.4,
        angle: -Math.PI / 2,
      },
      {
        x: this.player.x + offset,
        y: this.player.y - 14,
        vx: 0,
        vy: speed,
        radius: 4.5,
        color,
        fromPlayer: true,
        life: 1.4,
        angle: -Math.PI / 2,
      }
    );

    this.audio.playLaser();
  }

  private updateSpawners(dt: number, speedFactor: number): void {
    const diff = DIFFICULTIES[this.difficulty];
    const widthFactor = Math.min(1.45, Math.max(0.7, this.width / 1080));

    // Asteroids
    this.asteroidTimer -= dt;
    if (this.asteroidTimer <= 0) {
      const isLarge = Math.random() < 0.34;
      const x = 40 + Math.random() * (this.width - 80);
      this.spawnAsteroid(x, -60, isLarge, speedFactor);
      const baseInterval = Math.max(0.42, 1.18 - Math.min(0.62, this.score / 5200));
      this.asteroidTimer = (baseInterval / (diff.spawnMultiplier * widthFactor)) * (0.75 + Math.random() * 0.55);
    }

    // Energy Crystals
    this.crystalTimer -= dt;
    if (this.crystalTimer <= 0) {
      const rare = Math.random() < 0.16;
      const x = 50 + Math.random() * (this.width - 100);
      this.spawnCrystal(x, -35, rare);
      this.crystalTimer = (2.15 + Math.random() * 1.45) / (0.85 + widthFactor * 0.2);
    }

    // Enemy Spaceships
    this.enemyTimer -= dt;
    if (this.enemyTimer <= 0) {
      const roll = Math.random();
      let kind: EnemyKind = 'scout';
      if (this.score > 900 && roll > 0.78) {
        kind = 'heavy';
      } else if (this.score > 280 && roll > 0.48) {
        kind = 'sniper';
      }
      this.spawnEnemy(kind);
      const baseEnemy = Math.max(1.15, 3.2 - Math.min(1.65, this.score / 4800));
      this.enemyTimer = (baseEnemy / (diff.spawnMultiplier * Math.max(0.85, widthFactor * 0.9))) * (0.8 + Math.random() * 0.45);
    }
  }

  private spawnCrystal(x: number, y: number, rare: boolean): void {
    this.crystals.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 28,
      vy: rare ? 140 : 122 + Math.random() * 35,
      radius: rare ? 14 : 11,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 1.4),
      pulsePhase: Math.random() * Math.PI * 2,
      value: rare ? SCORE_CRYSTAL * 2 : SCORE_CRYSTAL,
      rare,
    });
  }

  private spawnAsteroid(
    x: number,
    y: number,
    isLarge: boolean,
    speedFactor: number,
    overrideVx?: number,
    overrideVy?: number
  ): void {
    const radius = isLarge ? 30 + Math.random() * 12 : 16 + Math.random() * 7;
    const sides = isLarge ? 9 : 7;
    const vertices: { angle: number; r: number }[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      vertices.push({
        angle,
        r: radius * (0.76 + Math.random() * 0.34),
      });
    }
    const craters: { x: number; y: number; r: number }[] = [];
    const craterCount = isLarge ? 3 : 2;
    for (let i = 0; i < craterCount; i++) {
      const ca = Math.random() * Math.PI * 2;
      const dist = radius * (0.18 + Math.random() * 0.34);
      craters.push({
        x: Math.cos(ca) * dist,
        y: Math.sin(ca) * dist,
        r: radius * (0.14 + Math.random() * 0.12),
      });
    }

    this.asteroids.push({
      x,
      y,
      vx: overrideVx ?? (Math.random() - 0.5) * 68,
      vy: overrideVy ?? (isLarge ? 105 + Math.random() * 55 : 155 + Math.random() * 75) * speedFactor,
      radius,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * (isLarge ? 1.2 : 2.6),
      hp: isLarge ? 3 : 1,
      maxHp: isLarge ? 3 : 1,
      isLarge,
      vertices,
      craters,
      hitFlash: 0,
      hue: Math.random() < 0.5 ? 275 : 220, // deep violet or slate blue rock with neon edge
    });
  }

  private spawnEnemy(kind: EnemyKind): void {
    const margin = kind === 'heavy' ? 85 : 55;
    const x = margin + Math.random() * Math.max(40, this.width - margin * 2);
    const id = this.entityIdCounter++;

    if (kind === 'scout') {
      this.enemies.push({
        id,
        kind,
        x,
        y: -45,
        vx: 0,
        vy: 175,
        radius: 17,
        hp: 1,
        maxHp: 1,
        age: 0,
        baseX: x,
        phase: Math.random() * Math.PI * 2,
        state: 'enter',
        targetY: this.height + 60,
        fireTimer: 1.5,
        chargeProgress: 0,
        aimAngle: Math.PI / 2,
        hitFlash: 0,
        playedChargeSfx: false,
      });
    } else if (kind === 'sniper') {
      this.enemies.push({
        id,
        kind,
        x,
        y: -50,
        vx: 0,
        vy: 210,
        radius: 20,
        hp: 2,
        maxHp: 2,
        age: 0,
        baseX: x,
        phase: Math.random() * Math.PI * 2,
        state: 'enter',
        targetY: 95 + Math.random() * Math.min(180, this.height * 0.25),
        fireTimer: 0.65,
        chargeProgress: 0,
        aimAngle: Math.PI / 2,
        hitFlash: 0,
        playedChargeSfx: false,
      });
    } else {
      this.enemies.push({
        id,
        kind: 'heavy',
        x,
        y: -70,
        vx: (Math.random() < 0.5 ? -1 : 1) * 48,
        vy: 110,
        radius: 30,
        hp: 5,
        maxHp: 5,
        age: 0,
        baseX: x,
        phase: Math.random() * Math.PI * 2,
        state: 'enter',
        targetY: 95 + Math.random() * Math.min(140, this.height * 0.2),
        fireTimer: 1.2,
        chargeProgress: 0,
        aimAngle: Math.PI / 2,
        hitFlash: 0,
        playedChargeSfx: false,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0 || p.y < -50 || p.y > this.height + 50 || p.x < -50 || p.x > this.width + 50) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let hit = false;

        // Check enemies first
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (this.circleHit(p.x, p.y, p.radius, e.x, e.y, e.radius)) {
            e.hp -= 1;
            e.hitFlash = 1;
            hit = true;
            this.spawnBurst(p.x, p.y, p.color, 6, 130);
            if (e.hp <= 0) {
              this.destroyEnemy(j);
            }
            break;
          }
        }

        if (hit) {
          this.projectiles.splice(i, 1);
          continue;
        }

        // Check asteroids
        for (let j = this.asteroids.length - 1; j >= 0; j--) {
          const a = this.asteroids[j];
          if (this.circleHit(p.x, p.y, p.radius, a.x, a.y, a.radius * 0.92)) {
            a.hp -= 1;
            a.hitFlash = 1;
            hit = true;
            this.spawnBurst(p.x, p.y, '#c084fc', 5, 115);
            if (a.hp <= 0) {
              this.destroyAsteroid(j);
            }
            break;
          }
        }

        if (hit) {
          this.projectiles.splice(i, 1);
        }
      } else {
        // Enemy bolt vs player
        if (
          this.player.invulnTimer <= 0 &&
          this.circleHit(p.x, p.y, p.radius * 0.78, this.player.x, this.player.y, this.player.radius * 0.78)
        ) {
          this.projectiles.splice(i, 1);
          this.damagePlayer();
          // damagePlayer() filters this.projectiles and sets invulnerability / game over
          return;
        }
      }
    }
  }

  private updateCrystals(dt: number, speedFactor: number): void {
    const magnetRange = 135;
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i];
      c.pulsePhase += dt * 4.8;
      c.rotation += c.spin * dt;

      const dx = this.player.x - c.x;
      const dy = this.player.y - c.y;
      const dist = Math.hypot(dx, dy);

      if (dist < magnetRange && dist > 1) {
        const pull = (1 - dist / magnetRange) * 580;
        c.x += (dx / dist) * pull * dt;
        c.y += (dy / dist) * pull * dt;
      } else {
        c.x += c.vx * dt;
        c.y += c.vy * (0.7 + speedFactor * 0.3) * dt;
      }

      if (c.y > this.height + 40) {
        this.crystals.splice(i, 1);
        continue;
      }

      if (this.circleHit(c.x, c.y, c.radius + 5, this.player.x, this.player.y, this.player.radius + 4)) {
        this.collectCrystal(i);
      }
    }
  }

  private collectCrystal(index: number): void {
    const c = this.crystals[index];
    this.crystals.splice(index, 1);

    this.crystalsCollected += 1;
    this.saveData.totalCrystals += 1;
    this.combo = Math.min(8, this.combo + 1);
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = COMBO_DURATION;

    const gained = Math.round(c.value * this.combo * DIFFICULTIES[this.difficulty].scoreMultiplier);
    this.addScore(gained, false);
    this.audio.playCrystal(this.combo);

    const color = c.rare ? '#f472b6' : '#22d3ee';
    this.spawnShockwave(c.x, c.y, 48, color, 2);
    this.spawnBurst(c.x, c.y, color, 14, 180);
    this.spawnFloatingText(
      c.x,
      c.y - 10,
      this.combo > 1 ? `+${gained} x${this.combo}` : `+${gained}`,
      c.rare ? '#f9a8d4' : '#67e8f9',
      c.rare ? 1.25 : 1.05
    );

    const unlocked = checkNewUnlocks(this.saveData);
    if (unlocked.length > 0) {
      this.newlyUnlockedSkins.push(...unlocked);
      writeSaveData(this.saveData);
    }
    this.forceHudPush = true;
  }

  private updateAsteroids(dt: number, speedFactor: number): void {
    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rotation += a.spin * dt;
      if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt * 6);

      // Bounce off side edges gently
      if (a.x < a.radius && a.vx < 0) a.vx *= -1;
      if (a.x > this.width - a.radius && a.vx > 0) a.vx *= -1;

      if (a.y > this.height + a.radius + 45) {
        this.asteroids.splice(i, 1);
        continue;
      }

      // Collision with player (forgiving inner hitbox)
      if (
        this.player.invulnTimer <= 0 &&
        this.circleHit(a.x, a.y, a.radius * 0.78, this.player.x, this.player.y, this.player.radius * 0.74)
      ) {
        this.destroyAsteroid(i, false);
        this.damagePlayer();
        return;
      }
    }
  }

  private destroyAsteroid(index: number, grantScore = true): void {
    const a = this.asteroids[index];
    this.asteroids.splice(index, 1);

    const colors = a.isLarge ? ['#c084fc', '#ec4899', '#38bdf8'] : ['#a855f7', '#67e8f9'];
    this.spawnShockwave(a.x, a.y, a.radius * 2.1, colors[0], 2.6);
    this.spawnExplosion(a.x, a.y, colors, a.isLarge ? 26 : 14, a.isLarge ? 240 : 185);
    this.audio.playExplosion(a.isLarge ? 'medium' : 'small');

    if (grantScore) {
      this.enemiesDestroyed += 1;
      const base = a.isLarge ? SCORE_ASTEROID_LARGE : SCORE_ASTEROID_SMALL;
      const gained = Math.round(base * DIFFICULTIES[this.difficulty].scoreMultiplier);
      this.addScore(gained, false);
      this.spawnFloatingText(a.x, a.y - 6, `+${gained}`, '#d8b4fe', 0.95);
      this.shakeIntensity = Math.max(this.shakeIntensity, a.isLarge ? 5.5 : 2.5);
    }

    // Large asteroids fracture into two smaller pieces!
    if (a.isLarge && grantScore) {
      const speedFactor = this.getSpeedFactor();
      this.spawnAsteroid(a.x - 16, a.y, false, speedFactor, -75 - Math.random() * 40, a.vy * 1.12);
      this.spawnAsteroid(a.x + 16, a.y, false, speedFactor, 75 + Math.random() * 40, a.vy * 1.12);
      if (Math.random() < 0.32) {
        this.spawnCrystal(a.x, a.y, false);
      }
    }
  }

  private updateEnemies(dt: number, speedFactor: number): void {
    const diff = DIFFICULTIES[this.difficulty];

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6);

      if (e.kind === 'scout') {
        e.y += e.vy * speedFactor * dt;
        e.x = e.baseX + Math.sin(e.age * 3.1 + e.phase) * Math.min(72, this.width * 0.12);
      } else if (e.kind === 'sniper') {
        if (e.state === 'enter') {
          e.y += e.vy * dt;
          if (e.y >= e.targetY) {
            e.y = e.targetY;
            e.state = 'engage';
            e.fireTimer = 1.05 / diff.enemyFireMultiplier;
          }
        } else if (e.state === 'engage') {
          e.x += Math.sin(e.age * 1.8 + e.phase) * 32 * dt;
          e.aimAngle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          e.fireTimer -= dt;
          const telegraphWindow = 0.62;
          if (e.fireTimer <= telegraphWindow) {
            e.chargeProgress = Math.min(1, 1 - e.fireTimer / telegraphWindow);
            if (!e.playedChargeSfx) {
              e.playedChargeSfx = true;
              this.audio.playEnemyCharge();
            }
          }
          if (e.fireTimer <= 0) {
            const boltSpeed = 385 * diff.speedMultiplier;
            this.projectiles.push({
              x: e.x + Math.cos(e.aimAngle) * 18,
              y: e.y + Math.sin(e.aimAngle) * 18,
              vx: Math.cos(e.aimAngle) * boltSpeed,
              vy: Math.sin(e.aimAngle) * boltSpeed,
              radius: 5.5,
              color: '#f43f5e',
              fromPlayer: false,
              life: 3.2,
              angle: e.aimAngle,
            });
            e.chargeProgress = 0;
            e.playedChargeSfx = false;
            if (e.age > 7.5) {
              e.state = 'leave';
            } else {
              e.fireTimer = 1.9 / diff.enemyFireMultiplier;
            }
          }
        } else {
          e.y += 220 * dt;
        }
      } else {
        // Heavy cruiser
        if (e.state === 'enter') {
          e.y += e.vy * dt;
          if (e.y >= e.targetY) {
            e.y = e.targetY;
            e.state = 'engage';
          }
        } else if (e.state === 'engage') {
          e.x += e.vx * dt;
          if (e.x < 64) e.vx = Math.abs(e.vx);
          if (e.x > this.width - 64) e.vx = -Math.abs(e.vx);

          e.fireTimer -= dt;
          if (e.fireTimer <= 0.5) {
            e.chargeProgress = Math.min(1, 1 - e.fireTimer / 0.5);
          }
          if (e.fireTimer <= 0) {
            const baseAngle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
            const boltSpeed = 290 * diff.speedMultiplier;
            for (const spread of [-0.26, 0, 0.26]) {
              const ang = baseAngle + spread;
              this.projectiles.push({
                x: e.x + Math.cos(ang) * 22,
                y: e.y + Math.sin(ang) * 22,
                vx: Math.cos(ang) * boltSpeed,
                vy: Math.sin(ang) * boltSpeed,
                radius: 6,
                color: '#fb923c',
                fromPlayer: false,
                life: 3.8,
                angle: ang,
              });
            }
            e.chargeProgress = 0;
            e.fireTimer = 2.15 / diff.enemyFireMultiplier;
            if (e.age > 11.5) e.state = 'leave';
          }
        } else {
          e.y += 160 * dt;
        }
      }

      if (e.y > this.height + 80) {
        this.enemies.splice(i, 1);
        continue;
      }

      // Enemy collision with player
      if (
        this.player.invulnTimer <= 0 &&
        this.circleHit(e.x, e.y, e.radius * 0.8, this.player.x, this.player.y, this.player.radius * 0.78)
      ) {
        this.destroyEnemy(i, false);
        this.damagePlayer();
        return;
      }
    }
  }

  private destroyEnemy(index: number, grantScore = true): void {
    const e = this.enemies[index];
    this.enemies.splice(index, 1);

    const isHeavy = e.kind === 'heavy';
    const colors = isHeavy
      ? ['#fb923c', '#f43f5e', '#fde047', '#ec4899']
      : e.kind === 'sniper'
        ? ['#f43f5e', '#ec4899', '#e879f9']
        : ['#ec4899', '#a855f7', '#22d3ee'];

    this.spawnShockwave(e.x, e.y, isHeavy ? 96 : 64, colors[0], isHeavy ? 3.5 : 2.6);
    this.spawnExplosion(e.x, e.y, colors, isHeavy ? 42 : 24, isHeavy ? 310 : 230);
    this.audio.playExplosion(isHeavy ? 'heavy' : 'medium');

    if (isHeavy) {
      this.hitstopTimer = 0.028;
      this.shakeIntensity = Math.max(this.shakeIntensity, 9);
    } else {
      this.shakeIntensity = Math.max(this.shakeIntensity, 4.5);
    }

    if (grantScore) {
      this.enemiesDestroyed += 1;
      this.saveData.totalKills += 1;
      const base =
        e.kind === 'heavy' ? SCORE_ENEMY_HEAVY : e.kind === 'sniper' ? SCORE_ENEMY_SNIPER : SCORE_ENEMY_SCOUT;
      const gained = Math.round(base * DIFFICULTIES[this.difficulty].scoreMultiplier);
      this.addScore(gained, false);
      this.spawnFloatingText(
        e.x,
        e.y - 8,
        `+${gained}`,
        isHeavy ? '#fde047' : '#f9a8d4',
        isHeavy ? 1.3 : 1.05
      );

      // Guaranteed crystal drop on heavy cruiser, chance on others
      if (isHeavy) {
        this.spawnCrystal(e.x - 16, e.y, true);
        this.spawnCrystal(e.x + 16, e.y, false);
      } else if (Math.random() < 0.45) {
        this.spawnCrystal(e.x, e.y, false);
      }
    }
  }

  private damagePlayer(): void {
    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.player.invulnTimer = HIT_INVULNERABILITY_DURATION;
    this.player.hitFlash = 1;
    this.hitstopTimer = 0.06;
    this.shakeIntensity = 15;
    this.damageFlash = 0.65;

    this.audio.playPlayerHit();
    this.spawnShockwave(this.player.x, this.player.y, 110, '#f43f5e', 4);
    this.spawnExplosion(this.player.x, this.player.y, ['#f43f5e', '#fb923c', '#22d3ee'], 32, 270);

    // Clear nearby enemy projectiles for fair recovery
    this.projectiles = this.projectiles.filter(
      (p) => p.fromPlayer || Math.hypot(p.x - this.player.x, p.y - this.player.y) > 165
    );

    if (this.lives <= 0) {
      this.triggerGameOver();
    } else {
      this.spawnFloatingText(this.player.x, this.player.y - 26, 'SHIELD HIT', '#fda4af', 1.15);
    }
    this.forceHudPush = true;
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.clearInputs();
    this.audio.playGameOver();

    const skin = getSkinById(this.selectedSkinId);
    this.spawnShockwave(this.player.x, this.player.y, 180, '#ec4899', 4.5);
    this.spawnExplosion(this.player.x, this.player.y, [skin.glow, '#ec4899', '#fbbf24', '#ffffff'], 58, 360);

    // Persist records & unlocks
    const prevDiffBest = this.saveData.bestByDifficulty[this.difficulty] ?? 0;
    if (this.score > prevDiffBest) {
      this.saveData.bestByDifficulty[this.difficulty] = this.score;
      this.isNewBest = true;
    }
    if (this.score > this.saveData.bestScore) {
      this.saveData.bestScore = this.score;
      this.isNewBest = true;
    }
    this.runHighScore = Math.max(this.runHighScore, this.score);

    const unlocked = checkNewUnlocks(this.saveData);
    for (const id of unlocked) {
      if (!this.newlyUnlockedSkins.includes(id)) {
        this.newlyUnlockedSkins.push(id);
      }
    }
    writeSaveData(this.saveData);
    this.pushHud(true);
  }

  private addScore(points: number, silent: boolean): void {
    this.score += points;
    if (this.score > this.runHighScore) {
      this.runHighScore = this.score;
      this.isNewBest = true;
    }

    // Check milestone victory celebrations
    if (!silent && this.nextMilestoneIndex < MILESTONES.length) {
      const m = MILESTONES[this.nextMilestoneIndex];
      if (this.score >= m.score) {
        this.nextMilestoneIndex += 1;
        this.triggerMilestoneVictory(m.score, m.title);
      }
    }
  }

  private triggerMilestoneVictory(milestoneScore: number, title: string): void {
    this.audio.playMilestone();
    this.celebrationFlash = 0.55;
    this.shakeIntensity = Math.max(this.shakeIntensity, 6);

    const bonus = Math.round(milestoneScore * 0.15);
    this.score += bonus;

    // Bonus: restore 1 life if injured!
    let bonusText = `+${bonus} Bonus`;
    if (this.lives < MAX_LIVES) {
      this.lives += 1;
      bonusText = `+1 Life · +${bonus} Bonus`;
    }

    this.activeMilestone = {
      id: this.milestoneIdCounter++,
      score: milestoneScore,
      title,
      bonusText,
    };
    this.milestoneBannerTimer = 2.65;

    // Celebratory radial shockwaves & fireworks
    this.spawnShockwave(this.player.x, this.player.y, Math.max(this.width, this.height) * 0.45, '#22d3ee', 4);
    this.spawnShockwave(this.player.x, this.player.y, Math.max(this.width, this.height) * 0.3, '#ec4899', 3);

    const fireworkColors = ['#22d3ee', '#ec4899', '#a855f7', '#fbbf24', '#34d399'];
    const burstPoints = [
      { x: this.width * 0.25, y: this.height * 0.32 },
      { x: this.width * 0.75, y: this.height * 0.32 },
      { x: this.width * 0.5, y: this.height * 0.24 },
    ];
    for (const pt of burstPoints) {
      this.spawnExplosion(pt.x, pt.y, fireworkColors, 22, 260);
      this.spawnShockwave(pt.x, pt.y, 110, '#f472b6', 2);
    }

    this.forceHudPush = true;
  }

  // ---- Particles & FX ----

  private acquireParticle(): Particle | null {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  private spawnThrusterParticle(x: number, y: number, color: string): void {
    const p = this.acquireParticle();
    if (!p) return;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 3;
    p.y = y;
    p.vx = (Math.random() - 0.5) * 28;
    p.vy = 130 + Math.random() * 90;
    p.size = 2.6 + Math.random() * 2.8;
    p.color = color;
    p.alpha = 0.9;
    p.life = 0;
    p.maxLife = 0.22 + Math.random() * 0.14;
    p.drag = 0.92;
    p.kind = 'glow';
    p.rotation = 0;
    p.spin = 0;
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.28 + Math.random() * 0.78);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = 2 + Math.random() * 3.2;
      p.color = color;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = 0.26 + Math.random() * 0.34;
      p.drag = 0.93;
      p.kind = i % 3 === 0 ? 'glow' : 'spark';
      p.rotation = ang;
      p.spin = 0;
    }
  }

  private spawnExplosion(x: number, y: number, colors: string[], count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.2 + Math.random() * 0.92);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = 2.4 + Math.random() * 4.5;
      p.color = colors[i % colors.length];
      p.alpha = 1;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.46;
      p.drag = 0.92;
      p.kind = i % 4 === 0 ? 'shard' : i % 2 === 0 ? 'glow' : 'spark';
      p.rotation = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 10;
    }
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string, lineWidth = 2.5): void {
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius,
      color,
      alpha: 0.95,
      lineWidth,
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -56,
      text,
      color,
      life: 0,
      maxLife: 0.92,
      scale,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.rotation += p.spin * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 8.5) + 45 * dt;
      sw.alpha = Math.max(0, 1 - sw.radius / sw.maxRadius);
      if (sw.radius >= sw.maxRadius || sw.alpha <= 0.02) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private circleHit(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): boolean {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const rr = r1 + r2;
    return dx * dx + dy * dy <= rr * rr;
  }

  private getPrismaticColor(offsetDeg: number): string {
    const hue = ((offsetDeg % 360) + 360) % 360;
    return `hsl(${hue}, 95%, 68%)`;
  }

  // ---- Rendering ----

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();

    // Camera shake offset
    if (this.shakeIntensity > 0.2) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    this.renderStars(ctx);
    this.renderDust(ctx);
    this.renderShockwaves(ctx);
    this.renderCrystals(ctx);
    this.renderAsteroids(ctx);
    this.renderEnemies(ctx);
    this.renderProjectiles(ctx);

    if (this.state !== 'GAME_OVER') {
      this.renderPlayer(ctx);
    }

    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    ctx.restore();

    // Screen edge damage vignette & milestone glow
    if (this.damageFlash > 0.01) {
      const grad = ctx.createRadialGradient(
        this.width / 2,
        this.height / 2,
        Math.min(this.width, this.height) * 0.25,
        this.width / 2,
        this.height / 2,
        Math.max(this.width, this.height) * 0.72
      );
      grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      grad.addColorStop(1, `rgba(244, 63, 94, ${this.damageFlash * 0.55})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (this.celebrationFlash > 0.01) {
      const grad = ctx.createRadialGradient(
        this.width / 2,
        this.height / 2,
        0,
        this.width / 2,
        this.height / 2,
        Math.max(this.width, this.height) * 0.75
      );
      grad.addColorStop(0, `rgba(34, 211, 238, ${this.celebrationFlash * 0.16})`);
      grad.addColorStop(0.55, `rgba(168, 85, 247, ${this.celebrationFlash * 0.12})`);
      grad.addColorStop(1, `rgba(236, 72, 153, ${this.celebrationFlash * 0.2})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private renderStars(ctx: CanvasRenderingContext2D): void {
    const speedFactor = this.state === 'PLAYING' ? this.getSpeedFactor() : 0.75;
    const stretchThreshold = 1.25;

    for (const s of this.stars) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.color;
      if (s.layer === 2 && speedFactor > stretchThreshold) {
        // Subtle warp streak on fastest layer
        const streakLen = Math.min(26, (speedFactor - stretchThreshold) * 18 + s.size * 2.2);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x, s.y - streakLen);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderDust(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      const grad = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.radius * 4.5);
      grad.addColorStop(0, d.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = d.alpha * (0.7 + 0.3 * Math.sin(d.phase));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sw of this.shockwaves) {
      ctx.globalAlpha = sw.alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * (0.4 + 0.6 * sw.alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderCrystals(ctx: CanvasRenderingContext2D): void {
    for (const c of this.crystals) {
      const pulse = 1 + Math.sin(c.pulsePhase) * 0.14;
      const coreColor = c.rare ? '#f472b6' : '#22d3ee';
      const innerColor = c.rare ? '#fdf2f8' : '#ecfeff';

      ctx.save();
      ctx.translate(c.x, c.y);

      // Soft radial aura
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, c.radius * 2.5 * pulse);
      aura.addColorStop(0, c.rare ? 'rgba(244, 114, 182, 0.55)' : 'rgba(34, 211, 238, 0.55)');
      aura.addColorStop(0.55, c.rare ? 'rgba(168, 85, 247, 0.18)' : 'rgba(59, 130, 246, 0.18)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, c.radius * 2.5 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(c.rotation);
      ctx.scale(pulse, pulse);

      // Outer faceted diamond
      const h = c.radius * 1.28;
      const w = c.radius * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, h);
      ctx.lineTo(-w, 0);
      ctx.closePath();
      ctx.fillStyle = coreColor;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Inner bright core facet
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.52);
      ctx.lineTo(w * 0.45, 0);
      ctx.lineTo(0, h * 0.52);
      ctx.lineTo(-w * 0.45, 0);
      ctx.closePath();
      ctx.fillStyle = innerColor;
      ctx.fill();

      ctx.restore();
    }
  }

  private renderAsteroids(ctx: CanvasRenderingContext2D): void {
    for (const a of this.asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rotation);

      ctx.beginPath();
      a.vertices.forEach((v, idx) => {
        const vx = Math.cos(v.angle) * v.r;
        const vy = Math.sin(v.angle) * v.r;
        if (idx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();

      if (a.hitFlash > 0.25) {
        ctx.fillStyle = '#f5d0fe';
      } else {
        const grad = ctx.createRadialGradient(-a.radius * 0.3, -a.radius * 0.3, 2, 0, 0, a.radius);
        grad.addColorStop(0, `hsl(${a.hue}, 38%, 32%)`);
        grad.addColorStop(0.65, `hsl(${a.hue}, 36%, 16%)`);
        grad.addColorStop(1, `hsl(${a.hue}, 42%, 9%)`);
        ctx.fillStyle = grad;
      }
      ctx.fill();

      // Crisp neon rim lighting
      ctx.lineWidth = a.isLarge ? 2.2 : 1.7;
      ctx.strokeStyle = a.hitFlash > 0.25 ? '#ffffff' : a.isLarge ? '#c084fc' : '#818cf8';
      ctx.shadowColor = a.isLarge ? '#a855f7' : '#6366f1';
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Craters
      ctx.fillStyle = 'rgba(7, 4, 20, 0.55)';
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.22)';
      ctx.lineWidth = 1;
      for (const cr of a.craters) {
        ctx.beginPath();
        ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Faint crack line if damaged
      if (a.isLarge && a.hp < a.maxHp) {
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-a.radius * 0.3, -a.radius * 0.4);
        ctx.lineTo(0, 0);
        ctx.lineTo(a.radius * 0.36, a.radius * 0.25);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderEnemies(ctx: CanvasRenderingContext2D): void {
    for (const e of this.enemies) {
      // Sniper laser telegraph line BEFORE saving/rotating ship
      if (e.kind === 'sniper' && e.chargeProgress > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.28 + e.chargeProgress * 0.62})`;
        ctx.lineWidth = 1.2 + e.chargeProgress * 2.2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * 760, e.y + Math.sin(e.aimAngle) * 760);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(e.x, e.y);

      const flash = e.hitFlash > 0.25;

      if (e.kind === 'scout') {
        // Sleek magenta chevron dart
        ctx.shadowColor = '#ec4899';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, 19);
        ctx.lineTo(16, -12);
        ctx.lineTo(6, -8);
        ctx.lineTo(0, -16);
        ctx.lineTo(-6, -8);
        ctx.lineTo(-16, -12);
        ctx.closePath();
        ctx.fillStyle = flash ? '#ffffff' : '#be185d';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#f9a8d4';
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Glowing eye
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'sniper') {
        // Rotate toward aim angle while engaged
        const rot = e.state === 'engage' ? e.aimAngle - Math.PI / 2 : 0;
        ctx.rotate(rot);

        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(0, 24);
        ctx.lineTo(14, 0);
        ctx.lineTo(20, -14);
        ctx.lineTo(6, -18);
        ctx.lineTo(0, -10);
        ctx.lineTo(-6, -18);
        ctx.lineTo(-20, -14);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fillStyle = flash ? '#ffffff' : '#881337';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#fda4af';
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Charge core
        const coreR = 4 + e.chargeProgress * 5;
        ctx.fillStyle = e.chargeProgress > 0 ? '#ffffff' : '#fb7185';
        ctx.beginPath();
        ctx.arc(0, 12, coreR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Armored Heavy Cruiser
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(0, 28);
        ctx.lineTo(26, 12);
        ctx.lineTo(30, -12);
        ctx.lineTo(14, -26);
        ctx.lineTo(-14, -26);
        ctx.lineTo(-30, -12);
        ctx.lineTo(-26, 12);
        ctx.closePath();
        ctx.fillStyle = flash ? '#ffffff' : '#4a044e';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fb923c';
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Armor wings
        ctx.fillStyle = flash ? '#fef3c7' : '#701a75';
        ctx.fillRect(-20, -10, 40, 14);

        // Pulsing core
        const coreR = 7 + e.chargeProgress * 4 + Math.sin(this.time * 10) * 1.2;
        ctx.fillStyle = e.chargeProgress > 0.3 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.arc(0, 2, coreR, 0, Math.PI * 2);
        ctx.fill();

        // Health arc if damaged
        if (e.hp < e.maxHp) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 9, -Math.PI * 0.8, -Math.PI * 0.2);
          ctx.stroke();
          ctx.strokeStyle = '#fb923c';
          ctx.beginPath();
          const frac = e.hp / e.maxHp;
          ctx.arc(0, 0, e.radius + 9, -Math.PI * 0.8, -Math.PI * 0.8 + Math.PI * 0.6 * frac);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle + Math.PI / 2);

      if (p.fromPlayer) {
        // Sleek elongated neon plasma bolt
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(-2.6, -13, 5.2, 22, 3);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-1.2, -10, 2.4, 15, 2);
        ctx.fill();
      } else {
        // Glowing enemy plasma orb
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff1f2';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    // Blink cleanly during invulnerability frames
    if (this.player.invulnTimer > 0 && Math.floor(this.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.48;
    }

    const skin: ShipSkin = getSkinById(this.selectedSkinId);
    const hullLight = skin.prismatic ? this.getPrismaticColor(this.time * 140) : skin.hullLight;
    const glow = skin.prismatic ? this.getPrismaticColor(this.time * 140 + 40) : skin.glow;
    const thruster = skin.prismatic ? this.getPrismaticColor(this.time * 140 + 180) : skin.thruster;

    ctx.save();
    ctx.translate(this.player.x, this.player.y);

    // Shield pulse ring while invulnerable
    if (this.player.invulnTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = glow;
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(this.time * 18);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Banking horizontal scale + tilt + vertical thrust stretch
    const scaleX = 1 - Math.abs(this.player.bank) * 0.22;
    ctx.rotate(this.player.bank * 0.14);
    ctx.scale(scaleX, this.player.stretch);

    // Twin engine flame plumes
    const flameLen = 14 + Math.sin(this.time * 42) * 4 + (this.player.vy < -60 ? 8 : 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ex of [-8.5, 8.5]) {
      const fGrad = ctx.createLinearGradient(ex, 16, ex, 16 + flameLen);
      fGrad.addColorStop(0, '#ffffff');
      fGrad.addColorStop(0.35, thruster);
      fGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(ex - 4.2, 16);
      ctx.lineTo(ex + 4.2, 16);
      ctx.lineTo(ex, 16 + flameLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft underglow behind hull
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
    aura.addColorStop(0, 'rgba(255,255,255,0.22)');
    aura.addColorStop(0.45, `${glow}44`);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();

    // Outer swept wings
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    const hullGrad = ctx.createLinearGradient(-22, -24, 22, 20);
    hullGrad.addColorStop(0, this.player.hitFlash > 0.3 ? '#ffffff' : hullLight);
    hullGrad.addColorStop(0.55, this.player.hitFlash > 0.3 ? '#fecdd3' : skin.hullDark);
    hullGrad.addColorStop(1, this.player.hitFlash > 0.3 ? '#ffffff' : hullLight);

    ctx.beginPath();
    ctx.moveTo(0, -25); // sharp nose
    ctx.lineTo(7, -6);
    ctx.lineTo(23, 12); // right wingtip
    ctx.lineTo(21, 18);
    ctx.lineTo(10, 14);
    ctx.lineTo(8, 20);
    ctx.lineTo(0, 14);
    ctx.lineTo(-8, 20);
    ctx.lineTo(-10, 14);
    ctx.lineTo(-21, 18);
    ctx.lineTo(-23, 12); // left wingtip
    ctx.lineTo(-7, -6);
    ctx.closePath();
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = skin.trim;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Wingtip neon accents
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-22, 11, 2.5, 5);
    ctx.fillRect(19.5, 11, 2.5, 5);

    // Sleek dark cockpit canopy with highlight
    ctx.beginPath();
    ctx.ellipse(0, -5, 4.4, 9.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#09091a';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = hullLight;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-1.2, -7.8, 1.5, 4, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fill();

    // Muzzle flash on firing
    if (this.player.muzzleFlash > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.player.muzzleFlash;
      ctx.fillStyle = glow;
      for (const mx of [-11, 11]) {
        ctx.beginPath();
        ctx.arc(mx, -14, 7 * this.player.muzzleFlash, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;

      if (p.kind === 'glow') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * p.alpha), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const s = p.size * 1.3;
        ctx.fillRect(-s / 2, -s / 3, s, s * 0.66);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      const progress = ft.life / ft.maxLife;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      const pop = progress < 0.16 ? 0.75 + (progress / 0.16) * 0.38 : 1.0;
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(16 * ft.scale * pop)}px "Oxanium", system-ui, sans-serif`;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private pushHud(force: boolean): void {
    this.forceHudPush = false;
    const prevMilestoneScore =
      this.nextMilestoneIndex > 0 ? MILESTONES[this.nextMilestoneIndex - 1].score : 0;
    const nextMilestone =
      this.nextMilestoneIndex < MILESTONES.length
        ? MILESTONES[this.nextMilestoneIndex].score
        : prevMilestoneScore + 6000;
    const milestoneProgress = Math.max(
      0,
      Math.min(1, (this.score - prevMilestoneScore) / Math.max(1, nextMilestone - prevMilestoneScore))
    );

    if (force || this.state === 'PLAYING' || this.state === 'PAUSED') {
      this.onHudChange({
        state: this.state,
        score: this.score,
        highScore: this.runHighScore,
        isNewBest: this.isNewBest,
        lives: this.lives,
        maxLives: MAX_LIVES,
        crystals: this.crystalsCollected,
        kills: this.enemiesDestroyed,
        combo: this.combo,
        maxCombo: this.maxCombo,
        comboTimer: this.combo > 1 ? Math.max(0, this.comboTimer / COMBO_DURATION) : 0,
        speedLevel: this.speedLevel,
        nextMilestone,
        milestoneProgress,
        difficulty: this.difficulty,
        skinId: this.selectedSkinId,
        muted: this.audio.isMuted(),
        newlyUnlockedSkins: [...this.newlyUnlockedSkins],
        activeMilestone: this.activeMilestone,
        invulnerable: this.player.invulnTimer > 0,
        survivalSeconds: Math.floor(this.survivalSeconds),
      });
    }
  }
}
