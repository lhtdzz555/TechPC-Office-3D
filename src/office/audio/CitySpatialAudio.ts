import React from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

/**
 * Pure Web Audio API 3D Spatial Soundscape Controller.
 * Strictly muted until the user clicks the Sound button (`soundEnabled === true`).
 * Automatically attenuates street/traffic noise when the camera enters the TechPC building,
 * while boosting subtle interior keyboard/PC/footstep ambience and distance-attenuated door chimes.
 */
class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private officeGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private birdTimer = 0;
  private typingTimer = 0;

  public ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Create shared white/pink noise buffer (2 seconds looped)
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
    }

    const makeLoopLayer = (filterType: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
      return gain;
    };

    // Street traffic rumble + tire hiss
    this.trafficGain = makeLoopLayer('lowpass', 210, 0.8);
    // Gentle city wind
    this.windGain = makeLoopLayer('bandpass', 440, 1.4);
    // Rain shower patter
    this.rainGain = makeLoopLayer('bandpass', 1450, 0.7);
    // Interior PC cooling fan & air-conditioning hum
    this.officeGain = makeLoopLayer('lowpass', 320, 1.1);
  }

  public suspend() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public updateFrame(
    dt: number,
    params: {
      enabled: boolean;
      volume: number;
      camX: number;
      camY: number;
      camZ: number;
      isRaining: boolean;
      isHeavyRain: boolean;
      isDaytime: boolean;
      vehicleRatio: number;
    },
  ) {
    if (!params.enabled) {
      this.suspend();
      return;
    }
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || !this.trafficGain || !this.rainGain || !this.officeGain || !this.windGain) {
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(params.volume * 0.55, now, 0.1);

    const insideBuilding =
      Math.abs(params.camX) < 22.5 &&
      params.camZ > -14.5 &&
      params.camZ < 14.5 &&
      params.camY < 15.0;

    const distToStreet = Math.max(4, Math.hypot(params.camZ - 33.5, Math.max(0, params.camY - 2)));
    const streetAttenuation = Math.min(1, 14 / distToStreet) * (insideBuilding ? 0.22 : 1.0);

    this.trafficGain.gain.setTargetAtTime(
      streetAttenuation * (0.18 + params.vehicleRatio * 0.28),
      now,
      0.15,
    );
    this.windGain.gain.setTargetAtTime(insideBuilding ? 0.02 : 0.09, now, 0.2);
    this.rainGain.gain.setTargetAtTime(
      params.isRaining
        ? (params.isHeavyRain ? 0.34 : 0.18) * (insideBuilding ? 0.28 : 1.0)
        : 0,
      now,
      0.2,
    );
    this.officeGain.gain.setTargetAtTime(insideBuilding ? 0.14 : 0.02, now, 0.2);

    // Subtle procedural birdsong outdoors in daytime sunny weather
    if (!insideBuilding && params.isDaytime && !params.isRaining) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 3.8 + Math.random() * 5.5;
        this.triggerChirp(1850 + Math.random() * 550, 0.035);
      }
    }

    // Subtle mechanical keyboard / mouse click & soft office ping when inside TechPC
    if (insideBuilding) {
      this.typingTimer -= dt;
      if (this.typingTimer <= 0) {
        this.typingTimer = 0.22 + Math.random() * 0.65;
        this.triggerClick(0.018);
      }
    }
  }

  public playDoorChime(camX: number, camY: number, camZ: number) {
    if (!this.ctx || !this.masterGain || this.masterGain.gain.value <= 0.005) return;
    const dist = Math.hypot(camX, camY - 1.5, camZ - 14.0);
    const atten = Math.min(1, 12 / Math.max(3, dist));
    if (atten < 0.08) return;

    const now = this.ctx.currentTime;
    const notes = [659.25, 880.0]; // E5 -> A5 welcoming chime
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      g.gain.setValueAtTime(0.06 * atten, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.14 + 0.45);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.48);
    });
  }

  public playOrderPaidChime(volume = 0.55) {
    if (typeof window === 'undefined') return;
    try {
      this.ensureStarted();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [
        { freq: 880.0, t: 0.0, dur: 0.22 },   // A5
        { freq: 1174.66, t: 0.09, dur: 0.26 }, // D6
        { freq: 1760.0, t: 0.18, dur: 0.55 },  // A6 sparkling "ting!"
      ];
      notes.forEach(({ freq, t, dur }) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + t);
        g.gain.setValueAtTime(Math.max(0.04, volume * 0.14), now + t);
        g.gain.exponentialRampToValueAtTime(0.0008, now + t + dur);
        osc.connect(g);
        g.connect(this.ctx!.destination);
        osc.start(now + t);
        osc.stop(now + t + dur + 0.04);
      });
    } catch {
      // Ignore autoplay restriction gracefully
    }
  }

  private triggerChirp(freq: number, gainVal: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.28, now + 0.09);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private triggerClick(gainVal: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1100 + Math.random() * 450, now);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }
}

export const globalSpatialAudio = new SpatialAudioEngine();

export function CitySpatialAudioController() {
  const soundEnabled = useOffice3DStore((s) => s.soundEnabled);
  const soundVolume = useOffice3DStore((s) => s.soundVolume);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const activeVehicles = useOffice3DStore((s) => s.cityStats.activeVehicles);
  const { camera } = useThree();

  useFrame((_, delta) => {
    const isRaining = weatherEnabled && (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN');
    const isDaytime = timeOfDay !== 'EVENING' && timeOfDay !== 'NIGHT';
    globalSpatialAudio.updateFrame(Math.min(delta, 0.05), {
      enabled: soundEnabled,
      volume: soundVolume,
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      isRaining,
      isHeavyRain: weather === 'HEAVY_RAIN',
      isDaytime,
      vehicleRatio: Math.min(1, activeVehicles / 20),
    });
  });

  React.useEffect(() => () => globalSpatialAudio.suspend(), []);

  return null;
}
