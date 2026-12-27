import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Music,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sun,
  Sunset,
  Moon,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { WorldMode } from '../world/LalonMonchoScene';
import { LANDMARKS, type TimeOfDay } from '../world/terrainMath';
import { formatVisitorCount, type VisitorCountStatus } from '../utils/visitorCounter';

interface WorldHUDProps {
  mode: WorldMode;
  zoneLabel: string;
  elevation: number;
  timeOfDay: TimeOfDay;
  audioEnabled: boolean;
  ektaraEnabled: boolean;
  dockCollapsed: boolean;
  pointerLocked: boolean;
  activeKeys: string[];
  sprintLocked: boolean;
  visitorCount: number | null;
  visitorStatus: VisitorCountStatus;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReturnToTitle: () => void;
  onSelectLandmark: (id: string) => void;
  onSelectTimeOfDay: (tod: TimeOfDay) => void;
  onToggleAudio: () => void;
  onToggleEktara: () => void;
  onToggleDock: () => void;
  onVirtualControl: (code: string, active: boolean) => void;
  onToggleSprint: () => void;
}

export const WorldHUD: React.FC<WorldHUDProps> = ({
  mode,
  zoneLabel,
  elevation,
  timeOfDay,
  audioEnabled,
  ektaraEnabled,
  dockCollapsed,
  pointerLocked,
  activeKeys,
  sprintLocked,
  visitorCount,
  visitorStatus,
  onStart,
  onPause,
  onResume,
  onReturnToTitle,
  onSelectLandmark,
  onSelectTimeOfDay,
  onToggleAudio,
  onToggleEktara,
  onToggleDock,
  onVirtualControl,
  onToggleSprint,
}) => {
  const isPressed = (code: string, altCode?: string) =>
    activeKeys.includes(code) || (altCode ? activeKeys.includes(altCode) : false);

  const formattedVisitors = formatVisitorCount(visitorCount, visitorStatus);
  const visitorBadge = (
    <div
      data-testid="visitor-count"
      aria-label={`Total visitors: ${formattedVisitors}`}
      className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[rgba(14,20,26,0.82)] border border-white/12 text-[11px] font-medium text-stone-100 whitespace-nowrap shrink-0"
    >
      <Users className="w-3.5 h-3.5 text-[#e8b85a] shrink-0" aria-hidden="true" />
      <span className="text-stone-300">Visitors:</span>
      <span className="font-mono-tabular font-semibold text-stone-50">{formattedVisitors}</span>
    </div>
  );

  const makeHoldHandlers = (code: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onVirtualControl(code, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      onVirtualControl(code, false);
    },
    onPointerLeave: () => {
      onVirtualControl(code, false);
    },
    onPointerCancel: () => {
      onVirtualControl(code, false);
    },
  });
  if (mode === 'title') {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-6 md:p-10">
        {/* Top subtle spatial location marker */}
        <div className="flex items-center justify-between">
          <div className="text-xs tracking-wide text-stone-100/90 font-medium bg-[rgba(15,22,28,0.68)] px-3.5 py-2 rounded-lg border border-white/10">
            <span>Rajshahi, Bangladesh</span>
            <span className="mx-2 text-stone-400" aria-hidden="true">·</span>
            <span>Padma Riverfront</span>
          </div>
        </div>

        {/* Lower-left Editorial Title Lockup over calm negative space */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="pointer-events-auto max-w-xl bg-[rgba(14,20,26,0.82)] border border-white/12 rounded-xl p-6 md:p-7 shadow-2xl">
            <div className="flex items-center gap-3.5 mb-4">
              {/* Custom inline SVG emblem inspired by the 8-point star stage mosaic */}
              <svg
                viewBox="0 0 48 48"
                className="w-11 h-11 shrink-0"
                aria-hidden="true"
              >
                <circle cx="24" cy="24" r="22" fill="#1d2630" stroke="#e4c878" strokeWidth="1.5" />
                <polygon
                  points="24,4 28,18 44,24 28,30 24,44 20,30 4,24 20,18"
                  fill="#edd0cb"
                  stroke="#1d2630"
                  strokeWidth="1"
                />
                <polygon
                  points="10,10 22,19 38,10 29,24 38,38 24,29 10,38 19,24"
                  fill="#cfe3cf"
                  opacity="0.92"
                />
                <circle cx="24" cy="24" r="6" fill="#3e6bb5" stroke="#1d2630" strokeWidth="1.5" />
              </svg>
              <div>
                <h1 className="font-display text-3xl md:text-4xl font-semibold text-stone-50 leading-tight tracking-tight text-balance">
                  Lalon Shah Mukto Moncho
                </h1>
              </div>
            </div>

            <p className="text-sm md:text-base text-stone-200/90 leading-relaxed mb-6">
              Walk freely across the amphitheater mosaic stairs, the eight-pointed star stage and colonnade, the red-trimmed park walkways, and down to the Padma riverbank.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#e05248] hover:bg-[#cf443a] active:scale-[0.99] text-white font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Explore World</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAudio();
                }}
                aria-label={audioEnabled ? 'Mute riverside audio' : 'Enable riverside audio'}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-white/10 hover:bg-white/16 text-stone-100 text-sm font-medium transition-colors cursor-pointer"
              >
                {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{audioEnabled ? 'Sound On' : 'Sound Muted'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-2">
            <div className="text-xs text-stone-100/85 bg-[rgba(14,20,26,0.72)] px-4 py-2 rounded-lg md:whitespace-nowrap text-center md:text-left">
              WASD Walk · Drag or Click to Look · Shift Sprint · Space Jump · Esc Pause
            </div>
            <div
              data-testid="visitor-count"
              aria-label={`Total visitors: ${formattedVisitors}`}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[rgba(14,20,26,0.82)] border border-white/12 text-xs font-medium text-stone-100 whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-[#e8b85a] shrink-0" aria-hidden="true" />
              <span className="text-stone-300">Visitors:</span>
              <span className="font-mono-tabular font-semibold text-stone-50">{formattedVisitors}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Bar: Minimal Corner Placard + Compact Utility Controls */}
      <div className="flex items-start justify-between gap-2 p-4 md:p-5">
        {/* Top-Left Current Zone & Elevation Readout */}
        <div
          data-testid="zone-readout"
          className="max-w-[calc(100vw-164px)] bg-[rgba(16,22,28,0.82)] border border-white/12 rounded-lg px-3.5 py-2 text-stone-100 shadow-lg"
        >
          <div className="flex items-center gap-2 text-sm font-medium min-w-0">
            <Compass className="w-4 h-4 text-[#e8b85a] shrink-0" />
            <span className="truncate">{zoneLabel}</span>
          </div>
          <div className="text-[11px] text-stone-300 font-mono-tabular mt-0.5 truncate">
            Elevation {elevation >= 0 ? '+' : ''}
            {elevation.toFixed(1)}m · {pointerLocked ? 'Mouse Locked (Esc to release)' : 'Drag or Click to Look'}
          </div>
        </div>

        {/* Top-Right Compact Action Icons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label={ektaraEnabled ? 'Mute Ektara folk drone' : 'Play Ektara folk drone'}
            title={ektaraEnabled ? 'Ektara Ambience On' : 'Ektara Ambience Off'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleEktara();
            }}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              ektaraEnabled
                ? 'bg-[rgba(224,82,72,0.88)] border-white/20 text-white'
                : 'bg-[rgba(16,22,28,0.82)] border-white/12 text-stone-300 hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={audioEnabled ? 'Mute all audio [M]' : 'Unmute all audio [M]'}
            title="Toggle Audio (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleAudio();
            }}
            className="w-10 h-10 rounded-lg bg-[rgba(16,22,28,0.82)] hover:bg-[rgba(26,34,42,0.92)] border border-white/12 text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone-400" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause exploration [P]"
            title="Pause (P / Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 rounded-lg bg-[rgba(16,22,28,0.82)] hover:bg-[rgba(26,34,42,0.92)] border border-white/12 text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subtle Center Reticle in Playing Mode */}
      {mode === 'playing' && (
        <div
          aria-hidden="true"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/75 bg-black/25 pointer-events-none"
        />
      )}

      {/* Bottom HUD Row: Non-overlapping ASDW Controller + Collapsible Explore/Time Dock */}
      {mode === 'playing' && (
        <div className="fixed bottom-3 inset-x-3 md:inset-x-5 flex flex-col md:flex-row items-center md:items-end justify-between gap-2.5 pointer-events-none">
          {/* Interactive On-Screen ASDW Walk Controller */}
          <div
            data-testid="asdw-controller"
            className="pointer-events-auto bg-[rgba(16,22,28,0.88)] border border-white/12 rounded-xl p-2.5 shadow-2xl flex items-center gap-2.5 shrink-0"
          >
            {/* Classic T-Layout W / A S D Cluster */}
            <div className="grid grid-cols-3 gap-1">
              <div aria-hidden="true" />
              <button
                type="button"
                tabIndex={-1}
                aria-label="Walk forward (W)"
                aria-pressed={isPressed('KeyW', 'ArrowUp')}
                {...makeHoldHandlers('KeyW')}
                className={`w-9 h-9 rounded-md border font-mono-tabular text-xs font-bold flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                  isPressed('KeyW', 'ArrowUp')
                    ? 'bg-[#e05248] border-[#ff9b93] text-white'
                    : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                }`}
              >
                W
              </button>
              <div aria-hidden="true" />

              <button
                type="button"
                tabIndex={-1}
                aria-label="Walk left (A)"
                aria-pressed={isPressed('KeyA')}
                {...makeHoldHandlers('KeyA')}
                className={`w-9 h-9 rounded-md border font-mono-tabular text-xs font-bold flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                  isPressed('KeyA')
                    ? 'bg-[#e05248] border-[#ff9b93] text-white'
                    : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                }`}
              >
                A
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Walk backward (S)"
                aria-pressed={isPressed('KeyS', 'ArrowDown')}
                {...makeHoldHandlers('KeyS')}
                className={`w-9 h-9 rounded-md border font-mono-tabular text-xs font-bold flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                  isPressed('KeyS', 'ArrowDown')
                    ? 'bg-[#e05248] border-[#ff9b93] text-white'
                    : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                }`}
              >
                S
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Walk right (D)"
                aria-pressed={isPressed('KeyD')}
                {...makeHoldHandlers('KeyD')}
                className={`w-9 h-9 rounded-md border font-mono-tabular text-xs font-bold flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                  isPressed('KeyD')
                    ? 'bg-[#e05248] border-[#ff9b93] text-white'
                    : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                }`}
              >
                D
              </button>
            </div>

            {/* Look Turn + Sprint + Jump Mini Actions */}
            <div className="flex flex-col gap-1 border-l border-white/12 pl-2.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Turn camera left (Q)"
                  aria-pressed={isPressed('KeyQ', 'ArrowLeft')}
                  {...makeHoldHandlers('KeyQ')}
                  title="Turn Left (Q / Left Arrow)"
                  className={`w-9 h-9 rounded-md border flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                    isPressed('KeyQ', 'ArrowLeft')
                      ? 'bg-[#e05248] border-[#ff9b93] text-white'
                      : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Turn camera right (E)"
                  aria-pressed={isPressed('KeyE', 'ArrowRight')}
                  {...makeHoldHandlers('KeyE')}
                  title="Turn Right (E / Right Arrow)"
                  className={`w-9 h-9 rounded-md border flex items-center justify-center transition-colors select-none touch-none cursor-pointer ${
                    isPressed('KeyE', 'ArrowRight')
                      ? 'bg-[#e05248] border-[#ff9b93] text-white'
                      : 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-100'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Toggle sprint (Shift)"
                  aria-pressed={sprintLocked || isPressed('ShiftLeft')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleSprint();
                  }}
                  className={`px-2 h-9 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    sprintLocked || isPressed('ShiftLeft')
                      ? 'bg-[#e05248] border-[#ff9b93] text-white'
                      : 'bg-white/8 hover:bg-white/16 border-white/15 text-stone-200'
                  }`}
                >
                  Run
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Jump (Space)"
                  aria-pressed={isPressed('Space')}
                  {...makeHoldHandlers('Space')}
                  className={`px-2 h-9 rounded-md border text-[11px] font-medium transition-colors select-none touch-none cursor-pointer ${
                    isPressed('Space')
                      ? 'bg-[#e05248] border-[#ff9b93] text-white'
                      : 'bg-white/8 hover:bg-white/16 border-white/15 text-stone-200'
                  }`}
                >
                  Jump
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible Unified Landmark & Lighting Dock */}
          <div
            className={`max-w-[min(780px,100%)] flex flex-col items-center md:items-end transition-transform duration-200 ${
              dockCollapsed ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
            }`}
          >
            <div className="flex items-center justify-end gap-2">
              {visitorBadge}
              <button
                type="button"
                tabIndex={-1}
                aria-expanded={!dockCollapsed}
                aria-label={dockCollapsed ? 'Show controls dock [H]' : 'Hide controls dock [H]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleDock();
                }}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-[rgba(16,22,28,0.86)] border border-b-0 border-white/12 text-[11px] font-medium text-stone-200 hover:text-white cursor-pointer"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{dockCollapsed ? 'Show Places (H)' : 'Hide Places (H)'}</span>
              </button>
            </div>

            <div className="pointer-events-auto w-full bg-[rgba(16,22,28,0.88)] border border-white/12 rounded-xl px-3.5 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2.5">
              {/* Quick Landmark Jump Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-stone-400 mr-1 whitespace-nowrap">Explore:</span>
                {LANDMARKS.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectLandmark(lm.id);
                    }}
                    className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white/8 hover:bg-white/16 text-stone-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {lm.label}
                  </button>
                ))}
              </div>

              {/* Divider */}
              <div className="hidden xl:block h-5 w-px bg-white/12" aria-hidden="true" />

              {/* Time of Day Lighting Presets */}
              <div className="flex items-center gap-1 bg-black/25 p-1 rounded-lg">
                {(
                  [
                    { id: 'morning', label: 'Morning', Icon: Sun },
                    { id: 'golden', label: 'Golden Hour', Icon: Sunset },
                    { id: 'twilight', label: 'Twilight', Icon: Moon },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectTimeOfDay(id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      timeOfDay === id
                        ? 'bg-[#e05248] text-white'
                        : 'text-stone-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {mode === 'paused' && (
        <div className="fixed inset-0 z-20 pointer-events-auto bg-black/55 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="w-full max-w-sm bg-[#141b22] border border-white/14 rounded-xl p-6 text-stone-100 shadow-2xl"
          >
            <h2 id="pause-title" className="font-display text-2xl font-semibold mb-1.5">
              Exploration Paused
            </h2>
            <p className="text-xs text-stone-300 mb-5">
              Currently at {zoneLabel} ({elevation >= 0 ? '+' : ''}
              {elevation.toFixed(1)}m)
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#e05248] hover:bg-[#cf443a] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Walk</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectLandmark('plaza');
                  onResume();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/16 text-stone-100 text-sm font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset to Stage Plaza</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnToTitle();
                }}
                className="w-full px-4 py-2.5 rounded-lg border border-white/12 hover:bg-white/8 text-stone-300 hover:text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Return to Overview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
