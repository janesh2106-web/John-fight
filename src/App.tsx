import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { StickmanGameEngine } from './game/engine';
import { Difficulty, HudSnapshot } from './game/types';

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  difficulty: 'normal',
  playerHp: 100,
  playerMaxHp: 100,
  playerDisplayHp: 100,
  playerEnergy: 25,
  playerCombo: 0,
  playerRoundWins: 0,
  enemyName: 'Iron Shadow',
  enemyHp: 100,
  enemyMaxHp: 100,
  enemyDisplayHp: 100,
  enemyEnergy: 25,
  enemyCombo: 0,
  enemyRoundWins: 0,
  enemyTier: 0,
  timer: 99,
  round: 1,
  maxRounds: 6,
  roundsToWin: 4,
  streak: 0,
  bestStreak: 0,
  wins: 0,
  muted: false,
  bannerText: '',
  stats: {
    round: 1,
    playerRoundWins: 0,
    enemyRoundWins: 0,
    lastRoundWinner: null,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    damageDealt: 0,
    damageTaken: 0,
    maxCombo: 0,
    blocksLanded: 0,
    matchTime: 0,
    matchDamageDealt: 0,
    matchMaxCombo: 0,
    matchTotalTime: 0,
    winner: null,
    enemyTier: 0,
  },
  playerState: 'idle',
  enemyState: 'idle',
};

async function enterFullscreenLandscape() {
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'portrait') => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Fullscreen or orientation lock may be restricted by browser/iframe policy
  }
}

