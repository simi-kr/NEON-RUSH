import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  HelpCircle,
  Home,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HangarModal } from './components/HangarModal';
import { InstructionsModal } from './components/InstructionsModal';
import { ShipPreview } from './components/ShipPreview';
import { TitleLogo } from './components/TitleLogo';
import { AudioEngine } from './game/audio';
import {
  DIFFICULTY_LIST,
  MAX_LIVES,
  NEBULA_BACKDROP_SRC,
  getSkinById,
} from './game/config';
import { NeonRushEngine } from './game/engine';
import { loadSaveData } from './game/storage';
import type { DifficultyId, HudSnapshot, SaveData } from './game/types';

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NeonRushEngine | null>(null);
  const saveRef = useRef<SaveData | null>(null);

  if (!saveRef.current) {
    saveRef.current = loadSaveData();
  }

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    state: 'TITLE_MENU',
    score: 0,
    highScore: saveRef.current!.bestByDifficulty[saveRef.current!.difficulty] ?? saveRef.current!.bestScore,
    isNewBest: false,
    lives: MAX_LIVES,
    maxLives: MAX_LIVES,
    crystals: 0,
    kills: 0,
    combo: 1,
    maxCombo: 1,
    comboTimer: 0,
    speedLevel: 1,
    nextMilestone: 500,
    milestoneProgress: 0,
    difficulty: saveRef.current!.difficulty,
    skinId: saveRef.current!.selectedSkinId,
    muted: saveRef.current!.muted,
    newlyUnlockedSkins: [],
    activeMilestone: null,
    invulnerable: false,
    survivalSeconds: 0,
  }));

  const [backdropFailed, setBackdropFailed] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showHangar, setShowHangar] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchFiring, setTouchFiring] = useState(false);

  // Detect touch capability safely for responsive mobile Fire button
  useEffect(() => {
    const media = window.matchMedia('(pointer: coarse)');
    const update = () => {
      setIsTouchDevice(media.matches || navigator.maxTouchPoints > 0 || window.innerWidth < 768);
    };
    update();
    media.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      media.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  // Mount isolated 60fps Canvas engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    const saveData = saveRef.current;
    if (!canvas || !saveData) return;

    const audio = new AudioEngine(saveData.muted);
    const engine = new NeonRushEngine(canvas, saveData, audio, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine informed when an overlay modal is open
  useEffect(() => {
    const anyModal = showInstructions || showHangar;
    engineRef.current?.setModalOpen(anyModal);
    if (!anyModal) return;

    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setShowInstructions(false);
        setShowHangar(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showInstructions, showHangar]);

  const handleStart = () => {
    setShowInstructions(false);
    setShowHangar(false);
    engineRef.current?.startGame();
  };

  const handlePause = () => engineRef.current?.pause();
  const handleResume = () => engineRef.current?.resume();
  const handleRestart = () => {
    setShowInstructions(false);
    setShowHangar(false);
    engineRef.current?.startGame();
  };
  const handleMenu = () => {
    setShowInstructions(false);
    setShowHangar(false);
    engineRef.current?.returnToMenu();
  };
  const handleDifficulty = (id: DifficultyId) => engineRef.current?.setDifficulty(id);
  const handleSelectSkin = (skinId: string) => engineRef.current?.setSkin(skinId);
  const handleToggleMute = () => engineRef.current?.toggleMute();

  const currentSkin = getSkinById(hud.skinId);
  const saveDataSnapshot = saveRef.current!;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#04030c] text-slate-100">
      {/* Layer 0: Rich Cosmic Gradient + Drifting Nebula Backdrop */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, #130b2e 0%, #090920 48%, #04030c 100%)',
        }}
        aria-hidden="true"
      >
        {!backdropFailed && (
          <img
            src={NEBULA_BACKDROP_SRC}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-80 animate-nebula-drift"
          />
        )}
        {/* Subtle depth vignette keeping center high-contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(4,3,12,0.12) 0%, rgba(4,3,12,0.52) 100%)',
          }}
        />
      </div>

      {/* Layer 1: Isolated Full-Viewport Game Canvas */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          className="block w-full h-full touch-none"
          aria-label="NEON RUSH space arcade playfield"
        />
      </div>

      {/* Persistent Audio Toggle on Title/GameOver corner */}
      {hud.state !== 'PLAYING' && (
        <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
          <button
            onClick={handleToggleMute}
            className="hud-plate w-11 h-11 rounded-xl flex items-center justify-center text-cyan-200 hover:text-white hover:border-cyan-300/70 transition-colors"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
          >
            {hud.muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      )}

      {/* Layer 2: Active Gameplay Low-Occlusion HUD (pointer-events: none wrapper) */}
      {(hud.state === 'PLAYING' || hud.state === 'PAUSED') && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Strip */}
          <div className="flex items-start justify-between gap-2 sm:gap-4">
            {/* Left: Lives & Milestone Progress */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="hud-plate rounded-xl px-3 py-2 flex items-center gap-2">
                <div className="flex items-center gap-1.5" aria-label={`${hud.lives} of ${hud.maxLives} lives`}>
                  {Array.from({ length: hud.maxLives }).map((_, idx) => {
                    const alive = idx < hud.lives;
                    return (
                      <svg
                        key={idx}
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        className={`transition-all duration-200 ${
                          alive
                            ? 'text-pink-400 drop-shadow-[0_0_8px_rgba(236,72,153,0.85)] scale-100'
                            : 'text-slate-700 scale-90 opacity-60'
                        }`}
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                      </svg>
                    );
                  })}
                </div>
                <span className="h-4 w-px bg-white/15 hidden sm:inline-block" aria-hidden="true" />
                <span
                  className="text-xs font-mono tabular-nums text-cyan-200 hidden sm:inline-block whitespace-nowrap"
                  title="Speed level"
                >
                  SPD {hud.speedLevel}
                </span>
              </div>

              {/* Subtle Milestone Goal Meter */}
              <div className="hidden sm:flex items-center gap-2 px-1">
                <div className="h-1 w-28 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-500 transition-all duration-150"
                    style={{ width: `${Math.round(hud.milestoneProgress * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                  {hud.nextMilestone.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Center: Score, High Score & Active Combo */}
            <div className="flex flex-col items-center">
              <div
                className="text-3xl sm:text-4xl font-extrabold tracking-wide text-white tabular-nums leading-none"
                style={{
                  fontFamily: 'var(--font-display)',
                  textShadow: '0 0 18px rgba(34,211,238,0.65), 0 2px 10px rgba(0,0,0,0.85)',
                }}
              >
                {hud.score.toLocaleString()}
              </div>
              <div className="flex items-center gap-2 mt-1 text-xs font-mono tabular-nums text-slate-300">
                <span className={hud.isNewBest ? 'text-amber-300 font-semibold' : ''}>
                  {hud.isNewBest ? 'NEW BEST' : `BEST ${hud.highScore.toLocaleString()}`}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-cyan-300">{hud.crystals} crystals</span>
              </div>

              {/* Active Combo Bar */}
              {hud.combo > 1 && (
                <div className="mt-1.5 flex flex-col items-center">
                  <span
                    className="text-xs font-bold tracking-wider text-pink-300 tabular-nums"
                    style={{
                      fontFamily: 'var(--font-display)',
                      textShadow: '0 0 10px rgba(236,72,153,0.85)',
                    }}
                  >
                    x{hud.combo} COMBO
                  </span>
                  <div className="mt-0.5 h-1 w-20 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-pink-500"
                      style={{ width: `${Math.round(hud.comboTimer * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right: Mute & Pause buttons */}
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                onClick={handleToggleMute}
                className="hud-plate w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-cyan-200 hover:text-white hover:border-cyan-300/70 transition-colors"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {hud.muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>
              <button
                onClick={hud.state === 'PAUSED' ? handleResume : handlePause}
                className="hud-plate-pink w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-pink-200 hover:text-white hover:border-pink-300/80 transition-colors"
                aria-label={hud.state === 'PAUSED' ? 'Resume game' : 'Pause game'}
              >
                {hud.state === 'PAUSED' ? (
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                ) : (
                  <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                )}
              </button>
            </div>
          </div>

          {/* Celebratory Milestone Victory Banner (non-blocking) */}
          {hud.activeMilestone && (
            <div
              key={hud.activeMilestone.id}
              className="fixed top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
            >
              <div className="animate-milestone px-6 py-2.5 rounded-2xl border border-cyan-300/60 bg-[#0d0728]/85 shadow-[0_0_32px_rgba(34,211,238,0.45),0_0_24px_rgba(236,72,153,0.35)] text-center">
                <div
                  className="text-xs font-semibold tracking-widest uppercase text-cyan-300"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Milestone Reached · {hud.activeMilestone.score.toLocaleString()}
                </div>
                <div
                  className="text-xl sm:text-2xl font-extrabold text-white mt-0.5"
                  style={{
                    fontFamily: 'var(--font-display)',
                    textShadow: '0 0 16px rgba(236,72,153,0.75)',
                  }}
                >
                  {hud.activeMilestone.title}
                </div>
                <div className="text-xs font-medium text-amber-300 mt-0.5">
                  {hud.activeMilestone.bonusText}
                </div>
              </div>
            </div>
          )}

          {/* Mobile Touch Fire Button (right thumb) */}
          {isTouchDevice && hud.state === 'PLAYING' && (
            <div className="flex items-end justify-between pb-2 px-1">
              <div className="text-[11px] text-slate-300/75 bg-black/35 px-2.5 py-1 rounded-lg border border-white/10">
                Drag anywhere to steer
              </div>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setTouchFiring(true);
                  engineRef.current?.setTouchFire(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setTouchFiring(false);
                  engineRef.current?.setTouchFire(false);
                }}
                onPointerLeave={() => {
                  setTouchFiring(false);
                  engineRef.current?.setTouchFire(false);
                }}
                onPointerCancel={() => {
                  setTouchFiring(false);
                  engineRef.current?.setTouchFire(false);
                }}
                className={`pointer-events-auto w-20 h-20 rounded-full flex flex-col items-center justify-center gap-0.5 border-2 transition-transform ${
                  touchFiring
                    ? 'scale-95 bg-pink-500/45 border-pink-300 shadow-[0_0_28px_rgba(236,72,153,0.8)]'
                    : 'bg-[#100a2d]/65 border-cyan-400/60 shadow-[0_0_20px_rgba(34,211,238,0.45)]'
                }`}
                aria-label="Hold to fire plasma"
              >
                <Crosshair className="w-6 h-6 text-white" />
                <span className="text-[10px] font-bold tracking-wider uppercase text-cyan-100">Fire</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Layer 3: Full-Viewport Title Screen Over Live Animated Canvas */}
      {hud.state === 'TITLE_MENU' && (
        <main className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 sm:py-12 pointer-events-none">
          {/* Upper calm space: animated bespoke SVG title lockup */}
          <div className="w-full max-w-xl mx-auto pt-2 sm:pt-4 flex flex-col items-center">
            <div className="w-full max-w-[560px] animate-logo-float">
              <TitleLogo />
            </div>

            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-300/90 mt-1 tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                <Trophy className="w-3.5 h-3.5" />
                Best {hud.highScore.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-cyan-200">{currentSkin.name}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300">
                {saveDataSnapshot.unlockedSkinIds.length}/6 Hulls
              </span>
            </div>
          </div>

          {/* Middle/Lower Controls Cluster (leaving room below for autopilot ship!) */}
          <div className="w-full max-w-md mx-auto flex flex-col items-center gap-4 pointer-events-auto mb-16 sm:mb-24">
            {/* Segmented Difficulty Selector */}
            <div
              className="flex items-center gap-1 p-1 rounded-xl bg-[#090720]/75 border border-white/15"
              role="radiogroup"
              aria-label="Difficulty level"
            >
              {DIFFICULTY_LIST.map((diff) => {
                const selected = hud.difficulty === diff.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleDifficulty(diff.id)}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 ${
                      selected
                        ? 'text-white shadow-[0_0_16px_-3px_rgba(34,211,238,0.65)]'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                    style={
                      selected
                        ? {
                            background: `linear-gradient(135deg, ${diff.accent}cc, #312e81)`,
                          }
                        : undefined
                    }
                    title={diff.description}
                  >
                    {diff.label}
                  </button>
                );
              })}
            </div>

            {/* Single Dominant Primary CTA */}
            <button
              type="button"
              onClick={handleStart}
              className="btn-neon-primary w-full max-w-[260px] py-3.5 px-8 rounded-2xl text-base sm:text-lg font-extrabold tracking-wide text-white flex items-center justify-center gap-2.5 whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <Play className="w-5 h-5 fill-current" />
              Start Game
            </button>

            {/* Secondary Utility Actions */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowHangar(true)}
                className="btn-neon-ghost px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-cyan-300" />
                Ship Colors
              </button>
              <button
                type="button"
                onClick={() => setShowInstructions(true)}
                className="btn-neon-ghost px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 whitespace-nowrap"
              >
                <HelpCircle className="w-4 h-4 text-pink-300" />
                How to Play
              </button>
            </div>
          </div>

          {/* Flat Single Control-Hint Line */}
          <div className="text-xs text-slate-300/80 text-center tracking-wide">
            {isTouchDevice
              ? 'Drag to Steer · Hold Fire to Shoot'
              : 'WASD / Arrows Move · Space Fire · Esc Pause · M Mute'}
          </div>
        </main>
      )}

      {/* Layer 3: Pause Modal */}
      {hud.state === 'PAUSED' && !showInstructions && !showHangar && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <div className="neon-panel w-full max-w-sm rounded-2xl p-6 sm:p-7 animate-modal-pop text-center">
            <h2
              id="pause-title"
              className="text-3xl font-extrabold tracking-wide text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Paused
            </h2>
            <p className="text-sm text-slate-300 mt-1 tabular-nums">
              Score {hud.score.toLocaleString()} · {hud.crystals} crystals
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                onClick={handleResume}
                className="btn-neon-primary w-full py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              <button
                onClick={handleRestart}
                className="btn-neon-ghost w-full py-2.5 rounded-xl text-sm font-semibold text-slate-100 flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-cyan-300" />
                Restart Run
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setShowHangar(true)}
                  className="btn-neon-ghost py-2.5 rounded-xl text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Palette className="w-4 h-4 text-purple-300" />
                  Colors
                </button>
                <button
                  onClick={() => setShowInstructions(true)}
                  className="btn-neon-ghost py-2.5 rounded-xl text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <HelpCircle className="w-4 h-4 text-pink-300" />
                  Controls
                </button>
              </div>
              <button
                onClick={handleMenu}
                className="btn-neon-ghost w-full py-2.5 rounded-xl text-sm font-semibold text-slate-300 flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Home className="w-4 h-4" />
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Layer 3: Game Over Modal */}
      {hud.state === 'GAME_OVER' && !showHangar && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/62"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-title"
        >
          <div className="neon-panel w-full max-w-md rounded-2xl p-6 sm:p-8 animate-modal-pop text-center">
            <h2
              id="gameover-title"
              className="text-3xl sm:text-4xl font-extrabold tracking-wide text-white"
              style={{
                fontFamily: 'var(--font-display)',
                textShadow: '0 0 22px rgba(236,72,153,0.7)',
              }}
            >
              Game Over
            </h2>

            {hud.isNewBest && (
              <div className="mt-2 text-xs font-bold tracking-widest uppercase text-amber-300">
                New High Score
              </div>
            )}

            <div
              className="text-5xl font-extrabold tabular-nums mt-3 bg-gradient-to-r from-cyan-300 via-purple-200 to-pink-300 bg-clip-text text-transparent"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.score.toLocaleString()}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400 mt-1">
              Best {hud.highScore.toLocaleString()} · {hud.difficulty.charAt(0).toUpperCase() + hud.difficulty.slice(1)}
            </div>

            {/* Run Breakdown */}
            <div className="grid grid-cols-4 gap-2 mt-6 pt-5 border-t border-white/10">
              <div>
                <div className="text-lg font-bold text-cyan-300 tabular-nums font-mono">{hud.crystals}</div>
                <div className="text-[11px] text-slate-400">Crystals</div>
              </div>
              <div>
                <div className="text-lg font-bold text-pink-300 tabular-nums font-mono">{hud.kills}</div>
                <div className="text-[11px] text-slate-400">Destroyed</div>
              </div>
              <div>
                <div className="text-lg font-bold text-purple-300 tabular-nums font-mono">x{hud.maxCombo}</div>
                <div className="text-[11px] text-slate-400">Max Combo</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-100 tabular-nums font-mono">
                  {formatTime(hud.survivalSeconds)}
                </div>
                <div className="text-[11px] text-slate-400">Time</div>
              </div>
            </div>

            {/* Newly Unlocked Ship Skin Celebration */}
            {hud.newlyUnlockedSkins.length > 0 && (
              <div className="mt-5 p-3.5 rounded-xl bg-cyan-400/10 border border-cyan-300/35">
                <div className="text-xs font-semibold text-cyan-200 mb-2">
                  New Ship Color Unlocked
                </div>
                <div className="flex items-center justify-center gap-4 flex-wrap">
                  {hud.newlyUnlockedSkins.map((id) => {
                    const skin = getSkinById(id);
                    return (
                      <button
                        key={id}
                        onClick={() => handleSelectSkin(id)}
                        className="flex items-center gap-2 text-xs text-white hover:text-cyan-200 transition-colors"
                      >
                        <ShipPreview skin={skin} size={36} />
                        <span className="font-semibold">{skin.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                onClick={handleRestart}
                className="btn-neon-primary w-full py-3.5 rounded-xl text-base font-extrabold text-white flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setShowHangar(true)}
                  className="btn-neon-ghost py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Palette className="w-4 h-4 text-cyan-300" />
                  Ship Colors
                </button>
                <button
                  onClick={handleMenu}
                  className="btn-neon-ghost py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Home className="w-4 h-4" />
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Instructions & Hangar Modals */}
      {showInstructions && <InstructionsModal onClose={() => setShowInstructions(false)} />}
      {showHangar && (
        <HangarModal
          saveData={saveDataSnapshot}
          selectedSkinId={hud.skinId}
          onSelectSkin={handleSelectSkin}
          onClose={() => setShowHangar(false)}
        />
      )}
    </div>
  );
}
