import * as THREE from 'three';
import { createArticulatedCharacter, opponentToCharacterData, type ArticulatedCharacter } from './characterBuilder';
import { OPPONENTS } from './data';
import { OPPONENT_SAFE_BACK_Z, TABLE_HALF_L } from './rules';
import {
  detectGestureMood,
  type GestureMood,
  type SeatedGestureInput,
} from './seatedGesture';
import type { CharacterData } from './types';

export type CutscenePhase =
  | 'INTRO_SEATING'
  | 'INTRO_DIALOGUE'
  | 'OPPONENT_SELECT'
  | 'INTRO_STAND_AND_WALK'
  | 'INTRO_DRAWER_GRAB'
  | 'INTRO_MOVE_TO_TABLE'
  | 'PLAYING';

export interface IntroDialogueLine {
  who: 'can' | 'deniz' | 'kerem' | 'player';
  name: string;
  text: string;
  mood?: GestureMood;
}

export const INTRO_LINES: readonly IntroDialogueLine[] = [
  { who: 'deniz', name: 'Deniz', text: 'Bugün evde boş oturduk, bir şeyler mi yapsak?', mood: 'question' },
  { who: 'kerem', name: 'Kerem', text: 'Dışarısı da serin, içeride takılalım.', mood: 'neutral' },
  { who: 'can', name: 'Can', text: 'Masa tenisi turnuvası yapalım! Raketler komodinde.', mood: 'invite' },
  { who: 'player', name: 'Sen', text: 'Süper fikir, rakibimi seçeyim ve başlayalım!', mood: 'excited' },
];

const SEATING_END = 3.6;
const LINE_DUR = 2.7;
const DIALOGUE_END = SEATING_END + INTRO_LINES.length * LINE_DUR; // 14.4s
export const INTRO_END = DIALOGUE_END;

const WALK_DUR = 2.8;
const GRAB_DUR = 2.8;
const MOVE_TABLE_DUR = 2.8;
export const POST_SELECT_END = WALK_DUR + GRAB_DUR + MOVE_TABLE_DUR; // 8.4s

export function introStateAt(t: number): { phase: CutscenePhase; line: number } {
  if (t < SEATING_END) return { phase: 'INTRO_SEATING', line: -1 };
  if (t < DIALOGUE_END) {
    const idx = Math.min(INTRO_LINES.length - 1, Math.floor((t - SEATING_END) / LINE_DUR));
    return { phase: 'INTRO_DIALOGUE', line: idx };
  }
  return { phase: 'OPPONENT_SELECT', line: -1 };
}

export function introDialogueDetailAt(t: number): {
  phase: CutscenePhase;
  line: number;
  lineProgress: number;
  mood: GestureMood;
} {
  const base = introStateAt(t);
  if (base.line < 0) {
    return { phase: base.phase, line: -1, lineProgress: 0, mood: 'neutral' };
  }
  const lineStart = SEATING_END + base.line * LINE_DUR;
  const lineProgress = THREE.MathUtils.clamp((t - lineStart) / LINE_DUR, 0, 1);
  const entry = INTRO_LINES[base.line];
  return {
    phase: base.phase,
    line: base.line,
    lineProgress,
    mood: detectGestureMood(entry.text, entry.mood),
  };
}

export function postSelectStateAt(t: number): {
  phase: CutscenePhase;
  localProgress: number;
  drawerOpen: number;
  drawerHasPlayerRacket: boolean;
  drawerHasOppRacket: boolean;
} {
  if (t < WALK_DUR) {
    return {
      phase: 'INTRO_STAND_AND_WALK',
      localProgress: THREE.MathUtils.clamp(t / WALK_DUR, 0, 1),
      drawerOpen: 0,
      drawerHasPlayerRacket: true,
      drawerHasOppRacket: true,
    };
  }
  if (t < WALK_DUR + GRAB_DUR) {
    const p = THREE.MathUtils.clamp((t - WALK_DUR) / GRAB_DUR, 0, 1);
    const drawerOpen =
      p < 0.28
        ? p / 0.28
        : p < 0.72
          ? 1
          : Math.max(0, 1 - (p - 0.72) / 0.28);
    return {
      phase: 'INTRO_DRAWER_GRAB',
      localProgress: p,
      drawerOpen,
      drawerHasPlayerRacket: p < 0.56,
      drawerHasOppRacket: p < 0.44,
    };
  }
  if (t < POST_SELECT_END) {
    return {
      phase: 'INTRO_MOVE_TO_TABLE',
      localProgress: THREE.MathUtils.clamp((t - WALK_DUR - GRAB_DUR) / MOVE_TABLE_DUR, 0, 1),
      drawerOpen: 0,
      drawerHasPlayerRacket: false,
      drawerHasOppRacket: false,
    };
  }
  return {
    phase: 'PLAYING',
    localProgress: 1,
    drawerOpen: 0,
    drawerHasPlayerRacket: false,
    drawerHasOppRacket: false,
  };
}

