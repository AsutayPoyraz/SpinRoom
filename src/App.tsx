/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { MatchHudOverlay } from './components/MatchHudOverlay';
import { FreeRoamHudOverlay } from './components/FreeRoamHudOverlay';
import type { InteractableId, InteractablePoint } from './game/colliders';

const CharacterEditorOverlay = lazy(() =>
  import('./components/CharacterEditorOverlay').then((m) => ({
    default: m.CharacterEditorOverlay,
  })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({
    default: m.SettingsModal,
  })),
);
const ArenaShopOverlay = lazy(() =>
  import('./components/ArenaShopOverlay').then((m) => ({
    default: m.ArenaShopOverlay,
  })),
);
const OnlineLobbyOverlay = lazy(() =>
  import('./components/OnlineLobbyOverlay').then((m) => ({
    default: m.OnlineLobbyOverlay,
  })),
);
import { SpinRoomNetClient } from './game/networkClient';
import type { NetRole, NetRoomState, NetRoomSummary } from './game/networkTypes';
import {
  DEFAULT_CHARACTER,
  OPPONENTS,
  loadCharacterData,
  loadGameSettings,
  saveCharacterData,
  saveGameSettings,
} from './game/data';
import type { VoiceOptionInfo } from './game/audio';
import { TableTennisEngine } from './game/engine';
import { loadProfile, recordTournamentTrophy, type Profile } from './game/profile';
import { loadEconomy } from './game/economy';
import {
  loadArenaState,
  purchaseArena,
  selectArena,
  type ArenaStorageState,
} from './game/arenas';
import {
  applyTournamentResult,
  loadTournament,
  nextRound,
  saveTournament,
  tournamentStep,
  type TournamentProgress,
} from './game/tournament';
import {
  isAccessoryUnlocked,
  isRubberUnlocked,
  isShirtColorUnlocked,
} from './game/equipment';
import { AssetWarning } from './components/AssetWarning';
import { IntroCutsceneOverlay } from './components/IntroCutsceneOverlay';
import { hasSeenIntro, markIntroSeen } from './game/storageDb';
import type {
  ArenaId,
  CharacterData,
  CharacterKey,
  CustomSfxKey,
  CustomVoiceMeta,
  GameSettings,
  MatchFormat,
  MatchHudSnapshot,
  OpponentProfile,
  ScreenMode,
} from './game/types';

const INITIAL_HUD: MatchHudSnapshot = {
  oyuncu_skor: 0,
  rakip_skor: 0,
  hedef_skor: 11,
  oyuncu_set: 0,
  rakip_set: 0,
  mac_formati: 'single',
  hedef_set: 1,
  servis_kimde: 'player',
  faz: 'servis',
  kazanan: null,
  ralli_sayisi: 0,
  toplam_ralli: 0,
  en_uzun_ralli: 0,
  sure_saniye: 0,
  altyazi: null,
  son_puan_kazanan: null,
  puan_mesaji: '',
  set_mesaji: '',
  let_tekrar: false,
  vurus_geri_bildirimi: null,
};

