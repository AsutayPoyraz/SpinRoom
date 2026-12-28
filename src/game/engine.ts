import * as THREE from 'three';
import { TableTennisAudio, type VoiceOptionInfo } from './audio';
import {
  applyRacketEdgeTape,
  applyRacketEquipmentColors,
  buildFirstPersonRacket,
  createArticulatedCharacter,
  opponentToCharacterData,
  type ArticulatedCharacter,
} from './characterBuilder';
import {
  CAMERA_VIEWS,
  GRAPHICS_PRESETS,
  OPPONENTS,
  OPPONENT_EXTRA_LINES,
  ROOM_LIGHTING_THEMES,
} from './data';
import {
  DEFAULT_PARTY_MODIFIERS,
  getPartyBallRadius,
  getPartyDragMult,
  getPartyGravityMult,
  getPartyRallySpeedMult,
  sanitizePartyModifiers,
  type PartyModifiers,
} from './partyModifiers';
import {
  getBladeConfig,
  getEffectiveEquipmentPhysics,
  getRubberConfig,
  loadEquipmentState,
  type EquipmentStorageState,
} from './equipmentConfig';
import { loadDecorationState, type DecorationStorageState } from './decorations';
import { MatchStats } from './matchStats';
import { loadProfile, recordDaily, recordMatch, recordProfileRecords } from './profile';
import { rewardMatchOnce, applyVerifiedOnlineReward as applyVerifiedOnlineRewardStore } from './economy';
import { AdaptiveDprController } from './adaptiveDpr';
import { loadArenaState } from './arenas';
import { ARENA_LIGHTING, buildArenaEnvironment } from './arenaBuilders';
import type { BosphorusMood } from './bosphorusView';
import {
  createLightningState,
  resolveExteriorAtmosphereParams,
  stepLightning,
  type ExteriorAtmosphereParams,
} from './exteriorAtmosphere';
import { DynamicRoomEnvManager, PostFxPipeline } from './postFx';
import { Juggle } from './juggle';
import { BallTrail } from './ballTrail';
import { TableBounceMarksPool } from './bounceMark';
import { createFootworkAnimator } from './footworkAnimator';

/** Oyun hızı (m/s × 3.6) yavaşlatılmış ölçekte; gerçekçi görünsün diye 3.5 ile çarpılır */
const SPEED_SCALE = 3.5;
import { createTrophyShelf } from './trophyShelf';
import {
  SPIN_REQ_LABELS,
  computeTrickShotStars,
  getTrickShotLevel,
  spinMatchesRequirement,
  type TrickShotHudSnapshot,
  type TrickShotLevel,
} from './trickShotLevels';
import { TrickShotSceneController } from './trickShotScene';
import { getTotalTrickShotStars, loadTrickShotProgress } from './trickShotState';
import { recordTrickShotWin } from './trickShotState';
import { loadAchievements, recordAchievementMetrics } from './achievements';
import { loadBracketState } from './tournamentBracket';
import { WindowWeatherFX, resolveWeatherFromClock } from './windowWeather';
import {
  copyAtmosphereState,
  createAtmosphereState,
  dampAtmosphereState,
  resolveAtmosphereState,
  type AtmosphereState,
} from './atmosphere';
import {
  REPLAY_REASON_LABELS,
  REPLAY_SLOWMO_SCALE,
  ReplayRingBuffer,
  shouldAutoTriggerReplay,
  type ReplayFrame,
  type ReplayHudSnapshot,
} from './replayBuffer';
import { startCanvasWebmRecording, type ReplayRecorderHandle } from './replayRecorder';
import {
  CutsceneStage,
  type CutscenePhase,
  type IntroDialogueLine,
} from './cutsceneController';
import {
  EVENT_CALLOUTS,
  FREE_ROAM_ENTER_LINE,
  FREE_ROAM_INTERACTABLE_LINES,
  OPPONENT_SELECT_REACTIONS,
  POST_SELECT_DRAWER_LINES,
  POST_SELECT_TABLE_LINES,
  POST_SELECT_WALK_LINES,
  TRICK_SHOT_LINES,
  describeSpinRequirement,
  pickRandomLine,
} from './speechLines';
import { subtitleManager, type SubtitlePriority } from './subtitleManager';
import {
  LIVING_ROOM_BOUNDS,
  PIER_BOUNDS,
  getLivingRoomColliders,
  getLivingRoomInteractables,
  type InteractableId,
  type InteractablePoint,
} from './colliders';
import { detectFloorSurface } from './spatialAudio';
import {
  loadCustomDesignState,
  resolveRubberColorHex,
  type CustomDesignState,
  type NetTableCustomTheme,
} from './customDesign';
import {
  DEFAULT_PHOTO_SETTINGS,
  applyPhotoCamera,
  capturePostcardDataUrl,
  createPhotoCameraState,
  exportPostcardPng,
  stepPhotoCamera,
  type PhotoCameraState,
  type PhotoModeSettings,
} from './photoMode';
import { MEMORY_WALL_SLOT_COUNT } from './memoryWallStore';
import {
  DARTBOARD_POS,
  Dart301Session,
  evaluateDartHit,
} from './dartGame';
import { STONE_LAUNCH_POS } from './stoneSkipGame';
import type { MiniGameHudSnapshot } from '../components/MiniGameOverlay';
import {
  applyFreeRoamLook,
  createInitialFreeRoamState,
  stepFreeRoamState,
  type FreeRoamState,
} from './freeRoamController';
import { computeTouchPaddleDelta, shouldTriggerSwipeHit } from './touchControls';
import type { SpinRoomNetClient } from './networkClient';
import type { NetBallSnapshot, NetPaddlePayload, NetRewardClaim, NetRole } from './networkTypes';
import {
  FixedStepper,
  SQUASH_MIN_KMH,
  applySquashToMatrix,
  integrateOrientation,
  squashEnvelope,
  visualOmega,
  FIXED_STEP,
  PaddleKinematics,
  SPIN_X_MAGNUS_ACCEL,
  bounceOnTable,
  checkNetCollision,
  integrateBall,
  resolvePaddleImpact,
  sweptBladePlaneHit,
  type BladePlaneHitCandidate,
} from './physics';
import {
  createDefaultArmIKPose,
  createEmptyBladeWorldTransform,
  createEmptyPrediction,
  copyBladeWorldTransform,
  dampArmIKPose,
  measureBladeContactGapCm,
  predictBallIntercept,
  solveOpponentArmIK,
  type ArmSwingStage,
} from './armIKSolver';
import { createBallTexture, type BallTextureVariant } from './textures';
import {
  computeOpponentServePlan,
  effectiveAiErrorRate,
  opponentMoveSpeed,
  pickWeakColumnFromHeat,
  planReturn,
  predictTargetX,
  preferredBackZForAiStyle,
} from './aiController';
import { reportAssetError } from './assetErrors';
import {
  disposeLoadedModel,
  loadGlbFromBlob,
  loadOptionalGlb,
  normalizeHumanoidGlb,
  playMatchingGlbClip,
  type LoadedModel,
} from './modelLoader';
import { MAX_DUST, type RoomBuildResult } from './roomBuilder';
import {
  BALL_RADIUS,
  GRAVITY,
  OPPONENT_SAFE_BACK_Z,
  OPPONENT_SAFE_SIDE_X,
  PHASE_TIMEOUTS,
  TABLE_HALF_L,
  TABLE_HALF_W,
  TABLE_HEIGHT,
  checkMatchWinner,
  checkSeriesWinner,
  clampOpponentPosition,
  clampSafePickupTarget,
  computeOpponentAiShot,
  computeServer,
  computeSideCorridorWaypoint,
  effectiveTwoPointLead,
  evaluateServeBounce,
  evaluateServeEnd,
  isBallStalledOrInvalid,
  isDeuceScore,
  isDiagonalServeValid,
  nextSetInitialServer,
  pickNonRepeatingIndex,
  resolveOutOrFloorWinner,
  setsToWin,
  solveBallisticVelocity,
  solveServeVelocity,
} from './rules';
import {
  deleteStoredCharacterGlb,
  getStoredCharacterGlb,
  saveStoredCharacterGlb,
} from './storageDb';
import {
  createProceduralTextures,
  createTableMap,
  updateTvScoreboard,
  type ProceduralTexturePack,
} from './textures';
import type {
  AiPlayStyle,
  ArenaId,
  BallColor,
  CameraView,
  CharacterData,
  CharacterKey,
  CustomSfxKey,
  CustomVoiceMeta,
  GameFlowState,
  GameSettings,
  MatchHudSnapshot,
  OpponentProfile,
  RoomLightingTheme,
  ScreenMode,
  Side,
  SubtitleState,
  TimingQuality,
} from './types';

// Pre-allocated scratch helpers (zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v2 = new THREE.Vector3();

type OpponentState = 'play' | 'to_ball' | 'bend_pickup' | 'return_serve';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface TrailNode {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface BounceRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: MatchHudSnapshot) => void;
  onPostSelectDone?: () => void;
  onFreeRoamUpdate?: (nearest: InteractablePoint | null, pointerLocked: boolean) => void;
  onFreeRoamInteract?: (id: InteractableId) => void;
  onCameraChange?: (view: CameraView) => void;
  onTrickShotUpdate?: (snapshot: TrickShotHudSnapshot | null) => void;
  onReplayUpdate?: (snapshot: ReplayHudSnapshot) => void;
  onMiniGameUpdate?: (snapshot: MiniGameHudSnapshot | null) => void;
  onPlayerHitEvent?: (kind: 'flat' | 'spin' | 'serve') => void;
}