export interface RoomCutsceneHooks {
  accentChairGroup?: THREE.Group;
  setDrawerOpen?: (amount: number) => void;
  setDrawerRacketsVisible?: (playerVis: boolean, oppVis: boolean) => void;
  setDrawerPlayerRacketStyle?: (styleIndex: number) => void;
}

export interface CutsceneAudioCue {
  onDrawerOpen?: () => void;
  onDrawerClose?: () => void;
  onPostSelectDone?: () => void;
}

type Id = 'can' | 'deniz' | 'kerem' | 'player';

// 3'lü koltuk minderleri (x=2.24, yüz -X yönüne bakar)
const SOFA_SEATS: Record<'can' | 'deniz' | 'kerem', [number, number]> = {
  can: [2.24, -4.98],
  deniz: [2.24, -4.40],
  kerem: [2.24, -3.82],
};
// Oyuncunun çektiği sandalye
const PLAYER_CHAIR_POS: [number, number] = [1.02, -3.42];
const PLAYER_CHAIR_PUSHED_POS: [number, number] = [0.84, -3.22];
// Komodin önü (raket alma noktaları)
const DRAWER_OPP_POS: [number, number] = [3.08, -1.32];
const DRAWER_PLAYER_POS: [number, number] = [3.02, -1.78];
// Masa başı hazır pozisyonları
const TABLE_OPP_POS: [number, number] = [0, OPPONENT_SAFE_BACK_Z];
const TABLE_PLAYER_POS: [number, number] = [0, TABLE_HALF_L + 0.52];

// Yumuşak spline kamera yolu (INTRO_MOVE_TO_TABLE için)
const TABLE_CAM_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.55, 1.62, -0.45),
  new THREE.Vector3(2.25, 1.85, 0.95),
  new THREE.Vector3(0.85, 1.62, 2.35),
  new THREE.Vector3(0, 1.44, 2.28),
]);

const TABLE_LOOK_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.65, 0.72, -1.45),
  new THREE.Vector3(1.4, 0.95, -1.2),
  new THREE.Vector3(0.25, 0.96, -0.75),
  new THREE.Vector3(0, 0.94, -0.58),
]);

const PLAYER_CHAIR_YAW = Math.atan2(2.24 - PLAYER_CHAIR_POS[0], -4.35 - PLAYER_CHAIR_POS[1]);

// Ön-hesaplı yürüyüş eğrileri (zero per-frame GC allocation)
const OPP_WALK_CURVES: Record<'can' | 'deniz' | 'kerem', THREE.CatmullRomCurve3> = {
  can: new THREE.CatmullRomCurve3([
    new THREE.Vector3(SOFA_SEATS.can[0], 0, SOFA_SEATS.can[1]),
    new THREE.Vector3(1.28, 0, -2.65),
    new THREE.Vector3(DRAWER_OPP_POS[0], 0, DRAWER_OPP_POS[1]),
  ]),
  deniz: new THREE.CatmullRomCurve3([
    new THREE.Vector3(SOFA_SEATS.deniz[0], 0, SOFA_SEATS.deniz[1]),
    new THREE.Vector3(1.28, 0, -2.65),
    new THREE.Vector3(DRAWER_OPP_POS[0], 0, DRAWER_OPP_POS[1]),
  ]),
  kerem: new THREE.CatmullRomCurve3([
    new THREE.Vector3(SOFA_SEATS.kerem[0], 0, SOFA_SEATS.kerem[1]),
    new THREE.Vector3(1.28, 0, -2.65),
    new THREE.Vector3(DRAWER_OPP_POS[0], 0, DRAWER_OPP_POS[1]),
  ]),
};

