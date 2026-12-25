import * as THREE from 'three';
import type { RoomLightingTheme } from './types';

export type WeatherMode = 'auto' | 'clear' | 'rain' | 'sunset' | 'night';

export interface WeatherLightingMapping {
  theme: RoomLightingTheme;
  raining: boolean;
  windowTint: number;
  label: string;
}

export function resolveWeatherFromClock(
  mode: WeatherMode,
  date: Date = new Date(),
): WeatherLightingMapping {
  if (mode === 'clear') {
    return { theme: 'afternoon', raining: false, windowTint: 0xfff8ea, label: 'Açık Gün' };
  }
  if (mode === 'rain') {
    return { theme: 'afternoon', raining: true, windowTint: 0x8ea4bc, label: 'Yağmurlu' };
  }
  if (mode === 'sunset') {
    return { theme: 'sunset', raining: false, windowTint: 0xffb27a, label: 'Gün Batımı' };
  }
  if (mode === 'night') {
    return { theme: 'night', raining: false, windowTint: 0x1a2844, label: 'Gece' };
  }
  // Auto based on local hour
  const h = date.getHours();
  if (h >= 7 && h < 17) {
    return { theme: 'afternoon', raining: false, windowTint: 0xfff8ea, label: 'Gündüz (Oto)' };
  }
  if (h >= 17 && h < 20) {
    return { theme: 'sunset', raining: false, windowTint: 0xffb27a, label: 'Gün Batımı (Oto)' };
  }
  return { theme: 'night', raining: false, windowTint: 0x1a2844, label: 'Gece (Oto)' };
}

const RAIN_COUNT = 220;

/** Zero-GC pooled rain particle curtain outside the living room left window. */
export class WindowWeatherFX {
  readonly points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private mat: THREE.PointsMaterial;
  private positions: Float32Array;
  private speeds: Float32Array;
  private active = false;

  constructor(windowX = -4.65) {
    this.positions = new Float32Array(RAIN_COUNT * 3);
    this.speeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.positions[i * 3] = windowX - (Math.random() * 0.45);
      this.positions[i * 3 + 1] = Math.random() * 4.2 + 0.2;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;
      this.speeds[i] = 4.2 + Math.random() * 2.4;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xcbe4ff,
      size: 0.045,
      transparent: true,
      opacity: 0.65,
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
      pos[idx + 2] -= 0.45 * dt;
      if (pos[idx + 1] < 0.15) {
        pos[idx + 1] = 4.25;
        pos[idx + 2] = (Math.random() - 0.5) * 9.0;
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
