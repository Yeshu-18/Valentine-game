/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  ResourceTracker,
  createBeveledBoxGeometry,
  createHeartShape2D,
} from './ProceduralKit';
import {
  castleLocalToWorld,
  dampAlpha,
  getTerrainHeight,
  mulberry32,
} from './terrainMath';

export type CuteAnimalSpecies =
  | 'lovebirds'
  | 'rabbit'
  | 'cat'
  | 'dog'
  | 'squirrel'
  | 'rat';

type AnimalBehaviorState =
  | 'WANDER'
  | 'IDLE_FORAGE'
  | 'GREET_PLAYER'
  | 'FLEE_PLAYER'
  | 'CAUGHT_BY_PLAYER';

export interface CritterChasePromptState {
  id: string;
  species: 'squirrel' | 'rat';
  label: string;
  distanceMeters: number;
  canCatchNow: boolean;
}

export interface CritterCatchBannerState {
  id: string;
  species: 'squirrel' | 'rat';
  title: string;
  subtitle: string;
  totalCaught: number;
}

export interface CritterChaseHudState {
  activePrompt: CritterChasePromptState | null;
  recentCatchBanner: CritterCatchBannerState | null;
  squirrelsCaught: number;
  ratsCaught: number;
  totalCaught: number;
}

export interface CuteAnimalNpcSystemBundle {
  group: THREE.Group;
  animalCount: number;
  update: (
    dt: number,
    elapsedTime: number,
    playerWorldPos: THREE.Vector3,
    isAudioMuted?: boolean,
  ) => void;
  /** Attempts to catch the nearest fleeing squirrel or rat within catch range (~2.8m) */
  tryCatchNearbyCritter: (
    playerWorldPos: THREE.Vector3,
    isAudioMuted?: boolean,
  ) => boolean;
  getChaseHudState: () => CritterChaseHudState;
  dispose: () => void;
}

interface HeartParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  duration: number;
  origin: THREE.Vector3;
  driftX: number;
  driftZ: number;
  riseSpeed: number;
  baseScale: number;
  phaseOffset: number;
}

interface ArticulatedAnimalRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  earLeft?: THREE.Object3D;
  earRight?: THREE.Object3D;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  /** Secondary partner rig for bonded Love Birds */
  partnerBodyGroup?: THREE.Group;
  partnerHeadGroup?: THREE.Group;
  partnerWings?: THREE.Object3D[];
}

interface AnimalInstance {
  id: string;
  species: CuteAnimalSpecies;
  rig: ArticulatedAnimalRig;
  habitatCenter: THREE.Vector2;
  roamRadius: number;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector2;
  facingYaw: number;
  targetYaw: number;
  moveSpeed: number;
  turnSpeed: number;
  state: AnimalBehaviorState;
  stateTimer: number;
  greetCooldown: number;
  stridePhase: number;
  hopHeight: number;
  isHopper: boolean;
  isFleeingCritter: boolean;
  headHeightOffset: number;
  /** 3D flight state for Love Birds */
  flightAltitudeAgl: number;
  targetFlightAltitudeAgl: number;
  bankRoll: number;
  pitchAngle: number;
  orbitAngle: number;
  /** Zig-zag seed for fleeing squirrels and rats */
  fleeZigZagSeed: number;
}

/**
 * Procedural Web Audio synthesizer for soft animal greetings, startle flee squeaks,
 * and celebratory critter-catch fanfare.
 */
