import * as THREE from 'three';
import { createArticulatedCharacter, opponentToCharacterData, type ArticulatedCharacter } from './characterBuilder';
import { OPPONENTS } from './data';
import type { CharacterData } from './types';

export type CutscenePhase = 'intro_establishing' | 'intro_dialogue' | 'intro_transition' | 'opponent_select';
export const INTRO_LINES = [
  { who: 'deniz', name: 'Deniz', text: 'Bugün bütün gün boş oturduk, bir şeyler mi yapsak?' },
  { who: 'kerem', name: 'Kerem', text: 'Hava da tatsız zaten, dışarı çıkasım yok.' },
  { who: 'can', name: 'Can', text: 'O zaman ne bekliyoruz, gelin masa tenisi yapalım!' },
  { who: 'player', name: 'Sen', text: 'Olur, raketleri alın bakalım.' },
];
const DIALOGUE_AT = 5, LINE = 2.9, TRANSITION_AT = DIALOGUE_AT + LINE * 4;
export const INTRO_END = TRANSITION_AT + 4.5; // 21.1 sn

export function introStateAt(t: number): { phase: CutscenePhase; line: number } {
  if (t >= INTRO_END) return { phase: 'opponent_select', line: -1 };
  if (t >= TRANSITION_AT) return { phase: 'intro_transition', line: -1 };
  if (t < DIALOGUE_AT) return { phase: 'intro_establishing', line: -1 };
  return { phase: 'intro_dialogue', line: Math.floor((t - DIALOGUE_AT) / LINE) };
}

type Id = 'can' | 'deniz' | 'kerem' | 'player';
const CHAT: Record<Id, [number, number]> = { can: [-1.15, -0.7], deniz: [0, -1.85], kerem: [1.15, -0.7], player: [-1.15, 0.7] };
const SELECT: Record<Id, [number, number]> = { can: [-0.95, -1.9], deniz: [0, -1.95], kerem: [0.95, -1.9], player: [-1.3, 0.3] };

export class CutsceneStage {
  readonly group = new THREE.Group();
  private actors = {} as Record<Id, ArticulatedCharacter>;
  private t = -1; // <0: intro oynamıyor
  private selected: Id = 'deniz';
  private readyTime = 0;

  constructor(textures: Parameters<typeof createArticulatedCharacter>[0], player: CharacterData) {
    const add = (id: Id, data: CharacterData) => {
      const actor = createArticulatedCharacter(textures, data);
      actor.root.position.set(SELECT[id][0], 0, SELECT[id][1]);
      // 4 karakterde gölge yükünü sınırla
      actor.root.traverse((o) => { o.castShadow = false; });
      this.actors[id] = actor;
      this.group.add(actor.root);
    };
    OPPONENTS.forEach((o) => add(o.id as Id, opponentToCharacterData(o)));
    add('player', player);
  }

  setPlayer(data: CharacterData) { this.actors.player.applyAppearance(data); }
  select(id: Id) { if (id !== this.selected) { this.selected = id; this.readyTime = 0.7; } }
  prepareIntro() {
    this.t = -2;
    (Object.keys(CHAT) as Id[]).forEach((id, i) => {
      const a = this.actors[id];
      const [x, z] = CHAT[id];
      a.root.position.set(x, 0, z);
      a.root.rotation.set(0, Math.atan2(-x, -z), 0);
      a.setPoseIdle(i * 1.7, id !== 'player');
      a.setTalking(false, 0);
    });
  }
  startIntro() {
    this.prepareIntro();
    this.t = 0;
  }
  endIntro() { this.t = -1; }

  update(dt: number, now: number, camPos: THREE.Vector3, camLook: THREE.Vector3) {
    if (this.t >= 0) this.t += dt;
    const { phase, line } =
      this.t === -2
        ? { phase: 'intro_establishing' as CutscenePhase, line: -1 }
        : this.t < 0
          ? introStateAt(INTRO_END)
          : introStateAt(this.t);
    const speaker = line >= 0 ? (INTRO_LINES[line].who as Id) : null;
    const chatting = phase === 'intro_establishing' || phase === 'intro_dialogue';
    this.readyTime = Math.max(0, this.readyTime - dt);

    (Object.keys(this.actors) as Id[]).forEach((id, i) => {
      const a = this.actors[id];
      const p = a.root.position;
      const [x, z] = (chatting ? CHAT : SELECT)[id];
      p.x = THREE.MathUtils.damp(p.x, x, 1.6, dt);
      p.z = THREE.MathUtils.damp(p.z, z, 1.6, dt);
      a.root.rotation.y = THREE.MathUtils.damp(a.root.rotation.y, chatting ? Math.atan2(-p.x, -p.z) : 0, 4, dt);
      const look = speaker && speaker !== id ? this.actors[speaker].root.position : null;
      a.setLookTarget(look?.x ?? 0, 1.45, look?.z ?? (chatting ? 0 : 2.5), Math.min(1, dt * 5));
      if (id === this.selected && this.readyTime > 0 && phase === 'opponent_select') {
        a.setPoseSwing(Math.sin((1 - this.readyTime / 0.7) * Math.PI) * 0.4, true);
      } else {
        a.setPoseIdle(now + i * 1.7, id !== 'player');
      }
      a.setTalking(id === speaker, now);
    });

    if (speaker) {
      const s = this.actors[speaker].root.position;
      const len = Math.hypot(s.x, s.z) || 1;
      camPos.set(s.x - (s.x / len) * 1.7 + 0.15, 1.55, s.z - (s.z / len) * 1.7 + 0.25);
      camLook.set(s.x, 1.3, s.z);
    } else if (phase === 'intro_establishing') {
      const elapsed = Math.max(0, this.t);
      const k = THREE.MathUtils.smoothstep(elapsed / DIALOGUE_AT, 0, 1);
      camPos.set(2.4 - 1.8 * k, 2.3 - 0.6 * k, 3.1 - 0.6 * k);
      camLook.set(0, 0.95, -0.7);
    } else if (phase === 'intro_transition') {
      camPos.set(Math.sin(((this.t - TRANSITION_AT) / 4.5) * Math.PI) * 1.2, 1.6, 2.7);
      camLook.set(0, 1, -1.2);
    } else {
      const x = SELECT[this.selected][0];
      camPos.set(x * 0.55, 1.5, 2.2);
      camLook.set(x * 0.7, 1, -1.7);
    }
  }

  dispose() {
    (Object.keys(this.actors) as Id[]).forEach((id) => {
      this.actors[id].dispose();
    });
    this.group.removeFromParent();
  }
}
