/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { WorldHUD } from './components/WorldHUD';
import { LalonMonchoScene, type WorldMode } from './world/LalonMonchoScene';
import type { TimeOfDay } from './world/terrainMath';
import { fetchVisitorCount, type VisitorCountStatus } from './utils/visitorCounter';

function getInitialMode(): WorldMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LalonMonchoScene | null>(null);

  const [mode, setMode] = useState<WorldMode>(getInitialMode);
  const [zoneLabel, setZoneLabel] = useState('Mukto Moncho Plaza');
  const [elevation, setElevation] = useState(0);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [ektaraEnabled, setEktaraEnabled] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [activeKeys, setActiveKeys] = useState<string[]>([]);
  const [sprintLocked, setSprintLocked] = useState(false);
  const [visitorCount, setVisitorCount] = useState<number | null>(null);
  const [visitorStatus, setVisitorStatus] = useState<VisitorCountStatus>('loading');

  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Keep document.body.dataset.state synced with active game state
  useEffect(() => {
    document.body.dataset.state = mode;
    if (mode !== 'playing') {
      setSprintLocked(false);
    }
  }, [mode]);

  // Fetch real visitor count once per session (no database)
  useEffect(() => {
    let active = true;
    fetchVisitorCount().then((result) => {
      if (!active) return;
      setVisitorCount(result.count);
      setVisitorStatus(result.status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Mount Three.js WebGL scene exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const world = new LalonMonchoScene(container, {
      onZoneChange: (zone, elev) => {
        setZoneLabel(zone);
        setElevation(elev);
      },
      onPointerLockChange: (locked) => {
        setPointerLocked(locked);
      },
      onPauseRequest: () => {
        setMode('paused');
      },
      onActiveKeysChange: (codes) => {
        setActiveKeys(codes);
      },
    });

    sceneRef.current = world;
    world.setMode(modeRef.current);

    return () => {
      world.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync mode transitions into the running 3D engine
  useEffect(() => {
    sceneRef.current?.setMode(mode);
  }, [mode]);

  const handleStart = useCallback(() => {
    sceneRef.current?.audio.unlock();
    setMode('playing');
  }, []);

  const handlePause = useCallback(() => {
    setMode('paused');
  }, []);

  const handleResume = useCallback(() => {
    setMode('playing');
  }, []);

  const handleReturnToTitle = useCallback(() => {
    sceneRef.current?.resetToLandmark('plaza');
    setMode('title');
  }, []);

  const handleSelectLandmark = useCallback((id: string) => {
    sceneRef.current?.resetToLandmark(id);
  }, []);

  const handleSelectTimeOfDay = useCallback((tod: TimeOfDay) => {
    setTimeOfDay(tod);
    sceneRef.current?.setTimeOfDay(tod);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      sceneRef.current?.audio.unlock();
      sceneRef.current?.audio.setEnabled(next);
      return next;
    });
  }, []);

  const handleToggleEktara = useCallback(() => {
    setEktaraEnabled((prev) => {
      const next = !prev;
      sceneRef.current?.audio.unlock();
      sceneRef.current?.audio.setEktaraEnabled(next);
      return next;
    });
  }, []);

  const handleToggleDock = useCallback(() => {
    setDockCollapsed((prev) => !prev);
  }, []);

  const handleVirtualControl = useCallback((code: string, active: boolean) => {
    sceneRef.current?.setVirtualControl(code, active);
  }, []);

  const handleToggleSprint = useCallback(() => {
    setSprintLocked((prev) => {
      const next = !prev;
      sceneRef.current?.setVirtualControl('ShiftLeft', next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts (Enter/Space on Title, M audio, H hide dock, Esc/P unpause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modeRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
        return;
      }
      if (modeRef.current === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        handleResume();
        return;
      }
      if (modeRef.current === 'playing') {
        if (e.code === 'KeyM') {
          handleToggleAudio();
        } else if (e.code === 'KeyH') {
          handleToggleDock();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResume, handleStart, handleToggleAudio, handleToggleDock]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#10161c] select-none">
      {/* Isolated WebGL canvas container (never re-rendered on HUD state updates) */}
      <div ref={mountRef} className="w-full h-full" />

      <WorldHUD
        mode={mode}
        zoneLabel={zoneLabel}
        elevation={elevation}
        timeOfDay={timeOfDay}
        audioEnabled={audioEnabled}
        ektaraEnabled={ektaraEnabled}
        dockCollapsed={dockCollapsed}
        pointerLocked={pointerLocked}
        activeKeys={activeKeys}
        sprintLocked={sprintLocked}
        visitorCount={visitorCount}
        visitorStatus={visitorStatus}
        onStart={handleStart}
        onPause={handlePause}
        onResume={handleResume}
        onReturnToTitle={handleReturnToTitle}
        onSelectLandmark={handleSelectLandmark}
        onSelectTimeOfDay={handleSelectTimeOfDay}
        onToggleAudio={handleToggleAudio}
        onToggleEktara={handleToggleEktara}
        onToggleDock={handleToggleDock}
        onVirtualControl={handleVirtualControl}
        onToggleSprint={handleToggleSprint}
      />
    </main>
  );
}