class CuteAnimalAudioSynthesizer {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playGlideTone(
    startFreq: number,
    midFreq: number,
    endFreq: number,
    durationSec: number,
    delaySec: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const t0 = ctx.currentTime + delaySec;
    const tMid = t0 + durationSec * 0.45;
    const tEnd = t0 + durationSec;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, startFreq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, midFreq), tMid);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), tEnd);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(
      peakGain,
      t0 + Math.min(0.025, durationSec * 0.25),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t0);
    osc.stop(tEnd + 0.02);
  }

  public playGreeting(species: CuteAnimalSpecies): void {
    switch (species) {
      case 'lovebirds': {
        // Sweet aerial duet chirp between the two flying love birds
        this.playGlideTone(2350, 3150, 2750, 0.11, 0.0, 'sine', 0.032);
        this.playGlideTone(2680, 3480, 3120, 0.13, 0.12, 'sine', 0.034);
        this.playGlideTone(2480, 3250, 2880, 0.12, 0.27, 'sine', 0.028);
        break;
      }
      case 'dog': {
        // Happy double puppy yip / bark
        this.playGlideTone(420, 740, 510, 0.11, 0.0, 'triangle', 0.042);
        this.playGlideTone(460, 820, 560, 0.13, 0.15, 'triangle', 0.045);
        break;
      }
      case 'cat': {
        // Soft melodic purr-meow
        this.playGlideTone(520, 860, 640, 0.32, 0.0, 'triangle', 0.036);
        this.playGlideTone(1040, 1720, 1280, 0.28, 0.02, 'sine', 0.015);
        break;
      }
      case 'rabbit': {
        // Gentle bunny thump + soft nose-twitch squeak
        this.playGlideTone(110, 72, 55, 0.09, 0.0, 'sine', 0.04);
        this.playGlideTone(1650, 2150, 1850, 0.08, 0.11, 'sine', 0.024);
        break;
      }
      default:
        break;
    }
  }

  public playStartleFlee(species: 'squirrel' | 'rat'): void {
    if (species === 'squirrel') {
      // Quick startled squirrel chatter as it dashes off
      this.playGlideTone(1850, 2650, 2100, 0.055, 0.0, 'triangle', 0.026);
      this.playGlideTone(2050, 2850, 2250, 0.055, 0.065, 'triangle', 0.028);
    } else {
      // Startled high mouse squeak-scurry
      this.playGlideTone(3100, 3950, 3450, 0.05, 0.0, 'sine', 0.024);
      this.playGlideTone(3300, 4150, 3600, 0.05, 0.06, 'sine', 0.024);
    }
  }

  public playCritterCaught(species: 'squirrel' | 'rat'): void {
    // Joyful sparkling catch chime + happy critter chirp
    this.playGlideTone(523.25, 659.25, 659.25, 0.14, 0.0, 'triangle', 0.045);
    this.playGlideTone(659.25, 783.99, 783.99, 0.14, 0.11, 'triangle', 0.048);
    this.playGlideTone(783.99, 1046.5, 1046.5, 0.26, 0.22, 'sine', 0.052);
    if (species === 'squirrel') {
      this.playGlideTone(1950, 2750, 2350, 0.09, 0.28, 'triangle', 0.032);
    } else {
      this.playGlideTone(3150, 3900, 3550, 0.08, 0.28, 'sine', 0.028);
    }
  }

  public dispose(): void {
    try {
      this.ctx?.close().catch(() => {});
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}

function shortestYawDelta(fromYaw: number, toYaw: number): number {
  let diff = (toYaw - fromYaw) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function createCuteAnimalNpcSystem(): CuteAnimalNpcSystemBundle {
  const tracker = new ResourceTracker();
  const group = new THREE.Group();
  group.name = 'CuteAnimalNpcSystem';

  const rng = mulberry32(20261128);
  const audioSynth = new CuteAnimalAudioSynthesizer();

  // Shared tactile materials
  const darkEyeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const eyeSparkleMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );
  const pinkAccentMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.55,
    }),
  );
  const goldBellMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.25,
      metalness: 0.8,
      emissive: 0xd97706,
      emissiveIntensity: 0.15,
    }),
  );
  const roseCollarMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.45,
    }),
  );
  const heartParticleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    }),
  );

  // Shared primitive geometries
  const sphereGeo = tracker.trackGeo(new THREE.SphereGeometry(1, 12, 10));
  const coneGeo = tracker.trackGeo(new THREE.ConeGeometry(1, 1, 10));
  const cylGeo = tracker.trackGeo(new THREE.CylinderGeometry(1, 1, 1, 10));
  const boxGeo = tracker.trackGeo(createBeveledBoxGeometry(1, 1, 1, 0.18));

  const heartShape = createHeartShape2D(0.11);
  const heartParticleGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
  );
  heartParticleGeo.center();

  // Floating 3D Heart Particle Pool
  const heartPool: HeartParticle[] = [];
  const HEART_POOL_SIZE = 36;
  for (let i = 0; i < HEART_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(heartParticleGeo, heartParticleMat);
    mesh.visible = false;
    mesh.castShadow = false;
    group.add(mesh);
    heartPool.push({
      mesh,
      active: false,
      age: 0,
      duration: 1.35,
      origin: new THREE.Vector3(),
      driftX: 0,
      driftZ: 0,
      riseSpeed: 0.8,
      baseScale: 1,
      phaseOffset: i * 0.7,
    });
  }

  function spawnHeartBurst(worldOrigin: THREE.Vector3, count = 3): void {
    let spawned = 0;
    for (let i = 0; i < heartPool.length && spawned < count; i++) {
      const p = heartPool[i];
      if (!p.active) {
        p.active = true;
        p.age = -spawned * 0.12;
        p.duration = 1.25 + rng() * 0.35;
        p.origin.copy(worldOrigin);
        p.driftX = (rng() - 0.5) * 0.5;
        p.driftZ = (rng() - 0.5) * 0.5;
        p.riseSpeed = 0.65 + rng() * 0.35;
        p.baseScale = 0.88 + rng() * 0.35;
        p.mesh.position.copy(worldOrigin);
        p.mesh.scale.setScalar(0.001);
        p.mesh.visible = true;
        spawned++;
      }
    }
  }

  function addExpressiveEyes(
    headGroup: THREE.Group,
    xSpread: number,
    yPos: number,
    zPos: number,
    eyeRadius: number,
  ): void {
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereGeo, darkEyeMat);
      eye.position.set(side * xSpread, yPos, zPos);
      eye.scale.setScalar(eyeRadius);
      headGroup.add(eye);

      const sparkle = new THREE.Mesh(sphereGeo, eyeSparkleMat);
      sparkle.position.set(
        side * xSpread + side * eyeRadius * 0.25,
        yPos + eyeRadius * 0.28,
        zPos + eyeRadius * 0.75,
      );
      sparkle.scale.setScalar(eyeRadius * 0.34);
      headGroup.add(sparkle);
    }
  }

  /**
   * 1. LOVE BIRDS (Flying Bonded Pair of Peach-Rose & Pastel-Mint Parakeets with Outspread Flapping Wings)
   */
  function buildLoveBirdsRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const pairContainer = new THREE.Group();
    root.add(pairContainer);

    const paletteA =
      variantIdx % 2 === 0
        ? { body: 0xfb7185, chest: 0xfda4af, wing: 0xe11d48 }
        : { body: 0xf472b6, chest: 0xfbcfe8, wing: 0xdb2777 };
    const paletteB =
      variantIdx % 2 === 0
        ? { body: 0x34d399, chest: 0xa7f3d0, wing: 0x059669 }
        : { body: 0x38bdf8, chest: 0xbae6fd, wing: 0x0284c7 };

    const buildSingleFlyingBird = (
      pal: { body: number; chest: number; wing: number },
      offsetX: number,
      offsetZ: number,
    ) => {
      const birdRoot = new THREE.Group();
      birdRoot.position.set(offsetX, 0, offsetZ);

      const bodyMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.5 }),
      );
      const chestMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: pal.chest, roughness: 0.55 }),
      );
      const wingMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: pal.wing, roughness: 0.45 }),
      );

      // Streamlined flying bird body
      const torso = new THREE.Mesh(sphereGeo, bodyMat);
      torso.rotation.x = 0.25;
      torso.scale.set(0.115, 0.11, 0.19);
      torso.castShadow = true;
      birdRoot.add(torso);

      const breast = new THREE.Mesh(sphereGeo, chestMat);
      breast.position.set(0, -0.01, 0.075);
      breast.scale.set(0.095, 0.095, 0.115);
      birdRoot.add(breast);

      // Head
      const headG = new THREE.Group();
      headG.position.set(0, 0.08, 0.14);
      birdRoot.add(headG);

      const headMesh = new THREE.Mesh(sphereGeo, chestMat);
      headMesh.scale.set(0.09, 0.09, 0.095);
      headMesh.castShadow = true;
      headG.add(headMesh);

      // Cute rosy cheek blushes
      for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(sphereGeo, pinkAccentMat);
        cheek.position.set(side * 0.068, -0.01, 0.045);
        cheek.scale.set(0.025, 0.02, 0.02);
        headG.add(cheek);
      }

      // Curved golden beak
      const beak = new THREE.Mesh(coneGeo, goldBellMat);
      beak.position.set(0, -0.005, 0.098);
      beak.rotation.x = Math.PI * 0.52;
      beak.scale.set(0.028, 0.06, 0.028);
      headG.add(beak);

      addExpressiveEyes(headG, 0.058, 0.018, 0.065, 0.018);

      // Wide outspread flapping wings for clear aerial visibility
      const birdWings: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.09, 0.025, 0.02);

        const innerWing = new THREE.Mesh(boxGeo, wingMat);
        innerWing.position.set(side * 0.11, 0, -0.01);
        innerWing.scale.set(0.22, 0.022, 0.13);
        innerWing.castShadow = true;
        wingPivot.add(innerWing);

        const outerWingTip = new THREE.Mesh(sphereGeo, chestMat);
        outerWingTip.position.set(side * 0.22, 0, -0.02);
        outerWingTip.scale.set(0.08, 0.016, 0.055);
        wingPivot.add(outerWingTip);

        birdRoot.add(wingPivot);
        birdWings.push(wingPivot);
      }

      // Fanned flight tail feathers
      const tailMesh = new THREE.Mesh(boxGeo, wingMat);
      tailMesh.position.set(0, -0.015, -0.2);
      tailMesh.rotation.x = -0.12;
      tailMesh.scale.set(0.09, 0.018, 0.16);
      birdRoot.add(tailMesh);

      return { birdRoot, headG, birdWings };
    };

    const birdA = buildSingleFlyingBird(paletteA, -0.26, 0.05);
    const birdB = buildSingleFlyingBird(paletteB, 0.26, -0.05);
    pairContainer.add(birdA.birdRoot);
    pairContainer.add(birdB.birdRoot);

    const tailGroup = new THREE.Group();
    pairContainer.add(tailGroup);

    return {
      root,
      bodyGroup: birdA.birdRoot,
      headGroup: birdA.headG,
      tailGroup,
      legs: [],
      wings: birdA.birdWings,
      partnerBodyGroup: birdB.birdRoot,
      partnerHeadGroup: birdB.headG,
      partnerWings: birdB.birdWings,
    };
  }

  /**
   * 2. RABBIT (Snow-White, Cream, & Cinnamon Bunnies with Long Articulated Ears)
   */
  function buildRabbitRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.18;
    root.add(bodyGroup);

    const coatColors = [0xfdf8f5, 0xf5e6d3, 0xd97706];
    const furMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: coatColors[variantIdx % coatColors.length],
        roughness: 0.72,
      }),
    );
    const whitePuffMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.8,
      }),
    );

    // Chubby bunny body
    const torso = new THREE.Mesh(sphereGeo, furMat);
    torso.scale.set(0.16, 0.15, 0.22);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.12, 0.16);
    bodyGroup.add(headGroup);

    const headMesh = new THREE.Mesh(sphereGeo, furMat);
    headMesh.scale.set(0.125, 0.115, 0.13);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Pink twitching nose
    const nose = new THREE.Mesh(sphereGeo, pinkAccentMat);
    nose.position.set(0, 0.0, 0.125);
    nose.scale.set(0.025, 0.02, 0.02);
    headGroup.add(nose);

    addExpressiveEyes(headGroup, 0.075, 0.025, 0.095, 0.022);

    // Long articulated bunny ears
    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.055, 0.09, -0.01);
      earPivot.rotation.z = side * -0.18;
      earPivot.rotation.x = -0.15;

      const outerEar = new THREE.Mesh(sphereGeo, furMat);
      outerEar.position.set(0, 0.12, 0);
      outerEar.scale.set(0.036, 0.13, 0.024);
      outerEar.castShadow = true;
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(sphereGeo, pinkAccentMat);
      innerEar.position.set(0, 0.12, 0.01);
      innerEar.scale.set(0.022, 0.1, 0.016);
      earPivot.add(innerEar);

      headGroup.add(earPivot);
      ears.push(earPivot);
    }

    // Cotton-puff tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.04, -0.22);
    const tailPuff = new THREE.Mesh(sphereGeo, whitePuffMat);
    tailPuff.scale.setScalar(0.065);
    tailGroup.add(tailPuff);
    bodyGroup.add(tailGroup);

    // Four paws
    const legs: THREE.Object3D[] = [];
    const legOffsets = [
      [-0.085, -0.11, 0.11],
      [0.085, -0.11, 0.11],
      [-0.095, -0.11, -0.11],
      [0.095, -0.11, -0.11],
    ];
    for (const [lx, ly, lz] of legOffsets) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const paw = new THREE.Mesh(sphereGeo, furMat);
      paw.position.set(0, -0.03, 0.015);
      paw.scale.set(0.042, 0.045, 0.065);
      legPivot.add(paw);
      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }

    return {
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      earLeft: ears[0],
      earRight: ears[1],
      legs,
      wings: [],
    };
  }

  /**
   * 3. CAT (Cream-Tabby, Calico, & Tuxedo Kittens with Rose Collar & Gold Bell)
   */
  function buildCatRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.24;
    root.add(bodyGroup);

    const coatColors = [0xfde68a, 0xfafaf9, 0x334155];
    const accentColors = [0xd97706, 0xf97316, 0xf8fafc];
    const furMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: coatColors[variantIdx % coatColors.length],
        roughness: 0.65,
      }),
    );
    const patchMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: accentColors[variantIdx % accentColors.length],
        roughness: 0.65,
      }),
    );

    // Sleek kitten torso
    const torso = new THREE.Mesh(boxGeo, furMat);
    torso.scale.set(0.2, 0.19, 0.42);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Back calico/tabby saddle patch
    const patch = new THREE.Mesh(sphereGeo, patchMat);
    patch.position.set(0.02, 0.04, -0.02);
    patch.scale.set(0.105, 0.085, 0.14);
    bodyGroup.add(patch);

    // Head + Rose Collar & Gold Bell
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.14, 0.21);
    bodyGroup.add(headGroup);

    const collar = new THREE.Mesh(cylGeo, roseCollarMat);
    collar.position.set(0, -0.075, -0.02);
    collar.scale.set(0.095, 0.025, 0.095);
    headGroup.add(collar);

    const bell = new THREE.Mesh(sphereGeo, goldBellMat);
    bell.position.set(0, -0.09, 0.075);
    bell.scale.setScalar(0.028);
    headGroup.add(bell);

    const headMesh = new THREE.Mesh(sphereGeo, furMat);
    headMesh.scale.set(0.135, 0.125, 0.13);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    const muzzle = new THREE.Mesh(sphereGeo, patchMat);
    muzzle.position.set(0, -0.025, 0.11);
    muzzle.scale.set(0.065, 0.048, 0.055);
    headGroup.add(muzzle);

    const nose = new THREE.Mesh(sphereGeo, pinkAccentMat);
    nose.position.set(0, -0.005, 0.15);
    nose.scale.set(0.022, 0.016, 0.018);
    headGroup.add(nose);

    addExpressiveEyes(headGroup, 0.065, 0.022, 0.105, 0.024);

    // Pointed triangular cat ears
    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.08, 0.095, 0.0);
      earPivot.rotation.z = side * -0.25;
      const earCone = new THREE.Mesh(coneGeo, furMat);
      earCone.position.set(0, 0.045, 0);
      earCone.scale.set(0.048, 0.095, 0.038);
      earPivot.add(earCone);
      headGroup.add(earPivot);
      ears.push(earPivot);
    }

    // Tall curved cat tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.06, -0.2);
    const tailStem = new THREE.Mesh(cylGeo, patchMat);
    tailStem.position.set(0, 0.12, -0.05);
    tailStem.rotation.x = -0.38;
    tailStem.scale.set(0.028, 0.26, 0.028);
    tailGroup.add(tailStem);
    bodyGroup.add(tailGroup);

    // Articulated legs
    const legs: THREE.Object3D[] = [];
    const legCoords = [
      [-0.075, -0.08, 0.14],
      [0.075, -0.08, 0.14],
      [-0.075, -0.08, -0.14],
      [0.075, -0.08, -0.14],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const legLimb = new THREE.Mesh(cylGeo, furMat);
      legLimb.position.set(0, -0.08, 0);
      legLimb.scale.set(0.032, 0.16, 0.032);
      legPivot.add(legLimb);
      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }

    return {
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      earLeft: ears[0],
      earRight: ears[1],
      legs,
      wings: [],
    };
  }

  /**
   * 4. DOG (Golden Retriever & Cream Corgi Pups with Bouncy Trot & Wagging Tail)
   */
  function buildDogRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.28;
    root.add(bodyGroup);

    const isCorgi = variantIdx % 2 === 1;
    const coatMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: isCorgi ? 0xf59e0b : 0xfbbf24,
        roughness: 0.62,
      }),
    );
    const creamMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.68,
      }),
    );

    // Torso + white chest bib
    const torso = new THREE.Mesh(boxGeo, coatMat);
    torso.scale.set(0.25, 0.23, 0.48);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const chestBib = new THREE.Mesh(sphereGeo, creamMat);
    chestBib.position.set(0, -0.02, 0.2);
    chestBib.scale.set(0.13, 0.13, 0.11);
    bodyGroup.add(chestBib);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.17, 0.24);
    bodyGroup.add(headGroup);

    const collar = new THREE.Mesh(cylGeo, roseCollarMat);
    collar.position.set(0, -0.09, -0.03);
    collar.scale.set(0.115, 0.03, 0.115);
    headGroup.add(collar);

    const headMesh = new THREE.Mesh(sphereGeo, coatMat);
    headMesh.scale.set(0.155, 0.145, 0.155);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Snout & dark button nose
    const snout = new THREE.Mesh(boxGeo, creamMat);
    snout.position.set(0, -0.03, 0.14);
    snout.scale.set(0.11, 0.085, 0.12);
    headGroup.add(snout);

    const nose = new THREE.Mesh(sphereGeo, darkEyeMat);
    nose.position.set(0, 0.0, 0.205);
    nose.scale.set(0.03, 0.024, 0.026);
    headGroup.add(nose);

    // Happy pink tongue
    const tongue = new THREE.Mesh(sphereGeo, pinkAccentMat);
    tongue.position.set(0, -0.065, 0.165);
    tongue.rotation.x = 0.35;
    tongue.scale.set(0.028, 0.012, 0.045);
    headGroup.add(tongue);

    addExpressiveEyes(headGroup, 0.075, 0.032, 0.125, 0.026);

    // Ears (perky for corgi, floppy for golden retriever pup)
    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.11, 0.08, 0.0);
      if (isCorgi) {
        earPivot.rotation.z = side * -0.22;
        const earMesh = new THREE.Mesh(coneGeo, coatMat);
        earMesh.position.set(0, 0.065, 0);
        earMesh.scale.set(0.055, 0.12, 0.042);
        earPivot.add(earMesh);
      } else {
        earPivot.rotation.z = side * 0.32;
        const earMesh = new THREE.Mesh(boxGeo, coatMat);
        earMesh.position.set(side * 0.02, -0.065, 0.01);
        earMesh.scale.set(0.045, 0.13, 0.08);
        earPivot.add(earMesh);
      }
      headGroup.add(earPivot);
      ears.push(earPivot);
    }

    // Enthusiastic wagging tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.08, -0.23);
    const tailMesh = new THREE.Mesh(cylGeo, coatMat);
    tailMesh.position.set(0, 0.09, -0.06);
    tailMesh.rotation.x = -0.55;
    tailMesh.scale.set(0.036, 0.2, 0.036);
    tailGroup.add(tailMesh);
    bodyGroup.add(tailGroup);

    // Four legs
    const legs: THREE.Object3D[] = [];
    const legCoords = [
      [-0.09, -0.1, 0.16],
      [0.09, -0.1, 0.16],
      [-0.09, -0.1, -0.16],
      [0.09, -0.1, -0.16],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const legLimb = new THREE.Mesh(cylGeo, creamMat);
      legLimb.position.set(0, -0.09, 0);
      legLimb.scale.set(0.042, 0.18, 0.042);
      legPivot.add(legLimb);
      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }

    return {
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      earLeft: ears[0],
      earRight: ears[1],
      legs,
      wings: [],
    };
  }

  /**
   * 5. SQUIRREL (Russet-Chestnut Squirrel with Giant Fluffy S-Curved Bushy Tail)
   */
  function buildSquirrelRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.15;
    root.add(bodyGroup);

    const furColor = variantIdx % 2 === 0 ? 0xb45309 : 0x9a3412;
    const furMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.68 }),
    );
    const bellyMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 }),
    );

    const torso = new THREE.Mesh(sphereGeo, furMat);
    torso.scale.set(0.11, 0.115, 0.17);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(sphereGeo, bellyMat);
    belly.position.set(0, -0.015, 0.02);
    belly.scale.set(0.085, 0.09, 0.14);
    bodyGroup.add(belly);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.1, 0.13);
    bodyGroup.add(headGroup);

    const headMesh = new THREE.Mesh(sphereGeo, furMat);
    headMesh.scale.set(0.095, 0.09, 0.105);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    const nose = new THREE.Mesh(sphereGeo, pinkAccentMat);
    nose.position.set(0, -0.005, 0.105);
    nose.scale.setScalar(0.018);
    headGroup.add(nose);

    addExpressiveEyes(headGroup, 0.055, 0.02, 0.075, 0.019);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.055, 0.075, -0.01);
      const earMesh = new THREE.Mesh(sphereGeo, furMat);
      earMesh.scale.set(0.022, 0.04, 0.02);
      earPivot.add(earMesh);
      headGroup.add(earPivot);
      ears.push(earPivot);
    }

    // Oversized plush bushy squirrel tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.03, -0.14);

    const tailLower = new THREE.Mesh(sphereGeo, furMat);
    tailLower.position.set(0, 0.1, -0.06);
    tailLower.rotation.x = -0.35;
    tailLower.scale.set(0.085, 0.15, 0.095);
    tailLower.castShadow = true;
    tailGroup.add(tailLower);

    const tailUpper = new THREE.Mesh(sphereGeo, furMat);
    tailUpper.position.set(0, 0.22, -0.03);
    tailUpper.rotation.x = 0.25;
    tailUpper.scale.set(0.095, 0.12, 0.105);
    tailUpper.castShadow = true;
    tailGroup.add(tailUpper);

    bodyGroup.add(tailGroup);

    const legs: THREE.Object3D[] = [];
    const legCoords = [
      [-0.06, -0.08, 0.09],
      [0.06, -0.08, 0.09],
      [-0.065, -0.08, -0.09],
      [0.065, -0.08, -0.09],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const paw = new THREE.Mesh(sphereGeo, furMat);
      paw.position.set(0, -0.025, 0.01);
      paw.scale.set(0.03, 0.035, 0.05);
      legPivot.add(paw);
      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }

    return {
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      earLeft: ears[0],
      earRight: ears[1],
      legs,
      wings: [],
    };
  }

  /**
   * 6. RAT / CUTE FIELD MOUSE (Velvet-Gray & Cream Pocket Mouse with Round Pink Ears)
   */
  function buildRatRig(variantIdx: number): ArticulatedAnimalRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.11;
    root.add(bodyGroup);

    const coatColor = variantIdx % 2 === 0 ? 0x94a3b8 : 0xe2e8f0;
    const furMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.62 }),
    );

    // Teardrop mouse body
    const torso = new THREE.Mesh(sphereGeo, furMat);
    torso.scale.set(0.095, 0.09, 0.145);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Head with tapered snout
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.045, 0.12);
    bodyGroup.add(headGroup);

    const headMesh = new THREE.Mesh(sphereGeo, furMat);
    headMesh.scale.set(0.075, 0.07, 0.095);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    const nose = new THREE.Mesh(sphereGeo, pinkAccentMat);
    nose.position.set(0, -0.005, 0.098);
    nose.scale.setScalar(0.018);
    headGroup.add(nose);

    addExpressiveEyes(headGroup, 0.045, 0.018, 0.062, 0.017);

    // Big round Mickey-style pink-lined ears
    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.058, 0.055, -0.01);
      earPivot.rotation.y = side * 0.35;

      const outerDisk = new THREE.Mesh(sphereGeo, furMat);
      outerDisk.scale.set(0.048, 0.048, 0.014);
      earPivot.add(outerDisk);

      const innerDisk = new THREE.Mesh(sphereGeo, pinkAccentMat);
      innerDisk.position.z = 0.006;
      innerDisk.scale.set(0.034, 0.034, 0.012);
      earPivot.add(innerDisk);

      headGroup.add(earPivot);
      ears.push(earPivot);
    }

    // Slender pink tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.01, -0.13);
    const tailStem = new THREE.Mesh(cylGeo, pinkAccentMat);
    tailStem.position.set(0, 0.02, -0.09);
    tailStem.rotation.x = -1.35;
    tailStem.scale.set(0.012, 0.18, 0.012);
    tailGroup.add(tailStem);
    bodyGroup.add(tailGroup);

    // Tiny paws
    const legs: THREE.Object3D[] = [];
    const legCoords = [
      [-0.05, -0.065, 0.07],
      [0.05, -0.065, 0.07],
      [-0.055, -0.065, -0.07],
      [0.055, -0.065, -0.07],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, ly, lz);
      const paw = new THREE.Mesh(sphereGeo, pinkAccentMat);
      paw.position.set(0, -0.015, 0.008);
      paw.scale.set(0.022, 0.022, 0.036);
      legPivot.add(paw);
      bodyGroup.add(legPivot);
      legs.push(legPivot);
    }

    return {
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      earLeft: ears[0],
      earRight: ears[1],
      legs,
      wings: [],
    };
  }

  function buildRigForSpecies(
    species: CuteAnimalSpecies,
    variantIdx: number,
  ): ArticulatedAnimalRig {
    switch (species) {
      case 'lovebirds':
        return buildLoveBirdsRig(variantIdx);
      case 'rabbit':
        return buildRabbitRig(variantIdx);
      case 'cat':
        return buildCatRig(variantIdx);
      case 'dog':
        return buildDogRig(variantIdx);
      case 'squirrel':
        return buildSquirrelRig(variantIdx);
      case 'rat':
        return buildRatRig(variantIdx);
    }
  }

  // Zone-Matched Habitat Placements across Central Plaza, Meadows, and Gardens
  const topiaryCenterA = castleLocalToWorld(18.5, 36.5);
  const topiaryCenterB = castleLocalToWorld(27.5, 32.5);
  const conservatoryGarden = castleLocalToWorld(13.5, 37.8);

  const HABITAT_SPAWNS: ReadonlyArray<{
    species: CuteAnimalSpecies;
    x: number;
    z: number;
    radius: number;
  }> = [
    // --- CENTRAL PLAZA LAWNS, PLANTERS & BENCHES ---
    { species: 'lovebirds', x: -11.5, z: 12.5, radius: 11.5 },
    { species: 'lovebirds', x: 12.5, z: -11.0, radius: 11.5 },
    { species: 'lovebirds', x: 13.5, z: 11.5, radius: 11.5 },
    { species: 'dog', x: -18.0, z: 8.5, radius: 9.5 },
    { species: 'dog', x: 16.5, z: -15.5, radius: 9.5 },
    { species: 'cat', x: -14.0, z: -13.5, radius: 7.5 },
    { species: 'cat', x: 17.5, z: 4.5, radius: 7.5 },
    { species: 'squirrel', x: -20.5, z: -4.0, radius: 12.0 },
    { species: 'squirrel', x: 14.5, z: 18.0, radius: 12.0 },
    { species: 'rat', x: 9.5, z: -17.5, radius: 10.5 },
    { species: 'rat', x: -9.5, z: 18.5, radius: 10.5 },

    // --- EMERALD MEADOWS & PROMENADE LAWNS SURROUNDING CENTRAL PLAZA ---
    { species: 'rabbit', x: -32.0, z: -18.0, radius: 10.5 },
    { species: 'rabbit', x: 30.0, z: -24.0, radius: 10.5 },
    { species: 'rabbit', x: -24.0, z: 34.0, radius: 9.5 },
    { species: 'rabbit', x: 26.0, z: 32.0, radius: 9.5 },
    { species: 'dog', x: -36.0, z: 14.0, radius: 11.5 },
    { species: 'dog', x: 34.0, z: -10.0, radius: 11.5 },
    { species: 'squirrel', x: -28.0, z: 22.0, radius: 13.0 },
    { species: 'squirrel', x: 28.0, z: 18.0, radius: 13.0 },
    { species: 'rat', x: -24.0, z: -12.0, radius: 11.0 },
    { species: 'rat', x: 24.0, z: -14.0, radius: 11.0 },

    // --- PASTEL DREAM CASTLE & COUTURE ROSE GARDENS ---
    { species: 'lovebirds', x: 74.0, z: 12.0, radius: 12.5 },
    { species: 'lovebirds', x: 86.0, z: 42.0, radius: 12.5 },
    { species: 'cat', x: 72.5, z: 24.0, radius: 8.0 },
    { species: 'cat', x: 82.0, z: 46.0, radius: 8.0 },
    { species: 'rabbit', x: 94.0, z: 38.0, radius: 8.5 },
    { species: 'dog', x: 64.0, z: 8.0, radius: 9.5 },

    // --- HEARTLINE BOTANICAL GARDENS & MEADOWS ---
    { species: 'rabbit', x: 52.0, z: 68.0, radius: 8.0 },
    { species: 'lovebirds', x: 62.0, z: 74.0, radius: 11.5 },
    { species: 'cat', x: 58.0, z: 64.0, radius: 7.5 },
    { species: 'squirrel', x: 42.0, z: 54.0, radius: 12.0 },

    // --- ENCHANTED TOPIARY GARDEN & CONSERVATORY GROUNDS ---
    {
      species: 'lovebirds',
      x: conservatoryGarden.x,
      z: conservatoryGarden.z,
      radius: 9.5,
    },
    {
      species: 'rabbit',
      x: topiaryCenterA.x,
      z: topiaryCenterA.z,
      radius: 5.5,
    },
    {
      species: 'squirrel',
      x: topiaryCenterB.x,
      z: topiaryCenterB.z,
      radius: 9.5,
    },
    {
      species: 'rat',
      x: topiaryCenterA.x + 2.5,
      z: topiaryCenterA.z - 2.0,
      radius: 8.5,
    },
    {
      species: 'rat',
      x: topiaryCenterB.x - 2.0,
      z: topiaryCenterB.z + 2.0,
      radius: 8.5,
    },
  ];

  const animals: AnimalInstance[] = [];

  // Chase & Catch Telemetry State
  let squirrelsCaught = 0;
  let ratsCaught = 0;
  let activePrompt: CritterChasePromptState | null = null;
  let recentCatchBanner: CritterCatchBannerState | null = null;
  let recentCatchBannerTimer = 0;
  const catchImmunityById = new Map<string, number>();

  function pickRandomPointInHabitat(
    center: THREE.Vector2,
    radius: number,
  ): THREE.Vector2 {
    for (let attempt = 0; attempt < 6; attempt++) {
      const angle = rng() * Math.PI * 2;
      const dist = (0.2 + rng() * 0.8) * radius;
      const nx = center.x + Math.cos(angle) * dist;
      const nz = center.y + Math.sin(angle) * dist;
      // Avoid Central Plaza inner fountain basin (radius < 6.8m)
      if (Math.hypot(nx, nz) < 7.2) continue;
      const h = getTerrainHeight(nx, nz);
      if (h >= 0.6) {
        return new THREE.Vector2(nx, nz);
      }
    }
    return center.clone();
  }

  HABITAT_SPAWNS.forEach((spawn, idx) => {
    const rig = buildRigForSpecies(spawn.species, idx);
    const center = new THREE.Vector2(spawn.x, spawn.z);
    const startPt = pickRandomPointInHabitat(center, spawn.radius * 0.6);
    const groundY = Math.max(0.4, getTerrainHeight(startPt.x, startPt.y));
    const isLoveBirds = spawn.species === 'lovebirds';
    const initialAgl = isLoveBirds ? 2.1 + rng() * 2.2 : 0;
    const startY = groundY + initialAgl;

    const targetPt = pickRandomPointInHabitat(center, spawn.radius);
    const initialYaw = Math.atan2(
      targetPt.x - startPt.x,
      targetPt.y - startPt.y,
    );

    rig.root.position.set(startPt.x, startY, startPt.y);
    rig.root.rotation.y = initialYaw;
    group.add(rig.root);

    const speedBySpecies: Record<CuteAnimalSpecies, number> = {
      lovebirds: 3.15,
      rabbit: 1.55,
      cat: 1.25,
      dog: 1.85,
      squirrel: 1.95,
      rat: 1.65,
    };

    const headHeightBySpecies: Record<CuteAnimalSpecies, number> = {
      lovebirds: 0.35,
      rabbit: 0.52,
      cat: 0.58,
      dog: 0.66,
      squirrel: 0.46,
      rat: 0.36,
    };

    const isFleeingCritter =
      spawn.species === 'squirrel' || spawn.species === 'rat';

    animals.push({
      id: `${spawn.species}-${idx}`,
      species: spawn.species,
      rig,
      habitatCenter: center,
      roamRadius: spawn.radius,
      currentPos: new THREE.Vector3(startPt.x, startY, startPt.y),
      targetPos: targetPt,
      facingYaw: initialYaw,
      targetYaw: initialYaw,
      moveSpeed: speedBySpecies[spawn.species] * (0.92 + rng() * 0.18),
      turnSpeed: isLoveBirds ? 3.8 : 5.8,
      state: isLoveBirds || rng() > 0.35 ? 'WANDER' : 'IDLE_FORAGE',
      stateTimer: 2.0 + rng() * 3.5,
      greetCooldown: 0,
      stridePhase: rng() * Math.PI * 2,
      hopHeight:
        spawn.species === 'rabbit'
          ? 0.16
          : spawn.species === 'squirrel'
            ? 0.11
            : 0.03,
      isHopper: spawn.species === 'rabbit' || spawn.species === 'squirrel',
      isFleeingCritter,
      headHeightOffset: headHeightBySpecies[spawn.species],
      flightAltitudeAgl: initialAgl,
      targetFlightAltitudeAgl: isLoveBirds ? 1.8 + rng() * 2.5 : 0,
      bankRoll: 0,
      pitchAngle: 0,
      orbitAngle: rng() * Math.PI * 2,
      fleeZigZagSeed: rng() * Math.PI * 2,
    });
  });

  const _heartSpawnPos = new THREE.Vector3();

  function triggerCritterCatch(
    animal: AnimalInstance,
    playerWorldPos: THREE.Vector3,
    isAudioMuted: boolean,
  ): void {
    if (animal.species !== 'squirrel' && animal.species !== 'rat') return;
    animal.state = 'CAUGHT_BY_PLAYER';
    animal.stateTimer = 1.25;
    animal.greetCooldown = 6.0;
    catchImmunityById.set(animal.id, 5.5);

    // Ensure the critter sits at a clean ground spot ~1.25m away from Harsha (never clipping into her body/back)
    const dxFromPlayer = animal.currentPos.x - playerWorldPos.x;
    const dzFromPlayer = animal.currentPos.z - playerWorldPos.z;
    const distFromPlayer = Math.hypot(dxFromPlayer, dzFromPlayer);
    const awayAngle =
      distFromPlayer > 0.05
        ? Math.atan2(dxFromPlayer, dzFromPlayer)
        : animal.facingYaw;
    if (distFromPlayer < 1.25) {
      const safeX = playerWorldPos.x + Math.sin(awayAngle) * 1.25;
      const safeZ = playerWorldPos.z + Math.cos(awayAngle) * 1.25;
      const safeY = Math.max(0.35, getTerrainHeight(safeX, safeZ));
      animal.currentPos.set(safeX, safeY, safeZ);
    }

    if (animal.species === 'squirrel') {
      squirrelsCaught += 1;
    } else {
      ratsCaught += 1;
    }
    const totalCaught = squirrelsCaught + ratsCaught;
    const critterTitle =
      animal.species === 'squirrel'
        ? 'Caught a Playful Squirrel!'
        : 'Caught a Cute Field Rat!';

    recentCatchBanner = {
      id: `${animal.id}-${totalCaught}`,
      species: animal.species,
      title: critterTitle,
      subtitle: `Squirrels: ${squirrelsCaught} · Field Rats: ${ratsCaught} · Total Caught: ${totalCaught}`,
      totalCaught,
    };
    recentCatchBannerTimer = 3.8;

    _heartSpawnPos.set(
      animal.currentPos.x,
      animal.currentPos.y + animal.headHeightOffset + 0.25,
      animal.currentPos.z,
    );
    spawnHeartBurst(_heartSpawnPos, 5);

    if (!isAudioMuted) {
      audioSynth.playCritterCaught(animal.species);
    }
  }

  function tryCatchNearbyCritter(
    playerWorldPos: THREE.Vector3,
    isAudioMuted = false,
  ): boolean {
    let bestCritter: AnimalInstance | null = null;
    let bestDistSq = 2.85 * 2.85;

    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      if (!a.isFleeingCritter || a.state === 'CAUGHT_BY_PLAYER') continue;
      if ((catchImmunityById.get(a.id) ?? 0) > 0) continue;
      const dx = playerWorldPos.x - a.currentPos.x;
      const dz = playerWorldPos.z - a.currentPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestCritter = a;
      }
    }

    if (bestCritter) {
      triggerCritterCatch(bestCritter, playerWorldPos, isAudioMuted);
      return true;
    }
    return false;
  }

  function animateLoveBirdWings(
    rig: ArticulatedAnimalRig,
    flapAngle: number,
  ): void {
    if (rig.wings[0]) rig.wings[0].rotation.z = -flapAngle;
    if (rig.wings[1]) rig.wings[1].rotation.z = flapAngle;
    if (rig.partnerWings?.[0]) rig.partnerWings[0].rotation.z = -flapAngle;
    if (rig.partnerWings?.[1]) rig.partnerWings[1].rotation.z = flapAngle;
  }

  function update(
    dt: number,
    elapsedTime: number,
    playerWorldPos: THREE.Vector3,
    isAudioMuted = false,
  ): void {
    if (recentCatchBannerTimer > 0) {
      recentCatchBannerTimer = Math.max(0, recentCatchBannerTimer - dt);
      if (recentCatchBannerTimer <= 0) {
        recentCatchBanner = null;
      }
    }

    // 1. Update active floating 3D heart particles
    for (let i = 0; i < heartPool.length; i++) {
      const p = heartPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age < 0) {
        p.mesh.visible = false;
        continue;
      }
      if (p.age >= p.duration) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      const u = p.age / p.duration;
      const popIn = Math.min(1, u * 4.5);
      const fadeOut = 1 - Math.pow(u, 2.2);
      const scale = p.baseScale * popIn * fadeOut;

      p.mesh.position.set(
        p.origin.x +
          p.driftX * u +
          Math.sin(elapsedTime * 4.2 + p.phaseOffset) * 0.06,
        p.origin.y + p.age * p.riseSpeed,
        p.origin.z +
          p.driftZ * u +
          Math.cos(elapsedTime * 4.2 + p.phaseOffset) * 0.06,
      );
      p.mesh.rotation.y = elapsedTime * 2.4 + p.phaseOffset;
      p.mesh.scale.setScalar(Math.max(0.001, scale));
    }

    let nearestFleeingCritter: AnimalInstance | null = null;
    let nearestFleeingDistSq = 6.2 * 6.2;

    // 2. Update each roaming animal instance
    for (let i = 0; i < animals.length; i++) {
      const animal = animals[i];
      if (animal.greetCooldown > 0) {
        animal.greetCooldown = Math.max(0, animal.greetCooldown - dt);
      }
      const prevImmunity = catchImmunityById.get(animal.id) ?? 0;
      if (prevImmunity > 0) {
        catchImmunityById.set(animal.id, Math.max(0, prevImmunity - dt));
      }

      const dxPlayer = playerWorldPos.x - animal.currentPos.x;
      const dzPlayer = playerWorldPos.z - animal.currentPos.z;
      const distPlayerSq = dxPlayer * dxPlayer + dzPlayer * dzPlayer;

      // Distance cull animation beyond 125m
      if (distPlayerSq > 125 * 125) {
        animal.rig.root.visible = false;
        continue;
      }
      animal.rig.root.visible = true;

      // =======================================================================
      // A. SQUIRREL & RAT: Startle & Flee Away When Player Comes Near (< 6.2m)
      // =======================================================================
      if (animal.isFleeingCritter) {
        const isCatchImmune = (catchImmunityById.get(animal.id) ?? 0) > 0;

        if (animal.state === 'CAUGHT_BY_PLAYER') {
          animal.stateTimer -= dt;
          animal.stridePhase += dt * 16.0;

          // Bounce happily in place on the ground facing Harsha (never locked to Harsha's body/back)
          const groundY = Math.max(
            0.35,
            getTerrainHeight(animal.currentPos.x, animal.currentPos.z),
          );
          const bounceY = Math.abs(Math.sin(animal.stridePhase)) * 0.24;
          animal.currentPos.y = groundY;
          animal.facingYaw = Math.atan2(dxPlayer, dzPlayer);

          animal.rig.root.position.set(
            animal.currentPos.x,
            groundY + bounceY,
            animal.currentPos.z,
          );
          animal.rig.root.rotation.set(
            0,
            animal.facingYaw + Math.sin(animal.stridePhase * 0.8) * 0.28,
            0,
          );
          animal.rig.bodyGroup.rotation.x = -0.22;
          animal.rig.tailGroup.rotation.y =
            Math.sin(animal.stridePhase * 2.2) * 0.65;

          if (animal.stateTimer <= 0) {
            // Immediately scamper away after being caught and released!
            animal.state = 'FLEE_PLAYER';
            animal.rig.bodyGroup.rotation.x = 0;
            animal.facingYaw = Math.atan2(-dxPlayer, -dzPlayer);
            animal.stateTimer = 3.5;
          }
          continue;
        }

        // Startle into FLEE_PLAYER when Harsha comes within 6.2m (NO heart particles!)
        if (distPlayerSq <= 6.2 * 6.2) {
          if (animal.state !== 'FLEE_PLAYER') {
            animal.state = 'FLEE_PLAYER';
            animal.stateTimer = 3.2;
            if (!isAudioMuted && animal.greetCooldown <= 0) {
              audioSynth.playStartleFlee(animal.species as 'squirrel' | 'rat');
              animal.greetCooldown = 1.8;
            }
          } else {
            animal.stateTimer = Math.max(animal.stateTimer, 1.5);
          }

          // Track nearest catchable fleeing critter for the chase & catch HUD prompt
          if (!isCatchImmune && distPlayerSq < nearestFleeingDistSq) {
            nearestFleeingDistSq = distPlayerSq;
            nearestFleeingCritter = animal;
          }

          // Auto-catch if Harsha runs right onto the fleeing squirrel/rat (<= 1.35m) and it's not in post-catch release immunity
          if (!isCatchImmune && distPlayerSq <= 1.35 * 1.35) {
            triggerCritterCatch(animal, playerWorldPos, isAudioMuted);
            continue;
          }
        }

        if (animal.state === 'FLEE_PLAYER') {
          animal.stateTimer -= dt;
          if (animal.stateTimer <= 0 && distPlayerSq > 7.5 * 7.5) {
            animal.state = 'WANDER';
            animal.rig.bodyGroup.rotation.x = 0;
            animal.targetPos = pickRandomPointInHabitat(
              animal.habitatCenter,
              animal.roamRadius,
            );
            animal.stateTimer = 3.0 + rng() * 3.0;
            continue;
          }

          // Direction directly away from Harsha + playful zig-zag evasion
          const awayYaw = Math.atan2(-dxPlayer, -dzPlayer);
          const zigZag =
            Math.sin(elapsedTime * 4.6 + animal.fleeZigZagSeed) * 0.58;
          let desiredFleeYaw = awayYaw + zigZag;

          // Soft tether to extended habitat radius so they don't run off the island or into the fountain
          const distFromHabitat = Math.hypot(
            animal.currentPos.x - animal.habitatCenter.x,
            animal.currentPos.z - animal.habitatCenter.y,
          );
          const maxChaseRadius = animal.roamRadius * 1.65;
          if (distFromHabitat > maxChaseRadius) {
            const backToCenterYaw = Math.atan2(
              animal.habitatCenter.x - animal.currentPos.x,
              animal.habitatCenter.y - animal.currentPos.z,
            );
            // Steer tangentially back into habitat away from player
            const tangentOffset =
              shortestYawDelta(awayYaw, backToCenterYaw) >= 0 ? 1.15 : -1.15;
            desiredFleeYaw = backToCenterYaw + tangentOffset * 0.45;
          }

          const yawDiff = shortestYawDelta(animal.facingYaw, desiredFleeYaw);
          animal.facingYaw += yawDiff * dampAlpha(10.5, dt);

          // Fast scurry speed (4.35 - 4.75 m/s) so Harsha can chase and catch them!
          const fleeSpeed = animal.species === 'squirrel' ? 4.65 : 4.45;
          let nextX =
            animal.currentPos.x + Math.sin(animal.facingYaw) * fleeSpeed * dt;
          let nextZ =
            animal.currentPos.z + Math.cos(animal.facingYaw) * fleeSpeed * dt;

          // Keep outside Central Plaza fountain basin
          if (Math.hypot(nextX, nextZ) < 7.2) {
            const pushOutAngle = Math.atan2(nextX, nextZ);
            nextX = Math.sin(pushOutAngle) * 7.4;
            nextZ = Math.cos(pushOutAngle) * 7.4;
          }

          const nextY = Math.max(0.35, getTerrainHeight(nextX, nextZ));
          animal.currentPos.set(nextX, nextY, nextZ);

          animal.stridePhase += dt * 24.0;
          const dashHop =
            Math.abs(Math.sin(animal.stridePhase)) *
            (animal.species === 'squirrel' ? 0.14 : 0.05);

          animal.rig.root.position.set(nextX, nextY + dashHop, nextZ);
          animal.rig.root.rotation.y = animal.facingYaw;
          animal.rig.bodyGroup.rotation.x = 0.14;

          const limbSwing = Math.sin(animal.stridePhase) * 0.75;
          if (animal.rig.legs.length === 4) {
            animal.rig.legs[0].rotation.x = -limbSwing;
            animal.rig.legs[1].rotation.x = -limbSwing;
            animal.rig.legs[2].rotation.x = limbSwing;
            animal.rig.legs[3].rotation.x = limbSwing;
          }
          animal.rig.tailGroup.rotation.y =
            Math.sin(animal.stridePhase * 1.4) * 0.45;
          continue;
        }
      }

      // =======================================================================
      // B. LOVE BIRDS: Continuous 3D Aerial Flight, Banking, & Swooping
      // =======================================================================
      if (animal.species === 'lovebirds') {
        // Trigger aerial heart-loop greeting when Harsha is nearby (< 5.0m horizontal)
        if (
          distPlayerSq <= 5.0 * 5.0 &&
          animal.state !== 'GREET_PLAYER' &&
          animal.greetCooldown <= 0
        ) {
          animal.state = 'GREET_PLAYER';
          animal.stateTimer = 3.2;
          animal.greetCooldown = 6.5;
          animal.orbitAngle = Math.atan2(
            animal.currentPos.x - playerWorldPos.x,
            animal.currentPos.z - playerWorldPos.z,
          );

          _heartSpawnPos.set(
            animal.currentPos.x,
            animal.currentPos.y + 0.25,
            animal.currentPos.z,
          );
          spawnHeartBurst(_heartSpawnPos, 4);

          if (!isAudioMuted) {
            audioSynth.playGreeting('lovebirds');
          }
        }

        animal.stateTimer -= dt;
        animal.stridePhase += dt * 22.0;

        // Rapid continuous wing flapping in flight
        const flapAngle = 0.15 + Math.sin(animal.stridePhase) * 0.72;
        animateLoveBirdWings(animal.rig, flapAngle);

        if (animal.state === 'GREET_PLAYER') {
          // Fly in an affectionate aerial circle around Harsha at ~1.85m above ground
          animal.orbitAngle += dt * 2.25;
          const orbitRadius = 1.85;
          const nextX =
            playerWorldPos.x + Math.sin(animal.orbitAngle) * orbitRadius;
          const nextZ =
            playerWorldPos.z + Math.cos(animal.orbitAngle) * orbitRadius;
          const groundY = Math.max(0.35, getTerrainHeight(nextX, nextZ));
          const targetFlyY =
            groundY + 1.85 + Math.sin(elapsedTime * 3.6) * 0.25;

          animal.currentPos.x = nextX;
          animal.currentPos.z = nextZ;
          animal.currentPos.y +=
            (targetFlyY - animal.currentPos.y) * dampAlpha(6.0, dt);

          // Tangent flight direction along the circle
          animal.facingYaw = animal.orbitAngle + Math.PI * 0.5;
          animal.bankRoll += (-0.38 - animal.bankRoll) * dampAlpha(6.0, dt);

          animal.rig.root.position.copy(animal.currentPos);
          animal.rig.root.rotation.set(0.08, animal.facingYaw, animal.bankRoll);

          if (animal.stateTimer <= 0) {
            animal.state = 'WANDER';
            animal.targetPos = pickRandomPointInHabitat(
              animal.habitatCenter,
              animal.roamRadius,
            );
            animal.targetFlightAltitudeAgl = 2.0 + rng() * 2.4;
            animal.stateTimer = 4.0 + rng() * 4.0;
          }
          continue;
        }

        // Standard 3D Aerial Flight Across Habitat
        const toX = animal.targetPos.x - animal.currentPos.x;
        const toZ = animal.targetPos.y - animal.currentPos.z;
        const distToTarget = Math.hypot(toX, toZ);

        if (distToTarget < 0.85 || animal.stateTimer <= 0) {
          animal.targetPos = pickRandomPointInHabitat(
            animal.habitatCenter,
            animal.roamRadius,
          );
          animal.targetFlightAltitudeAgl = 1.7 + rng() * 2.7;
          animal.stateTimer = 3.5 + rng() * 4.5;
        }

        animal.targetYaw = Math.atan2(toX, toZ);
        const yawDiff = shortestYawDelta(animal.facingYaw, animal.targetYaw);
        animal.facingYaw += yawDiff * dampAlpha(animal.turnSpeed, dt);

        const stepDist = animal.moveSpeed * dt;
        const nextX =
          animal.currentPos.x + Math.sin(animal.facingYaw) * stepDist;
        const nextZ =
          animal.currentPos.z + Math.cos(animal.facingYaw) * stepDist;
        const groundY = Math.max(0.35, getTerrainHeight(nextX, nextZ));

        animal.flightAltitudeAgl +=
          (animal.targetFlightAltitudeAgl - animal.flightAltitudeAgl) *
          dampAlpha(1.8, dt);
        const swoopWave =
          Math.sin(elapsedTime * 1.9 + animal.fleeZigZagSeed) * 0.42;
        const nextY = groundY + animal.flightAltitudeAgl + swoopWave;

        const climbDelta = nextY - animal.currentPos.y;
        animal.currentPos.set(nextX, nextY, nextZ);

        // Smooth aerodynamic roll banking and pitch
        const targetBank = THREE.MathUtils.clamp(-yawDiff * 0.55, -0.52, 0.52);
        const targetPitch = THREE.MathUtils.clamp(
          -climbDelta * 2.5,
          -0.32,
          0.32,
        );
        animal.bankRoll +=
          (targetBank - animal.bankRoll) * dampAlpha(6.5, dt);
        animal.pitchAngle +=
          (targetPitch - animal.pitchAngle) * dampAlpha(6.5, dt);

        animal.rig.root.position.copy(animal.currentPos);
        animal.rig.root.rotation.set(
          animal.pitchAngle,
          animal.facingYaw,
          animal.bankRoll,
        );

        // Partner bird subtle bobbing offset in formation
        if (animal.rig.partnerBodyGroup) {
          animal.rig.partnerBodyGroup.position.y =
            Math.sin(elapsedTime * 3.4 + i) * 0.08;
        }
        continue;
      }

      // =======================================================================
      // C. FRIENDLY GROUND ANIMALS (Rabbits, Cats, Dogs): Greet with Hearts
      // =======================================================================
      if (
        !animal.isFleeingCritter &&
        distPlayerSq <= 3.8 * 3.8 &&
        animal.state !== 'GREET_PLAYER' &&
        animal.greetCooldown <= 0
      ) {
        animal.state = 'GREET_PLAYER';
        animal.stateTimer = 2.6;
        animal.greetCooldown = 6.5;

        _heartSpawnPos.set(
          animal.currentPos.x,
          animal.currentPos.y + animal.headHeightOffset,
          animal.currentPos.z,
        );
        spawnHeartBurst(_heartSpawnPos, 3);

        if (!isAudioMuted) {
          audioSynth.playGreeting(animal.species);
        }
      }

      animal.stateTimer -= dt;

      if (animal.state === 'GREET_PLAYER') {
        // Turn affectionately toward Harsha
        animal.targetYaw = Math.atan2(dxPlayer, dzPlayer);
        const yawDiff = shortestYawDelta(animal.facingYaw, animal.targetYaw);
        animal.facingYaw += yawDiff * dampAlpha(8.0, dt);

        animal.stridePhase += dt * 14.0;
        const happyBounce = Math.abs(Math.sin(animal.stridePhase)) * 0.11;
        const groundY = Math.max(
          0.35,
          getTerrainHeight(animal.currentPos.x, animal.currentPos.z),
        );
        animal.currentPos.y = groundY;
        animal.rig.root.position.set(
          animal.currentPos.x,
          groundY + happyBounce,
          animal.currentPos.z,
        );
        animal.rig.root.rotation.y = animal.facingYaw;

        animal.rig.headGroup.rotation.x =
          -0.22 + Math.sin(animal.stridePhase * 1.3) * 0.12;
        animal.rig.headGroup.rotation.z =
          Math.sin(animal.stridePhase * 0.9) * 0.16;
        animal.rig.tailGroup.rotation.y =
          Math.sin(animal.stridePhase * 2.2) * 0.55;

        if (animal.stateTimer <= 0) {
          animal.state = 'WANDER';
          animal.targetPos = pickRandomPointInHabitat(
            animal.habitatCenter,
            animal.roamRadius,
          );
          animal.stateTimer = 3.0 + rng() * 3.5;
        }
        continue;
      }

      if (animal.state === 'IDLE_FORAGE') {
        // Gentle breathing, sniffing, or ear twitching
        animal.stridePhase += dt * 3.2;
        const groundY = Math.max(
          0.35,
          getTerrainHeight(animal.currentPos.x, animal.currentPos.z),
        );
        animal.currentPos.y = groundY;
        animal.rig.root.position.set(
          animal.currentPos.x,
          groundY,
          animal.currentPos.z,
        );
        animal.rig.bodyGroup.rotation.x = 0;

        animal.rig.headGroup.rotation.x =
          0.18 + Math.sin(animal.stridePhase * 1.4) * 0.14;
        animal.rig.headGroup.rotation.y =
          Math.sin(animal.stridePhase * 0.75) * 0.28;
        animal.rig.headGroup.rotation.z = 0;
        animal.rig.tailGroup.rotation.y =
          Math.sin(animal.stridePhase * 1.6) * 0.22;

        if (animal.rig.earLeft && animal.rig.earRight) {
          const twitch = Math.sin(animal.stridePhase * 2.5) * 0.12;
          animal.rig.earLeft.rotation.x = -0.1 + twitch;
          animal.rig.earRight.rotation.x = -0.1 - twitch;
        }

        for (let l = 0; l < animal.rig.legs.length; l++) {
          animal.rig.legs[l].rotation.x = 0;
        }

        if (animal.stateTimer <= 0) {
          animal.state = 'WANDER';
          animal.targetPos = pickRandomPointInHabitat(
            animal.habitatCenter,
            animal.roamRadius,
          );
          animal.stateTimer = 3.5 + rng() * 4.5;
        }
        continue;
      }

      // WANDER STATE: Move toward targetPos along terrain height
      const toX = animal.targetPos.x - animal.currentPos.x;
      const toZ = animal.targetPos.y - animal.currentPos.z;
      const distToTarget = Math.hypot(toX, toZ);

      if (distToTarget < 0.45 || animal.stateTimer <= 0) {
        animal.state = 'IDLE_FORAGE';
        animal.stateTimer = 1.4 + rng() * 2.8;
        continue;
      }

      animal.targetYaw = Math.atan2(toX, toZ);
      const yawDiff = shortestYawDelta(animal.facingYaw, animal.targetYaw);
      animal.facingYaw += yawDiff * dampAlpha(animal.turnSpeed, dt);

      const stepDist = Math.min(distToTarget, animal.moveSpeed * dt);
      const nextX =
        animal.currentPos.x + Math.sin(animal.facingYaw) * stepDist;
      const nextZ =
        animal.currentPos.z + Math.cos(animal.facingYaw) * stepDist;
      const nextY = Math.max(0.35, getTerrainHeight(nextX, nextZ));

      animal.currentPos.set(nextX, nextY, nextZ);
      animal.stridePhase += dt * (animal.moveSpeed * 6.5);

      const hopArc = animal.isHopper
        ? Math.abs(Math.sin(animal.stridePhase)) * animal.hopHeight
        : Math.abs(Math.sin(animal.stridePhase * 2)) * animal.hopHeight;

      animal.rig.root.position.set(nextX, nextY + hopArc, nextZ);
      animal.rig.root.rotation.y = animal.facingYaw;
      animal.rig.bodyGroup.rotation.x = 0;

      // Articulated limbs, tail wag, and head bob while walking/hopping
      const swing = Math.sin(animal.stridePhase);
      if (animal.rig.legs.length === 4) {
        if (animal.isHopper) {
          animal.rig.legs[0].rotation.x = -swing * 0.45;
          animal.rig.legs[1].rotation.x = -swing * 0.45;
          animal.rig.legs[2].rotation.x = swing * 0.55;
          animal.rig.legs[3].rotation.x = swing * 0.55;
        } else {
          animal.rig.legs[0].rotation.x = swing * 0.48;
          animal.rig.legs[1].rotation.x = -swing * 0.48;
          animal.rig.legs[2].rotation.x = -swing * 0.48;
          animal.rig.legs[3].rotation.x = swing * 0.48;
        }
      }

      animal.rig.headGroup.rotation.x = Math.cos(animal.stridePhase * 2) * 0.08;
      animal.rig.headGroup.rotation.y = 0;
      animal.rig.headGroup.rotation.z = 0;
      animal.rig.tailGroup.rotation.y =
        Math.sin(animal.stridePhase * 1.5) *
        (animal.species === 'dog' ? 0.42 : 0.24);
    }

    if (nearestFleeingCritter) {
      const distMeters = Math.sqrt(nearestFleeingDistSq);
      activePrompt = {
        id: nearestFleeingCritter.id,
        species: nearestFleeingCritter.species as 'squirrel' | 'rat',
        label:
          nearestFleeingCritter.species === 'squirrel'
            ? 'Playful Squirrel'
            : 'Cute Field Rat',
        distanceMeters: distMeters,
        canCatchNow: distMeters <= 2.85,
      };
    } else {
      activePrompt = null;
    }
  }

  function getChaseHudState(): CritterChaseHudState {
    return {
      activePrompt,
      recentCatchBanner,
      squirrelsCaught,
      ratsCaught,
      totalCaught: squirrelsCaught + ratsCaught,
    };
  }

  function dispose(): void {
    audioSynth.dispose();
    tracker.dispose();
  }

  return {
    group,
    animalCount: animals.length,
    update,
    tryCatchNearbyCritter,
    getChaseHudState,
    dispose,
  };
}
