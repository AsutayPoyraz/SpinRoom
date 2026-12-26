/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { MatchHudOverlay } from './components/MatchHudOverlay';
import { FreeRoamHudOverlay } from './components/FreeRoamHudOverlay';
import { OfflineIndicator } from './components/PwaControls';
import type { InteractableId, InteractablePoint } from './game/colliders';
import type { ReplayHudSnapshot } from './game/replayBuffer';
import { VoiceChatManager, type VoiceChatState } from './game/voiceChat';
import { detectTouchEnvironment, isTouchUiActive } from './game/touchControls';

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
const EquipmentShopOverlay = lazy(() =>
  import('./components/EquipmentShopOverlay').then((m) => ({
    default: m.EquipmentShopOverlay,
  })),
);
const PhoneTabletOverlay = lazy(() =>
  import('./components/PhoneTabletOverlay').then((m) => ({
    default: m.PhoneTabletOverlay,
  })),
);
const TrickShotPickerModal = lazy(() =>
  import('./components/TrickShotOverlay').then((m) => ({
    default: m.TrickShotPickerModal,
  })),
);
const TrickShotHudOverlay = lazy(() =>
  import('./components/TrickShotOverlay').then((m) => ({
    default: m.TrickShotHudOverlay,
  })),
);
const TournamentBracketOverlay = lazy(() =>
  import('./components/TournamentBracketOverlay').then((m) => ({
    default: m.TournamentBracketOverlay,
  })),
);
const TrophyShelfModal = lazy(() =>
  import('./components/TournamentBracketOverlay').then((m) => ({
    default: m.TrophyShelfModal,
  })),
);
const PhotoModeOverlay = lazy(() =>
  import('./components/PhotoModeOverlay').then((m) => ({
    default: m.PhotoModeOverlay,
  })),
);
const MemoryFrameModal = lazy(() =>
  import('./components/MemoryFrameModal').then((m) => ({
    default: m.MemoryFrameModal,
  })),
);
const MiniGameOverlay = lazy(() =>
  import('./components/MiniGameOverlay').then((m) => ({
    default: m.MiniGameOverlay,
  })),
);
const TutorialOverlay = lazy(() =>
  import('./components/TutorialOverlay').then((m) => ({
    default: m.TutorialOverlay,
  })),
);
import type { PhoneTabId } from './components/PhoneTabletOverlay';
import type { MiniGameHudSnapshot } from './components/MiniGameOverlay';
import {
  loadCustomDesignState,
  saveCustomDesignState,
  type CustomDesignState,
} from './game/customDesign';
import {
  DEFAULT_PHOTO_SETTINGS,
  type PhotoModeSettings,
} from './game/photoMode';
import {
  deleteMemoryFrame,
  downscaleImageFileToDataUrl,
  loadAllMemoryFrames,
  saveMemoryFrame,
  type MemoryFrameRecord,
  type MemoryWallSlot,
} from './game/memoryWallStore';
import {
  TUTORIAL_REWARD_COINS,
  TUTORIAL_STEPS,
  loadTutorialState,
  saveTutorialState,
  type TutorialProgressState,
  type TutorialStepId,
} from './game/tutorial';
import { SpinRoomNetClient } from './game/networkClient';
import type {
  EmoteSlot,
  NetEmoteEvent,
  NetRole,
  NetRoomState,
  NetRoomSummary,
} from './game/networkTypes';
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
import {
  claimDailyTaskReward,
  loadProfile,
  recordTournamentTrophy,
  type DailyTaskKey,
  type Profile,
} from './game/profile';
import { grantIdempotentReward, loadEconomy } from './game/economy';
import { sharedLofiRadio } from './game/lofiRadio';
import {
  loadArenaState,
  purchaseArena,
  selectArena,
  type ArenaStorageState,
} from './game/arenas';
import {
  equipBlade,
  equipRubber,
  loadEquipmentState,
  purchaseBlade,
  purchaseRubber,
  type BladeId,
  type EquipmentStorageState,
  type RubberId,
} from './game/equipmentConfig';
import {
  loadDecorationState,
  purchaseDecoration,
  toggleDecoration,
  type DecorationId,
  type DecorationStorageState,
} from './game/decorations';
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
import { SubtitleOverlay } from './components/Subtitle';
import { buildTournamentMatchCallout } from './game/speechLines';
import { subtitleManager } from './game/subtitleManager';
import { hasSeenIntro, markIntroSeen } from './game/storageDb';
import {
  DEFAULT_PARTY_MODIFIERS,
  type PartyModifiers,
} from './game/partyModifiers';
import type { TrickShotHudSnapshot } from './game/trickShotLevels';
import {
  loadTrickShotProgress,
  type TrickShotProgress,
} from './game/trickShotState';
import {
  applyBracketPlayerResult,
  awardTournamentChampionship,
  createNewBracket,
  getOpponentForMatch,
  loadBracketState,
  saveBracketState,
  type BracketMatch,
  type TournamentBracketState,
} from './game/tournamentBracket';
import {
  loadAchievements,
  recordAchievementMetrics,
  type AchievementState,
} from './game/achievements';
import type {
  AiPlayStyle,
  ArenaId,
  BallColor,
  CameraView,
  CharacterData,
  CharacterKey,
  CustomSfxKey,
  CustomVoiceMeta,
  GameSettings,
  MatchFormat,
  MatchHudSnapshot,
  OpponentProfile,
  RuleMode,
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
    subtitleManager.clear('finish_intro');
    engineRef.current?.endIntro();
    setCutsceneMode('none');
  }, []);
  const finishPostSelect = useCallback(() => {
    subtitleManager.clear('finish_post_select');
    setCutsceneMode((prev) => (prev === 'post_select' ? 'none' : prev));
    engineRef.current?.skipPostSelectCutscene();
    setMode('playing');
  }, []);
  const [selectedOpponent, setSelectedOpponent] = useState<OpponentProfile>(OPPONENTS[1]); // Deniz default
  const [targetScore, setTargetScore] = useState<number>(11);
  const [character, setCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [draftCharacter, setDraftCharacter] = useState<CharacterData>(() => loadCharacterData());
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [partyModifiers, setPartyModifiers] = useState<PartyModifiers>({
    ...DEFAULT_PARTY_MODIFIERS,
  });
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [shopOpen, setShopOpen] = useState<boolean>(false);
  const [equipShopOpen, setEquipShopOpen] = useState<boolean>(false);
  const [equipInitialTab, setEquipInitialTab] = useState<'blades' | 'rubbers' | 'decorations' | 'custom'>('blades');
  const [phoneOpen, setPhoneOpen] = useState<boolean>(false);
  const [phoneTab, setPhoneTab] = useState<PhoneTabId>('stats');
  const wasLockedBeforePhoneRef = useRef<boolean>(false);
  const [coins, setCoins] = useState<number>(() => loadEconomy().coins);
  const [arenaState, setArenaState] = useState<ArenaStorageState>(() => loadArenaState());
  const [equipmentState, setEquipmentState] = useState<EquipmentStorageState>(() =>
    loadEquipmentState(),
  );
  const [decorationState, setDecorationState] = useState<DecorationStorageState>(() =>
    loadDecorationState(),
  );
  const [customDesign, setCustomDesign] = useState<CustomDesignState>(() =>
    loadCustomDesignState(),
  );
  const [photoModeOpen, setPhotoModeOpen] = useState<boolean>(false);
  const [photoSettings, setPhotoSettings] = useState<PhotoModeSettings>({
    ...DEFAULT_PHOTO_SETTINGS,
  });
  const [memoryFrames, setMemoryFrames] = useState<Record<MemoryWallSlot, MemoryFrameRecord | null>>({
    0: null,
    1: null,
    2: null,
    3: null,
  });
  const [memoryWallSlotModal, setMemoryWallSlotModal] = useState<MemoryWallSlot | null>(null);
  const [memoryWallWarning, setMemoryWallWarning] = useState<string | null>(null);
  const [miniGameHud, setMiniGameHud] = useState<MiniGameHudSnapshot | null>(null);
  const [tutorialState, setTutorialState] = useState<TutorialProgressState>(() =>
    loadTutorialState(),
  );
  const [tutorialStep, setTutorialStep] = useState<TutorialStepId | null>(null);
  const tutorialStepRef = useRef<TutorialStepId | null>(null);
  tutorialStepRef.current = tutorialStep;
  const [trickShotPickerOpen, setTrickShotPickerOpen] = useState<boolean>(false);
  const [trickShotActive, setTrickShotActive] = useState<boolean>(false);
  const [trickShotHud, setTrickShotHud] = useState<TrickShotHudSnapshot | null>(null);
  const [trickShotProgress, setTrickShotProgress] = useState<TrickShotProgress>(() =>
    loadTrickShotProgress(),
  );
  const [replayHud, setReplayHud] = useState<ReplayHudSnapshot | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceChatState>({
    enabled: false,
    transmitting: false,
    speaking: false,
    mutedPeers: [],
    speakingPeers: [],
    error: '',
  });
  const voiceRef = useRef<VoiceChatManager | null>(null);
  const [bracketOpen, setBracketOpen] = useState<boolean>(false);
  const [bracketMatchActive, setBracketMatchActive] = useState<boolean>(false);
  const [bracketState, setBracketState] = useState<TournamentBracketState>(() =>
    loadBracketState(),
  );
  const bracketRef = useRef<TournamentBracketState>(bracketState);
  bracketRef.current = bracketState;
  const [trophyOpen, setTrophyOpen] = useState<boolean>(false);
  const [achievementsState, setAchievementsState] = useState<AchievementState>(() =>
    loadAchievements(),
  );
  const [freeRoamNearest, setFreeRoamNearest] = useState<InteractablePoint | null>(null);
  const [freeRoamLocked, setFreeRoamLocked] = useState<boolean>(false);
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() => detectTouchEnvironment());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [onlineOpen, setOnlineOpen] = useState<boolean>(false);
  const [netConnected, setNetConnected] = useState<boolean>(false);
  const [netRtt, setNetRtt] = useState<number | null>(null);
  const [netName, setNetName] = useState<string>('Oyuncu');
  const [netRooms, setNetRooms] = useState<NetRoomSummary[]>([]);
  const [netRoom, setNetRoom] = useState<NetRoomState | null>(null);
  const [netRole, setNetRole] = useState<NetRole | null>(null);
  const [netError, setNetError] = useState<string | null>(null);
  const [onlineActive, setOnlineActive] = useState<boolean>(false);
  const [onlineEmotes, setOnlineEmotes] = useState<NetEmoteEvent[]>([]);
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
      onCameraChange: (nextCam: CameraView) => {
        setSettings((prev) => {
          if (prev.kamera_acisi === nextCam) return prev;
          const next = { ...prev, kamera_acisi: nextCam };
          saveGameSettings(next);
          return next;
        });
      },
      onTrickShotUpdate: (snap) => {
        setTrickShotHud(snap);
        if (snap && snap.status === 'won') {
          setTrickShotProgress(loadTrickShotProgress());
          setCoins(loadEconomy().coins);
        }
      },
      onReplayUpdate: (snap) => {
        setReplayHud(snap);
      },
      onMiniGameUpdate: (snap) => {
        setMiniGameHud(snap);
      },
      onPlayerHitEvent: (kind) => {
        const cur = tutorialStepRef.current;
        if (!cur || cur === 'done') return;
        if (cur === 'flat_hit' && (kind === 'flat' || kind === 'spin')) {
          setTutorialStep('spin_shot');
          subtitleManager.show({
            speakerId: 'spiker',
            speakerName: 'Rehber',
            text: TUTORIAL_STEPS[1].subtitle,
            priority: 'normal',
            durationMs: 4200,
            source: 'tutorial:spin_shot',
          });
        } else if (cur === 'spin_shot' && kind === 'spin') {
          setTutorialStep('serve');
          subtitleManager.show({
            speakerId: 'spiker',
            speakerName: 'Rehber',
            text: TUTORIAL_STEPS[2].subtitle,
            priority: 'normal',
            durationMs: 4200,
            source: 'tutorial:serve',
          });
        } else if (cur === 'serve' && kind === 'serve') {
          const reward = grantIdempotentReward('tutorial_bosphorus_apprentice_v1', TUTORIAL_REWARD_COINS);
          setCoins(reward.coins);
          const nextState: TutorialProgressState = {
            completed: true,
            skipped: false,
            rewardClaimed: true,
            badgeUnlocked: true,
          };
          saveTutorialState(nextState);
          setTutorialState(nextState);
          setTutorialStep('done');
          subtitleManager.show({
            speakerId: 'spiker',
            speakerName: 'Rehber',
            text: `Tebrikler! Boğaz Çırağı rozeti ve +${TUTORIAL_REWARD_COINS} Coin kazanıldı.`,
            priority: 'high',
            durationMs: 4500,
            source: 'tutorial:done',
          });
        }
      },
    });
    engineRef.current = engine;
    void loadAllMemoryFrames().then((loaded) => {
      setMemoryFrames(loaded);
      for (const s of [0, 1, 2, 3] as MemoryWallSlot[]) {
        engine.setMemoryWallPhoto(s, loaded[s]?.dataUrl ?? null);
      }
    });

    const unsubVoices = engine.subscribeVoices((list) => {
      setAvailableVoices(list);
    });
    const unsubAssets = engine.subscribeAssetChanges(() => {
      syncEngineAssets();
    });
    syncEngineAssets();

    const unsubRadio = sharedLofiRadio.subscribe((radioState) => {
      const pct = Math.round(radioState.volume * 100);
      setSettings((prev) => {
        if ((prev.muzik_sesi ?? 42) === pct) return prev;
        const next = { ...prev, muzik_sesi: pct };
        saveGameSettings(next);
        return next;
      });
    });
    sharedLofiRadio.setVolume((initSettings.muzik_sesi ?? 42) / 100);

    // Support ?autostart=1 to jump directly into the match
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.setMode('playing');
      setMode('playing');
    }

    return () => {
      unsubRadio();
      unsubVoices();
      unsubAssets();
      engine.dispose();
      engineRef.current = null;
    };
  }, [syncEngineAssets]);

  const handleSelectOpponent = useCallback((opp: OpponentProfile) => {
    setSelectedOpponent(opp);
    engineRef.current?.setOpponent(opp);
    engineRef.current?.unlockAudio();
    engineRef.current?.announceOpponentSelected(opp);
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

  const handleChangeRuleMode = useCallback((ruleMode: RuleMode) => {
    setSettings((prev) => {
      const next: GameSettings = {
        ...prev,
        kural_modu: ruleMode,
        iki_fark_sarti: ruleMode === 'official' ? true : prev.iki_fark_sarti,
      };
      saveGameSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const handleChangeAiStyle = useCallback((aiStyle: AiPlayStyle) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, ai_stili: aiStyle };
      saveGameSettings(next);
      engineRef.current?.setAiPlayStyle(aiStyle);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const handleChangeBallColor = useCallback((ballColor: BallColor) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, top_rengi: ballColor };
      saveGameSettings(next);
      engineRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const handleChangePartyModifiers = useCallback((next: PartyModifiers) => {
    setPartyModifiers(next);
    engineRef.current?.setPartyModifiers(next);
  }, []);

  const enterOnlineMatch = useCallback(
    (room: NetRoomState, role: NetRole | null, client: SpinRoomNetClient) => {
      setNetError(null);
      setNetRoom(room);
      setOnlineOpen(false);
      setSettingsOpen(false);
      setShopOpen(false);
      setPhoneOpen(false);
      setCutsceneMode('none');
      setRound(null);
      recordedTournamentRef.current = false;
      const myRole = role ?? client.role;
      setNetRole(myRole);
      setOnlineActive(true);
      setTargetScore(room.targetScore);
      engineRef.current?.unlockAudio();
      engineRef.current?.setTargetScore(room.targetScore);
      engineRef.current?.setEqualRackets(Boolean(room.equalRackets));
      engineRef.current?.setPartyModifiers(room.partyModifiers ?? DEFAULT_PARTY_MODIFIERS);
      const specCount = room.players.filter((p) => p.role === 'spectator').length;
      engineRef.current?.setOnlineSpectators(specCount);
      if (room.ruleMode === 'official' || room.ruleMode === 'casual') {
        setSettings((prev) => {
          const next: GameSettings = {
            ...prev,
            kural_modu: room.ruleMode!,
            iki_fark_sarti: room.ruleMode === 'official' ? true : prev.iki_fark_sarti,
          };
          saveGameSettings(next);
          engineRef.current?.setSettings(next);
          return next;
        });
      }
      const remoteTheme =
        myRole !== 'host' && room.tableTheme ? room.tableTheme : null;
      engineRef.current?.setRemoteTableTheme(remoteTheme);
      engineRef.current?.setRemoteBallColor(room.ballColor ?? null);
      engineRef.current?.setOnlineSession(myRole, client, room.currentMatchId ?? null);
      engineRef.current?.exitMiniGame();
      engineRef.current?.setMode('playing');
      setMode('playing');
    },
    [],
  );

  const ensureNetClient = useCallback((): SpinRoomNetClient => {
    if (netClientRef.current) return netClientRef.current;
    const client = new SpinRoomNetClient();
    if (!voiceRef.current) {
      voiceRef.current = new VoiceChatManager(
        {
          sendOffer: (to, sdp) => client.sendRtcOffer(to, sdp),
          sendAnswer: (to, sdp) => client.sendRtcAnswer(to, sdp),
          sendIce: (to, candidate) => client.sendRtcIce(to, candidate),
          sendSpeaking: (speaking) => client.sendRtcSpeaking(speaking),
        },
        (next) => setVoiceState(next),
      );
    }
    client.setHandlers({
      onConnectionChange: (conn) => setNetConnected(conn),
      onPing: (rtt) => setNetRtt(rtt),
      onRoomList: (list) => setNetRooms(list),
      onRoomJoined: (room, role) => {
        setNetError(null);
        setNetRoom(room);
        setNetRole(role);
        engineRef.current?.setOnlineSpectators(
          room.players.filter((p) => p.role === 'spectator').length,
        );
        engineRef.current?.setPartyModifiers(room.partyModifiers ?? DEFAULT_PARTY_MODIFIERS);
        engineRef.current?.setRemoteTableTheme(
          role !== 'host' && room.tableTheme ? room.tableTheme : null,
        );
        engineRef.current?.setRemoteBallColor(room.ballColor ?? null);
        if (room.status === 'playing') {
          enterOnlineMatch(room, role, client);
        }
      },
      onRoomUpdate: (room, myRole) => {
        setNetRoom(room);
        if (myRole) setNetRole(myRole);
        const effRole = myRole ?? client.role;
        engineRef.current?.setOnlineSpectators(
          room.players.filter((p) => p.role === 'spectator').length,
        );
        engineRef.current?.setPartyModifiers(room.partyModifiers ?? DEFAULT_PARTY_MODIFIERS);
        engineRef.current?.setRemoteTableTheme(
          effRole !== 'host' && room.tableTheme ? room.tableTheme : null,
        );
      },
      onRoomLeft: () => {
        setNetRoom(null);
        setNetRole(null);
        setOnlineActive(false);
        setOnlineEmotes([]);
        voiceRef.current?.disable();
        engineRef.current?.setRemoteTableTheme(null);
        engineRef.current?.setOnlineSession(null, null);
      },
      onPeerLeft: (name) => {
        setNetError(`${name} odadan ayrıldı.`);
        if (modeRef.current === 'playing' || modeRef.current === 'gameover') {
          const room = client.currentRoom;
          if (!room || room.status === 'waiting') {
            setOnlineActive(false);
            engineRef.current?.setOnlineSession(null, null);
            engineRef.current?.setMode('title');
            setMode('title');
            setOnlineOpen(true);
          }
        }
      },
      onEmote: (emote) => {
        setOnlineEmotes((prev) => [...prev.slice(-4), emote]);
        subtitleManager.show({
          speakerId: 'player',
          speakerName: emote.name,
          text: emote.text,
          priority: 'low',
          durationMs: 2600,
          source: `emote:${emote.playerId}`,
        });
        window.setTimeout(() => {
          setOnlineEmotes((prev) => prev.filter((item) => item.id !== emote.id));
        }, 3000);
      },
      onMatchStart: (room, myRole) => {
        enterOnlineMatch(room, myRole, client);
      },
      onRemotePaddle: (from, payload) => {
        engineRef.current?.applyRemotePaddle(payload, from);
      },
      onSnapshot: (snap) => {
        engineRef.current?.applyNetworkSnapshot(snap);
      },
      onRemoteAction: (_from, action) => {
        engineRef.current?.applyRemoteAction(action);
      },
      onRewardClaim: (claim) => {
        engineRef.current?.applyVerifiedOnlineReward(claim);
        setCoins(loadEconomy().coins);
      },
      onRewardRejected: (matchId, reason) => {
        engineRef.current?.handleOnlineRewardRejected(matchId, reason);
      },
      onRtcOffer: (from, sdp) => {
        void voiceRef.current?.handleOffer(from, sdp);
      },
      onRtcAnswer: (from, sdp) => {
        void voiceRef.current?.handleAnswer(from, sdp);
      },
      onRtcIce: (from, candidate) => {
        void voiceRef.current?.handleIce(from, candidate);
      },
      onRtcSpeaking: (from, speaking) => {
        voiceRef.current?.handleRemoteSpeaking(from, speaking);
      },
      onError: (msg) => setNetError(msg),
    });
    netClientRef.current = client;
    return client;
  }, [enterOnlineMatch]);

  useEffect(() => {
    const pttCode = settings.ptt_key ?? 'KeyV';
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.code !== pttCode || isEditable(e.target)) return;
      voiceRef.current?.setTransmitting(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== pttCode) return;
      voiceRef.current?.setTransmitting(false);
    };
    const onBlur = () => {
      voiceRef.current?.setTransmitting(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      voiceRef.current?.setTransmitting(false);
    };
  }, [settings.ptt_key]);

  useEffect(() => {
    return () => {
      voiceRef.current?.dispose();
      voiceRef.current = null;
      netClientRef.current?.disconnect();
      netClientRef.current = null;
    };
  }, []);

  const fetchPublicRoomsHttp = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: NetRoomSummary[] };
      if (Array.isArray(data.rooms)) {
        setNetRooms(data.rooms);
      }
    } catch {
      // WebSocket bağlantısı kurulduğunda oda listesi otomatik güncellenir
    }
  }, []);

  const handleOpenOnline = useCallback(() => {
    setSettingsOpen(false);
    setShopOpen(false);
    setNetError(null);
    const client = ensureNetClient();
    client.connect();
    client.requestRoomList();
    void fetchPublicRoomsHttp();
    setOnlineOpen(true);
  }, [ensureNetClient, fetchPublicRoomsHttp]);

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
    engineRef.current?.setAiPlayStyle(settings.ai_stili ?? 'auto');
    engineRef.current?.setPartyModifiers(partyModifiers);
    if (engineRef.current?.startPostSelectCutscene()) {
      setCutsceneMode('post_select');
      return;
    }
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [selectedOpponent, settings.ai_stili, targetScore, partyModifiers]);

  const handleOpenEditor = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    subtitleManager.clear('open_editor');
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

  const handleOpenEquipmentShop = useCallback(
    (openDrawer = false, initialTab: 'blades' | 'rubbers' | 'decorations' | 'custom' = 'blades') => {
      setSettingsOpen(false);
      setShopOpen(false);
      setOnlineOpen(false);
      setCoins(loadEconomy().coins);
      setEquipmentState(loadEquipmentState());
      setDecorationState(loadDecorationState());
      setCustomDesign(loadCustomDesignState());
      setEquipInitialTab(initialTab);
      if (openDrawer) {
        engineRef.current?.setSideboardDrawerOpen(true);
      }
      setEquipShopOpen(true);
    },
    [],
  );

  const handleCloseEquipmentShop = useCallback(() => {
    setEquipShopOpen(false);
    engineRef.current?.setSideboardDrawerOpen(false);
  }, []);

  const handleChangeCustomDesign = useCallback(
    (next: CustomDesignState) => {
      setCustomDesign(next);
      saveCustomDesignState(next);
      engineRef.current?.setCustomDesign(next);
      if (netClientRef.current && netRole === 'host' && netRoom) {
        netClientRef.current.setTableTheme({
          rimColor: next.tableRimColor,
          monogram: next.tableMonogram,
          emblem: next.tableEmblem,
        });
      }
    },
    [netRole, netRoom],
  );

  const handleTogglePhotoMode = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.isPhotoModeActive()) {
      eng.exitPhotoMode();
      setPhotoModeOpen(false);
    } else if (eng.enterPhotoMode()) {
      setPhotoSettings({ ...DEFAULT_PHOTO_SETTINGS });
      setPhotoModeOpen(true);
    }
  }, []);

  const handleChangePhotoSettings = useCallback((next: PhotoModeSettings) => {
    setPhotoSettings(next);
    engineRef.current?.setPhotoModeSettings(next);
  }, []);

  const handlePinPhotoToWall = useCallback(async (slot: MemoryWallSlot) => {
    const eng = engineRef.current;
    if (!eng) return { ok: false, warning: 'Sahne hazır değil.' };
    const dataUrl = eng.capturePhotoMemoryDataUrl();
    if (!dataUrl) return { ok: false, warning: 'Fotoğraf karesi alınamadı.' };
    const stamp = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    const record: MemoryFrameRecord = {
      slot,
      dataUrl,
      caption: `Boğaz Anısı · ${stamp}`,
      savedAt: Date.now(),
    };
    eng.setMemoryWallPhoto(slot, dataUrl);
    setMemoryFrames((prev) => ({ ...prev, [slot]: record }));
    const res = await saveMemoryFrame(record);
    setMemoryWallWarning(res.warning ?? null);
    return res.warning ? { ok: true, warning: res.warning } : { ok: true };
  }, []);

  const handleUploadMemoryFile = useCallback(async (slot: MemoryWallSlot, file: File) => {
    const dataUrl = await downscaleImageFileToDataUrl(file);
    const caption = file.name.replace(/\.[^/.]+$/, '').slice(0, 48) || `Anı #${slot + 1}`;
    const record: MemoryFrameRecord = {
      slot,
      dataUrl,
      caption,
      savedAt: Date.now(),
    };
    engineRef.current?.setMemoryWallPhoto(slot, dataUrl);
    setMemoryFrames((prev) => ({ ...prev, [slot]: record }));
    const res = await saveMemoryFrame(record);
    setMemoryWallWarning(res.warning ?? null);
  }, []);

  const handleClearMemorySlot = useCallback(async (slot: MemoryWallSlot) => {
    engineRef.current?.setMemoryWallPhoto(slot, null);
    setMemoryFrames((prev) => ({ ...prev, [slot]: null }));
    const res = await deleteMemoryFrame(slot);
    setMemoryWallWarning(res.warning ?? null);
  }, []);

  const handleStartTutorial = useCallback(() => {
    setTutorialStep('flat_hit');
    subtitleManager.show({
      speakerId: 'spiker',
      speakerName: 'Rehber',
      text: TUTORIAL_STEPS[0].subtitle,
      priority: 'normal',
      durationMs: 4200,
      source: 'tutorial:flat_hit',
    });
    if (modeRef.current !== 'playing') {
      setSettingsOpen(false);
      setRound(null);
      setOnlineActive(false);
      engineRef.current?.setOnlineSession(null, null);
      engineRef.current?.unlockAudio();
      engineRef.current?.setMode('playing');
      setMode('playing');
    }
  }, []);

  const handleAdvanceTutorial = useCallback(() => {
    const cur = tutorialStepRef.current;
    if (cur === 'flat_hit') {
      setTutorialStep('spin_shot');
      subtitleManager.show({
        speakerId: 'spiker',
        speakerName: 'Rehber',
        text: TUTORIAL_STEPS[1].subtitle,
        priority: 'normal',
        durationMs: 4200,
        source: 'tutorial:spin_shot',
      });
    } else if (cur === 'spin_shot') {
      setTutorialStep('serve');
      subtitleManager.show({
        speakerId: 'spiker',
        speakerName: 'Rehber',
        text: TUTORIAL_STEPS[2].subtitle,
        priority: 'normal',
        durationMs: 4200,
        source: 'tutorial:serve',
      });
    } else if (cur === 'serve') {
      const reward = grantIdempotentReward('tutorial_bosphorus_apprentice_v1', TUTORIAL_REWARD_COINS);
      setCoins(reward.coins);
      const nextState: TutorialProgressState = {
        completed: true,
        skipped: false,
        rewardClaimed: true,
        badgeUnlocked: true,
      };
      saveTutorialState(nextState);
      setTutorialState(nextState);
      setTutorialStep('done');
    }
  }, []);

  const handleSkipOrCloseTutorial = useCallback(() => {
    subtitleManager.clear('tutorial');
    if (tutorialStepRef.current !== 'done') {
      const nextState: TutorialProgressState = {
        ...loadTutorialState(),
        skipped: true,
      };
      saveTutorialState(nextState);
      setTutorialState(nextState);
    }
    setTutorialStep(null);
  }, []);

  const handleOpenPhone = useCallback((initialTab: PhoneTabId = 'stats') => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    wasLockedBeforePhoneRef.current = Boolean(document.pointerLockElement);
    engineRef.current?.releasePointerLock();
    setProfile(loadProfile());
    setCoins(loadEconomy().coins);
    setPhoneTab(initialTab);
    setPhoneOpen(true);
  }, []);

  const handleClosePhone = useCallback(() => {
    setPhoneOpen(false);
    if (modeRef.current === 'freeroam' && wasLockedBeforePhoneRef.current) {
      wasLockedBeforePhoneRef.current = false;
      engineRef.current?.requestFreeRoamPointerLock();
    }
  }, []);

  const handleClaimDaily = useCallback((key: DailyTaskKey) => {
    const res = claimDailyTaskReward(key);
    setProfile(res.profile);
    setCoins(res.coins);
  }, []);

  const handleOpenTrickShotPicker = useCallback(() => {
    setSettingsOpen(false);
    setShopOpen(false);
    setEquipShopOpen(false);
    setOnlineOpen(false);
    setTrickShotProgress(loadTrickShotProgress());
    setTrickShotPickerOpen(true);
  }, []);

  const handleStartTrickShot = useCallback((levelId: number) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setTrickShotPickerOpen(false);
    setOnlineActive(false);
    setCutsceneMode('none');
    setRound(null);
    setTrickShotActive(true);
    engineRef.current?.unlockAudio();
    engineRef.current?.startTrickShotLevel(levelId);
    setMode('playing');
  }, []);

  const handleStopTrickShot = useCallback(() => {
    subtitleManager.clear('stop_trickshot');
    engineRef.current?.stopTrickShot();
    setTrickShotActive(false);
    setTrickShotHud(null);
    setTrickShotProgress(loadTrickShotProgress());
    engineRef.current?.setMode('title');
    setMode('title');
  }, []);

  const handleFreeRoamInteract = useCallback(
    (id: InteractableId) => {
      if (id === 'table') {
        handleStartMatch();
      } else if (id === 'wardrobe') {
        handleOpenEditor();
      } else if (id === 'sideboard') {
        handleOpenEquipmentShop(true);
      } else if (id === 'arena_board') {
        setCoins(loadEconomy().coins);
        setArenaState(loadArenaState());
        setShopOpen(true);
      } else if (id === 'sofa') {
        engineRef.current?.setMode('title');
        setMode('title');
      } else if (id === 'tv_radio') {
        handleOpenPhone('radio');
      } else if (id === 'trophy_shelf') {
        setAchievementsState(loadAchievements());
        setBracketState(loadBracketState());
        setTrophyOpen(true);
      } else if (id === 'sliding_door') {
        const opened = engineRef.current?.toggleSlidingDoor();
        subtitleManager.show({
          speakerId: 'player',
          speakerName: 'Sen',
          text: opened
            ? 'Sürgülü kapı açıldı — Boğaz esintisi içeri doluyor!'
            : 'Sürgülü kapı kapatıldı, salon sessizleşti.',
          priority: 'low',
          durationMs: 2600,
          source: 'pier:door',
        });
      } else if (id === 'tea_tray') {
        engineRef.current?.triggerPierTeaSip();
        subtitleManager.show({
          speakerId: 'player',
          speakerName: 'Sen',
          text: 'İnce belli bardaktan Boğaz manzarasına karşı bir yudum sıcak çay...',
          priority: 'normal',
          durationMs: 3200,
          source: 'pier:tea',
        });
      } else if (id === 'workbench') {
        handleOpenEquipmentShop(false, 'custom');
      } else if (id === 'ferry_wave') {
        const res = engineRef.current?.triggerFerryWave();
        if (res?.ok) {
          subtitleManager.show({
            speakerId: 'player',
            speakerName: 'Sen',
            text: 'Kaptana el salladın...',
            priority: 'normal',
            durationMs: 1800,
            source: 'pier:ferry_wave',
          });
        } else if (res && res.cooldownLeft) {
          subtitleManager.show({
            speakerId: 'player',
            speakerName: 'Sen',
            text: `Kaptan az önce düdük çaldı (${Math.ceil(res.cooldownLeft)} sn sonra tekrar dene).`,
            priority: 'low',
            durationMs: 2000,
            source: 'pier:ferry_wave',
          });
        }
      } else if (id === 'cat') {
        const ok = engineRef.current?.triggerPetCat();
        if (ok) {
          subtitleManager.show({
            speakerId: 'player',
            speakerName: 'Yalı Kedisi',
            text: 'Mırrr... Kulaklarını kısıp keyifle eline sürtündü.',
            priority: 'normal',
            durationMs: 2600,
            source: 'room:cat',
          });
        }
      } else if (
        id === 'memory_frame_0' ||
        id === 'memory_frame_1' ||
        id === 'memory_frame_2' ||
        id === 'memory_frame_3'
      ) {
        const slot = Number(id.slice(-1)) as MemoryWallSlot;
        engineRef.current?.releasePointerLock();
        setMemoryWallSlotModal(slot);
      } else if (id === 'dartboard') {
        engineRef.current?.startMiniGame('dartboard');
      } else if (id === 'stone_skip') {
        engineRef.current?.startMiniGame('stone_skip');
      }
    },
    [handleStartMatch, handleOpenEditor, handleOpenEquipmentShop, handleOpenPhone],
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
    setSelectedOpponent(opp);
    engineRef.current?.unlockAudio();
    engineRef.current?.setOpponent(opp);
    engineRef.current?.setTargetScore(targetScore);
    engineRef.current?.resetMatch(false);
    engineRef.current?.setMode('playing');
    engineRef.current?.speakEventLine(
      'turnuva',
      'Turnuva',
      buildTournamentMatchCallout(safeRound, opp.ad),
      'high',
      `tournament:round:${safeRound}`,
    );
    setMode('playing');
  }, [targetScore]);

  const handleStartTournament = useCallback(() => {
    setBracketState(loadBracketState());
    setBracketOpen(true);
  }, []);

  const handleStartBracketMatch = useCallback(
    (match: BracketMatch) => {
      const oppSeed = getOpponentForMatch(match);
      if (!oppSeed) return;
      const baseOpp =
        OPPONENTS.find((o) => o.id === oppSeed.modelId) ?? OPPONENTS[1];
      const customizedOpp: OpponentProfile = {
        ...baseOpp,
        ad: oppSeed.name,
        seviye: oppSeed.level,
      };
      setBracketOpen(false);
      setBracketMatchActive(true);
      setRound(null);
      recordedTournamentRef.current = false;
      setSelectedOpponent(customizedOpp);
      engineRef.current?.unlockAudio();
      engineRef.current?.setOpponent(customizedOpp);
      engineRef.current?.setAiPlayStyle(oppSeed.style);
      engineRef.current?.setTargetScore(targetScore);
      engineRef.current?.resetMatch(false);
      engineRef.current?.setMode('playing');
      engineRef.current?.speakEventLine(
        'turnuva',
        'Turnuva',
        buildTournamentMatchCallout(match.round, customizedOpp.ad),
        'high',
        `tournament:bracket:${match.round}`,
      );
      setMode('playing');
    },
    [targetScore],
  );

  const handleNewBracketTournament = useCallback(() => {
    setBracketState((prev) => {
      const fresh = createNewBracket(prev.championships, prev.goldenHandleUnlocked);
      saveBracketState(fresh);
      return fresh;
    });
  }, []);

  const step = round !== null && hud.kazanan
    ? tournamentStep(round, OPPONENTS.length, hud.kazanan === 'player')
    : null;

  useEffect(() => {
    if (hud.faz !== 'bitti' || !hud.kazanan || recordedTournamentRef.current) {
      return;
    }
    const p = loadProfile();
    const totalWins = Object.values(p.opponents).reduce((acc, r) => acc + r.wins, 0);
    recordAchievementMetrics({
      wins: totalWins,
      bestStreak: p.bestStreak,
    });
    setAchievementsState(loadAchievements());
    engineRef.current?.refreshTrophyShelf();

    if (bracketMatchActive) {
      recordedTournamentRef.current = true;
      const won = hud.kazanan === 'player';
      const scoreLabel = `${hud.oyuncu_skor}-${hud.rakip_skor}`;
      const previewNext = applyBracketPlayerResult(bracketRef.current, won, scoreLabel);
      setBracketState((prev) => {
        let next = applyBracketPlayerResult(prev, won, scoreLabel);
        if (next.status === 'won') {
          const reward = awardTournamentChampionship(next);
          next = reward.state;
          recordTournamentTrophy();
          recordAchievementMetrics({ championships: next.championships });
          setCoins(loadEconomy().coins);
          setEquipmentState(loadEquipmentState());
          setAchievementsState(loadAchievements());
          setProfile(loadProfile());
          engineRef.current?.refreshTrophyShelf();
        } else {
          saveBracketState(next);
        }
        return next;
      });
      if (previewNext.status === 'won') {
        engineRef.current?.speakEventLine(
          'turnuva',
          'Turnuva',
          'Şampiyonluk kupası senin! Turnuvayı namağlup tamamladın!',
          'high',
          'tournament:champion',
        );
      } else if (!won) {
        engineRef.current?.speakEventLine(
          'turnuva',
          'Turnuva',
          'Turnuvadan elendin, bir sonraki şampiyonada görüşürüz!',
          'high',
          'tournament:eliminated',
        );
      }
      setBracketMatchActive(false);
      return;
    }

    if (round === null) return;
    recordedTournamentRef.current = true;
    const won = hud.kazanan === 'player';
    const curStep = tournamentStep(round, OPPONENTS.length, won);
    setTournamentProgress((prev) => {
      const res = applyTournamentResult(prev, round, OPPONENTS.length, won);
      saveTournament(res.state);
      if (res.step === 'champion') {
        recordTournamentTrophy();
        setProfile(loadProfile());
      }
      return res.state;
    });
    if (curStep === 'champion') {
      engineRef.current?.speakEventLine(
        'turnuva',
        'Turnuva',
        'Şampiyon oldun! Kupa artık senin!',
        'high',
        'tournament:champion',
      );
    } else if (curStep === 'eliminated') {
      engineRef.current?.speakEventLine(
        'turnuva',
        'Turnuva',
        'Turnuvadan elendin, tekrar şansını deneyebilirsin.',
        'high',
        'tournament:eliminated',
      );
    }
  }, [round, bracketMatchActive, hud.faz, hud.kazanan, hud.oyuncu_skor, hud.rakip_skor]);

  const handleRestartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (round !== null && step) {
      startRound(nextRound(round, step));
      return;
    }
    if (onlineActive) {
      if (netRole === 'host' || (netRole === 'guest' && hud.kazanan === 'player')) {
        netClientRef.current?.sendRematch();
      }
      return;
    }
    recordedTournamentRef.current = false;
    engineRef.current?.resetMatch(true);
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [round, step, startRound, onlineActive, netRole, hud.kazanan]);

  const handleReturnMenu = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    subtitleManager.clear('return_menu');
    setSettingsOpen(false);
    setShopOpen(false);
    setEquipShopOpen(false);
    setPhoneOpen(false);
    setOnlineOpen(false);
    engineRef.current?.setSideboardDrawerOpen(false);
    if (trickShotActive) {
      engineRef.current?.stopTrickShot();
      setTrickShotActive(false);
      setTrickShotHud(null);
    }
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
  }, [onlineActive, trickShotActive]);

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

  const handleBuyOrEquipBlade = useCallback((id: BladeId) => {
    const cur = loadEquipmentState();
    if (cur.ownedBlades.includes(id)) {
      const next = equipBlade(id);
      setEquipmentState(next);
      engineRef.current?.setEquipmentState(next);
      return { ok: true };
    }
    const res = purchaseBlade(id);
    setCoins(res.coins);
    setEquipmentState(res.state);
    if (res.ok) engineRef.current?.setEquipmentState(res.state);
    return { ok: res.ok, reason: res.reason };
  }, []);

  const handleBuyOrEquipRubber = useCallback((id: RubberId) => {
    const cur = loadEquipmentState();
    if (cur.ownedRubbers.includes(id)) {
      const next = equipRubber(id);
      setEquipmentState(next);
      engineRef.current?.setEquipmentState(next);
      return { ok: true };
    }
    const res = purchaseRubber(id);
    setCoins(res.coins);
    setEquipmentState(res.state);
    if (res.ok) engineRef.current?.setEquipmentState(res.state);
    return { ok: res.ok, reason: res.reason };
  }, []);

  const handleBuyOrToggleDecoration = useCallback((id: DecorationId) => {
    const cur = loadDecorationState();
    if (cur.ownedIds.includes(id)) {
      const next = toggleDecoration(id);
      setDecorationState(next);
      engineRef.current?.setDecorationState(next);
      return { ok: true };
    }
    const res = purchaseDecoration(id);
    setCoins(res.coins);
    setDecorationState(res.state);
    if (res.ok) engineRef.current?.setDecorationState(res.state);
    return { ok: res.ok, reason: res.reason };
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveGameSettings(next);
    engineRef.current?.setSettings(next);
    sharedLofiRadio.setVolume((next.muzik_sesi ?? 42) / 100);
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

  const touchUiActive = isTouchUiActive(settings.dokunmatik_kontrol, detectedTouch);

  useEffect(() => {
    const refreshTouch = () => setDetectedTouch(detectTouchEnvironment());
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', refreshTouch);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', refreshTouch);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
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

      if (phoneOpen) {
        if (e.code === 'Escape' || e.code === 'KeyT' || e.code === 'Tab') {
          e.preventDefault();
          handleClosePhone();
        }
        return;
      }

      if (onlineOpen) {
        if (e.code === 'Escape') setOnlineOpen(false);
        return;
      }

      if (equipShopOpen) {
        if (e.code === 'Escape') handleCloseEquipmentShop();
        return;
      }

      if (shopOpen) {
        if (e.code === 'Escape') setShopOpen(false);
        return;
      }

      if (trickShotPickerOpen) {
        if (e.code === 'Escape') setTrickShotPickerOpen(false);
        return;
      }

      if (bracketOpen) {
        if (e.code === 'Escape') setBracketOpen(false);
        return;
      }

      if (trophyOpen) {
        if (e.code === 'Escape') setTrophyOpen(false);
        return;
      }

      if (settingsOpen) {
        if (e.code === 'Escape') setSettingsOpen(false);
        return;
      }

      const cur = modeRef.current;
      if (
        (onlineActive || Boolean(netRoom)) &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4')
      ) {
        const slot = Number(e.code.replace('Digit', '')) as EmoteSlot;
        ensureNetClient().sendEmote(slot);
        return;
      }

      if (memoryWallSlotModal !== null) {
        if (e.code === 'Escape') setMemoryWallSlotModal(null);
        return;
      }

      if (miniGameHud && e.code === 'Escape') {
        e.preventDefault();
        engineRef.current?.exitMiniGame();
        return;
      }

      if (photoModeOpen) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handleTogglePhotoMode();
        }
        return;
      }

      if (
        !e.repeat &&
        e.code === 'KeyP' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !miniGameHud &&
        !(e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]') &&
        (cur === 'freeroam' || cur === 'playing' || cur === 'paused')
      ) {
        e.preventDefault();
        handleTogglePhotoMode();
        return;
      }

      if (cur === 'title') {
        // Hikaye kendi tuşlarını yönetir; odaktaki buton kendi Enter/Space'ini alır
        if (intro) return;
        if (!e.repeat && (e.code === 'KeyT' || e.code === 'Tab')) {
          e.preventDefault();
          handleOpenPhone('stats');
          return;
        }
        if (e.repeat || (e.target as HTMLElement | null)?.closest('button')) return;
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartMatch();
        }
      } else if (cur === 'playing' || cur === 'paused') {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleTogglePause();
        }
      } else if (cur === 'freeroam') {
        if (!e.repeat && (e.code === 'KeyT' || e.code === 'Tab')) {
          e.preventDefault();
          handleOpenPhone('stats');
          return;
        }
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
    onlineActive,
    netRoom,
    ensureNetClient,
    phoneOpen,
    onlineOpen,
    equipShopOpen,
    shopOpen,
    trickShotPickerOpen,
    bracketOpen,
    trophyOpen,
    settingsOpen,
    photoModeOpen,
    miniGameHud,
    memoryWallSlotModal,
    handleTogglePhotoMode,
    handleOpenPhone,
    handleClosePhone,
    handleCloseEquipmentShop,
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
      <OfflineIndicator />

      {/* Screen Overlays */}
      {mode === 'title' && (
        cutsceneMode !== 'none' ? (
        <IntroCutsceneOverlay
          mode={cutsceneMode}
          onStart={() => { engineRef.current?.unlockAudio(); engineRef.current?.startIntro(); }}
          onCue={(c) => engineRef.current?.playCue(c)}
          onSpeakLine={(line) => engineRef.current?.playCutsceneLine(line)}
          onPhaseChange={(phase, cMode) => engineRef.current?.playCutscenePhaseLine(phase, cMode)}
          onFinish={cutsceneMode === 'post_select' ? finishPostSelect : finishIntro}
        />
        ) : (
        <MainMenuOverlay
          selectedOpponent={selectedOpponent}
          targetScore={targetScore}
          matchFormat={settings.mac_formati}
          ruleMode={settings.kural_modu}
          aiStyle={settings.ai_stili ?? 'auto'}
          ballColor={settings.top_rengi ?? 'white'}
          partyModifiers={partyModifiers}
          tournamentProgress={tournamentProgress}
          profile={profile}
          coins={coins}
          onSelectOpponent={handleSelectOpponent}
          onChangeTargetScore={handleTargetScore}
          onChangeMatchFormat={handleChangeMatchFormat}
          onChangeRuleMode={handleChangeRuleMode}
          onChangeAiStyle={handleChangeAiStyle}
          onChangeBallColor={handleChangeBallColor}
          onChangePartyModifiers={handleChangePartyModifiers}
          onStartMatch={handleStartMatch}
          onOpenEditor={handleOpenEditor}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShop={() => {
            setCoins(loadEconomy().coins);
            setArenaState(loadArenaState());
            setShopOpen(true);
          }}
          onOpenEquipment={() => handleOpenEquipmentShop(false)}
          onOpenFreeRoam={handleOpenFreeRoam}
          onOpenTrickShot={handleOpenTrickShotPicker}
          onOpenOnline={handleOpenOnline}
          onOpenPhone={() => handleOpenPhone('stats')}
          onReplayIntro={() => {
            engineRef.current?.prepareIntro();
            setCutsceneMode('intro');
          }}
          onStartTournament={handleStartTournament}
        />
        )      )}

      {mode === 'title' &&
        cutsceneMode === 'none' &&
        !settingsOpen &&
        !shopOpen &&
        !equipShopOpen &&
        !onlineOpen &&
        !phoneOpen &&
        !tutorialState.completed &&
        !tutorialState.skipped && (
          <button
            type="button"
            onClick={handleStartTutorial}
            data-ui-interactive="true"
            className="fixed bottom-4 left-4 z-20 px-3.5 py-2 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-lg border border-amber-200/60 cursor-pointer"
          >
            60 sn Hızlı Eğitim · +{TUTORIAL_REWARD_COINS} Coin
          </button>
        )}

      {mode === 'freeroam' && !shopOpen && !equipShopOpen && !phoneOpen && !photoModeOpen && !miniGameHud && (
        <FreeRoamHudOverlay
          nearest={freeRoamNearest}
          pointerLocked={freeRoamLocked}
          touchUiActive={touchUiActive}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onInteract={() => engineRef.current?.triggerFreeRoamInteract()}
          onOpenPhone={() => handleOpenPhone('stats')}
          onExit={handleReturnMenu}
          onVirtualMove={(fwd, str, spr) => engineRef.current?.setFreeRoamVirtualMove(fwd, str, spr)}
        />
      )}

      {mode === 'freeroam' && !photoModeOpen && miniGameHud && (
        <Suspense fallback={null}>
          <MiniGameOverlay
            hud={miniGameHud}
            onDartThrow={() => engineRef.current?.throwMiniGameDart()}
            onDartReset={() => engineRef.current?.resetMiniGameDart()}
            onStoneThrow={() => engineRef.current?.throwMiniGameStone()}
            onClose={() => engineRef.current?.exitMiniGame()}
          />
        </Suspense>
      )}

      {trickShotActive && trickShotHud && !trickShotPickerOpen && (mode === 'playing' || mode === 'paused') && (
        <Suspense fallback={null}>
          <TrickShotHudOverlay
            snapshot={trickShotHud}
            onShoot={() => engineRef.current?.shootTrickShotBall()}
            onRetry={() => engineRef.current?.retryTrickShot()}
            onNextLevel={() => handleStartTrickShot(trickShotHud.levelId + 1)}
            onOpenLevels={() => {
              setTrickShotProgress(loadTrickShotProgress());
              setTrickShotPickerOpen(true);
            }}
            onExit={handleStopTrickShot}
          />
        </Suspense>
      )}

      {!trickShotActive && !photoModeOpen && (mode === 'playing' || mode === 'paused' || mode === 'gameover') && (
        <MatchHudOverlay
          mode={mode}
          opponent={selectedOpponent}
          characterData={character}
          settings={settings}
          hud={hud}
          matchStats={mode === 'gameover' ? engineRef.current?.getMatchStats() ?? null : null}
          partyModifiers={
            onlineActive && netRoom
              ? (netRoom.partyModifiers ?? DEFAULT_PARTY_MODIFIERS)
              : partyModifiers
          }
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
                  hostName: netRoom.players.find((p) => p.role === 'host')?.name ?? 'Ev Sahibi',
                  opponentName:
                    netRole === 'spectator'
                      ? netRoom.players.find((p) => p.role === 'guest')?.name ?? 'Misafir'
                      : netRoom.players.find((p) => p.role !== netRole && p.role !== 'spectator')
                          ?.name ?? 'Rakip',
                  role: netRole,
                  spectatorCount: netRoom.players.filter((p) => p.role === 'spectator').length,
                  winnerStays: Boolean(netRoom.winnerStays),
                }
              : null
          }
          onlineEmotes={onlineEmotes}
          onSendEmote={(slot) => ensureNetClient().sendEmote(slot)}
          touchUiActive={touchUiActive}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          replayHud={replayHud}
          onWatchReplay={() => engineRef.current?.startLastReplay(false)}
          onSkipReplay={() => engineRef.current?.skipReplay()}
          onDownloadReplay={() => engineRef.current?.downloadReplayWebm()}
          voiceState={voiceState}
          onVoiceTransmit={(active) => voiceRef.current?.setTransmitting(active)}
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
            onSaveImported={() => {
              const nextChar = loadCharacterData();
              const nextSettings = loadGameSettings();
              const nextArenas = loadArenaState();
              const nextEquip = loadEquipmentState();
              const nextDeco = loadDecorationState();
              setCharacter(nextChar);
              setDraftCharacter(nextChar);
              setSettings(nextSettings);
              setCoins(loadEconomy().coins);
              setArenaState(nextArenas);
              setEquipmentState(nextEquip);
              setDecorationState(nextDeco);
              setProfile(loadProfile());
              setTournamentProgress(loadTournament(OPPONENTS.length));
              setTrickShotProgress(loadTrickShotProgress());
              setBracketState(loadBracketState());
              setAchievementsState(loadAchievements());
              engineRef.current?.setCharacterData(nextChar);
              engineRef.current?.setSettings(nextSettings);
              engineRef.current?.setEquipmentState(nextEquip);
              engineRef.current?.setDecorationState(nextDeco);
              engineRef.current?.setArena(nextArenas.selected);
              engineRef.current?.refreshTrophyShelf();
            }}
            onStartTutorial={handleStartTutorial}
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
      {equipShopOpen && (
        <Suspense fallback={null}>
          <EquipmentShopOverlay
            coins={coins}
            equipment={equipmentState}
            decorations={decorationState}
            customDesign={customDesign}
            initialTab={equipInitialTab}
            onBuyOrEquipBlade={handleBuyOrEquipBlade}
            onBuyOrEquipRubber={handleBuyOrEquipRubber}
            onBuyOrToggleDecoration={handleBuyOrToggleDecoration}
            onChangeCustomDesign={handleChangeCustomDesign}
            onClose={handleCloseEquipmentShop}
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
            emotes={onlineEmotes}
            onChangeName={setNetName}
            onCreateRoom={(score, eq, rm, ws, mods, opts) =>
              ensureNetClient().createRoom(netName, score, eq, rm, ws, mods, {
                isPublic: opts?.isPublic,
                roomName: opts?.roomName,
                arenaId: arenaState.selected,
                ballColor: opts?.ballColor ?? settings.top_rengi ?? 'white',
                tableTheme: {
                  rimColor: customDesign.tableRimColor,
                  monogram: customDesign.tableMonogram,
                  emblem: customDesign.tableEmblem,
                },
              })
            }
            onChangeModifiers={(mods) => ensureNetClient().setModifiers(mods)}
            onJoinRoom={(code) => ensureNetClient().joinRoom(code, netName)}
            onQuickMatch={() => ensureNetClient().quickMatch(netName)}
            onRefreshRooms={() => {
              ensureNetClient().requestRoomList();
              void fetchPublicRoomsHttp();
            }}
            onToggleReady={() => {
              const cur = netRoom?.players.find((p) => p.role === netRole)?.ready ?? false;
              ensureNetClient().setReady(!cur);
            }}
            onStartMatch={() => ensureNetClient().startMatch()}
            onLeaveRoom={() => ensureNetClient().leaveRoom()}
            onSendEmote={(slot) => ensureNetClient().sendEmote(slot)}
            voiceState={voiceState}
            pttKey={settings.ptt_key}
            onToggleVoice={() => {
              const vc = voiceRef.current;
              const client = ensureNetClient();
              if (!vc) return;
              if (voiceState.enabled) {
                vc.disable();
              } else {
                const peerIds = (netRoom?.players ?? [])
                  .map((p) => p.id)
                  .filter((id) => id !== client.playerId);
                void vc.enable(peerIds);
              }
            }}
            onToggleMutePeer={(peerId) => {
              const muted = voiceState.mutedPeers.includes(peerId);
              voiceRef.current?.setPeerMuted(peerId, !muted);
            }}
            onClose={() => setOnlineOpen(false)}
          />
        </Suspense>
      )}
      {trickShotPickerOpen && (
        <Suspense fallback={null}>
          <TrickShotPickerModal
            progress={trickShotProgress}
            onSelectLevel={handleStartTrickShot}
            onClose={() => setTrickShotPickerOpen(false)}
          />
        </Suspense>
      )}
      {bracketOpen && (
        <Suspense fallback={null}>
          <TournamentBracketOverlay
            bracket={bracketState}
            onStartNextMatch={handleStartBracketMatch}
            onNewTournament={handleNewBracketTournament}
            onClose={() => setBracketOpen(false)}
          />
        </Suspense>
      )}
      {trophyOpen && (
        <Suspense fallback={null}>
          <TrophyShelfModal
            achievements={achievementsState}
            championships={bracketState.championships}
            onClose={() => setTrophyOpen(false)}
          />
        </Suspense>
      )}
      {phoneOpen && (
        <Suspense fallback={null}>
          <PhoneTabletOverlay
            profile={profile}
            coins={coins}
            initialTab={phoneTab}
            onClaimDaily={handleClaimDaily}
            onSaveImported={() => {
              const nextChar = loadCharacterData();
              const nextSettings = loadGameSettings();
              const nextArenas = loadArenaState();
              const nextEquip = loadEquipmentState();
              const nextDeco = loadDecorationState();
              const nextDesign = loadCustomDesignState();
              setCharacter(nextChar);
              setDraftCharacter(nextChar);
              setSettings(nextSettings);
              setCoins(loadEconomy().coins);
              setArenaState(nextArenas);
              setEquipmentState(nextEquip);
              setDecorationState(nextDeco);
              setCustomDesign(nextDesign);
              setTutorialState(loadTutorialState());
              setProfile(loadProfile());
              setTournamentProgress(loadTournament(OPPONENTS.length));
              setTrickShotProgress(loadTrickShotProgress());
              setBracketState(loadBracketState());
              setAchievementsState(loadAchievements());
              engineRef.current?.setCharacterData(nextChar);
              engineRef.current?.setSettings(nextSettings);
              engineRef.current?.setEquipmentState(nextEquip);
              engineRef.current?.setDecorationState(nextDeco);
              engineRef.current?.setCustomDesign(nextDesign);
              engineRef.current?.setArena(nextArenas.selected);
              engineRef.current?.refreshTrophyShelf();
            }}
            onClose={handleClosePhone}
          />
        </Suspense>
      )}

      {tutorialStep && !photoModeOpen && (
        <Suspense fallback={null}>
          <TutorialOverlay
            step={tutorialStep}
            onAdvance={handleAdvanceTutorial}
            onSkip={handleSkipOrCloseTutorial}
          />
        </Suspense>
      )}

      {memoryWallSlotModal !== null && !photoModeOpen && (
        <Suspense fallback={null}>
          <MemoryFrameModal
            initialSlot={memoryWallSlotModal}
            frames={memoryFrames}
            warning={memoryWallWarning}
            onSelectSlot={setMemoryWallSlotModal}
            onUploadFile={handleUploadMemoryFile}
            onClearSlot={handleClearMemorySlot}
            onOpenPhotoMode={() => {
              setMemoryWallSlotModal(null);
              handleTogglePhotoMode();
            }}
            onClose={() => setMemoryWallSlotModal(null)}
          />
        </Suspense>
      )}

      {photoModeOpen && (
        <Suspense fallback={null}>
          <PhotoModeOverlay
            settings={photoSettings}
            isOnlineSnapshot={onlineActive}
            onChange={handleChangePhotoSettings}
            onCapture={async () =>
              (await engineRef.current?.capturePhotoPostcard()) ?? false
            }
            onPinToWall={handlePinPhotoToWall}
            onClose={handleTogglePhotoMode}
          />
        </Suspense>
      )}

      {!photoModeOpen && (
        <SubtitleOverlay
          bottom={
            cutsceneMode !== 'none'
              ? '12vh'
              : settingsOpen
                ? '1rem'
                : mode === 'freeroam'
                  ? miniGameHud
                    ? '1.25rem'
                    : freeRoamNearest
                      ? '9.5rem'
                      : '4.5rem'
                  : trickShotActive
                    ? '7.25rem'
                    : replayHud?.active
                      ? '8rem'
                      : mode === 'title'
                        ? '1rem'
                        : undefined
          }
        />
      )}
    </main>
  );
}
