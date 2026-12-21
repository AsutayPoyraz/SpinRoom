/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterEditorOverlay } from './components/CharacterEditorOverlay';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { MatchHudOverlay } from './components/MatchHudOverlay';
import { SettingsModal } from './components/SettingsModal';
import {
  DEFAULT_CHARACTER,
  OPPONENTS,
  loadCharacterData,
  loadGameSettings,
  saveCharacterData,
  saveGameSettings,
} from './game/data';
import { TableTennisEngine } from './game/engine';
import type {
  CharacterData,
  GameSettings,
  MatchHudSnapshot,
  OpponentProfile,
  ScreenMode,
} from './game/types';

const INITIAL_HUD: MatchHudSnapshot = {
  oyuncu_skor: 0,
  rakip_skor: 0,
  hedef_skor: 11,
  servis_kimde: 'player',
  faz: 'servis',
  kazanan: null,
  ralli_sayisi: 0,
  en_uzun_ralli: 0,
  sure_saniye: 0,
  altyazi: null,
  son_puan_kazanan: null,
  puan_mesaji: '',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TableTennisEngine | null>(null);

  const [mode, setMode] = useState<ScreenMode>('title');
  const [selectedOpponent, setSelectedOpponent] = useState<OpponentProfile>(OPPONENTS[1]); // Deniz default
  const [targetScore, setTargetScore] = useState<number>(11);
  const [character, setCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [draftCharacter, setDraftCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [hud, setHud] = useState<MatchHudSnapshot>(INITIAL_HUD);

  const modeRef = useRef<ScreenMode>(mode);
  const draftRef = useRef<CharacterData>(draftCharacter);
  const savedCharRef = useRef<CharacterData>(character);
  modeRef.current = mode;
  draftRef.current = draftCharacter;
  savedCharRef.current = character;

  // Keep body data-state in sync for clean game shell semantics & automated inspection
  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initChar = loadCharacterData();
    const initSettings = loadGameSettings();
    const engine = new TableTennisEngine(container, OPPONENTS[1], initChar, initSettings, {
      onHudUpdate: (snap) => {
        setHud(snap);
        if (snap.faz === 'bitti' && modeRef.current === 'playing') {
          setMode('gameover');
        }
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump directly into the match
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setMode('playing');
      setMode('playing');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectOpponent = useCallback((opp: OpponentProfile) => {
    setSelectedOpponent(opp);
    engineRef.current?.setOpponent(opp);
  }, []);

  const handleTargetScore = useCallback((score: number) => {
    setTargetScore(score);
    engineRef.current?.setTargetScore(score);
  }, []);

  const handleStartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    engineRef.current?.setTargetScore(targetScore);
    engineRef.current?.setOpponent(selectedOpponent);
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [selectedOpponent, targetScore]);

  const handleOpenEditor = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setDraftCharacter(savedCharRef.current);
    engineRef.current?.setCharacterData(savedCharRef.current);
    engineRef.current?.setMode('editor');
    setMode('editor');
  }, []);

  const handleDraftChange = useCallback((next: CharacterData) => {
    setDraftCharacter(next);
    engineRef.current?.setCharacterData(next);
  }, []);

  const handleResetCharacter = useCallback(() => {
    const fresh = { ...DEFAULT_CHARACTER };
    setDraftCharacter(fresh);
    engineRef.current?.setCharacterData(fresh);
  }, []);

  const handleSaveCharacterAndReturn = useCallback(() => {
    const next = { ...draftRef.current };
    setCharacter(next);
    saveCharacterData(next);
    engineRef.current?.setCharacterData(next);
    engineRef.current?.setMode('title');
    setMode('title');
  }, []);

  const handleCancelEditorReturn = useCallback(() => {
    const restored = { ...savedCharRef.current };
    setDraftCharacter(restored);
    engineRef.current?.setCharacterData(restored);
    engineRef.current?.setMode('title');
    setMode('title');
  }, []);

  const handleTogglePause = useCallback(() => {
    if (modeRef.current === 'playing') {
      engineRef.current?.setMode('paused');
      setMode('paused');
    } else if (modeRef.current === 'paused') {
      engineRef.current?.setMode('playing');
      setMode('playing');
    }
  }, []);

  const handleRestartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.resetMatch();
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, []);

  const handleReturnMenu = useCallback(() => {
    setSettingsOpen(false);
    engineRef.current?.setMode('title');
    setMode('title');
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveGameSettings(next);
    engineRef.current?.setSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, ses_acik: !prev.ses_acik };
      saveGameSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const handleServeNow = useCallback(() => {
    engineRef.current?.triggerPlayerAction();
  }, []);

  const handleRotateEditor = useCallback((deltaRad: number) => {
    engineRef.current?.rotateEditorCharacter(deltaRad);
  }, []);

  // Global keyboard shortcuts matching all 4 screens
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.code === 'Escape') {
          (document.activeElement as HTMLElement).blur();
        }
        return;
      }

      if (settingsOpen) {
        if (e.code === 'Escape') setSettingsOpen(false);
        return;
      }

      const cur = modeRef.current;
      if (cur === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartMatch();
        }
      } else if (cur === 'playing' || cur === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handleTogglePause();
        }
      } else if (cur === 'editor') {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleCancelEditorReturn();
        } else if (e.code === 'Enter') {
          e.preventDefault();
          handleSaveCharacterAndReturn();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    settingsOpen,
    handleStartMatch,
    handleTogglePause,
    handleCancelEditorReturn,
    handleSaveCharacterAndReturn,
  ]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#b7aba0]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 w-full h-full"
      />

      {/* Screen Overlays */}
      {mode === 'title' && (
        <MainMenuOverlay
          selectedOpponent={selectedOpponent}
          targetScore={targetScore}
          onSelectOpponent={handleSelectOpponent}
          onChangeTargetScore={handleTargetScore}
          onStartMatch={handleStartMatch}
          onOpenEditor={handleOpenEditor}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {(mode === 'playing' || mode === 'paused' || mode === 'gameover') && (
        <MatchHudOverlay
          mode={mode}
          opponent={selectedOpponent}
          hud={hud}
          muted={!settings.ses_acik}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestartMatch}
          onReturnMenu={handleReturnMenu}
          onServeNow={handleServeNow}
        />
      )}

      {mode === 'editor' && (
        <CharacterEditorOverlay
          data={draftCharacter}
          onChange={handleDraftChange}
          onReset={handleResetCharacter}
          onSaveAndReturn={handleSaveCharacterAndReturn}
          onCancelReturn={handleCancelEditorReturn}
          onRotate={handleRotateEditor}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