const EMPTY_GLB_NAMES: Record<CharacterKey, string> = { can: '', deniz: '', kerem: '', player: '' };
const EMPTY_SFX_NAMES: Record<CustomSfxKey, string> = {
  table_hit: '',
  paddle_hit: '',
  net_hit: '',
  floor_bounce: '',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TableTennisEngine | null>(null);

  const [mode, setMode] = useState<ScreenMode>('title');
  const [cutsceneMode, setCutsceneMode] = useState<'none' | 'intro' | 'post_select'>(() =>
    !hasSeenIntro() && new URLSearchParams(window.location.search).get('autostart') !== '1'
      ? 'intro'
      : 'none',
  );
  const intro = cutsceneMode !== 'none';
  const [round, setRound] = useState<number | null>(null); // null: turnuva yok
  const [tournamentProgress, setTournamentProgress] = useState<TournamentProgress>(() =>
    loadTournament(OPPONENTS.length),
  );
  const [profile, setProfile] = useState<Profile>(() => loadProfile());
  const recordedTournamentRef = useRef<boolean>(false);
  const finishIntro = useCallback(() => {
    markIntroSeen();
    engineRef.current?.endIntro();
    setCutsceneMode('none');
  }, []);
  const finishPostSelect = useCallback(() => {
    setCutsceneMode((prev) => (prev === 'post_select' ? 'none' : prev));
    engineRef.current?.skipPostSelectCutscene();
    setMode('playing');
  }, []);
  const [selectedOpponent, setSelectedOpponent] = useState<OpponentProfile>(OPPONENTS[1]); // Deniz default
  const [targetScore, setTargetScore] = useState<number>(11);
  const [character, setCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [draftCharacter, setDraftCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [shopOpen, setShopOpen] = useState<boolean>(false);
  const [coins, setCoins] = useState<number>(() => loadEconomy().coins);
  const [arenaState, setArenaState] = useState<ArenaStorageState>(() => loadArenaState());
  const [freeRoamNearest, setFreeRoamNearest] = useState<InteractablePoint | null>(null);
  const [freeRoamLocked, setFreeRoamLocked] = useState<boolean>(false);
  const [onlineOpen, setOnlineOpen] = useState<boolean>(false);
  const [netConnected, setNetConnected] = useState<boolean>(false);
  const [netRtt, setNetRtt] = useState<number | null>(null);
  const [netName, setNetName] = useState<string>('Oyuncu');
  const [netRooms, setNetRooms] = useState<NetRoomSummary[]>([]);
  const [netRoom, setNetRoom] = useState<NetRoomState | null>(null);
  const [netRole, setNetRole] = useState<NetRole | null>(null);
  const [netError, setNetError] = useState<string | null>(null);
  const [onlineActive, setOnlineActive] = useState<boolean>(false);
  const netClientRef = useRef<SpinRoomNetClient | null>(null);
  const [hud, setHud] = useState<MatchHudSnapshot>(INITIAL_HUD);
  const [availableVoices, setAvailableVoices] = useState<VoiceOptionInfo[]>([]);
  const [glbNames, setGlbNames] = useState<Record<CharacterKey, string>>(EMPTY_GLB_NAMES);
  const [voiceClips, setVoiceClips] = useState<Record<'can' | 'deniz' | 'kerem', CustomVoiceMeta[]>>({
    can: [],
    deniz: [],
    kerem: [],
  });
  const [customSfxNames, setCustomSfxNames] = useState<Record<CustomSfxKey, string>>(EMPTY_SFX_NAMES);

  const syncEngineAssets = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    setGlbNames(eng.getGlbNames());
    setVoiceClips({
      can: eng.getVoiceClipsMeta('can'),
      deniz: eng.getVoiceClipsMeta('deniz'),
      kerem: eng.getVoiceClipsMeta('kerem'),
    });
    setCustomSfxNames(eng.getCustomSfxNames());
  }, []);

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
          setProfile(loadProfile());
          setCoins(loadEconomy().coins);
          setMode('gameover');
        }
      },
      onPostSelectDone: () => {
        setCutsceneMode((prev) => (prev === 'post_select' ? 'none' : prev));
        setMode('playing');
      },
      onFreeRoamUpdate: (nearest, pointerLocked) => {
        setFreeRoamNearest(nearest);
        setFreeRoamLocked(pointerLocked);
      },
      onFreeRoamInteract: (id) => {
        handleFreeRoamInteractRef.current(id);
      },
    });
    engineRef.current = engine;

    const unsubVoices = engine.subscribeVoices((list) => {
      setAvailableVoices(list);
    });
    const unsubAssets = engine.subscribeAssetChanges(() => {
      syncEngineAssets();
    });
    syncEngineAssets();

    // Support ?autostart=1 to jump directly into the match
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setMode('playing');
      setMode('playing');
    }

    return () => {
      unsubVoices();
      unsubAssets();
      engine.dispose();
      engineRef.current = null;
    };
  }, [syncEngineAssets]);

  const handleSelectOpponent = useCallback((opp: OpponentProfile) => {
    setSelectedOpponent(opp);
    engineRef.current?.setOpponent(opp);
  }, []);

  const handleTargetScore = useCallback((score: number) => {
    setTargetScore(score);
    engineRef.current?.setTargetScore(score);
  }, []);

  const handleChangeMatchFormat = useCallback((format: MatchFormat) => {
    setSettings((prev) => {
      const next = { ...prev, mac_formati: format };
      saveGameSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const ensureNetClient = useCallback((): SpinRoomNetClient => {
    if (netClientRef.current) return netClientRef.current;
    const client = new SpinRoomNetClient();
    client.setHandlers({
      onConnectionChange: (conn) => setNetConnected(conn),
      onPing: (rtt) => setNetRtt(rtt),
      onRoomList: (list) => setNetRooms(list),
      onRoomJoined: (room, role) => {
        setNetError(null);
        setNetRoom(room);
        setNetRole(role);
      },
      onRoomUpdate: (room) => {
        setNetRoom(room);
      },
      onRoomLeft: () => {
        setNetRoom(null);
        setNetRole(null);
        setOnlineActive(false);
        engineRef.current?.setOnlineSession(null, null);
      },
      onPeerLeft: (name) => {
        setNetError(`${name} odadan ayrıldı.`);
        setOnlineActive(false);
        engineRef.current?.setOnlineSession(null, null);
        if (modeRef.current === 'playing' || modeRef.current === 'gameover') {
          engineRef.current?.setMode('title');
          setMode('title');
          setOnlineOpen(true);
        }
      },
      onMatchStart: (room) => {
        setNetError(null);
        setNetRoom(room);
        setOnlineOpen(false);
        setSettingsOpen(false);
        setShopOpen(false);
        setCutsceneMode('none');
        setRound(null);
        recordedTournamentRef.current = false;
        const myRole = client.role;
        setNetRole(myRole);
        setOnlineActive(true);
        setTargetScore(room.targetScore);
        engineRef.current?.unlockAudio();
        engineRef.current?.setTargetScore(room.targetScore);
        engineRef.current?.setOnlineSession(myRole, client);
        engineRef.current?.setMode('playing');
        setMode('playing');
      },
      onRemotePaddle: (_from, payload) => {
        engineRef.current?.applyRemotePaddle(payload);
      },
      onSnapshot: (snap) => {
        engineRef.current?.applyNetworkSnapshot(snap);
      },
      onRemoteAction: (_from, action) => {
        engineRef.current?.applyRemoteAction(action);
      },
      onError: (msg) => setNetError(msg),
    });
    netClientRef.current = client;
    return client;
  }, []);

  useEffect(() => {
    return () => {
      netClientRef.current?.disconnect();
      netClientRef.current = null;
    };
  }, []);

  const handleOpenOnline = useCallback(() => {
    setSettingsOpen(false);
    setShopOpen(false);
    setNetError(null);
    const client = ensureNetClient();
    client.connect();
    client.requestRoomList();
    setOnlineOpen(true);
  }, [ensureNetClient]);

  const handleStartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setRound(null);
    setOnlineActive(false);
    engineRef.current?.setOnlineSession(null, null);
    recordedTournamentRef.current = false;
    engineRef.current?.unlockAudio();
    engineRef.current?.setTargetScore(targetScore);
    engineRef.current?.setOpponent(selectedOpponent);
    if (engineRef.current?.startPostSelectCutscene()) {
      setCutsceneMode('post_select');
      return;
    }
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [selectedOpponent, targetScore]);

  const handleOpenEditor = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setProfile(loadProfile());
    setDraftCharacter(savedCharRef.current);
    engineRef.current?.setCharacterData(savedCharRef.current);
    engineRef.current?.setMode('editor');
    setMode('editor');
  }, []);

  const handleOpenFreeRoam = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setShopOpen(false);
    setCutsceneMode('none');
    engineRef.current?.unlockAudio();
    engineRef.current?.setMode('freeroam');
    setMode('freeroam');
  }, []);

  const handleFreeRoamInteract = useCallback(
    (id: InteractableId) => {
      if (id === 'table') {
        handleStartMatch();
      } else if (id === 'wardrobe' || id === 'sideboard') {
        handleOpenEditor();
      } else if (id === 'arena_board') {
        setCoins(loadEconomy().coins);
        setArenaState(loadArenaState());
        setShopOpen(true);
      } else if (id === 'sofa') {
        engineRef.current?.setMode('title');
        setMode('title');
      }
    },
    [handleStartMatch, handleOpenEditor],
  );
  const handleFreeRoamInteractRef = useRef(handleFreeRoamInteract);
  handleFreeRoamInteractRef.current = handleFreeRoamInteract;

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
    const currentProfile = loadProfile();
    const rawNext = { ...draftRef.current };
    const next: CharacterData = {
      ...rawNext,
      lastik_stili: isRubberUnlocked(rawNext.lastik_stili ?? 0, currentProfile)
        ? (rawNext.lastik_stili ?? 0)
        : 0,
      aksesuar_stili: isAccessoryUnlocked(rawNext.aksesuar_stili, currentProfile)
        ? rawNext.aksesuar_stili
        : DEFAULT_CHARACTER.aksesuar_stili,
      kiyafet_rengi: isShirtColorUnlocked(rawNext.kiyafet_rengi, currentProfile)
        ? rawNext.kiyafet_rengi
        : DEFAULT_CHARACTER.kiyafet_rengi,
    };
    setCharacter(next);
    setDraftCharacter(next);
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
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (modeRef.current === 'playing') {
      engineRef.current?.setMode('paused');
      setMode('paused');
    } else if (modeRef.current === 'paused') {
      engineRef.current?.setMode('playing');
      setMode('playing');
    }
  }, []);

  const startRound = useCallback((r: number) => {
    const safeRound = Math.max(0, Math.min(OPPONENTS.length - 1, r));
    const opp = OPPONENTS[safeRound];
    recordedTournamentRef.current = false;
    setRound(safeRound);
    setTournamentProgress((prev) => {
      const next: TournamentProgress = { ...prev, currentRound: safeRound, inProgress: true };
      saveTournament(next);
      return next;
    });
    handleSelectOpponent(opp);
    engineRef.current?.unlockAudio();
    engineRef.current?.setTargetScore(targetScore);
    engineRef.current?.resetMatch(false);
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [handleSelectOpponent, targetScore]);

  const handleStartTournament = useCallback(() => {
    const startIdx = tournamentProgress.inProgress ? tournamentProgress.currentRound : 0;
    startRound(startIdx);
  }, [tournamentProgress, startRound]);

  const step = round !== null && hud.kazanan
    ? tournamentStep(round, OPPONENTS.length, hud.kazanan === 'player')
    : null;

  useEffect(() => {
    if (round === null || hud.faz !== 'bitti' || !hud.kazanan || recordedTournamentRef.current) {
      return;
    }
    recordedTournamentRef.current = true;
    const won = hud.kazanan === 'player';
    setTournamentProgress((prev) => {
      const res = applyTournamentResult(prev, round, OPPONENTS.length, won);
      saveTournament(res.state);
      if (res.step === 'champion') {
        recordTournamentTrophy();
        setProfile(loadProfile());
      }
      return res.state;
    });
  }, [round, hud.faz, hud.kazanan]);

  const handleRestartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (round !== null && step) {
      startRound(nextRound(round, step));
      return;
    }
    if (onlineActive) {
      if (netRole === 'host') {
        netClientRef.current?.sendRematch();
      }
      return;
    }
    recordedTournamentRef.current = false;
    engineRef.current?.resetMatch(true);
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [round, step, startRound, onlineActive, netRole]);

  const handleReturnMenu = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setShopOpen(false);
    setOnlineOpen(false);
    if (onlineActive) {
      netClientRef.current?.leaveRoom();
      engineRef.current?.setOnlineSession(null, null);
      setOnlineActive(false);
    }
    setRound(null);
    setProfile(loadProfile());
    setCoins(loadEconomy().coins);
    setArenaState(loadArenaState());
    setTournamentProgress(loadTournament(OPPONENTS.length));
    engineRef.current?.setMode('title');
    setMode('title');
  }, [onlineActive]);

  const handlePurchaseArena = useCallback((id: ArenaId) => {
    const res = purchaseArena(id);
    setCoins(res.coins);
    setArenaState(res.arenaState);
    if (res.ok) {
      engineRef.current?.setArena(id);
    }
    return { ok: res.ok, reason: res.reason };
  }, []);

  const handleSelectArena = useCallback((id: ArenaId) => {
    const next = selectArena(id);
    setArenaState(next);
    engineRef.current?.setArena(next.selected);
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

      if (onlineOpen) {
        if (e.code === 'Escape') setOnlineOpen(false);
        return;
      }

      if (shopOpen) {
        if (e.code === 'Escape') setShopOpen(false);
        return;
      }

      if (settingsOpen) {
        if (e.code === 'Escape') setSettingsOpen(false);
        return;
      }

      const cur = modeRef.current;
      if (cur === 'title') {
        // Hikaye kendi tuşlarını yönetir; odaktaki buton kendi Enter/Space'ini alır
        if (intro || e.repeat || (e.target as HTMLElement | null)?.closest('button')) return;
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartMatch();
        }
      } else if (cur === 'playing' || cur === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handleTogglePause();
        }
      } else if (cur === 'freeroam') {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleReturnMenu();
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
  }, [intro,
    onlineOpen,
    shopOpen,
    settingsOpen,
    handleStartMatch,
    handleTogglePause,
    handleCancelEditorReturn,
    handleSaveCharacterAndReturn,
    handleReturnMenu,
  ]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#b7aba0]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 w-full h-full touch-none"
      />

      <AssetWarning />

      {/* Screen Overlays */}
      {mode === 'title' && (
        cutsceneMode !== 'none' ? (
        <IntroCutsceneOverlay
          mode={cutsceneMode}
          onStart={() => { engineRef.current?.unlockAudio(); engineRef.current?.startIntro(); }}
          onCue={(c) => engineRef.current?.playCue(c)}
          onFinish={cutsceneMode === 'post_select' ? finishPostSelect : finishIntro}
        />
        ) : (
        <MainMenuOverlay
          selectedOpponent={selectedOpponent}
          targetScore={targetScore}
          matchFormat={settings.mac_formati}
          tournamentProgress={tournamentProgress}
          profile={profile}
          coins={coins}
          onSelectOpponent={handleSelectOpponent}
          onChangeTargetScore={handleTargetScore}
          onChangeMatchFormat={handleChangeMatchFormat}
          onStartMatch={handleStartMatch}
          onOpenEditor={handleOpenEditor}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShop={() => {
            setCoins(loadEconomy().coins);
            setArenaState(loadArenaState());
            setShopOpen(true);
          }}
          onOpenFreeRoam={handleOpenFreeRoam}
          onOpenOnline={handleOpenOnline}
          onReplayIntro={() => {
            engineRef.current?.prepareIntro();
            setCutsceneMode('intro');
          }}
          onStartTournament={handleStartTournament}
        />
        )      )}

      {mode === 'freeroam' && !shopOpen && (
        <FreeRoamHudOverlay
          nearest={freeRoamNearest}
          pointerLocked={freeRoamLocked}
          onInteract={() => engineRef.current?.triggerFreeRoamInteract()}
          onExit={handleReturnMenu}
          onVirtualMove={(fwd, str) => engineRef.current?.setFreeRoamVirtualMove(fwd, str)}
        />
      )}

      {(mode === 'playing' || mode === 'paused' || mode === 'gameover') && (
        <MatchHudOverlay
          mode={mode}
          opponent={selectedOpponent}
          characterData={character}
          settings={settings}
          hud={hud}
          matchStats={mode === 'gameover' ? engineRef.current?.getMatchStats() ?? null : null}
          muted={!settings.ses_acik}
          onToggleMute={handleToggleMute}
          onChangeSettings={handleSettingsChange}
          onTogglePause={handleTogglePause}
          onRestart={handleRestartMatch}
          tournamentNote={round === null ? undefined
            : step === 'champion' ? 'Şampiyon oldun! Kupa senin.'
            : step === 'eliminated' ? 'Turnuvadan elendin.'
            : `Turnuva: ${round + 1}. tur / ${OPPONENTS.length}`}
          restartLabel={step === 'next' ? 'Sonraki Rakip' : step ? 'Yeni Turnuva' : undefined}
          onReturnMenu={handleReturnMenu}
          onServeNow={handleServeNow}
          onJuggle={() => engineRef.current?.juggleBall()}
          onOpenSettings={() => {
            syncEngineAssets();
            setSettingsOpen(true);
          }}
          onlineInfo={
            onlineActive && netRoom
              ? {
                  roomCode: netRoom.code,
                  rttMs: netRtt,
                  opponentName:
                    netRoom.players.find((p) => p.role !== netRole)?.name ?? 'Rakip',
                }
              : null
          }
        />
      )}

      {mode === 'editor' && (
        <Suspense fallback={null}>
          <CharacterEditorOverlay
            data={draftCharacter}
            profile={profile}
            onChange={handleDraftChange}
            onReset={handleResetCharacter}
            onSaveAndReturn={handleSaveCharacterAndReturn}
            onCancelReturn={handleCancelEditorReturn}
            onRotate={handleRotateEditor}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={settings}
            opponent={selectedOpponent}
            voices={availableVoices}
            glbNames={glbNames}
            voiceClips={voiceClips}
            customSfxNames={customSfxNames}
            onChange={handleSettingsChange}
            onTestVoice={() => engineRef.current?.testOpponentVoice() ?? 'none'}
            onUploadVoices={async (oppId, files) => {
              const added = (await engineRef.current?.uploadOpponentVoices(oppId, files)) ?? 0;
              syncEngineAssets();
              return added;
            }}
            onClearVoices={async (oppId) => {
              await engineRef.current?.clearCustomVoices(oppId);
              syncEngineAssets();
            }}
            onPreviewClip={async (oppId, clipId) =>
              (await engineRef.current?.previewVoiceClip(oppId, clipId)) ?? false
            }
            onUpdateClipSubtitle={async (oppId, clipId, subtitle) => {
              await engineRef.current?.updateVoiceClipSubtitle(oppId, clipId, subtitle);
              syncEngineAssets();
            }}
            onDeleteClip={async (oppId, clipId) => {
              await engineRef.current?.deleteVoiceClip(oppId, clipId);
              syncEngineAssets();
            }}
            onUploadGlb={async (key, file) => {
              const ok = (await engineRef.current?.uploadCharacterGlb(key, file)) ?? false;
              syncEngineAssets();
              return ok;
            }}
            onClearGlb={async (key) => {
              await engineRef.current?.clearCharacterGlb(key);
              syncEngineAssets();
            }}
            onUploadSfx={async (key, file) => {
              const ok = (await engineRef.current?.uploadCustomSfx(key, file)) ?? false;
              syncEngineAssets();
              return ok;
            }}
            onClearSfx={async (key) => {
              await engineRef.current?.clearCustomSfx(key);
              syncEngineAssets();
            }}
            onClose={() => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              setSettingsOpen(false);
            }}
          />
        </Suspense>
      )}
      {shopOpen && (
        <Suspense fallback={null}>
          <ArenaShopOverlay
            coins={coins}
            arenaState={arenaState}
            onPurchase={handlePurchaseArena}
            onSelect={handleSelectArena}
            onClose={() => setShopOpen(false)}
          />
        </Suspense>
      )}
      {onlineOpen && (
        <Suspense fallback={null}>
          <OnlineLobbyOverlay
            connected={netConnected}
            rttMs={netRtt}
            playerName={netName}
            rooms={netRooms}
            currentRoom={netRoom}
            role={netRole}
            error={netError}
            onChangeName={setNetName}
            onCreateRoom={(score) => ensureNetClient().createRoom(netName, score)}
            onJoinRoom={(code) => ensureNetClient().joinRoom(code, netName)}
            onRefreshRooms={() => ensureNetClient().requestRoomList()}
            onToggleReady={() => {
              const cur = netRoom?.players.find((p) => p.role === netRole)?.ready ?? false;
              ensureNetClient().setReady(!cur);
            }}
            onStartMatch={() => ensureNetClient().startMatch()}
            onLeaveRoom={() => ensureNetClient().leaveRoom()}
            onClose={() => setOnlineOpen(false)}
          />
        </Suspense>
      )}
    </main>
  );
}
