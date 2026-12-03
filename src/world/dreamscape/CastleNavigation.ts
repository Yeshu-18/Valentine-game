import * as THREE from 'three';
import {
  AuroraDialogueLine,
  CASTLE_ENTRANCE_DIALOGUE,
} from '../cinematics/auroraDialogueData';
import { getTerrainHeight } from '../terrainMath';

export const CASTLE_ORIGIN_X = 88.0;
export const CASTLE_ORIGIN_Z = 18.0;

export interface CastleFloorDef {
  id: number;
  name: string;
  shortName: string;
  keyLabel: string;
  elevOffset: number;
}

export const CASTLE_FLOOR_DEFS: ReadonlyArray<CastleFloorDef> = [
  { id: -1, name: 'Royal Aquarium Exhibit & Secret Vault', shortName: 'Aquarium Exhibit', keyLabel: '0', elevOffset: -4.5 },
  { id: 1, name: 'Grand Entrance Hall & Crystal Fountain', shortName: 'Grand Hall', keyLabel: '1', elevOffset: 0.25 },
  { id: 2, name: 'Mezzanine & Haute Couture Gallery', shortName: 'Fashion Overlook', keyLabel: '2', elevOffset: 5.25 },
  { id: 3, name: 'Heart & Play Wing · Gallery, Ice Palace & Puppy Sanctuary', shortName: 'Heart & Play Wing', keyLabel: '3', elevOffset: 10.25 },
  { id: 4, name: 'Rooftop Panoramic Observatory', shortName: 'Rooftop Terrace', keyLabel: '4', elevOffset: 15.25 },
];

export interface StairBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CastleStaircaseConfig {
  id: 'f1_to_f2_west' | 'f1_to_f2_east' | 'f2_to_f3_east' | 'f3_to_f4_west' | 'f1_to_basement';
  label: string;
  fromFloorId: number;
  toFloorId: number;
  startX: number;
  startZ: number;
  startY: number;
  endX: number;
  endZ: number;
  endY: number;
  stepCount: number;
  stepWidth: number;
  stepDepth: number;
  stepHeight: number;
  stairWidth: number;
  railInnerX: number;
  railOuterX: number;
  openingBounds: StairBounds2D;
  bottomLandingBounds: StairBounds2D;
  topLandingBounds: StairBounds2D;
  hasLoveRibbon: boolean;
}

/**
 * Single Source of Truth for every staircase in the Dream Castle.
 * Drives visual step meshes, landings, floor slab cutouts, Love Ribbon curves,
 * simplified side-rail collision, and continuous surface height navigation.
 */
export const CASTLE_STAIRCASE_CONFIGS: readonly CastleStaircaseConfig[] = [
  {
    id: 'f1_to_f2_west',
    label: 'Floor 1 -> Floor 2 West Grand Staircase',
    fromFloorId: 1,
    toFloorId: 2,
    startX: -6.9,
    startZ: -6.0,
    startY: 0.25,
    endX: -6.9,
    endZ: 6.0,
    endY: 5.25,
    stepCount: 18,
    stepWidth: 3.4,
    stepDepth: 12.0 / 18,
    stepHeight: 5.0 / 18,
    stairWidth: 3.4,
    railOuterX: -8.35,
    railInnerX: -5.45,
    openingBounds: { minX: -8.6, maxX: -5.2, minZ: -6.0, maxZ: 6.0 },
    bottomLandingBounds: { minX: -8.6, maxX: -5.2, minZ: -8.2, maxZ: -6.0 },
    topLandingBounds: { minX: -8.6, maxX: -5.2, minZ: 6.0, maxZ: 8.4 },
    hasLoveRibbon: true,
  },
  {
    id: 'f1_to_f2_east',
    label: 'Floor 1 -> Floor 2 East Grand Staircase',
    fromFloorId: 1,
    toFloorId: 2,
    startX: 6.9,
    startZ: -6.0,
    startY: 0.25,
    endX: 6.9,
    endZ: 6.0,
    endY: 5.25,
    stepCount: 18,
    stepWidth: 3.4,
    stepDepth: 12.0 / 18,
    stepHeight: 5.0 / 18,
    stairWidth: 3.4,
    railInnerX: 5.45,
    railOuterX: 8.35,
    openingBounds: { minX: 5.2, maxX: 8.6, minZ: -6.0, maxZ: 6.0 },
    bottomLandingBounds: { minX: 5.2, maxX: 8.6, minZ: -8.2, maxZ: -6.0 },
    topLandingBounds: { minX: 5.2, maxX: 8.6, minZ: 6.0, maxZ: 8.4 },
    hasLoveRibbon: true,
  },
  {
    id: 'f2_to_f3_east',
    label: 'Floor 2 -> Floor 3 East Gallery Staircase',
    fromFloorId: 2,
    toFloorId: 3,
    startX: 7.5,
    startZ: 8.5,
    startY: 5.25,
    endX: 7.5,
    endZ: 13.8,
    endY: 10.25,
    stepCount: 14,
    stepWidth: 3.4,
    stepDepth: 5.3 / 14,
    stepHeight: 5.0 / 14,
    stairWidth: 3.4,
    railInnerX: 6.0,
    railOuterX: 9.0,
    openingBounds: { minX: 5.8, maxX: 9.2, minZ: 8.5, maxZ: 13.8 },
    bottomLandingBounds: { minX: 5.2, maxX: 9.2, minZ: 6.0, maxZ: 8.5 },
    topLandingBounds: { minX: 5.8, maxX: 9.2, minZ: 13.8, maxZ: 15.5 },
    hasLoveRibbon: true,
  },
  {
    id: 'f3_to_f4_west',
    label: 'Floor 3 -> Floor 4 West Gallery Staircase',
    fromFloorId: 3,
    toFloorId: 4,
    startX: -7.5,
    startZ: 6.5,
    startY: 10.25,
    endX: -7.5,
    endZ: 13.0,
    endY: 15.25,
    stepCount: 14,
    stepWidth: 3.4,
    stepDepth: 6.5 / 14,
    stepHeight: 5.0 / 14,
    stairWidth: 3.4,
    railOuterX: -9.0,
    railInnerX: -6.0,
    openingBounds: { minX: -9.2, maxX: -5.8, minZ: 6.5, maxZ: 13.0 },
    bottomLandingBounds: { minX: -9.2, maxX: -5.8, minZ: 4.8, maxZ: 6.5 },
    topLandingBounds: { minX: -9.2, maxX: -5.8, minZ: 13.0, maxZ: 15.2 },
    hasLoveRibbon: true,
  },
  {
    id: 'f1_to_basement',
    label: 'Floor 1 -> Basement -1 Service Staircase',
    fromFloorId: 1,
    toFloorId: -1,
    startX: -3.95,
    startZ: 11.5,
    startY: 0.25,
    endX: -3.95,
    endZ: 15.2,
    endY: -4.5,
    stepCount: 16,
    stepWidth: 2.7,
    stepDepth: 3.7 / 16,
    stepHeight: -4.75 / 16,
    stairWidth: 2.7,
    railOuterX: -5.25,
    railInnerX: -2.65,
    openingBounds: { minX: -5.3, maxX: -2.6, minZ: 11.5, maxZ: 15.2 },
    bottomLandingBounds: { minX: -5.3, maxX: -2.6, minZ: 9.8, maxZ: 11.5 },
    topLandingBounds: { minX: -5.3, maxX: -2.6, minZ: 15.2, maxZ: 16.5 },
    hasLoveRibbon: false,
  },
];

// Preallocated module-scope scratch objects (Zero Per-Frame Allocations)
const _scratchLocal = { lx: 0.0, lz: 0.0 };
const _scratchCollisionPos = { lx: 0.0, lz: 0.0 };
const _scratchWorld = { wx: 0.0, wz: 0.0 };

function smoothStep01(val: number): number {
  const c = THREE.MathUtils.clamp(val, 0, 1);
  return c * c * (3.0 - 2.0 * c);
}

export class CastleNavigationController {
  public originX: number = CASTLE_ORIGIN_X;
  public originZ: number = CASTLE_ORIGIN_Z;
  public baseY: number = 10.0;

  // Elevator State
  public elevatorFloorIndex: number = 1; // 1 = Grand Hall
  public elevatorTargetFloorIndex: number = 1;
  public elevatorCabinY: number = 10.25;
  public elevatorCabinVelocity: number = 0;
  public elevatorDoorsOpenRatio: number = 1.0; // 0 = closed, 1 = fully open
  public elevatorState: 'IDLE' | 'CLOSING' | 'MOVING' | 'OPENING' = 'IDLE';
  public elevatorShaftLocalX: number = 0.0;
  public elevatorShaftLocalZ: number = 8.5;
  public elevatorCabinRadius: number = 1.85;
  public isElevatorFpvActive: boolean = false;

  // Entrance Door State
  public doorOpenRatio: number = 0.0; // 0 = closed, 1 = open
  public doorState: 'CLOSED' | 'OPENING' | 'OPEN' = 'CLOSED';
  public doorHandleAngle: number = 0.0;
  public doorProximityRange: number = 6.2;
  public doorCenterLocalX: number = 0.0;
  public doorCenterLocalZ: number = -16.0;

  // Cinematic / Camera Focus State
  public activeCameraFocus: {
    mode: 'entrance' | 'rooftop';
    target: THREE.Vector3;
    position: THREE.Vector3;
    fov?: number;
    duration: number;
    elapsed: number;
    blendAlpha: number;
    seatWorldPos?: THREE.Vector3;
    seatYaw?: number;
  } | null = null;

  public hasTriggeredEntranceReveal: boolean = false;
  public hasTriggeredRooftopReveal: boolean = false;

  // Grand Castle Entrance Awakening & Romantic Reveal State (Sections 7, 23, 24, 25)
  public primaryTreeAwake: number = 0.0;
  public secondaryTreeAwake: number = 0.0;
  public castleWindowsAwake: number = 0.0;
  public yeshwanthWalkProgress: number = 0.0;
  public yeshwanthRoseExtend: number = 0.0;
  public entranceRosePresented: boolean = false;
  public activeEntranceCaption: string | null = null;
  private entranceBeatIndex: number = 0;
  private entranceSubStage:
    | 'DIALOGUE'
    | 'FREE_INSPECT_1'
    | 'FREE_INSPECT_2'
    | 'FINAL_ZOOM_OUT' = 'DIALOGUE';
  private entranceStageTimer: number = 0.0;
  private playedPrimaryTreeChime: boolean = false;
  private playedSecondaryTreeChime: boolean = false;
  private playedWindowsChime: boolean = false;
  private playedDoorsCreak: boolean = false;
  private playedRoseMelody: boolean = false;
  private onEntranceRosePresentedCallback: ((held: boolean) => void) | null = null;

  // Fountain Ripple & Hologram Projector State
  public fountainRippleTimer: number = 0.0;
  public fountainRippleDuration: number = 7.0;
  public fountainHologramActive: boolean = false;
  public fountainHologramTimer: number = 0.0;
  public fountainHologramDuration: number = 7.0;
  public fountainHologramAlpha: number = 0.0;
  public readonly fountainHologramCaption: string =
    '"Our favorite place in the world is right beside you. ♡"';

  // Preallocated rooftop sweep waypoints & entrance pose vectors (Zero Per-Frame Allocations)
  private readonly rooftopSweepWaypoints: THREE.Vector3[];
  private readonly focusCamPos = new THREE.Vector3();
  private readonly focusTargetPos = new THREE.Vector3();
  private readonly entranceSeatWorldPos = new THREE.Vector3();