async function exitFullscreen() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore errors
  }
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StickmanGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const updateViewportState = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    updateViewportState();
    window.addEventListener('resize', updateViewportState);
    document.addEventListener('fullscreenchange', updateViewportState);
    return () => {
      window.removeEventListener('resize', updateViewportState);
      document.removeEventListener('fullscreenchange', updateViewportState);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new StickmanGameEngine(canvas, (snap) => setHud(snap));
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await exitFullscreen();
    } else {
      await enterFullscreenLandscape();
    }
  }, []);

  const handleStartGame = useCallback(async () => {
    engineRef.current?.startNewGame();
    // On small/portrait touch screens, gently attempt fullscreen landscape when user presses Play
    if (window.innerWidth < 1024) {
      await enterFullscreenLandscape();
    }
  }, []);

  const playerPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const playerDelayPct = Math.max(0, Math.min(100, (hud.playerDisplayHp / hud.playerMaxHp) * 100));
  const enemyPct = Math.max(0, Math.min(100, (hud.enemyHp / hud.enemyMaxHp) * 100));
  const enemyDelayPct = Math.max(0, Math.min(100, (hud.enemyDisplayHp / hud.enemyMaxHp) * 100));
  const specialReady = hud.playerEnergy >= 50;

  const isFightHudVisible = hud.phase !== 'TITLE';

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#24211D] select-none"
    >
      {/* True Full-Screen Edge-to-Edge Game Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Top Combat HUD */}
      {isFightHudVisible && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 px-4 pt-2.5 sm:px-7 sm:pt-3.5">
          <div className="mx-auto flex w-full max-w-6xl items-start justify-between gap-3 sm:gap-5">
            {/* Player Bar */}
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[#1E1A16]">
                <span className="text-xs font-extrabold tracking-wide uppercase sm:text-sm whitespace-nowrap">
                  You
                </span>
                <span className="font-mono-num text-[11px] font-bold sm:text-xs whitespace-nowrap">
                  {hud.playerHp}/{hud.playerMaxHp}
                </span>
              </div>
              <div className="relative h-3.5 w-full overflow-hidden rounded-sm border border-[#24211D]/80 bg-[#1B1815]/85 shadow-sm sm:h-4.5">
                <div
                  className="absolute inset-y-0 left-0 bg-[#FDE68A]/85 transition-[width] duration-150"
                  style={{ width: `${playerDelayPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#DC2626] transition-[width] duration-75"
                  style={{ width: `${playerPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1" aria-label={`Player round wins: ${hud.playerRoundWins} of ${hud.roundsToWin}`}>
                  {Array.from({ length: hud.roundsToWin }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rotate-45 border border-[#1B1815]/80 transition-colors ${
                        i < hud.playerRoundWins ? 'bg-[#DC2626]' : 'bg-[#1B1815]/25'
                      }`}
                    />
                  ))}
                </div>
                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#1B1815]/60">
                  <div
                    className={`h-full transition-[width] duration-100 ${specialReady ? 'bg-[#F59E0B]' : 'bg-[#78716C]'}`}
                    style={{ width: `${hud.playerEnergy}%` }}
                  />
                </div>
                <span className={`font-mono-num text-[10px] font-bold whitespace-nowrap ${specialReady ? 'text-[#B45309]' : 'text-[#44403C]'}`}>
                  {specialReady ? 'READY' : `${hud.playerEnergy}%`}
                </span>
              </div>
            </div>

            {/* Center Timer / Round Score */}
            <div className="flex shrink-0 flex-col items-center px-1 sm:px-2">
              <div className="flex h-10 min-w-[48px] items-center justify-center rounded-sm border border-[#24211D]/85 bg-[#1B1815] px-2 text-[#F4F1EA] shadow-md sm:h-12 sm:min-w-[62px]">
                <span className="font-mono-num text-xl font-bold leading-none sm:text-3xl">
                  {String(hud.timer).padStart(2, '0')}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 font-mono-num text-[11px] font-extrabold text-[#1B1815] whitespace-nowrap">
                <span className="text-[#DC2626]">{hud.playerRoundWins}</span>
                <span>-</span>
                <span className="text-[#B45309]">{hud.enemyRoundWins}</span>
                <span aria-hidden="true" className="mx-0.5 text-[#57534E]">·</span>
                <span className="text-[#2B2621]">
                  {hud.round <= hud.maxRounds ? `R${hud.round}/${hud.maxRounds}` : 'OT'}
                </span>
              </div>
            </div>

            {/* Opponent Bar */}
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[#1E1A16]">
                <span className="font-mono-num text-[11px] font-bold sm:text-xs whitespace-nowrap">
                  {hud.enemyHp}/{hud.enemyMaxHp}
                </span>
                <span className="truncate text-xs font-extrabold tracking-wide uppercase sm:text-sm whitespace-nowrap">
                  {hud.enemyName}
                </span>
              </div>
              <div className="relative h-3.5 w-full overflow-hidden rounded-sm border border-[#24211D]/80 bg-[#1B1815]/85 shadow-sm sm:h-4.5">
                <div
                  className="absolute inset-y-0 right-0 bg-[#FDE68A]/85 transition-[width] duration-150"
                  style={{ width: `${enemyDelayPct}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-[#D97706] transition-[width] duration-75"
                  style={{ width: `${enemyPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono-num text-[10px] font-bold text-[#44403C] whitespace-nowrap">
                  {DIFF_LABELS[hud.difficulty]}
                </span>
                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#1B1815]/60">
                  <div
                    className="ml-auto h-full bg-[#D97706] transition-[width] duration-100"
                    style={{ width: `${hud.enemyEnergy}%` }}
                  />
                </div>
                <div className="flex items-center gap-1" aria-label={`Opponent round wins: ${hud.enemyRoundWins} of ${hud.roundsToWin}`}>
                  {Array.from({ length: hud.roundsToWin }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rotate-45 border border-[#1B1815]/80 transition-colors ${
                        hud.roundsToWin - 1 - i < hud.enemyRoundWins ? 'bg-[#D97706]' : 'bg-[#1B1815]/25'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Utility Controls (Fullscreen, Audio, Pause) */}
            <div className="pointer-events-auto flex shrink-0 gap-1.5">
              <button
                type="button"
                aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen landscape'}
                onClick={handleToggleFullscreen}
                className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#24211D]/40 bg-[#F4F1EA]/92 text-[#1B1815] transition-colors hover:bg-white sm:h-9 sm:w-9"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={() => engineRef.current?.toggleMute()}
                className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#24211D]/40 bg-[#F4F1EA]/92 text-[#1B1815] transition-colors hover:bg-white sm:h-9 sm:w-9"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                aria-label={hud.phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
                onClick={() => engineRef.current?.setPaused(hud.phase !== 'PAUSED')}
                className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#24211D]/40 bg-[#F4F1EA]/92 text-[#1B1815] transition-colors hover:bg-white sm:h-9 sm:w-9"
              >
                {hud.phase === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Subtle Portrait Hint with one-tap Fullscreen Landscape button */}
      {isPortrait && hud.phase === 'PLAYING' && (
        <div className="fixed left-1/2 top-24 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={enterFullscreenLandscape}
            className="flex items-center gap-2 rounded-sm border border-[#FDE68A]/50 bg-[#1B1815]/90 px-3 py-1.5 text-xs font-semibold text-[#F4F1EA] shadow-lg whitespace-nowrap"
          >
            <RotateCw className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Switch to Landscape Fullscreen</span>
          </button>
        </div>
      )}

      {/* Center Kinetic Banner (Round Start / Fight / K.O.) */}
      {hud.bannerText && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center pb-14">
          <h2
            className={`font-display text-5xl font-extrabold tracking-tight drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)] sm:text-7xl ${
              hud.phase === 'KO_SLOWMO' ? 'text-[#DC2626]' : 'text-[#1A1715]'
            }`}
            style={hud.phase === 'KO_SLOWMO' ? { WebkitTextStroke: '2px #FFF8EE' } : { WebkitTextStroke: '2px #F4F1EA' }}
          >
            {hud.bannerText}
          </h2>
        </div>
      )}

      {/* Bottom Tactile Gamepad Buttons */}
      {hud.phase === 'PLAYING' && (
        <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-4 sm:px-7 sm:pb-5">
          <div className="mx-auto flex max-w-6xl items-end justify-between gap-4">
            {/* Left cluster: Directional & Guard Buttons */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2">
                <ArcadeButton
                  ariaLabel="Jump"
                  icon={<ArrowUp className="h-5 w-5 sm:h-6 sm:w-6" />}
                  onPress={() => engineRef.current?.triggerJump()}
                />
                <ArcadeButton
                  ariaLabel="Block"
                  icon={<Shield className="h-5 w-5 sm:h-6 sm:w-6" />}
                  variant="guard"
                  onPress={() => engineRef.current?.setMoveInput('block', true)}
                  onRelease={() => engineRef.current?.setMoveInput('block', false)}
                />
              </div>
              <div className="flex items-center gap-2">
                <ArcadeButton
                  ariaLabel="Move left"
                  icon={<ArrowLeft className="h-6 w-6 sm:h-7 sm:w-7" />}
                  size="lg"
                  onPress={() => engineRef.current?.setMoveInput('left', true)}
                  onRelease={() => engineRef.current?.setMoveInput('left', false)}
                />
                <ArcadeButton
                  ariaLabel="Move right"
                  icon={<ArrowRight className="h-6 w-6 sm:h-7 sm:w-7" />}
                  size="lg"
                  onPress={() => engineRef.current?.setMoveInput('right', true)}
                  onRelease={() => engineRef.current?.setMoveInput('right', false)}
                />
              </div>
            </div>

            {/* Right cluster: Attack Buttons */}
            <div className="flex flex-col items-end gap-2">
              <ArcadeButton
                ariaLabel="Special attack"
                label="Special"
                icon={specialReady ? <Zap className="h-4 w-4" /> : <Sparkles className="h-4 w-4 opacity-70" />}
                variant={specialReady ? 'special' : 'muted'}
                wide
                onPress={() => engineRef.current?.triggerPlayerAction('special')}
              />
              <div className="flex items-center gap-2">
                <ArcadeButton
                  ariaLabel="Punch"
                  label="Punch"
                  variant="attack"
                  size="lg"
                  onPress={() => engineRef.current?.triggerPlayerAction('punch')}
                />
                <ArcadeButton
                  ariaLabel="Kick"
                  label="Kick"
                  variant="attack"
                  size="lg"
                  onPress={() => engineRef.current?.triggerPlayerAction('kick')}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'TITLE' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181512]/28 p-4 backdrop-blur-[1px]">
          <button
            type="button"
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen landscape'}
            onClick={handleToggleFullscreen}
            className="fixed right-4 top-4 flex h-10 w-10 items-center justify-center rounded-sm border border-[#24211D]/45 bg-[#F4F1EA]/92 text-[#1B1815] shadow-md hover:bg-white"
          >
            {isFullscreen ? <Minimize2 className="h-4.5 w-4.5" /> : <Maximize2 className="h-4.5 w-4.5" />}
          </button>

          <div className="w-full max-w-md rounded-md border border-[#24211D]/70 bg-[#F4F1EA]/95 p-5 text-[#1B1815] shadow-2xl sm:p-7">
            <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
              <span>6 Rounds · First to 4 Wins</span>
              <span aria-hidden="true">·</span>
              <span>Streak: {hud.bestStreak}</span>
            </div>

            <h1 className="mt-1.5 font-display text-4xl font-extrabold leading-none tracking-tight text-[#171513] sm:text-5xl">
              Stickman Combat
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#44403C] sm:text-sm">
              Face an autonomous AI fighter in full-screen landscape combat. Land combos, block strikes, and win 4 rounds to claim victory.
            </p>

            {/* Difficulty selector */}
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-semibold text-[#57534E]">Difficulty</div>
              <div className="grid grid-cols-3 gap-1.5 rounded-sm bg-[#E6E0D4] p-1">
                {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => {
                  const active = hud.difficulty === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => engineRef.current?.setDifficulty(d)}
                      className={`whitespace-nowrap rounded-sm px-3 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                        active
                          ? 'bg-[#1B1815] text-[#F4F1EA] shadow-sm'
                          : 'text-[#44403C] hover:text-[#171513]'
                      }`}
                    >
                      {DIFF_LABELS[d]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Controls summary */}
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 border-y border-[#24211D]/15 py-2.5 text-xs text-[#44403C]">
              <div className="flex items-center justify-between">
                <span>Move</span>
                <kbd className="font-mono-num rounded bg-[#E6E0D4] px-1.5 py-0.5 font-semibold text-[#1B1815]">A / D</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Punch</span>
                <kbd className="font-mono-num rounded bg-[#E6E0D4] px-1.5 py-0.5 font-semibold text-[#1B1815]">J</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Jump / Block</span>
                <kbd className="font-mono-num rounded bg-[#E6E0D4] px-1.5 py-0.5 font-semibold text-[#1B1815]">W / S</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Kick / Special</span>
                <kbd className="font-mono-num rounded bg-[#E6E0D4] px-1.5 py-0.5 font-semibold text-[#1B1815]">K / L</kbd>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleStartGame}
                className="flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#DC2626] px-5 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#B91C1C] active:scale-[0.99] sm:text-base"
              >
                <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
                Play Fullscreen
              </button>
              {isPortrait && (
                <button
                  type="button"
                  aria-label="Rotate to landscape fullscreen"
                  onClick={enterFullscreenLandscape}
                  className="flex items-center justify-center rounded-sm border border-[#24211D]/25 bg-white px-3.5 text-[#1B1815] hover:bg-[#E6E0D4]"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181512]/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xs rounded-md border border-[#24211D]/70 bg-[#F4F1EA] p-6 text-center text-[#1B1815] shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight">Paused</h2>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#DC2626] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#B91C1C]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartRound()}
                className="flex w-full items-center justify-center gap-2 rounded-sm border border-[#24211D]/25 bg-white px-4 py-2.5 text-sm font-bold text-[#1B1815] hover:bg-[#E6E0D4]"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Round
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="px-4 py-1.5 text-xs font-semibold text-[#57534E] hover:text-[#1B1815]"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Individual Round Summary Overlay */}
      {hud.phase === 'ROUND_END' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181512]/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-md border border-[#24211D]/80 bg-[#F4F1EA] p-5 text-[#1B1815] shadow-2xl sm:p-6">
            <div className="flex items-center justify-between text-xs font-semibold text-[#57534E]">
              <span>Round {hud.round} of {hud.maxRounds}</span>
              <span aria-hidden="true">·</span>
              <span>First to {hud.roundsToWin} wins</span>
            </div>

            <h2
              className={`mt-1 font-display text-4xl font-extrabold tracking-tight ${
                hud.stats.lastRoundWinner === 'player' ? 'text-[#DC2626]' : 'text-[#B45309]'
              }`}
            >
              {hud.stats.lastRoundWinner === 'player' ? 'Round Won!' : `${hud.enemyName} Wins Round`}
            </h2>

            <div className="mt-3 flex items-center justify-center gap-6 rounded-sm border border-[#24211D]/15 bg-[#EAE4D9] py-2.5">
              <div className="text-center">
                <div className="text-[11px] font-bold uppercase text-[#57534E]">You</div>
                <div className="font-mono-num text-3xl font-extrabold text-[#DC2626]">{hud.playerRoundWins}</div>
              </div>
              <div className="font-mono-num text-xl font-bold text-[#78716C]">—</div>
              <div className="text-center">
                <div className="text-[11px] font-bold uppercase text-[#57534E]">{hud.enemyName}</div>
                <div className="font-mono-num text-3xl font-extrabold text-[#B45309]">{hud.enemyRoundWins}</div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 border-b border-[#24211D]/15 pb-3 text-center">
              <div>
                <div className="text-[11px] text-[#57534E]">Damage</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.damageDealt}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#57534E]">Combo</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.maxCombo}x</div>
              </div>
              <div>
                <div className="text-[11px] text-[#57534E]">Time</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.matchTime.toFixed(1)}s</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.nextRound()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-sm bg-[#DC2626] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#B91C1C]"
            >
              <Play className="h-4 w-4 fill-current" />
              Next Round ({Math.min(hud.round + 1, hud.maxRounds)}/{hud.maxRounds})
            </button>
          </div>
        </div>
      )}

      {/* Match Victory / Defeat / Draw Overlay */}
      {(hud.phase === 'VICTORY' || hud.phase === 'DEFEAT' || hud.phase === 'DRAW') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181512]/62 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-md border border-[#24211D]/80 bg-[#F4F1EA] p-5 text-[#1B1815] shadow-2xl sm:p-6">
            <div className="flex items-center justify-between text-xs font-semibold text-[#57534E]">
              <span>Final Score · {hud.round} Rounds</span>
              <span aria-hidden="true">·</span>
              <span>{hud.enemyName}</span>
            </div>

            <h2
              className={`mt-1 font-display text-4xl font-extrabold tracking-tight sm:text-5xl ${
                hud.phase === 'VICTORY' ? 'text-[#DC2626]' : hud.phase === 'DRAW' ? 'text-[#B45309]' : 'text-[#1B1815]'
              }`}
            >
              {hud.phase === 'VICTORY'
                ? 'Champion! You Won'
                : hud.phase === 'DRAW'
                ? 'Match Draw! 3 — 3'
                : 'Defeat! Match Lost'}
            </h2>

            <div className="mt-3 flex items-center justify-center gap-6 rounded-sm border border-[#24211D]/15 bg-[#EAE4D9] py-2.5">
              <div className="text-center">
                <div className="text-[11px] font-bold uppercase text-[#57534E]">You</div>
                <div className="font-mono-num text-3xl font-extrabold text-[#DC2626]">{hud.playerRoundWins}</div>
              </div>
              <div className="font-mono-num text-xl font-bold text-[#78716C]">—</div>
              <div className="text-center">
                <div className="text-[11px] font-bold uppercase text-[#57534E]">{hud.enemyName}</div>
                <div className="font-mono-num text-3xl font-extrabold text-[#B45309]">{hud.enemyRoundWins}</div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 border-y border-[#24211D]/15 py-3 text-center">
              <div>
                <div className="text-[11px] text-[#57534E]">Damage</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.matchDamageDealt}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#57534E]">Combo</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.matchMaxCombo}x</div>
              </div>
              <div>
                <div className="text-[11px] text-[#57534E]">Time</div>
                <div className="font-mono-num text-lg font-bold">{hud.stats.matchTotalTime.toFixed(1)}s</div>
              </div>
              <div>
                <div className="text-[11px] text-[#57534E]">Streak</div>
                <div className="font-mono-num text-lg font-bold">{hud.bestStreak}</div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              {hud.phase === 'VICTORY' ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextOpponent()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#DC2626] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#B91C1C]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Next Opponent
                </button>
              ) : hud.phase === 'DRAW' ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startTiebreaker()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#B45309] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#92400E]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Sudden Death
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartMatch()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#DC2626] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#B91C1C]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="rounded-sm border border-[#24211D]/25 bg-white px-5 py-2.5 text-sm font-bold text-[#1B1815] hover:bg-[#E6E0D4]"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ArcadeButtonProps {
  ariaLabel: string;
  label?: string;
  icon?: React.ReactNode;
  variant?: 'default' | 'guard' | 'attack' | 'special' | 'muted';
  size?: 'md' | 'lg';
  wide?: boolean;
  onPress: () => void;
  onRelease?: () => void;
}

function ArcadeButton({
  ariaLabel,
  label,
  icon,
  variant = 'default',
  size = 'md',
  wide = false,
  onPress,
  onRelease,
}: ArcadeButtonProps) {
  const [pressed, setPressed] = useState(false);

  const palette =
    variant === 'attack'
      ? 'bg-[#1B1815]/92 border-[#F4F1EA]/30 text-[#F4F1EA]'
      : variant === 'guard'
      ? 'bg-[#292524]/88 border-[#FDE68A]/35 text-[#FDE68A]'
      : variant === 'special'
      ? 'bg-[#DC2626] border-[#FCA5A5]/70 text-white'
      : variant === 'muted'
      ? 'bg-[#1B1815]/55 border-[#F4F1EA]/15 text-[#A8A29E]'
      : 'bg-[#1B1815]/82 border-[#F4F1EA]/25 text-[#F4F1EA]';

  const dimensions = wide
    ? 'h-10 w-full rounded-full px-4 sm:h-11 sm:px-5'
    : size === 'lg'
    ? 'h-13 w-13 rounded-full sm:h-15 sm:w-15'
    : 'h-11 w-11 rounded-full sm:h-13 sm:w-13';

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        e.preventDefault();
        setPressed(true);
        onPress();
      }}
      onPointerUp={() => {
        setPressed(false);
        onRelease?.();
      }}
      onPointerLeave={() => {
        setPressed(false);
        onRelease?.();
      }}
      onPointerCancel={() => {
        setPressed(false);
        onRelease?.();
      }}
      className={`flex touch-none items-center justify-center gap-1.5 border-2 shadow-[0_4px_0_rgba(15,12,10,0.65)] backdrop-blur-xs transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE68A] ${dimensions} ${palette} ${
        pressed ? 'translate-y-0.5 scale-95 shadow-[0_1px_0_rgba(15,12,10,0.65)] brightness-110' : ''
      }`}
    >
      {icon}
      {label && <span className="text-[11px] font-extrabold tracking-wide uppercase sm:text-xs">{label}</span>}
    </button>
  );
}
