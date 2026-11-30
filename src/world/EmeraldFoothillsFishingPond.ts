import * as THREE from 'three';
import { PlayerAvatarBundle } from './PlayerCharacter';
import {
  createBeveledBoxGeometry,
  createHeartShape2D,
} from './ProceduralKit';
import {
  EMERALD_POND_POS,
  dampValue,
  easeOutCubic,
  mulberry32,
} from './terrainMath';

export interface CollectibleFishVariety {
  id: string;
  name: string;
  rarity: string;
  primaryColorHex: string;
  accentColorHex: string;
  primaryColor: number;
  accentColor: number;
  finColor: number;
  keepsakeTitle: string;
  keepsakeMessage: string;
  catchLocation: string;
  catchHabitatNote: string;
}

export const EMERALD_POND_FISH_VARIETIES: ReadonlyArray<CollectibleFishVariety> = [
  {
    id: 'rose-gold-heart-koi',
    name: 'Rose-Gold Heart Koi',
    rarity: 'Romantic Keepsake • Blossom Scale',
    primaryColorHex: '#fb7185',
    accentColorHex: '#fde047',
    primaryColor: 0xfb7185,
    accentColor: 0xfde047,
    finColor: 0xffe4e6,
    keepsakeTitle: 'Keepsake I • The Blossom Promise',
    keepsakeMessage:
      'Every ripple on this quiet pond reminds me how effortlessly my heart found its home with you, Harsha.',
    catchLocation: 'Emerald Foothills Fishing Pond • Southwest Cedar Pier',
    catchHabitatNote:
      'Caught gliding beneath the floating pink lotus blooms near the pier lantern in the Emerald Foothills.',
  },
  {
    id: 'starlight-mandarin-goby',
    name: 'Starlight Mandarin Goby',
    rarity: 'Luminous Keepsake • Twilight Fin',
    primaryColorHex: '#38bdf8',
    accentColorHex: '#f472b6',
    primaryColor: 0x38bdf8,
    accentColor: 0xf472b6,
    finColor: 0xe0f2fe,
    keepsakeTitle: 'Keepsake II • Beneath the Same Stars',
    keepsakeMessage:
      'Even in the quietest corners of this world, you are the brightest constellation in my sky.',
    catchLocation: 'Emerald Foothills Fishing Pond • Lantern-Lit Shoreline',
    catchHabitatNote:
      'Caught in the shimmering twilight reflection along the mossy southwest boulders of the Emerald Foothills Pond.',
  },
  {
    id: 'sunburst-amber-carp',
    name: 'Sunburst Amber Carp',
    rarity: 'Golden-Hour Keepsake • Sunlit Crest',
    primaryColorHex: '#f59e0b',
    accentColorHex: '#fef08a',
    primaryColor: 0xf59e0b,
    accentColor: 0xfef08a,
    finColor: 0xffedd5,
    keepsakeTitle: 'Keepsake III • Warmth of Our Days',
    keepsakeMessage:
      'Like golden sunlight resting on calm water, your smile turns every ordinary moment into magic.',
    catchLocation: 'Emerald Foothills Fishing Pond • Sunlit Reed Shallows',
    catchHabitatNote:
      'Caught among the warm golden-hour cattail reeds beside the wicker tackle basket at the Emerald Foothills.',
  },
  {
    id: 'moonbeam-pearl-minnow',
    name: 'Moonbeam Pearl Minnow',
    rarity: 'Silver-Mist Keepsake • Whisper Scale',
    primaryColorHex: '#c084fc',
    accentColorHex: '#f8fafc',
    primaryColor: 0xc084fc,
    accentColor: 0xf8fafc,
    finColor: 0xf3e8ff,
    keepsakeTitle: 'Keepsake IV • Quiet Forever',
    keepsakeMessage:
      'Side by side on a little wooden pier—anywhere with you is my favorite place to be, Mandu.',
    catchLocation: 'Emerald Foothills Fishing Pond • Couples’ Pier Bench Cove',
    catchHabitatNote:
      'Caught in the calm silver-mist ripples directly beneath the cedar pier bench in the Emerald Foothills.',
  },
  {
    id: 'emerald-heartfin-trout',
    name: 'Emerald Heartfin Trout',
    rarity: 'Foothills Legend • Crown Jewel of the Pond',
    primaryColorHex: '#34d399',
    accentColorHex: '#fb7185',
    primaryColor: 0x34d399,
    accentColor: 0xfb7185,
    finColor: 0xa7f3d0,
    keepsakeTitle: 'Keepsake V • The Heart of the Foothills',
    keepsakeMessage:
      'From the deepest emerald waters to the highest castle towers, every piece of this dream world belongs to you.',
    catchLocation: 'Emerald Foothills Fishing Pond • Deep Emerald Spring Channel',
    catchHabitatNote:
      'Caught in the deep crystal-emerald spring currents at the heart of the Emerald Foothills Fishing Pond.',
  },
];

const COLLECTED_FISH_STORAGE_KEY = 'heart_island_collected_fish_v1';
const sharedDiscoveredFishSet = new Set<string>();
const collectedFishListeners = new Set<(ids: string[]) => void>();

function loadPersistedCollectedFish() {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(COLLECTED_FISH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (
            typeof id === 'string' &&
            EMERALD_POND_FISH_VARIETIES.some((v) => v.id === id)
          ) {
            sharedDiscoveredFishSet.add(id);
          }
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}
loadPersistedCollectedFish();

function notifyCollectedFishListeners() {
  const snapshot = Array.from(sharedDiscoveredFishSet);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        COLLECTED_FISH_STORAGE_KEY,
        JSON.stringify(snapshot),
      );
    } catch {
      // Ignore storage errors
    }
  }
  collectedFishListeners.forEach((cb) => cb(snapshot));
}

export function getCollectedFishIds(): string[] {
  return Array.from(sharedDiscoveredFishSet);
}

export function recordCollectedFishId(fishId: string): void {
  if (!sharedDiscoveredFishSet.has(fishId)) {
    sharedDiscoveredFishSet.add(fishId);
    notifyCollectedFishListeners();
  }
}

export function subscribeCollectedFishIds(
  listener: (ids: string[]) => void,
): () => void {
  collectedFishListeners.add(listener);
  listener(Array.from(sharedDiscoveredFishSet));
  return () => {
    collectedFishListeners.delete(listener);
  };
}

export type FishingPondPhase =
  | 'IDLE'
  | 'CASTING'
  | 'WAITING_FOR_BITE'
  | 'BITE_REELING'
  | 'CAUGHT_SHOWCASE';

export interface EmeraldFishingPondHudState {
  nearPier: boolean;
  distanceToPierMeters: number;
  phase: FishingPondPhase;
  statusHint: string;
  /**
   * 0.0 = hook/fish out at the cast point in deep water
   * 1.0 = hook/fish reeled all the way back to the pier!
   * When fish pulls away, reelProgress reverses back toward 0.0.
   * Pressing Spacebar continuously pulls the hook & fish back toward 1.0!
   */
  reelProgress: number;
  hookDistanceMeters: number;
  isFishPullingBack: boolean;
  hookedFishVariety: CollectibleFishVariety | null;
  lastCatch: CollectibleFishVariety | null;
  discoveredFishIds: string[];
  totalFishCaught: number;
}

export interface FishingCameraFocus {
  active: boolean;
  camWorldPos: THREE.Vector3;
  lookWorldPos: THREE.Vector3;
  playerPos: THREE.Vector3;
  playerYaw: number;
  blendAlpha: number;
}

export interface EmeraldFoothillsFishingPondBundle {
  group: THREE.Group;
  setAvatar: (avatar: PlayerAvatarBundle) => void;
  isActive: () => boolean;
  getCameraFocus: () => FishingCameraFocus | null;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    isAudioMuted: boolean,
  ) => void;
  handlePrimaryAction: (
    playerPos: THREE.Vector3,
    isAudioMuted: boolean,
  ) => boolean;
  pumpReel: (isAudioMuted: boolean) => boolean;
  cancelFishing: () => void;
  getHudState: () => EmeraldFishingPondHudState;
  dispose: () => void;
}