  // Audio cues
  private audioCtx: AudioContext | null = null;

  constructor() {
    this.baseY = getTerrainHeight(this.originX, this.originZ);
    this.elevatorCabinY = this.baseY + 0.25;
    this.rooftopSweepWaypoints = [
      new THREE.Vector3(this.originX - 15.5, this.baseY + 25.0, this.originZ - 15.5), // Castle Spires
      new THREE.Vector3(38.0, 12.0, 42.0), // Enchanted Garden
      new THREE.Vector3(0.0, 11.0, 0.0), // Central Plaza
      new THREE.Vector3(24.0, 14.0, -56.0), // Romantic Carnival Midway
      new THREE.Vector3(-42.0, 12.0, -68.0), // Aurora Lake
      new THREE.Vector3(0.0, 38.0, -30.0), // Starlit Sky above Heart Island
    ];
  }

  private initAudio() {
    if (!this.audioCtx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }
  }

  public playChime(freq1 = 523.25, freq2 = 659.25) {
    try {
      this.initAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq1, now);
      osc.frequency.exponentialRampToValueAtTime(freq2, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.7);
    } catch {
      // Audio fallback
    }
  }

  public playMusicBoxMelody() {
    try {
      this.initAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
      for (let idx = 0; idx < notes.length; idx++) {
        const freq = notes[idx];
        const start = now + idx * 0.16;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.15);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(start);
        osc.stop(start + 1.2);
      }
    } catch {
      // Audio fallback
    }
  }

  public playDoorCreak() {
    try {
      this.initAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      // 1. Ornate Brass Handle & Latch Unclick (0.0s - 0.08s)
      const latchOsc = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latchOsc.type = 'square';
      latchOsc.frequency.setValueAtTime(520, now);
      latchOsc.frequency.exponentialRampToValueAtTime(840, now + 0.045);
      latchGain.gain.setValueAtTime(0.001, now);
      latchGain.gain.linearRampToValueAtTime(0.045, now + 0.008);
      latchGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
      latchOsc.connect(latchGain);
      latchGain.connect(ctx.destination);
      latchOsc.start(now);
      latchOsc.stop(now + 0.085);

      // 2. Heavy Timber & Golden Hinge Creak Sweep (0.07s - 1.35s)
      const creakOsc = ctx.createOscillator();
      const creakSub = ctx.createOscillator();
      const creakFilter = ctx.createBiquadFilter();
      const creakGain = ctx.createGain();

      creakOsc.type = 'sawtooth';
      creakOsc.frequency.setValueAtTime(92, now + 0.07);
      creakOsc.frequency.linearRampToValueAtTime(198, now + 0.55);
      creakOsc.frequency.linearRampToValueAtTime(132, now + 1.15);

      creakSub.type = 'triangle';
      creakSub.frequency.setValueAtTime(54, now + 0.07);
      creakSub.frequency.linearRampToValueAtTime(76, now + 0.85);

      creakFilter.type = 'bandpass';
      creakFilter.frequency.setValueAtTime(340, now + 0.07);
      creakFilter.frequency.linearRampToValueAtTime(620, now + 0.65);
      creakFilter.Q.setValueAtTime(2.6, now + 0.07);

      creakGain.gain.setValueAtTime(0.001, now + 0.07);
      creakGain.gain.linearRampToValueAtTime(0.065, now + 0.22);
      creakGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.35);

      creakOsc.connect(creakFilter);
      creakSub.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(ctx.destination);

      creakOsc.start(now + 0.07);
      creakSub.start(now + 0.07);
      creakOsc.stop(now + 1.38);
      creakSub.stop(now + 1.38);

      // 3. Welcoming Royal Harp Glissando as the Grand Hall Reveals (0.35s - 1.45s)
      const harpNotes = [587.33, 739.99, 880.0, 1174.66];
      for (let i = 0; i < harpNotes.length; i++) {
        const start = now + 0.35 + i * 0.11;
        const hOsc = ctx.createOscillator();
        const hGain = ctx.createGain();
        hOsc.type = 'triangle';
        hOsc.frequency.setValueAtTime(harpNotes[i], start);
        hGain.gain.setValueAtTime(0.001, start);
        hGain.gain.linearRampToValueAtTime(0.038, start + 0.02);
        hGain.gain.exponentialRampToValueAtTime(0.0008, start + 0.85);
        hOsc.connect(hGain);
        hGain.connect(ctx.destination);
        hOsc.start(start);
        hOsc.stop(start + 0.9);
      }
    } catch {
      // Audio fallback
    }
  }

  public playElevatorDoorSlide(opening: boolean) {
    try {
      this.initAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      const startFreq = opening ? 220 : 360;
      const endFreq = opening ? 380 : 195;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.55);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.036, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.62);
    } catch {
      // Audio fallback
    }
  }

  public worldToLocal(wx: number, wz: number): { lx: number; lz: number } {
    _scratchLocal.lx = wx - this.originX;
    _scratchLocal.lz = wz - this.originZ;
    return _scratchLocal;
  }

  public localToWorld(lx: number, lz: number): { wx: number; wz: number } {
    _scratchWorld.wx = lx + this.originX;
    _scratchWorld.wz = lz + this.originZ;
    return _scratchWorld;
  }

  public isInsideCastleBounds(wx: number, wz: number): boolean {
    const lx = wx - this.originX;
    const lz = wz - this.originZ;
    if (Math.hypot(lx - 33.0, lz - 12.0) <= 8.5) {
      return true;
    }
    if (lx >= 15.0 && lx <= 33.0 && lz >= 9.2 && lz <= 14.8) {
      return true;
    }
    return Math.abs(lx) <= 22.0 && lz >= -22.0 && lz <= 44.5;
  }

  /**
   * Solid temporary box collision barrier across the doorway threshold while doorState === 'CLOSED'.
   * Immediately stops blocking once the player presses E and doorState transitions to 'OPENING' / 'OPEN'.
   */
  public resolveEntranceDoorBarrier(playerPos: THREE.Vector3, playerRadius = 0.42): boolean {
    if (this.doorState !== 'CLOSED') {
      return false;
    }
    if (Math.abs(playerPos.y - (this.baseY + 0.25)) > 4.2) {
      return false;
    }
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const boxMinX = -2.35;
    const boxMaxX = 2.35;
    const boxMinZ = -16.48;
    const boxMaxZ = -15.52;

    const closestX = THREE.MathUtils.clamp(lx, boxMinX, boxMaxX);
    const closestZ = THREE.MathUtils.clamp(lz, boxMinZ, boxMaxZ);
    const dx = lx - closestX;
    const dz = lz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < playerRadius * playerRadius) {
      if (lz <= this.doorCenterLocalZ) {
        playerPos.z = this.originZ + (boxMinZ - playerRadius);
      } else {
        playerPos.z = this.originZ + (boxMaxZ + playerRadius);
      }
      return true;
    }
    return false;
  }

  /**
   * Resolves circle-vs-AABB collision in castle local coordinates (lx, lz) with minimum wall thickness 0.85m - 1.2m.
   */
  private pushOutLocalBox(
    pos: { lx: number; lz: number },
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    radius: number,
  ): boolean {
    const closestX = THREE.MathUtils.clamp(pos.lx, minX, maxX);
    const closestZ = THREE.MathUtils.clamp(pos.lz, minZ, maxZ);
    const dx = pos.lx - closestX;
    const dz = pos.lz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= radius * radius) {
      return false;
    }

    if (distSq > 0.00001) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pos.lx += (dx / dist) * push;
      pos.lz += (dz / dist) * push;
      return true;
    }

    const penLeft = pos.lx - minX;
    const penRight = maxX - pos.lx;
    const penFront = pos.lz - minZ;
    const penBack = maxZ - pos.lz;
    const minPen = Math.min(penLeft, penRight, penFront, penBack);

    if (minPen === penLeft) {
      pos.lx = minX - radius;
    } else if (minPen === penRight) {
      pos.lx = maxX + radius;
    } else if (minPen === penFront) {
      pos.lz = minZ - radius;
    } else {
      pos.lz = maxZ + radius;
    }
    return true;
  }

  /**
   * Enforces solid 0.88m - 1.2m thick wall barriers across all exterior castle perimeter walls,
   * Floor 1 interior room partition walls, the central elevator shaft, and simplified staircase railings.
   * Decorative Love Ribbon meshes never interfere with player collision.
   */
  public resolveCastleWallCollisions(playerPos: THREE.Vector3, playerRadius = 0.48): void {
    if (this.isElevatorFpvActive) {
      playerPos.x = this.originX + this.elevatorShaftLocalX;
      playerPos.z = this.originZ + this.elevatorShaftLocalZ;
      return;
    }

    _scratchCollisionPos.lx = playerPos.x - this.originX;
    _scratchCollisionPos.lz = playerPos.z - this.originZ;
    const pos = _scratchCollisionPos;

    // Connected Romantic Love Walkway Bridge (lx = 15.4..26.5, lz = 10.1..13.9) & Little Dream World circular plateau (center lx = 33.0, lz = 12.0, radius = 7.95m)
    if (pos.lx > 16.5 && Math.abs(playerPos.y - (this.baseY + 5.25)) <= 2.2) {
      if (pos.lx < 26.2) {
        // On the Romantic Love Walkway bridge connecting Doll Playroom (lx = 15.4) to Little Dream World (lx = 26.2)
        const sCurveCenterZ = 12.0 + Math.sin(((pos.lx - 15.4) / 10.8) * Math.PI * 2.0) * 0.42;
        const halfWalkwayWidth = 1.65 - playerRadius;
        if (pos.lz < sCurveCenterZ - halfWalkwayWidth) {
          pos.lz = sCurveCenterZ - halfWalkwayWidth;
        } else if (pos.lz > sCurveCenterZ + halfWalkwayWidth) {
          pos.lz = sCurveCenterZ + halfWalkwayWidth;
        }
        playerPos.x = this.originX + pos.lx;
        playerPos.z = this.originZ + pos.lz;
        return;
      }
      const dwDx = pos.lx - 33.0;
      const dwDz = pos.lz - 12.0;
      const dwDist = Math.hypot(dwDx, dwDz);
      if (dwDist <= 9.5) {
        const maxR = 7.85 - playerRadius;
        // Allow seamless entry/exit on the West walkway connection (dwDx < -5.2 and |dwDz| <= 1.65)
        const isOnWestBridgeEntry = dwDx < -5.2 && Math.abs(dwDz) <= 1.65;
        if (!isOnWestBridgeEntry && dwDist > maxR && dwDist > 0.001) {
          pos.lx = 33.0 + (dwDx / dwDist) * maxR;
          pos.lz = 12.0 + (dwDz / dwDist) * maxR;
          playerPos.x = this.originX + pos.lx;
          playerPos.z = this.originZ + pos.lz;
        }
        return;
      }
    }

    if (Math.abs(pos.lx) > 19.5 || Math.abs(pos.lz) > 19.5) {
      return;
    }

    const relY = playerPos.y - this.baseY;
    const isFloor1 = Math.abs(relY - 0.25) <= 2.35;
    const isFloor2 = Math.abs(relY - 5.25) <= 2.25;
    const isFloor4 = relY >= 14.0;
    const isBasement = relY <= -1.5;

    // 1. Exterior Perimeter Walls (1.2m thickness: [-16.6, -15.4] and [15.4, 16.6])
    if (relY >= -5.2 && relY <= 14.6) {
      // Front Wall (lz = -16.0, open doorway at lx in [-2.08, +2.08] on Floor 1)
      this.pushOutLocalBox(pos, -16.6, -2.08, -16.6, -15.4, playerRadius);
      this.pushOutLocalBox(pos, 2.08, 16.6, -16.6, -15.4, playerRadius);
      if (!isFloor1 || this.doorState === 'CLOSED') {
        this.pushOutLocalBox(pos, -2.25, 2.25, -16.6, -15.4, playerRadius);
      }

      // Rear Wall (lz = +16.0, open Rear Center Garden Portal at lx in [-2.22, +2.22] on Floor 1)
      this.pushOutLocalBox(pos, -16.6, -2.22, 15.4, 16.6, playerRadius);
      this.pushOutLocalBox(pos, 2.22, 16.6, 15.4, 16.6, playerRadius);
      if (!isFloor1) {
        this.pushOutLocalBox(pos, -2.35, 2.35, 15.4, 16.6, playerRadius);
      }

      // West & East Exterior Side Walls (lx = -16.0 and lx = +16.0, 1.2m thickness;
      // on Floor 2 East wall has a 3.2m open Heart Portal at lz in [10.4, 13.6] leading to the Little Castle Romantic Walkway)
      this.pushOutLocalBox(pos, -16.6, -15.4, -16.6, 16.6, playerRadius);
      if (isFloor2) {
        this.pushOutLocalBox(pos, 15.4, 16.6, -16.6, 10.4, playerRadius);
        this.pushOutLocalBox(pos, 15.4, 16.6, 13.6, 16.6, playerRadius);
      } else {
        this.pushOutLocalBox(pos, 15.4, 16.6, -16.6, 16.6, playerRadius);
      }
    }

    // Basement Vault Inner Perimeter Retaining Walls (1.0m thickness at |lx| = 13.5, |lz| = 13.5)
    if (isBasement) {
      this.pushOutLocalBox(pos, -14.8, 14.8, -14.6, -13.6, playerRadius);
      this.pushOutLocalBox(pos, -14.8, 14.8, 13.6, 14.6, playerRadius);
      this.pushOutLocalBox(pos, -14.6, -13.6, -14.8, 14.8, playerRadius);
      this.pushOutLocalBox(pos, 13.6, 14.6, -14.8, 14.8, playerRadius);
    }

    // Rooftop Observatory Perimeter Balustrade Railings (placed at ±15.35m so North landing lz = 13.0..15.2 is wide and unobstructed)
    if (isFloor4) {
      this.pushOutLocalBox(pos, -15.8, 15.8, -15.65, -15.1, playerRadius);
      this.pushOutLocalBox(pos, -15.8, 15.8, 15.1, 15.65, playerRadius);
      this.pushOutLocalBox(pos, -15.65, -15.1, -15.8, 15.8, playerRadius);
      this.pushOutLocalBox(pos, 15.1, 15.65, -15.8, 15.8, playerRadius);
    }

    // 2. Floor 1 Interior Room Partition Walls (0.88m thickness at lz = -7.6 and lz = +7.6, |lx| >= 9.2, 2.8m clear doorway at |lx| in [10.88, 13.68])
    if (isFloor1 && relY <= 3.6) {
      // West Wing Partitions (lz = -7.6 & +7.6, |lx| >= 9.2)
      this.pushOutLocalBox(pos, -15.6, -13.68, -8.04, -7.16, playerRadius);
      this.pushOutLocalBox(pos, -10.88, -9.2, -8.04, -7.16, playerRadius);
      this.pushOutLocalBox(pos, -15.6, -13.68, 7.16, 8.04, playerRadius);
      this.pushOutLocalBox(pos, -10.88, -9.2, 7.16, 8.04, playerRadius);

      // East Wing Partitions (lz = -7.6 & +7.6, |lx| >= 9.2)
      this.pushOutLocalBox(pos, 9.2, 10.88, -8.04, -7.16, playerRadius);
      this.pushOutLocalBox(pos, 13.68, 15.6, -8.04, -7.16, playerRadius);
      this.pushOutLocalBox(pos, 9.2, 10.88, 7.16, 8.04, playerRadius);
      this.pushOutLocalBox(pos, 13.68, 15.6, 7.16, 8.04, playerRadius);

      // Basement Service Stairwell Side Guard Walls
      this.pushOutLocalBox(pos, -5.85, -5.05, 11.8, 15.4, playerRadius);
      this.pushOutLocalBox(pos, -2.85, -2.05, 11.8, 15.4, playerRadius);
      this.pushOutLocalBox(pos, -5.85, -2.05, 14.95, 15.75, playerRadius);
    }

    // 2B. Floor 2 Enclosed Room Boundaries & Split Doorway Colliders (2.8m - 3.2m clear portal widths)
    if (isFloor2 && relY <= 8.8) {
      // West Wing Inter-Room Partitions (lz = -6.0 and lz = +6.0, 2.8m open portal at lx in [-12.2, -9.4])
      this.pushOutLocalBox(pos, -15.5, -12.2, -6.22, -5.78, playerRadius);
      this.pushOutLocalBox(pos, -9.4, -8.85, -6.22, -5.78, playerRadius);
      this.pushOutLocalBox(pos, -15.5, -12.2, 5.78, 6.22, playerRadius);
      this.pushOutLocalBox(pos, -9.4, -8.85, 5.78, 6.22, playerRadius);

      // West Wing Corridor Frontages at lx = -9.0:
      // 1) Royal Couture Atelier (lz in [-15.2, -6.0], 2.8m open portal at lz in [-11.8, -9.0])
      this.pushOutLocalBox(pos, -9.16, -8.84, -15.2, -11.8, playerRadius);
      this.pushOutLocalBox(pos, -9.16, -8.84, -9.0, -6.0, playerRadius);
      // 2) The Glam Room / Beauty Vanity (lz in [+6.0, +15.2], 2.8m open portal at lz in [+8.8, +11.6])
      this.pushOutLocalBox(pos, -9.16, -8.84, 6.0, 8.8, playerRadius);
      this.pushOutLocalBox(pos, -9.16, -8.84, 11.6, 15.2, playerRadius);

      // East Wing Creative & Couture Wing Split Doorway Colliders:
      // South-East wall at lz = -6.2 (3.0m open portal at lx in [10.4, 13.4])
      this.pushOutLocalBox(pos, 8.8, 10.4, -6.38, -5.98, playerRadius);
      this.pushOutLocalBox(pos, 13.4, 15.5, -6.38, -5.98, playerRadius);
      // Portrait Atelier west wall at lx = 8.8 (2.8m open portal at lz in [-12.0, -9.2])
      this.pushOutLocalBox(pos, 8.58, 9.02, -15.2, -12.0, playerRadius);
      this.pushOutLocalBox(pos, 8.58, 9.02, -9.2, -6.2, playerRadius);
      // North-East wall at lz = +6.2 (3.0m open portal at lx in [10.4, 13.4])
      this.pushOutLocalBox(pos, 9.2, 10.4, 5.98, 6.38, playerRadius);
      this.pushOutLocalBox(pos, 13.4, 15.5, 5.98, 6.38, playerRadius);
      // Doll Playroom west wall (lx = 9.2, lz in [6.2, 14.8], with 2.6m open archway at lz in [6.2, 8.8] directly facing the 2.5m East Landing Hub!)
      this.pushOutLocalBox(pos, 8.95, 9.42, 8.8, 14.8, playerRadius);
      // Couture & Dream Runway Showroom west facade at lx = 8.8 (3.2m grand open portal at lz in [-1.6, +1.6])
      this.pushOutLocalBox(pos, 8.58, 9.02, -5.8, -1.6, playerRadius);
      this.pushOutLocalBox(pos, 8.58, 9.02, 1.6, 5.8, playerRadius);

      // Floor 2 Inner Atrium Overlook "Love Ribbon" Safety Balustrade Colliders
      // (Open gaps at F1->F2 West/East top landings lz: [6.0, 8.5] and F2->F3 East bottom landing hub lz: [6.0, 8.5])
      this.pushOutLocalBox(pos, -5.3, 5.3, -6.15, -5.85, playerRadius);
      this.pushOutLocalBox(pos, -5.3, 5.3, 3.65, 3.98, playerRadius);
      this.pushOutLocalBox(pos, -5.35, -5.05, 3.65, 5.65, playerRadius);
      this.pushOutLocalBox(pos, 5.05, 5.35, 3.65, 5.65, playerRadius);
      this.pushOutLocalBox(pos, -8.75, -8.45, -6.0, 5.72, playerRadius);
      this.pushOutLocalBox(pos, 8.45, 8.75, -6.0, 5.72, playerRadius);
    }

    // 2C. Floor 3 Heart & Play Wing — Open Royal Promenade, Heart Gallery Colonnade, Ice Rink Barrier & Pet Salon Partitions
    const isFloor3 = Math.abs(relY - 10.25) <= 2.25;
    if (isFloor3 && relY <= 13.8) {
      // 1) Heart Gallery West Colonnade Wall at lx = +4.8 (lz in [-15.2, +7.8])
      //    - Grand Crystal Entrance Archway (3.6m wide) at lz in [-0.3, +3.3]
      //    - South Promenade Colonnade Archway (3.2m wide) at lz in [-11.1, -7.9]
      this.pushOutLocalBox(pos, 4.58, 5.02, -15.2, -11.1, playerRadius);
      this.pushOutLocalBox(pos, 4.58, 5.02, -7.9, -0.3, playerRadius);
      this.pushOutLocalBox(pos, 4.58, 5.02, 3.3, 7.8, playerRadius);

      // Heart Gallery North Colonnade Wall at lz = +7.8 (lx in [+4.8, +15.4], 2.8m open portal at lx in [+10.2, +13.0])
      this.pushOutLocalBox(pos, 4.8, 10.2, 7.58, 8.02, playerRadius);
      this.pushOutLocalBox(pos, 13.0, 15.4, 7.58, 8.02, playerRadius);

      // 2) Pet Salon Compact Luxury Suite Walls (lx in [-15.2, -9.6], lz in [+4.5, +14.8])
      //    - South Wall at lz = +4.5 with 2.6m open archway at lx in [-13.6, -11.0]
      this.pushOutLocalBox(pos, -15.4, -13.6, 4.28, 4.72, playerRadius);
      this.pushOutLocalBox(pos, -11.0, -9.5, 4.28, 4.72, playerRadius);
      //    - East Wall at lx = -9.6 separating Pet Salon from F3->F4 West Staircase (lx: -9.2..-5.8)
      this.pushOutLocalBox(pos, -9.82, -9.38, 4.5, 14.8, playerRadius);

      // 3) Ice Skating Palace Rink Perimeter Barrier (Oval rink centered at lx = -9.4, lz = -5.4, rx = 3.4m, rz = 6.2m)
      //    - Wide 2.8m East Promenade Gate at lx > -7.2, lz in [-6.8, -4.0]
      //    - Wide 2.4m South Promenade Gate at lz < -10.2, lx in [-10.6, -8.2]
      const rinkDx = pos.lx - -9.4;
      const rinkDz = pos.lz - -5.4;
      const rx = 3.4;
      const rz = 6.2;
      const normR = Math.hypot(rinkDx / rx, rinkDz / rz);
      const isEastRinkGate = rinkDx > 1.8 && pos.lz >= -6.8 && pos.lz <= -4.0;
      const isSouthRinkGate = rinkDz < -4.5 && pos.lx >= -10.6 && pos.lx <= -8.2;
      if (!isEastRinkGate && !isSouthRinkGate && normR > 0.86 && normR < 1.14) {
        const pushTargetNorm = normR < 1.0 ? 0.86 : 1.14;
        const scale = pushTargetNorm / Math.max(0.001, normR);
        pos.lx = -9.4 + rinkDx * scale;
        pos.lz = -5.4 + rinkDz * scale;
      }
    }

    // 3. Central Elevator Shaft Walls & Doorway Guard (Shaft center: lx = 0.0, lz = 8.5)
    this.pushOutLocalBox(pos, -2.25, -1.4, 6.65, 10.45, playerRadius);
    this.pushOutLocalBox(pos, 1.4, 2.25, 6.65, 10.45, playerRadius);
    this.pushOutLocalBox(pos, -2.2, 2.2, 9.65, 10.5, playerRadius);

    // Front elevator entrance (lz = 6.7): solid barrier if cabin is on another floor or doors are closed
    const isCabinAtPlayerFloor = Math.abs(playerPos.y - this.elevatorCabinY) <= 1.25;
    const isElevatorDoorWalkable = isCabinAtPlayerFloor && this.elevatorDoorsOpenRatio >= 0.65;
    if (!isElevatorDoorWalkable) {
      this.pushOutLocalBox(pos, -1.75, 1.75, 6.3, 7.15, playerRadius);
    }

    // 4. Unified Staircase Side-Rail & Upper-Floor Stairwell Opening Guardrails (driven by CASTLE_STAIRCASE_CONFIGS)
    // Never blocks bottom or top staircase entries; keeps player strictly centered on steps during climb
    for (let i = 0; i < CASTLE_STAIRCASE_CONFIGS.length; i++) {
      const sc = CASTLE_STAIRCASE_CONFIGS[i];
      if (!sc.hasLoveRibbon) continue;

      const minY = Math.min(sc.startY, sc.endY);
      const maxY = Math.max(sc.startY, sc.endY);
      const leftRailX = Math.min(sc.railInnerX, sc.railOuterX);
      const rightRailX = Math.max(sc.railInnerX, sc.railOuterX);
      const zMinGuard = sc.startZ + 0.35;
      const zMaxGuard = sc.endZ - 0.25;

      // While climbing/descending the staircase or walking beside the stairwell opening on the upper floor:
      // enforce thin side rail barriers at leftRailX and rightRailX so the player can never slip off the side of a step
      if (relY >= minY + 0.35 && relY <= maxY + 1.25) {
        this.pushOutLocalBox(pos, leftRailX - 0.24, leftRailX + 0.06, zMinGuard, zMaxGuard, playerRadius);
        this.pushOutLocalBox(pos, rightRailX - 0.06, rightRailX + 0.24, zMinGuard, zMaxGuard, playerRadius);
      }

      // On the upper destination floor (Floor 3 for f2_to_f3_east, Floor 4 for f3_to_f4_west),
      // add a protective south-end guardrail at startZ so a player walking on the upper floor
      // cannot accidentally step backward into the deep end of the stairwell opening
      if (
        (sc.id === 'f2_to_f3_east' || sc.id === 'f3_to_f4_west') &&
        relY >= maxY - 0.35 &&
        relY <= maxY + 1.5
      ) {
        this.pushOutLocalBox(
          pos,
          leftRailX - 0.15,
          rightRailX + 0.15,
          sc.startZ - 0.22,
          sc.startZ + 0.12,
          playerRadius,
        );
      }
    }

    playerPos.x = this.originX + pos.lx;
    playerPos.z = this.originZ + pos.lz;
  }

  public isNearEntranceDoors(playerPos: THREE.Vector3): boolean {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const dist = Math.hypot(lx - this.doorCenterLocalX, lz - this.doorCenterLocalZ);
    return dist <= this.doorProximityRange && Math.abs(playerPos.y - (this.baseY + 0.25)) <= 3.5;
  }

  public isWithinEntranceFramingZone(playerPos: THREE.Vector3): boolean {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const dist = Math.hypot(lx - this.doorCenterLocalX, lz - this.doorCenterLocalZ);
    return dist <= 9.8 && lz <= -14.5 && Math.abs(playerPos.y - (this.baseY + 0.25)) <= 4.0;
  }

  /**
   * Checks if player is within 2.2m of the central marble fountain basin (radius 2.9m -> center dist <= 5.1m).
   */
  public isNearFountain(playerPos: THREE.Vector3): boolean {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const dist = Math.hypot(lx, lz);
    return dist <= 5.1 && Math.abs(playerPos.y - (this.baseY + 0.25)) <= 1.8;
  }

  public triggerFountainRipple(): boolean {
    if (this.fountainHologramActive && this.fountainHologramTimer < this.fountainHologramDuration - 0.35) {
      this.fountainHologramActive = false;
      this.fountainHologramTimer = 0.0;
      this.fountainRippleTimer = 2.2;
      this.playChime(659.25, 523.25);
      return true;
    }
    this.fountainHologramActive = true;
    this.fountainHologramTimer = this.fountainHologramDuration;
    this.fountainRippleTimer = this.fountainHologramDuration;
    this.playMusicBoxMelody();
    return true;
  }

  public isFountainHologramVisible(): boolean {
    return this.fountainHologramActive || this.fountainHologramAlpha > 0.01;
  }

  public getActiveFountainCaption(): string | null {
    if (this.activeEntranceCaption) {
      return this.activeEntranceCaption;
    }
    if (this.fountainHologramActive || this.fountainHologramAlpha > 0.15) {
      return this.fountainHologramCaption;
    }
    return null;
  }

  public setEntranceRoseCallback(cb: (held: boolean) => void) {
    this.onEntranceRosePresentedCallback = cb;
  }

  public isInsideElevatorCabin(playerPos: THREE.Vector3): boolean {
    if (this.isElevatorFpvActive) return true;
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const dist = Math.hypot(lx - this.elevatorShaftLocalX, lz - this.elevatorShaftLocalZ);
    return dist <= this.elevatorCabinRadius + 0.35 && Math.abs(playerPos.y - this.elevatorCabinY) <= 1.7;
  }

  /**
   * Checks if the player is standing near the Royal Crystal Elevator entrance on any floor.
   */
  public getNearbyElevatorFloor(playerPos: THREE.Vector3): CastleFloorDef | null {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const distToShaft = Math.hypot(lx - this.elevatorShaftLocalX, lz - this.elevatorShaftLocalZ);
    if (distToShaft > 4.4) return null;

    for (let i = 0; i < CASTLE_FLOOR_DEFS.length; i++) {
      const f = CASTLE_FLOOR_DEFS[i];
      const floorY = this.baseY + f.elevOffset;
      if (Math.abs(playerPos.y - floorY) <= 1.45) {
        return f;
      }
    }
    return null;
  }

  public isNearElevatorFloorCall(playerPos: THREE.Vector3): { floor: CastleFloorDef; dist: number } | null {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;
    const distToShaft = Math.hypot(lx - this.elevatorShaftLocalX, lz - this.elevatorShaftLocalZ);
    if (distToShaft > 4.4) return null;

    const floor = this.getNearbyElevatorFloor(playerPos);
    if (!floor) return null;
    return { floor, dist: distToShaft };
  }

  /**
   * Enters the Royal Crystal Elevator in First-Person View (FPV):
   * 1. Opens elevator doors & brings cabin to the player's floor.
   * 2. Moves player to cabin center.
   * 3. Switches to FPV (eye height = cabinY + 1.55m) with full 360° look.
   */
  public enterElevatorFpv(playerPos: THREE.Vector3): boolean {
    const floor = this.getNearbyElevatorFloor(playerPos);
    const targetFloorId = floor ? floor.id : this.elevatorFloorIndex;
    const floorDef =
      CASTLE_FLOOR_DEFS.find((f) => f.id === targetFloorId) || CASTLE_FLOOR_DEFS[1];
    const floorY = this.baseY + floorDef.elevOffset;

    this.elevatorFloorIndex = floorDef.id;
    this.elevatorTargetFloorIndex = floorDef.id;
    this.elevatorCabinY = floorY;
    this.elevatorDoorsOpenRatio = 1.0;
    this.elevatorState = 'IDLE';
    this.isElevatorFpvActive = true;

    playerPos.set(
      this.originX + this.elevatorShaftLocalX,
      this.elevatorCabinY,
      this.originZ + this.elevatorShaftLocalZ,
    );
    this.playChime(587.33, 880.0);
    return true;
  }

  /**
   * Exits the Royal Crystal Elevator FPV mode and steps the player cleanly onto the current/target floor landing.
   */
  public exitElevatorFpv(playerPos: THREE.Vector3): boolean {
    if (!this.isElevatorFpvActive && !this.isInsideElevatorCabin(playerPos)) {
      return false;
    }

    // Ensure the cabin is snapped to the target floor slab if the player steps out while arriving/moving
    const targetDef =
      CASTLE_FLOOR_DEFS.find((f) => f.id === this.elevatorTargetFloorIndex) ||
      CASTLE_FLOOR_DEFS.find((f) => f.id === this.elevatorFloorIndex) ||
      CASTLE_FLOOR_DEFS[1];
    this.elevatorFloorIndex = targetDef.id;
    this.elevatorTargetFloorIndex = targetDef.id;
    this.elevatorCabinY = this.baseY + targetDef.elevOffset;

    this.isElevatorFpvActive = false;
    this.elevatorDoorsOpenRatio = 1.0;
    this.elevatorState = 'IDLE';

    // Place player at lz = 5.85 on Floors 1..4 (or lz = 2.4 in the open center of the Royal Aquarium Exhibit on Level -1)
    const exitLocalZ = targetDef.id === -1 ? 2.4 : 5.85;
    playerPos.set(
      this.originX + this.elevatorShaftLocalX,
      this.elevatorCabinY,
      this.originZ + exitLocalZ,
    );
    this.playChime(659.25, 523.25);
    return true;
  }

  public openEntranceDoors(): boolean {
    if (this.doorState === 'CLOSED' && !this.hasTriggeredEntranceReveal) {
      this.triggerEntranceCinematicTilt();
      return true;
    }
    if (this.doorState === 'CLOSED') {
      this.doorState = 'OPENING';
      this.playDoorCreak();
      return true;
    }
    return false;
  }

  public isFreeCameraWindowActive(): boolean {
    return (
      Boolean(this.activeCameraFocus && this.activeCameraFocus.mode === 'entrance') &&
      (this.entranceSubStage === 'FREE_INSPECT_1' ||
        this.entranceSubStage === 'FREE_INSPECT_2')
    );
  }

  public getCurrentEntranceDialogue(): AuroraDialogueLine | null {
    if (
      !this.activeCameraFocus ||
      this.activeCameraFocus.mode !== 'entrance' ||
      this.entranceSubStage !== 'DIALOGUE' ||
      this.entranceBeatIndex < 0 ||
      this.entranceBeatIndex >= CASTLE_ENTRANCE_DIALOGUE.length
    ) {
      return null;
    }
    return CASTLE_ENTRANCE_DIALOGUE[this.entranceBeatIndex] ?? null;
  }

  public isEntranceRoseHandoverMoment(): boolean {
    return (
      Boolean(this.activeCameraFocus && this.activeCameraFocus.mode === 'entrance') &&
      this.entranceSubStage === 'DIALOGUE' &&
      this.entranceBeatIndex >= 6 &&
      this.entranceBeatIndex <= 8
    );
  }

  public advanceEntranceCinematicBeat(): boolean {
    if (!this.activeCameraFocus || this.activeCameraFocus.mode !== 'entrance') {
      return false;
    }

    if (this.entranceSubStage === 'FREE_INSPECT_1') {
      // Transition from Free Inspection 1 -> Beat 06 ("Come on.", index 5) where doors open visually
      this.entranceSubStage = 'DIALOGUE';
      this.entranceBeatIndex = 5;
      this.entranceStageTimer = 0.0;
      if (this.doorState === 'CLOSED') {
        this.doorState = 'OPENING';
        this.playDoorCreak();
        this.playedDoorsCreak = true;
      }
      return true;
    }

    if (this.entranceSubStage === 'FREE_INSPECT_2') {
      // Transition from Post-Flower Free Camera Control -> Single Designated Finale Zoom-Out
      this.entranceSubStage = 'FINAL_ZOOM_OUT';
      this.entranceStageTimer = 0.0;
      return true;
    }

    if (this.entranceSubStage === 'FINAL_ZOOM_OUT') {
      this.skipCameraFocus();
      return true;
    }

    // SubStage === 'DIALOGUE'
    if (this.entranceBeatIndex === 4) {
      // End of Beat 05 ("Yeah... that one's yours.") -> Short Free Camera Return before Doors Open
      this.entranceSubStage = 'FREE_INSPECT_1';
      this.entranceStageTimer = 0.0;
      return true;
    }

    if (this.entranceBeatIndex === 11) {
      // End of Beat 12 ("Come on. There's still a lot for you to see.") -> Post-Flower Free Camera Pause -> Single Finale Zoom-Out
      this.entranceSubStage = 'FREE_INSPECT_2';
      this.entranceStageTimer = 0.0;
      return true;
    }

    if (this.entranceBeatIndex < CASTLE_ENTRANCE_DIALOGUE.length - 1) {
      const prevIdx = this.entranceBeatIndex;
      this.entranceBeatIndex += 1;
      // Reset stage timer on key camera phase transitions:
      // - index 4: HARSHA Heart Reveal ("Yeah... that one's yours.")
      // - index 5: Doors Open ("Come on.")
      // - index 6: Rose Phase 1 Approach ("There's one more thing.")
      // - index 7: Rose Phase 2 & 3 Focus/Handover ("This is for you.")
      // - index 9: Rose Phase 4 Pull-Back Two-Shot ("I just wanted to give you something you could hold onto.")
      if (
        (prevIdx < 4 && this.entranceBeatIndex === 4) ||
        (prevIdx < 5 && this.entranceBeatIndex === 5) ||
        (prevIdx < 6 && this.entranceBeatIndex === 6) ||
        (prevIdx < 7 && this.entranceBeatIndex === 7) ||
        (prevIdx < 9 && this.entranceBeatIndex === 9)
      ) {
        this.entranceStageTimer = 0.0;
      }
      if (this.entranceBeatIndex >= 5 && this.doorState === 'CLOSED') {
        this.doorState = 'OPENING';
        this.playDoorCreak();
        this.playedDoorsCreak = true;
      }
      return true;
    }

    this.skipCameraFocus();
    return true;
  }

  public callElevatorToFloor(floorId: number): boolean {
    let targetDef: CastleFloorDef | undefined;
    for (let i = 0; i < CASTLE_FLOOR_DEFS.length; i++) {
      if (CASTLE_FLOOR_DEFS[i].id === floorId) {
        targetDef = CASTLE_FLOOR_DEFS[i];
        break;
      }
    }
    if (!targetDef) return false;

    if (
      this.elevatorTargetFloorIndex === floorId &&
      Math.abs(this.elevatorCabinY - (this.baseY + targetDef.elevOffset)) <= 0.15 &&
      this.elevatorDoorsOpenRatio >= 0.9
    ) {
      return false;
    }

    this.elevatorTargetFloorIndex = floorId;
    if (this.elevatorDoorsOpenRatio > 0.05) {
      this.elevatorState = 'CLOSING';
      this.playElevatorDoorSlide(false);
    } else {
      this.elevatorState = 'MOVING';
    }
    return true;
  }

  public cycleElevatorFloor(): boolean {
    return false;
  }

  private focusYawOffset = 0;
  private focusPitchOffset = 0;
  private focusPosOffset = new THREE.Vector3();
  private focusPosVel = new THREE.Vector3();

  public applyFocusLookDelta(deltaYaw: number, deltaPitch: number) {
    if (!this.activeCameraFocus) return;
    this.focusYawOffset -= deltaYaw;
    this.focusPitchOffset = THREE.MathUtils.clamp(
      this.focusPitchOffset + deltaPitch,
      -0.85,
      0.85,
    );
  }

  public updateFocusPositionOffset(
    dt: number,
    moveFwd: number,
    moveRight: number,
    moveUp: number,
  ) {
    if (!this.activeCameraFocus) return;
    const dx = this.activeCameraFocus.target.x - this.activeCameraFocus.position.x;
    const dz = this.activeCameraFocus.target.z - this.activeCameraFocus.position.z;
    const baseYaw = Math.atan2(dx, dz) + this.focusYawOffset;
    const fwdX = Math.sin(baseYaw);
    const fwdZ = Math.cos(baseYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const moveSpeed = 6.5;

    const targetVx = (fwdX * moveFwd + rightX * moveRight) * moveSpeed;
    const targetVy = moveUp * 4.8;
    const targetVz = (fwdZ * moveFwd + rightZ * moveRight) * moveSpeed;

    const damp = 1 - Math.exp(-10.0 * dt);
    this.focusPosVel.x = THREE.MathUtils.lerp(this.focusPosVel.x, targetVx, damp);
    this.focusPosVel.y = THREE.MathUtils.lerp(this.focusPosVel.y, targetVy, damp);
    this.focusPosVel.z = THREE.MathUtils.lerp(this.focusPosVel.z, targetVz, damp);

    this.focusPosOffset.x = THREE.MathUtils.clamp(
      this.focusPosOffset.x + this.focusPosVel.x * dt,
      -18.0,
      18.0,
    );
    this.focusPosOffset.y = THREE.MathUtils.clamp(
      this.focusPosOffset.y + this.focusPosVel.y * dt,
      -1.0,
      18.0,
    );
    this.focusPosOffset.z = THREE.MathUtils.clamp(
      this.focusPosOffset.z + this.focusPosVel.z * dt,
      -22.0,
      16.0,
    );
  }

  public triggerEntranceCinematicTilt(_playerPos?: THREE.Vector3) {
    if (this.hasTriggeredEntranceReveal) return;
    this.hasTriggeredEntranceReveal = true;
    this.entranceBeatIndex = 0;
    this.entranceSubStage = 'DIALOGUE';
    this.entranceStageTimer = 0.0;
    this.activeEntranceCaption = null;
    this.focusYawOffset = 0;
    this.focusPitchOffset = 0;
    this.focusPosOffset.set(0, 0, 0);
    this.focusPosVel.set(0, 0, 0);

    // Place Harsha on Screen-LEFT (lx = +0.62, lz = -18.65) in a 3/4 stance facing Yeshwanth on Screen-RIGHT (lx = -0.52, lz = -18.15)
    this.entranceSeatWorldPos.set(this.originX + 0.62, this.baseY + 0.20, this.originZ - 18.65);
    this.focusCamPos.set(this.originX - 3.2, this.baseY + 2.15, this.originZ - 25.4);
    this.focusTargetPos.set(this.originX + 0.0, this.baseY + 3.2, this.originZ - 17.5);
    this.activeCameraFocus = {
      mode: 'entrance',
      position: this.focusCamPos,
      target: this.focusTargetPos,
      fov: 54,
      duration: 999.0,
      elapsed: 0,
      blendAlpha: 0,
      seatWorldPos: this.entranceSeatWorldPos,
      seatYaw: -1.16,
    };
  }

  public triggerRooftopPanoramicPan(_playerPos: THREE.Vector3, force = false) {
    if (this.hasTriggeredRooftopReveal && !force) return;
    this.hasTriggeredRooftopReveal = true;
    this.focusYawOffset = 0;
    this.focusPitchOffset = 0;
    this.focusPosOffset.set(0, 0, 0);
    this.focusPosVel.set(0, 0, 0);

    this.focusCamPos.set(this.originX, this.baseY + 17.8, this.originZ - 6.5);
    this.focusTargetPos.set(this.originX - 15.5, this.baseY + 26.0, this.originZ - 15.5);
    this.activeCameraFocus = {
      mode: 'rooftop',
      position: this.focusCamPos,
      target: this.focusTargetPos,
      fov: 65,
      duration: 3.8,
      elapsed: 0,
      blendAlpha: 0,
    };
  }

  private finalizeEntranceAwakeningState() {
    this.primaryTreeAwake = 1.0;
    this.secondaryTreeAwake = 1.0;
    this.castleWindowsAwake = 1.0;
    this.doorState = 'OPEN';
    this.doorOpenRatio = 1.0;
    this.doorHandleAngle = 0.0;
    this.yeshwanthWalkProgress = 1.0;
    this.yeshwanthRoseExtend = 0.35;
    this.activeEntranceCaption = null;
    if (!this.entranceRosePresented) {
      this.entranceRosePresented = true;
      if (this.onEntranceRosePresentedCallback) {
        this.onEntranceRosePresentedCallback(true);
      }
    }
  }

  public skipCameraFocus() {
    if (!this.activeCameraFocus) return;
    if (this.activeCameraFocus.mode === 'entrance') {
      this.finalizeEntranceAwakeningState();
      this.activeCameraFocus = null;
      this.focusYawOffset = 0;
      this.focusPitchOffset = 0;
      this.focusPosOffset.set(0, 0, 0);
      this.focusPosVel.set(0, 0, 0);
      return;
    }
    this.activeCameraFocus.elapsed = Math.max(
      this.activeCameraFocus.elapsed,
      this.activeCameraFocus.duration - 0.4,
    );
  }

  public update(delta: number, playerPos: THREE.Vector3) {
    const lx = playerPos.x - this.originX;
    const lz = playerPos.z - this.originZ;

    // 0. Fountain ripple & 7-second hologram projection state machine
    if (this.fountainRippleTimer > 0) {
      this.fountainRippleTimer = Math.max(0, this.fountainRippleTimer - delta);
    }

    if (this.fountainHologramActive) {
      this.fountainHologramTimer = Math.max(0, this.fountainHologramTimer - delta);
      const distFromFountain = Math.hypot(lx, lz);
      if (
        this.fountainHologramTimer <= 0 ||
        distFromFountain > 6.5 ||
        Math.abs(playerPos.y - (this.baseY + 0.25)) > 2.5
      ) {
        this.fountainHologramActive = false;
        this.fountainHologramTimer = 0;
      }
    }

    const shouldShowHologram =
      this.fountainHologramActive && this.fountainHologramTimer > 0.5;
    if (shouldShowHologram) {
      this.fountainHologramAlpha = Math.min(
        1.0,
        this.fountainHologramAlpha + delta * 2.2,
      );
    } else {
      this.fountainHologramAlpha = Math.max(
        0.0,
        this.fountainHologramAlpha - delta * 1.6,
      );
    }

    // 1. Door opening state machine
    if (this.doorState === 'OPENING') {
      this.doorOpenRatio = Math.min(1.0, this.doorOpenRatio + delta * 0.52);
      if (this.doorOpenRatio < 0.35) {
        this.doorHandleAngle = Math.min(0.65, this.doorHandleAngle + delta * 2.4);
      } else {
        this.doorHandleAngle = Math.max(0.0, this.doorHandleAngle - delta * 1.5);
      }
      if (this.doorOpenRatio >= 1.0) {
        this.doorState = 'OPEN';
        this.doorHandleAngle = 0.0;
      }
    }

    // Check rooftop arrival for panoramic pan
    if (!this.hasTriggeredRooftopReveal) {
      if (Math.abs(lx) <= 15.0 && Math.abs(lz) <= 15.0 && playerPos.y >= this.baseY + 14.5) {
        this.triggerRooftopPanoramicPan(playerPos);
      }
    }

    // Camera cinematic animation progress
    if (this.activeCameraFocus) {
      this.activeCameraFocus.elapsed += delta;
      this.entranceStageTimer += delta;
      const totalDur = this.activeCameraFocus.duration;
      const e = this.activeCameraFocus.elapsed;
      const u = THREE.MathUtils.clamp(e / totalDur, 0, 1);

      if (this.activeCameraFocus.mode === 'entrance') {
        // =====================================================================
        // PASS B — BIG CASTLE ENTRANCE ARC (Sections 1, 2, 3)
        // - Beats 0..3: First Reveal + Castle Lighting ("Okay... you can look now." -> "I kept thinking about what you'd like.")
        // - Beat 4: HARSHA Heart Reveal ("Yeah... that one's yours.") — Smooth 1.8s upward camera + target move framing top HARSHA heart + characters at bottom, hold briefly, return to two-character composition.
        // - Beat 5: Doors Open Visually ("Come on.")
        // - Beat 6: Rose Phase 1 Approach (1.2s) — Close-up on realistic 3D rose and both sets of hands (no faces yet).
        // - Beats 7..8: Rose Phases 2 & 3 Focus & Handover — Yeshwanth extends rose, Harsha's hand receives it.
        // - Beats 9..11: Rose Phase 4 Pull-Back Reveal (1.7s) — Left Three-Quarter Two-Shot showing both characters, rose in Harsha's hand, and castle behind them.
        // - Single Designated Finale Zoom-Out -> Restore Gameplay.
        // =====================================================================
        this.activeEntranceCaption = null;
        const entryAlpha = smoothStep01(e / 0.65);

        // Yeshwanth stands with Harsha at the entrance steps
        this.yeshwanthWalkProgress = smoothStep01(e / 1.4);

        // Harsha visual body-language reactions (head/body orientation shifts between looking up at the castle and looking at Yeshwanth)
        if (this.entranceBeatIndex === 0 || this.entranceBeatIndex === 3 || this.entranceBeatIndex === 4) {
          // Looking toward the castle & top HARSHA heart
          this.activeCameraFocus.seatYaw = -0.38;
        } else {
          // Looking toward Yeshwanth in three-quarter stance
          this.activeCameraFocus.seatYaw = -1.16;
        }

        // Castle Lighting awakens starting at Beat 3 ("I kept thinking about what you'd like.")
        if (this.entranceBeatIndex >= 3 || this.entranceSubStage !== 'DIALOGUE') {
          this.primaryTreeAwake = Math.min(1.0, this.primaryTreeAwake + delta * 0.65);
          this.secondaryTreeAwake = Math.min(1.0, this.secondaryTreeAwake + delta * 0.55);
          this.castleWindowsAwake = Math.min(1.0, this.castleWindowsAwake + delta * 0.48);

          if (!this.playedPrimaryTreeChime) {
            this.playedPrimaryTreeChime = true;
            this.playChime(523.25, 659.25);
          }
          if (this.secondaryTreeAwake > 0.35 && !this.playedSecondaryTreeChime) {
            this.playedSecondaryTreeChime = true;
            this.playChime(659.25, 783.99);
          }
          if (this.castleWindowsAwake > 0.45 && !this.playedWindowsChime) {
            this.playedWindowsChime = true;
            this.playChime(783.99, 1046.5);
          }
        }

        // Doors open visually at Beat 5 ("Come on.")
        if (this.entranceBeatIndex >= 5 && !this.playedDoorsCreak) {
          this.playedDoorsCreak = true;
          if (this.doorState === 'CLOSED') {
            this.doorState = 'OPENING';
            this.playDoorCreak();
          }
        }

        // Rose presentation & handover gesture during Beats 6..11
        if (
          this.entranceBeatIndex >= 6 ||
          this.entranceSubStage === 'FREE_INSPECT_2' ||
          this.entranceSubStage === 'FINAL_ZOOM_OUT'
        ) {
          const targetExt = this.entranceBeatIndex >= 7 ? 0.92 : 0.68;
          this.yeshwanthRoseExtend = THREE.MathUtils.lerp(
            this.yeshwanthRoseExtend,
            targetExt,
            1 - Math.exp(-5.0 * delta),
          );
          // Handover completes at Beat 8 ("I couldn't make a whole castle and forget the flower.")
          if (this.entranceBeatIndex >= 8 && !this.entranceRosePresented) {
            this.entranceRosePresented = true;
            if (!this.playedRoseMelody) {
              this.playedRoseMelody = true;
              this.playMusicBoxMelody();
            }
            if (this.onEntranceRosePresentedCallback) {
              this.onEntranceRosePresentedCallback(true);
            }
          }
        } else {
          this.yeshwanthRoseExtend = 0.0;
        }

        // Handle timed Free Camera Inspection transitions
        if (this.entranceSubStage === 'FREE_INSPECT_1' && this.entranceStageTimer >= 3.5) {
          this.entranceSubStage = 'DIALOGUE';
          this.entranceBeatIndex = 5;
          this.entranceStageTimer = 0.0;
          if (this.doorState === 'CLOSED') {
            this.doorState = 'OPENING';
            this.playDoorCreak();
            this.playedDoorsCreak = true;
          }
        } else if (this.entranceSubStage === 'FREE_INSPECT_2' && this.entranceStageTimer >= 3.5) {
          this.entranceSubStage = 'FINAL_ZOOM_OUT';
          this.entranceStageTimer = 0.0;
        }

        // Camera Framing per Stage
        let camLX = -3.8;
        let camLY = 2.05;
        let camLZ = -23.8;
        let lookLX = 0.0;
        let lookLY = 6.8;
        let lookLZ = -17.5;
        let fov = 54;
        let exitAlpha = 1.0;

        const heroCamLX = -8.0;
        const heroCamLY = 13.8;
        const heroCamLZ = -63.8;
        const heroLookLX = 0.0;
        const heroLookLY = 17.6;
        const heroLookLZ = -16.2;
        const heroFov = 43;

        if (this.entranceSubStage === 'FINAL_ZOOM_OUT') {
          // Single Designated Finale Zoom-Out (3.4s pullback + 1.8s hold = 5.2s)
          const zDur = 5.2;
          const pullU = smoothStep01(Math.min(1.0, this.entranceStageTimer / 3.4));
          camLX = THREE.MathUtils.lerp(0.88, heroCamLX, pullU);
          camLY = THREE.MathUtils.lerp(1.54, heroCamLY, pullU);
          camLZ = THREE.MathUtils.lerp(-21.85, heroCamLZ, pullU);
          lookLX = THREE.MathUtils.lerp(0.02, heroLookLX, pullU);
          lookLY = THREE.MathUtils.lerp(1.36, heroLookLY, pullU);
          lookLZ = THREE.MathUtils.lerp(-18.45, heroLookLZ, pullU);
          fov = THREE.MathUtils.lerp(41, heroFov, pullU);

          const rem = Math.max(0, zDur - this.entranceStageTimer);
          exitAlpha = smoothStep01(rem / 0.75);

          if (this.entranceStageTimer >= zDur) {
            this.finalizeEntranceAwakeningState();
            this.activeCameraFocus = null;
            this.focusYawOffset = 0;
            this.focusPitchOffset = 0;
            this.focusPosOffset.set(0, 0, 0);
            this.focusPosVel.set(0, 0, 0);
            return;
          }
        } else if (this.entranceSubStage === 'FREE_INSPECT_2' || this.entranceBeatIndex >= 9) {
          // Section 4B — Rose Phase 4 (Pull-Back Two-Shot Reveal, 1.7s):
          // Smoothly moves backward from the Medium-Close Handover Two-Shot into a wider Left Three-Quarter Two-Shot
          // showing both characters, the botanical rose held in Harsha's hand, and the Dream Castle behind them.
          const b =
            this.entranceSubStage === 'FREE_INSPECT_2'
              ? 1.0
              : this.entranceBeatIndex === 9
                ? smoothStep01(this.entranceStageTimer / 1.7)
                : 1.0;
          camLX = THREE.MathUtils.lerp(0.34, 0.88, b);
          camLY = THREE.MathUtils.lerp(1.40, 1.54, b);
          camLZ = THREE.MathUtils.lerp(-20.52, -21.85, b);
          lookLX = THREE.MathUtils.lerp(0.10, 0.02, b);
          lookLY = THREE.MathUtils.lerp(1.32, 1.36, b);
          lookLZ = THREE.MathUtils.lerp(-18.48, -18.45, b);
          fov = THREE.MathUtils.lerp(37, 41, b);
        } else if (this.entranceBeatIndex === 7 || this.entranceBeatIndex === 8) {
          // Section 4B — Rose Phases 2 & 3 (Focus & Handover Two-Shot, 1.3s):
          // Offset camera-right, slightly backward, and slightly upward with a modest zoom-out into a
          // balanced Left Three-Quarter Medium-Close Two-Shot aimed at chest / upper-torso / hand-meeting height
          // (never behind Harsha's back and never tilted down at the floor).
          const b =
            this.entranceBeatIndex === 7
              ? smoothStep01(this.entranceStageTimer / 1.3)
              : 1.0;
          camLX = THREE.MathUtils.lerp(0.24, 0.34, b);
          camLY = THREE.MathUtils.lerp(1.38, 1.40, b);
          camLZ = THREE.MathUtils.lerp(-20.38, -20.52, b);
          lookLX = THREE.MathUtils.lerp(0.12, 0.10, b);
          lookLY = THREE.MathUtils.lerp(1.30, 1.32, b);
          lookLZ = -18.48;
          fov = THREE.MathUtils.lerp(36, 37, b);
        } else if (this.entranceBeatIndex === 6) {
          // Section 4B — Rose Phase 1 (Approach into Medium-Close Handover Two-Shot, 1.2s):
          // Smoothly transitions into the Left Three-Quarter Medium-Close Two-Shot where the 24-petal botanical rose,
          // both characters' meeting hands, Harsha's face/upper body, Yeshwanth's upper body, and castle backdrop are all visible.
          const b = smoothStep01(this.entranceStageTimer / 1.2);
          camLX = THREE.MathUtils.lerp(-2.1, 0.24, b);
          camLY = THREE.MathUtils.lerp(1.75, 1.38, b);
          camLZ = THREE.MathUtils.lerp(-22.2, -20.38, b);
          lookLX = THREE.MathUtils.lerp(0.0, 0.12, b);
          lookLY = THREE.MathUtils.lerp(1.65, 1.30, b);
          lookLZ = THREE.MathUtils.lerp(-17.6, -18.48, b);
          fov = THREE.MathUtils.lerp(46, 36, b);
        } else if (this.entranceBeatIndex === 5) {
          // Section 2 — Beat 06 ("Come on."): Doors Open Visually
          const b = smoothStep01(this.entranceStageTimer / 1.2);
          camLX = THREE.MathUtils.lerp(-3.5, -2.1, b);
          camLY = THREE.MathUtils.lerp(1.85, 1.75, b);
          camLZ = THREE.MathUtils.lerp(-23.4, -22.2, b);
          lookLX = 0.0;
          lookLY = THREE.MathUtils.lerp(5.2, 1.65, b);
          lookLZ = -17.6;
          fov = THREE.MathUtils.lerp(52, 46, b);
        } else if (this.entranceSubStage === 'FREE_INSPECT_1' || this.entranceBeatIndex === 4) {
          // Section 2 — Beat 05 ("Yeah... that one's yours."): HARSHA HEART REVEAL CAMERA MOMENT
          // - 0.0s .. 1.9s: Smoothly moves both camera.position (upward & slightly back) and camera.target (upward)
          //   so the 3D top-centre HARSHA heart is clearly readable at the top while Yeshwanth & Harsha remain visible at the bottom.
          // - 1.9s .. 3.5s: Holds briefly on the HARSHA heart + characters composition.
          // - 3.5s .. 5.1s: Smoothly returns to the natural two-character composition.
          let heartU = 0.0;
          if (this.entranceSubStage === 'FREE_INSPECT_1') {
            heartU = 0.0;
          } else if (this.entranceStageTimer <= 1.9) {
            heartU = smoothStep01(this.entranceStageTimer / 1.9);
          } else if (this.entranceStageTimer <= 3.5) {
            heartU = 1.0;
          } else {
            heartU = 1.0 - smoothStep01((this.entranceStageTimer - 3.5) / 1.6);
          }
          camLX = THREE.MathUtils.lerp(-3.5, -2.6, heartU);
          camLY = THREE.MathUtils.lerp(1.85, 1.32, heartU);
          camLZ = THREE.MathUtils.lerp(-23.4, -33.2, heartU);
          lookLX = 0.0;
          lookLY = THREE.MathUtils.lerp(5.2, 14.2, heartU);
          lookLZ = THREE.MathUtils.lerp(-17.5, -16.8, heartU);
          fov = THREE.MathUtils.lerp(52, 55, heartU);
        } else {
          // Section 2 — Beats 01..04: First Reveal & Castle Lighting
          // Moves slightly closer into the natural three-quarter castle reveal (no zoom-out)
          const b = this.entranceBeatIndex === 0 ? smoothStep01(e / 1.5) : 1.0;
          camLX = THREE.MathUtils.lerp(-3.2, -3.5, b);
          camLY = THREE.MathUtils.lerp(2.15, 1.85, b);
          camLZ = THREE.MathUtils.lerp(-25.4, -23.4, b);
          lookLX = 0.0;
          lookLY = THREE.MathUtils.lerp(3.2, 5.2, b);
          lookLZ = -17.5;
          fov = THREE.MathUtils.lerp(54, 52, b);
        }

        this.activeCameraFocus.blendAlpha = Math.min(entryAlpha, exitAlpha);

        const minSafeCamY = 0.85;
        const finalCamY = Math.max(minSafeCamY, camLY + this.focusPosOffset.y);

        this.activeCameraFocus.position.set(
          this.originX + camLX + this.focusPosOffset.x,
          this.baseY + finalCamY,
          this.originZ + camLZ + this.focusPosOffset.z,
        );
        this.activeCameraFocus.target.set(
          this.originX + lookLX + this.focusPosOffset.x,
          this.baseY + lookLY + this.focusPosOffset.y,
          this.originZ + lookLZ + this.focusPosOffset.z,
        );
        this.activeCameraFocus.fov = fov;
      } else if (this.activeCameraFocus.mode === 'rooftop') {
        const entryAlpha = smoothStep01(e / 0.55);
        const remaining = Math.max(0, totalDur - e);
        const exitAlpha = smoothStep01(remaining / 0.65);
        this.activeCameraFocus.blendAlpha = Math.min(entryAlpha, exitAlpha);

        const sweepEase = smoothStep01(u);
        const wpLen = this.rooftopSweepWaypoints.length;
        const scaled = sweepEase * (wpLen - 1);
        const idx = Math.min(Math.floor(scaled), wpLen - 2);
        const frac = scaled - idx;
        this.activeCameraFocus.target.lerpVectors(
          this.rooftopSweepWaypoints[idx],
          this.rooftopSweepWaypoints[idx + 1],
          frac,
        );
      }

      if (Math.abs(this.focusYawOffset) > 0.0001 || Math.abs(this.focusPitchOffset) > 0.0001) {
        const dx = this.activeCameraFocus.target.x - this.activeCameraFocus.position.x;
        const dy = this.activeCameraFocus.target.y - this.activeCameraFocus.position.y;
        const dz = this.activeCameraFocus.target.z - this.activeCameraFocus.position.z;
        const dist = Math.hypot(dx, dy, dz) || 1.0;
        const baseYaw = Math.atan2(dx, dz);
        const basePitch = Math.asin(THREE.MathUtils.clamp(-dy / dist, -0.96, 0.96));
        const finalYaw = baseYaw + this.focusYawOffset;
        const finalPitch = THREE.MathUtils.clamp(basePitch + this.focusPitchOffset, -0.92, 0.92);
        this.activeCameraFocus.target.set(
          this.activeCameraFocus.position.x + Math.sin(finalYaw) * Math.cos(finalPitch) * dist,
          this.activeCameraFocus.position.y - Math.sin(finalPitch) * dist,
          this.activeCameraFocus.position.z + Math.cos(finalYaw) * Math.cos(finalPitch) * dist,
        );
      }

      if (this.activeCameraFocus && this.activeCameraFocus.mode === 'rooftop' && this.activeCameraFocus.elapsed >= totalDur) {
        this.activeCameraFocus = null;
        this.focusYawOffset = 0;
        this.focusPitchOffset = 0;
        this.focusPosOffset.set(0, 0, 0);
        this.focusPosVel.set(0, 0, 0);
      }
    }

    // 2. Elevator state machine
    let targetFloorDef = CASTLE_FLOOR_DEFS[1];
    for (let i = 0; i < CASTLE_FLOOR_DEFS.length; i++) {
      if (CASTLE_FLOOR_DEFS[i].id === this.elevatorTargetFloorIndex) {
        targetFloorDef = CASTLE_FLOOR_DEFS[i];
        break;
      }
    }
    const targetY = this.baseY + targetFloorDef.elevOffset;

    switch (this.elevatorState) {
      case 'IDLE':
        this.elevatorDoorsOpenRatio = Math.min(1.0, this.elevatorDoorsOpenRatio + delta * 1.5);
        break;

      case 'CLOSING':
        this.elevatorDoorsOpenRatio = Math.max(0.0, this.elevatorDoorsOpenRatio - delta * 1.6);
        if (this.elevatorDoorsOpenRatio <= 0.01) {
          this.elevatorDoorsOpenRatio = 0.0;
          this.elevatorState = 'MOVING';
        }
        break;

      case 'MOVING': {
        const dist = targetY - this.elevatorCabinY;
        const speed = 3.6;
        if (Math.abs(dist) < 0.08) {
          this.elevatorCabinY = targetY;
          this.elevatorFloorIndex = this.elevatorTargetFloorIndex;
          this.elevatorState = 'OPENING';
          this.playChime();
          this.playElevatorDoorSlide(true);
        } else {
          const dir = Math.sign(dist);
          this.elevatorCabinY += dir * speed * delta;
        }
        break;
      }

      case 'OPENING':
        this.elevatorDoorsOpenRatio = Math.min(1.0, this.elevatorDoorsOpenRatio + delta * 1.5);
        if (this.elevatorDoorsOpenRatio >= 0.99) {
          this.elevatorDoorsOpenRatio = 1.0;
          this.elevatorState = 'IDLE';
        }
        break;
    }

    // Keep player anchored at cabin center while in Elevator FPV mode
    if (this.isElevatorFpvActive) {
      playerPos.x = this.originX + this.elevatorShaftLocalX;
      playerPos.z = this.originZ + this.elevatorShaftLocalZ;
      playerPos.y = this.elevatorCabinY;
    }
  }

  /**
   * Evaluates the multi-floor surface height at world coordinate (wx, wz) given the player's current vertical Y.
   * Zero per-frame allocations; exact match with visual staircase geometry.
   */
  public getSurfaceHeight(wx: number, wz: number, playerY: number, defaultGroundY: number): number {
    if (this.isElevatorFpvActive) {
      return this.elevatorCabinY;
    }

    const lx = wx - this.originX;
    const lz = wz - this.originZ;

    // Connected Little Dream World circular plateau & Romantic Love Walkway Bridge (Floor 2 height y = baseY + 5.25)
    if (
      (Math.hypot(lx - 33.0, lz - 12.0) <= 8.45 ||
        (lx >= 15.0 && lx <= 27.5 && lz >= 9.6 && lz <= 14.4)) &&
      Math.abs(playerY - (this.baseY + 5.25)) <= 2.5
    ) {
      return this.baseY + 5.25;
    }

    if (Math.abs(lx) > 23.0 || lz < -23.0 || lz > 45.0) {
      return defaultGroundY;
    }

    // Rear Castle Garden: Arched Footbridge over Reflective Pond (lz: 24.0..29.2, |lx| <= 1.45)
    if (lz >= 24.0 && lz <= 29.2 && Math.abs(lx) <= 1.45) {
      const bridgeU = THREE.MathUtils.clamp((lz - 24.0) / 5.2, 0, 1);
      const archH = Math.sin(bridgeU * Math.PI) * 0.55;
      return defaultGroundY + archH + 0.1;
    }

    // Rear Castle Garden: Central Belvedere Gazebo Floor (lz = 32.5, radius <= 3.95m)
    const distToGazebo = Math.hypot(lx, lz - 32.5);
    if (distToGazebo <= 3.95) {
      const gazGround = getTerrainHeight(this.originX, this.originZ + 32.5);
      return gazGround + 0.48;
    }

    // Rear Garden Promenade Steps (lz: 16.0..18.5, |lx| <= 3.5)
    if (lz > 16.0 && lz <= 18.5 && Math.abs(lx) <= 3.5) {
      const stepT = THREE.MathUtils.clamp((lz - 16.0) / 2.5, 0, 1);
      return THREE.MathUtils.lerp(this.baseY + 0.25, defaultGroundY + 0.06, stepT);
    }

    if (lz > 18.0) {
      return defaultGroundY;
    }

    // 1. Elevator cabin floor & doorway threshold pad
    const distToShaft = Math.hypot(lx - this.elevatorShaftLocalX, lz - this.elevatorShaftLocalZ);
    if (distToShaft <= this.elevatorCabinRadius + 0.95 && Math.abs(playerY - this.elevatorCabinY) <= 1.85) {
      return this.elevatorCabinY;
    }

    // 2. Walkable Staircases & Ramps (Single Source of Truth via CASTLE_STAIRCASE_CONFIGS)
    // Exterior entrance steps / ramp: lz [-22, -15.8], lx [-5.8, 5.8]
    if (lz >= -22.0 && lz <= -15.8 && Math.abs(lx) <= 5.8) {
      const rampT = THREE.MathUtils.clamp((lz - -22.0) / 6.2, 0, 1);
      const rampY = THREE.MathUtils.lerp(this.baseY - 0.25, this.baseY + 0.25, rampT);
      if (Math.abs(playerY - rampY) <= 1.7) {
        return rampY;
      }
    }

    // Evaluate all interior staircases from CASTLE_STAIRCASE_CONFIGS with overlapping landing buffers
    // so bottom landing -> steps -> top landing -> destination floor slab is 100% continuous with zero gaps
    for (let i = 0; i < CASTLE_STAIRCASE_CONFIGS.length; i++) {
      const sc = CASTLE_STAIRCASE_CONFIGS[i];
      const ob = sc.openingBounds;
      if (
        lx >= ob.minX - 0.08 &&
        lx <= ob.maxX + 0.08 &&
        lz >= sc.startZ - 0.25 &&
        lz <= sc.endZ + 0.25
      ) {
        const spanZ = sc.endZ - sc.startZ;
        const stairT = THREE.MathUtils.clamp((lz - sc.startZ) / spanZ, 0, 1);
        const rampY = THREE.MathUtils.lerp(this.baseY + sc.startY, this.baseY + sc.endY, stairT);
        if (Math.abs(playerY - rampY) <= 1.95) {
          return rampY;
        }
      }
    }

    // 3. Multi-Floor Horizontal Slabs (evaluated inline with zero array allocation)
    let bestSurface = defaultGroundY;
    let foundSlab = false;

    // Level -1: Basement Vault (|lx| <= 14, |lz| <= 14)
    if (Math.abs(lx) <= 14.0 && Math.abs(lz) <= 14.0) {
      const h = this.baseY - 4.5;
      if (h <= playerY + 0.85) {
        bestSurface = h;
        foundSlab = true;
      }
    }

    // Level 1: Grand Entrance Hall (|lx| <= 18, |lz| <= 18)
    if (Math.abs(lx) <= 18.0 && Math.abs(lz) <= 18.0) {
      const bOpen = CASTLE_STAIRCASE_CONFIGS[4].openingBounds;
      const isBasementStairHole =
        lx > bOpen.minX + 0.02 &&
        lx < bOpen.maxX - 0.02 &&
        lz > bOpen.minZ + 0.1 &&
        lz < bOpen.maxZ - 0.05;
      if (!isBasementStairHole) {
        const h = this.baseY + 0.25;
        if (h <= playerY + 0.85 && (!foundSlab || h > bestSurface)) {
          bestSurface = h;
          foundSlab = true;
        }
      }
    }

    // Level 2: Mezzanine Gallery (|lx| <= 17, |lz| <= 17; clear opening above central atrium & twin staircases,
    // with solid Elevator Lobby Bridge at |lx| <= 5.2, lz >= 3.8 so stepping out of the elevator never drops down)
    if (Math.abs(lx) <= 17.0 && Math.abs(lz) <= 17.0) {
      const isTwinStair12Open =
        Math.abs(lx) >= 5.18 && Math.abs(lx) < 8.58 && lz > -5.95 && lz < 5.92;
      const isCentralAtrium2Open =
        Math.abs(lx) < 5.18 && lz > -5.95 && lz < 3.8;
      if (!isTwinStair12Open && !isCentralAtrium2Open) {
        const h = this.baseY + 5.25;
        if (h <= playerY + 0.85 && (!foundSlab || h > bestSurface)) {
          bestSurface = h;
          foundSlab = true;
        }
      }
    }

    // Level 3: Dream Wing Gallery & Solid Central Grand Lobby (|lx| <= 17, |lz| <= 17;
    // 100% continuous solid marble slab across the Central Walkable Foyer Plaza, cutting out ONLY East Stair 2->3)
    if (Math.abs(lx) <= 17.0 && Math.abs(lz) <= 17.0) {
      const s23 = CASTLE_STAIRCASE_CONFIGS[2].openingBounds;
      const isStair23Open =
        lx > s23.minX + 0.02 &&
        lx < s23.maxX - 0.02 &&
        lz > s23.minZ + 0.05 &&
        lz < s23.maxZ - 0.05;
      if (!isStair23Open) {
        const h = this.baseY + 10.25;
        if (h <= playerY + 0.85 && (!foundSlab || h > bestSurface)) {
          bestSurface = h;
          foundSlab = true;
        }
      }
    }

    // Level 4: Rooftop Observatory Terrace (|lx| <= 16, |lz| <= 16; clear opening above West Stair 3->4)
    if (Math.abs(lx) <= 16.0 && Math.abs(lz) <= 16.0) {
      const s34 = CASTLE_STAIRCASE_CONFIGS[3].openingBounds;
      const isStair34Open =
        lx > s34.minX + 0.02 &&
        lx < s34.maxX - 0.02 &&
        lz > s34.minZ + 0.05 &&
        lz < s34.maxZ - 0.05;
      if (!isStair34Open) {
        const h = this.baseY + 15.25;
        if (h <= playerY + 0.85 && (!foundSlab || h > bestSurface)) {
          bestSurface = h;
          foundSlab = true;
        }
      }
    }

    if (foundSlab) {
      return bestSurface;
    }

    if (Math.abs(lx) <= 18.0 && Math.abs(lz) <= 18.0) {
      return Math.max(defaultGroundY, this.baseY + 0.25);
    }

    return defaultGroundY;
  }

  /**
   * Returns the world Y height of the ceiling slab directly above the player's current floor at (wx, wz),
   * or null if the sky/atrium/stairwell is open above. Prevents head-bonking or ceiling camera clipping.
   */
  public getCeilingHeight(wx: number, wz: number, playerY: number): number | null {
    const lx = wx - this.originX;
    const lz = wz - this.originZ;
    if (Math.abs(lx) > 16.5 || Math.abs(lz) > 16.5) {
      return null;
    }

    const relY = playerY - this.baseY;

    // Basement (-4.5m) -> Ceiling is Floor 1 slab (-0.15m bottom face, open at basement stairwell)
    if (relY < -1.0) {
      const bOpen = CASTLE_STAIRCASE_CONFIGS[4].openingBounds;
      if (lx >= bOpen.minX && lx <= bOpen.maxX && lz >= bOpen.minZ && lz <= bOpen.maxZ) {
        return this.baseY + 4.9;
      }
      return this.baseY - 0.15;
    }

    // Floor 1 (+0.25m) -> Open above central atrium and twin sweeping staircases up to Floor 3 slab (+9.9m)
    if (relY < 4.6) {
      if (Math.abs(lx) < 8.8 && Math.abs(lz) < 6.2) {
        return this.baseY + 9.9;
      }
      return this.baseY + 4.9;
    }

    // Floor 2 (+5.25m) -> Solid Floor 3 slab above (+9.9m), open only at East Stair 2->3 stairwell
    if (relY < 9.6) {
      const s23 = CASTLE_STAIRCASE_CONFIGS[2].openingBounds;
      if (
        lx >= s23.minX - 0.2 &&
        lx <= s23.maxX + 0.2 &&
        lz >= s23.minZ - 0.2 &&
        lz <= s23.maxZ + 0.2
      ) {
        return this.baseY + 15.0;
      }
      return this.baseY + 9.9;
    }

    // Floor 3 (+10.25m) -> Open above West Stair 3->4
    if (relY < 14.2) {
      const s34 = CASTLE_STAIRCASE_CONFIGS[3].openingBounds;
      if (lx >= s34.minX - 0.2 && lx <= s34.maxX + 0.2 && lz >= s34.minZ - 0.2 && lz <= s34.maxZ + 0.2) {
        return null;
      }
      return this.baseY + 14.8;
    }

    // Floor 4 Rooftop (+15.25m) -> Open sky
    return null;
  }

  /**
   * Validates that every staircase in CASTLE_STAIRCASE_CONFIGS physically connects its source and
   * destination floor slabs with exact top-surface Y alignment, horizontal landing overlap,
   * stairwell opening containment, and >= 2.4m vertical headroom clearance.
   */
  public validateStaircaseConnections(): boolean {
    let allValid = true;
    for (let i = 0; i < CASTLE_STAIRCASE_CONFIGS.length; i++) {
      const sc = CASTLE_STAIRCASE_CONFIGS[i];
      const fromFloor = CASTLE_FLOOR_DEFS.find((f) => f.id === sc.fromFloorId);
      const toFloor = CASTLE_FLOOR_DEFS.find((f) => f.id === sc.toFloorId);

      if (!fromFloor || !toFloor) {
        console.error(`[STAIRCASE ERROR] ${sc.id}: Missing floor definition`);
        allValid = false;
        continue;
      }

      // 1. Check bottom step Y matches source floor surface Y
      if (Math.abs(sc.startY - fromFloor.elevOffset) > 0.02) {
        console.error(
          `[STAIRCASE ERROR] ${sc.id}: startY (${sc.startY}) != sourceFloorY (${fromFloor.elevOffset})`,
        );
        allValid = false;
      }

      // 2. Check final step top Y matches destination floor surface Y
      const computedEndY = sc.startY + sc.stepCount * sc.stepHeight;
      if (Math.abs(computedEndY - toFloor.elevOffset) > 0.02 || Math.abs(sc.endY - toFloor.elevOffset) > 0.02) {
        console.error(
          `[STAIRCASE ERROR] ${sc.id}: lastStep.topY (${computedEndY}) != destinationFloorY (${toFloor.elevOffset})`,
        );
        allValid = false;
      }

      // 3. Check horizontal landing overlap at bottom (startZ) and top (endZ)
      const bottomTouchesStart =
        sc.bottomLandingBounds.maxZ >= sc.startZ - 0.02 &&
        sc.bottomLandingBounds.minZ <= sc.startZ + 0.02;
      const topTouchesEnd =
        sc.topLandingBounds.minZ <= sc.endZ + 0.02 &&
        sc.topLandingBounds.maxZ >= sc.endZ - 0.02;
      if (!bottomTouchesStart || !topTouchesEnd) {
        console.error(
          `[STAIRCASE ERROR] ${sc.id}: Landing horizontal discontinuity at startZ=${sc.startZ} or endZ=${sc.endZ}`,
        );
        allValid = false;
      }

      // 4. Check stairwell opening width >= stairWidth
      const openingWidth = sc.openingBounds.maxX - sc.openingBounds.minX;
      if (openingWidth + 0.01 < sc.stairWidth) {
        console.error(
          `[STAIRCASE ERROR] ${sc.id}: openingWidth (${openingWidth}) < stairWidth (${sc.stairWidth})`,
        );
        allValid = false;
      }

      // 5. Check headroom clearance along the staircase climb
      for (let s = 1; s <= sc.stepCount; s++) {
        const u = (s - 0.5) / sc.stepCount;
        const stepZ = THREE.MathUtils.lerp(sc.startZ, sc.endZ, u);
        const stepTopY = this.baseY + THREE.MathUtils.lerp(sc.startY, sc.endY, u);
        const ceilY = this.getCeilingHeight(this.originX + sc.startX, this.originZ + stepZ, stepTopY);
        if (ceilY !== null && ceilY - stepTopY < 2.4) {
          console.error(
            `[STAIRCASE ERROR] ${sc.id}: Insufficient headroom (${(ceilY - stepTopY).toFixed(2)}m) at step ${s}`,
          );
          allValid = false;
          break;
        }
      }
    }
    return allValid;
  }
}