const PLAYER_WALK_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]),
  new THREE.Vector3(1.38, 0, -2.15),
  new THREE.Vector3(DRAWER_PLAYER_POS[0], 0, DRAWER_PLAYER_POS[1]),
]);

export class CutsceneStage {
  readonly group = new THREE.Group();
  private actors = {} as Record<Id, ArticulatedCharacter>;
  private gestureScratch: Record<Id, SeatedGestureInput> = {
    can: { speaking: false, mood: 'neutral', lineProgress: 0, listenerAttention: 0, dt: 0 },
    deniz: { speaking: false, mood: 'neutral', lineProgress: 0, listenerAttention: 0, dt: 0 },
    kerem: { speaking: false, mood: 'neutral', lineProgress: 0, listenerAttention: 0, dt: 0 },
    player: { speaking: false, mood: 'neutral', lineProgress: 0, listenerAttention: 0, dt: 0 },
  };
  private tmpPt = new THREE.Vector3();
  private tmpTan = new THREE.Vector3();
  private tmpCamTarget = new THREE.Vector3();
  private tmpLookTarget = new THREE.Vector3();
  private mode: 'idle' | 'intro' | 'select' | 'post_select' = 'idle';
  private t = 0;
  private selected: 'can' | 'deniz' | 'kerem' = 'deniz';
  private playerRacketStyle = 0;
  private readyTime = 0;
  private walkPhase = 0;
  private drawerOpenPlayed = false;
  private drawerClosePlayed = false;
  private chairBasePos = new THREE.Vector3(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
  private hooks: RoomCutsceneHooks = {};
  private audioCues: CutsceneAudioCue = {};

  constructor(textures: Parameters<typeof createArticulatedCharacter>[0], player: CharacterData) {
    this.playerRacketStyle = player.raket_stili;
    const add = (id: Id, data: CharacterData) => {
      const actor = createArticulatedCharacter(textures, data);
      // 4 karakterde gölge yükünü sınırla
      actor.root.traverse((o) => { o.castShadow = false; });
      actor.setRacketVisible(false);
      this.actors[id] = actor;
      this.group.add(actor.root);
    };
    OPPONENTS.forEach((o) => add(o.id as Id, opponentToCharacterData(o)));
    add('player', player);
    this.placeSeated();
  }

  public setRoomHooks(hooks: RoomCutsceneHooks): void {
    this.hooks = hooks;
    this.hooks.setDrawerPlayerRacketStyle?.(this.playerRacketStyle);
    if (this.hooks.accentChairGroup) {
      this.chairBasePos.copy(this.hooks.accentChairGroup.position);
    }
  }

  public setAudioCues(cues: CutsceneAudioCue): void {
    this.audioCues = cues;
  }

  public get phase(): CutscenePhase {
    if (this.mode === 'intro') return introStateAt(this.t).phase;
    if (this.mode === 'select') return 'OPPONENT_SELECT';
    if (this.mode === 'post_select') return postSelectStateAt(this.t).phase;
    return 'PLAYING';
  }

  public get isPostSelectRunning(): boolean {
    return this.mode === 'post_select';
  }

  setPlayer(data: CharacterData) {
    this.playerRacketStyle = data.raket_stili;
    this.actors.player.applyAppearance(data);
    this.hooks.setDrawerPlayerRacketStyle?.(data.raket_stili);
  }

  select(id: Id) {
    if (id === 'player') return;
    if (id !== this.selected) {
      this.selected = id;
      this.readyTime = 0.7;
    }
  }

  private placeSeated(): void {
    (['can', 'deniz', 'kerem'] as const).forEach((id, i) => {
      const a = this.actors[id];
      const [x, z] = SOFA_SEATS[id];
      a.root.position.set(x, 0, z);
      a.root.rotation.set(0, -Math.PI / 2, 0);
      a.setRacketVisible(false);
      a.setPoseSeated(i * 1.2, i, false);
      a.resetFaceSpeech?.();
      a.setIdleProp?.('none', 0);
      a.setTalking(false, 0);
    });
    const p = this.actors.player;
    p.root.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
    p.root.rotation.set(0, PLAYER_CHAIR_YAW, 0);
    p.setRacketVisible(false);
    p.setPoseSeated(0.6, 3, false);
    p.resetFaceSpeech?.();
    p.setIdleProp?.('none', 0);
    p.setTalking(false, 0);
    this.hooks.accentChairGroup?.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
    this.hooks.setDrawerOpen?.(0);
    this.hooks.setDrawerRacketsVisible?.(true, true);
  }

  prepareIntro() {
    this.mode = 'intro';
    this.t = 0;
    this.drawerOpenPlayed = false;
    this.drawerClosePlayed = false;
    this.placeSeated();
  }

  startIntro() {
    this.prepareIntro();
    this.mode = 'intro';
    this.t = 0;
  }

  enterSelect() {
    this.mode = 'select';
    this.t = INTRO_END;
    this.drawerOpenPlayed = false;
    this.drawerClosePlayed = false;
    this.placeSeated();
  }

  startPostSelect(oppId: 'can' | 'deniz' | 'kerem') {
    this.selected = oppId;
    this.mode = 'post_select';
    this.t = 0;
    this.walkPhase = 0;
    this.drawerOpenPlayed = false;
    this.drawerClosePlayed = false;
    this.placeSeated();
    this.hooks.setDrawerOpen?.(0);
    this.hooks.setDrawerRacketsVisible?.(true, true);
  }

  /** Her an güvenli Atla (Skip): çekmeceyi kapatır, raketleri ellere verir, sandalyeyi toplar. */
  endIntro() {
    this.mode = 'select';
    this.t = INTRO_END;
    this.readyTime = 0;
    this.hooks.setDrawerOpen?.(0);
    this.hooks.setDrawerRacketsVisible?.(false, false);
    this.hooks.accentChairGroup?.position.copy(this.chairBasePos);
    (['can', 'deniz', 'kerem', 'player'] as Id[]).forEach((id, i) => {
      const a = this.actors[id];
      a.setTalking(false, 0);
      a.setRacketVisible(true);
      if (id === 'player') {
        a.root.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
        a.root.rotation.set(0, PLAYER_CHAIR_YAW, 0);
        a.setPoseSeated(0, 3, false);
      } else {
        a.root.position.set(SOFA_SEATS[id][0], 0, SOFA_SEATS[id][1]);
        a.root.rotation.set(0, -Math.PI / 2, 0);
        a.setPoseSeated(i * 1.2, i, false);
      }
    });
    this.drawerOpenPlayed = false;
    this.drawerClosePlayed = false;
  }

  update(dt: number, now: number, camPos: THREE.Vector3, camLook: THREE.Vector3) {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    this.readyTime = Math.max(0, this.readyTime - safeDt);

    if (this.mode === 'intro') {
      this.t += safeDt;
      const { phase, line, lineProgress, mood } = introDialogueDetailAt(this.t);
      const speaker = line >= 0 ? (INTRO_LINES[line].who as Id) : null;

      (['can', 'deniz', 'kerem'] as const).forEach((id, i) => {
        const a = this.actors[id];
        const [x, z] = SOFA_SEATS[id];
        a.root.position.set(x, 0, z);
        a.root.rotation.set(0, -Math.PI / 2, 0);
        const look = speaker && speaker !== id ? this.actors[speaker].root.position : this.actors.player.root.position;
        a.setLookTarget(look.x, 1.15, look.z, Math.min(1, safeDt * 5));

        const g = this.gestureScratch[id];
        const isSpk = id === speaker;
        g.speaking = isSpk;
        g.mood = isSpk ? mood : 'neutral';
        g.lineProgress = isSpk ? lineProgress : 0;
        g.listenerAttention = speaker && !isSpk ? 0.75 : 0.15;
        g.dt = safeDt;

        a.setPoseSeated(now + i * 0.9, i, g);
        a.setIdleProp?.('none', 0);
        if (a.updateFace) {
          a.updateFace({ dt: safeDt, time: now, speaking: isSpk, mood: isSpk ? mood : 'neutral' });
        } else {
          a.setTalking(isSpk, now);
        }
      });

      const p = this.actors.player;
      p.root.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
      p.root.rotation.set(0, PLAYER_CHAIR_YAW, 0);
      const pLook = speaker && speaker !== 'player' ? this.actors[speaker].root.position : this.actors.deniz.root.position;
      p.setLookTarget(pLook.x, 1.15, pLook.z, Math.min(1, safeDt * 5));
      const pg = this.gestureScratch.player;
      const playerSpk = speaker === 'player';
      pg.speaking = playerSpk;
      pg.mood = playerSpk ? mood : 'neutral';
      pg.lineProgress = playerSpk ? lineProgress : 0;
      pg.listenerAttention = speaker && !playerSpk ? 0.85 : 0.2;
      pg.dt = safeDt;
      p.setPoseSeated(now + 2.1, 3, pg);
      p.setIdleProp?.('none', 0);
      if (p.updateFace) {
        p.updateFace({ dt: safeDt, time: now, speaking: playerSpk, mood: playerSpk ? mood : 'neutral' });
      } else {
        p.setTalking(playerSpk, now);
      }

      if (phase === 'INTRO_SEATING') {
        const k = THREE.MathUtils.smoothstep(this.t / SEATING_END, 0, 1);
        camPos.set(THREE.MathUtils.lerp(-0.4, 0.35, k), THREE.MathUtils.lerp(1.78, 1.48, k), THREE.MathUtils.lerp(-2.2, -2.55, k));
        camLook.set(2.05, 0.88, -4.25);
      } else if (speaker) {
        const s = this.actors[speaker].root.position;
        if (speaker === 'player') {
          camPos.set(2.05, 1.38, -2.45);
          camLook.set(s.x, 0.95, s.z);
        } else {
          camPos.set(0.35, 1.36, s.z + 0.55);
          camLook.set(s.x, 0.95, s.z);
        }
      } else {
        camPos.set(0.18, 1.48, -2.3);
        camLook.set(2.05, 0.92, -4.25);
      }
      return;
    }

    if (this.mode === 'post_select') {
      this.t += safeDt;
      this.walkPhase += safeDt * 8.2;
      const st = postSelectStateAt(this.t);
      const opp = this.actors[this.selected];
      const player = this.actors.player;
      const [oppSeatX, oppSeatZ] = SOFA_SEATS[this.selected];

      this.hooks.setDrawerOpen?.(st.drawerOpen);
      this.hooks.setDrawerRacketsVisible?.(st.drawerHasPlayerRacket, st.drawerHasOppRacket);

      // Diğer 2 rakip koltukta izleyici olarak kalır
      (['can', 'deniz', 'kerem'] as const).forEach((id, i) => {
        if (id === this.selected) return;
        const a = this.actors[id];
        a.root.position.set(SOFA_SEATS[id][0], 0, SOFA_SEATS[id][1]);
        a.root.rotation.set(0, -Math.PI / 2, 0);
        a.setRacketVisible(false);
        const g = this.gestureScratch[id];
        g.speaking = false;
        g.mood = 'neutral';
        g.lineProgress = 0;
        g.listenerAttention = 0.25;
        g.dt = safeDt;
        a.setPoseSeated(now + i * 0.7, i, g);
        a.setTalking(false, 0);
      });

      if (st.phase === 'INTRO_STAND_AND_WALK') {
        const p = st.localProgress;
        if (p < 0.34) {
          // Kalkma ve sandalyeyi geriye itme
          const s = p / 0.34;
          opp.root.position.set(oppSeatX, 0, oppSeatZ);
          opp.root.rotation.set(0, -Math.PI / 2, 0);
          opp.setPoseStandUp(s);
          player.root.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
          player.root.rotation.set(0, PLAYER_CHAIR_YAW, 0);
          player.setPoseStandUp(s);
          this.hooks.accentChairGroup?.position.set(
            THREE.MathUtils.lerp(PLAYER_CHAIR_POS[0], PLAYER_CHAIR_PUSHED_POS[0], s),
            0,
            THREE.MathUtils.lerp(PLAYER_CHAIR_POS[1], PLAYER_CHAIR_PUSHED_POS[1], s),
          );
        } else {
          // Komodine doğru yürüme (ön-hesaplı spline yollarıyla zero-GC)
          const w = THREE.MathUtils.clamp((p - 0.34) / 0.66, 0, 1);
          OPP_WALK_CURVES[this.selected].getPoint(w, this.tmpPt);
          OPP_WALK_CURVES[this.selected].getTangent(w, this.tmpTan);
          opp.root.position.copy(this.tmpPt);
          opp.root.rotation.set(0, Math.atan2(this.tmpTan.x, this.tmpTan.z), 0);
          opp.setPoseWalk(this.walkPhase, 0.9);

          PLAYER_WALK_CURVE.getPoint(w, this.tmpPt);
          PLAYER_WALK_CURVE.getTangent(w, this.tmpTan);
          player.root.position.copy(this.tmpPt);
          player.root.rotation.set(0, Math.atan2(this.tmpTan.x, this.tmpTan.z), 0);
          player.setPoseWalk(this.walkPhase + 1.1, 0.9);
        }
        this.tmpCamTarget.set(0.95, 1.72, -0.55);
        this.tmpLookTarget.set(2.85, 0.98, -2.0);
        camPos.lerp(this.tmpCamTarget, Math.min(1, safeDt * 3.5));
        camLook.lerp(this.tmpLookTarget, Math.min(1, safeDt * 3.5));
      } else if (st.phase === 'INTRO_DRAWER_GRAB') {
        const p = st.localProgress;
        if (!this.drawerOpenPlayed && p >= 0.04) {
          this.drawerOpenPlayed = true;
          this.audioCues.onDrawerOpen?.();
        }
        if (!this.drawerClosePlayed && p >= 0.72) {
          this.drawerClosePlayed = true;
          this.audioCues.onDrawerClose?.();
        }

        opp.root.position.set(DRAWER_OPP_POS[0], 0, DRAWER_OPP_POS[1]);
        opp.root.rotation.set(0, Math.PI / 2, 0);
        opp.setPoseReach(p, now);
        opp.setRacketVisible(!st.drawerHasOppRacket);

        player.root.position.set(DRAWER_PLAYER_POS[0], 0, DRAWER_PLAYER_POS[1]);
        player.root.rotation.set(0, Math.PI / 2, 0);
        player.setPoseReach(Math.max(0, p - 0.12), now + 0.5);
        player.setRacketVisible(!st.drawerHasPlayerRacket);

        this.tmpCamTarget.set(1.55, 1.56, -0.45);
        this.tmpLookTarget.set(3.65, 0.72, -1.45);
        camPos.lerp(this.tmpCamTarget, Math.min(1, safeDt * 4.5));
        camLook.lerp(this.tmpLookTarget, Math.min(1, safeDt * 4.5));
      } else if (st.phase === 'INTRO_MOVE_TO_TABLE') {
        const p = st.localProgress;
        const s = THREE.MathUtils.smoothstep(p, 0, 1);

        opp.root.position.set(
          THREE.MathUtils.lerp(DRAWER_OPP_POS[0], TABLE_OPP_POS[0], s),
          0,
          THREE.MathUtils.lerp(DRAWER_OPP_POS[1], TABLE_OPP_POS[1], s),
        );
        opp.root.rotation.set(0, s < 0.85 ? Math.atan2(TABLE_OPP_POS[0] - DRAWER_OPP_POS[0], TABLE_OPP_POS[1] - DRAWER_OPP_POS[1]) : 0, 0);
        opp.setRacketVisible(true);
        if (s < 0.9) opp.setPoseWalk(this.walkPhase, 0.95);
        else opp.setPoseIdle(now, true);

        player.root.position.set(
          THREE.MathUtils.lerp(DRAWER_PLAYER_POS[0], TABLE_PLAYER_POS[0], s),
          0,
          THREE.MathUtils.lerp(DRAWER_PLAYER_POS[1], TABLE_PLAYER_POS[1], s),
        );
        player.root.rotation.set(0, s < 0.85 ? Math.atan2(TABLE_PLAYER_POS[0] - DRAWER_PLAYER_POS[0], TABLE_PLAYER_POS[1] - DRAWER_PLAYER_POS[1]) : Math.PI, 0);
        player.setRacketVisible(true);
        if (s < 0.9) player.setPoseWalk(this.walkPhase + 0.8, 0.95);
        else player.setPoseIdle(now, true);

        // Kesme olmadan yumuşak spline kamera geçişi
        TABLE_CAM_CURVE.getPoint(s, camPos);
        TABLE_LOOK_CURVE.getPoint(s, camLook);
      } else {
        this.endIntro();
        this.audioCues.onPostSelectDone?.();
      }
      return;
    }

    // OPPONENT_SELECT: 3 rakip 3'lü koltukta oturur, seçili rakip kısa onay/davet jesti verir
    (['can', 'deniz', 'kerem'] as const).forEach((id, i) => {
      const a = this.actors[id];
      a.root.position.set(SOFA_SEATS[id][0], 0, SOFA_SEATS[id][1]);
      a.root.rotation.set(0, -Math.PI / 2, 0);
      a.setRacketVisible(false);
      a.setLookTarget(0.2, 1.25, -3.5, Math.min(1, safeDt * 5));

      const g = this.gestureScratch[id];
      const ack = id === this.selected && this.readyTime > 0;
      g.speaking = ack;
      g.mood = ack ? 'agree' : 'neutral';
      g.lineProgress = ack ? THREE.MathUtils.clamp(1 - this.readyTime / 0.7, 0.05, 0.95) : 0;
      g.listenerAttention = id === this.selected ? 0.5 : 0.15;
      g.dt = safeDt;

      a.setPoseSeated(now + i * 0.9, i, g);
      a.setIdleProp?.('none', 0);
      if (a.updateFace) {
        a.updateFace({ dt: safeDt, time: now, speaking: false, mood: ack ? 'agree' : 'neutral' });
      } else {
        a.setTalking(false, 0);
      }
    });
    const p = this.actors.player;
    p.root.position.set(PLAYER_CHAIR_POS[0], 0, PLAYER_CHAIR_POS[1]);
    p.root.rotation.set(0, PLAYER_CHAIR_YAW, 0);
    p.setRacketVisible(false);
    const pg = this.gestureScratch.player;
    pg.speaking = false;
    pg.mood = 'neutral';
    pg.lineProgress = 0;
    pg.listenerAttention = 0.2;
    pg.dt = safeDt;
    p.setPoseSeated(now + 1.4, 3, pg);
    p.setIdleProp?.('none', 0);
    p.updateFace?.({ dt: safeDt, time: now, speaking: false, mood: 'neutral' });

    const selZ = SOFA_SEATS[this.selected][1];
    camPos.set(0.15, 1.48, selZ + 1.35);
    camLook.set(2.15, 0.94, selZ);
  }

  public poseSeatedLounge(dt: number, now: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    (['can', 'deniz', 'kerem'] as const).forEach((id, i) => {
      const a = this.actors[id];
      a.root.visible = true;
      a.root.position.set(SOFA_SEATS[id][0], 0, SOFA_SEATS[id][1]);
      a.root.rotation.set(0, -Math.PI / 2, 0);
      a.setRacketVisible(false);
      a.setLookTarget(0.8, 1.45, -2.5, Math.min(1, safeDt * 3));
      const g = this.gestureScratch[id];
      g.speaking = false;
      g.mood = 'neutral';
      g.lineProgress = 0;
      g.listenerAttention = 0.2;
      g.dt = safeDt;
      a.setPoseSeated(now + i * 0.9, i, g);
      // Subtle occasional tea sip during long sofa idle
      const sipCycle = (now + i * 6.5) % 20;
      if (sipCycle >= 14 && sipCycle <= 17.5) {
        a.setIdleProp?.('tea', (sipCycle - 14) / 3.5);
      } else {
        a.setIdleProp?.('none', 0);
      }
      if (a.updateFace) {
        a.updateFace({ dt: safeDt, time: now, speaking: false, mood: 'neutral' });
      } else {
        a.setTalking(false, 0);
      }
    });
    this.actors.player.root.visible = false;
  }

  public setStagePlayerVisible(visible: boolean): void {
    this.actors.player.root.visible = visible;
  }

  dispose() {
    (Object.keys(this.actors) as Id[]).forEach((id) => {
      this.actors[id].dispose();
    });
    this.group.removeFromParent();
  }
}
