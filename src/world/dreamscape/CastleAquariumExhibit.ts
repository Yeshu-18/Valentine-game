import * as THREE from 'three';
import {
  CARNIVAL_PRIZE_COLLECTION_DETAILS,
  createPrizeDisplayBox,
  getCollectedCarnivalPrizeIds,
  PrizeDisplayBoxInstance,
  subscribeCollectedCarnivalPrizeIds,
} from '../carnival/CarnivalPrizeSystem';
import {
  CollectibleFishVariety,
  EMERALD_POND_FISH_VARIETIES,
  getCollectedFishIds,
  subscribeCollectedFishIds,
} from '../EmeraldFoothillsFishingPond';
import {
  createHeartShape2D,
  createThemeParkMaterials,
  ResourceTracker,
} from '../ProceduralKit';
import { CircleCollider } from '../VegetationSystem';
import { DreamCastleMaterials } from './CastleMaterials';

export interface AquariumCameraState {
  active: boolean;
  inspectedTankIndex: number;
  camWorldPos: THREE.Vector3;
  lookWorldPos: THREE.Vector3;
  blendAlpha: number;
}

export interface CastleAquariumExhibitBundle {
  group: THREE.Group;
  colliders: CircleCollider[];
  getProximityPrompt: (playerPos: THREE.Vector3) => string | null;
  getActiveCaption: () => string | null;
  interact: (playerPos: THREE.Vector3) => boolean;
  handleKeyAction: (code: string, playerPos?: THREE.Vector3) => boolean;
  exitInspectMode: () => void;
  applyLookDelta: (yawDelta: number, pitchDelta: number) => void;
  getCameraState: () => AquariumCameraState;
  update: (
    delta: number,
    elapsedTime: number,
    playerPos: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

interface TankFishActor {
  root: THREE.Group;
  tailPivot: THREE.Group;
  pectoralL: THREE.Mesh;
  pectoralR: THREE.Mesh;
  orbitRx: number;
  orbitRz: number;
  orbitRy: number;
  baseY: number;
  speed: number;
  phase: number;
  feedExcitement: number;
}

interface TankFoodFlake {
  mesh: THREE.Mesh;
  seedX: number;
  seedZ: number;
  speedY: number;
  phase: number;
  delay: number;
}

interface TankBubble {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  speed: number;
  phase: number;
}

interface TankKelpBlade {
  mesh: THREE.Mesh;
  baseRotZ: number;
  phase: number;
}

interface AquariumTankInstance {
  kind: 'fish';
  exhibitIndex: number;
  romanNumeral: string;
  variety: CollectibleFishVariety;
  lx: number;
  lz: number;
  rotY: number;
  tankGroup: THREE.Group;
  fishActors: TankFishActor[];
  foodFlakes: TankFoodFlake[];
  feedingTimer: number;
  feedingElapsed: number;
  bubbles: TankBubble[];
  kelpBlades: TankKelpBlade[];
  plaqueCanvas: HTMLCanvasElement;
  plaqueTex: THREE.CanvasTexture;
  crownBeaconMat: THREE.MeshStandardMaterial;
  inspectCamWorldPos: THREE.Vector3;
  inspectLookWorldPos: THREE.Vector3;
  plaqueWorldPos: THREE.Vector3;
}

interface CarnivalVitrineInstance {
  kind: 'carnival';
  exhibitIndex: number;
  romanNumeral: string;
  prize: (typeof CARNIVAL_PRIZE_COLLECTION_DETAILS)[number];
  lx: number;
  lz: number;
  rotY: number;
  vitrineGroup: THREE.Group;
  prizeBox: PrizeDisplayBoxInstance;
  plaqueCanvas: HTMLCanvasElement;
  plaqueTex: THREE.CanvasTexture;
  crownBeaconMat: THREE.MeshStandardMaterial;
  inspectCamWorldPos: THREE.Vector3;
  inspectLookWorldPos: THREE.Vector3;
  plaqueWorldPos: THREE.Vector3;
}

type BasementExhibitInstance = AquariumTankInstance | CarnivalVitrineInstance;

const FISH_ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const;
const CARNIVAL_ROMAN_NUMERALS = [
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
] as const;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let y = startY;
  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line, x, y);
      line = words[n];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function drawCollectiblePlaqueCanvas(
  canvas: HTMLCanvasElement,
  headerLabel: string,
  title: string,
  originHeading: string,
  originDescription: string,
  keepsakeTitle: string,
  keepsakeQuote: string,
  primaryColorHex: string,
  accentColorHex: string,
  isCollected: boolean,
  uncollectedHint: string,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 1. Royal Deep Navy-Plum & Brushed Brass Background
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 560);
  bgGrad.addColorStop(0.0, '#0f172a');
  bgGrad.addColorStop(0.45, '#1e1b4b');
  bgGrad.addColorStop(1.0, '#172554');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 560);

  // Subtle radial glow in the collectible's primary color when collected
  const halo = ctx.createRadialGradient(512, 240, 20, 512, 240, 440);
  halo.addColorStop(
    0.0,
    isCollected ? `${primaryColorHex}44` : 'rgba(148, 163, 184, 0.14)',
  );
  halo.addColorStop(
    0.6,
    isCollected ? `${accentColorHex}18` : 'rgba(71, 85, 105, 0.06)',
  );
  halo.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1024, 560);

  // 2. Engraved Double Brass & Gold Filigree Border
  ctx.strokeStyle = '#d8b467';
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 992, 528);

  ctx.strokeStyle = isCollected ? primaryColorHex : '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(34, 34, 956, 492);

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 44, 936, 472);

  // Corner brass rivets
  const corners = [
    [64, 64],
    [960, 64],
    [64, 496],
    [960, 496],
  ];
  corners.forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fde047';
    ctx.fill();
  });

  // 3. Header Banner: Exhibit Number & Category
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(headerLabel, 512, 78);

  // 4. Collectible Title (or Undiscovered Name until collected)
  ctx.save();
  ctx.shadowColor = isCollected ? primaryColorHex : '#475569';
  ctx.shadowBlur = 16;
  ctx.fillStyle = isCollected ? '#ffffff' : '#cbd5e1';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.fillText(title, 512, 136);
  ctx.restore();

  // Decorative divider line with heart emblem
  ctx.strokeStyle = '#d8b467';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(160, 178);
  ctx.lineTo(476, 178);
  ctx.moveTo(548, 178);
  ctx.lineTo(864, 178);
  ctx.stroke();
  ctx.fillStyle = isCollected ? primaryColorHex : '#94a3b8';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('♥', 512, 178);

  // 5. Origin & Location Plaque Box (Where It Was Caught / Won)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(76, 200, 872, 146);
  ctx.strokeStyle = 'rgba(216, 180, 103, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(76, 200, 872, 146);

  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText(originHeading, 512, 234);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '21px Georgia, serif';
  wrapCanvasText(ctx, originDescription, 512, 276, 810, 30);

  // 6. Keepsake Title & Romantic Message (Revealed when collected!)
  if (isCollected) {
    ctx.fillStyle = '#f9a8d4';
    ctx.font = 'italic bold 22px Georgia, serif';
    ctx.fillText(keepsakeTitle, 512, 382);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'italic 21px Georgia, serif';
    wrapCanvasText(ctx, `“${keepsakeQuote}”`, 512, 418, 830, 28);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'italic bold 22px Georgia, serif';
    ctx.fillText('Keepsake Awaiting Discovery', 512, 386);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'italic 21px Georgia, serif';
    wrapCanvasText(
      ctx,
      'This exhibit pedestal remains empty until Harsha collects this keepsake.',
      512,
      422,
      830,
      28,
    );
  }

  // 7. Collection Status Badge at Bottom
  ctx.fillStyle = isCollected
    ? 'rgba(16, 185, 129, 0.25)'
    : 'rgba(244, 63, 94, 0.22)';
  ctx.fillRect(132, 474, 760, 38);
  ctx.strokeStyle = isCollected ? '#34d399' : '#fb7185';
  ctx.lineWidth = 2;
  ctx.strokeRect(132, 474, 760, 38);

  ctx.fillStyle = isCollected ? '#6ee7b7' : '#fda4af';
  ctx.font = 'bold 18px Georgia, serif';
  const statusLabel = isCollected
    ? '✦ COLLECTED BY HARSHA & DISPLAYED IN ROYAL EXHIBIT ✦'
    : `◇ NOT YET COLLECTED  •  ${uncollectedHint.toUpperCase()} ◇`;
  ctx.fillText(statusLabel, 512, 494);
}