export class TableTennisEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private lampLight: THREE.PointLight;
  private textures: ProceduralTexturePack;
  private room: RoomBuildResult;
  private currentArena: ArenaId = 'living_room';
  private currentMatchId = `match-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  private onlineMatchId: string | null = null;
  private onlineRewardPending = false;
  private onlineRewardRejectedMsg: string | null = null;
  private lastCoinReward: MatchHudSnapshot['coin_odul'] = null;
  private readonly adaptiveDpr = new AdaptiveDprController({ targetCap: 2, enabled: false });
  private audio = new TableTennisAudio();

  private opponentChar: ArticulatedCharacter;
  private editorChar: ArticulatedCharacter;
  private stage!: CutsceneStage;
  private stats = new MatchStats();
  public getMatchStats(): MatchStats { return this.stats; }
  private fpRacket: ReturnType<typeof buildFirstPersonRacket>;
  private readonly envManager = new DynamicRoomEnvManager();
  private readonly postFx: PostFxPipeline;
  private currentBosphorusMood: BosphorusMood = 'sunset';
  private currentRaining = false;
  private readonly extAtm: ExteriorAtmosphereParams = {
    morningMistFactor: 0,
    cityReflectionStrength: 0,
    sunShimmerStrength: 0.9,
    moonFactor: 0,
    rainChopFactor: 0,
    wetnessTarget: 0,
  };
  private readonly lightningState = createLightningState();
  private prevLightningFlash = 0;
  private contextLost = false;

  // Optional custom .GLB models (IndexedDB + /models/)
  private glbModels: Partial<Record<CharacterKey, LoadedModel>> = {};
  private glbNames: Record<CharacterKey, string> = { can: '', deniz: '', kerem: '', player: '' };
  private assetListeners = new Set<() => void>();
  private oppAnimKind: 'idle' | 'walk' | 'pickup' | 'hit' = 'idle';

  private ballMesh: THREE.Mesh;
  private ballTexture: THREE.CanvasTexture | null = null;
  private ballTextureVariant: BallTextureVariant | null = null;
  private readonly ballOmega = new THREE.Vector3();
  private readonly squashAxis = new THREE.Vector3(0, 0, 1);
  private squashElapsed = Infinity;
  private squashAmount = 0;
  private ballShadow: THREE.Mesh;
  private vignette!: HTMLDivElement;
  private juggle = new Juggle();
  private juggleFlick = 0;
  private trail = new BallTrail();
  private shotSpeed = { kmh: 0, seq: 0, show: false };
  private playerBody: ArticulatedCharacter | null = null;
  private juggleTilt = 0;
  private juggleAnchor = new THREE.Vector3();
  private trophyShelf = createTrophyShelf();
  private particles: Particle[] = [];
  private particleCursor = 0;
  private trailNodes: TrailNode[] = [];
  private trailCursor = 0;
  private trailEmitTimer = 0;
  private bounceRings: BounceRing[] = [];
  private bounceRingCursor = 0;
  private bounceMarks!: TableBounceMarksPool;

  // Game & UI state
  private mode: ScreenMode = 'title';
  private settings: GameSettings;
  private selectedOpponent: OpponentProfile = OPPONENTS[1];
  private aiPlayStyle: AiPlayStyle = 'auto';
  private targetScore = 11;
  private characterData: CharacterData;

  // Match simulation state & explicit state machine
  private flowState: GameFlowState = 'MENU';
  private resumeFlowState: GameFlowState = 'WAIT_SERVE';
  private flowPhaseTimer = 0;
  private rallyStallTimer = 0;
  private playerScore = 0;
  private opponentScore = 0;
  private playerSets = 0;
  private opponentSets = 0;
  private initialServer: Side = 'player';
  private nextMatchInitialServer: Side = 'player';
  private server: Side = 'player';
  private matchPhase: MatchHudSnapshot['faz'] = 'servis';
  private winner: Side | null = null;
  private lastPointWinner: Side | null = null;
  private pointMessage = '';
  private setMessage = '';
  private setMessageTimer = 0;
  private setBreakTowelTimer = 0;
  private letReplayActive = false;
  private letNoticeTimer = 0;
  private rallyCount = 0;
  private totalRallies = 0;
  private bestRally = 0;
  private matchElapsed = 0;
  private hitstopTimer = 0;
  private readonly stepper = new FixedStepper();
  private readonly prevBallPos = new THREE.Vector3();
  private shakeTrauma = 0;
  private playerRecoil = 0;

  // Ball physics state
  private ballPos = new THREE.Vector3(0.18, TABLE_HEIGHT + 0.22, TABLE_HALF_L + 0.16);
  private ballVel = new THREE.Vector3();
  private ballSpinZ = 0;
  private ballSpinX = 0;
  private lastHitter: Side = 'player';
  private lastBounceSide: Side | null = null;
  private oppBounceCount = 0;
  private isServeFlight = false;
  private serveOwnBounceCount = 0;
  private serveStartX = 0;
  private serveGrazedNet = false;
  private hitNetAndFailed = false;
  private ballInFloorPickup = false;
  private ballPickupHeld = false;
  private floorBallPos = new THREE.Vector3(-(OPPONENT_SAFE_SIDE_X + 0.08), BALL_RADIUS, -0.75);

  // Opponent AI state machine
  private oppState: OpponentState = 'play';
  private oppPos = new THREE.Vector3(0, 0, OPPONENT_SAFE_BACK_Z);
  private oppTargetX = 0;
  private oppSwingTimer = 0;
  private oppForehand = true;
  private oppServeTimer = 0;
  private oppWalkPhase = 0;
  private oppFootwork = createFootworkAnimator();
  private lastOppHipOffsetY = 0;
  private lastOppLeanX = 0;
  private oppBendTimer = 0;
  private pickupWalkTimer = 0;
  private pickupTargetX = -(OPPONENT_SAFE_SIDE_X + 0.08);
  private pickupTargetZ = -0.9;
  private oppTargetHitTime = 0;
  private oppPlannedError = false;
  private oppWillHitThisBall = false;
  private oppSwingStage: ArmSwingStage = 'ready';
  private oppSwingStageTimer = 0;
  private oppMissBiasX = 0;
  private oppMissBiasZ = 0;
  private oppTargetIK = createDefaultArmIKPose();
  private oppCurrentIK = createDefaultArmIKPose();
  private oppPredScratch = createEmptyPrediction();
  private prevOppBlade = createEmptyBladeWorldTransform();
  private currOppBlade = createEmptyBladeWorldTransform();
  private hasOppBladePrev = false;
  private oppSubPrevBladeCenter = { x: 0, y: 0, z: 0 };
  private oppSubCurrBladeCenter = { x: 0, y: 0, z: 0 };
  private oppBladeCcdScratch: BladePlaneHitCandidate = {
    hit: false,
    t: 1,
    contact: { x: 0, y: 0, z: 0 },
    faceSign: 1,
    distance: Infinity,
    contactGapCm: Infinity,
  };
  private lastLineIndex = new Map<string, number>();
  private recentLineIndices = new Map<string, number[]>();
  private hasSpokenThisPoint = false;
  private subtitle: SubtitleState | null = null;
  private opponentTalking = false;
  private serveHadReceiverHit = false;
  private maxPlayerDeficit = 0;
  private maxOppDeficit = 0;
  private comebackPlayerAnnounced = false;
  private comebackOppAnnounced = false;
  private deuceAnnounced = false;
  private unsubscribeSubtitles: (() => void) | null = null;

  // Player paddle / input state
  private pointerNDC = new THREE.Vector2(0.38, 0.64);
  private prevPointerNDC = new THREE.Vector2(0.38, 0.64);
  private pointerVel = new THREE.Vector2();
  private racketTargetPos = new THREE.Vector3(0.35, TABLE_HEIGHT + 0.25, TABLE_HALF_L + 0.24);
  private racketPos = new THREE.Vector3(0.35, TABLE_HEIGHT + 0.25, TABLE_HALF_L + 0.24);
  private readonly prevRacketPos = new THREE.Vector3(0.35, TABLE_HEIGHT + 0.25, TABLE_HALF_L + 0.24);
  private prevPlayerBlade = createEmptyBladeWorldTransform();
  private currPlayerBlade = createEmptyBladeWorldTransform();
  private hasPlayerBladePrev = false;
  private playerSubPrevBladeCenter = { x: 0, y: 0, z: 0 };
  private playerSubCurrBladeCenter = { x: 0, y: 0, z: 0 };
  private playerBladeCcdScratch: BladePlaneHitCandidate = {
    hit: false,
    t: 1,
    contact: { x: 0, y: 0, z: 0 },
    faceSign: 1,
    distance: Infinity,
    contactGapCm: Infinity,
  };
  private playerPredScratch = createEmptyPrediction();
  private playerSwingHitDone = false;
  private playerSwingTiming: TimingQuality | undefined = undefined;
  private contactGapSumCm = 0;
  private contactGapCount = 0;
  private lastContactGapCm = 0;
  private readonly paddleKinematics = new PaddleKinematics(5);
  private readonly paddleNormalScratch = new THREE.Vector3(0, 0.14, -0.99);
  private playerSwingTimer = 0;
  private playerSwingPower = 0;
  private playerSwingCooldown = 0;
  private hitFeedback: { label: TimingQuality; seq: number } | null = null;
  private hitFeedbackTimer = 0;
  private hitFeedbackSeq = 0;
  private activeTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private touchMovedDist = 0;
  private touchSwipeTriggered = false;
  private lastTvStateKey = '';
  private lastTvUrgentKey = '';
  private pendingTvSyncAt: number | null = null;
  private pendingSmashCalloutTimer: number | null = null;
  private bestRecordedSpeedKmh = loadProfile().bestSpeedKmh;
  private bestRecordedRally = loadProfile().bestRally;
  private keysHeld = new Set<string>();

  // Camera damping
  private camPos = new THREE.Vector3(0, 1.48, 2.75);
  private camLook = new THREE.Vector3(0, 0.92, -0.55);
  private desiredCamPos = new THREE.Vector3(0, 1.48, 2.75);
  private desiredCamLook = new THREE.Vector3(0, 0.92, -0.55);

  // Character editor turntable
  private editorRotY = 0.28;
  private editorDragging = false;
  private editorLastX = 0;

  // Free Roam mode
  private freeRoam: FreeRoamState = createInitialFreeRoamState();
  private freeRoamDragging = false;
  private freeRoamLookTouchId: number | null = null;
  private freeRoamLastX = 0;
  private freeRoamLastY = 0;
  private freeRoamPointerLocked = false;
  private freeRoamLastNearestId: InteractableId | null = null;
  private freeRoamVirtualMove = { forward: 0, strafe: 0, sprint: false };

  // Online multiplayer (host-authoritative + 2 sofa spectators)
  private onlineRole: NetRole | null = null;
  private netClient: SpinRoomNetClient | null = null;
  private onlineRemotePaddle = { x: 0, y: 0.95, z: -1.6, swing: false };
  private onlineHostPaddle = { x: 0, y: 0.95, z: 1.6, swing: false };
  private onlineSnapshotTarget = new THREE.Vector3(0, TABLE_HEIGHT + 0.16, 0);
  private onlineHasSnapshot = false;
  private onlineSpectatorChars: ArticulatedCharacter[] = [];
  private onlineSpectatorCount = 0;

  // Faz 2: Komidin ekipman, dekorasyon, özel tasarım & eşit raket durumu
  private equipmentState: EquipmentStorageState = loadEquipmentState();
  private decorationState: DecorationStorageState = loadDecorationState();
  private customDesign: CustomDesignState = loadCustomDesignState();
  private remoteTableTheme: NetTableCustomTheme | null = null;
  private remoteBallColor: BallColor | null = null;
  private equalRackets = false;
  private clockTickTimer = 0;

  // Faz 3–4: Sürgülü kapı, iskele, adım sesi & Boğaz atmosferi
  private slidingDoorOpen = false;
  private lastStepHalf = -1;
  private ferryHornTimer = 26;
  private ferryWaveCooldown = 0;
  private ferryWaveTimer = 0;
  private ferryHornReplyTimer = -1;
  private readonly ferryHornReplyPos = { x: -24, y: 1.8, z: -12 };
  private readonly _audioFwd = new THREE.Vector3(0, 0, -1);
  private readonly _audioUp = new THREE.Vector3(0, 1, 0);

  // Faz 6: Fotoğraf Modu (Bosphorus Postcard)
  private photoModeActive = false;
  private photoSettings: PhotoModeSettings = { ...DEFAULT_PHOTO_SETTINGS };
  private photoCamState: PhotoCameraState | null = null;
  private photoSavedCam: {
    pos: THREE.Vector3;
    rot: THREE.Euler;
    fov: number;
    exposure: number;
  } | null = null;
  private photoDragActive = false;
  private photoLastX = 0;
  private photoLastY = 0;
  private photoPrevMood: BosphorusMood | null = null;
  private memoryWallPhotos: (string | null)[] = [null, null, null, null];

  // Faz 6b: Bekleme mini oyunları (301 Dart & Boğazda Taş Sektirme)
  private miniGameKind: 'none' | 'dartboard' | 'stone_skip' = 'none';
  private dartSession = new Dart301Session(loadProfile().bestDartDarts ?? null);
  private dartLastHitLabel = '';
  private dartAimBaseX = 0;
  private dartAimBaseY = 0;
  private dartLastSwayX = 0;
  private dartLastSwayY = 0;
  private stoneInFlight = false;
  private stoneGaugePhase = 0;
  private stoneLastSkips: number | null = null;
  private stoneLastDistanceM: number | null = null;
  private stoneBestSkips = loadProfile().bestStoneSkips ?? 0;
  private miniGameHudTimer = 0;

  // Faz 4: Trick Shot / Bardak Devirme modu
  private trickShotScene: TrickShotSceneController;
  private trickShotActive = false;
  private trickShotLevel: TrickShotLevel | null = null;
  private trickShotBallsUsed = 0;
  private trickShotStatus: 'playing' | 'won' | 'failed' = 'playing';
  private trickShotFeedback = '';
  private trickShotFeedbackTimer = 0;
  private trickShotStars = 0;
  private trickShotGrantedCoins = 0;
  private trickShotShotSpinX = 0;
  private trickShotShotSpinZ = 0;
  private trickShotBallInFlight = false;
  private trickShotFlightTimer = 0;
  private weatherFX: WindowWeatherFX;
  private readonly atmCurrent: AtmosphereState = createAtmosphereState();
  private readonly atmTarget: AtmosphereState = createAtmosphereState();
  private atmInitialized = false;
  private atmClockAccum = 0;

  // Faz 6: Slow-Mo Tekrar (Instant Replay) & .webm Klip İndirme
  private readonly replayBuffer = new ReplayRingBuffer();
  private readonly replayScratch: ReplayFrame = {
    t: 0, bx: 0, by: 1, bz: 0, kmh: 0, spinX: 0, spinZ: 0,
    prx: 0, pry: 1, prz: 1.5, pRotX: 0, pRotY: 0, pRotZ: 0, ox: 0, oz: -1.8,
  };
  private replayActive = false;
  private replayElapsed = 0;
  private replayRecorder: ReplayRecorderHandle | null = null;
  private replayRecordError = '';
  private replayHudTimer = 0;
  private replayCurrentKmh = 0;
  private rallyPeakKmh = 0;

  // Faz 3: Eğlence (Party) Modifikatörleri & pooled ikinci top / neon vurguları
  private partyModifiers: PartyModifiers = { ...DEFAULT_PARTY_MODIFIERS };
  private secondBallMesh!: THREE.Mesh;
  private secondBallShadow!: THREE.Mesh;
  private secondBallTrail = new BallTrail();
  private secondBallPos = new THREE.Vector3(-0.22, TABLE_HEIGHT + 0.35, 0);
  private secondBallVel = new THREE.Vector3();
  private secondBallSpinX = 0;
  private secondBallSpinZ = 0;
  private secondBallActive = false;
  private secondBallLastHitter: Side = 'player';
  private secondBallSpawnTimer = 0;
  private neonTableLines!: THREE.LineSegments;
  private neonRacketHalo!: THREE.Mesh;
  private neonActive = false;

  // Timing & lifecycle
  private frameId = 0;
  private pendingFrameKind: 'raf' | 'timeout' | null = null;
  private lastTime = 0;
  private simTime = 0;
  private disposed = false;
  private hudThrottleTimer = 0;
  private lastHudKey = '';
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialOpponent: OpponentProfile,
    initialCharacter: CharacterData,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.selectedOpponent = initialOpponent;
    this.aiPlayStyle = initialSettings.ai_stili ?? 'auto';
    this.characterData = { ...initialCharacter };
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.audio.setEnabled(initialSettings.ses_acik);
    this.audio.setMasterVolume(initialSettings.ses_seviyesi / 100);
    this.audio.setSfxVolume((initialSettings.efekt_sesi ?? 100) / 100);
    this.audio.setVoiceEnabled(initialSettings.sesli_replik);
    this.audio.setSpeechMode(initialSettings.konusma_modu);
    this.audio.setPreferredVoiceURI(initialSettings.secili_ses_uri || '');
    subtitleManager.setEnabled(initialSettings.altyazi_acik);
    this.unsubscribeSubtitles = subtitleManager.subscribe(() => {
      const snap = subtitleManager.getSnapshot();
      this.subtitle = snap ? { speaker: snap.speakerName, text: snap.text, active: true } : null;
      this.emitHud();
    });

    // Detect software WebGL (SwiftShader / llvmpipe / WARP)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // Renderer (crisp AA, high-perf GPU, preserveDrawingBuffer false)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const preset = GRAPHICS_PRESETS[this.settings.grafik_kalitesi];
    const targetDpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    const initialDpr = this.adaptiveDpr.setTarget(
      targetDpr,
      !this.isSoftwareGl && targetDpr > 1,
    );
    this.renderer.setPixelRatio(initialDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // Scene + warm interior horizon fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8b6756);
    this.scene.fog = new THREE.FogExp2(0xd99e75, preset.fogDensity);

    // Procedural PMREM environment map for crisp metallic, glass, and clearcoat reflections
    this.updateEnvironmentMap('sunset');
    this.scene.environmentIntensity = 0.62;

    // Camera (natural 44° first-person FOV, far plane 340m for panoramic Bosphorus vista)
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    const aspect = w / h;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.9 ? 58 : 44, aspect, 0.08, 340);
    this.renderer.setSize(w, h, false);
    this.postFx = new PostFxPipeline(this.renderer, this.scene, this.camera, w, h, initialDpr);

    // Lighting rig: theme-driven lighting (default: warm golden afternoon)
    this.hemiLight = new THREE.HemisphereLight(0xdce6f2, 0x735234, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe0b2, 2.5);
    this.keyLight.position.set(-6.2, 4.0, 1.4);
    this.keyLight.castShadow = !this.isSoftwareGl && preset.shadows;
    this.keyLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
    this.keyLight.shadow.camera.left = -3.3;
    this.keyLight.shadow.camera.right = 3.3;
    this.keyLight.shadow.camera.top = 3.0;
    this.keyLight.shadow.camera.bottom = -1.5;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 11;
    this.keyLight.shadow.bias = -0.0002;
    this.keyLight.shadow.normalBias = 0.012;
    this.keyLight.shadow.radius = 1.6;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xc2d5ea, 0.34);
    this.fillLight.position.set(4.0, 2.6, 3.2);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffebd0, 0.32);
    this.rimLight.position.set(0.5, 2.9, -5.2);
    this.scene.add(this.rimLight);

    // Warm small floor lamp accent light in rear-right lounge corner
    this.lampLight = new THREE.PointLight(0xffc97a, 1.45, 5.5, 2);
    this.lampLight.position.set(1.52, 1.48, -5.05);
    this.scene.add(this.lampLight);

    // Build textures & selected arena (dispose-safe switching supported)
    this.textures = createProceduralTextures(this.renderer);
    this.currentArena = loadArenaState().selected;
    this.room = buildArenaEnvironment(
      this.currentArena,
      this.textures,
      preset.dustCount,
      preset.lightShafts,
    );
    this.room.setQuality?.(this.settings.grafik_kalitesi, this.isSoftwareGl);
    this.scene.add(this.room.group);
    this.trophyShelf.update(loadProfile());
    this.trophyShelf.group.visible = this.currentArena === 'living_room';
    this.scene.add(this.trophyShelf.group);
    this.scene.add(this.trail.mesh);
    this.applyArenaLighting(this.currentArena);
    this.audio.setOutdoorAmbience(this.currentArena === 'sunny_park');

    if (this.settings.masa_temasi !== 'mavi') this.applyTableTheme();
    this.applyAnisotropy(preset.anisotropy);

    // CSS vinyet: GPU maliyeti yok denecek kadar az
    this.vignette = document.createElement('div');
    this.vignette.style.cssText =
      'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 58%,rgba(8,6,10,0.34) 100%)';
    this.container.appendChild(this.vignette);

    // True hierarchical articulated 3D characters (DEFAULT mode!)
    this.opponentChar = createArticulatedCharacter(
      this.textures,
      opponentToCharacterData(this.selectedOpponent),
    );
    this.opponentChar.root.position.copy(this.oppPos);
    this.opponentChar.root.visible = true;
    this.scene.add(this.opponentChar.root);

    this.trickShotScene = new TrickShotSceneController();
    this.scene.add(this.trickShotScene.group);
    this.weatherFX = new WindowWeatherFX(-4.55);
    this.scene.add(this.weatherFX.points);
    this.refreshTrophyShelf();
    this.applyWindowWeather();

    this.editorChar = createArticulatedCharacter(this.textures, this.characterData);
    this.editorChar.root.position.set(-0.78, 0, 1.35);
    this.editorChar.root.rotation.y = this.editorRotY;
    this.editorChar.root.visible = false;
    this.scene.add(this.editorChar.root);

    this.stage = new CutsceneStage(this.textures, this.characterData);
    this.stage.select(this.selectedOpponent.id);
    this.syncStageRoomHooks();
    this.stage.setAudioCues({
      onDrawerOpen: () => this.audio.playDrawerSlide(true),
      onDrawerClose: () => this.audio.playDrawerSlide(false),
      onPostSelectDone: () => this.finishPostSelectToMatch(),
    });
    this.scene.add(this.stage.group);

    // First-person foreground player racket + right hand
    this.fpRacket = buildFirstPersonRacket(
      this.textures,
      this.characterData.raket_stili,
      this.characterData.ten_rengi,
      this.characterData.aksesuar_stili === 3,
    );
    this.fpRacket.group.position.set(0.32, TABLE_HEIGHT + 0.14, TABLE_HALF_L + 0.25);
    this.fpRacket.group.visible = false;
    this.scene.add(this.fpRacket.group);
    this.applyEquipmentAndDecorations();

    // Table tennis ball + grounded soft shadow disc
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.02,
      emissive: 0xffffff,
      emissiveIntensity: 0.06,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.position.copy(this.ballPos);
    // Ezilme yalnızca render matrisine uygulanır; fizik küresi ve scale değişmez
    const mesh = this.ballMesh;
    mesh.updateMatrix = () => {
      THREE.Mesh.prototype.updateMatrix.call(mesh);
      applySquashToMatrix(mesh.matrix.elements, this.squashAxis, this.squashAmount);
    };
    this.scene.add(this.ballMesh);
    this.applyBallColorVisual();

    this.ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.11),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowDisc,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(this.ballPos.x, TABLE_HEIGHT + 0.004, this.ballPos.z);
    this.scene.add(this.ballShadow);

    // Pooled second ball for Party "Çift Top" modifier (zero GC)
    const ball2Mat = new THREE.MeshStandardMaterial({
      color: 0xffd1e6,
      roughness: 0.24,
      metalness: 0.04,
      emissive: 0xff2e93,
      emissiveIntensity: 0.25,
    });
    this.secondBallMesh = new THREE.Mesh(ballGeo, ball2Mat);
    this.secondBallMesh.castShadow = true;
    this.secondBallMesh.visible = false;
    this.scene.add(this.secondBallMesh);

    this.secondBallShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.11),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowDisc,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    this.secondBallShadow.rotation.x = -Math.PI / 2;
    this.secondBallShadow.visible = false;
    this.scene.add(this.secondBallShadow);
    this.scene.add(this.secondBallTrail.mesh);

    // Pooled Neon table border/net wireframe & racket rim glow (zero GC)
    const hw = TABLE_HALF_W + 0.004;
    const hl = TABLE_HALF_L + 0.004;
    const ty = TABLE_HEIGHT + 0.006;
    const neonPts = new Float32Array([
      -hw, ty, -hl, hw, ty, -hl,
      hw, ty, -hl, hw, ty, hl,
      hw, ty, hl, -hw, ty, hl,
      -hw, ty, hl, -hw, ty, -hl,
      0, ty, -hl, 0, ty, hl,
      -hw, ty, 0, hw, ty, 0,
      -hw, ty + 0.15, 0, hw, ty + 0.15, 0,
    ]);
    const neonGeo = new THREE.BufferGeometry();
    neonGeo.setAttribute('position', new THREE.BufferAttribute(neonPts, 3));
    const neonMat = new THREE.LineBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.95 });
    this.neonTableLines = new THREE.LineSegments(neonGeo, neonMat);
    this.neonTableLines.visible = false;
    this.scene.add(this.neonTableLines);

    const haloGeo = new THREE.TorusGeometry(0.082, 0.005, 8, 28);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.neonRacketHalo = new THREE.Mesh(haloGeo, haloMat);
    this.neonRacketHalo.position.set(0, 0.125, 0);
    this.neonRacketHalo.visible = false;
    this.fpRacket.racket.add(this.neonRacketHalo);

    // Pre-allocated particle ring buffer (zero GC)
    const pGeo = new THREE.SphereGeometry(0.011, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xfff5d6,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.3,
      });
    }

    // Pre-allocated subtle stylized ball speed trail (zero GC)
    const trailGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.72, 10, 8);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(trailGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailNodes.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.14,
      });
    }

    // Pre-allocated subtle table bounce ring ripples (zero GC)
    const ringGeo = new THREE.RingGeometry(0.022, 0.038, 22);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff8e6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.bounceRings.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.28,
      });
    }
    this.bounceMarks = new TableBounceMarksPool(this.scene, this.textures.bounceMarkMap);

    // Bind events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Snap initial title camera
    this.updateCameraTargets();
    this.camPos.copy(this.desiredCamPos);
    this.camLook.copy(this.desiredCamLook);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Load persisted audio & optional custom .glb models asynchronously
    this.audio.subscribeClipChanges(() => this.notifyAssetsChanged());
    void this.loadAllCharacterAssets();
    void this.audio.loadPersistedAssets();

    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private notifyAssetsChanged(): void {
    this.assetListeners.forEach((cb) => cb());
  }

  public subscribeAssetChanges(cb: () => void): () => void {
    this.assetListeners.add(cb);
    return () => {
      this.assetListeners.delete(cb);
    };
  }

  private async loadAllCharacterAssets(): Promise<void> {
    const keys: CharacterKey[] = ['deniz', 'can', 'kerem', 'player'];
    await Promise.all(keys.map((key) => this.loadCharacterGlbForKey(key)));
    if (!this.disposed) {
      this.syncCharacterVisibility();
      this.notifyAssetsChanged();
    }
  }

  private async loadCharacterGlbForKey(key: CharacterKey): Promise<void> {
    const stored = await getStoredCharacterGlb(key);
    if (stored) {
      const model = await loadGlbFromBlob(stored.blob, { castShadow: true, receiveShadow: true }, stored.fileName);
      if (model && !this.disposed) {
        this.registerGlbModel(key, model, stored.fileName);
        return;
      }
    }
    const staticUrl = `/models/${key}.glb`;
    const staticModel = await loadOptionalGlb(staticUrl, { castShadow: true, receiveShadow: true });
    if (staticModel && !this.disposed) {
      this.registerGlbModel(key, staticModel, `${key}.glb`);
    }
  }

  private registerGlbModel(key: CharacterKey, model: LoadedModel, fileName: string): void {
    const prev = this.glbModels[key];
    if (prev) {
      this.scene.remove(prev.scene);
      disposeLoadedModel(prev);
    }

    normalizeHumanoidGlb(model.scene, 1.76);
    model.scene.userData.baseY = model.scene.position.y;
    if (key === 'player') {
      model.scene.position.x = -0.78;
      model.scene.position.z = 1.35;
      model.scene.rotation.y = this.editorRotY;
    } else {
      model.scene.position.x = this.oppPos.x;
      model.scene.position.z = this.oppPos.z;
    }
    model.scene.visible = false;
    playMatchingGlbClip(model, 'idle');
    this.scene.add(model.scene);
    this.glbModels[key] = model;
    this.glbNames[key] = fileName;
  }

  private syncCharacterVisibility(): void {
    const onStage =
      this.mode === 'title' ||
      this.mode === 'freeroam' ||
      Boolean(this.stage?.isPostSelectRunning);
    if (this.stage) this.stage.group.visible = onStage;
    const inEditor = this.mode === 'editor';
    const renderMode = this.settings.karakter_modu;

    // Hide all GLB models first
    (['can', 'deniz', 'kerem', 'player'] as CharacterKey[]).forEach((k) => {
      const m = this.glbModels[k];
      if (m) m.scene.visible = false;
    });

    if (inEditor) {
      this.opponentChar.root.visible = false;
      const useGlb = renderMode === 'glb' && Boolean(this.glbModels.player);
      if (useGlb && this.glbModels.player) {
        this.glbModels.player.scene.visible = true;
      }
      this.editorChar.root.visible = !useGlb;
    } else if (this.trickShotActive) {
      this.editorChar.root.visible = false;
      this.opponentChar.root.visible = false;
    } else {
      this.editorChar.root.visible = false;
      const oppKey = this.selectedOpponent.id;
      const useGlb = renderMode === 'glb' && Boolean(this.glbModels[oppKey]);
      if (useGlb && this.glbModels[oppKey]) {
        this.glbModels[oppKey]!.scene.visible = true;
      }
      this.opponentChar.root.visible = !useGlb;
      if (onStage) {
        this.opponentChar.root.visible = false;
        const glb = this.glbModels[oppKey];
        if (glb) glb.scene.visible = false;
      }
    }

    const showSpectators =
      this.onlineRole !== null &&
      this.currentArena === 'living_room' &&
      (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover');
    const visibleSpecs = showSpectators
      ? Math.max(0, Math.min(2, this.onlineSpectatorCount - (this.onlineRole === 'spectator' ? 1 : 0)))
      : 0;
    for (let i = 0; i < this.onlineSpectatorChars.length; i++) {
      this.onlineSpectatorChars[i].root.visible = i < visibleSpecs;
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.cancelScheduledFrame();
    this.clearDialogueAndTimers(false);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked !== this.freeRoamPointerLocked) {
      this.freeRoamPointerLocked = locked;
      this.callbacks.onFreeRoamUpdate?.(this.freeRoam.nearest, locked);
    }
  };

  public releasePointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.freeRoamPointerLocked = false;
    this.freeRoamDragging = false;
  }

  public requestFreeRoamPointerLock(): void {
    if (this.mode !== 'freeroam') return;
    if (document.pointerLockElement === this.renderer.domElement) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // tarayıcı jest gerektiriyorsa sessiz geç
    }
  }

  public setFreeRoamVirtualMove(forward: number, strafe: number, sprint = false): void {
    this.freeRoamVirtualMove.forward = forward;
    this.freeRoamVirtualMove.strafe = strafe;
    this.freeRoamVirtualMove.sprint = sprint;
  }

  public triggerFreeRoamInteract(): void {
    if (this.mode !== 'freeroam' || !this.freeRoam.nearest) return;
    this.releasePointerLock();
    this.callbacks.onFreeRoamInteract?.(this.freeRoam.nearest.id);
  }

  private bindEvents(): void {
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onWheel = (e: WheelEvent): void => {
    if (!this.photoModeActive || !this.photoCamState) return;
    e.preventDefault();
    const nextFov = THREE.MathUtils.clamp(this.photoCamState.fov + e.deltaY * 0.03, 28, 72);
    this.photoCamState.fov = nextFov;
    this.photoSettings = { ...this.photoSettings, fov: Math.round(nextFov) };
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.pointerVel.set(0, 0);
    this.editorDragging = false;
    this.freeRoamDragging = false;
    this.freeRoamLookTouchId = null;
    this.freeRoamVirtualMove.forward = 0;
    this.freeRoamVirtualMove.strafe = 0;
    this.freeRoamVirtualMove.sprint = false;
    this.activeTouchId = null;
    this.touchSwipeTriggered = false;
    this.lastTime = performance.now();
  };

  private updatePointerFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const fpsDamp = this.settings.kamera_acisi === 'birinci' ? 0.88 : 1;
    const mouseScale = ((this.settings.fare_hassasiyet ?? 100) / 100) * fpsDamp;
    const rawX = ((clientX - rect.left) / w) * 2 - 1;
    const rawY = -((clientY - rect.top) / h) * 2 + 1;
    this.prevPointerNDC.copy(this.pointerNDC);
    this.pointerNDC.x = THREE.MathUtils.clamp(rawX * mouseScale, -1, 1);
    this.pointerNDC.y = THREE.MathUtils.clamp(rawY * (0.65 + 0.35 * mouseScale), -1, 1);
    this.pointerVel.set(
      (this.pointerNDC.x - this.prevPointerNDC.x) * 40,
      (this.pointerNDC.y - this.prevPointerNDC.y) * 40,
    );
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.photoModeActive && this.photoCamState) {
      if (this.photoDragActive) {
        const dx = e.clientX - this.photoLastX;
        const dy = e.clientY - this.photoLastY;
        this.photoLastX = e.clientX;
        this.photoLastY = e.clientY;
        this.photoCamState.yaw -= dx * 0.004;
        this.photoCamState.pitch = THREE.MathUtils.clamp(
          this.photoCamState.pitch - dy * 0.004,
          -1.1,
          1.1,
        );
      }
      return;
    }

    if (e.pointerType === 'touch') {
      const touchSens = this.settings.dokunmatik_hassasiyet ?? 100;
      if (this.mode === 'playing' && this.activeTouchId === e.pointerId) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const dx = e.clientX - this.lastTouchX;
        const dy = e.clientY - this.lastTouchY;
        this.lastTouchX = e.clientX;
        this.lastTouchY = e.clientY;
        this.touchMovedDist += Math.hypot(dx, dy);
        const fpsDamp = this.settings.kamera_acisi === 'birinci' ? 0.88 : 1;
        const delta = computeTouchPaddleDelta(
          dx,
          dy,
          Math.max(320, rect.width),
          Math.max(240, rect.height),
          touchSens * fpsDamp,
        );
        this.prevPointerNDC.copy(this.pointerNDC);
        this.pointerNDC.x = THREE.MathUtils.clamp(this.pointerNDC.x + delta.ndcDx, -1, 1);
        this.pointerNDC.y = THREE.MathUtils.clamp(this.pointerNDC.y + delta.ndcDy, -0.85, 0.85);
        this.pointerVel.set(delta.velX, delta.velY);

        if (
          !this.touchSwipeTriggered &&
          this.playerSwingCooldown <= 0 &&
          shouldTriggerSwipeHit(delta.velX, delta.velY, this.touchMovedDist)
        ) {
          this.touchSwipeTriggered = true;
          this.audio.unlock();
          this.triggerPlayerAction();
        }
      } else if (this.mode === 'editor' && this.editorDragging) {
        const dx = e.clientX - this.editorLastX;
        this.editorLastX = e.clientX;
        this.editorRotY += dx * 0.011;
      } else if (
        this.mode === 'freeroam' &&
        this.freeRoamDragging &&
        (this.freeRoamLookTouchId === null || this.freeRoamLookTouchId === e.pointerId)
      ) {
        const dx = e.clientX - this.freeRoamLastX;
        const dy = e.clientY - this.freeRoamLastY;
        this.freeRoamLastX = e.clientX;
        this.freeRoamLastY = e.clientY;
        applyFreeRoamLook(this.freeRoam, dx, dy, 0.0042 * (touchSens / 100));
      }
      return;
    }

    if (this.mode === 'freeroam') {
      if (this.miniGameKind !== 'none') {
        this.updatePointerFromClient(e.clientX, e.clientY);
        this.dartAimBaseX = THREE.MathUtils.clamp(this.pointerNDC.x * 1.12, -1.08, 1.08);
        this.dartAimBaseY = THREE.MathUtils.clamp(this.pointerNDC.y * 1.08, -1.08, 1.08);
        return;
      }
      const mouseScale = (this.settings.fare_hassasiyet ?? 100) / 100;
      if (this.freeRoamPointerLocked) {
        applyFreeRoamLook(this.freeRoam, e.movementX, e.movementY, 0.0022 * mouseScale);
      } else if (this.freeRoamDragging) {
        const dx = e.clientX - this.freeRoamLastX;
        const dy = e.clientY - this.freeRoamLastY;
        this.freeRoamLastX = e.clientX;
        this.freeRoamLastY = e.clientY;
        applyFreeRoamLook(this.freeRoam, dx, dy, 0.0032 * mouseScale);
      }
      return;
    }

    this.updatePointerFromClient(e.clientX, e.clientY);

    if (this.mode === 'editor' && this.editorDragging) {
      const dx = e.clientX - this.editorLastX;
      this.editorLastX = e.clientX;
      this.editorRotY += dx * 0.011;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, select, [data-ui-interactive="true"]')) {
      return;
    }

    if (this.photoModeActive) {
      this.photoDragActive = true;
      this.photoLastX = e.clientX;
      this.photoLastY = e.clientY;
      return;
    }

    if (this.mode === 'freeroam') {
      if (this.miniGameKind === 'dartboard') {
        this.updatePointerFromClient(e.clientX, e.clientY);
        this.dartAimBaseX = THREE.MathUtils.clamp(this.pointerNDC.x * 1.12, -1.08, 1.08);
        this.dartAimBaseY = THREE.MathUtils.clamp(this.pointerNDC.y * 1.08, -1.08, 1.08);
        this.throwMiniGameDart();
        return;
      }
      if (this.miniGameKind === 'stone_skip') {
        this.throwMiniGameStone();
        return;
      }
      if (e.pointerType === 'touch') {
        if (this.freeRoamLookTouchId === null) {
          this.freeRoamLookTouchId = e.pointerId;
          this.freeRoamDragging = true;
          this.freeRoamLastX = e.clientX;
          this.freeRoamLastY = e.clientY;
        }
        return;
      }
      this.freeRoamDragging = true;
      this.freeRoamLastX = e.clientX;
      this.freeRoamLastY = e.clientY;
      if (e.pointerType === 'mouse' && document.pointerLockElement !== this.renderer.domElement) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // Iframe içinde Pointer Lock engellenirse sürükleme ile bakış devam eder
        }
      }
      return;
    }

    if (e.pointerType === 'touch') {
      if (this.mode === 'editor') {
        const inPreviewArea =
          window.innerWidth < 640
            ? e.clientY < window.innerHeight * 0.5
            : e.clientX < window.innerWidth * 0.64;
        if (inPreviewArea) {
          this.editorDragging = true;
          this.editorLastX = e.clientX;
        }
        return;
      }
      if (this.mode === 'playing') {
        this.activeTouchId = e.pointerId;
        this.lastTouchX = e.clientX;
        this.lastTouchY = e.clientY;
        this.touchMovedDist = 0;
        this.touchSwipeTriggered = false;
      }
      return;
    }

    this.updatePointerFromClient(e.clientX, e.clientY);

    if (this.mode === 'editor') {
      // Allow dragging on the open preview area (top half on mobile, left 64% on desktop)
      const inPreviewArea =
        window.innerWidth < 640
          ? e.clientY < window.innerHeight * 0.5
          : e.clientX < window.innerWidth * 0.64;
      if (inPreviewArea) {
        this.editorDragging = true;
        this.editorLastX = e.clientX;
      }
      return;
    }

    if (this.mode === 'playing') {
      this.triggerPlayerAction();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.photoDragActive = false;
    this.editorDragging = false;
    if (e.pointerType !== 'touch' || this.freeRoamLookTouchId === e.pointerId) {
      this.freeRoamDragging = false;
      this.freeRoamLookTouchId = null;
    }
    if (e.pointerType === 'touch' && this.activeTouchId === e.pointerId) {
      if (this.mode === 'playing' && !this.touchSwipeTriggered && this.touchMovedDist < 10) {
        this.triggerPlayerAction();
      }
      this.activeTouchId = null;
      this.touchSwipeTriggered = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      const activeTag = document.activeElement?.tagName;
      const focusedButton = activeTag === 'BUTTON';
      const skipPrevent =
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        (focusedButton && (this.mode === 'title' || e.code === 'Space'));
      if (!skipPrevent) {
        e.preventDefault();
      }
    }
    this.keysHeld.add(e.code);

    if (this.photoModeActive) {
      return;
    }

    if (
      this.mode === 'freeroam' &&
      this.miniGameKind !== 'none' &&
      !e.repeat &&
      !(e.target as HTMLElement | null)?.closest('input, textarea, select')
    ) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.exitMiniGame();
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (this.miniGameKind === 'dartboard') this.throwMiniGameDart();
        else if (this.miniGameKind === 'stone_skip') this.throwMiniGameStone();
        return;
      }
    }

    if (
      this.mode === 'freeroam' &&
      this.miniGameKind === 'none' &&
      e.code === 'KeyE' &&
      !e.repeat &&
      !(e.target as HTMLElement | null)?.closest('input, textarea, select')
    ) {
      e.preventDefault();
      this.triggerFreeRoamInteract();
      return;
    }

    if (
      this.mode === 'playing' &&
      e.key.toLowerCase() === 'q' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !(e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      this.juggleBall();
    }

    if (
      this.mode === 'playing' &&
      e.code === 'KeyC' &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !(e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      e.preventDefault();
      this.cycleCameraView();
      return;
    }

    if (
      this.mode === 'playing' &&
      (e.code === 'Space' || e.code === 'Enter') &&
      !(e.target as HTMLElement | null)?.closest('button')
    ) {
      this.audio.unlock();
      this.triggerPlayerAction();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private clearDialogueAndTimers(emit = false, reason = 'clear', deferSpeechCancel = false): void {
    this.audio.stopSpeech(deferSpeechCancel);
    this.opponentTalking = false;
    this.opponentChar.resetFaceSpeech?.();
    const hadSub = this.subtitle !== null || subtitleManager.getSnapshot() !== null;
    subtitleManager.clear(reason);
    this.subtitle = null;
    if (emit && hadSub) {
      this.emitHud();
    }
  }

  private transitionFlowState(next: GameFlowState, reason: string): void {
    if (this.flowState === next) return;
    const prev = this.flowState;
    this.flowState = next;
    this.flowPhaseTimer = 0;
    console.info(`[FlowState] ${prev} -> ${next} (${reason})`);
  }

  private canJuggle(): boolean {
    return this.mode === 'playing' && this.flowState === 'WAIT_SERVE' && this.server === 'player';
  }

  /** Ön lastiğin tam ortasına oturan topun dünya konumu */
  private updateJuggleAnchor(): THREE.Vector3 {
    const racket = this.fpRacket.racket;
    this.fpRacket.group.updateMatrixWorld(true);
    racket.localToWorld(this.juggleAnchor.set(0, 0.125, 0.0085));
    const normal = _v1.set(0, 0, 1).applyQuaternion(racket.getWorldQuaternion(_q1));
    return this.juggleAnchor.addScaledVector(normal, BALL_RADIUS);
  }

  public juggleBall(): void {
    if (!this.canJuggle() || !this.juggle.press(this.updateJuggleAnchor().y)) return;
    this.shotSpeed.show = false;
    this.trail.clear();
    this.audio.unlock();
    this.audio.playJuggle(this.juggle.count);
    this.juggleFlick = 0.2;
    recordDaily({ juggle: this.juggle.count });
    this.emitHud();
  }

  private registerShot(countsAsHit: boolean, emit = true): void {
    const kmh = Math.round(THREE.MathUtils.clamp(this.ballVel.length() * 3.6 * SPEED_SCALE, 20, 130));
    if (countsAsHit) {
      this.stats.hit(kmh / 3.6);
      if (this.lastHitter === 'player') {
        this.stats.recordPlayerShot(kmh, this.ballSpinX);
      } else {
        this.stats.recordOpponentSpin(this.ballSpinX);
      }
    } else {
      this.trail.clear();
      this.stats.speed(kmh / 3.6);
      if (this.lastHitter === 'opponent') {
        this.stats.recordOpponentSpin(this.ballSpinX);
      }
    }
    this.shotSpeed = { kmh, seq: this.shotSpeed.seq + 1, show: true };
    if (countsAsHit) {
      this.rallyPeakKmh = Math.max(this.rallyPeakKmh, kmh);
    }
    if (kmh > this.bestRecordedSpeedKmh || this.stats.maxRally > this.bestRecordedRally) {
      this.bestRecordedSpeedKmh = Math.max(this.bestRecordedSpeedKmh, kmh);
      this.bestRecordedRally = Math.max(this.bestRecordedRally, this.stats.maxRally);
      recordProfileRecords({ speedKmh: this.bestRecordedSpeedKmh, rally: this.bestRecordedRally });
    }
    if (this.lastHitter === 'player' && (kmh >= 120 || this.stats.maxRally >= 20)) {
      const ach = recordAchievementMetrics({ smashKmh: kmh, rally: this.stats.maxRally });
      if (ach.newlyUnlocked.length > 0) this.refreshTrophyShelf();
    }
    if (emit) {
      this.emitHud();
    }
  }

  private resetJuggle(): void {
    this.shotSpeed.show = false;
    this.trail.clear();
    this.juggle.reset();
    this.juggleFlick = 0;
    this.juggleTilt = 0;
  }

  public setOnlineSession(
    role: NetRole | null,
    client: SpinRoomNetClient | null,
    serverMatchId: string | null = null,
  ): void {
    this.onlineRole = role;
    this.netClient = client;
    this.onlineMatchId = serverMatchId;
    this.onlineRewardPending = false;
    this.onlineRewardRejectedMsg = null;
    this.lastCoinReward = null;
    this.onlineHasSnapshot = false;
    this.onlineRemotePaddle = { x: 0, y: 0.95, z: -1.6, swing: false };
    this.onlineHostPaddle = { x: 0, y: 0.95, z: 1.6, swing: false };
    if (!role) {
      this.equalRackets = false;
      this.onlineSpectatorCount = 0;
      this.onlineMatchId = null;
    }
    this.fpRacket.group.visible =
      role !== 'spectator' &&
      (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover');
    this.syncCharacterVisibility();
    this.updateCameraTargets();
  }

  public setOnlineSpectators(count: number): void {
    this.onlineSpectatorCount = Math.max(0, Math.min(2, Math.floor(count)));
    const seats: Array<[number, number]> = [
      [2.24, -4.98],
      [2.24, -3.82],
    ];
    while (this.onlineSpectatorChars.length < 2) {
      const idx = this.onlineSpectatorChars.length;
      const oppPreset = OPPONENTS[(idx === 0 ? 0 : 2) % OPPONENTS.length];
      const ch = createArticulatedCharacter(this.textures, opponentToCharacterData(oppPreset));
      ch.root.traverse((o) => {
        o.castShadow = false;
      });
      ch.setRacketVisible(false);
      ch.root.position.set(seats[idx][0], 0, seats[idx][1]);
      ch.root.rotation.set(0, -Math.PI / 2, 0);
      ch.setPoseSeated(idx * 1.3, idx, false);
      ch.root.visible = false;
      this.scene.add(ch.root);
      this.onlineSpectatorChars.push(ch);
    }
    this.syncCharacterVisibility();
  }

  public startTrickShotLevel(levelId: number): void {
    this.onlineRole = null;
    this.netClient = null;
    if (this.neonActive) {
      this.applyNeonDarkRoom(false);
    }
    this.partyModifiers = { ...DEFAULT_PARTY_MODIFIERS };
    this.applyBallScaleVisual();

    const lvl = getTrickShotLevel(levelId);
    this.trickShotActive = true;
    this.trickShotLevel = lvl;
    this.trickShotBallsUsed = 0;
    this.trickShotStatus = 'playing';
    this.trickShotFeedback = '';
    this.trickShotFeedbackTimer = 0;
    this.trickShotStars = 0;
    this.trickShotGrantedCoins = 0;
    this.trickShotBallInFlight = false;
    this.trickShotFlightTimer = 0;
    this.trickShotScene.loadLevel(lvl);

    this.clearVisualEffects();
    this.resetJuggle();
    this.server = 'player';
    this.lastHitter = 'player';
    this.ballInFloorPickup = false;
    this.ballPickupHeld = false;
    this.placeBallForServe();
    this.matchPhase = 'servis';
    this.transitionFlowState('WAIT_SERVE', 'trickshot_start');
    this.setMode('playing');
    this.syncCharacterVisibility();
    this.emitTrickShotHud();
    const spinHint = describeSpinRequirement(lvl.requiredSpin, SPIN_REQ_LABELS[lvl.requiredSpin]);
    this.speakEventLine(
      'spiker',
      'Spiker',
      spinHint ? `${lvl.title}: ${spinHint}` : `${lvl.title}: ${lvl.hint}`,
      'normal',
      `trickshot:start:${lvl.id}`,
    );
  }

  public retryTrickShot(): void {
    if (!this.trickShotLevel) return;
    this.startTrickShotLevel(this.trickShotLevel.id);
  }

  public stopTrickShot(): void {
    if (!this.trickShotActive) return;
    this.clearDialogueAndTimers(false, 'trickshot_stop');
    this.trickShotActive = false;
    this.trickShotLevel = null;
    this.trickShotBallInFlight = false;
    this.trickShotScene.hide();
    this.callbacks.onTrickShotUpdate?.(null);
    this.syncCharacterVisibility();
  }

  public shootTrickShotBall(): void {
    if (!this.trickShotActive || !this.trickShotLevel || this.mode !== 'playing') return;
    if (this.trickShotStatus !== 'playing' || this.trickShotBallInFlight) return;
    if (this.trickShotBallsUsed >= this.trickShotLevel.ballLimit) return;

    this.unlockAudio();
    this.clearVisualEffects();
    this.trickShotBallsUsed += 1;
    this.trickShotBallInFlight = true;
    this.trickShotFlightTimer = 0;
    this.playerSwingTimer = 0.24;
    this.playerSwingCooldown = 0.16;

    const startX = THREE.MathUtils.clamp(this.pointerNDC.x * 0.72, -0.68, 0.68);
    const startY = TABLE_HEIGHT + 0.24 + THREE.MathUtils.clamp(this.pointerNDC.y * 0.14, -0.06, 0.16);
    const startZ = TABLE_HALF_L - 0.08;
    this.ballPos.set(startX, startY, startZ);

    // Derive spin from pointer swing velocity and vertical racket angle
    const pVelX = this.pointerVel.x;
    const pVelY = this.pointerVel.y;
    let spinX = THREE.MathUtils.clamp(pVelY * 0.04 + (this.pointerNDC.y - 0.12) * 0.75, -1.6, 1.8);
    let spinZ = THREE.MathUtils.clamp(pVelX * 0.075, -2.0, 2.0);
    // Gentle keyboard helpers for spin requirements when mouse isn't flicked sharply
    if (this.keysHeld.has('KeyQ')) spinZ = -1.25;
    if (this.keysHeld.has('KeyE')) spinZ = 1.25;
    if (this.trickShotLevel.requiredSpin === 'backspin' && Math.abs(pVelY) < 0.5 && this.pointerNDC.y < 0.22) {
      spinX = -0.65;
    }

    this.ballSpinX = spinX;
    this.ballSpinZ = spinZ;
    this.trickShotShotSpinX = spinX;
    this.trickShotShotSpinZ = spinZ;

    // Aim target directly from cursor NDC onto opponent half
    const targetX = THREE.MathUtils.clamp(this.pointerNDC.x * 0.68, -TABLE_HALF_W + 0.08, TABLE_HALF_W - 0.08);
    const depthNorm = THREE.MathUtils.clamp((this.pointerNDC.y + 0.6) / 1.4, 0, 1);
    const targetZ = THREE.MathUtils.lerp(-0.55, -TABLE_HALF_L + 0.14, depthNorm);
    const flightTime = THREE.MathUtils.lerp(0.56, 0.72, depthNorm);
    const g = 9.81;
    const vx = (targetX - startX) / flightTime;
    const vz = (targetZ - startZ) / flightTime;
    const targetY = TABLE_HEIGHT + 0.08;
    const vy = (targetY - startY + 0.5 * g * flightTime * flightTime) / flightTime;

    this.ballVel.set(vx, Math.max(1.5, Math.min(4.8, vy)), vz);
    this.lastHitter = 'player';
    this.audio.playRacketHit(0.85, false, spinZ, this.ballPos);
    this.spawnBurst(startX, startY, startZ, 5);
    this.emitTrickShotHud();
  }

  private emitTrickShotHud(): void {
    if (!this.trickShotActive || !this.trickShotLevel) return;
    const prog = this.trickShotScene.getProgress();
    const ballsLeft = Math.max(0, this.trickShotLevel.ballLimit - this.trickShotBallsUsed);
    this.callbacks.onTrickShotUpdate?.({
      levelId: this.trickShotLevel.id,
      title: this.trickShotLevel.title,
      hint: this.trickShotLevel.hint,
      requiredSpin: this.trickShotLevel.requiredSpin,
      ballsLeft,
      ballsLimit: this.trickShotLevel.ballLimit,
      ballsUsed: this.trickShotBallsUsed,
      cupsHit: prog.cupsHit,
      cupsTotal: prog.cupsTotal,
      ringsHit: prog.ringsHit,
      ringsTotal: prog.ringsTotal,
      status: this.trickShotStatus,
      stars: this.trickShotStars,
      feedback: this.trickShotFeedback || undefined,
      grantedCoins: this.trickShotGrantedCoins || undefined,
    });
  }

  private stepTrickShot(dt: number): void {
    if (!this.trickShotLevel) return;
    this.trickShotScene.update(dt, this.simTime);

    if (this.trickShotFeedbackTimer > 0) {
      this.trickShotFeedbackTimer -= dt;
      if (this.trickShotFeedbackTimer <= 0) {
        this.trickShotFeedback = '';
        this.emitTrickShotHud();
      }
    }

    if (!this.trickShotBallInFlight) {
      const aimX = THREE.MathUtils.clamp(this.pointerNDC.x * 0.72, -0.68, 0.68);
      const aimY = TABLE_HEIGHT + 0.24 + THREE.MathUtils.clamp(this.pointerNDC.y * 0.14, -0.06, 0.16);
      this.ballPos.set(aimX, aimY, TABLE_HALF_L - 0.08);
      this.ballMesh.position.copy(this.ballPos);
      this.ballShadow.position.set(aimX, TABLE_HEIGHT + 0.004, TABLE_HALF_L - 0.08);
      this.ballShadow.visible = true;
      return;
    }

    const spinOk = spinMatchesRequirement(
      this.trickShotLevel.requiredSpin,
      this.trickShotShotSpinX,
      this.trickShotShotSpinZ,
    );
    let endShot = false;
    let lastCheck = this.trickShotScene.getProgress();
    const alpha = this.stepper.advance(dt, (subDt) => {
      const prevX = this.ballPos.x;
      const prevY = this.ballPos.y;
      const prevZ = this.ballPos.z;
      this.prevBallPos.copy(this.ballPos);
      this.spinBallVisual(subDt);

      integrateBall(
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        subDt,
        this.ballSpinX,
        1.15,
        1,
        1,
      );

      const netRes = checkNetCollision(
        prevY,
        prevZ,
        this.ballPos,
        this.ballVel,
        prevX,
        this.ballSpinZ,
      );
      if (netRes.hit) this.audio.playNetTouch(this.ballPos);

      const bounce = bounceOnTable(
        prevY,
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        this.ballSpinX,
        BALL_RADIUS,
      );
      if (bounce) {
        this.ballSpinZ = bounce.spinZ;
        this.ballSpinX = bounce.spinX;
        this.audio.playTableBounce(
          THREE.MathUtils.clamp(bounce.impact / 5, 0.25, 0.9),
          this.ballSpinZ,
          this.ballPos,
        );
        this.spawnBounceRing(this.ballPos.x, this.ballPos.z, this.ballSpinZ, this.ballVel.lengthSq(), this.ballSpinX);
        this.bounceMarks.spawn(
          {
            x: this.ballPos.x,
            z: this.ballPos.z,
            velX: this.ballVel.x,
            velZ: this.ballVel.z,
            speedSq: this.ballVel.lengthSq(),
            spinX: this.ballSpinX,
            spinZ: this.ballSpinZ,
            impact: bounce.impact,
            halfWidth: TABLE_HALF_W,
            halfLength: TABLE_HALF_L,
          },
          TABLE_HEIGHT,
        );
      }

      const chk = this.trickShotScene.checkBall(
        { x: prevX, y: prevY, z: prevZ },
        this.ballPos,
        this.ballVel,
        BALL_RADIUS,
        spinOk,
      );
      lastCheck = chk;

      if (chk.hitObstacle) {
        this.audio.playTableBounce(0.65, 0, this.ballPos);
        this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, 4);
      }
      if (chk.hitCup) {
        this.audio.playCupKnock();
        this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, 8);
        this.trickShotFeedback = 'Bardak Devrildi!';
        this.trickShotFeedbackTimer = 1.1;
        this.emitTrickShotHud();
        this.speakEventLine('spiker', 'Spiker', pickRandomLine(TRICK_SHOT_LINES.cupHit).text, 'low', 'trickshot:cup', 1800);
      }
      if (chk.hitRing) {
        this.audio.playRingPass();
        this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, 10);
        this.trickShotFeedback = 'Halkadan Geçti!';
        this.trickShotFeedbackTimer = 1.1;
        this.emitTrickShotHud();
        this.speakEventLine('spiker', 'Spiker', pickRandomLine(TRICK_SHOT_LINES.ringHit).text, 'low', 'trickshot:ring', 1800);
      }
      if (chk.spinRejected && !this.trickShotFeedback) {
        const reqLabel = SPIN_REQ_LABELS[this.trickShotLevel!.requiredSpin];
        this.trickShotFeedback = `Gerekli: ${reqLabel}`;
        this.trickShotFeedbackTimer = 1.4;
        this.emitTrickShotHud();
        const spinHint = describeSpinRequirement(this.trickShotLevel!.requiredSpin, reqLabel);
        if (spinHint) {
          this.speakEventLine('spiker', 'Spiker', spinHint, 'normal', 'trickshot:spin', 2500);
        }
      }

      if (chk.allCleared) {
        endShot = true;
        return false;
      }

      if (
        this.ballPos.y <= BALL_RADIUS ||
        Math.abs(this.ballPos.z) > 4.2 ||
        Math.abs(this.ballPos.x) > 3.6
      ) {
        endShot = true;
        return false;
      }
      return true;
    });

    this.trickShotFlightTimer += dt;
    this.updateBallVisual(dt);
    if (!endShot) {
      this.ballMesh.position.lerpVectors(this.prevBallPos, this.ballPos, alpha);
    }

    if (endShot || this.trickShotFlightTimer > 2.6) {
      this.trickShotBallInFlight = false;
      if (lastCheck.allCleared) {
        const stars = computeTrickShotStars(
          this.trickShotLevel,
          true,
          this.trickShotBallsUsed,
        );
        const saved = recordTrickShotWin(
          this.trickShotLevel.id,
          stars,
          this.trickShotBallsUsed,
        );
        this.trickShotStatus = 'won';
        this.trickShotStars = stars;
        this.trickShotGrantedCoins = saved.grantedCoins;
        const ach = recordAchievementMetrics({
          trickShotStars: getTotalTrickShotStars(loadTrickShotProgress()),
        });
        if (ach.newlyUnlocked.length > 0) this.refreshTrophyShelf();
        this.audio.playMatchEndFanfare(true);
        this.speakEventLine('spiker', 'Spiker', pickRandomLine(TRICK_SHOT_LINES.win).text, 'high', 'trickshot:win');
      } else if (this.trickShotBallsUsed >= this.trickShotLevel.ballLimit) {
        this.trickShotStatus = 'failed';
        this.audio.playMatchEndFanfare(false);
        this.speakEventLine('spiker', 'Spiker', pickRandomLine(TRICK_SHOT_LINES.fail).text, 'high', 'trickshot:fail');
      }
      this.emitTrickShotHud();
    }
  }

  public setEqualRackets(enabled: boolean): void {
    this.equalRackets = Boolean(enabled);
  }

  public setEquipmentState(state: EquipmentStorageState): void {
    this.equipmentState = state;
    this.applyEquipmentVisuals();
  }

  public setDecorationState(state: DecorationStorageState): void {
    this.decorationState = state;
    this.applyDecorationVisuals();
  }

  public setSideboardDrawerOpen(open: boolean): void {
    if (this.currentArena !== 'living_room') return;
    this.room.setDrawerOpen?.(open ? 1 : 0);
    this.audio.playDrawerSlide(open, { x: 3.85, y: 0.72, z: -1.45 });
  }

  public setCustomDesign(state: CustomDesignState): void {
    this.customDesign = state;
    this.applyEquipmentVisuals();
  }

  public setRemoteTableTheme(theme: NetTableCustomTheme | null): void {
    this.remoteTableTheme = theme;
    this.applyEquipmentVisuals();
  }

  public setRemoteBallColor(color: BallColor | null): void {
    this.remoteBallColor = color === 'orange' || color === 'white' ? color : null;
    this.applyBallColorVisual();
  }

  private getEffectiveBallColor(): BallColor {
    return this.remoteBallColor ?? (this.settings.top_rengi === 'orange' ? 'orange' : 'white');
  }

  private applyBallColorVisual(): void {
    if (!this.ballMesh) return;
    const ballMat = this.ballMesh.material as THREE.MeshStandardMaterial;
    const color = this.getEffectiveBallColor();
    this.trail.setBallColor(color);
    this.secondBallTrail.setBallColor(color);
    const variant: BallTextureVariant = color === 'orange' ? 'orange' : 'white';
    if (variant !== this.ballTextureVariant) {
      const old = this.ballTexture;
      this.ballTexture = createBallTexture(variant, this.renderer.capabilities.getMaxAnisotropy());
      this.ballTextureVariant = variant;
      ballMat.map = this.ballTexture;
      ballMat.needsUpdate = true;
      old?.dispose();
    }
    if (this.neonActive) {
      ballMat.color.setHex(0x80faff);
      ballMat.emissive.setHex(0x00f5ff);
      ballMat.emissiveIntensity = 1.9;
      return;
    }
    const isNight =
      this.currentBosphorusMood === 'night' ||
      this.settings.oda_temasi === 'night' ||
      this.atmCurrent.isNightLike ||
      this.settings.atmosfer_preset === 'oled_turnuva' ||
      this.currentArena === 'rooftop_night';
    if (color === 'orange') {
      ballMat.color.setHex(0xffffff); // turuncu dokuda; ikinci kez boyama
      ballMat.emissive.setHex(0xff5a00);
      ballMat.emissiveIntensity = Math.max(
        isNight ? 0.34 : 0.14,
        this.currentArena === 'living_room' ? this.atmCurrent.ballEmissiveFloorOrange : 0,
      );
    } else {
      ballMat.color.setHex(0xffffff);
      ballMat.emissive.setHex(0xffffff);
      ballMat.emissiveIntensity = Math.max(
        isNight ? 0.16 : 0.06,
        this.currentArena === 'living_room' ? this.atmCurrent.ballEmissiveFloorWhite : 0,
      );
    }
  }

  public triggerFerryWave(): { ok: boolean; cooldownLeft?: number } {
    if (this.currentArena !== 'living_room') return { ok: false };
    if (this.ferryWaveCooldown > 0) {
      return { ok: false, cooldownLeft: this.ferryWaveCooldown };
    }
    const ferry = this.room.getFerryWorldState?.();
    if (!ferry || !ferry.visibleFromPier) return { ok: false };
    this.ferryWaveCooldown = 18;
    this.ferryWaveTimer = 1.35;
    this.ferryHornReplyPos.x = ferry.x;
    this.ferryHornReplyPos.y = Math.max(1.5, ferry.y + 3.0);
    this.ferryHornReplyPos.z = ferry.z;
    this.ferryHornReplyTimer = 1.2 + Math.random() * 0.6;
    return { ok: true };
  }

  public toggleSlidingDoor(): boolean {
    if (this.currentArena !== 'living_room') return false;
    this.slidingDoorOpen = !this.slidingDoorOpen;
    this.room.setSlidingDoorOpen?.(this.slidingDoorOpen);
    this.audio.playSlidingDoor(this.slidingDoorOpen, { x: -4.2, y: 1.2, z: 0.15 });
    return this.slidingDoorOpen;
  }

  public triggerPierTeaSip(): void {
    if (this.currentArena !== 'living_room') return;
    this.room.triggerPierTeaSip?.();
    this.audio.playPointChime(true);
  }

  public triggerPetCat(): boolean {
    if (this.currentArena !== 'living_room') return false;
    const pos = this.room.triggerCatPet?.();
    if (!pos) return false;
    this.audio.playCatPurr(pos);
    return true;
  }

  public isPhotoModeActive(): boolean {
    return this.photoModeActive;
  }

  public enterPhotoMode(): boolean {
    if (this.photoModeActive) return true;
    this.releasePointerLock();
    this.photoSavedCam = {
      pos: this.camera.position.clone(),
      rot: this.camera.rotation.clone(),
      fov: this.camera.fov,
      exposure: this.renderer.toneMappingExposure,
    };
    this.photoPrevMood = this.currentBosphorusMood;
    this.photoCamState = createPhotoCameraState(this.camera);
    this.photoSettings = {
      ...DEFAULT_PHOTO_SETTINGS,
      fov: Math.round(this.photoCamState.fov),
    };
    this.photoDragActive = false;
    this.photoModeActive = true;
    this.keysHeld.clear();
    return true;
  }

  public exitPhotoMode(): void {
    if (!this.photoModeActive) return;
    this.photoModeActive = false;
    this.photoDragActive = false;
    if (this.photoSavedCam) {
      this.camera.position.copy(this.photoSavedCam.pos);
      this.camera.rotation.copy(this.photoSavedCam.rot);
      this.camera.fov = this.photoSavedCam.fov;
      this.camera.updateProjectionMatrix();
      this.renderer.toneMappingExposure = this.photoSavedCam.exposure;
      this.photoSavedCam = null;
    }
    if (this.photoPrevMood && this.photoPrevMood !== this.currentBosphorusMood) {
      const theme: RoomLightingTheme =
        this.photoPrevMood === 'dawn' ? 'sunset' : this.photoPrevMood;
      this.applyLightingTheme(theme, this.photoPrevMood);
    }
    this.photoPrevMood = null;
    this.photoCamState = null;
  }

  public setPhotoModeSettings(next: PhotoModeSettings): void {
    const prevPreview = this.photoSettings.timePreview;
    this.photoSettings = next;
    if (this.photoCamState && Math.abs(this.photoCamState.fov - next.fov) > 0.25) {
      this.photoCamState.fov = THREE.MathUtils.clamp(next.fov, 28, 72);
    }
    if (this.photoModeActive && this.currentArena === 'living_room' && next.timePreview !== prevPreview) {
      const targetMood: BosphorusMood =
        next.timePreview === 'keep'
          ? (this.photoPrevMood ?? this.settings.oda_temasi)
          : next.timePreview === 'day'
            ? 'afternoon'
            : next.timePreview;
      const theme: RoomLightingTheme = targetMood === 'dawn' ? 'sunset' : targetMood;
      this.applyLightingTheme(theme, targetMood);
    }
    if (this.photoModeActive && this.photoSavedCam) {
      this.renderer.toneMappingExposure = this.photoSavedCam.exposure * next.exposure;
    }
  }

  public async capturePhotoPostcard(): Promise<boolean> {
    if (!this.photoModeActive) return false;
    return exportPostcardPng(this.renderer, this.scene, this.camera, this.photoSettings);
  }

  public capturePhotoMemoryDataUrl(): string | null {
    if (!this.photoModeActive) return null;
    return capturePostcardDataUrl(this.renderer, this.scene, this.camera, this.photoSettings);
  }

  public setMemoryWallPhoto(slot: number, dataUrl: string | null): void {
    if (slot < 0 || slot >= MEMORY_WALL_SLOT_COUNT) return;
    this.memoryWallPhotos[slot] = dataUrl;
    if (this.currentArena === 'living_room') {
      this.room.setMemoryWallPhoto?.(slot, dataUrl);
    }
  }

  private syncMemoryWallToRoom(): void {
    if (this.currentArena !== 'living_room') return;
    for (let i = 0; i < MEMORY_WALL_SLOT_COUNT; i += 1) {
      this.room.setMemoryWallPhoto?.(i, this.memoryWallPhotos[i] ?? null);
    }
  }

  public startMiniGame(kind: 'dartboard' | 'stone_skip'): boolean {
    if (this.currentArena !== 'living_room' || this.mode !== 'freeroam') return false;
    this.releasePointerLock();
    this.miniGameKind = kind;
    this.miniGameHudTimer = 0;
    const p = loadProfile();
    if (kind === 'dartboard') {
      this.dartSession.bestDarts = p.bestDartDarts ?? null;
      this.dartSession.reset();
      this.dartLastHitLabel = '';
      this.dartAimBaseX = 0;
      this.dartAimBaseY = 0;
      this.room.dartboard?.clearPinnedDarts();
      this.room.dartboard?.setAimVisible(true, 0, 0);
    } else {
      this.stoneInFlight = false;
      this.stoneGaugePhase = 0;
      this.stoneBestSkips = p.bestStoneSkips ?? 0;
      this.room.dartboard?.setAimVisible(false);
    }
    this.emitMiniGameHud();
    return true;
  }

  public exitMiniGame(): void {
    if (this.miniGameKind === 'none') return;
    this.miniGameKind = 'none';
    this.stoneInFlight = false;
    this.room.dartboard?.setAimVisible(false);
    this.callbacks.onMiniGameUpdate?.(null);
  }

  public resetMiniGameDart(): void {
    if (this.miniGameKind !== 'dartboard') return;
    this.dartSession.reset();
    this.dartLastHitLabel = '';
    this.room.dartboard?.clearPinnedDarts();
    this.emitMiniGameHud();
  }

  public throwMiniGameDart(): void {
    if (this.miniGameKind !== 'dartboard' || this.currentArena !== 'living_room') return;
    if (this.dartSession.finished) {
      this.resetMiniGameDart();
      return;
    }
    if (this.dartSession.visitDarts === 0) {
      this.room.dartboard?.clearPinnedDarts();
    }
    const nx = THREE.MathUtils.clamp(
      this.dartLastSwayX + (Math.random() - 0.5) * 0.075,
      -1.15,
      1.15,
    );
    const ny = THREE.MathUtils.clamp(
      this.dartLastSwayY + (Math.random() - 0.5) * 0.075,
      -1.15,
      1.15,
    );
    const hit = evaluateDartHit(nx, ny);
    const res = this.dartSession.applyHit(hit);
    this.dartLastHitLabel = hit.label;
    this.room.dartboard?.throwAnimatedDart(nx, ny);
    this.audio.playDartHit(hit.multiplier, DARTBOARD_POS);
    if (res.finished) {
      recordProfileRecords({ dartDarts: this.dartSession.dartsThrown });
      this.audio.playPointChime(true);
      this.speakEventLine(
        'player',
        'Sen',
        `301 tamamlandı! Toplam ${this.dartSession.dartsThrown} okla kapattın!`,
        'normal',
        'minigame:dart_win',
      );
    } else if (res.busted) {
      this.audio.playPointChime(false);
    }
    this.emitMiniGameHud();
  }

  public throwMiniGameStone(): void {
    if (
      this.miniGameKind !== 'stone_skip' ||
      this.currentArena !== 'living_room' ||
      this.stoneInFlight
    ) {
      return;
    }
    const gauge01 = 0.5 - 0.5 * Math.cos(this.stoneGaugePhase);
    const power01 = THREE.MathUtils.clamp(gauge01, 0.15, 1.0);
    // Sweet spot centered around 0.73 gives ideal flat skip entry angle
    const angleQuality01 = THREE.MathUtils.clamp(1 - Math.abs(gauge01 - 0.73) / 0.35, 0.08, 1.0);
    this.stoneInFlight = true;
    this.audio.playRacketHit(0.55, false, 0, STONE_LAUNCH_POS);
    this.room.stoneSkip?.launchThrow(
      power01,
      angleQuality01,
      (x, y, z, skipIdx) => {
        this.audio.playWaterSkip(skipIdx, { x, y, z });
      },
      (skips, distanceM) => {
        this.stoneInFlight = false;
        this.stoneLastSkips = skips;
        this.stoneLastDistanceM = distanceM;
        if (skips > this.stoneBestSkips) {
          this.stoneBestSkips = skips;
          recordProfileRecords({ stoneSkips: skips });
        }
        if (skips >= 5) {
          this.audio.playPointChime(true);
          this.speakEventLine(
            'player',
            'Sen',
            `${skips} kez sekti! Boğaz sularında harika atış!`,
            'normal',
            'minigame:stone_record',
          );
        }
        this.emitMiniGameHud();
      },
    );
    this.emitMiniGameHud();
  }

  private emitMiniGameHud(): void {
    if (this.miniGameKind === 'none') {
      this.callbacks.onMiniGameUpdate?.(null);
      return;
    }
    if (this.miniGameKind === 'dartboard') {
      const snap = this.dartSession.getSnapshot();
      this.callbacks.onMiniGameUpdate?.({
        kind: 'dartboard',
        dart: {
          ...snap,
          lastHitLabel: this.dartLastHitLabel,
        },
      });
      return;
    }
    const gauge01 = 0.5 - 0.5 * Math.cos(this.stoneGaugePhase);
    this.callbacks.onMiniGameUpdate?.({
      kind: 'stone_skip',
      stone: {
        inFlight: this.stoneInFlight,
        gauge01,
        lastSkips: this.stoneLastSkips,
        lastDistanceM: this.stoneLastDistanceM,
        bestSkips: this.stoneBestSkips,
      },
    });
  }

  private applyEquipmentVisuals(): void {
    const blade = getBladeConfig(this.equipmentState.equippedBlade);
    const rubber = getRubberConfig(this.equipmentState.equippedRubber);
    const effectiveRubberHex = resolveRubberColorHex(
      rubber.rubberHex,
      this.customDesign.rubberColorId,
    );
    const tapeOpts = {
      text: this.customDesign.edgeTapeText,
      tapeColor: this.customDesign.edgeTapeColor,
      textColor: this.customDesign.edgeTapeTextColor,
    };
    applyRacketEquipmentColors(this.fpRacket.racket, blade.woodHex, blade.handleHex, effectiveRubberHex);
    applyRacketEdgeTape(this.fpRacket.racket, tapeOpts);
    applyRacketEquipmentColors(
      this.editorChar.racketGroup,
      blade.woodHex,
      blade.handleHex,
      effectiveRubberHex,
    );
    applyRacketEdgeTape(this.editorChar.racketGroup, tapeOpts);
    if (this.playerBody) {
      applyRacketEquipmentColors(
        this.playerBody.racketGroup,
        blade.woodHex,
        blade.handleHex,
        effectiveRubberHex,
      );
      applyRacketEdgeTape(this.playerBody.racketGroup, tapeOpts);
    }
    this.room.setDrawerEquipment?.(
      this.equipmentState.ownedBlades,
      this.equipmentState.equippedBlade,
      this.equipmentState.equippedRubber,
    );
    const activeTableTheme = this.remoteTableTheme ?? {
      rimColor: this.customDesign.tableRimColor,
      monogram: this.customDesign.tableMonogram,
      emblem: this.customDesign.tableEmblem,
    };
    this.room.applyTableCustomDesign?.(activeTableTheme);
  }

  private applyDecorationVisuals(): void {
    this.room.applyDecorations?.(this.decorationState);
    this.room.updateWallClock?.(new Date());
    const highlight =
      this.currentArena === 'living_room' &&
      this.decorationState.enabledIds.includes('trophy_cabinet');
    this.trophyShelf.setCabinetHighlight(highlight);
  }

  private applyEquipmentAndDecorations(): void {
    this.applyEquipmentVisuals();
    this.applyDecorationVisuals();
  }

  public applyRemotePaddle(payload: NetPaddlePayload, from: NetRole = 'guest'): void {
    if (this.onlineRole === 'spectator' && from === 'host') {
      this.onlineHostPaddle = {
        x: payload.x,
        y: payload.y,
        z: payload.z,
        swing: payload.swing,
      };
      return;
    }
    // Karşı oyuncu her zaman -Z tarafında aynalanmış görünür
    this.onlineRemotePaddle = {
      x: -payload.x,
      y: payload.y,
      z: -payload.z,
      swing: payload.swing,
    };
    if (payload.swing) {
      this.oppSwingTimer = 0.24;
    }
  }

  public applyRemoteAction(action: 'serve_or_swing'): void {
    if (this.onlineRole !== 'host' || action !== 'serve_or_swing') return;
    if (this.mode !== 'playing') return;
    if (this.flowState === 'WAIT_SERVE' && this.server === 'opponent') {
      this.serveBall('opponent');
      this.sendOnlineSnapshot(true);
      return;
    }
    if (
      this.flowState === 'RALLY' &&
      this.lastHitter === 'player' &&
      this.oppBounceCount >= 1 &&
      this.ballPos.z < -0.14 &&
      this.ballPos.z > -(TABLE_HALF_L + 0.92)
    ) {
      const dx = Math.abs(this.ballPos.x - this.onlineRemotePaddle.x);
      const dy = Math.abs(this.ballPos.y - (this.onlineRemotePaddle.y + 0.16));
      if (dx < 0.36 && dy < 0.42) {
        this.oppSwingStage = 'strike';
        this.oppSwingStageTimer = 0;
        this.performOpponentHit();
        this.sendOnlineSnapshot(true);
      }
    }
  }

  public applyNetworkSnapshot(snap: NetBallSnapshot): void {
    if (this.onlineRole !== 'guest' && this.onlineRole !== 'spectator') return;
    const isSpec = this.onlineRole === 'spectator';
    const sign = isSpec ? 1 : -1;

    this.onlineSnapshotTarget.set(sign * snap.bx, snap.by, sign * snap.bz);
    if (!this.onlineHasSnapshot) {
      this.onlineHasSnapshot = true;
      this.ballPos.copy(this.onlineSnapshotTarget);
    }
    if (snap.b2) {
      this.secondBallActive = true;
      this.secondBallPos.set(sign * snap.b2.x, snap.b2.y, sign * snap.b2.z);
      this.secondBallMesh.visible = true;
      this.secondBallMesh.position.copy(this.secondBallPos);
      this.secondBallShadow.visible = true;
      this.secondBallShadow.position.set(this.secondBallPos.x, TABLE_HEIGHT + 0.004, this.secondBallPos.z);
    } else if (snap.b2 === null) {
      this.secondBallActive = false;
      this.secondBallMesh.visible = false;
      this.secondBallShadow.visible = false;
    }
    this.ballVel.set(sign * snap.vx, snap.vy, sign * snap.vz);
    this.ballSpinX = sign * snap.spinX;
    this.ballSpinZ = sign * snap.spinZ;
    const prevPlayerScore = this.playerScore;
    const prevOppScore = this.opponentScore;
    this.playerScore = isSpec ? snap.hostScore : snap.guestScore;
    this.opponentScore = isSpec ? snap.guestScore : snap.hostScore;
    if (this.playerScore !== prevPlayerScore || this.opponentScore !== prevOppScore) {
      if (this.playerScore === 0 && this.opponentScore === 0 && (prevPlayerScore > 0 || prevOppScore > 0)) {
        // New set or reset; history stays across sets
      } else {
        const netWinner: Side = this.playerScore > prevPlayerScore ? 'player' : 'opponent';
        this.stats.recordScorePoint(
          netWinner,
          this.playerScore,
          this.opponentScore,
          this.playerSets + this.opponentSets + 1,
        );
      }
    }
    this.server = isSpec
      ? snap.server === 'host'
        ? 'player'
        : 'opponent'
      : snap.server === 'guest'
        ? 'player'
        : 'opponent';
    this.rallyCount = snap.rally;
    if (snap.rally > this.bestRally) this.bestRally = snap.rally;
    this.pointMessage = snap.lastPointMsg;

    if (snap.phase === 'bitti' && this.matchPhase !== 'bitti') {
      const won = isSpec ? snap.winner === 'host' : snap.winner === 'guest';
      // Online ödül yalnızca sunucu imzalı reward:claim mesajı geldiğinde verilir.
      this.lastCoinReward = null;
      this.onlineRewardPending = !isSpec;
      this.onlineRewardRejectedMsg = null;
      this.winner = won ? 'player' : 'opponent';
      this.matchPhase = 'bitti';
      this.clearDialogueAndTimers(false);
      this.audio.playMatchEndFanfare(won);
      this.transitionFlowState('MATCH_OVER', won ? 'player_won_match' : 'opponent_won_match');
      this.emitHud();
      return;
    }

    this.matchPhase = snap.phase;
    const mappedFlow: GameFlowState =
      snap.phase === 'servis'
        ? 'WAIT_SERVE'
        : snap.phase === 'top_alma'
          ? 'PICKUP'
          : 'RALLY';
    if (this.flowState !== mappedFlow && this.flowState !== 'MATCH_OVER') {
      this.transitionFlowState(mappedFlow, 'net_snapshot');
    }
  }

  public applyVerifiedOnlineReward(claim: NetRewardClaim): void {
    if (this.onlineRole !== 'host' && this.onlineRole !== 'guest') return;
    if (this.onlineMatchId && claim.matchId !== this.onlineMatchId) return;
    const res = applyVerifiedOnlineRewardStore(claim);
    this.onlineRewardPending = false;
    this.onlineRewardRejectedMsg = null;
    if (!res.duplicate || res.granted > 0) {
      this.lastCoinReward = {
        granted: res.granted,
        totalCoins: res.coins,
        reason: res.breakdown.reason,
        rallyBonus: res.breakdown.rallyBonus,
      };
    }
    this.emitHud();
  }

  public handleOnlineRewardRejected(matchId: string, reason: string): void {
    if (this.onlineMatchId && matchId && matchId !== this.onlineMatchId) return;
    this.onlineRewardPending = false;
    this.onlineRewardRejectedMsg = reason;
    this.emitHud();
  }

  private sendOnlineSnapshot(force = false): void {
    if (this.onlineRole !== 'host' || !this.netClient) return;
    this.netClient.sendSnapshot(
      {
        bx: this.ballPos.x,
        by: this.ballPos.y,
        bz: this.ballPos.z,
        vx: this.ballVel.x,
        vy: this.ballVel.y,
        vz: this.ballVel.z,
        spinX: this.ballSpinX,
        spinZ: this.ballSpinZ,
        hostScore: this.playerScore,
        guestScore: this.opponentScore,
        server: this.server === 'player' ? 'host' : 'guest',
        phase: this.matchPhase,
        winner: this.winner === null ? null : this.winner === 'player' ? 'host' : 'guest',
        rally: this.rallyCount,
        bestRally: this.bestRally,
        lastPointMsg: this.pointMessage,
        b2:
          this.partyModifiers.doubleBall && this.secondBallActive
            ? { x: this.secondBallPos.x, y: this.secondBallPos.y, z: this.secondBallPos.z }
            : null,
        t: Date.now(),
      },
      force,
    );
  }

  public triggerPlayerAction(): void {
    if (this.mode !== 'playing') return;
    if (this.trickShotActive) {
      this.shootTrickShotBall();
      return;
    }
    if (this.onlineRole === 'spectator') return;
    if (this.onlineRole === 'guest') {
      this.playerSwingTimer = 0.24;
      this.playerSwingCooldown = 0.16;
      this.audio.playWhoosh();
      this.netClient?.sendAction('serve_or_swing');
      return;
    }
    if (this.flowState === 'WAIT_SERVE' && this.server === 'player') {
      this.resetJuggle();
      this.placeBallForServe();
      this.serveBall('player');
      return;
    }
    if (this.flowState === 'RALLY' && this.playerSwingCooldown <= 0) {
      // Vuruş sadece fiziksel raket lastiği topa temas ettiğinde tetiklenir; tıklama hamleyi başlatır
      this.playerSwingTimer = 0.24;
      this.playerSwingPower = 1.0;
      this.playerSwingCooldown = 0.16;
      this.playerSwingHitDone = false;
      this.audio.playWhoosh();
      if (this.settings.vurus_modu === 'manuel' && this.lastHitter === 'opponent') {
        const dz = this.ballPos.z - (TABLE_HALF_L + 0.16);
        this.playerSwingTiming = Math.abs(dz) <= 0.24 ? 'Kusursuz' : dz < 0 ? 'Erken' : 'Geç';
      } else {
        this.playerSwingTiming = undefined;
      }
    }
  }

  public getContactMetrics(): { count: number; lastCm: number; avgCm: number } {
    return {
      count: this.contactGapCount,
      lastCm: this.lastContactGapCm,
      avgCm: this.contactGapCount > 0 ? this.contactGapSumCm / this.contactGapCount : 0,
    };
  }

  private recordContactGap(gapCm: number): void {
    if (!Number.isFinite(gapCm)) return;
    this.lastContactGapCm = gapCm;
    this.contactGapSumCm += gapCm;
    this.contactGapCount += 1;
  }

  public rotateEditorCharacter(deltaRad: number): void {
    this.editorRotY += deltaRad;
  }

  public setMode(next: ScreenMode): void {
    const prev = this.mode;
    this.mode = next;
    this.resetJuggle();
    this.trophyShelf.update(loadProfile());
    this.keysHeld.clear();
    this.pointerVel.set(0, 0);
    this.paddleKinematics.reset();
    this.prevRacketPos.copy(this.racketPos);
    this.editorDragging = false;
    this.activeTouchId = null;
    this.lastTime = performance.now();

    if (next !== 'title' && this.stage.isPostSelectRunning) {
      this.stage.endIntro();
    }

    const inEditor = next === 'editor';
    this.room.turntableGroup.visible = inEditor;
    this.syncCharacterVisibility();
    const showHand =
      this.onlineRole !== 'spectator' &&
      (next === 'playing' || next === 'paused' || next === 'gameover');
    this.fpRacket.group.visible = showHand;
    this.ballMesh.visible = !inEditor && !this.stage.isPostSelectRunning;
    this.ballShadow.visible = !inEditor && !this.stage.isPostSelectRunning;

    if (inEditor) {
      this.room.tableGroup.position.set(0.32, 0, -2.5);
      this.room.tableGroup.scale.setScalar(0.84);
      this.editorChar.applyAppearance(this.characterData);
      this.clearDialogueAndTimers(false);
      this.hasSpokenThisPoint = false;
      this.transitionFlowState('EDITOR', 'open_editor');
    } else {
      this.room.tableGroup.position.set(0, 0, 0);
      this.room.tableGroup.scale.setScalar(1);
    }

    if (next === 'paused') {
      if (prev === 'playing' && this.flowState !== 'PAUSED') {
        this.resumeFlowState = this.flowState;
      }
      this.clearDialogueAndTimers(false);
      this.transitionFlowState('PAUSED', 'pause_match');
    }

    if (next !== 'freeroam') {
      this.exitMiniGame();
      this.releasePointerLock();
      this.freeRoamLookTouchId = null;
      this.freeRoamVirtualMove.forward = 0;
      this.freeRoamVirtualMove.strafe = 0;
      this.freeRoamVirtualMove.sprint = false;
      this.stage.setStagePlayerVisible(true);
    }

    if (next === 'freeroam') {
      if (this.currentArena !== 'living_room') {
        this.setArena('living_room');
      }
      this.clearDialogueAndTimers(false, 'enter_freeroam');
      this.hasSpokenThisPoint = false;
      this.freeRoam = createInitialFreeRoamState();
      this.freeRoamLastNearestId = this.freeRoam.nearest?.id ?? null;
      this.camera.rotation.order = 'YXZ';
      this.camera.position.set(this.freeRoam.x, this.freeRoam.eyeHeight, this.freeRoam.z);
      this.camera.rotation.set(this.freeRoam.pitch, this.freeRoam.yaw, 0);
      this.transitionFlowState('FREE_ROAM', 'enter_freeroam');
      this.callbacks.onFreeRoamUpdate?.(this.freeRoam.nearest, this.freeRoamPointerLocked);
      this.speakEventLine('spiker', 'Spiker', FREE_ROAM_ENTER_LINE, 'normal', 'freeroam:enter', 15000);
    }

    if (next === 'title') {
      this.clearDialogueAndTimers(false);
      this.hasSpokenThisPoint = false;
      this.oppState = 'play';
      this.ballInFloorPickup = false;
      this.ballPickupHeld = false;
      this.oppPos.set(0, 0, OPPONENT_SAFE_BACK_Z);
      this.syncOpponentTransform(0);
      this.ballPos.set(0.28, TABLE_HEIGHT + 0.16, 0.25);
      this.ballVel.set(0, 0, 0);
      this.transitionFlowState('MENU', 'return_to_menu');
    }

    if (next === 'gameover') {
      this.clearDialogueAndTimers(false);
      this.transitionFlowState('MATCH_OVER', 'gameover');
    }

    if (next === 'playing') {
      if (prev === 'title' || prev === 'editor' || prev === 'freeroam') {
        this.audio.unlock();
        this.audio.preloadOpponentVoices(this.selectedOpponent.id);
        this.resetMatch();
      } else if (prev === 'paused') {
        const resumeTo = this.resumeFlowState === 'PAUSED' ? 'WAIT_SERVE' : this.resumeFlowState;
        this.transitionFlowState(resumeTo, 'resume_match');
      }
    }

    this.updateCameraTargets();
    if (inEditor) {
      this.camPos.copy(this.desiredCamPos);
      this.camLook.copy(this.desiredCamLook);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }
    this.emitHud();
  }

  private syncOpponentTransform(rotY: number): void {
    const safe = clampOpponentPosition(this.oppPos.x, this.oppPos.z);
    this.oppPos.set(safe.x, 0, safe.z);
    this.opponentChar.root.position.set(safe.x, 0, safe.z);
    this.opponentChar.root.rotation.set(0, rotY, 0);
    const glb = this.glbModels[this.selectedOpponent.id];
    if (glb) {
      glb.scene.position.x = safe.x;
      glb.scene.position.z = safe.z;
      glb.scene.rotation.x = 0;
      glb.scene.rotation.y = rotY;
    }
  }

  private syncStageRoomHooks(): void {
    this.stage.setRoomHooks({
      accentChairGroup: this.room.accentChairGroup,
      setDrawerOpen: this.room.setDrawerOpen,
      setDrawerRacketsVisible: this.room.setDrawerRacketsVisible,
      setDrawerPlayerRacketStyle: this.room.setDrawerPlayerRacketStyle,
    });
  }

  public isLivingRoom(): boolean {
    return this.currentArena === 'living_room';
  }

  public prepareIntro(): void {
    this.stage.prepareIntro();
    this.ballMesh.visible = false;
    this.ballShadow.visible = false;
    this.syncCharacterVisibility();
    this.camPos.set(-0.4, 1.78, -2.2);
    this.desiredCamPos.set(-0.4, 1.78, -2.2);
    this.camLook.set(2.05, 0.88, -4.25);
    this.desiredCamLook.set(2.05, 0.88, -4.25);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  public startIntro(): void {
    this.stage.startIntro();
    this.ballMesh.visible = false;
    this.ballShadow.visible = false;
    this.syncCharacterVisibility();
    // kamera oturma alanından başlasın ve ilk karede sıçrama yapmasın
    this.camPos.set(-0.4, 1.78, -2.2);
    this.desiredCamPos.set(-0.4, 1.78, -2.2);
    this.camLook.set(2.05, 0.88, -4.25);
    this.desiredCamLook.set(2.05, 0.88, -4.25);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  public endIntro(): void {
    this.clearDialogueAndTimers(false, 'end_intro');
    this.stage.endIntro();
    this.ballMesh.visible = this.mode !== 'editor';
    this.ballShadow.visible = this.mode !== 'editor';
    this.syncCharacterVisibility();
  }

  public startPostSelectCutscene(): boolean {
    if (this.currentArena !== 'living_room') return false;
    this.clearDialogueAndTimers(false, 'post_select_start');
    this.stage.startPostSelect(this.selectedOpponent.id);
    this.ballMesh.visible = false;
    this.ballShadow.visible = false;
    this.fpRacket.group.visible = false;
    this.syncCharacterVisibility();
    return true;
  }

  public skipPostSelectCutscene(): void {
    this.clearDialogueAndTimers(false, 'skip_post_select');
    if (this.stage.isPostSelectRunning) {
      this.stage.endIntro();
    }
    if (this.mode !== 'playing') {
      this.setMode('playing');
    }
  }

  private finishPostSelectToMatch(): void {
    this.clearDialogueAndTimers(false, 'finish_post_select');
    this.stage.endIntro();
    if (this.mode !== 'playing') {
      this.setMode('playing');
    }
    this.callbacks.onPostSelectDone?.();
  }

  public playCutsceneLine(line: IntroDialogueLine): void {
    this.speakEventLine(line.who, line.name, line.text, 'high', `intro:line:${line.who}`);
  }

  public playCutscenePhaseLine(phase: CutscenePhase, cutsceneMode: 'intro' | 'post_select'): void {
    if (cutsceneMode !== 'post_select') return;
    const opp = this.selectedOpponent;
    if (phase === 'INTRO_STAND_AND_WALK') {
      this.speakEventLine(opp.id, opp.ad, POST_SELECT_WALK_LINES[opp.id], 'high', 'post_select:walk');
    } else if (phase === 'INTRO_DRAWER_GRAB') {
      const pick = pickRandomLine(POST_SELECT_DRAWER_LINES);
      this.speakEventLine('player', 'Sen', pick.text, 'high', 'post_select:drawer');
    } else if (phase === 'INTRO_MOVE_TO_TABLE') {
      this.speakEventLine(opp.id, opp.ad, POST_SELECT_TABLE_LINES[opp.id], 'high', 'post_select:table');
    }
  }

  public announceOpponentSelected(opp: OpponentProfile): void {
    this.speakOpponentLineUnified(opp, 'select', OPPONENT_SELECT_REACTIONS[opp.id], {
      priority: 'high',
      source: `select:${opp.id}`,
    });
  }

  public playCue(cue: 'line' | 'accent' | 'whoosh'): void {
    if (cue === 'accent') this.audio.playRacketHit(0.6, false, 0);
    else if (cue === 'line') this.audio.playTableBounce(0.2, 0);
    else this.audio.playWhoosh();
  }

  public setOpponent(opp: OpponentProfile): void {
    this.stage.select(opp.id);
    this.selectedOpponent = opp;
    this.opponentChar.applyAppearance(opponentToCharacterData(opp));
    this.syncCharacterVisibility();
    this.audio.preloadOpponentVoices(opp.id);
    this.emitHud();
  }

  public setAiPlayStyle(style: AiPlayStyle): void {
    this.aiPlayStyle = style;
  }

  public getPartyModifiers(): PartyModifiers {
    return { ...this.partyModifiers };
  }

  public setPartyModifiers(mods: PartyModifiers): void {
    const clean = sanitizePartyModifiers(mods);
    const prevNeon = this.partyModifiers.neonDarkRoom;
    this.partyModifiers = clean;
    this.applyBallScaleVisual();
    if (!clean.doubleBall) {
      this.secondBallActive = false;
      this.secondBallMesh.visible = false;
      this.secondBallShadow.visible = false;
      this.secondBallTrail.clear();
    }
    if (prevNeon !== clean.neonDarkRoom || this.neonActive !== clean.neonDarkRoom) {
      this.applyNeonDarkRoom(clean.neonDarkRoom);
    }
  }

  private applyBallScaleVisual(): void {
    const scale = getPartyBallRadius(this.partyModifiers) / BALL_RADIUS;
    this.ballMesh.scale.setScalar(scale);
    this.secondBallMesh.scale.setScalar(scale);
    this.ballShadow.scale.setScalar(Math.max(0.75, scale));
    this.secondBallShadow.scale.setScalar(Math.max(0.75, scale));
  }

  private applyNeonDarkRoom(enabled: boolean): void {
    this.neonActive = enabled;
    this.neonTableLines.visible = enabled;
    this.neonRacketHalo.visible = enabled;
    const ballMat = this.ballMesh.material as THREE.MeshStandardMaterial;
    const ball2Mat = this.secondBallMesh.material as THREE.MeshStandardMaterial;
    if (enabled) {
      if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(0x050712);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x050712);
        this.scene.fog.density = 0.04;
      }
      this.renderer.toneMappingExposure = 0.85;
      this.scene.environmentIntensity = 0.08;
      this.hemiLight.intensity = 0.14;
      this.keyLight.intensity = 0.22;
      this.fillLight.intensity = 0.08;
      this.rimLight.intensity = 0.24;
      this.lampLight.intensity = 0.1;
      ballMat.color.setHex(0x80faff);
      ballMat.emissive.setHex(0x00f5ff);
      ballMat.emissiveIntensity = 1.9;
      ball2Mat.emissive.setHex(0xff2e93);
      ball2Mat.emissiveIntensity = 1.8;
    } else {
      ball2Mat.emissive.setHex(0xff2e93);
      ball2Mat.emissiveIntensity = 0.25;
      this.applyArenaLighting(this.currentArena);
      this.applyBallColorVisual();
    }
  }

  public cycleCameraView(): CameraView {
    const idx = CAMERA_VIEWS.indexOf(this.settings.kamera_acisi);
    const next = CAMERA_VIEWS[(idx + 1) % CAMERA_VIEWS.length];
    this.settings = { ...this.settings, kamera_acisi: next };
    this.updateCameraTargets();
    this.callbacks.onCameraChange?.(next);
    return next;
  }

  public setTargetScore(score: number): void {
    this.targetScore = Math.max(1, Math.min(99, Math.round(score)));
    this.emitHud();
  }

  public setCharacterData(data: CharacterData): void {
    this.stage.setPlayer(data);
    this.characterData = { ...data };
    this.editorChar.applyAppearance(this.characterData);
    this.fpRacket.setStyle(
      this.characterData.raket_stili,
      this.characterData.ten_rengi,
      this.characterData.aksesuar_stili === 3,
    );
    this.applyEquipmentVisuals();
  }

  /** Takip ve TV açılarında oyuncunun gövdesini gösterir, kolunu rakete uzatır */
  private updatePlayerBody(): void {
    const isSpectator = this.onlineRole === 'spectator';
    const show =
      (isSpectator || this.settings.kamera_acisi !== 'birinci') &&
      (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover');
    const hand = this.fpRacket.group.getObjectByName('fpHand');
    if (hand) hand.visible = !show;
    if (!show) {
      if (this.playerBody) this.playerBody.root.visible = false;
      return;
    }
    if (!this.playerBody) {
      this.playerBody = createArticulatedCharacter(this.textures, this.characterData);
      this.scene.add(this.playerBody.root);
    }
    const body = this.playerBody;
    if (!body.root.visible) {
      body.applyAppearance(this.characterData);
      const blade = getBladeConfig(this.equipmentState.equippedBlade);
      const rubber = getRubberConfig(this.equipmentState.equippedRubber);
      applyRacketEquipmentColors(
        body.racketGroup,
        blade.woodHex,
        blade.handleHex,
        rubber.rubberHex,
      );
    }
    body.root.visible = true;
    if (isSpectator) {
      body.racketGroup.visible = true;
      body.root.position.set(
        THREE.MathUtils.clamp(this.onlineHostPaddle.x, -1.2, 1.2),
        0,
        TABLE_HALF_L + 0.62,
      );
      body.root.rotation.y = Math.PI;
      body.setPoseIdle(this.simTime, true);
      return;
    }
    body.racketGroup.visible = false; // oyunun kendi raketi kullanılıyor
    body.root.position.set(this.racketPos.x - 0.36, 0, TABLE_HALF_L + 0.62);
    body.root.rotation.y = Math.PI;
    body.setPoseIdle(this.simTime, true);
    body.root.updateMatrixWorld(true);

    const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const useR = world(body.shoulderR).x > world(body.shoulderL).x;
    const shoulder = useR ? body.shoulderR : body.shoulderL;
    const elbow = useR ? body.elbowR : body.elbowL;
    const wrist = useR ? body.handR : body.handL;
    const target = this.fpRacket.racket.localToWorld(new THREE.Vector3(0, -0.02, 0));

    // İki kemikli basit IK: dirsek aşağı ve dışa bükülür
    const s = world(shoulder);
    const l1 = s.distanceTo(world(elbow));
    const l2 = world(elbow).distanceTo(world(wrist));
    const dir = target.clone().sub(s);
    const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.001);
    dir.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const pole = new THREE.Vector3(0.6, -1, 0.3);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const bend = s.clone().addScaledVector(dir, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)));

    const aim = (joint: THREE.Object3D, child: THREE.Object3D, to: THREE.Vector3) => {
      const from = world(joint);
      const delta = new THREE.Quaternion().setFromUnitVectors(
        world(child).sub(from).normalize(),
        to.clone().sub(from).normalize(),
      );
      const next = delta.multiply(joint.getWorldQuaternion(new THREE.Quaternion()));
      joint.quaternion.copy(joint.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(next));
      joint.updateMatrixWorld(true);
    };
    aim(shoulder, elbow, bend);
    aim(elbow, wrist, target);
  }

  private applyTableTheme(): void {
    const old = this.textures.tableMap;
    const next = createTableMap(this.settings.masa_temasi, old.anisotropy);
    this.room.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        const m = mat as THREE.MeshStandardMaterial;
        if (m.map === old) m.map = next;
      }
    });
    this.textures.tableMap = next;
    old.dispose();
  }

  private applyAnisotropy(level: number): void {
    const value = Math.min(level, this.renderer.capabilities.getMaxAnisotropy());
    for (const item of Object.values(this.textures)) {
      if (item instanceof THREE.Texture && item.anisotropy !== value) {
        item.anisotropy = value;
        item.needsUpdate = true;
      }
    }
  }

  private updateEnvironmentMap(key: BosphorusMood | 'studio', force = false): void {
    if (key === 'studio') {
      this.envManager.applyStudioEnvironment(this.renderer, this.scene);
      return;
    }
    this.envManager.maybeUpdateFromAtmosphere(
      this.renderer,
      this.scene,
      this.atmCurrent,
      this.settings.atmosfer_preset,
      this.simTime,
      force,
    );
  }

  private applyArenaLighting(arenaId: ArenaId): void {
    const arenaPreset = ARENA_LIGHTING[arenaId];
    if (!arenaPreset) {
      this.applyLightingTheme(this.settings.oda_temasi);
      return;
    }
    this.updateEnvironmentMap('studio');
    const preset = GRAPHICS_PRESETS[this.settings.grafik_kalitesi];
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(arenaPreset.bgHex);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(arenaPreset.fogHex);
      this.scene.fog.density = Math.max(preset.fogDensity, arenaPreset.fogDensity);
    }
    this.renderer.toneMappingExposure = arenaPreset.exposure;
    this.scene.environmentIntensity = arenaPreset.envIntensity;
    this.hemiLight.color.setHex(arenaPreset.hemiSky);
    this.hemiLight.groundColor.setHex(arenaPreset.hemiGround);
    this.hemiLight.intensity = arenaPreset.hemiIntensity;
    this.keyLight.color.setHex(arenaPreset.keyColor);
    this.keyLight.intensity = arenaPreset.keyIntensity;
    this.keyLight.position.set(arenaPreset.keyPos[0], arenaPreset.keyPos[1], arenaPreset.keyPos[2]);
    this.fillLight.color.setHex(arenaPreset.fillColor);
    this.fillLight.intensity = arenaPreset.fillIntensity;
    this.rimLight.color.setHex(arenaPreset.rimColor);
    this.rimLight.intensity = arenaPreset.rimIntensity;
    this.lampLight.color.setHex(arenaPreset.lampColor);
    this.lampLight.intensity = arenaPreset.lampIntensity;
    this.applyBallColorVisual();
  }

  public setArena(arenaId: ArenaId): void {
    if (arenaId === this.currentArena) return;
    const preset = GRAPHICS_PRESETS[this.settings.grafik_kalitesi];
    // Eski ortam kaynaklarını GPU bellek sızıntısı olmaması için temizle
    this.scene.remove(this.room.group);
    this.room.dispose();

    this.currentArena = arenaId;
    this.room = buildArenaEnvironment(
      arenaId,
      this.textures,
      preset.dustCount,
      preset.lightShafts,
    );
    this.room.setQuality?.(this.settings.grafik_kalitesi, this.isSoftwareGl);
    this.room.turntableGroup.visible = this.mode === 'editor';
    if (this.mode === 'editor') {
      this.room.tableGroup.position.set(0.32, 0, -2.5);
      this.room.tableGroup.scale.setScalar(0.84);
    }
    this.scene.add(this.room.group);
    this.syncStageRoomHooks();
    this.trophyShelf.group.visible = arenaId === 'living_room';
    this.applyArenaLighting(arenaId);
    if (this.settings.masa_temasi !== 'mavi') this.applyTableTheme();
    this.applyAnisotropy(preset.anisotropy);
    this.audio.setOutdoorAmbience(arenaId === 'sunny_park');
    if (arenaId === 'living_room') {
      this.lastTvStateKey = '';
      this.lastTvUrgentKey = '';
      this.pendingTvSyncAt = null;
      this.syncTvScoreboard();
      this.applyEquipmentAndDecorations();
      this.atmInitialized = false;
      this.applyWindowWeather();
      this.syncMemoryWallToRoom();
    } else {
      this.weatherFX.setRaining(false);
      this.trophyShelf.setCabinetHighlight(false);
    }
    if (this.neonActive) {
      this.applyNeonDarkRoom(true);
    }
  }

  private applyLightingTheme(theme: RoomLightingTheme, moodOverride?: BosphorusMood): void {
    if (this.currentArena !== 'living_room') {
      this.applyArenaLighting(this.currentArena);
      return;
    }
    const t = ROOM_LIGHTING_THEMES[theme] ?? ROOM_LIGHTING_THEMES.sunset;
    const mood = moodOverride ?? theme;
    this.currentBosphorusMood = mood;
    this.updateEnvironmentMap(mood, true);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(t.bgHex);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(t.fogHex);
    }
    this.renderer.toneMappingExposure = t.exposure;
    this.scene.environmentIntensity = t.envIntensity;
    this.hemiLight.color.setHex(t.hemiSky);
    this.hemiLight.groundColor.setHex(t.hemiGround);
    this.hemiLight.intensity = t.hemiIntensity;
    this.keyLight.color.setHex(t.keyColor);
    this.keyLight.intensity = t.keyIntensity;
    this.keyLight.position.set(t.keyPos[0], t.keyPos[1], t.keyPos[2]);
    this.fillLight.color.setHex(t.fillColor);
    this.fillLight.intensity = t.fillIntensity;
    this.rimLight.color.setHex(t.rimColor);
    this.rimLight.intensity = t.rimIntensity;
    this.lampLight.color.setHex(t.lampColor);
    this.lampLight.intensity = t.lampIntensity;
    this.room.applyTheme(theme);
    this.applyBallColorVisual();
    if (this.neonActive) {
      this.applyNeonDarkRoom(true);
    }
  }

  private applyAtmosphereFrame(s: AtmosphereState): void {
    if (this.currentArena !== 'living_room' || this.neonActive || this.photoModeActive) {
      return;
    }
    const preset = GRAPHICS_PRESETS[this.settings.grafik_kalitesi];
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setRGB(s.bgColor[0], s.bgColor[1], s.bgColor[2]);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setRGB(s.fogColor[0], s.fogColor[1], s.fogColor[2]);
      this.scene.fog.density = preset.fogDensity * s.fogDensityScale;
    }
    this.postFx.applyAtmosphere(s, this.settings.atmosfer_preset);
    this.scene.environmentIntensity = s.envIntensity;
    this.envManager.maybeUpdateFromAtmosphere(
      this.renderer,
      this.scene,
      s,
      this.settings.atmosfer_preset,
      this.simTime,
      false,
    );
    const flash = this.lightningState.flashIntensity;
    this.hemiLight.color.setRGB(
      Math.min(1, s.hemiSky[0] + flash * 0.24),
      Math.min(1, s.hemiSky[1] + flash * 0.3),
      Math.min(1, s.hemiSky[2] + flash * 0.44),
    );
    this.hemiLight.groundColor.setRGB(s.hemiGround[0], s.hemiGround[1], s.hemiGround[2]);
    this.hemiLight.intensity = s.hemiIntensity + flash * 0.48;
    this.keyLight.color.setRGB(
      Math.min(1, s.sunColor[0] + flash * 0.2),
      Math.min(1, s.sunColor[1] + flash * 0.26),
      Math.min(1, s.sunColor[2] + flash * 0.4),
    );
    this.keyLight.intensity = s.sunIntensity + flash * 0.72;
    this.keyLight.position.set(s.sunPos[0], s.sunPos[1], s.sunPos[2]);
    this.fillLight.color.setRGB(s.fillColor[0], s.fillColor[1], s.fillColor[2]);
    this.fillLight.intensity = s.fillIntensity;
    this.rimLight.color.setRGB(s.rimColor[0], s.rimColor[1], s.rimColor[2]);
    this.rimLight.intensity = s.rimIntensity;
    this.lampLight.color.setRGB(s.floorLampColor[0], s.floorLampColor[1], s.floorLampColor[2]);
    this.lampLight.intensity = s.floorLampIntensity;

    const refs = this.room.lightingRefs;
    if (refs) {
      refs.downlightMat.emissive.setRGB(s.tableLampColor[0], s.tableLampColor[1], s.tableLampColor[2]);
      refs.downlightMat.emissiveIntensity = s.tableLampIntensity;
      refs.lampShadeMat.emissive.setRGB(s.floorLampColor[0], s.floorLampColor[1], s.floorLampColor[2]);
      refs.lampShadeMat.emissiveIntensity = s.floorLampShadeEmissive;
      refs.sideboardLampShadeMat.emissive.setRGB(
        s.floorLampColor[0],
        s.floorLampColor[1],
        s.floorLampColor[2],
      );
      refs.sideboardLampShadeMat.emissiveIntensity = s.sideboardLampEmissive;
      refs.windowGlassMat.color.setRGB(s.windowTint[0], s.windowTint[1], s.windowTint[2]);
      if (refs.shaftMat) {
        refs.shaftMat.color.setRGB(s.shaftColor[0], s.shaftColor[1], s.shaftColor[2]);
        refs.shaftMat.opacity = s.shaftOpacity;
      }
      if (this.room.updateLightShafts && GRAPHICS_PRESETS[this.settings.grafik_kalitesi].lightShafts) {
        refs.dustMat.color.setRGB(
          Math.min(1, s.dustColor[0] * 1.05),
          Math.min(1, s.dustColor[1] * 1.05),
          Math.min(1, s.dustColor[2] * 1.05),
        );
        refs.dustMat.opacity = Math.min(0.28, Math.max(0.06, s.dustOpacity * 1.25));
      } else {
        refs.dustMat.color.setRGB(s.dustColor[0], s.dustColor[1], s.dustColor[2]);
        refs.dustMat.opacity = Math.min(0.24, s.dustOpacity);
      }
    }

    // Keep ball readable in every preset (especially OLED Turnuva & Gece)
    if (this.ballMesh) {
      const ballMat = this.ballMesh.material as THREE.MeshStandardMaterial;
      const color = this.getEffectiveBallColor();
      const floor = color === 'orange' ? s.ballEmissiveFloorOrange : s.ballEmissiveFloorWhite;
      if (color === 'orange') {
        ballMat.emissive.setHex(0xff5a00);
      } else {
        ballMat.emissive.setHex(0xffffff);
      }
      ballMat.emissiveIntensity = floor;
    }
  }

  public setSettings(settings: GameSettings): void {
    const prevMode = this.settings.karakter_modu;
    const prevFormat = this.settings.mac_formati;
    const prevBallColor = this.settings.top_rengi;
    const tableChanged = this.settings.masa_temasi !== settings.masa_temasi;
    this.settings = { ...settings };
    if (settings.ai_stili) this.aiPlayStyle = settings.ai_stili;
    if (tableChanged) this.applyTableTheme();
    if (prevBallColor !== settings.top_rengi) this.applyBallColorVisual();
    this.updateCameraTargets();
    this.audio.setEnabled(settings.ses_acik);
    this.audio.setMasterVolume(settings.ses_seviyesi / 100);
    this.audio.setSfxVolume((settings.efekt_sesi ?? 100) / 100);
    this.audio.setVoiceEnabled(settings.sesli_replik);
    this.audio.setSpeechMode(settings.konusma_modu);
    this.audio.setPreferredVoiceURI(settings.secili_ses_uri || '');
    subtitleManager.setEnabled(settings.altyazi_acik);
    if (settings.kamera_sarsintisi === false) {
      this.shakeTrauma = 0;
    }
    const preset = GRAPHICS_PRESETS[settings.grafik_kalitesi];
    const targetDpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    const appliedDpr = this.adaptiveDpr.setTarget(
      targetDpr,
      !this.isSoftwareGl && targetDpr > 1,
    );
    this.renderer.setPixelRatio(appliedDpr);
    const resizeRect = this.container.getBoundingClientRect();
    this.postFx.resize(
      Math.max(1, resizeRect.width || window.innerWidth),
      Math.max(1, resizeRect.height || window.innerHeight),
      appliedDpr,
    );
    const shadowsOn = !this.isSoftwareGl && preset.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    if (this.keyLight.shadow.mapSize.x !== preset.shadowSize) {
      this.keyLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
    this.applyAnisotropy(preset.anisotropy);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = preset.fogDensity;
    }
    this.room.setQuality?.(settings.grafik_kalitesi, this.isSoftwareGl);
    this.room.lightShaftsGroup.visible = preset.lightShafts;
    const clampedDust = Math.max(0, Math.min(MAX_DUST, preset.dustCount));
    this.room.dustPoints.geometry.setDrawRange(0, clampedDust);
    this.room.dustPoints.visible = clampedDust > 0;

    this.applyWindowWeather();

    if (settings.karakter_modu !== prevMode) {
      this.syncCharacterVisibility();
    }
    if (settings.mac_formati !== prevFormat) {
      this.emitHud();
    }
  }

  public refreshTrophyShelf(): void {
    const profile = loadProfile();
    const ach = loadAchievements();
    const bracket = loadBracketState();
    this.trophyShelf.update(profile, ach, bracket.championships);
  }

  public applyWindowWeather(): void {
    const mode = this.settings.hava_durumu ?? 'sunset';
    const w = resolveWeatherFromClock(mode, new Date());
    const inLivingRoom = this.currentArena === 'living_room';
    resolveAtmosphereState(
      {
        preset: this.settings.atmosfer_preset,
        timeMode: this.settings.zaman_modu,
        weatherMode: mode,
        fallbackTheme: this.settings.oda_temasi,
        date: new Date(),
      },
      this.atmTarget,
    );
    this.currentRaining = inLivingRoom && (w.raining || this.atmTarget.rainSignal);
    this.weatherFX.setRaining(this.currentRaining);
    if (inLivingRoom && !this.neonActive) {
      const prevMood = this.currentBosphorusMood;
      this.currentBosphorusMood = this.atmTarget.bosphorusMood;
      if (!this.atmInitialized) {
        copyAtmosphereState(this.atmCurrent, this.atmTarget);
        this.atmInitialized = true;
        this.envManager.maybeUpdateFromAtmosphere(
          this.renderer,
          this.scene,
          this.atmCurrent,
          this.settings.atmosfer_preset,
          this.simTime,
          true,
        );
        this.applyAtmosphereFrame(this.atmCurrent);
      } else if (prevMood !== this.currentBosphorusMood) {
        this.envManager.maybeUpdateFromAtmosphere(
          this.renderer,
          this.scene,
          this.atmTarget,
          this.settings.atmosfer_preset,
          this.simTime,
          true,
        );
      }
    }
  }

  public unlockAudio(): void {
    this.audio.unlock();
    this.audio.setOutdoorAmbience(this.currentArena === 'sunny_park');
  }

  public subscribeVoices(cb: (voices: VoiceOptionInfo[]) => void): () => void {
    return this.audio.subscribeVoices(cb);
  }

  public testOpponentVoice(): 'custom' | 'folder' | 'tts' | 'subtitle_only' | 'none' {
    const opp = this.selectedOpponent;
    const line = OPPONENT_EXTRA_LINES[opp.id]?.selam ?? `Merhaba! Ben ${opp.ad}.`;
    const force = this.settings.konusma_modu === 'auto_tts';
    this.audio.unlock();
    return this.speakOpponentLineUnified(opp, 'test', [line], {
      priority: 'high',
      source: `test:${opp.id}`,
      forceSpeak: force,
    });
  }

  public getGlbNames(): Record<CharacterKey, string> {
    return { ...this.glbNames };
  }

  public async uploadCharacterGlb(key: CharacterKey, file: File): Promise<boolean> {
    const loaded = await loadGlbFromBlob(file, { castShadow: true, receiveShadow: true }, file.name);
    if (!loaded || this.disposed) return false;
    const saved = await saveStoredCharacterGlb({ key, fileName: file.name, blob: file, updatedAt: Date.now() });
    if (!saved) {
      reportAssetError('engine', 'model', file.name, 'IndexedDB kaydı başarısız');
      disposeLoadedModel(loaded);
      return false;
    }
    this.registerGlbModel(key, loaded, file.name);
    this.syncCharacterVisibility();
    this.notifyAssetsChanged();
    return true;
  }

  public async clearCharacterGlb(key: CharacterKey): Promise<void> {
    await deleteStoredCharacterGlb(key);
    const prev = this.glbModels[key];
    if (prev) {
      this.scene.remove(prev.scene);
      disposeLoadedModel(prev);
      delete this.glbModels[key];
    }
    this.glbNames[key] = '';
    this.syncCharacterVisibility();
    this.notifyAssetsChanged();
  }

  public async uploadOpponentVoices(
    opponentId: 'can' | 'deniz' | 'kerem',
    files: FileList | File[],
  ): Promise<number> {
    const count = await this.audio.addCustomVoiceFiles(opponentId, files);
    this.notifyAssetsChanged();
    return count;
  }

  public getVoiceClipsMeta(opponentId: 'can' | 'deniz' | 'kerem'): CustomVoiceMeta[] {
    return this.audio.getVoiceClipsMeta(opponentId);
  }

  public async previewVoiceClip(
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
  ): Promise<boolean> {
    const meta = this.audio.getVoiceClipsMeta(opponentId).find((c) => c.id === clipId);
    const oppName = OPPONENTS.find((o) => o.id === opponentId)?.ad ?? opponentId;
    const cleanName = meta?.fileName
      ?.replace(/\.(mp3|wav|ogg|m4a)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const text = meta?.subtitle?.trim() || cleanName || 'Özel replik';
    const subId = subtitleManager.show({
      speakerId: opponentId,
      speakerName: oppName,
      text,
      priority: 'high',
      source: `preview:${clipId}`,
      durationMs: meta?.duration ? Math.max(1600, meta.duration * 1000 + 450) : undefined,
    });
    const ok = await this.audio.previewVoiceClip(opponentId, clipId, {
      onStart: () => {
        this.opponentTalking = true;
        subtitleManager.markVoiceStarted(subId, meta?.duration);
      },
      onDuration: (seconds) => {
        subtitleManager.markVoiceStarted(subId, seconds);
      },
      onEnd: () => {
        this.opponentTalking = false;
        subtitleManager.markVoiceEnded(subId);
      },
    });
    if (!ok) {
      subtitleManager.clear('preview_failed');
    }
    return ok;
  }

  public async updateVoiceClipSubtitle(
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
    subtitle: string,
  ): Promise<void> {
    await this.audio.updateVoiceClipSubtitle(opponentId, clipId, subtitle);
  }

  public async deleteVoiceClip(
    opponentId: 'can' | 'deniz' | 'kerem',
    clipId: string,
  ): Promise<void> {
    await this.audio.deleteVoiceClip(opponentId, clipId);
  }

  public getCustomVoiceCount(opponentId?: 'can' | 'deniz' | 'kerem'): number {
    return this.audio.getCustomVoiceCount(opponentId ?? this.selectedOpponent.id);
  }

  public async clearCustomVoices(opponentId?: 'can' | 'deniz' | 'kerem'): Promise<void> {
    await this.audio.clearCustomVoices(opponentId ?? this.selectedOpponent.id);
  }

  public getCustomSfxNames(): Record<CustomSfxKey, string> {
    return this.audio.getCustomSfxNames();
  }

  public async uploadCustomSfx(key: CustomSfxKey, file: File): Promise<boolean> {
    return this.audio.setCustomSfx(key, file);
  }

  public async clearCustomSfx(key: CustomSfxKey): Promise<void> {
    await this.audio.clearCustomSfx(key);
  }

  public resetMatch(alternateServer = false): void {
    this.stats = new MatchStats();
    this.currentMatchId = `match-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.onlineRewardPending = false;
    this.onlineRewardRejectedMsg = null;
    this.lastCoinReward = null;
    if (this.pendingSmashCalloutTimer !== null) {
      window.clearTimeout(this.pendingSmashCalloutTimer);
      this.pendingSmashCalloutTimer = null;
    }
    this.clearDialogueAndTimers(false, 'reset_match');
    this.hasSpokenThisPoint = false;
    this.serveHadReceiverHit = false;
    this.maxPlayerDeficit = 0;
    this.maxOppDeficit = 0;
    this.comebackPlayerAnnounced = false;
    this.comebackOppAnnounced = false;
    this.deuceAnnounced = false;
    this.playerScore = 0;
    this.opponentScore = 0;
    this.playerSets = 0;
    this.opponentSets = 0;
    if (alternateServer) {
      this.initialServer = this.nextMatchInitialServer;
    } else {
      this.initialServer = this.nextMatchInitialServer;
    }
    this.nextMatchInitialServer = nextSetInitialServer(this.initialServer);
    this.server = this.initialServer;
    this.matchPhase = 'servis';
    this.winner = null;
    this.lastPointWinner = null;
    this.pointMessage = '';
    this.setMessage = '';
    this.setMessageTimer = 0;
    this.letReplayActive = false;
    this.letNoticeTimer = 0;
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.ballSpinZ = 0;
    this.ballSpinX = 0;
    this.rallyCount = 0;
    this.totalRallies = 0;
    this.bestRally = 0;
    this.matchElapsed = 0;
    this.hitstopTimer = 0;
    this.rallyStallTimer = 0;
    this.pickupWalkTimer = 0;
    this.oppBendTimer = 0;
    this.playerRecoil = 0;
    this.hitFeedback = null;
    this.hitFeedbackTimer = 0;
    this.oppState = 'play';
    this.oppPos.set(0, 0, OPPONENT_SAFE_BACK_Z);
    this.syncOpponentTransform(0);
    this.oppTargetX = 0;
    this.oppFootwork.reset();
    this.lastOppHipOffsetY = 0;
    this.lastOppLeanX = 0;
    this.oppSwingStage = 'ready';
    this.oppSwingStageTimer = 0;
    this.oppCurrentIK.active = false;
    this.oppTargetIK.active = false;
    this.hasOppBladePrev = false;
    this.hasPlayerBladePrev = false;
    this.playerSwingHitDone = false;
    this.oppServeTimer = 0.85;
    this.ballPickupHeld = false;
    this.ballInFloorPickup = false;
    this.ballVel.set(0, 0, 0);
    this.clearVisualEffects();
    this.skipReplay();
    this.rallyPeakKmh = 0;
    this.replayBuffer.clear();
    this.replayBuffer.clearClip();
    this.replayRecordError = '';
    this.emitReplayHud();
    this.placeBallForServe();
    this.transitionFlowState('WAIT_SERVE', 'reset_match');
    this.emitHud();
    if (!this.onlineRole && !this.trickShotActive && this.mode === 'playing') {
      const greeting = OPPONENT_EXTRA_LINES[this.selectedOpponent.id]?.selam;
      if (greeting) {
        this.speakOpponentLineUnified(this.selectedOpponent, 'selam', [greeting], {
          priority: 'normal',
          source: 'match:start',
          cooldownMs: 3500,
        });
      }
    }
  }

  private clearVisualEffects(): void {
    for (let i = 0; i < this.trailNodes.length; i++) {
      this.trailNodes[i].mesh.visible = false;
    }
    for (let i = 0; i < this.bounceRings.length; i++) {
      this.bounceRings[i].mesh.visible = false;
    }
    this.bounceMarks.clear();
    this.secondBallActive = false;
    this.secondBallMesh.visible = false;
    this.secondBallShadow.visible = false;
    this.secondBallTrail.clear();
  }

  private placeBallForServe(): void {
    if (this.server === 'player') {
      this.ballPos.set(
        THREE.MathUtils.clamp(this.racketPos.x - 0.06, -TABLE_HALF_W + 0.16, TABLE_HALF_W - 0.16),
        TABLE_HEIGHT + 0.26,
        TABLE_HALF_L - 0.06,
      );
    } else {
      this.ballPos.set(
        THREE.MathUtils.clamp(this.oppPos.x + 0.12, -TABLE_HALF_W + 0.16, TABLE_HALF_W - 0.16),
        TABLE_HEIGHT + 0.28,
        -TABLE_HALF_L + 0.06,
      );
    }
    this.ballVel.set(0, 0, 0);
    this.ballSpinZ = 0;
    this.ballSpinX = 0;
    this.lastBounceSide = null;
    this.oppBounceCount = 0;
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.hitNetAndFailed = false;
  }

  private triggerLetReplay(): void {
    this.audio.playNetTouch({ x: 0, y: TABLE_HEIGHT + 0.14, z: 0 });
    this.letReplayActive = true;
    this.letNoticeTimer = 1.65;
    this.pointMessage = 'LET — Servis Tekrarı';
    this.matchPhase = 'servis';
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.oppBounceCount = 0;
    this.hitNetAndFailed = false;
    this.oppServeTimer = 1.15;
    this.oppState = 'play';
    this.ballInFloorPickup = false;
    this.ballPickupHeld = false;
    this.clearVisualEffects();
    this.placeBallForServe();
    this.transitionFlowState('WAIT_SERVE', 'serve_let_replay');
    this.emitHud();
    const letPick = pickRandomLine(EVENT_CALLOUTS.letServe);
    this.speakEventLine('spiker', 'Spiker', letPick.text, 'normal', 'event:let', 2500);
  }

  private serveBall(who: Side): void {
    // Defer speechSynthesis.cancel() off the serve frame so OS speech IPC never stalls ball launch
    this.clearDialogueAndTimers(false, 'serve_start', true);
    this.setBreakTowelTimer = 0;
    this.opponentChar.setIdleProp?.('none', 0);
    this.hasSpokenThisPoint = false;
    this.serveHadReceiverHit = false;
    this.rallyStallTimer = 0;
    this.matchPhase = 'ralli';
    this.rallyCount = 0;
    this.pointMessage = '';
    this.letReplayActive = false;
    this.letNoticeTimer = 0;
    this.lastHitter = who;
    this.lastBounceSide = null;
    this.oppBounceCount = 0;
    this.oppSwingStage = 'ready';
    this.oppSwingStageTimer = 0;
    this.playerSwingHitDone = false;
    this.hasOppBladePrev = false;
    this.hasPlayerBladePrev = false;
    this.isServeFlight = true;
    this.serveOwnBounceCount = 0;
    this.serveStartX = this.ballPos.x;
    this.serveGrazedNet = false;
    this.hitNetAndFailed = false;
    if (!this.onlineRole && !this.trickShotActive) {
      this.rallyPeakKmh = 0;
      this.replayBuffer.clear();
      this.replayRecordError = '';
    }
    this.transitionFlowState('RALLY', `${who}_serve`);

    if (who === 'player') {
      const equip = getEffectiveEquipmentPhysics(
        this.equipmentState.equippedBlade,
        this.equipmentState.equippedRubber,
        this.equalRackets,
      );
      const aimX = THREE.MathUtils.clamp(this.pointerNDC.x * 0.62, -TABLE_HALF_W + 0.18, TABLE_HALF_W - 0.18);
      const aimZ = -TABLE_HALF_L * 0.56;
      const gravMult = getPartyGravityMult(this.partyModifiers);
      const v = solveServeVelocity(
        this.ballPos.x,
        this.ballPos.y,
        this.ballPos.z,
        aimX,
        aimZ,
        THREE.MathUtils.clamp((0.82 / Math.min(1.12, equip.speed)) / Math.sqrt(gravMult), 0.72, 1.15),
        0.27,
      );
      this.ballVel.set(v.vx, v.vy * Math.sqrt(gravMult), v.vz);
      this.ballSpinZ = THREE.MathUtils.clamp(this.pointerVel.x * 0.35 * equip.spin, -1.6, 1.6);
      this.ballSpinX = THREE.MathUtils.clamp(
        (this.pointerVel.y * 0.28 + equip.topspinBias * 0.3) * equip.spin,
        -1.0,
        1.0,
      );
      this.playerSwingTimer = 0.22;
      this.registerShot(false, false);
      this.audio.playRacketHit(0.72, false, this.ballSpinZ, this.ballPos);
      this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, 6);
      this.callbacks.onPlayerHitEvent?.('serve');
      this.planOpponentReturn();
    } else {
      const weakCol = pickWeakColumnFromHeat(this.stats.heat, this.stats.playerLossZones);
      const plan = computeOpponentServePlan(
        this.selectedOpponent.id,
        weakCol,
        Math.random,
        this.aiPlayStyle,
      );
      let serveAimX = plan.aimX;
      if (
        this.settings.kural_modu === 'official' &&
        !isDiagonalServeValid(this.serveStartX, serveAimX)
      ) {
        serveAimX = -Math.sign(this.serveStartX || 1) * Math.max(0.22, Math.abs(serveAimX));
      }
      const gravMult = getPartyGravityMult(this.partyModifiers);
      const v = solveServeVelocity(
        this.ballPos.x,
        this.ballPos.y,
        this.ballPos.z,
        serveAimX,
        plan.aimZ,
        plan.flightTime / Math.sqrt(gravMult),
        0.28,
      );
      this.ballVel.set(v.vx, v.vy * Math.sqrt(gravMult), v.vz);
      this.ballSpinZ = plan.spinZ;
      this.ballSpinX = plan.spinX;
      this.oppSwingTimer = 0.28;
      this.oppForehand = plan.aimX >= 0;
      this.registerShot(false, false);
      this.audio.playRacketHit(0.7, true, plan.spinZ, this.ballPos);
      this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, 5);
    }
    if (this.partyModifiers.doubleBall) {
      this.secondBallSpawnTimer = 0.65;
      this.secondBallActive = false;
      this.secondBallMesh.visible = false;
      this.secondBallShadow.visible = false;
      this.secondBallTrail.clear();
    }
    this.emitHud();
  }

  private performPlayerHit(isActiveSwing: boolean, timing?: TimingQuality): void {
    if (timing) {
      this.hitFeedbackSeq += 1;
      this.hitFeedback = { label: timing, seq: this.hitFeedbackSeq };
      this.hitFeedbackTimer = 0.85;
    }

    // Doğrulanmış temas anında fiziksel hız/mikro-hitstop/efekt
    this.serveHadReceiverHit = true;
    this.lastHitter = 'player';
    this.lastBounceSide = null;
    this.oppBounceCount = 0;
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.hitNetAndFailed = false;
    this.rallyCount += 1;
    if (this.rallyCount > this.bestRally) this.bestRally = this.rallyCount;

    const timingSpeed =
      timing === 'Kusursuz' ? 1.16 : timing === 'Erken' || timing === 'Geç' ? 0.92 : 1.0;
    const timingDepth =
      timing === 'Kusursuz' ? 0.38 : timing === 'Erken' ? 0.24 : timing === 'Geç' ? 0.28 : 0.34;
    const timingSpinX =
      timing === 'Kusursuz' ? 0.42 : timing === 'Erken' ? 0.2 : timing === 'Geç' ? -0.35 : 0;
    const swingBonus = (isActiveSwing ? 1.18 : 0.96) * timingSpeed;
    const equip = getEffectiveEquipmentPhysics(
      this.equipmentState.equippedBlade,
      this.equipmentState.equippedRubber,
      this.equalRackets,
    );

    // Gerçek görsel raket lastiği normalini kullan (Render = Fizik)
    const normal = this.paddleNormalScratch.copy(this.currPlayerBlade.normal);
    if (normal.z > 0) normal.negate();
    if (normal.z > -0.25) normal.z = -0.78;
    normal.normalize();

    const pVel = {
      x: this.paddleKinematics.linearVel.x + this.pointerVel.x * 0.45,
      y: this.paddleKinematics.linearVel.y + this.pointerVel.y * 0.45,
      z: this.paddleKinematics.linearVel.z - (isActiveSwing ? 2.1 : 0.4),
    };
    const impact = resolvePaddleImpact(
      { x: this.ballVel.x, y: this.ballVel.y, z: this.ballVel.z },
      this.ballSpinZ,
      this.ballSpinX,
      pVel,
      this.paddleKinematics.angularVel,
      { x: normal.x, y: normal.y, z: normal.z },
      {
        restitution: 0.85 * equip.speed,
        friction: 0.62 * equip.spin,
        spinTransfer: 0.56 * equip.spin,
        topspinBias: equip.topspinBias,
      },
    );

    const isManual = this.settings.vurus_modu === 'manuel';
    const lateralAim = THREE.MathUtils.clamp(
      this.pointerNDC.x * 0.8 + (this.pointerVel.x * 0.16 + impact.velocity.x * 0.04) / equip.control,
      -TABLE_HALF_W + 0.14,
      TABLE_HALF_W - 0.14,
    );
    const depth = THREE.MathUtils.clamp(
      0.45 + (isActiveSwing ? timingDepth : 0.22) + (impact.impactStrength - 0.5) * 0.14,
      0.34,
      0.86,
    );
    const targetZ = -TABLE_HALF_L * depth;
    const flight = THREE.MathUtils.clamp(
      0.56 / (swingBonus * equip.speed * (0.9 + impact.impactStrength * 0.16)),
      0.34,
      0.68,
    );

    const spinZ = THREE.MathUtils.clamp(
      impact.spinZ * (isManual ? 0.85 : 0.6) + this.pointerVel.x * 0.35 * equip.spin,
      -2.8,
      2.8,
    );
    const spinX = THREE.MathUtils.clamp(
      impact.spinX * (isManual ? 0.82 : 0.62) + (this.pointerVel.y * 0.3 + timingSpinX) * equip.spin,
      -2.4,
      2.4,
    );

    const rallyMult = getPartyRallySpeedMult(this.partyModifiers, this.rallyCount);
    const gravMult = getPartyGravityMult(this.partyModifiers);
    const effectiveGravity = GRAVITY * gravMult - spinX * SPIN_X_MAGNUS_ACCEL * equip.magnus;
    const v = solveBallisticVelocity(
      this.ballPos.x,
      this.ballPos.y,
      this.ballPos.z,
      lateralAim,
      TABLE_HEIGHT + getPartyBallRadius(this.partyModifiers),
      targetZ,
      Math.max(0.26, flight / rallyMult),
      effectiveGravity,
    );

    const physBlend = isManual ? 0.26 : 0.12;
    this.ballVel.set(
      THREE.MathUtils.lerp(v.vx, impact.velocity.x, physBlend * 0.45),
      Math.max(THREE.MathUtils.lerp(v.vy, impact.velocity.y, physBlend * 0.2), spinX > 0.3 ? 1.72 : 1.5),
      Math.min(-1.8, THREE.MathUtils.lerp(v.vz, impact.velocity.z, physBlend * 0.35)),
    );
    this.ballSpinZ = spinZ;
    this.ballSpinX = spinX;
    this.registerShot(true, false);
    this.bestRally = this.stats.maxRally;

    const hitEnergy = THREE.MathUtils.clamp(
      impact.impactStrength * (timing === 'Kusursuz' ? 1.15 : isActiveSwing ? 1.0 : 0.78),
      0.35,
      1.35,
    );
    this.playerSwingTimer = Math.min(0.14, this.playerSwingTimer > 0 ? this.playerSwingTimer : 0.14);
    this.playerRecoil = timing === 'Kusursuz' ? 1.2 : Math.max(0.5, hitEnergy * 0.9);
    // Keep simulation fluid on contact (squash/recoil/particles/audio convey impact without frame freeze)
    this.hitstopTimer = 0;
    if (this.settings.kamera_sarsintisi !== false) {
      this.shakeTrauma = Math.min(
        1,
        this.shakeTrauma + (hitEnergy > 0.95 ? 0.32 : timing === 'Kusursuz' ? 0.28 : isActiveSwing ? 0.2 : 0.1),
      );
    }
    this.audio.playRacketHit(
      THREE.MathUtils.clamp(0.55 + hitEnergy * 0.42, 0.55, 1.0),
      false,
      Math.hypot(this.ballSpinZ, this.ballSpinX),
      this.ballPos,
    );
    this.triggerBallSquash(normal);
    this.spawnBurst(
      this.ballPos.x,
      this.ballPos.y,
      this.ballPos.z,
      hitEnergy > 0.95 || timing === 'Kusursuz' ? 14 : isActiveSwing ? 10 : 6,
    );
    this.callbacks.onPlayerHitEvent?.(
      Math.hypot(this.ballSpinZ, this.ballSpinX) >= 0.65 ? 'spin' : 'flat',
    );

    this.planOpponentReturn();
    this.emitHud();
    if (!this.trickShotActive && !this.onlineRole && (this.shotSpeed.kmh >= 85 || timing === 'Kusursuz')) {
      const smashPick = pickRandomLine(EVENT_CALLOUTS.smashPlayer);
      if (this.pendingSmashCalloutTimer !== null) {
        window.clearTimeout(this.pendingSmashCalloutTimer);
      }
      this.pendingSmashCalloutTimer = window.setTimeout(() => {
        this.pendingSmashCalloutTimer = null;
        if (this.disposed || this.mode !== 'playing' || this.trickShotActive || this.onlineRole) return;
        this.speakEventLine('spiker', 'Spiker', smashPick.text, 'low', 'event:smash', 7000);
      }, 40);
    }
  }

  private planOpponentReturn(): void {
    const baseErrRate = effectiveAiErrorRate(this.selectedOpponent.hata_orani, this.aiPlayStyle);
    const errRate = this.isServeFlight && this.rallyCount === 0 ? baseErrRate * 0.5 : baseErrRate;
    this.oppPlannedError = planReturn(errRate, this.rallyCount);
    this.oppWillHitThisBall = !this.oppPlannedError;
    this.oppMissBiasX = this.oppPlannedError
      ? (Math.random() < 0.5 ? -1 : 1) * (this.isServeFlight ? 0.19 : 0.23)
      : 0;
    this.oppMissBiasZ = this.oppPlannedError ? (this.isServeFlight ? 0.1 : 0.14) : 0;
    this.oppSwingStage = 'ready';
    this.oppSwingStageTimer = 0;
    this.oppTargetHitTime = this.simTime + this.selectedOpponent.tepki_gecikmesi;
    this.oppFootwork.triggerSplitStep();
  }

  private performOpponentHit(): void {
    this.serveHadReceiverHit = true;
    this.lastHitter = 'opponent';
    this.lastBounceSide = null;
    this.oppBounceCount = 0;
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.hitNetAndFailed = false;
    this.playerSwingHitDone = false;
    this.rallyCount += 1;

    const weakCol = pickWeakColumnFromHeat(this.stats.heat, this.stats.playerLossZones);
    const shot = computeOpponentAiShot(
      this.selectedOpponent.id,
      this.rallyCount,
      Math.random,
      weakCol,
      this.aiPlayStyle,
    );
    const rallyMult = getPartyRallySpeedMult(this.partyModifiers, this.rallyCount);
    const gravMult = getPartyGravityMult(this.partyModifiers);
    const effectiveGravity = GRAVITY * gravMult - shot.spinX * SPIN_X_MAGNUS_ACCEL;
    const v = solveBallisticVelocity(
      this.ballPos.x,
      this.ballPos.y,
      this.ballPos.z,
      shot.aimX,
      TABLE_HEIGHT + getPartyBallRadius(this.partyModifiers),
      shot.aimZ,
      Math.max(0.28, shot.flightTime / rallyMult),
      effectiveGravity,
    );
    this.ballVel.set(v.vx, Math.max(v.vy, shot.minVy), v.vz);
    this.ballSpinZ = shot.spinZ;
    this.ballSpinX = shot.spinX;
    this.registerShot(true, false);
    this.bestRally = this.stats.maxRally;
    this.oppSwingTimer = 0.24;
    this.oppSwingStage = 'follow';
    this.oppSwingStageTimer = 0;
    this.oppForehand = this.ballPos.x >= this.oppPos.x;
    this.audio.playRacketHit(shot.hitIntensity, true, shot.spinZ, this.ballPos);
    this.triggerBallSquash(this.currOppBlade.normal);
    this.spawnBurst(this.ballPos.x, this.ballPos.y, this.ballPos.z, shot.hitIntensity >= 0.85 ? 9 : 6);
    this.emitHud();
  }

  private finishPoint(pointWinner: Side, reason?: string): void {
    if (
      this.flowState === 'POINT_END' ||
      this.flowState === 'PICKUP' ||
      this.flowState === 'RETURN_READY' ||
      this.flowState === 'MATCH_OVER'
    ) {
      return;
    }
    const wasUnreturnedServe = this.isServeFlight && !this.serveHadReceiverHit;
    this.isServeFlight = false;
    this.serveOwnBounceCount = 0;
    this.serveGrazedNet = false;
    this.secondBallActive = false;
    this.secondBallMesh.visible = false;
    this.secondBallShadow.visible = false;
    this.secondBallTrail.clear();
    this.lastPointWinner = pointWinner;
    this.stats.point(pointWinner, this.server);
    recordDaily({ rally: this.stats.maxRally, aces: this.stats.aces });
    this.totalRallies += Math.max(1, this.rallyCount);
    if (this.rallyCount > this.bestRally) this.bestRally = this.rallyCount;

    if (pointWinner === 'player') {
      this.playerScore += 1;
      this.pointMessage = reason ? `${reason} · Sayı sizin!` : 'Sayı sizin!';
      this.opponentChar.setExpression?.('frustrated', 1.8);
    } else {
      this.opponentScore += 1;
      this.pointMessage = reason
        ? `${reason} · ${this.selectedOpponent.ad} sayı aldı`
        : `${this.selectedOpponent.ad} sayı aldı`;
      this.opponentChar.setExpression?.('excited', 1.8);
    }
    this.stats.recordScorePoint(
      pointWinner,
      this.playerScore,
      this.opponentScore,
      this.playerSets + this.opponentSets + 1,
    );

    if (this.opponentScore > this.playerScore) {
      this.maxPlayerDeficit = Math.max(this.maxPlayerDeficit, this.opponentScore - this.playerScore);
    }
    if (this.playerScore > this.opponentScore) {
      this.maxOppDeficit = Math.max(this.maxOppDeficit, this.playerScore - this.opponentScore);
    }

    this.audio.playPointChime(pointWinner === 'player');

    const setWinner = checkMatchWinner({
      playerScore: this.playerScore,
      opponentScore: this.opponentScore,
      targetScore: this.targetScore,
      twoPointLead: effectiveTwoPointLead(this.settings.kural_modu, this.settings.iki_fark_sarti),
    });

    if (setWinner) {
      if (setWinner === 'player') this.playerSets += 1;
      else this.opponentSets += 1;

      const seriesWinner = checkSeriesWinner(
        this.playerSets,
        this.opponentSets,
        this.settings.mac_formati,
      );

      if (seriesWinner) {
        recordMatch(seriesWinner === 'player', this.selectedOpponent.id, this.currentArena);
        recordProfileRecords({ speedKmh: this.stats.maxSpeedKmh, rally: this.stats.maxRally });
        if (seriesWinner === 'player' && this.stats.errors <= 2) recordDaily({ clean: 1 });
        if (this.onlineRole) {
          // Online modda coin ödülü yalnızca sunucunun imzaladığı reward:claim olayıyla verilir.
          this.lastCoinReward = null;
          this.onlineRewardPending = this.onlineRole !== 'spectator';
          this.onlineRewardRejectedMsg = null;
        } else {
          const rewardRes = rewardMatchOnce(
            this.currentMatchId,
            'ai',
            seriesWinner === 'player',
            this.selectedOpponent.seviye,
            this.bestRally,
          );
          this.lastCoinReward = {
            granted: rewardRes.granted,
            totalCoins: rewardRes.coins,
            reason: rewardRes.breakdown.reason,
            rallyBonus: rewardRes.breakdown.rallyBonus,
          };
        }
        this.refreshTrophyShelf();
        this.winner = seriesWinner;
        this.matchPhase = 'bitti';
        this.sendOnlineSnapshot(true);
        this.clearDialogueAndTimers(false, 'match_over');
        this.audio.playMatchEndFanfare(seriesWinner === 'player');
        this.transitionFlowState('MATCH_OVER', `${seriesWinner}_won_match`);
        const extra = OPPONENT_EXTRA_LINES[this.selectedOpponent.id];
        if (extra) {
          const lost = seriesWinner === 'player';
          this.sayOpponentLine(lost ? 'mac_yenilgi' : 'mac_zafer', lost ? extra.mac_yenilgi : extra.mac_zafer, 'high');
        }
        if (!this.onlineRole && !this.trickShotActive) {
          this.replayBuffer.captureClip('match_point', this.rallyPeakKmh, this.rallyCount);
          this.emitReplayHud();
        }
        this.emitHud();
        return;
      }

      // Advance to next set (alternate initial server)
      const finishedSetNo = this.playerSets + this.opponentSets;
      const scoreSummary = `${this.opponentScore}-${this.playerScore}`;
      this.setMessage =
        setWinner === 'player'
          ? `${finishedSetNo}. Set Senin! (${scoreSummary})`
          : `${finishedSetNo}. Set ${this.selectedOpponent.ad}'ın (${scoreSummary})`;
      this.setMessageTimer = 2.8;
      this.setBreakTowelTimer = 2.6;
      this.playerScore = 0;
      this.opponentScore = 0;
      this.maxPlayerDeficit = 0;
      this.maxOppDeficit = 0;
      this.comebackPlayerAnnounced = false;
      this.comebackOppAnnounced = false;
      this.deuceAnnounced = false;
      this.initialServer = nextSetInitialServer(this.initialServer);
      this.server = this.initialServer;
      this.oppPos.set(0, 0, OPPONENT_SAFE_BACK_Z);
      this.syncOpponentTransform(0);
      this.oppState = 'play';
      this.ballInFloorPickup = false;
      this.ballPickupHeld = false;
      this.oppServeTimer = 1.25;
      this.matchPhase = 'servis';
      this.clearVisualEffects();
      this.placeBallForServe();
      this.transitionFlowState('WAIT_SERVE', `next_set_${finishedSetNo + 1}`);
      const setPool = setWinner === 'player' ? EVENT_CALLOUTS.setWonPlayer : EVENT_CALLOUTS.setWonOpponent;
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(setPool).text, 'high', 'event:set_end');
      this.emitHud();
      return;
    }

    // Rotate server properly
    this.server = computeServer(
      this.playerScore,
      this.opponentScore,
      this.targetScore,
      this.initialServer,
    );

    // Clamp floor pickup target strictly outside the table volume so opponent can ALWAYS reach it
    const safePickup = clampSafePickupTarget(this.ballPos.x, this.ballPos.z);
    this.floorBallPos.set(safePickup.ballX, BALL_RADIUS, safePickup.ballZ);
    this.pickupTargetX = safePickup.walkX;
    this.pickupTargetZ = safePickup.walkZ;
    this.ballVel.set(0, 0, 0);
    this.ballInFloorPickup = true;
    this.ballPickupHeld = false;
    this.matchPhase = 'top_alma';
    this.oppState = 'to_ball';
    this.pickupWalkTimer = 0;
    this.oppBendTimer = 0;
    this.transitionFlowState('POINT_END', `${pointWinner}_scored`);

    const twoPt = effectiveTwoPointLead(this.settings.kural_modu, this.settings.iki_fark_sarti);
    const neededSets = setsToWin(this.settings.mac_formati);
    const pMatchPt =
      this.playerSets + 1 >= neededSets &&
      checkMatchWinner({
        playerScore: this.playerScore + 1,
        opponentScore: this.opponentScore,
        targetScore: this.targetScore,
        twoPointLead: twoPt,
      }) === 'player';
    const oMatchPt =
      this.opponentSets + 1 >= neededSets &&
      checkMatchWinner({
        playerScore: this.playerScore,
        opponentScore: this.opponentScore + 1,
        targetScore: this.targetScore,
        twoPointLead: twoPt,
      }) === 'opponent';
    const deuceNow = isDeuceScore(this.playerScore, this.opponentScore, this.targetScore);
    const justEnteredDeuce = deuceNow && !this.deuceAnnounced;
    if (justEnteredDeuce) this.deuceAnnounced = true;

    let comebackPool: readonly string[] | null = null;
    if (
      pointWinner === 'player' &&
      !this.comebackPlayerAnnounced &&
      this.maxPlayerDeficit >= 3 &&
      this.playerScore >= this.opponentScore
    ) {
      this.comebackPlayerAnnounced = true;
      comebackPool = EVENT_CALLOUTS.comebackPlayer;
    } else if (
      pointWinner === 'opponent' &&
      !this.comebackOppAnnounced &&
      this.maxOppDeficit >= 3 &&
      this.opponentScore >= this.playerScore
    ) {
      this.comebackOppAnnounced = true;
      comebackPool = EVENT_CALLOUTS.comebackOpponent;
    }

    if (reason === 'Çapraz servis hatası') {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(EVENT_CALLOUTS.diagonalFault).text, 'normal', 'event:fault');
    } else if (reason === 'Servis hatası') {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(EVENT_CALLOUTS.serveFault).text, 'normal', 'event:fault');
    } else if (pMatchPt) {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(EVENT_CALLOUTS.matchPointPlayer).text, 'high', 'event:match_point', 12000);
    } else if (oMatchPt) {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(EVENT_CALLOUTS.matchPointOpponent).text, 'high', 'event:match_point', 12000);
    } else if (comebackPool) {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(comebackPool).text, 'high', 'event:comeback');
    } else if (justEnteredDeuce) {
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(EVENT_CALLOUTS.deuce).text, 'high', 'event:deuce');
    } else if (wasUnreturnedServe && !reason) {
      const acePool = pointWinner === 'player' ? EVENT_CALLOUTS.acePlayer : EVENT_CALLOUTS.aceOpponent;
      this.speakEventLine('spiker', 'Spiker', pickRandomLine(acePool).text, 'normal', 'event:ace', 5000);
    }

    if (!this.onlineRole && !this.trickShotActive) {
      const autoReason = shouldAutoTriggerReplay(this.rallyPeakKmh, this.rallyCount, false);
      const captured = this.replayBuffer.captureClip(
        autoReason ?? 'manual',
        this.rallyPeakKmh,
        this.rallyCount,
      );
      if (captured && autoReason) {
        this.startLastReplay(false);
      } else {
        this.emitReplayHud();
      }
    }

    this.emitHud();
  }

  /**
   * Single centralized dialogue trigger: ONLY invoked once per point at PICKUP bend moment.
   * Never coupled to speechSynthesis.onend for gameplay flow or subtitle hide.
   */
  private triggerOpponentVoiceLine(): void {
    if (this.hasSpokenThisPoint || this.mode !== 'playing') return;
    this.hasSpokenThisPoint = true;

    const opp = this.selectedOpponent;
    const playerWon = this.lastPointWinner === 'player';
    const extra = OPPONENT_EXTRA_LINES[opp.id];
    if (extra && this.rallyCount >= 8) {
      this.sayOpponentLine(
        playerWon ? 'ralli_kaybetti' : 'ralli_kazandi',
        playerWon ? extra.ralli_kaybetti : extra.ralli_kazandi,
      );
    } else {
      this.sayOpponentLine(
        playerWon ? 'oyuncu' : 'rakip',
        playerWon ? opp.replikler_oyuncu_kazandi : opp.replikler_rakip_kazandi,
      );
    }
  }

  private sayOpponentLine(category: string, pool: string[], priority: SubtitlePriority = 'normal'): void {
    this.speakOpponentLineUnified(this.selectedOpponent, category, pool, {
      priority,
      source: `opp:${this.selectedOpponent.id}:${category}`,
    });
  }

  private speakOpponentLineUnified(
    opponent: OpponentProfile,
    category: string,
    pool: readonly string[],
    options?: {
      priority?: SubtitlePriority;
      source?: string;
      cooldownMs?: number;
      forceSpeak?: boolean;
      speak?: boolean;
    },
  ): 'custom' | 'folder' | 'tts' | 'subtitle_only' | 'none' {
    if (pool.length === 0) return 'none';
    const key = `${opponent.id}:${category}`;
    const recent = this.recentLineIndices.get(key) ?? [];
    const maxRecent = Math.min(3, Math.max(1, pool.length - 1));
    let idx = pickNonRepeatingIndex(pool.length, this.lastLineIndex.get(key) ?? -1);
    if (pool.length > 2 && recent.includes(idx)) {
      const candidates: number[] = [];
      for (let i = 0; i < pool.length; i++) {
        if (!recent.includes(i)) candidates.push(i);
      }
      if (candidates.length > 0) {
        idx = candidates[Math.floor(Math.random() * candidates.length)];
      }
    }
    this.lastLineIndex.set(key, idx);
    recent.push(idx);
    while (recent.length > maxRecent) recent.shift();
    this.recentLineIndices.set(key, recent);
    const fallbackText = pool[idx];

    const subId = subtitleManager.show(
      {
        speakerId: opponent.id,
        speakerName: opponent.ad,
        text: fallbackText,
        priority: options?.priority ?? 'normal',
        source: options?.source,
      },
      options?.cooldownMs ? { cooldownMs: options.cooldownMs } : undefined,
    );

    if (subtitleManager.isEnabled() && subId === null) {
      return 'none';
    }

    if (options?.speak === false) {
      return 'subtitle_only';
    }

    const spoken = this.audio.speakOpponentLine(
      opponent.id,
      fallbackText,
      {
        onStart: () => {
          this.opponentTalking = true;
          subtitleManager.markVoiceStarted(subId);
        },
        onDuration: (seconds) => {
          subtitleManager.markVoiceStarted(subId, seconds);
        },
        onText: (actualText) => {
          subtitleManager.updateText(subId, actualText);
        },
        onEnd: () => {
          this.opponentTalking = false;
          subtitleManager.markVoiceEnded(subId);
        },
      },
      Boolean(options?.forceSpeak),
    );

    if (spoken.text && spoken.text !== fallbackText) {
      subtitleManager.updateText(subId, spoken.text);
    }
    if (spoken.mode === 'none' || spoken.mode === 'subtitle_only') {
      this.opponentTalking = false;
    }
    return spoken.mode;
  }

  public speakEventLine(
    speakerId: string,
    speakerName: string,
    text: string,
    priority: SubtitlePriority = 'normal',
    source?: string,
    cooldownMs?: number,
    options?: { speak?: boolean; forceSpeak?: boolean; durationMs?: number },
  ): void {
    const clean = text.trim();
    if (!clean) return;
    const subId = subtitleManager.show(
      {
        speakerId,
        speakerName,
        text: clean,
        priority,
        source,
        durationMs: options?.durationMs,
      },
      cooldownMs ? { cooldownMs } : undefined,
    );
    if (subtitleManager.isEnabled() && subId === null) {
      return;
    }
    if (options?.speak === false) {
      return;
    }
    this.audio.speakText(
      speakerId,
      clean,
      {
        onStart: () => {
          if (speakerId === this.selectedOpponent.id) this.opponentTalking = true;
          subtitleManager.markVoiceStarted(subId);
        },
        onDuration: (seconds) => {
          subtitleManager.markVoiceStarted(subId, seconds);
        },
        onEnd: () => {
          if (speakerId === this.selectedOpponent.id) this.opponentTalking = false;
          subtitleManager.markVoiceEnded(subId);
        },
      },
      Boolean(options?.forceSpeak),
    );
  }

  private spawnBurst(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.5);
      p.vel.set(
        (Math.random() - 0.5) * 1.9,
        0.5 + Math.random() * 1.5,
        (Math.random() - 0.5) * 1.9,
      );
      p.life = 0;
      p.maxLife = 0.22 + Math.random() * 0.16;
    }
  }

  private spawnBounceRing(x: number, z: number, spinZ = 0, speedSq = 0, spinX = 0): void {
    const ring = this.bounceRings[this.bounceRingCursor];
    this.bounceRingCursor = (this.bounceRingCursor + 1) % this.bounceRings.length;
    ring.mesh.visible = true;
    ring.mesh.position.set(x, TABLE_HEIGHT + 0.005, z);
    ring.mesh.scale.setScalar(speedSq > 42 ? 1.25 : 1);
    if (speedSq > 42) {
      ring.mat.color.setHex(0xfbbf24);
    } else if (spinX > 0.45) {
      ring.mat.color.setHex(0xf43f5e); // topspin: crimson
    } else if (spinX < -0.45) {
      ring.mat.color.setHex(0x14b8a6); // backspin: teal
    } else if (spinZ > 0.7) {
      ring.mat.color.setHex(0xff8a2a);
    } else if (spinZ < -0.7) {
      ring.mat.color.setHex(0x38bdf8);
    } else {
      ring.mat.color.setHex(0xfff8e6);
    }
    ring.mat.opacity = speedSq > 42 ? 0.8 : 0.65;
    ring.life = 0;
  }

  private updateCameraTargets(): void {
    // Dikey ekranda TV açısı masanın tamamını alabilsin diye daha geniş
    const tvTall =
      this.camera.aspect < 0.9 && this.settings.kamera_acisi === 'tv' &&
      this.mode !== 'title' && this.mode !== 'editor';
    const fov = tvTall ? 74 : this.camera.aspect < 0.9 ? 58 : 44;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.mode === 'title') {
      this.desiredCamPos.set(0, 1.5, 2.72);
      this.desiredCamLook.set(0, 0.96, -0.45);
    } else if (this.mode === 'editor') {
      if (this.camera.aspect < 0.9) {
        this.desiredCamPos.set(-0.78, 1.12, 5.85);
        this.desiredCamLook.set(-0.78, -0.3, 1.35);
      } else {
        this.desiredCamPos.set(0.24, 1.18, 5.48);
        this.desiredCamLook.set(0.22, 0.88, 1.15);
      }
    } else if (this.onlineRole === 'spectator' && this.settings.kamera_acisi !== 'tv') {
      // Koltuktan izleyici kamerası
      this.desiredCamPos.set(2.05, 1.48, -4.35);
      this.desiredCamLook.set(0, 0.9, 0);
    } else if (this.settings.kamera_acisi === 'takip') {
      const px = this.racketPos.x;
      const tall = this.camera.aspect < 0.9;
      this.desiredCamPos.set((tall ? 0.9 : 1.35) + px * 0.45, tall ? 3.1 : 2.45, tall ? 5.4 : 4.1);
      this.desiredCamLook.set(px * 0.2 + this.ballPos.x * 0.2, 0.7, -0.1 + this.ballPos.z * 0.08);
    } else if (this.settings.kamera_acisi === 'tv') {
      // TV Broadcast: elevated diagonal angle smoothly tracking the ball
      const tall = this.camera.aspect < 0.9;
      this.desiredCamPos.set(
        (tall ? 3.0 : 3.65) + this.ballPos.x * 0.25,
        tall ? 3.45 : 2.5,
        (tall ? 4.4 : 2.65) + this.ballPos.z * 0.14,
      );
      this.desiredCamLook.set(this.ballPos.x * 0.32, 0.72, this.ballPos.z * 0.28 - 0.1);
    } else {
      // First-person (FPS) eye-height camera with racket feel
      this.desiredCamPos.set(this.racketPos.x * 0.14, 1.46, 2.02);
      this.desiredCamLook.set(
        this.racketPos.x * 0.08 + this.ballPos.x * 0.05,
        0.94,
        -0.58,
      );
    }
    // Hide local player head in FPS mode so avatar geometry never clips the lens
    if (this.playerBody?.head) {
      this.playerBody.head.visible = this.settings.kamera_acisi !== 'birinci';
    }
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.9 ? 58 : 44;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.postFx.resize(w, h, this.renderer.getPixelRatio());
    this.updateCameraTargets();
    if (this.mode === 'editor') {
      this.camPos.copy(this.desiredCamPos);
      this.camLook.copy(this.desiredCamLook);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }
  }

  private syncTvScoreboard(forceImmediate = false): void {
    const urgentKey = [
      this.selectedOpponent.id,
      this.opponentScore,
      this.playerScore,
      this.opponentSets,
      this.playerSets,
      this.settings.mac_formati,
      this.letReplayActive ? 'let' : '',
      this.targetScore,
      this.server,
      this.winner ?? '',
      this.mode,
    ].join('|');
    const key = `${urgentKey}|${this.matchPhase}`;
    if (key === this.lastTvStateKey) return;
    // Defer phase-only repaints ('servis' -> 'ralli') off the serve frame to avoid 1024x512 GPU upload stalls
    if (!forceImmediate && urgentKey === this.lastTvUrgentKey && this.lastTvUrgentKey !== '') {
      if (this.pendingTvSyncAt === null) {
        this.pendingTvSyncAt = this.simTime + 0.14;
      }
      return;
    }
    this.pendingTvSyncAt = null;
    this.lastTvUrgentKey = urgentKey;
    this.lastTvStateKey = key;
    updateTvScoreboard(this.textures.tvScreenCanvas, this.textures.tvScreenMap, {
      opponentName: this.selectedOpponent.ad,
      opponentLevel: this.selectedOpponent.seviye,
      opponentColor: this.selectedOpponent.profil_rengi,
      opponentScore: this.opponentScore,
      playerScore: this.playerScore,
      opponentSets: this.opponentSets,
      playerSets: this.playerSets,
      matchFormat: this.settings.mac_formati,
      letReplay: this.letReplayActive,
      targetScore: this.targetScore,
      server: this.server,
      phase: this.matchPhase,
      winner: this.winner,
      mode: this.mode === 'freeroam' ? 'title' : this.mode,
    });
  }

  private emitHud(): void {
    this.syncTvScoreboard();
    const snapshot: MatchHudSnapshot = {
      oyuncu_skor: this.playerScore,
      rakip_skor: this.opponentScore,
      oyuncu_set: this.playerSets,
      rakip_set: this.opponentSets,
      mac_formati: this.settings.mac_formati,
      hedef_set: setsToWin(this.settings.mac_formati),
      hedef_skor: this.targetScore,
      servis_kimde: this.server,
      faz: this.matchPhase,
      kazanan: this.winner,
      ralli_sayisi: this.rallyCount,
      sektirme: this.juggle.count,
      hiz: this.shotSpeed.show ? { kmh: this.shotSpeed.kmh, seq: this.shotSpeed.seq } : undefined,
      sektirme_hazir: this.canJuggle(),
      toplam_ralli: this.totalRallies,
      en_uzun_ralli: this.stats.maxRally,
      sure_saniye: this.matchElapsed,
      altyazi: this.subtitle ? { ...this.subtitle } : null,
      son_puan_kazanan: this.lastPointWinner,
      puan_mesaji: this.pointMessage,
      set_mesaji: this.setMessage,
      let_tekrar: this.letReplayActive,
      kural_modu: this.settings.kural_modu,
      uzatma: isDeuceScore(this.playerScore, this.opponentScore, this.targetScore),
      vurus_geri_bildirimi: this.hitFeedback ? { ...this.hitFeedback } : null,
      coin_odul: this.lastCoinReward ? { ...this.lastCoinReward } : null,
      coin_odul_bekliyor: this.onlineRewardPending,
      coin_odul_red: this.onlineRewardRejectedMsg,
    };
    const key = JSON.stringify(snapshot);
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.callbacks.onHudUpdate(snapshot);
  }

  private cancelScheduledFrame(): void {
    if (!this.frameId) return;
    if (this.pendingFrameKind === 'raf') {
      cancelAnimationFrame(this.frameId);
    } else {
      clearTimeout(this.frameId);
    }
    this.frameId = 0;
    this.pendingFrameKind = null;
  }

  private scheduleNextFrame(): void {
    this.cancelScheduledFrame();
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed && !this.contextLost) this.tick();
      });
    } else {
      this.pendingFrameKind = 'raf';
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.pendingFrameKind = 'timeout';
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.pendingFrameKind = 'timeout';
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.pendingFrameKind = 'timeout';
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.pendingFrameKind = 'timeout';
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed || this.contextLost) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!this.isSoftwareGl && this.mode !== 'paused') {
      const dprStep = this.adaptiveDpr.recordFrame(rawDt);
      if (dprStep.changed) {
        this.renderer.setPixelRatio(dprStep.ratio);
        const r = this.container.getBoundingClientRect();
        this.postFx.resize(
          Math.max(1, r.width || window.innerWidth),
          Math.max(1, r.height || window.innerHeight),
          dprStep.ratio,
        );
      }
    }
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    if (this.flowState !== 'RALLY') {
      this.stepper.reset();
      this.prevBallPos.copy(this.ballPos);
    }
    this.simTime += dt;

    // Subtle dust motes drift & live Bosphorus exterior animation + ambience
    this.room.dustPoints.position.y = Math.sin(this.simTime * 0.45) * 0.06;
    if (this.currentArena === 'living_room') {
      // Smooth continuous Istanbul clock atmosphere cycle + preset damping (zero-GC)
      if (!this.neonActive && !this.photoModeActive && this.atmInitialized) {
        const autoClock =
          this.settings.zaman_modu === 'auto' ||
          (!this.settings.zaman_modu && (this.settings.hava_durumu ?? 'sunset') === 'auto');
        if (autoClock) {
          this.atmClockAccum += dt;
          if (this.atmClockAccum >= 1.0) {
            this.atmClockAccum = 0;
            resolveAtmosphereState(
              {
                preset: this.settings.atmosfer_preset,
                timeMode: this.settings.zaman_modu,
                weatherMode: this.settings.hava_durumu ?? 'sunset',
                fallbackTheme: this.settings.oda_temasi,
                date: new Date(),
              },
              this.atmTarget,
            );
            if (this.atmTarget.bosphorusMood !== this.currentBosphorusMood) {
              this.currentBosphorusMood = this.atmTarget.bosphorusMood;
              this.updateEnvironmentMap(this.currentBosphorusMood);
            }
          }
        }
        const lightningActive = this.currentRaining && !this.neonActive && !this.photoModeActive;
        const flash = stepLightning(this.lightningState, dt, lightningActive);
        const atmChanged = dampAtmosphereState(this.atmCurrent, this.atmTarget, dt, 3.0);
        if (atmChanged || flash > 0.001 || this.prevLightningFlash > 0.001) {
          this.prevLightningFlash = flash;
          this.applyAtmosphereFrame(this.atmCurrent);
        }
        resolveExteriorAtmosphereParams(this.atmCurrent, this.currentRaining, this.extAtm);
        const gfxPreset = GRAPHICS_PRESETS[this.settings.grafik_kalitesi];
        if (gfxPreset.lightShafts) {
          this.room.updateLightShafts?.(
            this.atmCurrent,
            this.settings.atmosfer_preset,
            this.simTime,
            this.room.dustPoints.position.y,
            Math.max(0, Math.min(MAX_DUST, gfxPreset.dustCount)),
          );
        }
      }
      if (this.pendingTvSyncAt !== null && this.simTime >= this.pendingTvSyncAt) {
        this.pendingTvSyncAt = null;
        this.syncTvScoreboard(true);
      }
      this.room.update?.(dt, this.simTime, {
        mood: this.currentBosphorusMood,
        raining: this.currentRaining,
        cityLightOverride: this.atmInitialized ? this.atmCurrent.cityLightsEmissive : undefined,
        morningMist: this.atmInitialized ? this.extAtm.morningMistFactor : 0,
        cityReflection: this.atmInitialized ? this.extAtm.cityReflectionStrength : undefined,
        sunShimmer: this.atmInitialized ? this.extAtm.sunShimmerStrength : undefined,
        moonFactor: this.atmInitialized ? this.extAtm.moonFactor : undefined,
        lightningFlash: this.atmInitialized ? this.lightningState.flashIntensity : 0,
      });
      const doorAmt = this.room.getSlidingDoorOpenAmount?.() ?? (this.slidingDoorOpen ? 1 : 0);
      const outside = this.mode === 'freeroam' && this.freeRoam.x < -4.2;
      this.audio.setBosphorusAmbience(true, outside ? 1 : doorAmt);
      const catRes = this.room.updateCat?.(
        {
          dt,
          doorOpen: this.slidingDoorOpen && doorAmt > 0.72,
          cutsceneLocked: this.mode === 'title' || Boolean(this.stage?.isPostSelectRunning),
          ballOnFloor:
            this.mode === 'playing' &&
            this.ballInFloorPickup &&
            !this.ballPickupHeld &&
            (this.flowState === 'POINT_END' || this.flowState === 'PICKUP'),
          ballX: this.floorBallPos.x,
          ballZ: this.floorBallPos.z,
        },
        this.simTime,
      );
      if (catRes?.batImpulse && this.ballInFloorPickup && !this.ballPickupHeld) {
        this.floorBallPos.x = THREE.MathUtils.clamp(
          this.floorBallPos.x + catRes.batImpulse.dx * 0.45,
          -3.65,
          3.45,
        );
        this.floorBallPos.z = THREE.MathUtils.clamp(
          this.floorBallPos.z + catRes.batImpulse.dz * 0.45,
          -4.2,
          4.2,
        );
      }
      this.ferryHornTimer -= dt;
      if (this.ferryHornTimer <= 0) {
        this.ferryHornTimer = 38 + Math.random() * 28;
        if (this.mode === 'freeroam' || this.mode === 'title') {
          this.audio.playFerryHorn({ x: -24, y: 1.8, z: -12 });
        }
      }
      if (this.ferryWaveCooldown > 0) this.ferryWaveCooldown = Math.max(0, this.ferryWaveCooldown - dt);
      if (this.ferryWaveTimer > 0) this.ferryWaveTimer = Math.max(0, this.ferryWaveTimer - dt);
      if (this.ferryHornReplyTimer >= 0) {
        this.ferryHornReplyTimer -= dt;
        if (this.ferryHornReplyTimer < 0) {
          this.audio.playDoubleFerryHorn(this.ferryHornReplyPos);
          subtitleManager.show({
            speakerId: 'player',
            speakerName: 'Boğaz Vapuru',
            text: 'Düt-düt! Kaptan seni gördü ve selamını aldı.',
            priority: 'normal',
            durationMs: 3200,
            source: 'pier:ferry_horn_reply',
          });
        }
      }
    } else {
      this.audio.setBosphorusAmbience(false, 0);
    }

    // Canlı duvar saati güncellemesi (saniyede 1 kez)
    this.weatherFX.update(dt);
    this.clockTickTimer += dt;
    if (this.clockTickTimer >= 1.0) {
      this.clockTickTimer = 0;
      if (this.currentArena === 'living_room') {
        this.room.updateWallClock?.(new Date());
      }
    }

    // Step active GLB animation mixers (or gentle breathing bob when clip-less)
    const activeOppGlb = this.glbModels[this.selectedOpponent.id];
    if (activeOppGlb?.scene.visible) {
      if (activeOppGlb.mixer && activeOppGlb.animations.length > 0) {
        activeOppGlb.mixer.update(dt);
      } else {
        const baseY = Number(activeOppGlb.scene.userData.baseY ?? 0);
        activeOppGlb.scene.position.y = baseY + Math.sin(this.simTime * 2.1) * 0.008;
      }
    }
    const playerGlb = this.glbModels.player;
    if (playerGlb?.scene.visible) {
      if (playerGlb.mixer && playerGlb.animations.length > 0) {
        playerGlb.mixer.update(dt);
      } else {
        const baseY = Number(playerGlb.scene.userData.baseY ?? 0);
        playerGlb.scene.position.y = baseY + Math.sin(this.simTime * 2.1) * 0.008;
      }
    }

    // Mode-specific updates
    if (this.mode === 'title' && !this.stage.isPostSelectRunning) {
      this.opponentChar.setLookTarget(this.ballPos.x, this.ballPos.y, this.ballPos.z, dt * 6);
      this.opponentChar.setPoseIdle(this.simTime, true);
      this.opponentChar.updateFace?.({
        dt,
        time: this.simTime,
        speaking: this.opponentTalking,
      });
      if (this.oppAnimKind !== 'idle') {
        this.oppAnimKind = 'idle';
        playMatchingGlbClip(activeOppGlb ?? null, 'idle');
      }
      // Gentle cinematic sway on the Title Screen camera
      this.desiredCamPos.set(Math.sin(this.simTime * 0.25) * 0.16, 1.5, 2.72);
      this.desiredCamLook.set(0, 0.96, -0.45);
      // Hovering ball above net center for life
      this.ballPos.set(
        Math.sin(this.simTime * 0.9) * 0.12,
        TABLE_HEIGHT + 0.22 + Math.abs(Math.sin(this.simTime * 2.2)) * 0.12,
        0.35,
      );
      this.ballMesh.position.copy(this.ballPos);
      this.ballMesh.rotation.y += dt * 1.4;
      this.ballShadow.position.set(this.ballPos.x, TABLE_HEIGHT + 0.004, this.ballPos.z);
    } else if (this.mode === 'title' && this.stage.isPostSelectRunning) {
      // Sinematik sırasında masa topu ve rakip avatar gizlenir, sahne güncellemesi aşağıda yapılır
    } else if (this.mode === 'editor') {
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
        this.editorRotY -= dt * 1.9;
      }
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
        this.editorRotY += dt * 1.9;
      }
      const nextRot = THREE.MathUtils.damp(
        this.editorChar.root.rotation.y,
        this.editorRotY,
        9,
        dt,
      );
      this.editorChar.root.rotation.set(0, nextRot, 0);
      if (playerGlb) {
        playerGlb.scene.rotation.set(0, nextRot, 0);
      }
      this.editorChar.setPoseIdle(this.simTime, false);
      this.room.turntableRingMesh.rotation.z = this.simTime * 0.12;
    } else if (this.photoModeActive && this.photoCamState) {
      const fwd =
        (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0) -
        (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0);
      const str =
        (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0) -
        (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0);
      const up =
        (this.keysHeld.has('KeyE') ? 1 : 0) -
        (this.keysHeld.has('KeyQ') ? 1 : 0);
      stepPhotoCamera(this.photoCamState, { forward: fwd, strafe: str, up }, dt);
      // In online matches keep simulation running behind the local postcard camera
      if (this.onlineRole && this.mode === 'playing') {
        if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
        else this.stepMatch(dt);
      }
    } else if (this.mode === 'freeroam') {
      if (this.miniGameKind === 'dartboard') {
        this.dartLastSwayX = THREE.MathUtils.clamp(
          this.dartAimBaseX + Math.sin(this.simTime * 2.4) * 0.055,
          -1.1,
          1.1,
        );
        this.dartLastSwayY = THREE.MathUtils.clamp(
          this.dartAimBaseY + Math.cos(this.simTime * 1.9) * 0.065,
          -1.1,
          1.1,
        );
        this.room.dartboard?.setAimVisible(true, this.dartLastSwayX, this.dartLastSwayY);
        this.stage.poseSeatedLounge(dt, this.simTime);
      } else if (this.miniGameKind === 'stone_skip') {
        if (!this.stoneInFlight) {
          this.stoneGaugePhase = (this.stoneGaugePhase + dt * 3.1) % (Math.PI * 2);
        }
        this.miniGameHudTimer += dt;
        if (this.miniGameHudTimer >= 0.05) {
          this.miniGameHudTimer = 0;
          this.emitMiniGameHud();
        }
        this.stage.poseSeatedLounge(dt, this.simTime);
      } else {
        const fwd =
          (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0) -
          (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0) +
          this.freeRoamVirtualMove.forward;
        const str =
          (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0) -
          (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0) +
          this.freeRoamVirtualMove.strafe;
        const sprint =
          this.keysHeld.has('ShiftLeft') ||
          this.keysHeld.has('ShiftRight') ||
          this.freeRoamVirtualMove.sprint;
        const activeColliders = getLivingRoomColliders(this.slidingDoorOpen);
        const activeBounds = this.slidingDoorOpen || this.freeRoam.x < -4.0 ? PIER_BOUNDS : LIVING_ROOM_BOUNDS;
        const ferryState = this.currentArena === 'living_room' ? this.room.getFerryWorldState?.() : undefined;
        const ferryWaveReady = Boolean(
          ferryState?.visibleFromPier && this.ferryWaveCooldown <= 0 && this.freeRoam.x < -4.2,
        );
        const catSpot = this.currentArena === 'living_room' ? this.room.getCatPosition?.() ?? null : null;
        const activeInteractables = getLivingRoomInteractables(
          this.slidingDoorOpen,
          ferryWaveReady,
          catSpot ? { x: catSpot.x, z: catSpot.z } : null,
        );
        stepFreeRoamState(
          this.freeRoam,
          { forward: fwd, strafe: str, sprint },
          dt,
          activeColliders,
          activeBounds,
          activeInteractables,
        );
        if (this.freeRoam.isMoving) {
          const stepHalf = Math.floor(this.freeRoam.bobTime / Math.PI);
          if (stepHalf !== this.lastStepHalf) {
            this.lastStepHalf = stepHalf;
            const surf = detectFloorSurface(this.freeRoam.x, this.freeRoam.z);
            this.audio.playFootstep(surf, this.freeRoam.isSprinting ? 0.92 : 0.65);
          }
        } else {
          this.lastStepHalf = -1;
        }
        const nextId = this.freeRoam.nearest?.id ?? null;
        if (nextId !== this.freeRoamLastNearestId) {
          this.freeRoamLastNearestId = nextId;
          this.callbacks.onFreeRoamUpdate?.(this.freeRoam.nearest, this.freeRoamPointerLocked);
          if (nextId) {
            const pool = FREE_ROAM_INTERACTABLE_LINES[nextId];
            if (pool && pool.length > 0) {
              const pick = pool[Math.floor(Math.random() * pool.length)];
              this.speakEventLine(pick.speakerId, pick.speakerName, pick.text, 'low', `freeroam:near:${nextId}`, 8000);
            }
          }
        }
        this.stage.poseSeatedLounge(dt, this.simTime);
      }
    } else if (this.replayActive) {
      this.stepReplay(dt);
    } else if (this.mode === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepMatch(dt);
      }
    }

    if (this.mode === 'title' || this.stage.isPostSelectRunning) {
      this.stage.update(dt, this.simTime, this.desiredCamPos, this.desiredCamLook);
    }

    // Smooth particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y += GRAVITY * 0.35 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(s);
    }

    // Update stylized ball speed trail (only visible during active fast rally)
    for (let i = 0; i < this.trailNodes.length; i++) {
      const tn = this.trailNodes[i];
      if (!tn.mesh.visible) continue;
      tn.life += dt;
      if (tn.life >= tn.maxLife || this.mode !== 'playing' || this.matchPhase !== 'ralli') {
        tn.mesh.visible = false;
        continue;
      }
      const rem = 1 - tn.life / tn.maxLife;
      tn.mat.opacity = rem * 0.32;
      tn.mesh.scale.setScalar(0.35 + rem * 0.65);
    }

    // Update expanding table bounce rings
    for (let i = 0; i < this.bounceRings.length; i++) {
      const br = this.bounceRings[i];
      if (!br.mesh.visible) continue;
      br.life += dt;
      if (br.life >= br.maxLife) {
        br.mesh.visible = false;
        continue;
      }
      const prog = br.life / br.maxLife;
      const scale = 1.0 + prog * 3.2;
      br.mesh.scale.setScalar(scale);
      br.mat.opacity = (1 - prog) * 0.62;
    }
    this.bounceMarks.update(dt);

    // Dinamik takip açısı her karede hedef günceller
    if (!this.replayActive && this.settings.kamera_acisi === 'takip') this.updateCameraTargets();

    this.updatePlayerBody();
    if (!this.replayActive && this.mode === 'playing' && this.flowState === 'RALLY' && !this.juggle.active) {
      this.trail.update(
        this.ballPos,
        this.camera.position,
        this.ballSpinX,
        this.shotSpeed.kmh,
        dt,
        this.ballSpinZ,
      );
    } else {
      this.trail.clear();
    }
    if (
      this.partyModifiers.doubleBall &&
      this.secondBallActive &&
      this.mode === 'playing' &&
      this.flowState === 'RALLY'
    ) {
      this.secondBallTrail.update(
        this.secondBallPos,
        this.camera.position,
        this.secondBallSpinX,
        this.secondBallVel.length() * 3.6 * 1.45,
        dt,
        this.secondBallSpinZ,
      );
    } else {
      this.secondBallTrail.clear();
    }

    if (this.photoModeActive && this.photoCamState) {
      applyPhotoCamera(this.photoCamState, this.camera);
    } else if (this.mode === 'freeroam' && this.miniGameKind === 'dartboard') {
      _v1.set(DARTBOARD_POS.x - 1.55, DARTBOARD_POS.y - 0.04, DARTBOARD_POS.z);
      this.camera.position.lerp(_v1, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(DARTBOARD_POS.x, DARTBOARD_POS.y, DARTBOARD_POS.z);
    } else if (this.mode === 'freeroam' && this.miniGameKind === 'stone_skip') {
      _v1.set(STONE_LAUNCH_POS.x + 0.45, 1.48, STONE_LAUNCH_POS.z + 0.55);
      this.camera.position.lerp(_v1, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(-15.5, -1.25, STONE_LAUNCH_POS.z);
    } else if (this.mode === 'freeroam') {
      this.camera.rotation.order = 'YXZ';
      const waveBobY = this.ferryWaveTimer > 0 ? Math.sin(this.ferryWaveTimer * 10) * 0.018 : 0;
      const waveRoll = this.ferryWaveTimer > 0 ? Math.sin(this.ferryWaveTimer * 11) * 0.032 : 0;
      this.camera.position.set(this.freeRoam.x, this.freeRoam.eyeHeight + waveBobY, this.freeRoam.z);
      this.camera.rotation.set(this.freeRoam.pitch, this.freeRoam.yaw, waveRoll);
    } else {
      // Camera exponential damping + subtle shake decay
      const dampK = this.mode === 'editor' ? 6.5 : 5.2;
      this.camPos.lerp(this.desiredCamPos, 1 - Math.exp(-dampK * dt));
      this.camLook.lerp(this.desiredCamLook, 1 - Math.exp(-dampK * dt));

      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      const shakeAmt =
        this.settings.kamera_sarsintisi === false ? 0 : this.shakeTrauma * this.shakeTrauma * 0.025;
      _v1.copy(this.camPos);
      if (shakeAmt > 0.0001) {
        _v1.x += (Math.random() - 0.5) * shakeAmt;
        _v1.y += (Math.random() - 0.5) * shakeAmt;
      }
      this.camera.position.copy(_v1);
      this.camera.lookAt(this.camLook);
    }

    // Sync Web Audio listener with live camera transform (zero GC)
    this.camera.getWorldDirection(this._audioFwd);
    this._audioUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.audio.syncListener(this.camera.position, this._audioFwd, this._audioUp);

    // Subtle pointer velocity decay
    this.pointerVel.multiplyScalar(0.84);

    // Render scene via PostFxPipeline (bypasses cleanly on Düşük, software GL, or low adaptive DPR)
    this.postFx.render({
      quality: this.settings.grafik_kalitesi,
      isSoftwareGl: this.isSoftwareGl,
      currentDpr: this.adaptiveDpr.getState().ratio,
    });
    this.tickBallSquash(dt);
    this.scheduleNextFrame();
  }

  private stepMatch(dt: number): void {
    this.matchElapsed += dt;
    this.playerSwingCooldown = Math.max(0, this.playerSwingCooldown - dt);
    this.playerSwingTimer = Math.max(0, this.playerSwingTimer - dt);
    this.oppSwingTimer = Math.max(0, this.oppSwingTimer - dt);

    // Keyboard paddle steering (so keyboard-only players can play too)
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      this.pointerNDC.x = THREE.MathUtils.clamp(this.pointerNDC.x - dt * 1.45, -1, 1);
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      this.pointerNDC.x = THREE.MathUtils.clamp(this.pointerNDC.x + dt * 1.45, -1, 1);
    }
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      this.pointerNDC.y = THREE.MathUtils.clamp(this.pointerNDC.y + dt * 1.2, -0.8, 0.8);
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      this.pointerNDC.y = THREE.MathUtils.clamp(this.pointerNDC.y - dt * 1.2, -0.8, 0.8);
    }

    // 1) Oyuncu girdisi ve kısa vadeli top kestirimi -> fpRacket pozu -> Gerçek dünya matrisi
    this.prevRacketPos.copy(this.racketPos);
    const rx = THREE.MathUtils.clamp(this.pointerNDC.x * 0.92, -0.95, 0.95);
    const ry = THREE.MathUtils.clamp(
      TABLE_HEIGHT + 0.06 + this.pointerNDC.y * 0.3,
      TABLE_HEIGHT - 0.08,
      TABLE_HEIGHT + 0.44,
    );
    const isManual = this.settings.vurus_modu === 'manuel';
    const isOfficial = this.settings.kural_modu === 'official';
    const swingWave = this.playerSwingTimer > 0 ? Math.sin((this.playerSwingTimer / 0.24) * Math.PI) : 0;
    let targetGroupX = rx;
    let targetGroupY = ry;
    let targetGroupZ = TABLE_HALF_L + 0.25 - swingWave * 0.22;

    if (
      this.flowState === 'RALLY' &&
      this.lastHitter === 'opponent' &&
      this.ballVel.z > 0.1 &&
      !this.playerSwingHitDone &&
      (this.oppBounceCount >= 1 || (!isOfficial && this.ballPos.z >= TABLE_HALF_L))
    ) {
      const pGrav = getPartyGravityMult(this.partyModifiers);
      const pDrag = getPartyDragMult(this.partyModifiers);
      const pRadius = getPartyBallRadius(this.partyModifiers);
      const strikePlaneZ = this.playerSwingTimer > 0 ? TABLE_HALF_L + 0.12 : TABLE_HALF_L + 0.22;
      predictBallIntercept(
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        this.ballSpinX,
        pGrav,
        pDrag,
        1,
        pRadius,
        strikePlaneZ,
        'player',
        0.22,
        this.oppBounceCount >= 1,
        this.playerPredScratch,
      );
      if (this.playerPredScratch.valid) {
        const bladeOffX = this.hasPlayerBladePrev
          ? this.currPlayerBlade.center.x - this.fpRacket.group.position.x
          : -0.06;
        const bladeOffY = this.hasPlayerBladePrev
          ? this.currPlayerBlade.center.y - this.fpRacket.group.position.y
          : 0.16;
        const desiredGroupY = THREE.MathUtils.clamp(
          this.playerPredScratch.y - bladeOffY,
          TABLE_HEIGHT - 0.11,
          TABLE_HEIGHT + 0.46,
        );
        if (!isManual) {
          // Yardımlı modda fiziksel kol erişimi (0.48 m) içinde lastik merkezini topa yaklaştır; uzak topta clamp!
          const maxReachAssist = 0.48;
          const clampedAssistX = THREE.MathUtils.clamp(
            this.playerPredScratch.x,
            rx - maxReachAssist,
            rx + maxReachAssist,
          );
          const assistBlend = this.playerSwingTimer > 0 ? 0.94 : 0.46;
          targetGroupX = THREE.MathUtils.lerp(rx, clampedAssistX - bladeOffX, assistBlend);
          targetGroupY = THREE.MathUtils.lerp(ry, desiredGroupY, assistBlend);
          if (this.playerSwingTimer > 0) {
            targetGroupZ = THREE.MathUtils.clamp(
              this.playerPredScratch.z - 0.02,
              TABLE_HALF_L - 0.02,
              TABLE_HALF_L + 0.44,
            );
          }
        } else if (this.playerSwingTimer > 0) {
          // Manuel modda oyuncunun yatay X/Y nişanı korunur; yalnızca vuruş düzleminde ince yükseklik uyumu
          const dx = Math.abs(this.playerPredScratch.x - (rx + bladeOffX));
          const dy = Math.abs(desiredGroupY - ry);
          if (dx < 0.24 && dy < 0.2) {
            targetGroupY = THREE.MathUtils.lerp(ry, desiredGroupY, 0.45);
          }
        }
      }
    }

    this.racketTargetPos.set(targetGroupX, targetGroupY, targetGroupZ);
    const racketFollowRate = this.playerSwingTimer > 0 ? 28 : 19;
    this.racketPos.lerp(this.racketTargetPos, 1 - Math.exp(-racketFollowRate * dt));
    this.fpRacket.group.position.copy(this.racketPos);

    this.playerRecoil = Math.max(0, this.playerRecoil - dt * 5.2);
    this.fpRacket.group.rotation.set(
      -0.15 - swingWave * 0.42 - this.playerRecoil * 0.16,
      -0.32 - this.pointerNDC.x * 0.35 + swingWave * 0.25,
      -0.08 - this.pointerNDC.x * 0.28 + this.playerRecoil * 0.12,
    );
    this.paddleKinematics.update(
      this.racketPos,
      this.fpRacket.group.rotation,
      dt,
    );

    this.juggleFlick = Math.max(0, this.juggleFlick - dt);
    const flick = Math.sin((this.juggleFlick / 0.2) * Math.PI);
    this.fpRacket.group.position.y += flick * 0.05;

    // Sektirmede ön yüz 45° yukarı ve oyuncuya döner; bitince yumuşakça eski duruşa gelir
    this.juggleTilt += ((this.juggle.active ? 1 : 0) - this.juggleTilt) * (1 - Math.exp(-14 * dt));
    if (this.juggleTilt > 0.001) {
      _q1.setFromAxisAngle(_v1.set(1, 0, 0), -Math.PI / 4)
        .multiply(_q2.copy(this.fpRacket.racket.quaternion).invert());
      this.fpRacket.group.quaternion.slerp(_q1, this.juggleTilt);
    }

    // Görsel raket lastiğinin gerçek dünya matrisini oku (Render = Fizik)
    if (this.hasPlayerBladePrev) {
      copyBladeWorldTransform(this.prevPlayerBlade, this.currPlayerBlade);
    }
    this.fpRacket.getBladeWorldTransform(this.currPlayerBlade);
    if (!this.hasPlayerBladePrev) {
      copyBladeWorldTransform(this.prevPlayerBlade, this.currPlayerBlade);
      this.hasPlayerBladePrev = true;
    }

    // Smooth camera tracking per view mode (FPS / Takip / TV Broadcast)
    if (this.settings.kamera_acisi === 'birinci') {
      this.desiredCamPos.set(this.racketPos.x * 0.14, 1.46, 2.02);
      this.desiredCamLook.set(this.racketPos.x * 0.08 + this.ballPos.x * 0.05, 0.94, -0.58);
    } else if (this.settings.kamera_acisi === 'tv') {
      const tall = this.camera.aspect < 0.9;
      this.desiredCamPos.set(
        (tall ? 3.0 : 3.65) + this.ballPos.x * 0.25,
        tall ? 3.45 : 2.5,
        (tall ? 4.4 : 2.65) + this.ballPos.z * 0.14,
      );
      this.desiredCamLook.set(this.ballPos.x * 0.32, 0.72, this.ballPos.z * 0.28 - 0.1);
    }

    // Explicit GameFlowState machine + hard fail-safes
    this.flowPhaseTimer += dt;

    if (this.hitFeedback && this.hitFeedbackTimer > 0) {
      this.hitFeedbackTimer -= dt;
      if (this.hitFeedbackTimer <= 0) {
        this.hitFeedback = null;
        this.emitHud();
      }
    }

    if (this.letNoticeTimer > 0) {
      this.letNoticeTimer -= dt;
      if (this.letNoticeTimer <= 0) {
        this.letReplayActive = false;
        this.pointMessage = '';
        this.emitHud();
      }
    }

    if (this.setMessageTimer > 0) {
      this.setMessageTimer -= dt;
      if (this.setMessageTimer <= 0) {
        this.setMessage = '';
        this.emitHud();
      }
    }
    if (this.setBreakTowelTimer > 0) {
      this.setBreakTowelTimer = Math.max(0, this.setBreakTowelTimer - dt);
      if (this.setBreakTowelTimer > 0) {
        this.opponentChar.setIdleProp?.('towel', 1 - this.setBreakTowelTimer / 2.6);
        this.oppFootwork.update({ dt, time: this.simTime, vx: 0, vz: 0, active: false });
        this.lastOppHipOffsetY = this.oppFootwork.targets.hipOffsetY;
        this.lastOppLeanX = this.oppFootwork.targets.torsoLeanX;
      } else {
        this.opponentChar.setIdleProp?.('none', 0);
      }
    }

    if (this.juggle.active && !this.canJuggle()) this.resetJuggle();

    if (this.trickShotActive) {
      this.stepTrickShot(dt);
      return;
    }

    // Koltukta oturan çevrimiçi izleyicileri hafifçe hareketlendir
    for (let i = 0; i < this.onlineSpectatorChars.length; i++) {
      const spec = this.onlineSpectatorChars[i];
      if (spec.root.visible) {
        spec.setPoseSeated(this.simTime + i * 1.4, i, false);
      }
    }

    if (this.onlineRole && this.netClient) {
      if (this.onlineRole !== 'spectator') {
        this.netClient.sendPaddle(
          this.racketPos.x,
          this.racketPos.y,
          this.racketPos.z,
          this.playerSwingTimer > 0.16,
        );
      }
      if (this.onlineRole === 'guest' || this.onlineRole === 'spectator') {
        this.ballPos.lerp(this.onlineSnapshotTarget, 1 - Math.exp(-18 * dt));
        this.oppPos.x = THREE.MathUtils.lerp(
          this.oppPos.x,
          this.onlineRemotePaddle.x,
          1 - Math.exp(-14 * dt),
        );
        this.syncOpponentTransform(0);
        this.opponentChar.setLookTarget(this.ballPos.x, this.ballPos.y, this.ballPos.z, Math.min(1, dt * 10));
        this.opponentChar.setPoseIdle(this.simTime, true);
        solveOpponentArmIK(
          {
            rootX: this.oppPos.x,
            rootZ: this.oppPos.z,
            rootYaw: this.opponentChar.root.rotation.y,
            hipY: this.opponentChar.hips.position.y,
            hipYawY: 0,
            hipRollZ: 0,
            targetX: this.onlineRemotePaddle.x,
            targetY: this.onlineRemotePaddle.y + 0.16,
            targetZ: this.onlineRemotePaddle.z,
            forehand: this.onlineRemotePaddle.x >= this.oppPos.x,
            stage: this.oppSwingTimer > 0 ? 'strike' : 'ready',
            stageT: this.oppSwingTimer > 0 ? 1 - this.oppSwingTimer / 0.24 : 0.4,
          },
          this.oppTargetIK,
        );
        dampArmIKPose(this.oppCurrentIK, this.oppTargetIK, 20, dt);
        this.opponentChar.applyArmIK?.(this.oppCurrentIK);
        this.spinBallVisual(dt); // konuk tarafında sabit adım fiziği yok
        this.updateBallVisual(dt);
        this.hudThrottleTimer += dt;
        if (this.hudThrottleTimer > 0.15) {
          this.hudThrottleTimer = 0;
          this.emitHud();
        }
        return;
      }
    }

    if (this.flowState === 'WAIT_SERVE') {
      this.placeBallForServe();
      if (this.juggle.active) {
        const anchor = this.updateJuggleAnchor();
        this.juggle.step(dt, anchor.y);
        if (this.juggle.active) {
          this.ballPos.set(anchor.x, Math.max(anchor.y, this.juggle.y), anchor.z);
        } else {
          this.emitHud();
        }
      }
      this.opponentChar.setPoseIdle(this.simTime, true);
      this.opponentChar.setTalking(this.opponentTalking, this.simTime);
      if (this.server === 'opponent' && this.onlineRole !== 'host') {
        this.oppServeTimer -= dt;
        if (this.oppServeTimer <= 0) {
          this.serveBall('opponent');
        }
      }
      this.updateBallVisual(dt);
      this.sendOnlineSnapshot(false);
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer > 0.2) {
        this.hudThrottleTimer = 0;
        this.emitHud();
      }
      return;
    }

    if (this.flowState === 'POINT_END') {
      this.ballPos.lerp(this.floorBallPos, 1 - Math.exp(-5.5 * dt));
      this.opponentChar.setLookTarget(this.ballPos.x, this.ballPos.y, this.ballPos.z, dt * 8);
      this.opponentChar.setPoseIdle(this.simTime, true);
      if (this.flowPhaseTimer >= 0.25 || this.flowPhaseTimer >= PHASE_TIMEOUTS.POINT_END_MAX_SEC) {
        this.oppState = 'to_ball';
        this.pickupWalkTimer = 0;
        this.oppBendTimer = 0;
        this.transitionFlowState('PICKUP', 'point_end_to_pickup');
      }
      this.updateBallVisual(dt);
      this.sendOnlineSnapshot(false);
      return;
    }

    if (this.flowState === 'PICKUP' || this.flowState === 'RETURN_READY') {
      if (this.oppFootwork.targets.blend > 0.002) {
        this.oppFootwork.update({ dt, time: this.simTime, vx: 0, vz: 0, active: false });
        this.lastOppHipOffsetY = this.oppFootwork.targets.hipOffsetY;
        this.lastOppLeanX = this.oppFootwork.targets.torsoLeanX;
      }
      this.stepOpponentPickup(dt);
      this.updateBallVisual(dt);
      this.sendOnlineSnapshot(false);
      return;
    }

    if (this.flowState === 'RALLY') {
      // 2) Önce rakip footwork + 2-Bone Arm IK güncellenir ve görsel raket matrisi okunur (Render = Fizik)
      if (this.onlineRole === 'host') {
        this.oppPos.x = THREE.MathUtils.lerp(
          this.oppPos.x,
          this.onlineRemotePaddle.x,
          1 - Math.exp(-14 * dt),
        );
        this.syncOpponentTransform(0);
        this.opponentChar.setLookTarget(this.ballPos.x, this.ballPos.y, this.ballPos.z, dt * 9);
        this.opponentChar.setPoseIdle(this.simTime, true);
        solveOpponentArmIK(
          {
            rootX: this.oppPos.x,
            rootZ: this.oppPos.z,
            rootYaw: this.opponentChar.root.rotation.y,
            hipY: this.opponentChar.hips.position.y,
            hipYawY: 0,
            hipRollZ: 0,
            targetX: this.onlineRemotePaddle.x,
            targetY: this.onlineRemotePaddle.y + 0.16,
            targetZ: this.onlineRemotePaddle.z,
            forehand: this.onlineRemotePaddle.x >= this.oppPos.x,
            stage: this.oppSwingTimer > 0 ? 'strike' : 'ready',
            stageT: this.oppSwingTimer > 0 ? 1 - this.oppSwingTimer / 0.24 : 0.4,
          },
          this.oppTargetIK,
        );
        dampArmIKPose(this.oppCurrentIK, this.oppTargetIK, 22, dt);
        this.opponentChar.applyArmIK?.(this.oppCurrentIK);
      } else {
        this.stepOpponentPlay(dt);
      }

      if (this.hasOppBladePrev) {
        copyBladeWorldTransform(this.prevOppBlade, this.currOppBlade);
      }
      this.opponentChar.getBladeWorldTransform?.(this.currOppBlade);
      if (!this.hasOppBladePrev) {
        copyBladeWorldTransform(this.prevOppBlade, this.currOppBlade);
        this.hasOppBladePrev = true;
      }

      // 3) Aynı görsel raket dünya matrisleriyle CCD fizik alt-adımları çalışır
      const estSubsteps = Math.max(1, Math.round(dt / FIXED_STEP));
      let subIdx = 0;
      const alpha = this.stepper.advance(dt, (step) => {
        const f0 = Math.min(1, subIdx / estSubsteps);
        const f1 = Math.min(1, (subIdx + 1) / estSubsteps);
        subIdx += 1;
        this.playerSubPrevBladeCenter.x = THREE.MathUtils.lerp(this.prevPlayerBlade.center.x, this.currPlayerBlade.center.x, f0);
        this.playerSubPrevBladeCenter.y = THREE.MathUtils.lerp(this.prevPlayerBlade.center.y, this.currPlayerBlade.center.y, f0);
        this.playerSubPrevBladeCenter.z = THREE.MathUtils.lerp(this.prevPlayerBlade.center.z, this.currPlayerBlade.center.z, f0);
        this.playerSubCurrBladeCenter.x = THREE.MathUtils.lerp(this.prevPlayerBlade.center.x, this.currPlayerBlade.center.x, f1);
        this.playerSubCurrBladeCenter.y = THREE.MathUtils.lerp(this.prevPlayerBlade.center.y, this.currPlayerBlade.center.y, f1);
        this.playerSubCurrBladeCenter.z = THREE.MathUtils.lerp(this.prevPlayerBlade.center.z, this.currPlayerBlade.center.z, f1);

        this.oppSubPrevBladeCenter.x = THREE.MathUtils.lerp(this.prevOppBlade.center.x, this.currOppBlade.center.x, f0);
        this.oppSubPrevBladeCenter.y = THREE.MathUtils.lerp(this.prevOppBlade.center.y, this.currOppBlade.center.y, f0);
        this.oppSubPrevBladeCenter.z = THREE.MathUtils.lerp(this.prevOppBlade.center.z, this.currOppBlade.center.z, f0);
        this.oppSubCurrBladeCenter.x = THREE.MathUtils.lerp(this.prevOppBlade.center.x, this.currOppBlade.center.x, f1);
        this.oppSubCurrBladeCenter.y = THREE.MathUtils.lerp(this.prevOppBlade.center.y, this.currOppBlade.center.y, f1);
        this.oppSubCurrBladeCenter.z = THREE.MathUtils.lerp(this.prevOppBlade.center.z, this.currOppBlade.center.z, f1);

        this.prevBallPos.copy(this.ballPos);
        this.stepBallPhysics(step);
        this.spinBallVisual(step);
        return this.flowState === 'RALLY';
      });
      this.updateBallVisual(dt);
      if ((this.flowState as GameFlowState) === 'RALLY') {
        this.ballMesh.position.lerpVectors(this.prevBallPos, this.ballPos, alpha);
        if (!this.onlineRole && !this.trickShotActive) {
          const curKmh = Math.round(
            THREE.MathUtils.clamp(this.ballVel.length() * 3.6 * SPEED_SCALE, 0, 130),
          );
          this.replayBuffer.push(
            this.simTime,
            this.ballPos.x,
            this.ballPos.y,
            this.ballPos.z,
            curKmh,
            this.ballSpinX,
            this.ballSpinZ,
            this.fpRacket.group.position.x,
            this.fpRacket.group.position.y,
            this.fpRacket.group.position.z,
            this.fpRacket.group.rotation.x,
            this.fpRacket.group.rotation.y,
            this.fpRacket.group.rotation.z,
            this.oppPos.x,
            this.oppPos.z,
            this.lastOppHipOffsetY,
            this.lastOppLeanX,
            this.oppCurrentIK.spineX,
            this.oppCurrentIK.spineY,
            this.oppCurrentIK.chestX,
            this.oppCurrentIK.chestY,
            this.oppCurrentIK.shoulderProtractZ,
            this.oppCurrentIK.shoulderX,
            this.oppCurrentIK.shoulderY,
            this.oppCurrentIK.shoulderZ,
            this.oppCurrentIK.elbowX,
            this.oppCurrentIK.elbowY,
            this.oppCurrentIK.wristX,
            this.oppCurrentIK.wristY,
            this.oppCurrentIK.wristZ,
            this.oppCurrentIK.active ? 1 : 0,
          );
          this.replayBuffer.annotateBall(this.ballMesh.quaternion, this.squashAmount, this.squashAxis);
        }
      }
      this.sendOnlineSnapshot(false);
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer > 0.25) {
        this.hudThrottleTimer = 0;
        this.emitHud();
      }
    }
  }

  private emitReplayHud(): void {
    if (!this.callbacks.onReplayUpdate) return;
    const hasClip = this.replayBuffer.hasClip();
    const meta = this.replayBuffer.getMeta();
    const progress =
      this.replayActive && meta.durationSec > 0
        ? Math.min(1, Math.max(0, this.replayElapsed / meta.durationSec))
        : 0;
    this.callbacks.onReplayUpdate({
      active: this.replayActive,
      reasonLabel: REPLAY_REASON_LABELS[meta.triggerReason],
      progress,
      currentKmh: this.replayActive ? this.replayCurrentKmh : meta.peakKmh,
      peakKmh: meta.peakKmh,
      recording: Boolean(this.replayRecorder),
      hasClip,
      recordError: this.replayRecordError || undefined,
    });
  }

  public startLastReplay(recordWebm = false): void {
    if (!this.replayBuffer.hasClip()) return;
    if (this.replayRecorder) {
      this.replayRecorder.cancel();
      this.replayRecorder = null;
    }
    this.replayRecordError = '';
    this.replayActive = true;
    this.replayElapsed = 0;
    this.replayHudTimer = 0;
    this.replayCurrentKmh = this.replayBuffer.getMeta().peakKmh;
    this.ballMesh.visible = true;
    this.ballShadow.visible = true;
    this.fpRacket.group.visible = true;
    this.trail.clear();
    if (recordWebm) {
      const { handle, error } = startCanvasWebmRecording(this.renderer.domElement, (res) => {
        if (!res.ok && res.error) {
          this.replayRecordError = res.error;
        }
        this.emitReplayHud();
      });
      if (handle) {
        this.replayRecorder = handle;
      } else {
        this.replayRecordError = error ?? 'Video kaydı başlatılamadı.';
      }
    }
    this.emitReplayHud();
  }

  public downloadReplayWebm(): void {
    this.startLastReplay(true);
  }

  public skipReplay(): void {
    if (this.replayRecorder) {
      this.replayRecorder.cancel();
      this.replayRecorder = null;
    }
    if (!this.replayActive) return;
    this.replayActive = false;
    this.replayElapsed = 0;
    this.finishReplayRestore();
    this.emitReplayHud();
  }

  private finishReplayRestore(): void {
    this.trail.clear();
    this.squashElapsed = Infinity;
    this.squashAmount = 0;
    this.ballMesh.position.copy(this.ballPos);
    this.opponentChar.root.position.set(this.oppPos.x, 0, this.oppPos.z);
    this.updateCameraTargets();
    this.updateBallVisual(0);
  }

  private stepReplay(dt: number): void {
    const meta = this.replayBuffer.getMeta();
    if (!this.replayBuffer.hasClip()) {
      this.skipReplay();
      return;
    }
    this.replayElapsed += dt * REPLAY_SLOWMO_SCALE;
    const progress = Math.min(1, this.replayElapsed / Math.max(0.2, meta.durationSec));
    const f = this.replayScratch;
    if (this.replayBuffer.sample(progress, f)) {
      this.replayCurrentKmh = f.kmh;
      this.ballMesh.position.set(f.bx, f.by, f.bz);
      this.ballMesh.visible = true;
      if (f.bqw !== undefined) this.ballMesh.quaternion.set(f.bqx ?? 0, f.bqy ?? 0, f.bqz ?? 0, f.bqw);
      this.squashAmount = f.bSq ?? 0;
      this.squashAxis.set(f.bSnx ?? 0, f.bSny ?? 0, f.bSnz ?? 1);
      const overTable =
        Math.abs(f.bx) <= TABLE_HALF_W + 0.04 &&
        Math.abs(f.bz) <= TABLE_HALF_L + 0.04 &&
        f.by >= TABLE_HEIGHT;
      const shadowY = overTable ? TABLE_HEIGHT + 0.004 : 0.006;
      const heightAbove = Math.max(0, f.by - shadowY);
      this.ballShadow.position.set(f.bx, shadowY, f.bz);
      this.ballShadow.scale.setScalar(0.75 + Math.min(1.2, heightAbove) * 0.9);
      (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.12,
        0.55 - heightAbove * 0.5,
      );
      this.ballShadow.visible = true;

      this.fpRacket.group.visible = true;
      this.fpRacket.group.position.set(f.prx, f.pry, f.prz);
      this.fpRacket.group.rotation.set(f.pRotX, f.pRotY, f.pRotZ);

      this.opponentChar.root.position.set(f.ox, 0, f.oz);
      this.opponentChar.setLookTarget(f.bx, f.by, f.bz, dt * 6);
      this.opponentChar.setPoseIdle(this.simTime, true);
      if (f.oHipY) {
        this.opponentChar.hips.position.y += Math.max(0, f.oHipY);
      }
      if ((f.oIkActive ?? 0) > 0.5) {
        this.opponentChar.applyArmIK?.({
          active: true,
          spineX: f.oSpineX ?? 0.11,
          spineY: f.oSpineY ?? 0,
          chestX: f.oChestX ?? 0.1,
          chestY: f.oChestY ?? 0,
          shoulderProtractZ: f.oProZ ?? 0,
          shoulderX: f.oShX ?? -0.46,
          shoulderY: f.oShY ?? -0.2,
          shoulderZ: f.oShZ ?? 0.36,
          elbowX: f.oElX ?? -1.18,
          elbowY: f.oElY ?? 0.28,
          wristX: f.oWrX ?? 0,
          wristY: f.oWrY ?? 0,
          wristZ: f.oWrZ ?? 0,
          leftArmPitch: -0.22,
          leftArmRoll: -0.24,
          reachRatio: 0.7,
          reachable: true,
        });
      } else if (f.oLeanX) {
        this.opponentChar.spine.rotation.x += f.oLeanX;
      }

      _v1.set(f.bx, f.by, f.bz);
      this.trail.update(_v1, this.camera.position, f.spinX, f.kmh, dt, f.spinZ);

      // Yumuşak yakın yan açı tekrar kamerası
      this.desiredCamPos.set(
        THREE.MathUtils.clamp(f.bx * 0.45 + 1.95, 1.4, 2.55),
        1.42,
        THREE.MathUtils.clamp(f.bz * 0.42 + 0.5, -0.85, 1.45),
      );
      this.desiredCamLook.set(f.bx * 0.72, Math.max(0.76, f.by * 0.85), f.bz * 0.78);
    }

    this.replayHudTimer += dt;
    if (this.replayHudTimer >= 0.06) {
      this.replayHudTimer = 0;
      this.emitReplayHud();
    }

    if (progress >= 1) {
      const rec = this.replayRecorder;
      this.replayRecorder = null;
      this.replayActive = false;
      this.replayElapsed = 0;
      this.finishReplayRestore();
      if (rec) {
        rec.stopAndDownload(`spinroom-replay-${Date.now()}.webm`);
      }
      this.emitReplayHud();
    }
  }

  private stepBallPhysics(subDt: number): void {
    const substeps = 1; // alt adımlama FixedStepper ile yapılır

    for (let step = 0; step < substeps; step++) {
      const prevX = this.ballPos.x;
      const prevZ = this.ballPos.z;
      const prevY = this.ballPos.y;

      const shotMagnus =
        this.lastHitter === 'player'
          ? getEffectiveEquipmentPhysics(
              this.equipmentState.equippedBlade,
              this.equipmentState.equippedRubber,
              this.equalRackets,
            ).magnus
          : 1;
      const partyGrav = getPartyGravityMult(this.partyModifiers);
      const partyDrag = getPartyDragMult(this.partyModifiers);
      const partyRadius = getPartyBallRadius(this.partyModifiers);
      integrateBall(
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        subDt,
        this.ballSpinX,
        shotMagnus,
        partyGrav,
        partyDrag,
      );

      // Independent pooled second ball physics for Party "Çift Top" modifier
      if (this.partyModifiers.doubleBall && this.onlineRole !== 'guest' && this.onlineRole !== 'spectator') {
        this.stepSecondBall(subDt, partyGrav, partyDrag, partyRadius);
      }

      const netRes = checkNetCollision(
        prevY,
        prevZ,
        this.ballPos,
        this.ballVel,
        prevX,
        this.ballSpinZ,
      );
      if (netRes.hit) {
        this.audio.playNetTouch(this.ballPos);
        if (netRes.grazed) {
          if (this.isServeFlight) {
            this.serveGrazedNet = true;
          }
        } else {
          this.hitNetAndFailed = true;
        }
      }

      // Table surface bounce
      const bounce = bounceOnTable(
        prevY,
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        this.ballSpinX,
        partyRadius,
      );
      if (bounce) {
        const { side } = bounce;
        this.stats.bounce(this.ballPos.x, this.ballPos.z, this.lastHitter);
        this.ballSpinZ = bounce.spinZ;
        this.ballSpinX = bounce.spinX;
        this.audio.playTableBounce(
          THREE.MathUtils.clamp(bounce.impact / 5, 0.25, 0.95),
          this.ballSpinZ,
          this.ballPos,
        );
        this.spawnBurst(this.ballPos.x, TABLE_HEIGHT + 0.01, this.ballPos.z, 4);
        this.spawnBounceRing(this.ballPos.x, this.ballPos.z, this.ballSpinZ, this.ballVel.lengthSq(), this.ballSpinX);
        this.bounceMarks.spawn(
          {
            x: this.ballPos.x,
            z: this.ballPos.z,
            velX: this.ballVel.x,
            velZ: this.ballVel.z,
            speedSq: this.ballVel.lengthSq(),
            spinX: this.ballSpinX,
            spinZ: this.ballSpinZ,
            impact: bounce.impact,
            halfWidth: TABLE_HALF_W,
            halfLength: TABLE_HALF_L,
          },
          TABLE_HEIGHT,
        );

        const expectedOpponentSide: Side = this.lastHitter === 'player' ? 'opponent' : 'player';
        this.lastBounceSide = side;

        if (this.isServeFlight) {
          if (side === this.lastHitter) this.serveOwnBounceCount += 1;
          else this.oppBounceCount += 1;

          const isOfficial = this.settings.kural_modu === 'official';
          const outcome = evaluateServeBounce(
            this.lastHitter,
            side,
            this.serveOwnBounceCount,
            this.oppBounceCount,
            this.serveGrazedNet,
            isOfficial,
          );
          if (outcome === 'fault') {
            this.finishPoint(expectedOpponentSide, 'Servis hatası');
            return;
          }
          if (
            isOfficial &&
            side === expectedOpponentSide &&
            this.oppBounceCount === 1 &&
            !isDiagonalServeValid(this.serveStartX, this.ballPos.x)
          ) {
            this.finishPoint(expectedOpponentSide, 'Çapraz servis hatası');
            return;
          }
          if (outcome === 'let') {
            this.triggerLetReplay();
            return;
          }
          if (this.oppBounceCount >= 2) {
            this.finishPoint(this.lastHitter);
            return;
          }
        } else if (side === expectedOpponentSide) {
          this.oppBounceCount += 1;
          if (this.oppBounceCount >= 2) {
            // Double bounce -> hitter wins point!
            this.finishPoint(this.lastHitter);
            return;
          }
        }
      }

      // Oyuncu gerçek görünür raket lastiği düzlemi CCD testi (hayalet/boşluklu vuruş yok!)
      const isOfficialMode = this.settings.kural_modu === 'official';
      const playerBounceLegal = isOfficialMode
        ? this.oppBounceCount >= 1
        : this.oppBounceCount >= 1 || this.ballPos.z >= TABLE_HALF_L + 0.04;
      if (
        this.lastHitter === 'opponent' &&
        this.ballVel.z > 0 &&
        !this.playerSwingHitDone &&
        this.hasPlayerBladePrev &&
        playerBounceLegal &&
        this.ballPos.z >= TABLE_HALF_L - 0.14
      ) {
        const ccd = sweptBladePlaneHit(
          { x: prevX, y: prevY, z: prevZ },
          { x: this.ballPos.x, y: this.ballPos.y, z: this.ballPos.z },
          this.playerSubPrevBladeCenter,
          this.playerSubCurrBladeCenter,
          this.currPlayerBlade.normal,
          this.currPlayerBlade.tangentU,
          this.currPlayerBlade.tangentV,
          this.currPlayerBlade.radiusU,
          this.currPlayerBlade.radiusV,
          this.currPlayerBlade.halfThickness,
          partyRadius,
          0.014,
          this.playerBladeCcdScratch,
        );
        if (ccd.hit) {
          this.ballPos.set(ccd.contact.x, ccd.contact.y, ccd.contact.z);
          this.recordContactGap(
            measureBladeContactGapCm(
              this.ballPos,
              this.playerSubCurrBladeCenter,
              this.currPlayerBlade.normal,
              this.currPlayerBlade.halfThickness,
              partyRadius,
            ),
          );
          this.playerSwingHitDone = true;
          const activeSwing = this.playerSwingTimer > 0;
          const timing = activeSwing ? this.playerSwingTiming : undefined;
          this.playerSwingTiming = undefined;
          this.performPlayerHit(activeSwing, timing);
          return;
        }
      }

      // Rakip gerçek görünür raket lastiği düzlemi CCD testi (Render = Fizik)
      if (
        this.onlineRole !== 'host' &&
        this.lastHitter === 'player' &&
        this.ballVel.z < 0 &&
        this.oppBounceCount >= 1 &&
        this.oppSwingStage !== 'follow' &&
        this.hasOppBladePrev &&
        this.ballPos.z <= -TABLE_HALF_L + 0.14
      ) {
        const oppCcd = sweptBladePlaneHit(
          { x: prevX, y: prevY, z: prevZ },
          { x: this.ballPos.x, y: this.ballPos.y, z: this.ballPos.z },
          this.oppSubPrevBladeCenter,
          this.oppSubCurrBladeCenter,
          this.currOppBlade.normal,
          this.currOppBlade.tangentU,
          this.currOppBlade.tangentV,
          this.currOppBlade.radiusU,
          this.currOppBlade.radiusV,
          this.currOppBlade.halfThickness,
          partyRadius,
          0.015,
          this.oppBladeCcdScratch,
        );
        if (oppCcd.hit) {
          this.ballPos.set(oppCcd.contact.x, oppCcd.contact.y, oppCcd.contact.z);
          this.recordContactGap(
            measureBladeContactGapCm(
              this.ballPos,
              this.oppSubCurrBladeCenter,
              this.currOppBlade.normal,
              this.currOppBlade.halfThickness,
              partyRadius,
            ),
          );
          this.oppWillHitThisBall = false;
          this.performOpponentHit();
          return;
        }
      }

      // Floor bounce -> ends rally & transitions to POINT_END -> PICKUP (or LET on serve)
      if (this.ballPos.y <= partyRadius) {
        this.ballPos.y = partyRadius;
        this.audio.playFloorBounce(Math.min(0.85, Math.abs(this.ballVel.y) / 6));
        if (this.isServeFlight) {
          const serveEnd = evaluateServeEnd(
            this.lastHitter,
            this.serveOwnBounceCount,
            this.oppBounceCount,
            this.hitNetAndFailed,
            this.serveGrazedNet,
            this.settings.kural_modu === 'official',
          );
          if (serveEnd === 'let') {
            this.triggerLetReplay();
            return;
          }
          this.finishPoint(serveEnd);
          return;
        }
        const pointWinner = resolveOutOrFloorWinner(
          this.lastHitter,
          this.lastBounceSide,
          this.oppBounceCount,
          this.hitNetAndFailed,
        );
        if (pointWinner !== 'player') {
          this.stats.recordPointLossCause(
            this.hitNetAndFailed && this.lastHitter === 'player'
              ? 'net'
              : this.lastHitter === 'player' && this.lastBounceSide !== 'opponent'
                ? 'out'
                : 'other',
          );
        }
        this.finishPoint(pointWinner);
        return;
      }

      // Out-of-bounds wall safety
      if (Math.abs(this.ballPos.z) > 4.2 || Math.abs(this.ballPos.x) > 3.6) {
        if (this.isServeFlight) {
          const serveEnd = evaluateServeEnd(
            this.lastHitter,
            this.serveOwnBounceCount,
            this.oppBounceCount,
            this.hitNetAndFailed,
            this.serveGrazedNet,
            this.settings.kural_modu === 'official',
          );
          if (serveEnd === 'let') {
            this.triggerLetReplay();
            return;
          }
          if (serveEnd !== 'player') {
            this.stats.recordPointLossCause(this.hitNetAndFailed ? 'net' : 'out');
          }
          this.finishPoint(serveEnd);
          return;
        }
        const pointWinner = resolveOutOrFloorWinner(
          this.lastHitter,
          this.lastBounceSide,
          this.oppBounceCount,
          this.hitNetAndFailed,
        );
        if (pointWinner !== 'player') {
          this.stats.recordPointLossCause(
            this.hitNetAndFailed && this.lastHitter === 'player'
              ? 'net'
              : this.lastHitter === 'player' && this.lastBounceSide !== 'opponent'
                ? 'out'
                : 'other',
          );
        }
        this.finishPoint(pointWinner);
        return;
      }
    }

    // Emit stylized speed trail node behind fast shots
    this.trailEmitTimer += subDt;
    const ballSpeedSq = this.ballVel.lengthSq();
    if (ballSpeedSq > 6.5 && this.trailEmitTimer >= 0.016) {
      this.trailEmitTimer = 0;
      const tn = this.trailNodes[this.trailCursor];
      this.trailCursor = (this.trailCursor + 1) % this.trailNodes.length;
      tn.mesh.visible = true;
      tn.mesh.position.copy(this.ballPos);
      tn.mesh.scale.setScalar(ballSpeedSq > 42 ? 1.08 : 0.95);
      tn.mat.opacity = ballSpeedSq > 42 ? 0.42 : 0.32;
      // smaç altın, topspin kırmızı, backspin turkuaz, yan spin turuncu/mavi, düz beyaz
      tn.mat.color.set(
        ballSpeedSq > 42
          ? 0xfde047
          : this.ballSpinX > 0.45
            ? 0xfb7185
            : this.ballSpinX < -0.45
              ? 0x2dd4bf
              : this.ballSpinZ > 0.3
                ? 0xff8a2a
                : this.ballSpinZ < -0.3
                  ? 0x38a8ff
                  : 0xffffff,
      );
      tn.life = 0;
    }

    // Stall, under-table trap, or NaN fail-safe (<= 2.0s)
    if (ballSpeedSq < 0.05) {
      this.rallyStallTimer += subDt;
    } else {
      this.rallyStallTimer = 0;
    }
    if (
      isBallStalledOrInvalid(
        this.ballPos.x,
        this.ballPos.y,
        this.ballPos.z,
        this.ballVel.x,
        this.ballVel.y,
        this.ballVel.z,
        this.rallyStallTimer,
      )
    ) {
      const pointWinner = resolveOutOrFloorWinner(
        this.lastHitter,
        this.lastBounceSide,
        this.oppBounceCount,
        this.hitNetAndFailed,
      );
      this.finishPoint(pointWinner);
    }
  }

  private stepSecondBall(
    subDt: number,
    gravMult: number,
    dragMult: number,
    radius: number,
  ): void {
    if (!this.partyModifiers.doubleBall || this.flowState !== 'RALLY') {
      if (this.secondBallActive) {
        this.secondBallActive = false;
        this.secondBallMesh.visible = false;
        this.secondBallShadow.visible = false;
        this.secondBallTrail.clear();
      }
      return;
    }

    if (!this.secondBallActive) {
      this.secondBallSpawnTimer -= subDt;
      if (this.secondBallSpawnTimer <= 0) {
        this.secondBallActive = true;
        const fromPlayer = this.server !== 'player';
        const offsetX = this.ballPos.x >= 0 ? -0.34 : 0.34;
        this.secondBallPos.set(
          THREE.MathUtils.clamp(offsetX, -TABLE_HALF_W + 0.2, TABLE_HALF_W - 0.2),
          TABLE_HEIGHT + 0.44,
          fromPlayer ? TABLE_HALF_L - 0.25 : -TABLE_HALF_L + 0.25,
        );
        const dirZ = fromPlayer ? -1 : 1;
        this.secondBallVel.set(
          -offsetX * 0.45,
          1.35 * Math.sqrt(gravMult),
          dirZ * 3.15,
        );
        this.secondBallSpinX = 0.35;
        this.secondBallSpinZ = -offsetX * 0.8;
        this.secondBallLastHitter = fromPlayer ? 'player' : 'opponent';
        this.secondBallMesh.visible = true;
        this.secondBallShadow.visible = true;
      } else {
        return;
      }
    }

    const prevX = this.secondBallPos.x;
    const prevY = this.secondBallPos.y;
    const prevZ = this.secondBallPos.z;

    integrateBall(
      this.secondBallPos,
      this.secondBallVel,
      this.secondBallSpinZ,
      subDt,
      this.secondBallSpinX,
      1,
      gravMult,
      dragMult,
    );

    const netRes = checkNetCollision(
      prevY,
      prevZ,
      this.secondBallPos,
      this.secondBallVel,
      prevX,
      this.secondBallSpinZ,
    );
    if (netRes.hit) {
      this.audio.playNetTouch(this.secondBallPos);
    }

    const bounce = bounceOnTable(
      prevY,
      this.secondBallPos,
      this.secondBallVel,
      this.secondBallSpinZ,
      this.secondBallSpinX,
      radius,
    );
    if (bounce) {
      this.secondBallSpinZ = bounce.spinZ;
      this.secondBallSpinX = bounce.spinX;
      this.audio.playTableBounce(
        THREE.MathUtils.clamp(bounce.impact / 6, 0.16, 0.55),
        this.secondBallSpinZ,
        this.secondBallPos,
      );
    }

    // Player paddle swept-blade check for second ball
    if (
      this.secondBallLastHitter === 'opponent' &&
      this.secondBallVel.z > 0 &&
      this.hasPlayerBladePrev &&
      this.secondBallPos.z >= TABLE_HALF_L - 0.12 &&
      this.secondBallPos.z <= TABLE_HALF_L + 0.72
    ) {
      const ccd = sweptBladePlaneHit(
        { x: prevX, y: prevY, z: prevZ },
        { x: this.secondBallPos.x, y: this.secondBallPos.y, z: this.secondBallPos.z },
        this.playerSubPrevBladeCenter,
        this.playerSubCurrBladeCenter,
        this.currPlayerBlade.normal,
        this.currPlayerBlade.tangentU,
        this.currPlayerBlade.tangentV,
        this.currPlayerBlade.radiusU,
        this.currPlayerBlade.radiusV,
        this.currPlayerBlade.halfThickness,
        radius,
        0.018,
      );
      if (ccd.hit) {
        const rallyMult = getPartyRallySpeedMult(this.partyModifiers, this.rallyCount);
        const aimX = THREE.MathUtils.clamp(-this.secondBallPos.x * 0.4 + this.pointerNDC.x * 0.45, -0.58, 0.58);
        this.secondBallPos.set(ccd.contact.x, ccd.contact.y, ccd.contact.z);
        this.secondBallVel.set(
          (aimX - this.secondBallPos.x) * 2.1,
          Math.max(1.25, 1.55 * Math.sqrt(gravMult)),
          -3.65 * Math.min(1.45, rallyMult),
        );
        this.secondBallSpinX = 0.65;
        this.secondBallSpinZ = THREE.MathUtils.clamp(this.pointerVel.x * 0.08, -1.6, 1.6);
        this.secondBallLastHitter = 'player';
        this.audio.playRacketHit(0.65, false, this.secondBallSpinZ, this.secondBallPos);
        this.spawnBurst(this.secondBallPos.x, this.secondBallPos.y, this.secondBallPos.z, 4);
      }
    }

    // Simple AI return for second ball synced to opponent blade reach
    if (
      this.secondBallLastHitter === 'player' &&
      this.secondBallVel.z < 0 &&
      this.hasOppBladePrev &&
      this.secondBallPos.z <= -TABLE_HALF_L + 0.16 &&
      this.secondBallPos.z >= -TABLE_HALF_L - 0.85
    ) {
      const opp2Ccd = sweptBladePlaneHit(
        { x: prevX, y: prevY, z: prevZ },
        { x: this.secondBallPos.x, y: this.secondBallPos.y, z: this.secondBallPos.z },
        this.oppSubPrevBladeCenter,
        this.oppSubCurrBladeCenter,
        this.currOppBlade.normal,
        this.currOppBlade.tangentU,
        this.currOppBlade.tangentV,
        this.currOppBlade.radiusU + 0.03,
        this.currOppBlade.radiusV + 0.03,
        this.currOppBlade.halfThickness,
        radius,
        0.02,
      );
      if (opp2Ccd.hit) {
        this.secondBallPos.set(opp2Ccd.contact.x, opp2Ccd.contact.y, opp2Ccd.contact.z);
        const rallyMult = getPartyRallySpeedMult(this.partyModifiers, this.rallyCount);
        const targetX = THREE.MathUtils.clamp(-this.secondBallPos.x * 0.35, -0.55, 0.55);
        this.secondBallVel.set(
          (targetX - this.secondBallPos.x) * 1.9,
          1.45 * Math.sqrt(gravMult),
          3.4 * Math.min(1.4, rallyMult),
        );
        this.secondBallSpinX = -0.25;
        this.secondBallLastHitter = 'opponent';
        this.audio.playRacketHit(0.55, true, this.secondBallSpinZ, this.secondBallPos);
      }
    }

    // Floor or out-of-bounds respawn cleanly without affecting main point
    if (
      this.secondBallPos.y <= radius ||
      Math.abs(this.secondBallPos.z) > 4.2 ||
      Math.abs(this.secondBallPos.x) > 3.6 ||
      !Number.isFinite(this.secondBallPos.x) ||
      !Number.isFinite(this.secondBallPos.y) ||
      !Number.isFinite(this.secondBallPos.z)
    ) {
      this.secondBallActive = false;
      this.secondBallSpawnTimer = 1.45;
      this.secondBallMesh.visible = false;
      this.secondBallShadow.visible = false;
      this.secondBallTrail.clear();
      return;
    }

    this.secondBallMesh.position.copy(this.secondBallPos);
    const onTable =
      Math.abs(this.secondBallPos.x) <= TABLE_HALF_W + 0.05 &&
      Math.abs(this.secondBallPos.z) <= TABLE_HALF_L + 0.05;
    this.secondBallShadow.visible = onTable;
    this.secondBallShadow.position.set(
      this.secondBallPos.x,
      TABLE_HEIGHT + 0.004,
      this.secondBallPos.z,
    );
    const hAbove = Math.max(0, this.secondBallPos.y - TABLE_HEIGHT);
    const baseScale = radius / BALL_RADIUS;
    this.secondBallShadow.scale.setScalar(
      Math.max(0.45, baseScale * (1 - hAbove * 0.45)),
    );
  }

  private stepOpponentPlay(dt: number): void {
    const partyGrav = getPartyGravityMult(this.partyModifiers);
    const partyDrag = getPartyDragMult(this.partyModifiers);
    const partyRadius = getPartyBallRadius(this.partyModifiers);
    const targetBackZ = preferredBackZForAiStyle(this.aiPlayStyle);
    const strikePlaneZ = Math.min(-TABLE_HALF_L + 0.02, targetBackZ + 0.3);
    this.oppSwingStageTimer += dt;

    let ikTargetX = this.oppPos.x + 0.2;
    let ikTargetY = TABLE_HEIGHT + 0.24;
    let ikTargetZ = strikePlaneZ;
    let stageT = 0;

    if (this.lastHitter === 'player' && this.ballVel.z < -0.05) {
      predictBallIntercept(
        this.ballPos,
        this.ballVel,
        this.ballSpinZ,
        this.ballSpinX,
        partyGrav,
        partyDrag,
        1,
        partyRadius,
        strikePlaneZ,
        'opponent',
        0.28,
        this.oppBounceCount >= 1,
        this.oppPredScratch,
      );
      const errX = this.oppPlannedError ? this.oppMissBiasX : 0;
      const errZ = this.oppPlannedError ? this.oppMissBiasZ : 0;

      if (this.simTime >= this.oppTargetHitTime) {
        const predX = this.oppPredScratch.valid
          ? this.oppPredScratch.x
          : predictTargetX(this.ballPos, this.ballVel, this.oppPos.z, this.oppPlannedError);
        // Sağ omuz +0.183 m ofsetini telafi ederek gövdeyi doğal vuruş hizasına al
        this.oppTargetX = THREE.MathUtils.clamp(predX - 0.16 + errX, -1.2, 1.2);
      } else {
        this.oppTargetX = THREE.MathUtils.lerp(
          this.oppTargetX,
          THREE.MathUtils.clamp(this.ballPos.x * 0.55 - 0.12, -1.1, 1.1),
          dt * 3.8,
        );
      }

      if (this.oppSwingStage === 'ready' && this.oppPredScratch.valid && this.oppPredScratch.timeSec <= 0.26) {
        this.oppSwingStage = 'backswing';
        this.oppSwingStageTimer = 0;
      } else if (
        this.oppSwingStage === 'backswing' &&
        (this.oppPredScratch.timeSec <= 0.12 ||
          (this.oppBounceCount >= 1 && this.ballPos.z <= strikePlaneZ + 0.28))
      ) {
        this.oppSwingStage = 'strike';
        this.oppSwingStageTimer = 0;
      }

      // Doğrudan top yaklaştıkça veya vuruş aşamasında canlı top konumuna nişan al
      const useLiveBall =
        this.oppSwingStage === 'strike' &&
        (this.oppPredScratch.timeSec <= 0.045 ||
          (this.oppBounceCount >= 1 && this.ballPos.z <= strikePlaneZ + 0.16));
      ikTargetX = (useLiveBall ? this.ballPos.x : this.oppPredScratch.x) + errX;
      ikTargetY = useLiveBall ? this.ballPos.y : this.oppPredScratch.y;
      ikTargetZ = (useLiveBall ? this.ballPos.z : this.oppPredScratch.z) + errZ;

      if (this.oppSwingStage === 'backswing') {
        stageT = THREE.MathUtils.clamp(this.oppSwingStageTimer / 0.12, 0, 1);
      } else if (this.oppSwingStage === 'strike') {
        stageT =
          this.oppPredScratch.timeSec > 0.005
            ? THREE.MathUtils.clamp(1 - this.oppPredScratch.timeSec / 0.12, 0, 0.9)
            : THREE.MathUtils.clamp(0.55 + this.oppSwingStageTimer * 3.8, 0.55, 1);
      }
      this.oppForehand = ikTargetX >= this.oppPos.x - 0.05;
    } else {
      const recoveryRate =
        this.selectedOpponent.id === 'kerem' || this.aiPlayStyle === 'smacci' ? 2.8 : 1.8;
      this.oppTargetX = THREE.MathUtils.lerp(this.oppTargetX, 0, dt * recoveryRate);
      if (this.oppSwingStage === 'follow') {
        stageT = THREE.MathUtils.clamp(this.oppSwingStageTimer / 0.22, 0, 1);
        if (this.oppSwingStageTimer >= 0.22) {
          this.oppSwingStage = 'ready';
          this.oppSwingStageTimer = 0;
        }
      } else {
        this.oppSwingStage = 'ready';
      }
    }

    const prevX = this.oppPos.x;
    const prevZ = this.oppPos.z;
    const speed = opponentMoveSpeed(this.selectedOpponent.id, this.aiPlayStyle);
    const diff = this.oppTargetX - this.oppPos.x;
    const step = THREE.MathUtils.clamp(diff, -speed * dt, speed * dt);
    this.oppPos.x += step;
    // Kısa/spinli toplara rahat ulaşmak için öne adım at (fiziksel kol menzilinin içinde kal)
    const forwardStepZ =
      this.lastHitter === 'player' && this.ballVel.z < 0 && this.oppPredScratch.valid
        ? THREE.MathUtils.clamp(this.oppPredScratch.z - 0.32, targetBackZ - 0.08, -TABLE_HALF_L - 0.24)
        : targetBackZ;
    this.oppPos.z = THREE.MathUtils.lerp(this.oppPos.z, forwardStepZ, Math.min(1, dt * 7.5));
    const nextYaw = THREE.MathUtils.lerp(this.opponentChar.root.rotation.y, 0, dt * 8);
    this.syncOpponentTransform(nextYaw);

    this.opponentChar.setLookTarget(this.ballPos.x, this.ballPos.y, this.ballPos.z, Math.min(1, dt * 10));
    const safeDt = Math.max(0.001, dt);
    const vx = (this.oppPos.x - prevX) / safeDt;
    const vz = (this.oppPos.z - prevZ) / safeDt;
    const movedSpeed = Math.hypot(vx, vz);
    const activeOppGlb = this.glbModels[this.selectedOpponent.id] ?? null;
    if (movedSpeed > 0.25) {
      this.oppWalkPhase += dt * (movedSpeed * 4.5);
      const ratio = Math.min(1, movedSpeed / 2.2);
      this.opponentChar.setPoseWalk(this.oppWalkPhase, ratio);
      const desiredKind = this.oppSwingTimer > 0 ? 'hit' : 'walk';
      if (this.oppAnimKind !== desiredKind) {
        this.oppAnimKind = desiredKind;
        playMatchingGlbClip(activeOppGlb, desiredKind);
      }
    } else {
      this.opponentChar.setPoseIdle(this.simTime, true);
      const desiredKind = this.oppSwingTimer > 0 ? 'hit' : 'idle';
      if (this.oppAnimKind !== desiredKind) {
        this.oppAnimKind = desiredKind;
        playMatchingGlbClip(activeOppGlb, desiredKind);
      }
    }

    const ft = this.oppFootwork.update({
      dt,
      time: this.simTime,
      vx,
      vz,
      active: this.setBreakTowelTimer <= 0 && !this.ballInFloorPickup,
    });
    this.lastOppHipOffsetY = ft.hipOffsetY;
    this.lastOppLeanX = ft.torsoLeanX;
    this.opponentChar.applyFootwork?.(ft);

    // 2-Bone Arm IK + Gövde Eğilme (ayağın yere basmasını bozmadan üst gövde ve kolu topa uzat)
    solveOpponentArmIK(
      {
        rootX: this.oppPos.x,
        rootZ: this.oppPos.z,
        rootYaw: this.opponentChar.root.rotation.y,
        hipY: this.opponentChar.hips.position.y,
        hipYawY: this.opponentChar.hips.rotation.y,
        hipRollZ: this.opponentChar.hips.rotation.z,
        targetX: ikTargetX,
        targetY: ikTargetY,
        targetZ: ikTargetZ,
        forehand: this.oppForehand,
        stage: this.oppSwingStage,
        stageT,
      },
      this.oppTargetIK,
    );
    const ikLambda = this.oppSwingStage === 'strike' ? 32 : 16;
    dampArmIKPose(this.oppCurrentIK, this.oppTargetIK, ikLambda, dt);
    this.opponentChar.applyArmIK?.(this.oppCurrentIK);

    this.opponentChar.setTalking(this.opponentTalking, this.simTime);
    this.opponentChar.updateFace?.({
      dt,
      time: this.simTime,
      speaking: this.opponentTalking,
    });
  }

  /**
   * Post-point sequence matching Reference 3:
   * Opponent walks to the ball on the floor, bends down & looks at player,
   * says a Turkish reaction line with subtitle bar, then returns to serve stance!
   */
  private stepOpponentPickup(dt: number): void {
    const walkSpeed = 2.25;

    if (this.flowState === 'PICKUP') {
      // Hard global fail-safe so PICKUP can never stall longer than PICKUP_TOTAL_MAX_SEC (2.8s)
      if (this.flowPhaseTimer >= PHASE_TIMEOUTS.PICKUP_TOTAL_MAX_SEC) {
        this.oppPos.set(this.pickupTargetX, 0, this.pickupTargetZ);
        this.syncOpponentTransform(this.oppPos.x < 0 ? 0.36 : -0.36);
        this.ballPickupHeld = true;
        this.triggerOpponentVoiceLine();
        this.oppState = 'return_serve';
        this.transitionFlowState('RETURN_READY', 'pickup_timeout_failsafe');
        return;
      }

      if (this.oppState === 'to_ball') {
        this.pickupWalkTimer += dt;
        this.ballPos.lerp(this.floorBallPos, 1 - Math.exp(-5.5 * dt));

        const distToTarget = Math.hypot(
          this.pickupTargetX - this.oppPos.x,
          this.pickupTargetZ - this.oppPos.z,
        );

        if (distToTarget > 0.25 && this.pickupWalkTimer < PHASE_TIMEOUTS.PICKUP_WALK_MAX_SEC) {
          const waypoint = computeSideCorridorWaypoint(
            this.oppPos.x,
            this.oppPos.z,
            this.pickupTargetX,
            this.pickupTargetZ,
          );
          _v2.set(waypoint.x - this.oppPos.x, 0, waypoint.z - this.oppPos.z);
          if (_v2.lengthSq() <= 0.008) {
            _v2.set(this.pickupTargetX - this.oppPos.x, 0, this.pickupTargetZ - this.oppPos.z);
          }
          const stepLen = _v2.length();
          if (stepLen > 0.001) {
            _v2.normalize();
            this.oppPos.addScaledVector(_v2, Math.min(stepLen, walkSpeed * dt));
            const targetYaw = Math.atan2(_v2.x, _v2.z);
            const yaw = THREE.MathUtils.lerp(
              this.opponentChar.root.rotation.y,
              targetYaw * 0.55,
              dt * 6,
            );
            this.syncOpponentTransform(yaw);
            this.oppWalkPhase += dt * 9.5;
            this.opponentChar.setPoseWalk(this.oppWalkPhase, 0.9);
            if (this.oppAnimKind !== 'walk') {
              this.oppAnimKind = 'walk';
              playMatchingGlbClip(this.glbModels[this.selectedOpponent.id] ?? null, 'walk');
            }
            return;
          }
        }

        // Arrived within generous threshold (<= 0.25m) or walk fail-safe reached -> snap cleanly & bend
        this.oppPos.set(this.pickupTargetX, 0, this.pickupTargetZ);
        this.syncOpponentTransform(this.oppPos.x < 0 ? 0.36 : -0.36);
        this.oppState = 'bend_pickup';
        this.oppBendTimer = 0;
        this.triggerOpponentVoiceLine();
        return;
      }

      if (this.oppState === 'bend_pickup') {
        this.oppBendTimer += dt;
        const yaw = THREE.MathUtils.lerp(
          this.opponentChar.root.rotation.y,
          this.oppPos.x < 0 ? 0.36 : -0.36,
          dt * 8,
        );
        this.syncOpponentTransform(yaw);

        const totalBend = PHASE_TIMEOUTS.PICKUP_BEND_DURATION_SEC;
        let bendAmount = 0;
        if (this.oppBendTimer < 0.32) {
          bendAmount = this.oppBendTimer / 0.32;
        } else if (this.oppBendTimer < 0.82) {
          bendAmount = 1;
          this.ballPickupHeld = true;
        } else if (this.oppBendTimer < totalBend) {
          bendAmount = Math.max(0, 1 - (this.oppBendTimer - 0.82) / (totalBend - 0.82));
        } else {
          this.oppState = 'return_serve';
          this.transitionFlowState('RETURN_READY', 'bend_pickup_complete');
          return;
        }

        this.opponentChar.setPoseBendPickup(bendAmount, bendAmount);
        this.opponentChar.setTalking(this.opponentTalking, this.simTime);
        this.opponentChar.updateFace?.({
          dt,
          time: this.simTime,
          speaking: this.opponentTalking,
        });
        if (this.oppAnimKind !== 'pickup') {
          this.oppAnimKind = 'pickup';
          playMatchingGlbClip(this.glbModels[this.selectedOpponent.id] ?? null, 'pickup');
        }
        if (this.ballPickupHeld) {
          this.ballPos.set(
            this.oppPos.x + (this.oppPos.x < 0 ? -0.14 : 0.14),
            THREE.MathUtils.lerp(BALL_RADIUS, 0.85, 1 - bendAmount),
            this.oppPos.z + 0.18,
          );
        } else {
          this.ballPos.copy(this.floorBallPos);
        }
        return;
      }
    }

    if (this.flowState === 'RETURN_READY') {
      const targetX = 0;
      const targetZ = OPPONENT_SAFE_BACK_Z;
      const distToServe = Math.hypot(this.oppPos.x - targetX, this.oppPos.z - targetZ);

      if (distToServe > 0.25 && this.flowPhaseTimer < PHASE_TIMEOUTS.RETURN_READY_MAX_SEC) {
        const waypoint = computeSideCorridorWaypoint(this.oppPos.x, this.oppPos.z, targetX, targetZ);
        _v2.set(waypoint.x - this.oppPos.x, 0, waypoint.z - this.oppPos.z);
        if (_v2.lengthSq() <= 0.008) {
          _v2.set(targetX - this.oppPos.x, 0, targetZ - this.oppPos.z);
        }
        const stepLen = _v2.length();
        if (stepLen > 0.001) {
          _v2.normalize();
          this.oppPos.addScaledVector(_v2, Math.min(stepLen, walkSpeed * 1.15 * dt));
          const yaw = THREE.MathUtils.lerp(this.opponentChar.root.rotation.y, 0, dt * 7);
          this.syncOpponentTransform(yaw);
          this.oppWalkPhase += dt * 9.5;
          this.opponentChar.setPoseWalk(this.oppWalkPhase, 0.9);
          this.opponentChar.setTalking(this.opponentTalking, this.simTime);
          this.opponentChar.updateFace?.({
            dt,
            time: this.simTime,
            speaking: this.opponentTalking,
          });
          this.ballPos.set(this.oppPos.x + 0.14, 0.92, this.oppPos.z + 0.2);
          return;
        }
      }

      // Snap cleanly to serve spot (either arrived <= 0.25m or hard fail-safe timeout elapsed)
      const timedOut = distToServe > 0.25;
      this.oppPos.set(targetX, 0, targetZ);
      this.syncOpponentTransform(0);
      this.oppState = 'play';
      this.ballInFloorPickup = false;
      this.ballPickupHeld = false;
      this.matchPhase = 'servis';
      this.oppServeTimer = 0.78;
      this.hasSpokenThisPoint = false;
      this.placeBallForServe();
      this.transitionFlowState(
        'WAIT_SERVE',
        timedOut ? 'return_timeout_failsafe' : 'arrived_serve_stance',
      );
      this.emitHud();
    }
  }

  private spinBallVisual(dt: number): void {
    visualOmega(this.ballSpinX, this.ballSpinZ, this.ballVel.z, this.ballOmega);
    integrateOrientation(this.ballMesh.quaternion, this.ballOmega, dt);
  }

  private triggerBallSquash(normal: { x: number; y: number; z: number }): void {
    if (this.ballVel.length() * 3.6 * SPEED_SCALE < SQUASH_MIN_KMH) return;
    this.squashAxis.set(normal.x, normal.y, normal.z).normalize();
    this.squashElapsed = 0;
    this.squashAmount = squashEnvelope(0);
  }

  private tickBallSquash(dt: number): void {
    if (this.replayActive) return; // tekrarda değer kayıttan gelir
    this.squashElapsed += dt;
    this.squashAmount = squashEnvelope(this.squashElapsed);
  }

  private updateBallVisual(dt = 0): void {
    this.ballMesh.position.copy(this.ballPos);
    const overTable =
      Math.abs(this.ballPos.x) <= TABLE_HALF_W + 0.04 &&
      Math.abs(this.ballPos.z) <= TABLE_HALF_L + 0.04 &&
      this.ballPos.y >= TABLE_HEIGHT;
    const shadowY = overTable ? TABLE_HEIGHT + 0.004 : 0.006;
    const heightAbove = Math.max(0, this.ballPos.y - shadowY);
    this.ballShadow.position.set(this.ballPos.x, shadowY, this.ballPos.z);
    const s = 0.75 + Math.min(1.2, heightAbove) * 0.9;
    this.ballShadow.scale.setScalar(s);
    const mat = this.ballShadow.material as THREE.MeshBasicMaterial;
    mat.opacity = this.ballInFloorPickup ? 0.35 : Math.max(0.12, 0.55 - heightAbove * 0.5);
  }

  public dispose(): void {
    this.replayRecorder?.cancel();
    this.replayRecorder = null;
    this.releasePointerLock();
    this.vignette.remove();
    this.trophyShelf.dispose();
    this.trail.dispose();
    this.playerBody?.dispose();
    this.textures.tableMap.dispose();
    this.stage.dispose();
    this.disposed = true;
    this.cancelScheduledFrame();
    this.unsubscribeSubtitles?.();
    this.unsubscribeSubtitles = null;
    if (this.pendingSmashCalloutTimer !== null) {
      window.clearTimeout(this.pendingSmashCalloutTimer);
      this.pendingSmashCalloutTimer = null;
    }
    this.clearDialogueAndTimers(false, 'dispose');
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.audio.dispose();
    this.room.dispose();
    this.assetListeners.clear();
    this.opponentChar.dispose();
    this.onlineSpectatorChars.forEach((c) => c.dispose());
    this.onlineSpectatorChars = [];
    this.trickShotScene.dispose();
    this.weatherFX.dispose();
    this.editorChar.dispose();
    this.fpRacket.dispose();
    (['can', 'deniz', 'kerem', 'player'] as CharacterKey[]).forEach((k) => {
      const m = this.glbModels[k];
      if (m) {
        this.scene.remove(m.scene);
        disposeLoadedModel(m);
        delete this.glbModels[k];
      }
    });
    this.postFx.dispose();
    this.envManager.dispose(this.scene);
    this.textures.dispose();
    this.ballTexture?.dispose();
    this.ballMesh.geometry.dispose();
    (this.ballMesh.material as THREE.Material).dispose();
    this.ballShadow.geometry.dispose();
    (this.ballShadow.material as THREE.Material).dispose();
    (this.secondBallMesh.material as THREE.Material).dispose();
    this.secondBallShadow.geometry.dispose();
    (this.secondBallShadow.material as THREE.Material).dispose();
    this.secondBallTrail.dispose();
    this.neonTableLines.geometry.dispose();
    (this.neonTableLines.material as THREE.Material).dispose();
    this.neonRacketHalo.geometry.dispose();
    (this.neonRacketHalo.material as THREE.Material).dispose();
    if (this.particles.length > 0) {
      this.particles[0].mesh.geometry.dispose();
      (this.particles[0].mesh.material as THREE.Material).dispose();
    }
    if (this.trailNodes.length > 0) {
      this.trailNodes[0].mesh.geometry.dispose();
      for (let i = 0; i < this.trailNodes.length; i++) {
        this.trailNodes[i].mat.dispose();
      }
    }
    if (this.bounceRings.length > 0) {
      this.bounceRings[0].mesh.geometry.dispose();
      for (let i = 0; i < this.bounceRings.length; i++) {
        this.bounceRings[i].mat.dispose();
      }
    }
    this.bounceMarks.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