interface SwimmingFishInstance {
  varietyIndex: number;
  root: THREE.Group;
  tailPivot: THREE.Group;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  orbitSpeed: number;
  orbitPhase: number;
  centerX: number;
  centerZ: number;
  depthOffset: number;
}

interface WaterSplashDroplet {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function createEmeraldFoothillsFishingPond(): EmeraldFoothillsFishingPondBundle {
  const group = new THREE.Group();
  group.name = 'EmeraldFoothillsFishingPond';
  group.position.set(
    EMERALD_POND_POS.x,
    EMERALD_POND_POS.y,
    EMERALD_POND_POS.z,
  );

  let linkedAvatar: PlayerAvatarBundle | null = null;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const rng = mulberry32(88421);
  const POND_RADIUS = EMERALD_POND_POS.radius; // 7.2m
  const WATER_Y = 0.06; // relative to EMERALD_POND_POS.y (4.40m -> 4.46m world)
  const PIER_DECK_Y = 0.24; // 4.64m plank center, 4.67m top deck surface

  // Shared materials
  const waterBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b2e2b,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const waterSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.82,
    }),
  );

  const waterInnerGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );

  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x57655c,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const mossyStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f624d,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );

  const woodPlankMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c4d2b,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );

  const darkTimberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4a2c18,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );

  const wickerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29255,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.42,
      metalness: 0.78,
    }),
  );

  const brassReelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.3,
      metalness: 0.75,
    }),
  );

  const lanternGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.05,
    }),
  );

  const lilyPadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const lotusPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.18,
      roughness: 0.5,
      metalness: 0.05,
    }),
  );

  const reedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d7c0f,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  const cattailHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3419,
      roughness: 0.9,
    }),
  );

  // 1. Pond Bed & Reflective Emerald Water Surface
  const bedGeo = trackGeo(new THREE.CircleGeometry(POND_RADIUS + 0.35, 48));
  bedGeo.rotateX(-Math.PI / 2);
  const bedMesh = new THREE.Mesh(bedGeo, waterBedMat);
  bedMesh.position.y = 0.01;
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  const waterGeo = trackGeo(new THREE.CircleGeometry(POND_RADIUS, 48));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterSurfaceMat);
  waterMesh.position.y = WATER_Y;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  const innerShimmerGeo = trackGeo(
    new THREE.RingGeometry(1.1, POND_RADIUS * 0.72, 40),
  );
  innerShimmerGeo.rotateX(-Math.PI / 2);
  const innerShimmerMesh = new THREE.Mesh(innerShimmerGeo, waterInnerGlowMat);
  innerShimmerMesh.position.y = WATER_Y + 0.008;
  group.add(innerShimmerMesh);

  // 2. Mossy Shoreline Boulders & Cattail Reeds
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 1));
  const pebbleGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 1));
  const reedStemGeo = trackGeo(
    new THREE.CylinderGeometry(0.022, 0.032, 1.15, 6),
  );
  const cattailGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 8));

  const rockCount = 32;
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const rx = Math.cos(angle) * (POND_RADIUS + 0.15 + (rng() - 0.5) * 0.4);
    const rz = Math.sin(angle) * (POND_RADIUS + 0.15 + (rng() - 0.5) * 0.4);
    // Keep the North pier entrance completely open & unobstructed
    if (Math.abs(rx) < 2.4 && rz < -POND_RADIUS * 0.62) {
      continue;
    }

    const rock = new THREE.Mesh(
      i % 3 === 0 ? pebbleGeo : boulderGeo,
      i % 2 === 0 ? mossyStoneMat : stoneMat,
    );
    const sx = 0.75 + rng() * 1.15;
    const sy = 0.45 + rng() * 0.65;
    const sz = 0.75 + rng() * 1.1;
    rock.scale.set(sx, sy, sz);
    rock.position.set(rx, sy * 0.18, rz);
    rock.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    // Add clusters of shoreline reeds near alternating rocks (away from pier view)
    if (i % 4 === 1 && rz > -3.5) {
      const reedCluster = new THREE.Group();
      reedCluster.position.set(
        Math.cos(angle) * (POND_RADIUS - 0.25),
        WATER_Y,
        Math.sin(angle) * (POND_RADIUS - 0.25),
      );
      for (let r = 0; r < 4; r++) {
        const stem = new THREE.Mesh(reedStemGeo, reedMat);
        const hScale = 0.78 + rng() * 0.45;
        stem.scale.set(1, hScale, 1);
        stem.position.set(
          (rng() - 0.5) * 0.42,
          0.52 * hScale,
          (rng() - 0.5) * 0.42,
        );
        stem.rotation.set((rng() - 0.5) * 0.18, 0, (rng() - 0.5) * 0.18);
        reedCluster.add(stem);

        if (r < 2) {
          const head = new THREE.Mesh(cattailGeo, cattailHeadMat);
          head.position.set(
            stem.position.x,
            0.92 * hScale,
            stem.position.z,
          );
          head.rotation.copy(stem.rotation);
          reedCluster.add(head);
        }
      }
      group.add(reedCluster);
    }
  }

  // 3. Floating Lily Pads & Romantic Lotus Blooms
  const lilyPadGeo = trackGeo(
    new THREE.CylinderGeometry(
      0.46,
      0.46,
      0.02,
      18,
      1,
      false,
      0.15,
      Math.PI * 1.88,
    ),
  );
  const lotusBudGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.18, 7));
  const lilyPads: THREE.Group[] = [];

  const lilyCoords: ReadonlyArray<[number, number, boolean]> = [
    [-3.4, -2.6, true],
    [-4.1, -1.5, false],
    [3.6, -2.1, true],
    [4.4, -0.9, false],
    [-2.8, 3.5, true],
    [2.7, 3.8, true],
    [3.5, 2.9, false],
    [-4.6, 1.8, false],
    [0.8, 4.7, true],
  ];

  for (let i = 0; i < lilyCoords.length; i++) {
    const [lx, lz, hasBloom] = lilyCoords[i];
    const padGroup = new THREE.Group();
    padGroup.position.set(lx, WATER_Y + 0.014, lz);
    padGroup.rotation.y = rng() * Math.PI * 2;

    const padMesh = new THREE.Mesh(lilyPadGeo, lilyPadMat);
    const padScale = 0.78 + rng() * 0.45;
    padMesh.scale.set(padScale, 1, padScale);
    padGroup.add(padMesh);

    if (hasBloom) {
      const bloomGroup = new THREE.Group();
      bloomGroup.position.y = 0.02;
      for (let p = 0; p < 6; p++) {
        const petal = new THREE.Mesh(lotusBudGeo, lotusPetalMat);
        const pAngle = (p / 6) * Math.PI * 2;
        petal.position.set(
          Math.cos(pAngle) * 0.06,
          0.06,
          Math.sin(pAngle) * 0.06,
        );
        petal.rotation.z = -Math.cos(pAngle) * 0.45;
        petal.rotation.x = Math.sin(pAngle) * 0.45;
        bloomGroup.add(petal);
      }
      padGroup.add(bloomGroup);
    }

    group.add(padGroup);
    lilyPads.push(padGroup);
  }

  // 4. Cozy Wooden Pier (North Shoreline extending South toward pond center: localZ from -8.4m to -2.2m)
  const pierGroup = new THREE.Group();
  pierGroup.name = 'CozyWoodenFishingPier';
  group.add(pierGroup);

  const PIER_WIDTH = 2.45;
  const PIER_START_Z = -8.4;
  const PIER_END_Z = -2.2;
  const PIER_LEN = PIER_END_Z - PIER_START_Z; // 6.2m

  // Timber support pilings
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.65, 10));
  const pilingZPositions = [-8.0, -6.1, -4.2, -2.4];
  for (const pz of pilingZPositions) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(pilingGeo, darkTimberMat);
      post.position.set(side * (PIER_WIDTH * 0.45), PIER_DECK_Y * 0.65, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      pierGroup.add(post);
    }
  }

  // Longitudinal stringer beams under planks
  const stringerGeo = trackGeo(
    createBeveledBoxGeometry(0.14, 0.12, PIER_LEN, 0.02),
  );
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(stringerGeo, darkTimberMat);
    beam.position.set(
      side * (PIER_WIDTH * 0.42),
      PIER_DECK_Y - 0.07,
      (PIER_START_Z + PIER_END_Z) * 0.5,
    );
    pierGroup.add(beam);
  }

  // Individual beveled cedar deck planks
  const plankCount = 18;
  const plankGeo = trackGeo(
    createBeveledBoxGeometry(PIER_WIDTH, 0.065, 0.29, 0.015),
  );
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1);
    const pz = THREE.MathUtils.lerp(PIER_START_Z + 0.18, PIER_END_Z - 0.18, t);
    const plank = new THREE.Mesh(plankGeo, woodPlankMat);
    plank.position.set(0, PIER_DECK_Y, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }

  // 4A. Cozy Wooden Bench on the West side of the pier (localX = -0.78, localZ = -5.2)
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-0.76, PIER_DECK_Y + 0.03, -5.2);
  benchGroup.rotation.y = Math.PI / 2;
  const benchSeatGeo = trackGeo(
    createBeveledBoxGeometry(1.45, 0.07, 0.46, 0.015),
  );
  const benchBackGeo = trackGeo(
    createBeveledBoxGeometry(1.45, 0.36, 0.06, 0.015),
  );
  const benchLegGeo = trackGeo(
    createBeveledBoxGeometry(0.1, 0.36, 0.44, 0.015),
  );

  const seatMesh = new THREE.Mesh(benchSeatGeo, woodPlankMat);
  seatMesh.position.y = 0.36;
  seatMesh.castShadow = true;
  benchGroup.add(seatMesh);

  const backMesh = new THREE.Mesh(benchBackGeo, woodPlankMat);
  backMesh.position.set(0, 0.58, -0.2);
  backMesh.rotation.x = -0.14;
  backMesh.castShadow = true;
  benchGroup.add(backMesh);

  for (const lx of [-0.58, 0.58]) {
    const leg = new THREE.Mesh(benchLegGeo, darkTimberMat);
    leg.position.set(lx, 0.18, 0);
    leg.castShadow = true;
    benchGroup.add(leg);
  }
  pierGroup.add(benchGroup);

  // 4B. Hanging Warm Lantern Post at the front-right corner of the pier (localX = +1.05, localZ = -2.45)
  const lanternPostGroup = new THREE.Group();
  lanternPostGroup.position.set(1.05, PIER_DECK_Y, -2.45);
  const postPoleGeo = trackGeo(
    new THREE.CylinderGeometry(0.065, 0.08, 2.35, 10),
  );
  const postArmGeo = trackGeo(
    createBeveledBoxGeometry(0.62, 0.07, 0.07, 0.015),
  );
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.2, 0.16, 6));
  const lanternCoreGeo = trackGeo(
    new THREE.CylinderGeometry(0.11, 0.09, 0.25, 8),
  );

  const poleMesh = new THREE.Mesh(postPoleGeo, darkTimberMat);
  poleMesh.position.y = 1.17;
  poleMesh.castShadow = true;
  lanternPostGroup.add(poleMesh);

  const armMesh = new THREE.Mesh(postArmGeo, darkTimberMat);
  armMesh.position.set(-0.24, 2.26, 0);
  lanternPostGroup.add(armMesh);

  const lanternCage = new THREE.Group();
  lanternCage.position.set(-0.48, 2.02, 0);
  const capMesh = new THREE.Mesh(lanternCapGeo, ironMat);
  capMesh.position.y = 0.17;
  lanternCage.add(capMesh);

  const lanternGlass = new THREE.Mesh(lanternCoreGeo, lanternGlassMat);
  lanternCage.add(lanternGlass);

  const lanternLight = new THREE.PointLight(0xfbbf24, 1.85, 14.0, 1.8);
  lanternLight.position.set(0, -0.05, 0);
  lanternCage.add(lanternLight);

  lanternPostGroup.add(lanternCage);
  pierGroup.add(lanternPostGroup);

  // 4C. Woven Wicker Tackle Basket & Active Bamboo Fishing Rod with Spinning Reel Wheel
  const tackleGroup = new THREE.Group();
  tackleGroup.position.set(-0.82, PIER_DECK_Y + 0.03, -2.65);

  const basketBodyGeo = trackGeo(
    createBeveledBoxGeometry(0.54, 0.34, 0.38, 0.04),
  );
  const basketLidGeo = trackGeo(
    createBeveledBoxGeometry(0.58, 0.06, 0.42, 0.02),
  );
  const basketMesh = new THREE.Mesh(basketBodyGeo, wickerMat);
  basketMesh.position.y = 0.17;
  basketMesh.castShadow = true;
  tackleGroup.add(basketMesh);

  const lidMesh = new THREE.Mesh(basketLidGeo, woodPlankMat);
  lidMesh.position.y = 0.35;
  lidMesh.rotation.z = 0.04;
  tackleGroup.add(lidMesh);

  // Heart clasp emblem on the wicker tackle basket
  const heartShape = createHeartShape2D(0.08);
  const heartClaspGeo = trackGeo(
    new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.025,
      bevelEnabled: false,
    }),
  );
  const heartClaspMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    }),
  );
  const claspMesh = new THREE.Mesh(heartClaspGeo, heartClaspMat);
  claspMesh.position.set(0, 0.24, 0.19);
  tackleGroup.add(claspMesh);
  pierGroup.add(tackleGroup);

  // Active Bamboo Fishing Rod + Spinning Brass Reel Crank (mounted directly in `group` so it seamlessly moves from the tackle basket into Harsha's hands!)
  const rodRestLocalPos = new THREE.Vector3(-0.47, PIER_DECK_Y + 0.31, -2.5);
  const rodPivot = new THREE.Group();
  rodPivot.position.copy(rodRestLocalPos);
  rodPivot.rotation.set(0.72, 0.12, 0);
  const rodShaftGeo = trackGeo(
    new THREE.CylinderGeometry(0.012, 0.03, 2.55, 8),
  );
  rodShaftGeo.translate(0, 1.15, 0);
  const rodGripGeo = trackGeo(
    new THREE.CylinderGeometry(0.034, 0.034, 0.42, 10),
  );
  rodGripGeo.translate(0, 0.12, 0);
  const rodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.55,
      metalness: 0.1,
    }),
  );
  const corkGripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const rodMesh = new THREE.Mesh(rodShaftGeo, rodMat);
  rodMesh.castShadow = true;
  const rodGripMesh = new THREE.Mesh(rodGripGeo, corkGripMat);
  rodPivot.add(rodMesh, rodGripMesh);

  // Brass Reel Spool & Crank Handle on the Rod (spins forward when pressing Space, spins backward when hook reverses!)
  const reelSpoolGroup = new THREE.Group();
  reelSpoolGroup.position.set(0.042, 0.36, 0.045);
  const reelDrumGeo = trackGeo(
    new THREE.CylinderGeometry(0.058, 0.058, 0.052, 12),
  );
  reelDrumGeo.rotateZ(Math.PI / 2);
  const reelCrankArmGeo = trackGeo(
    createBeveledBoxGeometry(0.02, 0.12, 0.02, 0.004),
  );
  const reelDrumMesh = new THREE.Mesh(reelDrumGeo, brassReelMat);
  const reelCrankMesh = new THREE.Mesh(reelCrankArmGeo, ironMat);
  reelCrankMesh.position.set(0.038, 0.045, 0);
  reelSpoolGroup.add(reelDrumMesh, reelCrankMesh);
  rodPivot.add(reelSpoolGroup);

  const rodTipAnchor = new THREE.Object3D();
  rodTipAnchor.position.set(0, 2.4, 0);
  rodPivot.add(rodTipAnchor);
  group.add(rodPivot);

  // 5. Five Visible 3D Swimming Koi / Fish matching the 5 Collectible Varieties
  const fishBodyGeo = trackGeo(new THREE.SphereGeometry(0.16, 12, 10));
  fishBodyGeo.scale(0.65, 0.58, 1.65);
  const fishTailGeo = trackGeo(new THREE.ConeGeometry(0.12, 0.24, 5));
  fishTailGeo.rotateX(Math.PI / 2);
  fishTailGeo.translate(0, 0, -0.12);
  const dorsalFinGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.14, 4));
  dorsalFinGeo.rotateX(-0.45);

  const swimmingFish: SwimmingFishInstance[] = [];

  for (let i = 0; i < EMERALD_POND_FISH_VARIETIES.length; i++) {
    const v = EMERALD_POND_FISH_VARIETIES[i];
    const fishRoot = new THREE.Group();

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: v.primaryColor,
        emissive: v.primaryColor,
        emissiveIntensity: 0.28,
        roughness: 0.25,
        metalness: 0.15,
      }),
    );
    const finMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: v.accentColor,
        emissive: v.accentColor,
        emissiveIntensity: 0.22,
        roughness: 0.35,
      }),
    );

    const bodyMesh = new THREE.Mesh(fishBodyGeo, bodyMat);
    fishRoot.add(bodyMesh);

    const dorsalMesh = new THREE.Mesh(dorsalFinGeo, finMat);
    dorsalMesh.position.set(0, 0.09, -0.02);
    fishRoot.add(dorsalMesh);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.22);
    const tailMesh = new THREE.Mesh(fishTailGeo, finMat);
    tailPivot.add(tailMesh);
    fishRoot.add(tailPivot);

    const orbitAngle = (i / EMERALD_POND_FISH_VARIETIES.length) * Math.PI * 2;
    const inst: SwimmingFishInstance = {
      varietyIndex: i,
      root: fishRoot,
      tailPivot,
      orbitRadiusX: 1.55 + (i % 3) * 1.15,
      orbitRadiusZ: 1.35 + ((i + 1) % 3) * 1.05,
      orbitSpeed: 0.42 + (i % 2) * 0.14,
      orbitPhase: orbitAngle,
      centerX: (rng() - 0.5) * 1.6,
      centerZ: 0.4 + (rng() - 0.5) * 1.6,
      depthOffset: -0.035 - (i % 3) * 0.015,
    };

    group.add(fishRoot);
    swimmingFish.push(inst);
  }

  // 6. 3D Fishing Bobber & Silver Hook Assembly, Diegetic Tension Ring, Water Splash Droplets, Dynamic Fishing Line & Leaping Fish
  const bobberGroup = new THREE.Group();
  bobberGroup.visible = false;
  const bobberTopGeo = trackGeo(
    new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  );
  const bobberBotGeo = trackGeo(
    new THREE.SphereGeometry(
      0.11,
      12,
      8,
      0,
      Math.PI * 2,
      Math.PI * 0.5,
      Math.PI * 0.5,
    ),
  );
  const bobberPinGeo = trackGeo(
    new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6),
  );
  const hookBendGeo = trackGeo(
    new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI * 1.25),
  );
  const hookMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
    }),
  );
  const bobberRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  );
  const bobberCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    }),
  );
  const bobberTop = new THREE.Mesh(bobberTopGeo, bobberRedMat);
  const bobberBot = new THREE.Mesh(bobberBotGeo, bobberCreamMat);
  const bobberPin = new THREE.Mesh(bobberPinGeo, bobberRedMat);
  bobberPin.position.y = 0.08;
  const silverHook = new THREE.Mesh(hookBendGeo, hookMat);
  silverHook.position.set(0, -0.14, 0);
  silverHook.rotation.z = Math.PI;
  bobberGroup.add(bobberTop, bobberBot, bobberPin, silverHook);
  group.add(bobberGroup);

  // Diegetic 3D glowing water-surface tension ring around the bobber/hook
  const tensionRingGeo = trackGeo(new THREE.RingGeometry(0.28, 0.36, 32));
  tensionRingGeo.rotateX(-Math.PI / 2);
  const tensionRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  const tensionRingMesh = new THREE.Mesh(tensionRingGeo, tensionRingMat);
  tensionRingMesh.position.y = WATER_Y + 0.015;
  tensionRingMesh.visible = false;
  group.add(tensionRingMesh);

  // Expanding water ripple rings around the bobber / hooked fish
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.16, 0.23, 28));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMats: THREE.MeshBasicMaterial[] = [];
  const rippleMeshes: THREE.Mesh[] = [];
  for (let r = 0; r < 2; r++) {
    const rMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x99f6e4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const rMesh = new THREE.Mesh(rippleGeo, rMat);
    rMesh.position.y = WATER_Y + 0.012;
    rMesh.visible = false;
    group.add(rMesh);
    rippleMats.push(rMat);
    rippleMeshes.push(rMesh);
  }

  // 18 Glistening 3D Water Splash Droplets around the bobber & struggling koi
  const dropletGeo = trackGeo(new THREE.SphereGeometry(0.032, 6, 6));
  const dropletMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xccfbf1,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const splashDroplets: WaterSplashDroplet[] = [];
  for (let d = 0; d < 18; d++) {
    const dMesh = new THREE.Mesh(dropletGeo, dropletMat);
    dMesh.visible = false;
    group.add(dMesh);
    splashDroplets.push({
      mesh: dMesh,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.45,
    });
  }
  let nextDropletCursor = 0;

  const spawnWaterSplash = (
    localX: number,
    localZ: number,
    count: number,
    upwardSpeed = 2.2,
    spreadSpeed = 1.15,
  ) => {
    for (let i = 0; i < count; i++) {
      const drop = splashDroplets[nextDropletCursor % splashDroplets.length];
      nextDropletCursor += 1;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * spreadSpeed;
      drop.mesh.position.set(
        localX + Math.cos(ang) * 0.08,
        WATER_Y + 0.04,
        localZ + Math.sin(ang) * 0.08,
      );
      drop.vel.set(
        Math.cos(ang) * spd,
        upwardSpeed * (0.65 + Math.random() * 0.55),
        Math.sin(ang) * spd,
      );
      drop.life = 0;
      drop.maxLife = 0.34 + Math.random() * 0.22;
      drop.mesh.scale.setScalar(0.8 + Math.random() * 0.65);
      drop.mesh.visible = true;
    }
  };

  // Dynamic curved fishing line between rodTipAnchor and bobberGroup
  const LINE_SEGMENTS = 18;
  const linePositions = new Float32Array((LINE_SEGMENTS + 1) * 3);
  const lineGeo = trackGeo(new THREE.BufferGeometry());
  lineGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(linePositions, 3),
  );
  const lineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const fishingLine = new THREE.Line(lineGeo, lineMat);
  fishingLine.visible = false;
  fishingLine.frustumCulled = false;
  group.add(fishingLine);

  // Leaping celebration fish mesh (jumps from pier water edge onto pier on catch)
  const leapFishGroup = new THREE.Group();
  leapFishGroup.visible = false;
  const leapBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xfb7185,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    }),
  );
  const leapFinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfde047,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
  );
  const leapBody = new THREE.Mesh(fishBodyGeo, leapBodyMat);
  const leapTail = new THREE.Mesh(fishTailGeo, leapFinMat);
  leapTail.position.z = -0.22;
  const leapDorsal = new THREE.Mesh(dorsalFinGeo, leapFinMat);
  leapDorsal.position.set(0, 0.09, -0.02);
  leapFishGroup.add(leapBody, leapTail, leapDorsal);
  leapFishGroup.scale.setScalar(1.35);
  group.add(leapFishGroup);

  // 7. Procedural Web Audio Sound Effects for Casting, Reel Crank Ticks, Hook Reverse Pull & Catch Fanfare
  let audioCtx: AudioContext | null = null;
  let lastReelClickAudioTime = 0;

  const ensureAudioCtx = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctor) {
        audioCtx = new Ctor();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  };

  const playFishingCue = (
    type:
      | 'cast'
      | 'nibble'
      | 'bite_alert'
      | 'reel_click'
      | 'catch_success'
      | 'hook_escape',
    isMuted: boolean,
  ) => {
    if (isMuted) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'cast') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      osc.frequency.setValueAtTime(190, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.46);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.32);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.36);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.54);
    } else if (type === 'nibble') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'reel_click') {
      if (now - lastReelClickAudioTime < 0.055) return;
      lastReelClickAudioTime = now;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      // Pitch rises as the hook gets closer to the pier!
      const pitch = 520 + reelProgress * 440;
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.18, now + 0.045);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (type === 'bite_alert') {
      const freqs = [659.25, 880.0];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + idx * 0.08;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.085, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    } else if (type === 'catch_success') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + idx * 0.085;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.08, t0 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      });
    } else if (type === 'hook_escape') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(195, now + 0.25);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  };

  // 8. Interactive Continuous Spacebar Reel-In, Real 3D Hook-Reverse & Player Pier Immersion State Machine
  let phase: FishingPondPhase = 'IDLE';
  let phaseTimer = 0;
  let waitDuration = 2.0;
  let nextNibbleTime = 0.85;
  let splashTimer = 0;

  // 0.0 = far cast point in deep water, 1.0 = reeled all the way in to the pier edge
  let reelProgress = 0.32;
  let hookedFishIndex = 0;
  let timeSinceLastPump = 99;
  let rodPumpImpulse = 0;
  let isFishPullingBack = false;
  let nearPier = false;
  let distanceToPierMeters = 99;
  let statusHint = 'Press [E] to Cast Line';
  let lastCatch: CollectibleFishVariety | null = null;
  const discoveredSet = sharedDiscoveredFishSet;
  let totalFishCaught = discoveredSet.size;
  let nextVarietyCursor = 0;

  // Exact pier fishing stance for Harsha: standing on the front center of the wooden pier facing South (yaw = 0) across the pond
  const pierFishingPlayerWorldPos = new THREE.Vector3(
    EMERALD_POND_POS.x,
    EMERALD_POND_POS.y + 0.27,
    EMERALD_POND_POS.z - 2.65,
  );
  const camWorldPos = new THREE.Vector3();
  const lookWorldPos = new THREE.Vector3();

  // Cast origin (deep water) and Pier Landed point (right in front of Harsha's rod at pier edge)
  const castLandingLocal = new THREE.Vector3(0.15, WATER_Y, 2.35);
  const pierWaterEdgeLocal = new THREE.Vector3(0.0, WATER_Y, -1.75);
  const bobberCurrentLocal = new THREE.Vector3(0, PIER_DECK_Y + 0.8, -2.2);
  const leapOriginLocal = new THREE.Vector3();
  const rodTipLocalPos = new THREE.Vector3();
  const tempWorldVec = new THREE.Vector3();
  const handWorldVec = new THREE.Vector3();

  const syncRodAttachmentToHandOrBasket = () => {
    if (phase === 'IDLE') {
      rodPivot.position.copy(rodRestLocalPos);
      rodPivot.rotation.set(0.72, 0.12, 0);
      return;
    }
    if (linkedAvatar) {
      linkedAvatar.getRightHandWorldPosition(handWorldVec);
      group.worldToLocal(rodPivot.position.copy(handWorldVec));
      // Offset slightly so the cork handle sits squarely inside Harsha's two-handed grip
      rodPivot.position.x -= 0.05;
      rodPivot.position.y -= 0.04;
      rodPivot.position.z += 0.04;
    } else {
      rodPivot.position.set(0.08, PIER_DECK_Y + 1.02, -2.35);
    }
  };

  const updateRodTipLocalPosition = () => {
    syncRodAttachmentToHandOrBasket();
    group.updateMatrixWorld(true);
    rodTipAnchor.getWorldPosition(tempWorldVec);
    group.worldToLocal(rodTipLocalPos.copy(tempWorldVec));
  };

  const chooseNextFishVarietyIndex = (): number => {
    for (let i = 0; i < EMERALD_POND_FISH_VARIETIES.length; i++) {
      const idx = (nextVarietyCursor + i) % EMERALD_POND_FISH_VARIETIES.length;
      if (!discoveredSet.has(EMERALD_POND_FISH_VARIETIES[idx].id)) {
        return idx;
      }
    }
    return nextVarietyCursor % EMERALD_POND_FISH_VARIETIES.length;
  };

  const resetToIdle = () => {
    phase = 'IDLE';
    phaseTimer = 0;
    rodPumpImpulse = 0;
    bobberGroup.visible = false;
    tensionRingMesh.visible = false;
    fishingLine.visible = false;
    leapFishGroup.visible = false;
    rippleMeshes.forEach((m) => {
      m.visible = false;
    });
    splashDroplets.forEach((d) => {
      d.mesh.visible = false;
    });
    rodPivot.position.copy(rodRestLocalPos);
    rodPivot.rotation.set(0.72, 0.12, 0);
    if (linkedAvatar) {
      linkedAvatar.resetNeutralPose?.();
    }
    statusHint = 'Press [E] to Cast Line';
  };

  const startCasting = (isAudioMuted: boolean) => {
    phase = 'CASTING';
    phaseTimer = 0;
    rodPumpImpulse = 0;
    hookedFishIndex = chooseNextFishVarietyIndex();

    if (linkedAvatar) {
      linkedAvatar.group.position.copy(pierFishingPlayerWorldPos);
      linkedAvatar.group.rotation.set(0, 0, 0);
      linkedAvatar.setActivityPose('fishing_cast');
      linkedAvatar.updateAnimation(0.016, 0, false, 0, false);
    }

    // Cast out 3.8m - 5.1m into the pond in front of Harsha on the pier
    const angleOffset = (Math.random() - 0.5) * 0.65;
    const castDist = 3.8 + Math.random() * 1.3;
    castLandingLocal.set(
      Math.sin(angleOffset) * castDist,
      WATER_Y,
      -1.6 + Math.cos(angleOffset) * castDist,
    );
    rodPivot.rotation.set(0.55, 0, 0);
    updateRodTipLocalPosition();
    bobberCurrentLocal.copy(rodTipLocalPos);
    bobberGroup.position.copy(bobberCurrentLocal);
    bobberGroup.visible = true;
    tensionRingMesh.visible = false;
    fishingLine.visible = true;
    lineMat.color.setHex(0xe2e8f0);
    leapFishGroup.visible = false;
    reelProgress = 0;
    statusHint = 'Casting hook into the emerald pond…';
    playFishingCue('cast', isAudioMuted);
  };

  const completeCatch = (isAudioMuted: boolean) => {
    const chosenVariety = EMERALD_POND_FISH_VARIETIES[hookedFishIndex];
    recordCollectedFishId(chosenVariety.id);
    totalFishCaught += 1;
    nextVarietyCursor =
      (hookedFishIndex + 1) % EMERALD_POND_FISH_VARIETIES.length;
    lastCatch = chosenVariety;

    leapBodyMat.color.setHex(chosenVariety.primaryColor);
    leapBodyMat.emissive.setHex(chosenVariety.primaryColor);
    leapFinMat.color.setHex(chosenVariety.accentColor);
    leapFinMat.emissive.setHex(chosenVariety.accentColor);
    leapOriginLocal.copy(bobberCurrentLocal);
    leapFishGroup.position.copy(leapOriginLocal);
    leapFishGroup.visible = true;
    tensionRingMesh.visible = false;
    spawnWaterSplash(bobberCurrentLocal.x, bobberCurrentLocal.z, 14, 2.8, 1.4);

    if (linkedAvatar) {
      linkedAvatar.setActivityPose('fishing_catch');
    }

    phase = 'CAUGHT_SHOWCASE';
    phaseTimer = 0;
    reelProgress = 1.0;
    statusHint = `Landed ${chosenVariety.name}!`;
    playFishingCue('catch_success', isAudioMuted);
  };

  /**
   * Called each time the player taps/presses Spacebar (or E / clicks Reel) during fishing.
   * Implements continuous Spacebar tapping to pull the hook & fish physically toward the pier
   * against the fish's reverse-pull resistance, with an energetic rod-pump impulse and water splash!
   */
  const pumpReel = (isAudioMuted: boolean): boolean => {
    if (phase === 'WAITING_FOR_BITE') {
      castLandingLocal.lerp(pierWaterEdgeLocal, 0.08);
      waitDuration = Math.max(0.15, waitDuration - 0.35);
      timeSinceLastPump = 0;
      rodPumpImpulse = 0.22;
      reelSpoolGroup.rotation.x += 0.9;
      spawnWaterSplash(bobberCurrentLocal.x, bobberCurrentLocal.z, 4, 1.5, 0.7);
      playFishingCue('reel_click', isAudioMuted);
      statusHint = 'Jigging hook… a koi is darting toward your line!';
      return true;
    }

    if (phase === 'BITE_REELING') {
      timeSinceLastPump = 0;
      rodPumpImpulse = 0.32;
      // Each Spacebar press cranks the reel forward, pulling the 3D hook + fish ~13.5% closer to the pier
      reelProgress = Math.min(1.0, reelProgress + 0.135);
      reelSpoolGroup.rotation.x += 1.35;
      spawnWaterSplash(bobberCurrentLocal.x, bobberCurrentLocal.z, 6, 2.1, 1.05);
      playFishingCue('reel_click', isAudioMuted);

      if (reelProgress >= 0.995) {
        completeCatch(isAudioMuted);
      }
      return true;
    }

    return false;
  };

  const handlePrimaryAction = (
    playerPos: THREE.Vector3,
    isAudioMuted: boolean,
  ): boolean => {
    const pierAnchorX = EMERALD_POND_POS.x;
    const pierAnchorZ = EMERALD_POND_POS.z - 4.2;
    const distToPier = Math.hypot(
      playerPos.x - pierAnchorX,
      playerPos.z - pierAnchorZ,
    );
    const distToPondCenter = Math.hypot(
      playerPos.x - EMERALD_POND_POS.x,
      playerPos.z - EMERALD_POND_POS.z,
    );
    const isNear = distToPier <= 6.2 || distToPondCenter <= 10.2;

    if (!isNear && phase === 'IDLE') {
      return false;
    }

    if (phase === 'IDLE') {
      startCasting(isAudioMuted);
      return true;
    }

    if (phase === 'WAITING_FOR_BITE' || phase === 'BITE_REELING') {
      return pumpReel(isAudioMuted);
    }

    if (phase === 'CAUGHT_SHOWCASE') {
      startCasting(isAudioMuted);
      return true;
    }

    return true;
  };

  const update = (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    isAudioMuted: boolean,
  ) => {
    timeSinceLastPump += dt;
    rodPumpImpulse = dampValue(rodPumpImpulse, 0, 10.0, dt);

    const pierAnchorX = EMERALD_POND_POS.x;
    const pierAnchorZ = EMERALD_POND_POS.z - 4.2;
    const distPier = Math.hypot(
      playerPos.x - pierAnchorX,
      playerPos.z - pierAnchorZ,
    );
    const distPond = Math.hypot(
      playerPos.x - EMERALD_POND_POS.x,
      playerPos.z - EMERALD_POND_POS.z,
    );
    distanceToPierMeters = Math.min(distPier, Math.max(0, distPond - 4.2));
    nearPier = distPier <= 6.2 || distPond <= 10.2;

    if (phase !== 'IDLE' && distPond > 14.5) {
      resetToIdle();
    }

    // Subtle water shimmer & lily pad bobbing
    innerShimmerMesh.rotation.z = elapsed * 0.08;
    waterSurfaceMat.emissiveIntensity =
      0.2 + Math.sin(elapsed * 1.8) * 0.04;
    for (let i = 0; i < lilyPads.length; i++) {
      const pad = lilyPads[i];
      pad.position.y =
        WATER_Y + 0.014 + Math.sin(elapsed * 1.6 + i * 1.1) * 0.008;
    }

    // Lantern subtle warm flicker & sway
    lanternCage.rotation.z = Math.sin(elapsed * 1.4) * 0.04;
    lanternLight.intensity = 1.75 + Math.sin(elapsed * 5.2) * 0.12;

    // Update 3D water splash droplets
    for (let d = 0; d < splashDroplets.length; d++) {
      const drop = splashDroplets[d];
      if (!drop.mesh.visible) continue;
      drop.life += dt;
      if (drop.life >= drop.maxLife) {
        drop.mesh.visible = false;
        continue;
      }
      drop.vel.y -= 7.8 * dt;
      drop.mesh.position.addScaledVector(drop.vel, dt);
      if (drop.mesh.position.y < WATER_Y) {
        drop.mesh.visible = false;
      }
    }

    // Sync rod base to Harsha's hands when fishing or tackle basket when idle
    syncRodAttachmentToHandOrBasket();

    // Mini-game phase updates
    if (phase === 'CASTING') {
      phaseTimer += dt;
      if (linkedAvatar) {
        linkedAvatar.setActivityPose('fishing_cast');
      }
      const u = THREE.MathUtils.clamp(phaseTimer / 0.52, 0, 1);
      const eased = easeOutCubic(u);
      rodPivot.rotation.set(0.35 + Math.sin(u * Math.PI) * 0.52, 0, 0);
      updateRodTipLocalPosition();

      bobberCurrentLocal.lerpVectors(
        rodTipLocalPos,
        castLandingLocal,
        eased,
      );
      bobberCurrentLocal.y += Math.sin(u * Math.PI) * 1.55;
      bobberGroup.position.copy(bobberCurrentLocal);

      if (u >= 1) {
        phase = 'WAITING_FOR_BITE';
        phaseTimer = 0;
        waitDuration = 1.65 + Math.random() * 1.15;
        nextNibbleTime = 0.65;
        statusHint = 'Watching bobber… tap [Space] to jig hook';
        spawnWaterSplash(castLandingLocal.x, castLandingLocal.z, 8, 1.85, 0.9);
        tensionRingMesh.visible = true;
        tensionRingMesh.position.set(
          castLandingLocal.x,
          WATER_Y + 0.015,
          castLandingLocal.z,
        );
        tensionRingMat.color.setHex(0x5eead4);
        rippleMeshes.forEach((m) => {
          m.visible = true;
          m.position.x = castLandingLocal.x;
          m.position.z = castLandingLocal.z;
        });
      }
    } else if (phase === 'WAITING_FOR_BITE') {
      phaseTimer += dt;
      if (linkedAvatar) {
        linkedAvatar.setActivityPose(
          timeSinceLastPump < 0.22 ? 'fishing_reel' : 'fishing_wait',
        );
      }
      if (phaseTimer >= nextNibbleTime && phaseTimer < waitDuration - 0.25) {
        nextNibbleTime += 0.8 + Math.random() * 0.4;
        spawnWaterSplash(castLandingLocal.x, castLandingLocal.z, 3, 1.2, 0.55);
        playFishingCue('nibble', isAudioMuted);
      }

      const nibbleDip =
        Math.sin(phaseTimer * 8.0) *
        0.028 *
        THREE.MathUtils.smoothstep(phaseTimer, 0.25, waitDuration);
      bobberCurrentLocal.set(
        castLandingLocal.x,
        WATER_Y + Math.sin(elapsed * 3.2) * 0.018 + nibbleDip,
        castLandingLocal.z,
      );
      bobberGroup.position.copy(bobberCurrentLocal);
      rodPivot.rotation.set(
        0.68 - rodPumpImpulse + Math.sin(elapsed * 2.2) * 0.025,
        0,
        0,
      );

      tensionRingMesh.visible = true;
      tensionRingMesh.position.set(
        bobberCurrentLocal.x,
        WATER_Y + 0.015,
        bobberCurrentLocal.z,
      );
      const waitPulse = 0.88 + Math.sin(elapsed * 3.5) * 0.12;
      tensionRingMesh.scale.set(waitPulse, waitPulse, 1);
      tensionRingMat.color.setHex(0x5eead4);
      tensionRingMat.opacity = 0.45;
      lineMat.color.setHex(0xe2e8f0);

      for (let r = 0; r < rippleMeshes.length; r++) {
        rippleMeshes[r].position.x = bobberCurrentLocal.x;
        rippleMeshes[r].position.z = bobberCurrentLocal.z;
      }

      if (phaseTimer >= waitDuration) {
        phase = 'BITE_REELING';
        phaseTimer = 0;
        // Start with the hooked fish at 30% reeled in so the player immediately sees the tug-of-war
        reelProgress = 0.3;
        timeSinceLastPump = 0.25;
        statusHint = 'Tap [Space] repeatedly to reel the hook & fish in!';
        spawnWaterSplash(
          bobberCurrentLocal.x,
          bobberCurrentLocal.z,
          12,
          2.35,
          1.2,
        );
        playFishingCue('bite_alert', isAudioMuted);
      }
    } else if (phase === 'BITE_REELING') {
      phaseTimer += dt;
      splashTimer += dt;

      // Real Hook-Reverse Mechanism:
      // The hooked fish continuously pulls backward toward the deep pond (reversing the hook away from the pier),
      // with periodic burst tugs. Pressing Spacebar continuously overcomes the reverse pull and reels the hook in!
      const fishSurgeWave =
        0.5 + 0.5 * Math.sin(phaseTimer * 3.6) * Math.cos(phaseTimer * 2.1);
      const reversePullSpeed = 0.21 + fishSurgeWave * 0.13;
      isFishPullingBack = timeSinceLastPump > 0.18;

      reelProgress -= reversePullSpeed * dt;

      if (linkedAvatar) {
        linkedAvatar.setActivityPose(
          isFishPullingBack ? 'fishing_pullback' : 'fishing_reel',
        );
      }

      if (isFishPullingBack) {
        // Brass reel spool physically spins in reverse as the fish pulls line back out
        reelSpoolGroup.rotation.x -= dt * 6.8;
      }

      // Compute exact 3D hook & bobber position along the path between castLandingLocal (0.0) and pierWaterEdgeLocal (1.0)
      const clampedProg = THREE.MathUtils.clamp(reelProgress, 0, 1);
      const struggleZigZag =
        Math.sin(elapsed * 11.5) * 0.26 * (1.0 - clampedProg * 0.5);
      const baseX = THREE.MathUtils.lerp(
        castLandingLocal.x,
        pierWaterEdgeLocal.x,
        clampedProg,
      );
      const baseZ = THREE.MathUtils.lerp(
        castLandingLocal.z,
        pierWaterEdgeLocal.z,
        clampedProg,
      );

      bobberCurrentLocal.set(
        baseX + struggleZigZag,
        WATER_Y - 0.03 + Math.sin(elapsed * 16.0) * 0.045,
        baseZ,
      );
      bobberGroup.position.copy(bobberCurrentLocal);

      if (splashTimer >= 0.14) {
        splashTimer = 0;
        spawnWaterSplash(
          bobberCurrentLocal.x,
          bobberCurrentLocal.z,
          3,
          1.65,
          0.95,
        );
      }

      // Diegetic 3D Tension Ring & Fishing Line Color Feedback right on the water surface!
      tensionRingMesh.visible = true;
      tensionRingMesh.position.set(
        bobberCurrentLocal.x,
        WATER_Y + 0.015,
        bobberCurrentLocal.z,
      );
      const ringScale = 1.05 + Math.sin(elapsed * 12.0) * 0.18;
      tensionRingMesh.scale.set(ringScale, ringScale, 1);
      tensionRingMat.opacity = 0.85;
      if (isFishPullingBack) {
        tensionRingMat.color.setHex(0xfb7185);
        lineMat.color.setHex(0xfda4af);
      } else {
        tensionRingMat.color.setHex(0x34d399);
        lineMat.color.setHex(0x6ee7b7);
      }

      // Move water splash ripples with the moving hook!
      for (let r = 0; r < rippleMeshes.length; r++) {
        rippleMeshes[r].position.x = bobberCurrentLocal.x;
        rippleMeshes[r].position.z = bobberCurrentLocal.z;
      }

      // Rod flexes dynamically based on whether the player is pumping Spacebar or the fish is pulling back
      const targetRodFlex = isFishPullingBack
        ? 0.94
        : Math.max(0.32, 0.64 - rodPumpImpulse);
      rodPivot.rotation.x = dampValue(
        rodPivot.rotation.x,
        targetRodFlex + Math.sin(elapsed * 15.0) * 0.045,
        14.0,
        dt,
      );
      rodPivot.rotation.y = dampValue(
        rodPivot.rotation.y,
        struggleZigZag * 0.35,
        10.0,
        dt,
      );

      // If the fish pulls the hook all the way back to 0.0, it breaks free back into the pond
      if (reelProgress <= 0.0) {
        phase = 'WAITING_FOR_BITE';
        phaseTimer = 0;
        waitDuration = 1.5 + Math.random() * 1.0;
        nextNibbleTime = 0.55;
        reelProgress = 0;
        statusHint =
          'The koi pulled the hook back out—get ready for the next bite!';
        playFishingCue('hook_escape', isAudioMuted);
      }
    } else if (phase === 'CAUGHT_SHOWCASE') {
      phaseTimer += dt;
      if (linkedAvatar) {
        linkedAvatar.setActivityPose('fishing_catch');
      }
      rodPivot.rotation.x = dampValue(rodPivot.rotation.x, 0.38, 10.0, dt);
      rodPivot.rotation.y = dampValue(rodPivot.rotation.y, 0, 10.0, dt);
      lineMat.color.setHex(0xfde047);

      const leapU = THREE.MathUtils.clamp(phaseTimer / 0.78, 0, 1);
      // Hover the caught koi right in front of Harsha above the wooden pier!
      const pierTarget = new THREE.Vector3(0.0, PIER_DECK_Y + 0.95, -1.95);

      if (leapU < 1.0) {
        leapFishGroup.position.lerpVectors(
          leapOriginLocal,
          pierTarget,
          easeOutCubic(leapU),
        );
        leapFishGroup.position.y += Math.sin(leapU * Math.PI) * 1.35;
        leapFishGroup.rotation.set(
          (0.5 - leapU) * 1.4,
          Math.PI + Math.sin(elapsed * 10.0) * 0.25,
          0,
        );
      } else {
        leapFishGroup.position.set(
          pierTarget.x,
          pierTarget.y + Math.sin(elapsed * 3.5) * 0.08,
          pierTarget.z,
        );
        leapFishGroup.rotation.set(
          0.12,
          elapsed * 1.6,
          Math.sin(elapsed * 4.0) * 0.08,
        );
      }
      bobberCurrentLocal.copy(leapFishGroup.position);
      bobberGroup.visible = false;
    }

    // Update 5 swimming koi fish (during BITE_REELING, the hooked fish locks onto the 3D hook and physically reverses/advances with it!)
    for (let i = 0; i < swimmingFish.length; i++) {
      const f = swimmingFish[i];
      const isTargetFish = i === hookedFishIndex;

      if (phase === 'BITE_REELING' && isTargetFish) {
        // Lock the hooked fish directly to the moving 3D hook in the water!
        f.root.visible = true;
        f.root.position.set(
          bobberCurrentLocal.x,
          WATER_Y - 0.025 + Math.sin(elapsed * 18.0) * 0.02,
          bobberCurrentLocal.z,
        );
        // When the fish is pulling the hook in reverse, it faces away from the pier (+Z) thrashing its tail;
        // when Harsha is reeling it in with Spacebar, it gets pulled toward the pier (-Z)
        const desiredYaw = isFishPullingBack
          ? Math.sin(elapsed * 14.0) * 0.55
          : Math.PI + Math.sin(elapsed * 14.0) * 0.35;
        f.root.rotation.y = dampValue(f.root.rotation.y, desiredYaw, 10.0, dt);
        f.tailPivot.rotation.y = Math.sin(elapsed * 22.0) * 0.52;
        continue;
      }

      if (phase === 'CAUGHT_SHOWCASE' && isTargetFish) {
        // Hide underwater copy while the leaping fish mesh celebrates above the pier
        f.root.visible = false;
        continue;
      }

      f.root.visible = true;
      const isApproachingHook =
        phase === 'WAITING_FOR_BITE' && isTargetFish;
      f.orbitPhase += dt * f.orbitSpeed * (isApproachingHook ? 1.5 : 1.0);

      let targetX = f.centerX + Math.cos(f.orbitPhase) * f.orbitRadiusX;
      let targetZ = f.centerZ + Math.sin(f.orbitPhase * 1.15) * f.orbitRadiusZ;

      if (isApproachingHook) {
        const approachFactor = THREE.MathUtils.clamp(
          phaseTimer / Math.max(0.5, waitDuration),
          0,
          1,
        );
        const orbitR = THREE.MathUtils.lerp(1.15, 0.22, approachFactor);
        targetX =
          bobberCurrentLocal.x + Math.cos(elapsed * 3.4 + i) * orbitR;
        targetZ =
          bobberCurrentLocal.z + Math.sin(elapsed * 3.4 + i) * orbitR;
      }

      const prevX = f.root.position.x;
      const prevZ = f.root.position.z;
      const nextX = dampValue(prevX, targetX, 4.5, dt);
      const nextZ = dampValue(prevZ, targetZ, 4.5, dt);
      f.root.position.set(
        nextX,
        WATER_Y + f.depthOffset + Math.sin(elapsed * 2.4 + i) * 0.008,
        nextZ,
      );

      const moveDx = nextX - prevX;
      const moveDz = nextZ - prevZ;
      if (Math.hypot(moveDx, moveDz) > 0.0005) {
        f.root.rotation.y = Math.atan2(moveDx, moveDz);
      }
      f.tailPivot.rotation.y =
        Math.sin(elapsed * (isApproachingHook ? 13.0 : 8.5) + i * 1.7) * 0.38;
    }

    // Update concentric water ripples when bobber/hook is in the water
    if (
      phase === 'WAITING_FOR_BITE' ||
      phase === 'BITE_REELING' ||
      (phase === 'CAUGHT_SHOWCASE' && phaseTimer < 0.65)
    ) {
      const rippleSpeed = phase === 'BITE_REELING' ? 2.6 : 1.15;
      for (let r = 0; r < rippleMeshes.length; r++) {
        const rMesh = rippleMeshes[r];
        const rMat = rippleMats[r];
        const cycle = (elapsed * rippleSpeed + r * 0.5) % 1.0;
        const scale = 1.0 + cycle * (phase === 'BITE_REELING' ? 4.4 : 2.5);
        rMesh.scale.set(scale, scale, 1);
        rMat.opacity =
          (1.0 - cycle) * (phase === 'BITE_REELING' ? 0.62 : 0.35);
      }
    }

    // Update 3D fishing line geometry between Harsha's hand-held rod tip and moving hook/bobber
    if (fishingLine.visible) {
      updateRodTipLocalPosition();
      const sagAmount =
        phase === 'BITE_REELING'
          ? isFishPullingBack
            ? 0.012
            : 0.025
          : phase === 'CAUGHT_SHOWCASE'
            ? 0.05
            : 0.2;
      for (let s = 0; s <= LINE_SEGMENTS; s++) {
        const t = s / LINE_SEGMENTS;
        const lx = THREE.MathUtils.lerp(
          rodTipLocalPos.x,
          bobberCurrentLocal.x,
          t,
        );
        const ly =
          THREE.MathUtils.lerp(rodTipLocalPos.y, bobberCurrentLocal.y, t) -
          Math.sin(t * Math.PI) * sagAmount;
        const lz = THREE.MathUtils.lerp(
          rodTipLocalPos.z,
          bobberCurrentLocal.z,
          t,
        );
        linePositions[s * 3] = lx;
        linePositions[s * 3 + 1] = ly;
        linePositions[s * 3 + 2] = lz;
      }
      lineGeo.attributes.position.needsUpdate = true;
    }
  };

  const getCameraFocus = (): FishingCameraFocus | null => {
    if (phase === 'IDLE') return null;

    if (phase === 'CAUGHT_SHOWCASE') {
      // Closer celebratory angle framing Harsha on the lantern-lit pier and the glowing caught koi hovering before her
      camWorldPos.set(
        EMERALD_POND_POS.x - 1.85,
        EMERALD_POND_POS.y + 1.85,
        EMERALD_POND_POS.z - 4.75,
      );
      lookWorldPos.set(
        EMERALD_POND_POS.x + 0.05,
        EMERALD_POND_POS.y + 1.15,
        EMERALD_POND_POS.z - 2.1,
      );
    } else {
      // Immersive 3/4 over-the-shoulder pier-side fishing angle:
      // Frames Harsha holding the bamboo rod on the left-center of the wooden pier while looking out
      // over the taut fishing line, bobber, silver hook, water tension ring, and struggling 3D koi!
      camWorldPos.set(
        EMERALD_POND_POS.x - 2.25,
        EMERALD_POND_POS.y + 2.38,
        EMERALD_POND_POS.z - 5.15,
      );
      const focusLocalX = THREE.MathUtils.lerp(
        0.1,
        bobberCurrentLocal.x,
        0.55,
      );
      const focusLocalZ = THREE.MathUtils.lerp(
        -1.2,
        bobberCurrentLocal.z,
        0.65,
      );
      lookWorldPos.set(
        EMERALD_POND_POS.x + focusLocalX,
        EMERALD_POND_POS.y + WATER_Y + 0.35,
        EMERALD_POND_POS.z + focusLocalZ,
      );
    }

    return {
      active: true,
      camWorldPos,
      lookWorldPos,
      playerPos: pierFishingPlayerWorldPos,
      playerYaw: 0, // Facing South (+Z) straight out across the pond
      blendAlpha: 1.0,
    };
  };

  const getHudState = (): EmeraldFishingPondHudState => {
    const totalCastDist = castLandingLocal.distanceTo(pierWaterEdgeLocal);
    const remainingMeters =
      phase === 'BITE_REELING'
        ? Math.max(0, (1.0 - reelProgress) * totalCastDist)
        : totalCastDist;

    return {
      nearPier,
      distanceToPierMeters,
      phase,
      statusHint,
      reelProgress: THREE.MathUtils.clamp(reelProgress, 0, 1),
      hookDistanceMeters: remainingMeters,
      isFishPullingBack: phase === 'BITE_REELING' && isFishPullingBack,
      hookedFishVariety:
        phase === 'BITE_REELING'
          ? EMERALD_POND_FISH_VARIETIES[hookedFishIndex]
          : null,
      lastCatch,
      discoveredFishIds: Array.from(discoveredSet),
      totalFishCaught,
    };
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
  };

  return {
    group,
    setAvatar(avatar: PlayerAvatarBundle) {
      linkedAvatar = avatar;
    },
    isActive: () => phase !== 'IDLE',
    getCameraFocus,
    update,
    handlePrimaryAction,
    pumpReel,
    cancelFishing: resetToIdle,
    getHudState,
    dispose,
  };
}

