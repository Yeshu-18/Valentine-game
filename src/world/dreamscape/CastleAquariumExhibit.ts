import * as THREE from 'three';
import {
  CollectibleFishVariety,
  EMERALD_POND_FISH_VARIETIES,
  getCollectedFishIds,
  recordCollectedFishId,
  subscribeCollectedFishIds,
} from '../EmeraldFoothillsFishingPond';
import { ResourceTracker, createHeartShape2D } from '../ProceduralKit';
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
  index: number;
  romanNumeral: string;
  variety: CollectibleFishVariety;
  lx: number;
  lz: number;
  rotY: number;
  tankGroup: THREE.Group;
  fishActors: TankFishActor[];
  bubbles: TankBubble[];
  kelpBlades: TankKelpBlade[];
  plaqueCanvas: HTMLCanvasElement;
  plaqueTex: THREE.CanvasTexture;
  crownBeaconMat: THREE.MeshStandardMaterial;
  uncollectedPlaceholderGroup: THREE.Group;
  inspectCamWorldPos: THREE.Vector3;
  inspectLookWorldPos: THREE.Vector3;
  plaqueWorldPos: THREE.Vector3;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const;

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

function drawAquariumPlaqueCanvas(
  canvas: HTMLCanvasElement,
  romanNumeral: string,
  variety: CollectibleFishVariety,
  isCollected: boolean,
  isShowcaseAll: boolean,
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

  // Subtle radial glow in the fish's primary color
  const halo = ctx.createRadialGradient(512, 240, 20, 512, 240, 440);
  halo.addColorStop(0.0, `${variety.primaryColorHex}44`);
  halo.addColorStop(0.6, `${variety.accentColorHex}18`);
  halo.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1024, 560);

  // 2. Engraved Double Brass & Gold Filigree Border
  ctx.strokeStyle = '#d8b467';
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 992, 528);

  ctx.strokeStyle = variety.primaryColorHex;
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

  // 3. Header Banner: Exhibit Number & Rarity
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText(
    `♕ ROYAL AQUARIUM EXHIBIT ${romanNumeral}  •  ${variety.rarity.toUpperCase()} ♕`,
    512,
    78,
  );

  // 4. Species Title
  ctx.save();
  ctx.shadowColor = variety.primaryColorHex;
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(variety.name, 512, 138);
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
  ctx.fillStyle = variety.primaryColorHex;
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('♥', 512, 178);

  // 5. Catch Origin & Location Plaque Box (Where It Was Caught)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(76, 200, 872, 146);
  ctx.strokeStyle = 'rgba(216, 180, 103, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(76, 200, 872, 146);

  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(`CAUGHT AT: ${variety.catchLocation}`, 512, 234);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '22px Georgia, serif';
  wrapCanvasText(ctx, variety.catchHabitatNote, 512, 276, 810, 30);

  // 6. Keepsake Title & Romantic Message
  ctx.fillStyle = '#f9a8d4';
  ctx.font = 'italic bold 22px Georgia, serif';
  ctx.fillText(variety.keepsakeTitle, 512, 382);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'italic 21px Georgia, serif';
  wrapCanvasText(ctx, `“${variety.keepsakeMessage}”`, 512, 418, 830, 28);

  // 7. Collection Status Badge at Bottom
  const isDisplayed = isCollected || isShowcaseAll;
  ctx.fillStyle = isCollected
    ? 'rgba(16, 185, 129, 0.25)'
    : isShowcaseAll
      ? 'rgba(245, 158, 11, 0.25)'
      : 'rgba(244, 63, 94, 0.22)';
  ctx.fillRect(172, 474, 680, 38);
  ctx.strokeStyle = isCollected
    ? '#34d399'
    : isShowcaseAll
      ? '#fbbf24'
      : '#fb7185';
  ctx.lineWidth = 2;
  ctx.strokeRect(172, 474, 680, 38);

  ctx.fillStyle = isCollected
    ? '#6ee7b7'
    : isShowcaseAll
      ? '#fde047'
      : '#fda4af';
  ctx.font = 'bold 19px Georgia, serif';
  const statusLabel = isCollected
    ? '✦ COLLECTED BY HARSHA & DISPLAYED IN ROYAL AQUARIUM ✦'
    : isShowcaseAll
      ? '✦ ROYAL SHOWCASE PREVIEW  •  CATCH AT EMERALD FOOTHILLS POND ✦'
      : '◇ UNCOLLECTED  •  CATCH AT EMERALD FOOTHILLS POND OR PRESS [R] TO PREVIEW ◇';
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
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText(title, 512, 102);

    ctx.fillStyle = '#99f6e4';
    ctx.font = 'italic 26px Georgia, serif';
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

  // The Aquarium Exhibit Room is housed on Castle Level -1 (y0 = -4.5m),
  // with an additional illuminated Entrance Portal Sign on Floor 1 above the staircase (lx = -3.95, lz = 11.2).
  const y0 = -4.5;
  const floorWorldY = baseY + y0;

  let collectedIds = new Set<string>(getCollectedFishIds());
  // Default showcaseAllSpecies to true if the player hasn't caught any fish yet so the Aquarium Exhibit is immediately alive with swimming fish,
  // while still accurately badging which species were personally caught vs. previewed, and allowing [R] to toggle anytime!
  let showcaseAllSpecies = false;
  let inspectedTankIndex = -1;
  let cameraBlendAlpha = 0.0;

  let audioCtx: AudioContext | null = null;
  const playExhibitChime = (freq1 = 587.33, freq2 = 880.0) => {
    try {
      if (!audioCtx && typeof window !== 'undefined') {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (Ctor) audioCtx = new Ctor();
      }
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq1, now);
      osc.frequency.exponentialRampToValueAtTime(freq2, now + 0.22);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    } catch {
      // Ignore audio fallback
    }
  };

  // ==========================================================================
  // 1. FLOOR 1 STAIRWELL ENTRANCE SIGN ("▼ ROYAL AQUARIUM EXHIBIT ▼")
  // ==========================================================================
  const f1EntranceBannerTex = createHeaderBannerTexture(
    tracker,
    '♕ ROYAL AQUARIUM EXHIBIT ♕',
    '▼ Walk Down Stairs or Take Elevator [B] • Emerald Foothills Fish Collection ▼',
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

  // Enclosed Royal Aquarium Gallery Perimeter Walls (y = -4.5m .. -0.15m, height = 4.35m)
  // Eliminates any open underground void gaps and frames the 5 Aquarium Tanks in a bright pearl-marble & gold gallery
  const wallH = 4.35;
  const wallCenterY = y0 + wallH * 0.5;
  const basementWallConfigs = [
    // South Wall (behind Centerpiece Tank III)
    { x: 0, z: -13.4, w: 27.2, d: 0.4 },
    // West Wall (behind Tanks I & II)
    { x: -13.4, z: 0, w: 0.4, d: 27.2 },
    // East Wall (behind Tanks IV & V)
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
  // Keeps the entire central floor 100% open and unobstructed for third-person camera rotation!
  const exhibitBannerTex = createHeaderBannerTexture(
    tracker,
    '♕ ROYAL CASTLE AQUARIUM EXHIBIT ♕',
    'Emerald Foothills Collected Fish Species  •  Approach Any Plaque & Press [E] to Inspect',
  );
  const exhibitBannerMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      map: exhibitBannerTex,
      side: THREE.FrontSide,
    }),
  );
  const exhibitBannerBoard = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(5.6, 1.18, 0.1)),
    mats.champagneGold,
  );
  exhibitBannerBoard.position.set(4.6, y0 + 2.95, 13.14);
  const exhibitBannerPlaneGeo = tracker.trackGeo(
    new THREE.PlaneGeometry(5.42, 1.04),
  );
  const exhibitBannerSouth = new THREE.Mesh(
    exhibitBannerPlaneGeo,
    exhibitBannerMat,
  );
  exhibitBannerSouth.position.set(4.6, y0 + 2.95, 13.08);
  exhibitBannerSouth.rotation.y = Math.PI; // Faces South (-Z) into the Aquarium Exhibit room
  group.add(exhibitBannerBoard, exhibitBannerSouth);

  // Single warm-aqua ambient PointLight illuminating the Aquarium Exhibit Hall
  const aquariumHallLight = new THREE.PointLight('#67e8f9', 1.85, 22.0, 1.3);
  aquariumHallLight.position.set(0, y0 + 3.85, -1.5);
  group.add(aquariumHallLight);

  // ==========================================================================
  // 3. SHARED TANK, CORAL, FISH & PLAQUE GEOMETRIES & MATERIALS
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

  // Habitat Prop Geometries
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

  // Sculpted 3D Fish Geometries (matching EmeraldFoothillsFishingPond species design, scaled up 1.55x for gallery showcase clarity)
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

  // Brass & Rose-Marble Plaque Lectern Geometries (positioned 1.05m in front of each tank)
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
  // 4. BUILD THE 5 AQUARIUM DISPLAY TANKS & ENGRAVED PLAQUES
  // ==========================================================================
  // Arrange the 5 tanks in a grand crescent arc facing the central gallery floor:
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

  tankPlacements.forEach((tp, idx) => {
    const variety = EMERALD_POND_FISH_VARIETIES[tp.varietyIdx];
    const roman = ROMAN_NUMERALS[idx];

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

    // 4 Golden Corner Pillars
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

    // Top Crown Status Gem Beacon
    const crownBeaconMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(variety.primaryColorHex),
        emissive: new THREE.Color(variety.accentColorHex),
        emissiveIntensity: 1.25,
        roughness: 0.15,
        metalness: 0.3,
      }),
    );
    const crownBeacon = new THREE.Mesh(tankCrownBeaconGeo, crownBeaconMat);
    crownBeacon.position.set(0, 2.74, 0);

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
    );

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

    // 4.4 Pair of Sculpted 3D Collected Fish inside the Tank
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
      });
    }

    // Subtle glowing silhouette crystal heart inside tank when species is not yet caught & preview is off
    const uncollectedPlaceholderGroup = new THREE.Group();
    uncollectedPlaceholderGroup.position.set(0, 1.58, 0);
    const placeholderGem = new THREE.Mesh(
      tracker.trackGeo(new THREE.OctahedronGeometry(0.18, 0)),
      crownBeaconMat,
    );
    uncollectedPlaceholderGroup.add(placeholderGem);
    tankGroup.add(uncollectedPlaceholderGroup);

    // 4.5 Engraved Brass & Rose-Marble Plaque on Angled Lectern Stand in front of Tank (+Z = +1.06m in tank-local space)
    const lecternGroup = new THREE.Group();
    lecternGroup.position.set(0, 0, 1.06);

    const lecternBase = new THREE.Mesh(lecternBaseDiscGeo, mats.blushRoseMarble);
    const lecternPost = new THREE.Mesh(lecternPedestalGeo, mats.champagneGold);
    lecternGroup.add(lecternBase, lecternPost);

    const plaqueHolderPivot = new THREE.Group();
    plaqueHolderPivot.position.set(0, 0.94, 0.04);
    plaqueHolderPivot.rotation.x = -0.52; // Tilted 30 degrees upward toward the viewer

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

    // Precompute world positions for collision, proximity prompts, and close-up plaque/tank camera inspection
    const sinY = Math.sin(tp.rotY);
    const cosY = Math.cos(tp.rotY);
    const tankWorldX = originX + tp.lx;
    const tankWorldZ = originZ + tp.lz;

    // Tank collider & lectern collider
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

    // Close-up inspection camera sits 2.35m in front of the tank along its front normal (+sinY, +cosY),
    // framing both the tilted engraved plaque in the lower half and the swimming 3D fish in the upper half!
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

    tanks.push({
      index: idx,
      romanNumeral: roman,
      variety,
      lx: tp.lx,
      lz: tp.lz,
      rotY: tp.rotY,
      tankGroup,
      fishActors,
      bubbles,
      kelpBlades,
      plaqueCanvas,
      plaqueTex,
      crownBeaconMat,
      uncollectedPlaceholderGroup,
      inspectCamWorldPos,
      inspectLookWorldPos,
      plaqueWorldPos,
    });
  });

  // ==========================================================================
  // 5. SYNC COLLECTED FISH STATE & PLAQUE RENDERING
  // ==========================================================================
  const refreshAllTanksAndPlaques = () => {
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      const isCollected = collectedIds.has(t.variety.id);
      const showFish = isCollected || showcaseAllSpecies;

      for (const actor of t.fishActors) {
        actor.root.visible = showFish;
      }
      t.uncollectedPlaceholderGroup.visible = !showFish;
      t.crownBeaconMat.emissiveIntensity = showFish ? 1.45 : 0.25;

      drawAquariumPlaqueCanvas(
        t.plaqueCanvas,
        t.romanNumeral,
        t.variety,
        isCollected,
        showcaseAllSpecies,
      );
      t.plaqueTex.needsUpdate = true;
    }
  };

  const unsubscribeFish = subscribeCollectedFishIds((ids) => {
    collectedIds = new Set(ids);
    refreshAllTanksAndPlaques();
  });

  // Helper to find the nearest aquarium tank/plaque to the player
  const findNearestTank = (
    playerPos: THREE.Vector3,
    maxDist = 3.2,
  ): AquariumTankInstance | null => {
    if (Math.abs(playerPos.y - floorWorldY) > 2.2) return null;
    let best: AquariumTankInstance | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];
      const d = Math.hypot(
        playerPos.x - t.plaqueWorldPos.x,
        playerPos.z - t.plaqueWorldPos.z,
      );
      if (d <= bestDist) {
        bestDist = d;
        best = t;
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
  // 6. INTERACTION, PROXIMITY PROMPTS & CAMERA FOCUS
  // ==========================================================================
  const _cameraStateOut: AquariumCameraState = {
    active: false,
    inspectedTankIndex: -1,
    camWorldPos: new THREE.Vector3(),
    lookWorldPos: new THREE.Vector3(),
    blendAlpha: 0,
  };

  const getProximityPrompt = (playerPos: THREE.Vector3): string | null => {
    if (inspectedTankIndex >= 0) {
      const t = tanks[inspectedTankIndex];
      return `Inspecting Exhibit ${t.romanNumeral}: ${t.variety.name} · [◄/► or 1-5] Switch Plaque · [R] ${
        showcaseAllSpecies ? 'Show Only Caught' : 'Display All 5 Species'
      } · [E] Exit`;
    }

    const nearTank = findNearestTank(playerPos, 3.2);
    if (nearTank) {
      const isCaught = collectedIds.has(nearTank.variety.id);
      const statusTag = isCaught
        ? 'Displayed'
        : showcaseAllSpecies
          ? 'Previewing'
          : 'Press [R] to Display';
      return `[E] Inspect '${nearTank.variety.name}' Plaque (${statusTag}) · [R] ${
        showcaseAllSpecies ? 'Show Caught Only' : 'Display All 5 Species'
      }`;
    }

    if (isPlayerInsideAquariumRoom(playerPos)) {
      return `Royal Aquarium Exhibit (${collectedIds.size}/5 Caught at Emerald Foothills) · Approach Any Plaque & Press [E] · [R] ${
        showcaseAllSpecies ? 'Show Caught Only' : 'Display All 5 Species'
      }`;
    }

    return null;
  };

  const getActiveCaption = (): string | null => {
    if (inspectedTankIndex >= 0 && inspectedTankIndex < tanks.length) {
      const t = tanks[inspectedTankIndex];
      return `${t.variety.name} — Caught at: ${t.variety.catchLocation}. ${t.variety.catchHabitatNote}`;
    }
    return null;
  };

  const interact = (playerPos: THREE.Vector3): boolean => {
    if (inspectedTankIndex >= 0) {
      inspectedTankIndex = -1;
      playExhibitChime(659.25, 523.25);
      return true;
    }

    const nearTank = findNearestTank(playerPos, 3.2);
    if (nearTank) {
      inspectedTankIndex = nearTank.index;
      cameraBlendAlpha = 0.0;
      playExhibitChime(523.25, 783.99);
      return true;
    }

    if (isPlayerInsideAquariumRoom(playerPos)) {
      // If standing in the center of the Aquarium Exhibit room, open Exhibit III (Centerpiece) inspection
      inspectedTankIndex = 2;
      cameraBlendAlpha = 0.0;
      playExhibitChime(523.25, 783.99);
      return true;
    }

    return false;
  };

  const handleKeyAction = (
    code: string,
    playerPos?: THREE.Vector3,
  ): boolean => {
    const inRoom =
      inspectedTankIndex >= 0 ||
      (playerPos ? isPlayerInsideAquariumRoom(playerPos) : false);
    if (!inRoom) return false;

    if (code === 'KeyR') {
      showcaseAllSpecies = !showcaseAllSpecies;
      if (showcaseAllSpecies && collectedIds.size < EMERALD_POND_FISH_VARIETIES.length) {
        // Also allow displaying all 5 species in the tanks when toggled
        for (const v of EMERALD_POND_FISH_VARIETIES) {
          recordCollectedFishId(v.id);
        }
      }
      refreshAllTanksAndPlaques();
      playExhibitChime(587.33, 880.0);
      return true;
    }

    if (inspectedTankIndex >= 0) {
      if (code === 'ArrowRight' || code === 'KeyD') {
        inspectedTankIndex = (inspectedTankIndex + 1) % tanks.length;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'ArrowLeft' || code === 'KeyA') {
        inspectedTankIndex =
          (inspectedTankIndex - 1 + tanks.length) % tanks.length;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Digit1') {
        inspectedTankIndex = 0;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Digit2') {
        inspectedTankIndex = 1;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Digit3') {
        inspectedTankIndex = 2;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Digit4') {
        inspectedTankIndex = 3;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Digit5') {
        inspectedTankIndex = 4;
        playExhibitChime(587.33, 783.99);
        return true;
      }
      if (code === 'Escape') {
        inspectedTankIndex = -1;
        playExhibitChime(659.25, 523.25);
        return true;
      }
    }

    return false;
  };

  let inspectLookOffsetYaw = 0;
  let inspectLookOffsetPitch = 0;

  const exitInspectMode = () => {
    inspectedTankIndex = -1;
    inspectLookOffsetYaw = 0;
    inspectLookOffsetPitch = 0;
  };

  const applyLookDelta = (yawDelta: number, pitchDelta: number) => {
    if (inspectedTankIndex < 0) return;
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
    if (inspectedTankIndex >= 0 && inspectedTankIndex < tanks.length) {
      const t = tanks[inspectedTankIndex];
      _cameraStateOut.active = true;
      _cameraStateOut.inspectedTankIndex = inspectedTankIndex;
      _cameraStateOut.camWorldPos.copy(t.inspectCamWorldPos);
      _cameraStateOut.lookWorldPos.copy(t.inspectLookWorldPos);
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
  // 7. PER-FRAME ANIMATION LOOP (SWIMMING FISH, TAIL WAG, KELP & BUBBLES)
  // ==========================================================================
  const update = (
    delta: number,
    elapsedTime: number,
    playerPos: THREE.Vector3,
  ) => {
    if (inspectedTankIndex >= 0) {
      if (Math.abs(playerPos.y - floorWorldY) > 2.5) {
        inspectedTankIndex = -1;
      } else {
        cameraBlendAlpha = Math.min(1.0, cameraBlendAlpha + delta * 3.2);
      }
    } else {
      cameraBlendAlpha = Math.max(0.0, cameraBlendAlpha - delta * 3.5);
    }

    // Animate all 5 tanks
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i];

      // 1. Swimming collected fish inside tank
      for (let f = 0; f < t.fishActors.length; f++) {
        const actor = t.fishActors[f];
        if (!actor.root.visible) continue;

        const theta = elapsedTime * actor.speed + actor.phase;
        const prevX = actor.root.position.x;
        const prevZ = actor.root.position.z;

        const nextX = Math.sin(theta) * actor.orbitRx;
        const nextZ = Math.sin(theta * 2.0) * actor.orbitRz;
        const nextY =
          actor.baseY + Math.sin(elapsedTime * 1.8 + actor.phase) * actor.orbitRy;

        actor.root.position.set(nextX, nextY, nextZ);

        const dx = nextX - prevX;
        const dz = nextZ - prevZ;
        if (Math.hypot(dx, dz) > 0.0001) {
          actor.root.rotation.y = Math.atan2(dx, dz);
        }
        actor.tailPivot.rotation.y =
          Math.sin(elapsedTime * 10.5 + actor.phase) * 0.42;
        const finFlap = Math.sin(elapsedTime * 7.5 + actor.phase) * 0.22;
        actor.pectoralL.rotation.z = -1.1 + finFlap;
        actor.pectoralR.rotation.z = 1.1 - finFlap;
      }

      // 2. Uncollected crystal placeholder gentle spin
      if (t.uncollectedPlaceholderGroup.visible) {
        t.uncollectedPlaceholderGroup.rotation.y = elapsedTime * 1.4 + i;
        t.uncollectedPlaceholderGroup.position.y =
          1.58 + Math.sin(elapsedTime * 2.2 + i) * 0.08;
      }

      // 3. Rising air bubbles
      for (let b = 0; b < t.bubbles.length; b++) {
        const bub = t.bubbles[b];
        const cycle = (elapsedTime * bub.speed + bub.phase) % 1.0;
        bub.mesh.position.set(
          bub.baseX + Math.sin(elapsedTime * 3.2 + bub.phase) * 0.035,
          1.02 + cycle * 1.25,
          bub.baseZ + Math.cos(elapsedTime * 2.8 + bub.phase) * 0.03,
        );
      }

      // 4. Swaying kelp blades
      for (let k = 0; k < t.kelpBlades.length; k++) {
        const kb = t.kelpBlades[k];
        kb.mesh.rotation.z =
          kb.baseRotZ + Math.sin(elapsedTime * 1.9 + kb.phase) * 0.11;
      }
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
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    },
  };
}
