import * as THREE from 'three';
import type { BosphorusMood } from './bosphorusView';
import type { RoomLightingTheme } from './types';

export type WeatherMode = 'auto' | 'dawn' | 'clear' | 'rain' | 'sunset' | 'night';

export interface WeatherLightingMapping {
  theme: RoomLightingTheme;
  mood: BosphorusMood;
  raining: boolean;
  windowTint: number;
  label: string;
}

export function resolveWeatherFromClock(
  mode: WeatherMode,
  date: Date = new Date(),
): WeatherLightingMapping {
  if (mode === 'dawn') {
    return { theme: 'sunset', mood: 'dawn', raining: false, windowTint: 0xffc79c, label: 'Şafak' };
  }
  if (mode === 'clear') {
    return { theme: 'afternoon', mood: 'afternoon', raining: false, windowTint: 0xfff8ea, label: 'Açık Gün' };
  }
  if (mode === 'rain') {
    return { theme: 'afternoon', mood: 'afternoon', raining: true, windowTint: 0x8ea4bc, label: 'Yağmurlu' };
  }
  if (mode === 'sunset') {
    return { theme: 'sunset', mood: 'sunset', raining: false, windowTint: 0xffb27a, label: 'Gün Batımı' };
  }
  if (mode === 'night') {
    return { theme: 'night', mood: 'night', raining: false, windowTint: 0x1a2844, label: 'Gece' };
  }
  // Auto based on local hour
  const h = date.getHours();
  if (h >= 5 && h < 7) {
    return { theme: 'sunset', mood: 'dawn', raining: false, windowTint: 0xffc79c, label: 'Şafak (Oto)' };
  }
  if (h >= 7 && h < 17) {
    return { theme: 'afternoon', mood: 'afternoon', raining: false, windowTint: 0xfff8ea, label: 'Gündüz (Oto)' };
  }
  if (h >= 17 && h < 20) {
    return { theme: 'sunset', mood: 'sunset', raining: false, windowTint: 0xffb27a, label: 'Gün Batımı (Oto)' };
  }
  return { theme: 'night', mood: 'night', raining: false, windowTint: 0x1a2844, label: 'Gece (Oto)' };
}

const RAIN_COUNT = 300;
const LEFT_RAIN_COUNT = 165;

/** Zero-GC pooled rain particle curtain outside the living room left & back panoramic glass. */
export class WindowWeatherFX {
  readonly points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private mat: THREE.PointsMaterial;
  private positions: Float32Array;
  private speeds: Float32Array;
  private active = false;
  private windowX: number;

  constructor(windowX = -4.55) {
    this.windowX = windowX;
    this.positions = new Float32Array(RAIN_COUNT * 3);
    this.speeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      if (i < LEFT_RAIN_COUNT) {
        this.positions[i * 3] = windowX - Math.random() * 0.45;
        this.positions[i * 3 + 1] = Math.random() * 4.2 + 0.2;
        this.positions[i * 3 + 2] = -5.8 + Math.random() * 10.2;
      } else {
        this.positions[i * 3] = -4.2 + Math.random() * 8.4;
        this.positions[i * 3 + 1] = Math.random() * 4.2 + 0.2;
        this.positions[i * 3 + 2] = -6.05 - Math.random() * 0.45;
      }
      this.speeds[i] = 4.2 + Math.random() * 2.4;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xcbe4ff,
      size: 0.042,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.visible = false;
  }

  public setRaining(enabled: boolean): void {
    this.active = enabled;
    this.points.visible = enabled;
  }

  public update(dt: number): void {
    if (!this.active) return;
    const pos = this.positions;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const idx = i * 3;
      pos[idx + 1] -= this.speeds[i] * dt;
      pos[idx + 2] -= 0.38 * dt;
      if (pos[idx + 1] < 0.05) {
        pos[idx + 1] = 4.25;
        if (i < LEFT_RAIN_COUNT) {
          pos[idx] = this.windowX - Math.random() * 0.45;
          pos[idx + 2] = -5.8 + Math.random() * 10.2;
        } else {
          pos[idx] = -4.2 + Math.random() * 8.4;
          pos[idx + 2] = -6.05 - Math.random() * 0.45;
        }
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