function createHeaderBannerTexture(
  tracker: ResourceTracker,
  title: string,
  subtitle: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 256);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#d8b467';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, 996, 228);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 968, 200);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(title, 512, 102);

    ctx.fillStyle = '#99f6e4';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText(subtitle, 512, 168);
  }
  const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCastleAquariumExhibit(
  tracker: ResourceTracker,
  mats: DreamCastleMaterials,
  originX: number,
  baseY: number,
  originZ: number,
): CastleAquariumExhibitBundle {
  const group = new THREE.Group();
  group.name = 'CastleAquariumExhibitRoom';
  const colliders: CircleCollider[] = [];
  const themeParkMats = createThemeParkMaterials(tracker);

  // The Royal Aquarium & Collectibles Exhibit Hall is housed on Castle Level -1 (y0 = -4.5m),
  // with an illuminated Entrance Portal Sign on Floor 1 above the staircase (lx = -3.95, lz = 11.4).
  const y0 = -4.5;
  const floorWorldY = baseY + y0;

  let collectedFishIds = new Set<string>(getCollectedFishIds());
  let collectedCarnivalPrizeIds = new Set<string>(
    getCollectedCarnivalPrizeIds(),
  );
  let inspectedExhibitIndex = -1;
  let cameraBlendAlpha = 0.0;
  let activeFeedingCaptionTimer = 0.0;
  let lastFedSummaryText = '';

  let audioCtx: AudioContext | null = null;
  const ensureAudioCtx = (): AudioContext | null => {
    try {
      if (!audioCtx && typeof window !== 'undefined') {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (Ctor) audioCtx = new Ctor();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  };

  const playExhibitChime = (freq1 = 587.33, freq2 = 880.0) => {
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq1, now);
      osc.frequency.exponentialRampToValueAtTime(freq2, now + 0.22);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    } catch {
      // Ignore audio fallback
    }
  };

  // Procedural Fish Feeding Sound: crisp flake sprinkle grains + bubbly water ripples + cheerful aquatic marimba arpeggio
  const playFishFeedingCue = () => {
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 1. Soft golden flake sprinkle grains hitting the water surface
      for (let g = 0; g < 6; g++) {
        const t0 = now + g * 0.048;
        const grainOsc = ctx.createOscillator();
        const grainGain = ctx.createGain();
        grainOsc.type = 'triangle';
        const baseFreq = 1350 + (g % 3) * 260;
        grainOsc.frequency.setValueAtTime(baseFreq, t0);
        grainOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, t0 + 0.045);
        grainGain.gain.setValueAtTime(0.028, t0);
        grainGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.055);
        grainOsc.connect(grainGain).connect(ctx.destination);
        grainOsc.start(t0);
        grainOsc.stop(t0 + 0.06);
      }

      // 2. Excited underwater bubble droplets as fish dart toward the front glass
      const bubbleFreqs = [420, 560, 490, 680, 610, 790];
      bubbleFreqs.forEach((bf, idx) => {
        const t0 = now + 0.14 + idx * 0.085;
        const bOsc = ctx.createOscillator();
        const bGain = ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bf, t0);
        bOsc.frequency.exponentialRampToValueAtTime(bf * 1.65, t0 + 0.09);
        bGain.gain.setValueAtTime(0.042, t0);
        bGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        bOsc.connect(bGain).connect(ctx.destination);
        bOsc.start(t0);
        bOsc.stop(t0 + 0.12);
      });

      // 3. Warm aquatic marimba chime arpeggio (C5 - E5 - G5 - B5 - C6)
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((freq, idx) => {
        const t0 = now + 0.06 + idx * 0.075;
        const mOsc = ctx.createOscillator();
        const mGain = ctx.createGain();
        mOsc.type = 'sine';
        mOsc.frequency.setValueAtTime(freq, t0);
        mGain.gain.setValueAtTime(0.045, t0);
        mGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
        mOsc.connect(mGain).connect(ctx.destination);
        mOsc.start(t0);
        mOsc.stop(t0 + 0.38);
      });
    } catch {
      // Ignore audio fallback
    }
  };

  // ==========================================================================
  // 1. FLOOR 1 STAIRWELL ENTRANCE SIGN ("▼ ROYAL AQUARIUM & KEEPSAKE VAULT ▼")
  // ==========================================================================
  const f1EntranceBannerTex = createHeaderBannerTexture(
    tracker,
    '♕ ROYAL AQUARIUM & KEEPSAKE EXHIBIT ♕',
    '▼ Walk Down Stairs or Take Elevator [B] • Fish & Carnival Collectibles ▼',
  );
  const f1BannerMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      map: f1EntranceBannerTex,
      side: THREE.FrontSide,
    }),
  );
  const f1SignFrame = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(3.15, 0.78, 0.1)),
    mats.champagneGold,
  );
  f1SignFrame.position.set(-3.95, 3.35, 11.4);
  const f1SignFront = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(3.02, 0.68)),
    f1BannerMat,
  );
  f1SignFront.position.set(-3.95, 3.35, 11.34);
  f1SignFront.rotation.y = Math.PI; // Faces South (-Z) toward Grand Hall & Elevator
  const f1SignBack = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(3.02, 0.68)),
    f1BannerMat,
  );
  f1SignBack.position.set(-3.95, 3.35, 11.46);
  f1SignBack.rotation.y = 0;
  group.add(f1SignFrame, f1SignFront, f1SignBack);

  // ==========================================================================
  // 2. AQUARIUM EXHIBIT ROOM ARCHITECTURE & FLOOR MEDALLION (y0 = -4.5m)
  // ==========================================================================
  const aquaFloorMedallionGeo = tracker.trackGeo(
    new THREE.CircleGeometry(8.8, 48),
  );
  aquaFloorMedallionGeo.rotateX(-Math.PI / 2);
  const aquaFloorCanvas = document.createElement('canvas');
  aquaFloorCanvas.width = 512;
  aquaFloorCanvas.height = 512;
  const afCtx = aquaFloorCanvas.getContext('2d');
  if (afCtx) {
    const grad = afCtx.createRadialGradient(256, 256, 18, 256, 256, 250);
    grad.addColorStop(0, '#ecfeff');
    grad.addColorStop(0.45, '#cffafe');
    grad.addColorStop(0.78, '#fce7f3');
    grad.addColorStop(1, '#d8b467');
    afCtx.fillStyle = grad;
    afCtx.fillRect(0, 0, 512, 512);

    afCtx.strokeStyle = '#d8b467';
    afCtx.lineWidth = 6;
    [244, 196, 136, 76].forEach((r) => {
      afCtx.beginPath();
      afCtx.arc(256, 256, r, 0, Math.PI * 2);
      afCtx.stroke();
    });

    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI * 2) / 10;
      afCtx.beginPath();
      afCtx.moveTo(256 + Math.cos(ang) * 76, 256 + Math.sin(ang) * 76);
      afCtx.lineTo(256 + Math.cos(ang) * 244, 256 + Math.sin(ang) * 244);
      afCtx.stroke();
    }

    afCtx.fillStyle = '#0e7490';
    afCtx.font = 'bold 46px Georgia, serif';
    afCtx.textAlign = 'center';
    afCtx.textBaseline = 'middle';
    afCtx.fillText('♕', 256, 256);
  }
  const aquaFloorTex = tracker.trackTex(
    new THREE.CanvasTexture(aquaFloorCanvas),
  );
  aquaFloorTex.colorSpace = THREE.SRGBColorSpace;
  const aquaFloorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      map: aquaFloorTex,
      roughness: 0.25,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const aquaFloorMesh = new THREE.Mesh(aquaFloorMedallionGeo, aquaFloorMat);
  aquaFloorMesh.position.set(0, y0 + 0.012, -1.2);
  aquaFloorMesh.receiveShadow = true;
  group.add(aquaFloorMesh);

  // Enclosed Royal Aquarium & Keepsakes Gallery Perimeter Walls (y = -4.5m .. -0.15m, height = 4.35m)
  const wallH = 4.35;
  const wallCenterY = y0 + wallH * 0.5;
  const basementWallConfigs = [
    // South Wall (behind Centerpiece Tank III)
    { x: 0, z: -13.4, w: 27.2, d: 0.4 },
    // West Wall (behind Tanks I & II and West Carnival Vitrines)
    { x: -13.4, z: 0, w: 0.4, d: 27.2 },
    // East Wall (behind Tanks IV & V and East Carnival Vitrines)
    { x: 13.4, z: 0, w: 0.4, d: 27.2 },
    // North Wall West Segment (lx: -13.4 .. -5.35)
    { x: -9.375, z: 13.4, w: 8.05, d: 0.4 },
    // North Wall East Segment (lx: -2.55 .. +13.4)
    { x: 5.425, z: 13.4, w: 15.95, d: 0.4 },
    // Stairwell Alcove West, East & North Closure Walls (lx: -5.45..-2.45, lz: 13.4..15.45)
    { x: -5.45, z: 14.4, w: 0.35, d: 2.3 },
    { x: -2.45, z: 14.4, w: 0.35, d: 2.3 },
    { x: -3.95, z: 15.45, w: 3.35, d: 0.35 },
  ];
  basementWallConfigs.forEach((bw) => {
    const wGeo = tracker.trackGeo(new THREE.BoxGeometry(bw.w, wallH, bw.d));
    const wMesh = new THREE.Mesh(wGeo, mats.pearlWhite);
    wMesh.position.set(bw.x, wallCenterY, bw.z);
    wMesh.receiveShadow = true;
    wMesh.updateMatrix();
    wMesh.matrixAutoUpdate = false;
    group.add(wMesh);

    // Golden Baseboard & Crown Molding Strips
    const trimGeo = tracker.trackGeo(
      new THREE.BoxGeometry(bw.w + 0.06, 0.14, bw.d + 0.06),
    );
    const baseTrim = new THREE.Mesh(trimGeo, mats.champagneGold);
    baseTrim.position.set(bw.x, y0 + 0.07, bw.z);
    const crownTrim = new THREE.Mesh(trimGeo, mats.champagneGold);
    crownTrim.position.set(bw.x, y0 + wallH - 0.07, bw.z);
    group.add(baseTrim, crownTrim);
  });

  // Grand Exhibit Header Banner mounted flush on the North Gallery Wall (lx = 4.6, y = y0 + 2.95, lz = 13.14)
  const exhibitBannerTex = createHeaderBannerTexture(
    tracker,
    '♕ ROYAL AQUARIUM & CARNIVAL KEEPSAKE HALL ♕',
    'Press [E] to Sprinkle Fish Food  •  Press [F] (or [E] at Vitrines) to Inspect Plaques',
  );
  const exhibitBannerMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      map: exhibitBannerTex,
      side: THREE.FrontSide,
    }),
  );
  const exhibitBannerBoard = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(6.2, 1.18, 0.1)),
    mats.champagneGold,
  );
  exhibitBannerBoard.position.set(4.6, y0 + 2.95, 13.14);
  const exhibitBannerPlaneGeo = tracker.trackGeo(
    new THREE.PlaneGeometry(6.02, 1.04),
  );
  const exhibitBannerSouth = new THREE.Mesh(
    exhibitBannerPlaneGeo,
    exhibitBannerMat,
  );
  exhibitBannerSouth.position.set(4.6, y0 + 2.95, 13.08);
  exhibitBannerSouth.rotation.y = Math.PI; // Faces South (-Z) into the Exhibit Hall
  group.add(exhibitBannerBoard, exhibitBannerSouth);

  // Single warm-aqua ambient PointLight illuminating the Basement Exhibit Hall
  const aquariumHallLight = new THREE.PointLight('#67e8f9', 1.85, 24.0, 1.3);
  aquariumHallLight.position.set(0, y0 + 3.85, 0.0);
  group.add(aquariumHallLight);

  // ==========================================================================
  // 3. SHARED TANK, VITRINE, CORAL, FISH & PLAQUE GEOMETRIES & MATERIALS
  // ==========================================================================
  // Fast transparent glass (zero transmission pass!)
  const tankGlassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cffafe'),
      emissive: new THREE.Color('#0891b2'),
      emissiveIntensity: 0.18,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );

  const vitrineGlassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fef3c7'),
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.14,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );

  const tankWaterVolumeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#06b6d4'),
      emissive: new THREE.Color('#0e7490'),
      emissiveIntensity: 0.32,
      roughness: 0.15,
      metalness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );

  const tankSandBedMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fef3c7'),
      emissive: new THREE.Color('#fde68a'),
      emissiveIntensity: 0.12,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const tankAquaLedMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a5f3fc'),
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );

  const kelpMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#10b981'),
      emissive: new THREE.Color('#047857'),
      emissiveIntensity: 0.25,
      roughness: 0.55,
      side: THREE.DoubleSide,
    }),
  );

  const coralPinkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fb7185'),
      emissive: new THREE.Color('#e11d48'),
      emissiveIntensity: 0.3,
      roughness: 0.45,
    }),
  );

  const coralLavenderMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c084fc'),
      emissive: new THREE.Color('#9333ea'),
      emissiveIntensity: 0.3,
      roughness: 0.45,
    }),
  );

  const bubbleMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e0f2fe'),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );

  const fishEyeMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({ color: 0x0f172a }),
  );

  // Shimmering Golden-Rose Fish Food Flake & Jar Materials
  const foodFlakeGoldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fde047'),
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const foodFlakeRoseMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f9a8d4'),
      emissive: new THREE.Color('#ec4899'),
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.08,
    }),
  );
  const foodJarGlassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fdf2f8'),
      emissive: new THREE.Color('#f472b6'),
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );

  // Tank Structural Geometries
  const pedestalBaseGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.52, 0.88, 1.24),
  );
  pedestalBaseGeo.translate(0, 0.44, 0);
  const pedestalGoldTrimGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.6, 0.08, 1.32),
  );
  const tankGlassBoxGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.38, 1.54, 1.12),
  );
  tankGlassBoxGeo.translate(0, 1.65, 0);
  const tankWaterBoxGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.3, 1.42, 1.04),
  );
  tankWaterBoxGeo.translate(0, 1.61, 0);
  const tankSandGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.32, 0.1, 1.06),
  );
  tankSandGeo.translate(0, 0.94, 0);
  const tankCornerPostGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.045, 0.045, 1.62, 10),
  );
  tankCornerPostGeo.translate(0, 1.66, 0);
  const tankCanopyGeo = tracker.trackGeo(
    new THREE.BoxGeometry(2.56, 0.18, 1.28),
  );
  tankCanopyGeo.translate(0, 2.51, 0);
  const tankCrownBeaconGeo = tracker.trackGeo(
    new THREE.OctahedronGeometry(0.14, 0),
  );

  // Habitat Prop & Fish Food Geometries
  const kelpBladeGeo = tracker.trackGeo(
    new THREE.BoxGeometry(0.065, 0.75, 0.018),
  );
  kelpBladeGeo.translate(0, 0.375, 0);
  const coralBranchGeo = tracker.trackGeo(
    new THREE.DodecahedronGeometry(0.14, 1),
  );
  const miniHeartArchGeo = tracker.trackGeo(
    new THREE.TorusGeometry(0.24, 0.032, 8, 20, Math.PI),
  );
  const bubbleSphereGeo = tracker.trackGeo(
    new THREE.SphereGeometry(0.024, 8, 8),
  );
  const foodFlakeGeo = tracker.trackGeo(
    new THREE.OctahedronGeometry(0.026, 0),
  );
  foodFlakeGeo.scale(1.2, 0.45, 1.2);
  const foodJarBodyGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.075, 0.082, 0.18, 14),
  );
  const foodJarFillGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.062, 0.068, 0.11, 12),
  );
  const foodJarLidGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.082, 0.082, 0.032, 14),
  );
  const foodJarKnobGeo = tracker.trackGeo(
    new THREE.SphereGeometry(0.025, 10, 10),
  );

  // Central Royal Fish Food Chalice Stand on the Aquarium Medallion (lx = 0, y = y0, lz = -2.2)
  const feedingChaliceGroup = new THREE.Group();
  feedingChaliceGroup.name = 'RoyalFishFoodChaliceStand';
  feedingChaliceGroup.position.set(0, y0, -2.2);
  const chaliceBase = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 20)),
    mats.champagneGold,
  );
  chaliceBase.position.y = 0.05;
  const chaliceColumn = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 0.78, 16)),
    mats.blushRoseMarble,
  );
  chaliceColumn.position.y = 0.46;
  const chaliceBowl = new THREE.Mesh(
    tracker.trackGeo(
      new THREE.CylinderGeometry(0.28, 0.14, 0.18, 20),
    ),
    mats.champagneGold,
  );
  chaliceBowl.position.y = 0.92;
  const chaliceFoodMound = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.22, 16, 10)),
    foodFlakeGoldMat,
  );
  chaliceFoodMound.scale.set(1.0, 0.42, 1.0);
  chaliceFoodMound.position.y = 0.99;
  const chaliceJar = new THREE.Mesh(foodJarBodyGeo, foodJarGlassMat);
  chaliceJar.position.set(0, 1.12, 0);
  const chaliceJarFill = new THREE.Mesh(foodJarFillGeo, foodFlakeRoseMat);
  chaliceJarFill.position.set(0, 1.09, 0);
  const chaliceJarLid = new THREE.Mesh(foodJarLidGeo, mats.champagneGold);
  chaliceJarLid.position.set(0, 1.22, 0);
  const chaliceJarKnob = new THREE.Mesh(foodJarKnobGeo, foodFlakeGoldMat);
  chaliceJarKnob.position.set(0, 1.255, 0);
  feedingChaliceGroup.add(
    chaliceBase,
    chaliceColumn,
    chaliceBowl,
    chaliceFoodMound,
    chaliceJar,
    chaliceJarFill,
    chaliceJarLid,
    chaliceJarKnob,
  );
  group.add(feedingChaliceGroup);

  // Sculpted 3D Fish Geometries
  const fishBodyGeo = tracker.trackGeo(new THREE.SphereGeometry(0.11, 16, 12));
  fishBodyGeo.scale(0.82, 0.95, 2.35);

  const heartShape2D = createHeartShape2D(0.075);
  const fishTailGeo = tracker.trackGeo(
    new THREE.ExtrudeGeometry(heartShape2D, {
      depth: 0.014,
      bevelEnabled: false,
    }),
  );
  fishTailGeo.rotateY(Math.PI / 2);
  fishTailGeo.rotateZ(Math.PI);

  const dorsalFinGeo = tracker.trackGeo(new THREE.ConeGeometry(0.048, 0.14, 5));
  dorsalFinGeo.rotateX(-0.55);
  const pectoralFinGeo = tracker.trackGeo(
    new THREE.ConeGeometry(0.038, 0.11, 4),
  );
  const fishEyeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.018, 8, 8));

  // Brass & Rose-Marble Plaque Lectern Geometries
  const lecternPedestalGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.06, 0.14, 0.88, 12),
  );
  lecternPedestalGeo.translate(0, 0.44, 0);
  const lecternBaseDiscGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.24, 0.28, 0.06, 16),
  );
  lecternBaseDiscGeo.translate(0, 0.03, 0);
  const plaqueBackingBoardGeo = tracker.trackGeo(
    new THREE.BoxGeometry(1.12, 0.62, 0.045),
  );
  const plaqueFacePlaneGeo = tracker.trackGeo(
    new THREE.PlaneGeometry(1.04, 0.56),
  );

  // ==========================================================================
  // 4. BUILD THE 5 AQUARIUM DISPLAY TANKS (EXHIBITS I .. V)
  // ==========================================================================
  const tankPlacements: ReadonlyArray<{
    varietyIdx: number;
    lx: number;
    lz: number;
    rotY: number;
  }> = [
    { varietyIdx: 0, lx: -8.2, lz: 1.2, rotY: 1.15 }, // Exhibit I: Rose-Gold Heart Koi
    { varietyIdx: 1, lx: -5.6, lz: -4.4, rotY: 0.56 }, // Exhibit II: Starlight Mandarin Goby
    { varietyIdx: 4, lx: 0.0, lz: -6.5, rotY: 0.0 }, // Exhibit III (Centerpiece): Emerald Heartfin Trout
    { varietyIdx: 2, lx: 5.6, lz: -4.4, rotY: -0.56 }, // Exhibit IV: Sunburst Amber Carp
    { varietyIdx: 3, lx: 8.2, lz: 1.2, rotY: -1.15 }, // Exhibit V: Moonbeam Pearl Minnow
  ];

  const tanks: AquariumTankInstance[] = [];
  const carnivalVitrines: CarnivalVitrineInstance[] = [];
  const allExhibits: BasementExhibitInstance[] = [];

  tankPlacements.forEach((tp, idx) => {
    const variety = EMERALD_POND_FISH_VARIETIES[tp.varietyIdx];
    const roman = FISH_ROMAN_NUMERALS[idx];

    const tankGroup = new THREE.Group();
    tankGroup.name = `AquariumTank_${variety.id}`;
    tankGroup.position.set(tp.lx, y0, tp.lz);
    tankGroup.rotation.y = tp.rotY;

    // 4.1 Pedestal & Canopy
    const pedBase = new THREE.Mesh(pedestalBaseGeo, mats.blushRoseMarble);
    pedBase.receiveShadow = true;
    const pedBottomTrim = new THREE.Mesh(
      pedestalGoldTrimGeo,
      mats.champagneGold,
    );
    pedBottomTrim.position.y = 0.04;
    const pedTopTrim = new THREE.Mesh(pedestalGoldTrimGeo, mats.champagneGold);
    pedTopTrim.position.y = 0.88;
    const ledCove = new THREE.Mesh(
      tracker.trackGeo(new THREE.BoxGeometry(2.42, 0.04, 1.14)),
      tankAquaLedMat,
    );
    ledCove.position.y = 0.91;

    const glassBox = new THREE.Mesh(tankGlassBoxGeo, tankGlassMat);
    const waterBox = new THREE.Mesh(tankWaterBoxGeo, tankWaterVolumeMat);
    const sandBed = new THREE.Mesh(tankSandGeo, tankSandBedMat);
    const canopy = new THREE.Mesh(tankCanopyGeo, mats.champagneGold);

    [
      [-1.18, -0.55],
      [1.18, -0.55],
      [-1.18, 0.55],
      [1.18, 0.55],
    ].forEach(([cx, cz]) => {
      const post = new THREE.Mesh(tankCornerPostGeo, mats.champagneGold);
      post.position.set(cx, 0, cz);
      tankGroup.add(post);
    });

    const crownBeaconMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(variety.primaryColorHex),
        emissive: new THREE.Color(variety.accentColorHex),
        emissiveIntensity: 0.2,
        roughness: 0.15,
        metalness: 0.3,
      }),
    );
    const crownBeacon = new THREE.Mesh(tankCrownBeaconGeo, crownBeaconMat);
    crownBeacon.position.set(0, 2.74, 0);

    // Ornate Royal Fish Food Jar perched on the front-right pedestal corner ledge
    const tankFoodJarGroup = new THREE.Group();
    tankFoodJarGroup.position.set(1.04, 1.01, 0.58);
    const jarBody = new THREE.Mesh(foodJarBodyGeo, foodJarGlassMat);
    const jarFill = new THREE.Mesh(
      foodJarFillGeo,
      idx % 2 === 0 ? foodFlakeGoldMat : foodFlakeRoseMat,
    );
    jarFill.position.y = -0.025;
    const jarLid = new THREE.Mesh(foodJarLidGeo, mats.champagneGold);
    jarLid.position.y = 0.1;
    const jarKnob = new THREE.Mesh(foodJarKnobGeo, foodFlakeGoldMat);
    jarKnob.position.y = 0.132;
    tankFoodJarGroup.add(jarBody, jarFill, jarLid, jarKnob);

    tankGroup.add(
      pedBase,
      pedBottomTrim,
      pedTopTrim,
      ledCove,
      sandBed,
      waterBox,
      glassBox,
      canopy,
      crownBeacon,
      tankFoodJarGroup,
    );

    // 4.1B Sinking Golden-Rose Fish Food Flakes inside the front viewing zone (z in [+0.24 .. +0.44])
    const foodFlakes: TankFoodFlake[] = [];
    for (let fl = 0; fl < 16; fl++) {
      const flakeMesh = new THREE.Mesh(
        foodFlakeGeo,
        fl % 2 === 0 ? foodFlakeGoldMat : foodFlakeRoseMat,
      );
      const seedX = -0.76 + (fl / 15) * 1.52;
      const seedZ = 0.26 + ((fl * 7) % 5) * 0.04;
      flakeMesh.position.set(seedX, 2.26, seedZ);
      flakeMesh.visible = false;
      tankGroup.add(flakeMesh);
      foodFlakes.push({
        mesh: flakeMesh,
        seedX,
        seedZ,
        speedY: 0.23 + (fl % 4) * 0.035,
        phase: fl * 0.85 + idx * 0.4,
        delay: (fl % 6) * 0.14,
      });
    }

    // 4.2 Underwater Coral, Kelp & Golden Heart Arch Diorama
    const miniArch = new THREE.Mesh(miniHeartArchGeo, mats.champagneGold);
    miniArch.position.set(0, 0.98, -0.15);
    tankGroup.add(miniArch);

    const coralOffsets = [
      { x: -0.78, z: -0.22, sx: 1.2, sy: 1.4, mat: coralPinkMat },
      { x: 0.74, z: -0.18, sx: 1.1, sy: 1.25, mat: coralLavenderMat },
      { x: -0.35, z: 0.24, sx: 0.85, sy: 0.95, mat: coralLavenderMat },
      { x: 0.42, z: 0.22, sx: 0.9, sy: 1.1, mat: coralPinkMat },
    ];
    coralOffsets.forEach((co) => {
      const coral = new THREE.Mesh(coralBranchGeo, co.mat);
      coral.position.set(co.x, 1.05, co.z);
      coral.scale.set(co.sx, co.sy, co.sx);
      tankGroup.add(coral);
    });

    const kelpBlades: TankKelpBlade[] = [];
    [-0.92, -0.58, 0.55, 0.88].forEach((kx, kIdx) => {
      const blade = new THREE.Mesh(kelpBladeGeo, kelpMat);
      blade.position.set(kx, 0.95, kIdx % 2 === 0 ? -0.32 : 0.26);
      const baseRotZ = (kIdx - 1.5) * 0.06;
      blade.rotation.z = baseRotZ;
      tankGroup.add(blade);
      kelpBlades.push({
        mesh: blade,
        baseRotZ,
        phase: kIdx * 1.3 + idx,
      });
    });

    // 4.3 Rising Air Bubbles inside Tank
    const bubbles: TankBubble[] = [];
    for (let b = 0; b < 8; b++) {
      const bMesh = new THREE.Mesh(bubbleSphereGeo, bubbleMat);
      const bx = -0.75 + (b / 7) * 1.5;
      const bz = ((b % 3) - 1) * 0.22;
      bMesh.position.set(bx, 1.05 + (b % 4) * 0.28, bz);
      tankGroup.add(bMesh);
      bubbles.push({
        mesh: bMesh,
        baseX: bx,
        baseZ: bz,
        speed: 0.36 + (b % 3) * 0.11,
        phase: b * 0.95 + idx * 0.5,
      });
    }

    // 4.4 Pair of Sculpted 3D Collected Fish inside the Tank (strictly hidden until caught!)
    const bodyMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: variety.primaryColor,
        emissive: variety.primaryColor,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.14,
      }),
    );
    const finMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: variety.accentColor,
        emissive: variety.accentColor,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.08,
      }),
    );

    const fishActors: TankFishActor[] = [];
    for (let fIdx = 0; fIdx < 2; fIdx++) {
      const fishRoot = new THREE.Group();
      const scale = fIdx === 0 ? 1.38 : 1.06;
      fishRoot.scale.setScalar(scale);
      fishRoot.visible = false; // Strictly hidden until caught by fishing!

      const bodyMesh = new THREE.Mesh(fishBodyGeo, bodyMat);
      const dorsalMesh = new THREE.Mesh(dorsalFinGeo, finMat);
      dorsalMesh.position.set(0, 0.11, -0.02);

      const pecL = new THREE.Mesh(pectoralFinGeo, finMat);
      pecL.position.set(0.085, -0.02, 0.05);
      pecL.rotation.set(0.3, 0, -1.1);
      const pecR = new THREE.Mesh(pectoralFinGeo, finMat);
      pecR.position.set(-0.085, -0.02, 0.05);
      pecR.rotation.set(0.3, 0, 1.1);

      const eyeL = new THREE.Mesh(fishEyeGeo, fishEyeMat);
      eyeL.position.set(0.058, 0.025, 0.17);
      const eyeR = new THREE.Mesh(fishEyeGeo, fishEyeMat);
      eyeR.position.set(-0.058, 0.025, 0.17);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, -0.23);
      const tailMesh = new THREE.Mesh(fishTailGeo, finMat);
      tailMesh.position.set(0, -0.03, -0.05);
      tailPivot.add(tailMesh);

      fishRoot.add(bodyMesh, dorsalMesh, pecL, pecR, eyeL, eyeR, tailPivot);
      tankGroup.add(fishRoot);

      fishActors.push({
        root: fishRoot,
        tailPivot,
        pectoralL: pecL,
        pectoralR: pecR,
        orbitRx: fIdx === 0 ? 0.68 : 0.52,
        orbitRz: fIdx === 0 ? 0.25 : 0.2,
        orbitRy: fIdx === 0 ? 0.14 : 0.11,
        baseY: fIdx === 0 ? 1.66 : 1.42,
        speed: fIdx === 0 ? 1.05 : -1.28,
        phase: idx * 1.4 + fIdx * Math.PI,
        feedExcitement: 0,
      });
    }

    // 4.5 Engraved Brass & Rose-Marble Plaque on Angled Lectern Stand in front of Tank (+Z = +1.06m)
    const lecternGroup = new THREE.Group();
    lecternGroup.position.set(0, 0, 1.06);

    const lecternBase = new THREE.Mesh(lecternBaseDiscGeo, mats.blushRoseMarble);
    const lecternPost = new THREE.Mesh(lecternPedestalGeo, mats.champagneGold);
    lecternGroup.add(lecternBase, lecternPost);

    const plaqueHolderPivot = new THREE.Group();
    plaqueHolderPivot.position.set(0, 0.94, 0.04);
    plaqueHolderPivot.rotation.x = -0.52;

    const plaqueBacking = new THREE.Mesh(
      plaqueBackingBoardGeo,
      mats.champagneGold,
    );
    const plaqueCanvas = document.createElement('canvas');
    plaqueCanvas.width = 1024;
    plaqueCanvas.height = 560;
    const plaqueTex = tracker.trackTex(new THREE.CanvasTexture(plaqueCanvas));
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    plaqueTex.flipY = true;

    const plaqueFaceMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        map: plaqueTex,
        side: THREE.FrontSide,
      }),
    );
    const plaqueFace = new THREE.Mesh(plaqueFacePlaneGeo, plaqueFaceMat);
    plaqueFace.position.z = 0.026;

    plaqueHolderPivot.add(plaqueBacking, plaqueFace);
    lecternGroup.add(plaqueHolderPivot);
    tankGroup.add(lecternGroup);

    group.add(tankGroup);

    const sinY = Math.sin(tp.rotY);
    const cosY = Math.cos(tp.rotY);
    const tankWorldX = originX + tp.lx;
    const tankWorldZ = originZ + tp.lz;

    colliders.push(
      {
        x: tankWorldX - sinY * 0.45,
        z: tankWorldZ - cosY * 0.45,
        radius: 0.78,
        y: floorWorldY,
        height: 2.6,
      },
      {
        x: tankWorldX + sinY * 0.45,
        z: tankWorldZ + cosY * 0.45,
        radius: 0.78,
        y: floorWorldY,
        height: 2.6,
      },
      {
        x: tankWorldX + sinY * 1.06,
        z: tankWorldZ + cosY * 1.06,
        radius: 0.42,
        y: floorWorldY,
        height: 1.2,
      },
    );

    const plaqueWorldPos = new THREE.Vector3(
      tankWorldX + sinY * 1.06,
      floorWorldY + 0.96,
      tankWorldZ + cosY * 1.06,
    );

    const inspectCamWorldPos = new THREE.Vector3(
      tankWorldX + sinY * 2.48,
      floorWorldY + 1.54,
      tankWorldZ + cosY * 2.48,
    );
    const inspectLookWorldPos = new THREE.Vector3(
      tankWorldX + sinY * 0.42,
      floorWorldY + 1.32,
      tankWorldZ + cosY * 0.42,
    );

    const instance: AquariumTankInstance = {
      kind: 'fish',
      exhibitIndex: allExhibits.length,
      romanNumeral: roman,
      variety,
      lx: tp.lx,
      lz: tp.lz,
      rotY: tp.rotY,
      tankGroup,
      fishActors,
      foodFlakes,
      feedingTimer: 0,
      feedingElapsed: 0,
      bubbles,
      kelpBlades,
      plaqueCanvas,
      plaqueTex,
      crownBeaconMat,
      inspectCamWorldPos,
      inspectLookWorldPos,
      plaqueWorldPos,
    };

    tanks.push(instance);
    allExhibits.push(instance);
  });

  // ==========================================================================
  // 5. BUILD THE 8 CARNIVAL GAME COLLECTIBLE VITRINE PEDESTALS (EXHIBITS VI .. XIII)
  // ==========================================================================
  // Positioned along the West Gallery Wall (4 pedestals) and East Gallery Wall (4 pedestals),
  // leaving the central floor, elevator exit (0, 2.4), and NW stairwell landing (-3.95, 9.8) completely open!
  const vitrineColGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.42, 0.5, 0.96, 20),
  );
  vitrineColGeo.translate(0, 0.48, 0);
  const vitrineTrimRingGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20),
  );
  const vitrineVelvetDeckGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.44, 0.44, 0.05, 20),
  );
  vitrineVelvetDeckGeo.translate(0, 0.985, 0);
  const vitrineDomeGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.43, 0.43, 0.86, 20),
  );
  vitrineDomeGeo.translate(0, 1.44, 0);
  const vitrineCrownCapGeo = tracker.trackGeo(
    new THREE.CylinderGeometry(0.46, 0.46, 0.08, 20),
  );
  vitrineCrownCapGeo.translate(0, 1.91, 0);

  const carnivalPlacements: ReadonlyArray<{
    prizeIdx: number;
    lx: number;
    lz: number;
    rotY: number;
  }> = [
    // West Gallery Wing (facing East +X into the hall)
    { prizeIdx: 0, lx: -10.4, lz: 4.0, rotY: Math.PI / 2 }, // VI: Tiny Heart Token (Heartshot)
    { prizeIdx: 1, lx: -10.4, lz: 6.4, rotY: Math.PI / 2 }, // VII: Matching H + Y Charms (Ring Toss)
    { prizeIdx: 2, lx: -10.4, lz: 8.8, rotY: Math.PI / 2 }, // VIII: Tiny Memory Card (Rose Knockdown)
    { prizeIdx: 3, lx: -10.4, lz: 11.2, rotY: Math.PI / 2 }, // IX: Cute Little Frog (Frog Launch)
    // East Gallery Wing (facing West -X into the hall)
    { prizeIdx: 4, lx: 10.4, lz: 3.4, rotY: -Math.PI / 2 }, // X: Mystery Memory Charm (Mystery Egg)
    { prizeIdx: 5, lx: 10.4, lz: 5.5, rotY: -Math.PI / 2 }, // XI: Mini Carousel Horse (Grand Carousel)
    { prizeIdx: 6, lx: 10.4, lz: 7.6, rotY: -Math.PI / 2 }, // XII: Unfolding Sky Ticket (Ferris Wheel)
    { prizeIdx: 7, lx: 5.4, lz: 10.8, rotY: 0.0 }, // XIII: Little Glowing Flower (Quiet Garden)
  ];

  carnivalPlacements.forEach((cp, idx) => {
    const prize = CARNIVAL_PRIZE_COLLECTION_DETAILS[cp.prizeIdx];
    const roman = CARNIVAL_ROMAN_NUMERALS[idx];

    const vitrineGroup = new THREE.Group();
    vitrineGroup.name = `CarnivalVitrine_${prize.id}`;
    vitrineGroup.position.set(cp.lx, y0, cp.lz);
    vitrineGroup.rotation.y = cp.rotY;

    // 5.1 Rose-Marble Pedestal Column, Velvet Deck & Illuminated Crystal Vitrine Case
    const pedColumn = new THREE.Mesh(vitrineColGeo, mats.blushRoseMarble);
    pedColumn.receiveShadow = true;
    const botTrim = new THREE.Mesh(vitrineTrimRingGeo, mats.champagneGold);
    botTrim.position.y = 0.03;
    const topTrim = new THREE.Mesh(vitrineTrimRingGeo, mats.champagneGold);
    topTrim.position.y = 0.96;
    const velvetDeck = new THREE.Mesh(
      vitrineVelvetDeckGeo,
      themeParkMats.crimsonVelvet,
    );
    const glassDome = new THREE.Mesh(vitrineDomeGeo, vitrineGlassMat);
    const crownCap = new THREE.Mesh(vitrineCrownCapGeo, mats.champagneGold);

    const crownBeaconMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(prize.primaryColorHex),
        emissive: new THREE.Color(prize.accentColorHex),
        emissiveIntensity: 0.2,
        roughness: 0.15,
        metalness: 0.3,
      }),
    );
    const crownBeacon = new THREE.Mesh(tankCrownBeaconGeo, crownBeaconMat);
    crownBeacon.position.set(0, 2.08, 0);

    vitrineGroup.add(
      pedColumn,
      botTrim,
      topTrim,
      velvetDeck,
      glassDome,
      crownCap,
      crownBeacon,
    );

    // 5.2 Actual 3D Carnival Prize Model inside the Vitrine (strictly hidden until won at the Carnival!)
    const prizeBox = createPrizeDisplayBox(prize.id, tracker, themeParkMats);
    prizeBox.group.position.set(0, 1.03, 0);
    prizeBox.group.scale.setScalar(1.05);
    // Hide the internal small diegetic plaque inside the box since our Royal Exhibit Lectern Plaque in front displays the full inscription
    prizeBox.messagePlaque.group.visible = false;
    prizeBox.setOpenProgress(1.0, 0);
    prizeBox.group.visible = false; // Strictly hidden until collected from the Carnival game!
    vitrineGroup.add(prizeBox.group);

    // 5.3 Engraved Brass & Rose-Marble Plaque Lectern in front of Vitrine (+Z = +0.86m)
    const lecternGroup = new THREE.Group();
    lecternGroup.position.set(0, 0, 0.86);

    const lecternBase = new THREE.Mesh(lecternBaseDiscGeo, mats.blushRoseMarble);
    const lecternPost = new THREE.Mesh(lecternPedestalGeo, mats.champagneGold);
    lecternGroup.add(lecternBase, lecternPost);

    const plaqueHolderPivot = new THREE.Group();
    plaqueHolderPivot.position.set(0, 0.94, 0.04);
    plaqueHolderPivot.rotation.x = -0.52;

    const plaqueBacking = new THREE.Mesh(
      plaqueBackingBoardGeo,
      mats.champagneGold,
    );
    const plaqueCanvas = document.createElement('canvas');
    plaqueCanvas.width = 1024;
    plaqueCanvas.height = 560;
    const plaqueTex = tracker.trackTex(new THREE.CanvasTexture(plaqueCanvas));
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    plaqueTex.flipY = true;

    const plaqueFaceMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        map: plaqueTex,
        side: THREE.FrontSide,
      }),
    );
    const plaqueFace = new THREE.Mesh(plaqueFacePlaneGeo, plaqueFaceMat);
    plaqueFace.position.z = 0.026;

    plaqueHolderPivot.add(plaqueBacking, plaqueFace);
    lecternGroup.add(plaqueHolderPivot);
    vitrineGroup.add(lecternGroup);

    group.add(vitrineGroup);

    const sinY = Math.sin(cp.rotY);
    const cosY = Math.cos(cp.rotY);
    const vitrineWorldX = originX + cp.lx;
    const vitrineWorldZ = originZ + cp.lz;

    colliders.push(
      {
        x: vitrineWorldX,
        z: vitrineWorldZ,
        radius: 0.56,
        y: floorWorldY,
        height: 2.1,
      },
      {
        x: vitrineWorldX + sinY * 0.86,
        z: vitrineWorldZ + cosY * 0.86,
        radius: 0.38,
        y: floorWorldY,
        height: 1.2,
      },
    );

    const plaqueWorldPos = new THREE.Vector3(
      vitrineWorldX + sinY * 0.86,
      floorWorldY + 0.96,
      vitrineWorldZ + cosY * 0.86,
    );

    const inspectCamWorldPos = new THREE.Vector3(
      vitrineWorldX + sinY * 2.18,
      floorWorldY + 1.46,
      vitrineWorldZ + cosY * 2.18,
    );
    const inspectLookWorldPos = new THREE.Vector3(
      vitrineWorldX + sinY * 0.36,
      floorWorldY + 1.18,
      vitrineWorldZ + cosY * 0.36,
    );

    const instance: CarnivalVitrineInstance = {
      kind: 'carnival',
      exhibitIndex: allExhibits.length,
      romanNumeral: roman,
      prize,
      lx: cp.lx,
      lz: cp.lz,
      rotY: cp.rotY,
      vitrineGroup,
      prizeBox,
      plaqueCanvas,
      plaqueTex,
      crownBeaconMat,
      inspectCamWorldPos,
      inspectLookWorldPos,
      plaqueWorldPos,
    };

    carnivalVitrines.push(instance);
    allExhibits.push(instance);
  });

  // ==========================================================================
  // 6. STRICT EARNED-ONLY SYNC FOR FISH & CARNIVAL COLLECTIBLES
  // ==========================================================================
  const refreshAllExhibitsAndPlaques = () => {
    // 1. Refresh 5 Emerald Foothills Fish Tanks (strictly displayed ONLY after fishing!)
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      const isCollected = collectedFishIds.has(t.variety.id);

      for (const actor of t.fishActors) {
        actor.root.visible = isCollected;
      }
      t.crownBeaconMat.emissiveIntensity = isCollected ? 1.45 : 0.18;

      drawCollectiblePlaqueCanvas(
        t.plaqueCanvas,
        `♕ ROYAL AQUARIUM EXHIBIT ${t.romanNumeral}  •  ${t.variety.rarity.toUpperCase()} ♕`,
        t.variety.name,
        `CAUGHT AT: ${t.variety.catchLocation}`,
        t.variety.catchHabitatNote,
        t.variety.keepsakeTitle,
        t.variety.keepsakeMessage,
        t.variety.primaryColorHex,
        t.variety.accentColorHex,
        isCollected,
        'Catch by Fishing at Emerald Foothills Pond',
      );
      t.plaqueTex.needsUpdate = true;
    }

    // 2. Refresh 8 Carnival Game Collectible Vitrines (strictly displayed ONLY after collecting at Carnival!)
    for (let i = 0; i < carnivalVitrines.length; i++) {
      const v = carnivalVitrines[i];
      const isCollected = collectedCarnivalPrizeIds.has(v.prize.id);

      v.prizeBox.group.visible = isCollected;
      if (isCollected) {
        v.prizeBox.setOpenProgress(1.0, 0);
      }
      v.crownBeaconMat.emissiveIntensity = isCollected ? 1.45 : 0.18;

      drawCollectiblePlaqueCanvas(
        v.plaqueCanvas,
        `♕ CARNIVAL KEEPSAKE EXHIBIT ${v.romanNumeral}  •  ${v.prize.category.toUpperCase()} ♕`,
        v.prize.name,
        `WON AT: ${v.prize.wonAtAttraction}`,
        v.prize.wonHabitatNote,
        v.prize.titleInscription,
        v.prize.message,
        v.prize.primaryColorHex,
        v.prize.accentColorHex,
        isCollected,
        `Win at ${v.prize.wonAtAttraction}`,
      );
      v.plaqueTex.needsUpdate = true;
    }
  };

  refreshAllExhibitsAndPlaques();

  const unsubscribeFish = subscribeCollectedFishIds((ids) => {
    collectedFishIds = new Set(ids);
    refreshAllExhibitsAndPlaques();
  });

  const unsubscribeCarnival = subscribeCollectedCarnivalPrizeIds((ids) => {
    collectedCarnivalPrizeIds = new Set(ids);
    refreshAllExhibitsAndPlaques();
  });

  // Helper to find the nearest exhibit plaque (fish tank or carnival vitrine) to the player
  const findNearestExhibit = (
    playerPos: THREE.Vector3,
    maxDist = 3.1,
  ): BasementExhibitInstance | null => {
    if (Math.abs(playerPos.y - floorWorldY) > 2.2) return null;
    let best: BasementExhibitInstance | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < allExhibits.length; i++) {
      const ex = allExhibits[i];
      const d = Math.hypot(
        playerPos.x - ex.plaqueWorldPos.x,
        playerPos.z - ex.plaqueWorldPos.z,
      );
      if (d <= bestDist) {
        bestDist = d;
        best = ex;
      }
    }
    return best;
  };

  const isPlayerInsideAquariumRoom = (playerPos: THREE.Vector3): boolean => {
    if (Math.abs(playerPos.y - floorWorldY) > 2.2) return false;
    const lx = playerPos.x - originX;
    const lz = playerPos.z - originZ;
    return Math.abs(lx) <= 13.5 && Math.abs(lz) <= 13.5;
  };

  // ==========================================================================
  // 7. FISH FEEDING [E], PLAQUE INSPECTION [F], PROMPTS & CAMERA FOCUS
  // ==========================================================================
  const FEED_DURATION = 6.5;

  const triggerFishFeeding = (targetTank: AquariumTankInstance | null) => {
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      const isTarget = targetTank ? t === targetTank : true;
      const hasCollectedFish = collectedFishIds.has(t.variety.id);
      if (isTarget || hasCollectedFish) {
        t.feedingTimer = FEED_DURATION;
        t.feedingElapsed = 0;
      }
    }

    activeFeedingCaptionTimer = FEED_DURATION;
    if (collectedFishIds.size === 0) {
      lastFedSummaryText =
        'Harsha sprinkled golden-rose fish food into the aquarium water! Catch fish at Emerald Foothills Pond so they can swim up to the glass to feast.';
    } else if (targetTank && collectedFishIds.has(targetTank.variety.id)) {
      lastFedSummaryText = `Harsha sprinkled golden-rose fish food into Exhibit ${targetTank.romanNumeral} — the ${targetTank.variety.name} swims excitedly toward the front glass!`;
    } else {
      lastFedSummaryText = `Harsha sprinkled golden-rose fish food! Your collected fish (${collectedFishIds.size}/5 species) are swimming excitedly toward the front viewing glass!`;
    }

    playFishFeedingCue();
  };

  const _cameraStateOut: AquariumCameraState = {
    active: false,
    inspectedTankIndex: -1,
    camWorldPos: new THREE.Vector3(),
    lookWorldPos: new THREE.Vector3(),
    blendAlpha: 0,
  };

  const getExhibitNameAndStatus = (ex: BasementExhibitInstance) => {
    if (ex.kind === 'fish') {
      const isCollected = collectedFishIds.has(ex.variety.id);
      return {
        name: ex.variety.name,
        isCollected,
        statusTag: isCollected
          ? 'Collected & Displayed'
          : 'Not Yet Caught — Fish at Emerald Foothills Pond',
      };
    }
    const isCollected = collectedCarnivalPrizeIds.has(ex.prize.id);
    return {
      name: ex.prize.name,
      isCollected,
      statusTag: isCollected
        ? 'Collected & Displayed'
        : `Not Yet Won — Play ${ex.prize.wonAtAttraction}`,
    };
  };

  const getProximityPrompt = (playerPos: THREE.Vector3): string | null => {
    if (
      inspectedExhibitIndex >= 0 &&
      inspectedExhibitIndex < allExhibits.length
    ) {
      const ex = allExhibits[inspectedExhibitIndex];
      const { name, statusTag } = getExhibitNameAndStatus(ex);
      if (ex.kind === 'fish') {
        return `Inspecting Exhibit ${ex.romanNumeral}: ${name} (${statusTag}) · [E] Sprinkle Fish Food · [◄/► or A/D] Next · [F / Esc] Exit`;
      }
      return `Inspecting Exhibit ${ex.romanNumeral}: ${name} (${statusTag}) · [◄/► or A/D] Next Exhibit · [E / F / Esc] Exit`;
    }

    const nearEx = findNearestExhibit(playerPos, 3.2);
    if (nearEx) {
      const { name, isCollected } = getExhibitNameAndStatus(nearEx);
      if (nearEx.kind === 'fish') {
        return `[E] Sprinkle Fish Food (${name}${
          isCollected ? ' — Collected' : ' — Uncollected'
        }) · [F] Inspect Exhibit ${nearEx.romanNumeral} Plaque`;
      }
      return `[E] Inspect Exhibit ${nearEx.romanNumeral}: '${name}' Plaque (${
        isCollected ? 'Collected' : 'Uncollected'
      })`;
    }

    if (isPlayerInsideAquariumRoom(playerPos)) {
      return `[E] Sprinkle Fish Food (${collectedFishIds.size}/5 Fish Species Collected) · Carnival Prizes: ${collectedCarnivalPrizeIds.size}/8 · Approach Plaque & Press [F] to Inspect`;
    }

    return null;
  };

  const getActiveCaption = (): string | null => {
    if (activeFeedingCaptionTimer > 0 && lastFedSummaryText) {
      return lastFedSummaryText;
    }

    if (
      inspectedExhibitIndex >= 0 &&
      inspectedExhibitIndex < allExhibits.length
    ) {
      const ex = allExhibits[inspectedExhibitIndex];
      if (ex.kind === 'fish') {
        const isCollected = collectedFishIds.has(ex.variety.id);
        return isCollected
          ? `${ex.variety.name} — Caught at: ${ex.variety.catchLocation}. ${ex.variety.catchHabitatNote}`
          : `${ex.variety.name} — Not Yet Caught. Cast your line at ${ex.variety.catchLocation} to display this species in the Royal Aquarium.`;
      } else {
        const isCollected = collectedCarnivalPrizeIds.has(ex.prize.id);
        return isCollected
          ? `${ex.prize.name} — Caught at: ${ex.prize.wonAtAttraction}. ${ex.prize.wonHabitatNote}`
          : `${ex.prize.name} — Not Yet Collected. Win this keepsake at ${ex.prize.wonAtAttraction} to display it in the Royal Vault.`;
      }
    }
    return null;
  };

  const interact = (playerPos: THREE.Vector3): boolean => {
    // 1. If currently inspecting an exhibit in close-up camera mode:
    if (
      inspectedExhibitIndex >= 0 &&
      inspectedExhibitIndex < allExhibits.length
    ) {
      const inspectedEx = allExhibits[inspectedExhibitIndex];
      if (inspectedEx.kind === 'fish') {
        // Pressing [E] while inspecting a fish tank sprinkles fish food right in front of the glass!
        triggerFishFeeding(inspectedEx);
        return true;
      }
      // Pressing [E] while inspecting a carnival vitrine exits inspect mode
      inspectedExhibitIndex = -1;
      playExhibitChime(659.25, 523.25);
      return true;
    }

    // 2. If standing near an exhibit plaque:
    const nearEx = findNearestExhibit(playerPos, 3.2);
    if (nearEx) {
      if (nearEx.kind === 'fish') {
        // Pressing [E] at a Fish Tank sprinkles golden-rose fish food!
        triggerFishFeeding(nearEx);
        return true;
      }
      // Pressing [E] at a Carnival Vitrine inspects its plaque
      inspectedExhibitIndex = nearEx.exhibitIndex;
      cameraBlendAlpha = 0.0;
      playExhibitChime(523.25, 783.99);
      return true;
    }

    // 3. Anywhere inside the Royal Aquarium Exhibit Hall, pressing [E] sprinkles fish food for all collected fish!
    if (isPlayerInsideAquariumRoom(playerPos)) {
      triggerFishFeeding(null);
      return true;
    }

    return false;
  };

  const handleKeyAction = (
    code: string,
    playerPos?: THREE.Vector3,
  ): boolean => {
    const inRoom =
      inspectedExhibitIndex >= 0 ||
      (playerPos ? isPlayerInsideAquariumRoom(playerPos) : false);
    if (!inRoom) return false;

    // [F] toggles close-up plaque inspection so [E] is always dedicated to Fish Feeding at the Aquarium Tanks
    if (code === 'KeyF') {
      if (inspectedExhibitIndex >= 0) {
        inspectedExhibitIndex = -1;
        playExhibitChime(659.25, 523.25);
        return true;
      }
      if (playerPos) {
        const nearEx = findNearestExhibit(playerPos, 3.4);
        inspectedExhibitIndex = nearEx ? nearEx.exhibitIndex : 2;
        cameraBlendAlpha = 0.0;
        playExhibitChime(523.25, 783.99);
        return true;
      }
    }

    if (inspectedExhibitIndex >= 0) {
      if (code === 'ArrowRight' || code === 'KeyD') {
        inspectedExhibitIndex =
          (inspectedExhibitIndex + 1) % allExhibits.length;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'ArrowLeft' || code === 'KeyA') {
        inspectedExhibitIndex =
          (inspectedExhibitIndex - 1 + allExhibits.length) % allExhibits.length;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Escape') {
        inspectedExhibitIndex = -1;
        playExhibitChime(659.25, 523.25);
        return true;
      }
    }

    return false;
  };

  let inspectLookOffsetYaw = 0;
  let inspectLookOffsetPitch = 0;

  const exitInspectMode = () => {
    inspectedExhibitIndex = -1;
    inspectLookOffsetYaw = 0;
    inspectLookOffsetPitch = 0;
  };

  const applyLookDelta = (yawDelta: number, pitchDelta: number) => {
    if (inspectedExhibitIndex < 0) return;
    inspectLookOffsetYaw = THREE.MathUtils.clamp(
      inspectLookOffsetYaw - yawDelta,
      -0.42,
      0.42,
    );
    inspectLookOffsetPitch = THREE.MathUtils.clamp(
      inspectLookOffsetPitch - pitchDelta,
      -0.32,
      0.45,
    );
  };

  const getCameraState = (): AquariumCameraState => {
    if (
      inspectedExhibitIndex >= 0 &&
      inspectedExhibitIndex < allExhibits.length
    ) {
      const ex = allExhibits[inspectedExhibitIndex];
      _cameraStateOut.active = true;
      _cameraStateOut.inspectedTankIndex = inspectedExhibitIndex;
      _cameraStateOut.camWorldPos.copy(ex.inspectCamWorldPos);
      _cameraStateOut.lookWorldPos.copy(ex.inspectLookWorldPos);
      _cameraStateOut.lookWorldPos.x += inspectLookOffsetYaw * 1.1;
      _cameraStateOut.lookWorldPos.y += inspectLookOffsetPitch * 1.1;
      _cameraStateOut.blendAlpha = cameraBlendAlpha;
      return _cameraStateOut;
    }
    _cameraStateOut.active = false;
    _cameraStateOut.inspectedTankIndex = -1;
    _cameraStateOut.blendAlpha = 0;
    return _cameraStateOut;
  };

  // ==========================================================================
  // 8. PER-FRAME ANIMATION LOOP (FISH FEEDING, COLLECTED FISH, KELP & PRIZES)
  // ==========================================================================
  const update = (
    delta: number,
    elapsedTime: number,
    playerPos: THREE.Vector3,
  ) => {
    if (activeFeedingCaptionTimer > 0) {
      activeFeedingCaptionTimer = Math.max(
        0,
        activeFeedingCaptionTimer - delta,
      );
    }

    if (inspectedExhibitIndex >= 0) {
      if (Math.abs(playerPos.y - floorWorldY) > 2.5) {
        inspectedExhibitIndex = -1;
      } else {
        cameraBlendAlpha = Math.min(1.0, cameraBlendAlpha + delta * 3.2);
      }
    } else {
      cameraBlendAlpha = Math.max(0.0, cameraBlendAlpha - delta * 3.5);
    }

    // Gentle idle shimmer on central Royal Fish Food Chalice knob
    chaliceJarKnob.position.y = 1.255 + Math.sin(elapsedTime * 2.6) * 0.012;

    // 1. Animate all 5 Aquarium Tanks
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      const isFeeding = t.feedingTimer > 0;
      const isCollected = collectedFishIds.has(t.variety.id);

      if (isFeeding) {
        t.feedingTimer = Math.max(0, t.feedingTimer - delta);
        t.feedingElapsed += delta;
        // Pulse the tank crown crystal beacon warmly during feeding
        t.crownBeaconMat.emissiveIntensity =
          (isCollected ? 1.45 : 0.45) +
          Math.sin(elapsedTime * 11.0 + i) * 0.45;
      } else {
        t.crownBeaconMat.emissiveIntensity = isCollected ? 1.45 : 0.18;
      }

      // 1A. Animate Sinking Golden-Rose Fish Food Flakes near the Front Glass
      for (let fl = 0; fl < t.foodFlakes.length; fl++) {
        const flake = t.foodFlakes[fl];
        if (!isFeeding) {
          flake.mesh.visible = false;
          continue;
        }
        const activeAge = t.feedingElapsed - flake.delay;
        if (activeAge < 0) {
          flake.mesh.visible = false;
          continue;
        }
        flake.mesh.visible = true;
        // Drift down from top water surface (y = 2.26m) through the feeding zone (down to y = 1.16m)
        const fallDist = (activeAge * flake.speedY) % 1.1;
        const flakeY = 2.26 - fallDist;
        const flutterX =
          flake.seedX + Math.sin(elapsedTime * 3.8 + flake.phase) * 0.055;
        const flutterZ =
          flake.seedZ + Math.cos(elapsedTime * 3.2 + flake.phase) * 0.032;
        flake.mesh.position.set(flutterX, flakeY, flutterZ);
        flake.mesh.rotation.x = elapsedTime * 2.4 + flake.phase;
        flake.mesh.rotation.z = elapsedTime * 1.9 + flake.phase;

        // Shrink smoothly during the last 1.1s of feeding as fish finish nibbling
        const fadeOut = THREE.MathUtils.clamp(t.feedingTimer / 1.1, 0.15, 1.0);
        const nibblePulse =
          0.85 + Math.sin(elapsedTime * 8.0 + flake.phase) * 0.15;
        flake.mesh.scale.setScalar(fadeOut * nibblePulse);
      }

      // 1B. Swimming collected fish inside tank (strictly only visible after catching by fishing!)
      for (let f = 0; f < t.fishActors.length; f++) {
        const actor = t.fishActors[f];
        if (!actor.root.visible) continue;

        // Smoothly ramp excitement up when food is sprinkled, and back down afterward
        if (isFeeding) {
          actor.feedExcitement = Math.min(
            1.0,
            actor.feedExcitement + delta * 3.2,
          );
        } else {
          actor.feedExcitement = Math.max(
            0.0,
            actor.feedExcitement - delta * 1.35,
          );
        }
        const e = actor.feedExcitement;

        const theta = elapsedTime * actor.speed + actor.phase;
        const prevX = actor.root.position.x;
        const prevZ = actor.root.position.z;

        // Standard peaceful mid-tank elliptical orbit
        const orbitX = Math.sin(theta) * actor.orbitRx;
        const orbitZ = Math.sin(theta * 2.0) * actor.orbitRz;
        const orbitY =
          actor.baseY +
          Math.sin(elapsedTime * 1.8 + actor.phase) * actor.orbitRy;

        // Excited front-glass feeding trajectory (right behind the front viewing glass at z = +0.52m)
        const feedSweepRate = f === 0 ? 2.75 : -3.15;
        const feedX =
          Math.sin(elapsedTime * feedSweepRate + actor.phase) *
            (f === 0 ? 0.56 : 0.44) +
          Math.cos(elapsedTime * 5.6 + f * 2.1) * 0.07;
        const feedZ =
          0.36 + Math.sin(elapsedTime * 6.4 + actor.phase + f * 1.7) * 0.05;
        const feedY =
          (f === 0 ? 1.88 : 1.66) +
          Math.sin(elapsedTime * 5.2 + actor.phase) * 0.16;

        const nextX = THREE.MathUtils.lerp(orbitX, feedX, e);
        const nextY = THREE.MathUtils.lerp(orbitY, feedY, e);
        const nextZ = THREE.MathUtils.lerp(orbitZ, feedZ, e);

        actor.root.position.set(nextX, nextY, nextZ);

        const dx = nextX - prevX;
        const dz = nextZ - prevZ;
        let orbitYaw = actor.root.rotation.y;
        if (Math.hypot(dx, dz) > 0.0001) {
          orbitYaw = Math.atan2(dx, dz);
        }
        // When excited at the front glass, orient the fish toward the front glass (+Z, yaw ≈ 0) with eager nibbling turns
        const glassFacingYaw =
          Math.sin(elapsedTime * 5.2 + actor.phase) * 0.52 +
          THREE.MathUtils.clamp(dx * 12.0, -0.55, 0.55);
        actor.root.rotation.y = THREE.MathUtils.lerp(
          orbitYaw,
          glassFacingYaw,
          e * 0.72,
        );

        // Upward-nibbling pitch toward the sinking golden flakes when excited
        const feedPitch =
          -0.28 + Math.sin(elapsedTime * 9.5 + actor.phase) * 0.14;
        actor.root.rotation.x = THREE.MathUtils.lerp(0, feedPitch, e);

        // Rapid excited tail wag & pectoral fin flutter (up to 2.8x faster!)
        const wagFreq = THREE.MathUtils.lerp(10.5, 29.0, e);
        const wagAmp = THREE.MathUtils.lerp(0.42, 0.72, e);
        actor.tailPivot.rotation.y =
          Math.sin(elapsedTime * wagFreq + actor.phase) * wagAmp;

        const flapFreq = THREE.MathUtils.lerp(7.5, 23.5, e);
        const flapAmp = THREE.MathUtils.lerp(0.22, 0.44, e);
        const finFlap =
          Math.sin(elapsedTime * flapFreq + actor.phase) * flapAmp;
        actor.pectoralL.rotation.z = -1.1 + finFlap;
        actor.pectoralR.rotation.z = 1.1 - finFlap;
      }

      // 1C. Rising air bubbles (faster bubbling during feeding excitement)
      const bubbleSpeedBoost = isFeeding ? 1.85 : 1.0;
      for (let b = 0; b < t.bubbles.length; b++) {
        const bub = t.bubbles[b];
        const cycle =
          (elapsedTime * bub.speed * bubbleSpeedBoost + bub.phase) % 1.0;
        bub.mesh.position.set(
          bub.baseX + Math.sin(elapsedTime * 3.2 + bub.phase) * 0.035,
          1.02 + cycle * 1.25,
          bub.baseZ + Math.cos(elapsedTime * 2.8 + bub.phase) * 0.03,
        );
      }

      // 1D. Swaying kelp blades
      for (let k = 0; k < t.kelpBlades.length; k++) {
        const kb = t.kelpBlades[k];
        kb.mesh.rotation.z =
          kb.baseRotZ + Math.sin(elapsedTime * 1.9 + kb.phase) * 0.11;
      }
    }

    // 2. Animate all 8 Carnival Collectible Vitrines (only visible after winning at the Carnival!)
    for (let i = 0; i < carnivalVitrines.length; i++) {
      const v = carnivalVitrines[i];
      if (!v.prizeBox.group.visible) continue;
      v.prizeBox.setOpenProgress(1.0, elapsedTime + i * 0.6);
      v.prizeBox.charmPivot.rotation.y = elapsedTime * 0.85 + i * 0.7;
    }
  };

  return {
    group,
    colliders,
    getProximityPrompt,
    getActiveCaption,
    interact,
    handleKeyAction,
    exitInspectMode,
    applyLookDelta,
    getCameraState,
    update,
    dispose: () => {
      unsubscribeFish();
      unsubscribeCarnival();
      for (const v of carnivalVitrines) {
        v.prizeBox.dispose();
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    },
  };
}
