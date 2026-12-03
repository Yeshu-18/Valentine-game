/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  KeyRound,
  Link as LinkIcon,
  Lock,
  MapPin,
  MousePointerClick,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  AmbientSoundController,
  resolveRegionAmbientProfile,
} from './world/AmbientSoundController';
import { createAtmosphereSystem } from './world/AtmosphereSystem';
import { createCentralPlaza } from './world/CentralPlaza';
import { createDistantLandmarks } from './world/DistantLandmarks';
import { createIslandTerrain } from './world/IslandTerrain';
import { createMagicFlightSystem } from './world/MagicFlight';
import { createMagicMysteryBoxSystem } from './world/MagicMysteryBox';
import { createPlayerAvatar } from './world/PlayerCharacter';
import {
  CameraMode,
  PlayerControllerBundle,
  PlayerTelemetry,
  createPlayerController,
} from './world/PlayerController';
import { createVegetationSystem } from './world/VegetationSystem';
import {
  CritterChaseHudState,
  CuteAnimalNpcSystemBundle,
  createCuteAnimalNpcSystem,
} from './world/CuteAnimalNpcSystem';
import {
  EMERALD_POND_FISH_VARIETIES,
  EmeraldFishingPondHudState,
  EmeraldFoothillsFishingPondBundle,
  createEmeraldFoothillsFishingPond,
} from './world/EmeraldFoothillsFishingPond';
import { createWizardingSchoolSystem } from './world/WizardingSchool';
import { createAncientForestSystem } from './world/forest/AncientForest';
import { createEnchantedGardenSystem } from './world/forest/EnchantedGarden';
import { createAuroraUndergroundCinematic } from './world/cinematics/AuroraUndergroundCinematic';
import { AuroraDialogueCard } from './world/cinematics/AuroraDialogueCard';
import { AuroraDialogueLine } from './world/cinematics/auroraDialogueData';
import { createCarnivalDistrict } from './world/carnival/CarnivalDistrict';
import { createDreamCastle } from './world/dreamscape/DreamCastle';
import { createPlayfulBrickWorkshop } from './world/dreamscape/CastleLegoWorkshop';
import { createHeartlinePrecinct } from './world/heartline/HeartlinePrecinctManager';
import {
  createHeartGalleryPlacementTool,
  HeartGalleryPlacementTool,
} from './world/dreamscape/HeartGalleryPlacementTool';
import {
  createDreamWorldRevealDirector,
  DreamWorldRevealDirector,
  DreamWorldRevealUiState,
} from './world/cinematics/DreamWorldRevealDirector';
import {
  BROOM_STAND_POS,
  CASTLE_KEEP_POS,
  CASTLE_TERRACE_POS,
  EMERALD_POND_POS,
  ISLAND_ZONES,
  castleLocalToWorld,
  getTerrainHeight,
} from './world/terrainMath';
import {
  GameChapterPhase,
  isNearSpecialGate,
  loadSavedStoryPhase,
  saveStoryPhase,
} from './world/story/GameStoryDirector';
import { PrequelGame } from './prequel/PrequelGame';
import { SequelScene } from './world/story/SequelScene';
import {
  createPrivateWorldScene,
  PrivateWorldSceneBundle,
} from './world/privateWorld/PrivateWorldScene';
import {
  createPrivateWorldController,
  PrivateWorldControllerBundle,
  PrivateWorldTelemetry,
} from './world/privateWorld/PrivateWorldController';
import {
  PRIVATE_WORLD_ANCHORS,
  getPrivatePlayerGroundHeight,
} from './world/privateWorld/privateWorldMath';
import { PrivatePathLightingTelemetry } from './world/privateWorld/PrivatePathLighting';
import { StoryAudioSynthesizer } from './world/story/storyAudio';

/**
 * Combined ACESFilmic Tone Mapping + Warm Golden-Hour Color-Grading + Soft Romantic Vignette + sRGB Output Pass.
 * Folds GoldenHourGradeShader and OutputPass into a single full-screen pass to cut fillrate overhead.
 */
const GoldenHourGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignetteStrength: { value: 0.26 },
    uToneMappingExposure: { value: 0.95 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uToneMappingExposure;
    varying vec2 vUv;

    vec3 gradeRRTAndODTFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    vec3 gradeACESFilmic(vec3 color) {
      const mat3 ACESInputMat = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777
      );
      const mat3 ACESOutputMat = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602
      );
      color *= uToneMappingExposure / 0.6;
      color = ACESInputMat * color;
      color = gradeRRTAndODTFit(color);
      color = ACESOutputMat * color;
      return clamp(color, 0.0, 1.0);
    }

    vec3 gradeLinearToSRGB(vec3 value) {
      return mix(
        pow(value, vec3(0.41666)) * 1.055 - vec3(0.055),
        value * 12.92,
        vec3(lessThanEqual(value, vec3(0.0031308)))
      );
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = gradeACESFilmic(texel.rgb);

      // Subtle warm golden-hour highlight & shadow balance
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmHighlight = vec3(1.03, 0.99, 0.93);
      vec3 cozyShadow = vec3(0.96, 0.94, 1.02);
      col *= mix(cozyShadow, warmHighlight, smoothstep(0.15, 0.85, luma));

      // Gentle S-curve contrast for natural depth
      col = mix(col, smoothstep(0.0, 1.0, col), 0.12);

      // Soft romantic peripheral vignette
      vec2 centered = vUv - vec2(0.5);
      float distSq = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.16, 0.72, distSq) * uVignetteStrength;
      col *= vig;

      col = gradeLinearToSRGB(clamp(col, 0.0, 1.0));
      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PlayerControllerBundle | null>(null);
  const placementToolRef = useRef<HeartGalleryPlacementTool | null>(null);
  const hudCoordsRef = useRef<HTMLSpanElement | null>(null);
  const hudElevRef = useRef<HTMLSpanElement | null>(null);
  const hudAglRef = useRef<HTMLSpanElement | null>(null);
  const hudSpeedRef = useRef<HTMLSpanElement | null>(null);
  const hudMotionRef = useRef<HTMLSpanElement | null>(null);

  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [telemetry, setTelemetry] = useState<PlayerTelemetry>(() => ({
    x: -16.5,
    y: getTerrainHeight(-16.5, 16.0),
    z: 16.0,
    speed: 0,
    altitudeAboveGround: 0,
    isSprinting: false,
    isBoosting: false,
    locomotionState: 'walk',
    broomState: 'IDLE_AT_STAND',
    broomPromptMode: 'none',
    mysteryPromptMode: 'none',
    mysteryCaption: null,
    flightCaption: null,
    schoolPrompt: { id: 'none', title: '', actionLabel: '' },
    schoolBanner: null,
    hasHarshaKey: false,
    castleGateState: 'LOCKED',
    castleAwaitsBanner: false,
    cinematicTime: 0,
    isOverCastleTerrace: false,
    cameraMode: 'third-person',
    cameraDistance: 6.2,
    regionName: 'Central Plaza',
    regionSubtitle: 'The Heart of the Dream World',
    isPointerLocked: false,
    auroraPrompt: null,
    carnivalPrompt: null,
    carnivalOverlay: null,
    carnivalPrizesCount: 0,
    castlePrompt: null,
    castleFountainCaption: null,
    legoWorkshopState: null,
  }));

  const [auroraDialogue, setAuroraDialogue] = useState<AuroraDialogueLine | null>(null);
  const lastAuroraDialogueRef = useRef<AuroraDialogueLine | null>(null);
  const [dialogueRevealSignal, setDialogueRevealSignal] = useState(0);
  const lastDialogueRevealSignalRef = useRef(0);

  const [selectedGalleryFrame, setSelectedGalleryFrame] = useState(0);
  const portraitFileInputRef = useRef<HTMLInputElement | null>(null);

  const [storyPhase, setStoryPhase] = useState<GameChapterPhase>(() =>
    loadSavedStoryPhase(),
  );
  const storyPhaseRef = useRef<GameChapterPhase>(storyPhase);
  const revealDirectorRef = useRef<DreamWorldRevealDirector | null>(null);
  const hasTriggeredFromPrequelRef = useRef(false);
  const [revealUiState, setRevealUiState] = useState<DreamWorldRevealUiState>({
    active: false,
    stage: 'IDLE',
    stageLabel: '',
    progress: 0,
    warmVeilOpacity: 0,
    warmTintOpacity: 0,
    focusBlurPx: 0,
    dedicationOpacity: 0,
    interiorMistVeilOpacity: 0,
  });
  const [prequelTargetChapter, setPrequelTargetChapter] = useState<
    'CHAPTER_1' | 'CHAPTER_2' | 'CELL_04'
  >('CHAPTER_1');
  const [prequelJumpSignal, setPrequelJumpSignal] = useState(0);
  const [nearSpecialGate, setNearSpecialGate] = useState(false);
  const nearSpecialGateRef = useRef(false);
  const [devSwitcherOpen, setDevSwitcherOpen] = useState(false);
  const devSwitcherOpenRef = useRef(false);
  const ambientSoundRef = useRef<AmbientSoundController | null>(null);
  const [ambientMuted, setAmbientMuted] = useState(false);
  const cuteAnimalsRef = useRef<CuteAnimalNpcSystemBundle | null>(null);
  const [critterChaseHud, setCritterChaseHud] = useState<CritterChaseHudState>({
    activePrompt: null,
    recentCatchBanner: null,
    squirrelsCaught: 0,
    ratsCaught: 0,
    totalCaught: 0,
  });
  const fishingPondRef = useRef<EmeraldFoothillsFishingPondBundle | null>(null);
  const [fishingPondHud, setFishingPondHud] =
    useState<EmeraldFishingPondHudState>({
      nearPier: false,
      distanceToPierMeters: 99,
      phase: 'IDLE',
      statusHint: 'Press [E] to Cast Line',
      reelProgress: 0.32,
      hookDistanceMeters: 4.2,
      isFishPullingBack: false,
      hookedFishVariety: null,
      lastCatch: null,
      discoveredFishIds: [],
      totalFishCaught: 0,
    });

  // Phase 4.1: Private Romantic World Shared-Renderer State & Refs
  const heartIslandGroupRef = useRef<THREE.Group | null>(null);
  const privateWorldSceneRef = useRef<PrivateWorldSceneBundle | null>(null);
  const privateWorldControllerRef = useRef<PrivateWorldControllerBundle | null>(
    null,
  );
  const atmosphereRef = useRef<ReturnType<typeof createAtmosphereSystem> | null>(
    null,
  );
  const [privateDebugVisible, setPrivateDebugVisible] = useState(false);
  const [privateVegetationVisible, setPrivateVegetationVisible] =
    useState(true);
  const [privatePathTelemetry, setPrivatePathTelemetry] =
    useState<PrivatePathLightingTelemetry>(() => ({
      activeRouteId: 'primary-route',
      activeRouteName: 'Primary Route',
      nearestPathDist: 0,
      arcDistanceMeters: 0,
      routeTotalLengthMeters: 280,
      waveLeadMeters: 0,
      activeGlowingStones: 0,
      totalEmbeddedStones: 0,
    }));
  const [privateWorldTelemetry, setPrivateWorldTelemetry] =
    useState<PrivateWorldTelemetry>(() => ({
      x: PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.x,
      y: getPrivatePlayerGroundHeight(
        PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.x,
        PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.z,
      ),
      z: PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.z,
      terrainElevation: getPrivatePlayerGroundHeight(
        PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.x,
        PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.z,
      ),
      speed: 0,
      isSprinting: false,
      regionName: PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.name,
      regionSubtitle: PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE.subtitle,
      nearReturnGate: true,
      isTopDownView: false,
      cameraViewPreset: 'STANDARD',
      cameraZoomDistance: 5.6,
      debugOverlayEnabled: false,
      activeInteractionPrompt: null,
      interactionMode: 'NONE',
      telescopeView: null,
      connectedSkyNodesCount: 1,
    }));

  const triggerDreamWorldReveal = (forceReplay = false) => {
    if (!forceReplay && hasTriggeredFromPrequelRef.current) {
      setStoryPhase('DREAM_WORLD');
      return;
    }
    hasTriggeredFromPrequelRef.current = true;
    setStoryPhase('DREAM_WORLD');
    const spawnYaw = Math.atan2(
      BROOM_STAND_POS.x - -16.5,
      BROOM_STAND_POS.z - 16.0,
    );
    controllerRef.current?.teleportTo(-16.5, 16.0, spawnYaw);
    revealDirectorRef.current?.startSequence();
  };

  useEffect(() => {
    storyPhaseRef.current = storyPhase;
    saveStoryPhase(storyPhase);
    if (storyPhase !== 'DREAM_WORLD') {
      revealDirectorRef.current?.skipToEnd();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }

    if (storyPhase === 'EPILOGUE') {
      controllerRef.current?.setActive(false);
      if (heartIslandGroupRef.current) {
        heartIslandGroupRef.current.visible = false;
      }
      if (privateWorldSceneRef.current) {
        privateWorldSceneRef.current.group.visible = true;
        privateWorldSceneRef.current.resetPathLighting();
      }
      privateWorldControllerRef.current?.resetToArrivalShore();
      privateWorldControllerRef.current?.setActive(true);
      atmosphereRef.current?.setPrivateWorldMoonlightMode(
        true,
        privateWorldControllerRef.current?.isTopDownView() ?? false,
      );
      if (privateWorldControllerRef.current) {
        setPrivateWorldTelemetry(
          privateWorldControllerRef.current.getTelemetry(),
        );
      }
    } else if (storyPhase === 'DREAM_WORLD') {
      privateWorldControllerRef.current?.setActive(false);
      controllerRef.current?.setActive(true);
      if (privateWorldSceneRef.current) {
        privateWorldSceneRef.current.resetPathLighting();
        privateWorldSceneRef.current.group.visible = false;
      }
      if (heartIslandGroupRef.current) {
        heartIslandGroupRef.current.visible = true;
      }
      atmosphereRef.current?.setPrivateWorldMoonlightMode(false, false);
    } else {
      controllerRef.current?.setActive(false);
      privateWorldControllerRef.current?.setActive(false);
    }
  }, [storyPhase]);

  useEffect(() => {
    devSwitcherOpenRef.current = devSwitcherOpen;
  }, [devSwitcherOpen]);

  useEffect(() => {
    const ambientCtrl = new AmbientSoundController();
    ambientSoundRef.current = ambientCtrl;
    return () => {
      ambientCtrl.dispose();
      ambientSoundRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ambientCtrl = ambientSoundRef.current;
    if (!ambientCtrl) return;
    if (storyPhase === 'PROLOGUE') {
      ambientCtrl.setRegion(telemetry.regionName, {
        active: false,
        isFlying: false,
        speed: 0,
      });
    } else if (storyPhase === 'EPILOGUE') {
      ambientCtrl.setRegion(privateWorldTelemetry.regionName, {
        active: true,
        isFlying: false,
        speed: privateWorldTelemetry.speed,
      });
    } else {
      ambientCtrl.setRegion(telemetry.regionName, {
        active: true,
        isFlying:
          telemetry.locomotionState === 'flight' ||
          telemetry.locomotionState === 'mounting',
        speed: telemetry.speed,
      });
    }
  }, [
    storyPhase,
    telemetry.regionName,
    telemetry.locomotionState,
    telemetry.speed,
    privateWorldTelemetry.regionName,
    privateWorldTelemetry.speed,
  ]);

  useEffect(() => {
    const CHEAT_WORDS = ['MANDU', 'HARSHA', 'DEVMODE'] as const;
    const KONAMI_SEQUENCE = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'KeyB',
      'KeyA',
    ] as const;
    let typedBuffer = '';
    let konamiIndex = 0;
    let lastKeyTimestamp = 0;

    const onGlobalDevKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const now = performance.now();
      if (now - lastKeyTimestamp > 3500) {
        typedBuffer = '';
        konamiIndex = 0;
      }
      lastKeyTimestamp = now;

      // Check Konami code sequence
      if (e.code === KONAMI_SEQUENCE[konamiIndex]) {
        konamiIndex += 1;
        if (konamiIndex === KONAMI_SEQUENCE.length) {
          konamiIndex = 0;
          typedBuffer = '';
          setDevSwitcherOpen((prev) => !prev);
          return;
        }
      } else {
        konamiIndex = e.code === KONAMI_SEQUENCE[0] ? 1 : 0;
      }

      // Check letter cheat codes: MANDU, HARSHA, DEVMODE
      if (
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.key &&
        e.key.length === 1 &&
        /[a-zA-Z]/.test(e.key)
      ) {
        typedBuffer = (typedBuffer + e.key.toUpperCase()).slice(-16);
        if (CHEAT_WORDS.some((word) => typedBuffer.endsWith(word))) {
          typedBuffer = '';
          konamiIndex = 0;
          setDevSwitcherOpen((prev) => !prev);
          return;
        }
      }

      // Dev hotkeys only active once Dev Mode is open
      if (!devSwitcherOpenRef.current) {
        return;
      }

      if (e.code === 'F9') {
        e.preventDefault();
        setDevSwitcherOpen(false);
      } else if (e.altKey && e.code === 'Digit1') {
        e.preventDefault();
        hasTriggeredFromPrequelRef.current = false;
        setPrequelTargetChapter('CHAPTER_1');
        setPrequelJumpSignal((s) => s + 1);
        setStoryPhase('PROLOGUE');
      } else if (e.altKey && e.code === 'Digit5') {
        e.preventDefault();
        hasTriggeredFromPrequelRef.current = false;
        setPrequelTargetChapter('CHAPTER_2');
        setPrequelJumpSignal((s) => s + 1);
        setStoryPhase('PROLOGUE');
      } else if (e.altKey && e.code === 'Digit4') {
        e.preventDefault();
        hasTriggeredFromPrequelRef.current = false;
        setPrequelTargetChapter('CELL_04');
        setPrequelJumpSignal((s) => s + 1);
        setStoryPhase('PROLOGUE');
      } else if (e.altKey && e.code === 'Digit2') {
        e.preventDefault();
        setStoryPhase('DREAM_WORLD');
      } else if (e.altKey && e.code === 'KeyR') {
        e.preventDefault();
        triggerDreamWorldReveal(true);
      } else if (e.altKey && e.code === 'Digit3') {
        e.preventDefault();
        setStoryPhase('EPILOGUE');
      }
    };
    window.addEventListener('keydown', onGlobalDevKey);
    return () => window.removeEventListener('keydown', onGlobalDevKey);
  }, []);

  const handlePortraitBackdropUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        controllerRef.current?.setCustomPortraitBackdrop(dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software-WebGL Guard & Renderer Initialization
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Keep renderer at NoToneMapping so RenderPass & UnrealBloomPass operate in linear HDR space,
    // and GoldenHourGradeShader performs a single ACESFilmic tone-map + color grade + sRGB pass.
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Scene, Camera & Post-Processing Pipeline Setup (Half-Res Bloom + Folded Grade/Output Pass)
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.08, 1100);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(width * 0.5)),
        Math.max(1, Math.floor(height * 0.5)),
      ),
      0.38, // restrained bloom so no blinding halos appear
      0.65,
      0.85,
    );
    composer.addPass(bloomPass);

    const gradePass = new ShaderPass(GoldenHourGradeShader);
    gradePass.renderToScreen = true;
    composer.addPass(gradePass);

    // 3. Build Protected Theme-Park Modules + Ancient Realm MagicFlight & Mystery Box Systems
    const atmosphere = createAtmosphereSystem(scene, renderer, isSoftwareGl);
    atmosphereRef.current = atmosphere;

    const heartIslandWorldGroup = new THREE.Group();
    heartIslandWorldGroup.name = 'HeartIslandWorldRoot';
    scene.add(heartIslandWorldGroup);
    heartIslandGroupRef.current = heartIslandWorldGroup;

    const islandTerrain = createIslandTerrain(renderer);
    heartIslandWorldGroup.add(islandTerrain.group);

    const centralPlaza = createCentralPlaza(renderer);
    heartIslandWorldGroup.add(centralPlaza.group);

    const distantLandmarks = createDistantLandmarks();
    heartIslandWorldGroup.add(distantLandmarks.group);

    const magicFlight = createMagicFlightSystem();
    heartIslandWorldGroup.add(magicFlight.group);

    const mysteryBox = createMagicMysteryBoxSystem();
    heartIslandWorldGroup.add(mysteryBox.group);

    const wizardingSchool = createWizardingSchoolSystem();
    heartIslandWorldGroup.add(wizardingSchool.group);

    const enchantedGarden = createEnchantedGardenSystem();
    heartIslandWorldGroup.add(enchantedGarden.group);
    wizardingSchool.setMagicalPlantSystem(enchantedGarden.magicalPlantSystem);

    const ancientForest = createAncientForestSystem();
    heartIslandWorldGroup.add(ancientForest.group);
    wizardingSchool.setAncientForestSystem(ancientForest);

    const vegetation = createVegetationSystem();
    heartIslandWorldGroup.add(vegetation.group);

    const auroraCinematic = createAuroraUndergroundCinematic();
    heartIslandWorldGroup.add(auroraCinematic.group);

    const carnivalDistrict = createCarnivalDistrict();
    heartIslandWorldGroup.add(carnivalDistrict.group);

    const dreamCastle = createDreamCastle();
    dreamCastle.floor2CreativeWing.setOpenCustomBackdropPickerCallback(() => {
      portraitFileInputRef.current?.click();
    });
    heartIslandWorldGroup.add(dreamCastle.group);

    const brickWorkshop = createPlayfulBrickWorkshop();
    heartIslandWorldGroup.add(brickWorkshop.group);

    const heartlinePrecinct = createHeartlinePrecinct();
    heartIslandWorldGroup.add(heartlinePrecinct.group);

    const cuteAnimals = createCuteAnimalNpcSystem();
    heartIslandWorldGroup.add(cuteAnimals.group);
    cuteAnimalsRef.current = cuteAnimals;

    const fishingPond = createEmeraldFoothillsFishingPond();
    heartIslandWorldGroup.add(fishingPond.group);
    fishingPondRef.current = fishingPond;

    // 3A. Build Independent Private Romantic World Terrain & Location Blockout
    const privateWorldScene = createPrivateWorldScene(renderer);
    scene.add(privateWorldScene.group);
    privateWorldSceneRef.current = privateWorldScene;

    const galleryPlacementTool = createHeartGalleryPlacementTool({
      scene,
      camera,
      domElement: renderer.domElement,
      castleOrigin: new THREE.Vector3(
        dreamCastle.nav.originX,
        dreamCastle.nav.baseY,
        dreamCastle.nav.originZ,
      ),
      portraitExhibits: dreamCastle.floor3Rooms.getInteractivePortraitExhibits(),
      partitionMeshes: dreamCastle.floor3Rooms.partitionMeshes,
      canActivate: () =>
        storyPhaseRef.current === 'DREAM_WORLD' && !brickWorkshop.isActive(),
    });
    placementToolRef.current = galleryPlacementTool;

    const allColliders = [
      ...centralPlaza.colliders,
      ...distantLandmarks.colliders,
      ...mysteryBox.colliders,
      ...wizardingSchool.colliders,
      ...enchantedGarden.colliders,
      ...ancientForest.colliders,
      ...vegetation.colliders,
      ...auroraCinematic.colliders,
      ...carnivalDistrict.colliders,
      ...dreamCastle.colliders,
      ...brickWorkshop.colliders,
    ];

    const avatar = createPlayerAvatar();
    scene.add(avatar.group);

    // 3B. Register all scene PointLights/SpotLights into the Dynamic PointLight Distance Culler (<= 10 active)
    atmosphere.registerPointLights();

    // 3C. Shadow Caster Discipline & Transmission Pass Elimination:
    // - Disable castShadow on small decorative meshes (< 0.75m radius) to halve directional shadow map draw calls
    // - Convert MeshPhysicalMaterial transmission (> 0) to standard transparent alpha + env reflection so Three.js
    //   WebGLRenderer never runs a second full-scene 1024x1024 RGBA16F renderTransmissionPass + mipmap generation every frame
    const avatarSet = new Set<THREE.Object3D>();
    avatar.group.traverse((c) => avatarSet.add(c));
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : obj.material
            ? [obj.material]
            : [];
        for (let m = 0; m < mats.length; m++) {
          const mat = mats[m];
          if (
            mat instanceof THREE.MeshPhysicalMaterial &&
            mat.transmission > 0
          ) {
            if (!mat.transparent) {
              mat.transparent = true;
              mat.opacity = Math.max(0.32, 1.0 - mat.transmission * 0.55);
            }
            mat.transmission = 0;
            mat.needsUpdate = true;
          }
        }

        if (obj.castShadow && !avatarSet.has(obj)) {
          const geo = obj.geometry;
          if (geo) {
            if (!geo.boundingSphere) {
              geo.computeBoundingSphere();
            }
            if (geo.boundingSphere) {
              const maxScale = Math.max(
                Math.abs(obj.scale.x),
                Math.abs(obj.scale.y),
                Math.abs(obj.scale.z),
              );
              const worldRadius = geo.boundingSphere.radius * maxScale;
              if (worldRadius < 0.75) {
                obj.castShadow = false;
                if (worldRadius < 0.35) {
                  obj.receiveShadow = false;
                }
              }
            }
          }
        }
      }
    });

    const playerController = createPlayerController(
      camera,
      renderer.domElement,
      avatar,
      magicFlight,
      mysteryBox,
      wizardingSchool,
      auroraCinematic,
      carnivalDistrict,
      allColliders,
      (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      dreamCastle,
      brickWorkshop,
      heartlinePrecinct,
      fishingPond,
    );
    controllerRef.current = playerController;

    const privateInteractionAudio = new StoryAudioSynthesizer();
    privateWorldScene.setOnSteppingStoneStep((stoneIdx) => {
      privateInteractionAudio.playSteppingStoneCue(stoneIdx);
    });

    const privateWorldController = createPrivateWorldController(
      camera,
      renderer.domElement,
      avatar,
      privateWorldScene.colliders,
      {
        onReturnGateInteract: () => {
          setStoryPhase('DREAM_WORLD');
          playerController.teleportTo(0, -104.5, 0);
          setTelemetry(playerController.getTelemetry());
        },
        onTouchPondWater: (wx, wz) => {
          privateWorldScene.triggerPondRipple(wx, wz, 1.15, true);
          privateInteractionAudio.playWaterTouchCue();
        },
        onTelescopeStateChange: (
          active,
          highlightStrength,
          toggled,
          connectedCount,
          focusedIdx,
          discoveredMask,
        ) => {
          privateWorldScene.setTelescopeSkyState(
            active,
            highlightStrength,
            connectedCount,
            focusedIdx,
            discoveredMask,
          );
          if (toggled) {
            privateInteractionAudio.playTelescopeToggleCue(active);
          }
        },
        onSeatedStateChange: (sitting) => {
          privateWorldScene.setLoveseatCompanionActive(sitting);
          privateInteractionAudio.playSeatToggleCue(sitting);
        },
        onProposalStateChange: (propState) => {
          privateWorldScene.setProposalSequenceState(propState);
          atmosphere.setPrivateWorldCelebrationFactor(
            propState.celebrationProgress ?? 0,
          );
        },
        getRouteDistanceTo: (px, pz, destId) =>
          privateWorldScene.getRouteDistanceTo(px, pz, destId),
      },
    );
    privateWorldControllerRef.current = privateWorldController;

    if (storyPhaseRef.current === 'EPILOGUE') {
      heartIslandWorldGroup.visible = false;
      privateWorldScene.group.visible = true;
      atmosphere.setPrivateWorldMoonlightMode(true, false);
      playerController.setActive(false);
      privateWorldController.resetToArrivalShore();
      privateWorldController.setActive(true);
      setPrivateWorldTelemetry(privateWorldController.getTelemetry());
    } else {
      heartIslandWorldGroup.visible = true;
      privateWorldScene.group.visible = false;
      atmosphere.setPrivateWorldMoonlightMode(false, false);
      privateWorldController.setActive(false);
      playerController.setActive(storyPhaseRef.current === 'DREAM_WORLD');
    }

    const revealDirector = createDreamWorldRevealDirector({
      scene,
      camera,
      atmosphere,
      groups: {
        islandTerrain: islandTerrain.group,
        centralPlaza: centralPlaza.group,
        vegetation: vegetation.group,
        magicFlight: magicFlight.group,
        enchantedGarden: enchantedGarden.group,
        carnivalDistrict: carnivalDistrict.group,
        ancientForest: ancientForest.group,
        heartlinePrecinct: heartlinePrecinct.group,
        brickWorkshop: brickWorkshop.group,
        wizardingSchool: wizardingSchool.group,
        mysteryBox: mysteryBox.group,
        dreamCastle: dreamCastle.group,
        distantLandmarks: distantLandmarks.group,
      },
      setBloomStrength: (strength) => {
        bloomPass.strength = strength;
      },
      setGradeExposureAndVignette: (exposure, vignette) => {
        gradePass.uniforms.uToneMappingExposure.value = exposure;
        gradePass.uniforms.uVignetteStrength.value = vignette;
      },
      onUiStateChange: (st) => {
        setRevealUiState(st);
      },
      onComplete: () => {
        setTelemetry(playerController.getTelemetry());
      },
    });
    revealDirectorRef.current = revealDirector;

    // Pre-compile shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 4. Resize & Keyboard HUD Toggle
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(w * 0.5)),
        Math.max(1, Math.floor(h * 0.5)),
      );
    };

    const handleKeyHud = (e: KeyboardEvent) => {
      if (storyPhaseRef.current !== 'DREAM_WORLD') {
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Escape' && revealDirector.isActive()) {
        e.preventDefault();
        revealDirector.skipToEnd();
        return;
      }
      if (revealDirector.isActive()) {
        return;
      }
      const pondState = fishingPond.getHudState();
      if (e.code === 'Escape' && pondState.phase !== 'IDLE') {
        e.preventDefault();
        fishingPond.cancelFishing();
        setFishingPondHud({ ...fishingPond.getHudState() });
        return;
      }
      if (
        e.code === 'Space' &&
        (pondState.phase === 'BITE_REELING' ||
          pondState.phase === 'WAITING_FOR_BITE' ||
          (!e.repeat && pondState.phase === 'CAUGHT_SHOWCASE'))
      ) {
        e.preventDefault();
        fishingPond.handlePrimaryAction(
          playerController.getPosition(),
          ambientSoundRef.current?.isMuted() ?? false,
        );
        setFishingPondHud({ ...fishingPond.getHudState() });
        return;
      }
      if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) {
        const livePos = playerController.getPosition();
        const atSpecialGate =
          nearSpecialGateRef.current || isNearSpecialGate(livePos.x, livePos.z);
        if (atSpecialGate) {
          e.preventDefault();
          nearSpecialGateRef.current = true;
          setNearSpecialGate(true);
          setStoryPhase('EPILOGUE');
          return;
        }
        if (
          fishingPond.handlePrimaryAction(
            livePos,
            ambientSoundRef.current?.isMuted() ?? false,
          )
        ) {
          e.preventDefault();
          setFishingPondHud({ ...fishingPond.getHudState() });
          return;
        }
        if (
          cuteAnimals.tryCatchNearbyCritter(
            livePos,
            ambientSoundRef.current?.isMuted() ?? false,
          )
        ) {
          e.preventDefault();
          setCritterChaseHud({ ...cuteAnimals.getChaseHudState() });
          return;
        }
      }
      if (e.defaultPrevented) {
        return;
      }
      if (e.code === 'KeyH') {
        setHudCollapsed((prev) => !prev);
      } else if (e.code === 'KeyM') {
        const nextMuted = ambientSoundRef.current?.toggleMuted() ?? false;
        setAmbientMuted(nextMuted);
      } else if (
        e.code === 'KeyU' &&
        controllerRef.current
          ?.getTelemetry()
          .castlePrompt?.includes('Portrait Atelier')
      ) {
        e.preventDefault();
        portraitFileInputRef.current?.click();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyHud);

    // 5. Continuous Game Loop with Software-WebGL Frame Pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let isDisposed = false;
    let hudFastTimer = 0;
    let visibilityCullTimer = 0.15;
    let idleFrameParity = 0;
    let lastPrivateDiscreteSig = '';
    let lastCritterChaseSig = '';
    let lastFishingPondSig = '';

    const gardenCenterW = castleLocalToWorld(25.0, 24.0);
    const forestCenterW = castleLocalToWorld(64.0, 12.0);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (isDisposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (storyPhaseRef.current === 'PROLOGUE') {
        if (isSoftwareGl) {
          frameId = window.setTimeout(tick, 120);
        } else {
          frameId = requestAnimationFrame(tick);
        }
        return;
      }

      if (storyPhaseRef.current === 'EPILOGUE') {
        privateWorldController.update(delta, elapsed);
        const privPos = privateWorldController.getPosition();
        const privVel = privateWorldController.getVelocity();
        privateWorldScene.update(delta, elapsed, privPos, privVel, camera);
        atmosphere.update(privPos, delta, elapsed);
        composer.render();

        hudFastTimer += delta;
        if (hudFastTimer >= 0.1) {
          hudFastTimer = 0;
          const nextPriv = privateWorldController.getTelemetry();
          ambientSoundRef.current?.setRegion(nextPriv.regionName, {
            active: true,
            isFlying: false,
            isRidingCoaster: false,
            speed: Math.hypot(privVel.x, privVel.z),
          });
          const ps = nextPriv.proposalState;
          const tv = nextPriv.telescopeView;
          const privSig = [
            nextPriv.regionName,
            nextPriv.regionSubtitle,
            nextPriv.nearReturnGate ? 1 : 0,
            nextPriv.isTopDownView ? 1 : 0,
            nextPriv.cameraViewPreset,
            nextPriv.activeInteractionPrompt?.id ?? '',
            nextPriv.activeInteractionPrompt?.actionLabel ?? '',
            nextPriv.interactionMode,
            nextPriv.connectedSkyNodesCount,
            nextPriv.discoveredLettersMask ?? 0,
            tv?.focusedNodeIndex ?? -1,
            ps?.phase ?? '',
            ps?.messageIndex ?? -1,
            ps?.currentMessageText ?? '',
            ps?.hasCompletedOnce ? 1 : 0,
            Math.round((ps?.constellationRevealProgress ?? 0) * 20),
            Math.round((ps?.celebrationProgress ?? 0) * 10),
            nextPriv.introActive ? 1 : 0,
            Math.round((nextPriv.introProgress ?? 1) * 25),
            nextPriv.introStageLabel ?? '',
          ].join('|');

          if (privSig !== lastPrivateDiscreteSig) {
            lastPrivateDiscreteSig = privSig;
            setPrivateWorldTelemetry(nextPriv);
            if (import.meta.env.DEV) {
              setPrivatePathTelemetry(
                privateWorldScene.getPathLightingTelemetry(),
              );
            }
          }
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
        return;
      }

      if (revealDirector.isActive()) {
        const playerPos = playerController.getPosition();
        enchantedGarden.topiarySystem.group.visible = true;
        enchantedGarden.magicalPlantSystem.group.visible = true;
        ancientForest.floorSystem.group.visible = true;
        ancientForest.mushroomGrove.group.visible = true;
        ancientForest.wildlifeSystem.group.visible = true;
        ancientForest.forestStream.group.visible = true;
        ancientForest.ancientRuins.group.visible = true;
        ancientForest.treeDetail.group.visible = true;

        enchantedGarden.update(delta, elapsed, playerPos);
        ancientForest.update(delta, elapsed, playerPos);
        centralPlaza.update(elapsed);
        distantLandmarks.update(elapsed);
        vegetation.update(elapsed);
        cuteAnimals.update(
          delta,
          elapsed,
          playerPos,
          ambientSoundRef.current?.isMuted() ?? false,
        );
        fishingPond.update(
          delta,
          elapsed,
          playerPos,
          ambientSoundRef.current?.isMuted() ?? false,
        );
        islandTerrain.update(elapsed);

        revealDirector.update(delta, elapsed);
        atmosphere.update(playerPos, delta, elapsed);
        composer.render();

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
        return;
      }

      playerController.update(delta, elapsed);
      const playerPos = playerController.getPosition();
      const distCastleForToolSq =
        (playerPos.x - dreamCastle.nav.originX) ** 2 +
        (playerPos.z - dreamCastle.nav.originZ) ** 2;
      if (distCastleForToolSq <= 55.0 * 55.0) {
        galleryPlacementTool.update();
      }
      const isIdle =
        playerController.isCompletelyIdle() &&
        fishingPond.getHudState().phase === 'IDLE';

      // Periodic District Detail Sub-Group Distance Visibility Culling (> 135m)
      visibilityCullTimer += delta;
      if (visibilityCullTimer >= 0.15) {
        visibilityCullTimer = 0;
        const distGardenSq =
          (playerPos.x - gardenCenterW.x) ** 2 +
          (playerPos.z - gardenCenterW.z) ** 2;
        const showGardenProps = distGardenSq <= 135.0 * 135.0;
        enchantedGarden.topiarySystem.group.visible = showGardenProps;
        enchantedGarden.magicalPlantSystem.group.visible = showGardenProps;

        const distForestSq =
          (playerPos.x - forestCenterW.x) ** 2 +
          (playerPos.z - forestCenterW.z) ** 2;
        const showForestProps = distForestSq <= 135.0 * 135.0;
        ancientForest.floorSystem.group.visible = showForestProps;
        ancientForest.mushroomGrove.group.visible = showForestProps;
        ancientForest.wildlifeSystem.group.visible = showForestProps;
        ancientForest.forestStream.group.visible = showForestProps;
        ancientForest.ancientRuins.group.visible = showForestProps;
        ancientForest.treeDetail.group.visible = showForestProps;

        const distBrickSq =
          (playerPos.x - -80.0) ** 2 + (playerPos.z - 5.0) ** 2;
        brickWorkshop.group.visible =
          brickWorkshop.isActive() || distBrickSq <= 165.0 * 165.0;
      }

      // Skip redundant post-processing passes & distant ambient updates on alternating frames when completely idle (> 1s)
      const shouldRenderPass = !isIdle || (idleFrameParity++ & 1) === 0;
      if (shouldRenderPass) {
        enchantedGarden.update(delta, elapsed, playerPos);
        ancientForest.update(delta, elapsed, playerPos);
        const distPlazaSq =
          playerPos.x * playerPos.x + playerPos.z * playerPos.z;
        if (distPlazaSq <= 95.0 * 95.0) {
          centralPlaza.update(elapsed);
        }
        distantLandmarks.update(elapsed);
        vegetation.update(elapsed);
        cuteAnimals.update(
          delta,
          elapsed,
          playerPos,
          ambientSoundRef.current?.isMuted() ?? false,
        );
        fishingPond.update(
          delta,
          elapsed,
          playerPos,
          ambientSoundRef.current?.isMuted() ?? false,
        );
        islandTerrain.update(elapsed);
        atmosphere.update(playerPos, delta, elapsed);
        composer.render();
      }

      // Lightweight DOM Ref HUD update (zero React reconciliation thrashing)
      hudFastTimer += delta;
      if (hudFastTimer >= 0.06) {
        hudFastTimer = 0;
        const fast = playerController.getFastHudState();
        const atSpecialGate = isNearSpecialGate(fast.x, fast.z);
        if (atSpecialGate !== nearSpecialGateRef.current) {
          nearSpecialGateRef.current = atSpecialGate;
          setNearSpecialGate(atSpecialGate);
        }
        if (hudCoordsRef.current) {
          hudCoordsRef.current.textContent = `X ${fast.x.toFixed(0)}m / Z ${fast.z.toFixed(0)}m`;
        }
        if (hudElevRef.current) {
          hudElevRef.current.textContent = `Elev +${fast.y.toFixed(1)}m`;
        }
        if (hudAglRef.current && fast.isFlyingOrMounting) {
          hudAglRef.current.textContent = `AGL +${fast.altitudeAboveGround.toFixed(1)}m`;
        }
        if (hudSpeedRef.current && fast.isFlyingOrMounting) {
          hudSpeedRef.current.textContent = `${fast.speed.toFixed(1)} m/s`;
        }
        if (hudMotionRef.current) {
          hudMotionRef.current.textContent = fast.statusLabel;
        }
        const inCastleBasement =
          dreamCastle.nav.isInsideCastleBounds(fast.x, fast.z) &&
          fast.y < dreamCastle.nav.baseY - 1.5;
        const activeScenarioRegion = inCastleBasement
          ? 'Royal Aquarium Exhibit & Secret Vault'
          : playerController.getTelemetry().regionName;
        ambientSoundRef.current?.setRegion(activeScenarioRegion, {
          active: true,
          isFlying: fast.isFlyingOrMounting,
          isRidingCoaster: heartlinePrecinct.isRiding(),
          speed: fast.speed,
        });

        const nextChase = cuteAnimals.getChaseHudState();
        const chaseSig = [
          nextChase.activePrompt?.id ?? '',
          nextChase.activePrompt?.canCatchNow ? 1 : 0,
          nextChase.activePrompt
            ? Math.round(nextChase.activePrompt.distanceMeters * 2)
            : -1,
          nextChase.recentCatchBanner?.id ?? '',
          nextChase.totalCaught,
        ].join('|');
        if (chaseSig !== lastCritterChaseSig) {
          lastCritterChaseSig = chaseSig;
          setCritterChaseHud({ ...nextChase });
        }

        const nextPond = fishingPond.getHudState();
        const pondSig = [
          nextPond.nearPier ? 1 : 0,
          nextPond.phase,
          nextPond.statusHint,
          nextPond.phase === 'BITE_REELING'
            ? Math.round(nextPond.reelProgress * 50)
            : 0,
          nextPond.isFishPullingBack ? 1 : 0,
          nextPond.lastCatch?.id ?? '',
          nextPond.totalFishCaught,
          nextPond.discoveredFishIds.length,
        ].join('|');
        if (pondSig !== lastFishingPondSig) {
          lastFishingPondSig = pondSig;
          setFishingPondHud({ ...nextPond });
        }
      }

      const curDial = playerController.getCurrentDialogue();
      if (curDial !== lastAuroraDialogueRef.current) {
        lastAuroraDialogueRef.current = curDial;
        setAuroraDialogue(curDial);
      }
      const curRevealSig = playerController.getDialogueRevealFullSignal();
      if (curRevealSig !== lastDialogueRevealSignalRef.current) {
        lastDialogueRevealSignalRef.current = curRevealSig;
        setDialogueRevealSignal(curRevealSig);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyHud);

      revealDirector.dispose();
      revealDirectorRef.current = null;
      galleryPlacementTool.dispose();
      placementToolRef.current = null;
      privateInteractionAudio.dispose();
      privateWorldController.dispose();
      privateWorldControllerRef.current = null;
      privateWorldScene.dispose();
      privateWorldSceneRef.current = null;
      heartIslandGroupRef.current = null;
      atmosphereRef.current = null;
      playerController.dispose();
      auroraCinematic.dispose();
      carnivalDistrict.dispose();
      dreamCastle.dispose();
      brickWorkshop.dispose();
      heartlinePrecinct.dispose();
      avatar.dispose();
      magicFlight.dispose();
      mysteryBox.dispose();
      wizardingSchool.dispose();
      enchantedGarden.dispose();
      ancientForest.dispose();
      centralPlaza.dispose();
      distantLandmarks.dispose();
      vegetation.dispose();
      cuteAnimals.dispose();
      cuteAnimalsRef.current = null;
      fishingPond.dispose();
      fishingPondRef.current = null;
      islandTerrain.dispose();
      atmosphere.dispose();
      composer.dispose();
      renderer.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handleToggleCameraMode = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const nextMode: CameraMode = ctrl.toggleCameraMode();
    setTelemetry((prev) => ({ ...prev, cameraMode: nextMode }));
  };

  const handleDistanceChange = (dist: number) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setCameraDistance(dist);
    setTelemetry((prev) => ({ ...prev, cameraDistance: dist }));
  };

  const lastPointerLockExitTimeRef = useRef<number>(0);

  useEffect(() => {
    const onPointerLockChange = () => {
      if (!document.pointerLockElement) {
        lastPointerLockExitTimeRef.current = performance.now();
      }
    };
    const onPointerLockError = (e: Event) => {
      e.preventDefault?.();
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
    };
  }, []);

  const handleEngagePointerLock = () => {
    if (placementToolRef.current?.isActive()) return;
    if (controllerRef.current?.getCurrentDialogue()) return;
    const canvas = canvasMountRef.current?.querySelector('canvas');
    if (!canvas || document.pointerLockElement === canvas) return;
    // Respect browser security cooldown (~1.3s) after user exits pointer lock via Esc
    if (performance.now() - lastPointerLockExitTimeRef.current < 1350) {
      return;
    }
    try {
      const lockPromise = canvas.requestPointerLock?.() as unknown as
        | Promise<void>
        | undefined;
      if (lockPromise && typeof lockPromise.catch === 'function') {
        lockPromise.catch(() => {
          // Ignore transient browser cooldown rejection; click-and-drag camera rotation still works
        });
      }
    } catch {
      // Fallback for browsers that throw synchronously
    }
  };

  const handleTeleport = (
    x: number,
    z: number,
    yawRadians?: number,
    targetElevationY?: number,
  ) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.teleportTo(x, z, yawRadians, targetElevationY);
    const atGate = isNearSpecialGate(x, z);
    nearSpecialGateRef.current = atGate;
    setNearSpecialGate(atGate);
    setTelemetry(ctrl.getTelemetry());
  };

  const isFlyingOrMounting =
    telemetry.locomotionState === 'flight' ||
    telemetry.locomotionState === 'mounting';
  const isInMysteryCinematic =
    telemetry.locomotionState === 'mystery_cinematic';

  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-950 select-none">
      {/* Dedicated Unobstructed 3D WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        onClick={handleEngagePointerLock}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        style={
          revealUiState.active && revealUiState.focusBlurPx > 0.15
            ? { filter: `blur(${revealUiState.focusBlurPx.toFixed(1)}px)` }
            : undefined
        }
        aria-label="Heart Island 3D Viewport"
      />

      {/* Top-Left Minimal Location Name Box */}
      {storyPhase === 'DREAM_WORLD' &&
        !isInMysteryCinematic &&
        !revealUiState.active && (
        <div className="pointer-events-none absolute top-5 left-6 z-10 bg-slate-950/85 border border-white/10 rounded-xl px-4 py-2 text-white shadow-lg">
          <h1 className="font-display text-base font-semibold tracking-tight text-white">
            {telemetry.regionName}
          </h1>
        </div>
      )}

      {/* Critter Catch Celebration Banner & Fleeing Squirrel/Rat Chase Prompt */}
      {storyPhase === 'DREAM_WORLD' &&
        !isInMysteryCinematic &&
        !revealUiState.active &&
        critterChaseHud.recentCatchBanner && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 rounded-2xl bg-slate-950/92 border border-amber-300/45 px-6 py-3 text-center shadow-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{critterChaseHud.recentCatchBanner.title}</span>
            </div>
            <p className="text-xs text-slate-300 font-mono-tabular">
              {critterChaseHud.recentCatchBanner.subtitle}
            </p>
          </div>
        )}

      {storyPhase === 'DREAM_WORLD' &&
        !isInMysteryCinematic &&
        !revealUiState.active &&
        !critterChaseHud.recentCatchBanner &&
        critterChaseHud.activePrompt && (
          <div className="pointer-events-auto fixed bottom-24 left-1/2 -translate-x-1/2 z-20">
            <button
              type="button"
              onClick={() => {
                const ctrl = controllerRef.current;
                const animalsSys = cuteAnimalsRef.current;
                if (!ctrl || !animalsSys) return;
                if (
                  animalsSys.tryCatchNearbyCritter(
                    ctrl.getPosition(),
                    ambientSoundRef.current?.isMuted() ?? false,
                  )
                ) {
                  setCritterChaseHud({ ...animalsSys.getChaseHudState() });
                }
              }}
              className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-medium shadow-xl border transition-colors cursor-pointer ${
                critterChaseHud.activePrompt.canCatchNow
                  ? 'bg-amber-400 text-slate-950 border-amber-200 font-semibold hover:bg-amber-300'
                  : 'bg-slate-950/90 text-amber-200 border-amber-400/35 hover:bg-slate-900'
              }`}
            >
              <Footprints className="w-4 h-4 shrink-0" />
              {critterChaseHud.activePrompt.canCatchNow ? (
                <span>
                  Press [E] or Click to Catch{' '}
                  {critterChaseHud.activePrompt.label}!
                </span>
              ) : (
                <span>
                  {critterChaseHud.activePrompt.label} is running away (
                  {critterChaseHud.activePrompt.distanceMeters.toFixed(1)}m) —
                  Chase & press [E] to catch!
                </span>
              )}
            </button>
          </div>
        )}

      {/* #9 Mystery Box ("HARSHA" Key) & #10 Castle Gate Unsealing Cinematic Captions */}
      {telemetry.mysteryCaption && (
        <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-3xl px-4">
          <div className="flex flex-col items-center gap-2 bg-slate-950/92 border border-amber-300/45 rounded-2xl px-8 py-3.5 text-center shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-amber-300">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{telemetry.mysteryCaption.speaker}</span>
            </div>
            {telemetry.mysteryCaption.headline && (
              <p className="font-display text-2xl font-bold tracking-wider text-amber-200">
                {telemetry.mysteryCaption.headline}
              </p>
            )}
            <p className="text-base leading-relaxed text-amber-50 font-serif italic">
              {telemetry.mysteryCaption.line}
            </p>
            <div className="mt-0.5 pt-2 border-t border-white/10 w-full flex items-center justify-between text-xs text-slate-300">
              <button
                type="button"
                onClick={() => controllerRef.current?.skipDialogueOrCinematic()}
                className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <kbd className="px-1.5 py-0.5 bg-slate-900 rounded border border-white/15 font-mono text-[11px] text-slate-300">
                  Esc
                </kbd>
                <span>Skip</span>
              </button>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {telemetry.mysteryCaption.stepIndex} /{' '}
                {telemetry.mysteryCaption.totalSteps}
              </span>
              <button
                type="button"
                onClick={() => controllerRef.current?.advanceDialogue()}
                className="flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
              >
                <span>Press Enter →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* #8 Broom Flight Narrative Captions ("I want you beside me.") */}
      {!telemetry.mysteryCaption && telemetry.flightCaption && (
        <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-3xl px-4">
          <div className="flex flex-col items-center gap-2 bg-slate-950/90 border border-violet-300/45 rounded-2xl px-8 py-3.5 text-center shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-300">
              <Wind className="w-3.5 h-3.5" />
              <span>Flight Over Heart Island • Yeshwanth to Harsha</span>
            </div>
            {telemetry.flightCaption.headline && (
              <p className="font-display text-2xl font-bold tracking-wider text-amber-200">
                {telemetry.flightCaption.headline}
              </p>
            )}
            <p className="text-base leading-relaxed text-amber-50 font-serif italic">
              {telemetry.flightCaption.line}
            </p>
            <div className="mt-0.5 pt-2 border-t border-white/10 w-full flex items-center justify-between text-xs text-slate-300">
              <button
                type="button"
                onClick={() => controllerRef.current?.skipDialogueOrCinematic()}
                className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <kbd className="px-1.5 py-0.5 bg-slate-900 rounded border border-white/15 font-mono text-[11px] text-slate-300">
                  Esc
                </kbd>
                <span>Skip</span>
              </button>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {telemetry.flightCaption.stepIndex} /{' '}
                {telemetry.flightCaption.totalSteps}
              </span>
              <button
                type="button"
                onClick={() => controllerRef.current?.advanceDialogue()}
                className="flex items-center gap-1.5 font-semibold text-violet-200 hover:text-white transition-colors cursor-pointer"
              >
                <span>Press Enter →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* #1–#7 Wizarding School Master Flow Diegetic Voice & Story Captions */}
      {!telemetry.mysteryCaption &&
        !telemetry.flightCaption &&
        telemetry.schoolBanner && (
          <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-3xl px-4">
            <div className="flex flex-col items-center gap-1.5 bg-slate-950/92 border border-amber-300/45 rounded-2xl px-8 py-3.5 text-center shadow-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-amber-300">
                <Wand2 className="w-3.5 h-3.5" />
                <span>{telemetry.schoolBanner.subtitle}</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-white">
                {telemetry.schoolBanner.title}
              </h2>
              {telemetry.schoolBanner.headline && (
                <p className="font-display text-xl font-bold tracking-wider text-amber-200 mt-0.5">
                  {telemetry.schoolBanner.headline}
                </p>
              )}
              {telemetry.schoolBanner.photoUrl && (
                <div className="my-2 w-full max-w-md overflow-hidden rounded-xl border border-cyan-300/40 shadow-lg bg-slate-900/80">
                  <img
                    src={telemetry.schoolBanner.photoUrl}
                    alt={telemetry.schoolBanner.title}
                    className="w-full h-48 object-cover"
                  />
                </div>
              )}
              <p className="text-base leading-relaxed text-amber-100/95 font-serif italic">
                {telemetry.schoolBanner.message}
              </p>
              <div className="mt-0.5 pt-2 border-t border-white/10 w-full flex items-center justify-between text-xs text-slate-300">
                <button
                  type="button"
                  onClick={() =>
                    controllerRef.current?.skipDialogueOrCinematic()
                  }
                  className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <kbd className="px-1.5 py-0.5 bg-slate-900 rounded border border-white/15 font-mono text-[11px] text-slate-300">
                    Esc
                  </kbd>
                  <span>Skip</span>
                </button>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {telemetry.schoolBanner.stepIndex} /{' '}
                  {telemetry.schoolBanner.totalSteps}
                </span>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.advanceDialogue()}
                  className="flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  <span>Press Enter →</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Floating Mystery Box Proximity Prompt: [E] OPEN FOR A SURPRISE */}
      {telemetry.mysteryPromptMode === 'open_box' && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-violet-300/45 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-violet-200">
              Enchanted Walnut Mystery Box
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                [E]
              </kbd>{' '}
              OPEN FOR A SURPRISE
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerMysteryAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            [E] OPEN FOR A SURPRISE
          </button>
        </div>
      )}

      {/* Floating Castle Gate Unlock Prompt: [E] Unlock Castle Gate with HARSHA Key */}
      {telemetry.mysteryPromptMode === 'unlock_gate' && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-amber-300/45 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-amber-200">
              Grand Castle Gate • Heart Lock Escutcheon
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                [E]
              </kbd>{' '}
              Unlock Castle Gate with HARSHA Key
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerMysteryAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            [E] Unlock Castle Gate with HARSHA Key
          </button>
        </div>
      )}

      {/* Floating Locked Castle Gate Hint (if approached before opening the Mystery Box) */}
      {telemetry.mysteryPromptMode === 'locked_gate' && (
        <div className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 bg-slate-950/90 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-slate-200 shadow-xl">
          <Lock className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            Grand Castle Gate is locked — examine the ornate Mystery Box on the
            Castle Landing Terrace.
          </span>
        </div>
      )}

      {/* Floating Wizarding School [E] Interaction Prompts */}
      {telemetry.schoolPrompt.id !== 'none' && (
          <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-amber-300/45 rounded-xl px-4 py-2.5 text-white shadow-xl">
            {telemetry.schoolPrompt.id === 'compendium_book' ? (
              <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <Wand2 className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-amber-200">
                {telemetry.schoolPrompt.title}
              </span>
              <span className="text-xs text-slate-200">
                <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                  [E]
                </kbd>{' '}
                {telemetry.schoolPrompt.actionLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => controllerRef.current?.triggerSchoolAction()}
              className="ml-2 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              [E] {telemetry.schoolPrompt.actionLabel}
            </button>
          </div>
        )}

      {/* Minimal Aurora Lake Vista Stone Interaction Prompt: [E] Enter */}
      {telemetry.auroraPrompt && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-cyan-300/45 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-cyan-200">
              Aurora Lake Vista Stone
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-cyan-200">
                [E]
              </kbd>{' '}
              Enter
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerAuroraAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            [E] Enter
          </button>
        </div>
      )}

      {/* Compact Cinematic Dialogue Card (Aurora Underground, Castle Entrance & Little Castle) */}
      <AuroraDialogueCard
        dialogue={auroraDialogue}
        revealFullSignal={dialogueRevealSignal}
        onTypingComplete={(id) =>
          controllerRef.current?.notifyDialogueTypingComplete(id)
        }
        onAdvance={() =>
          controllerRef.current?.requestDialogueAdvance('ui_click')
        }
        onSkip={() => controllerRef.current?.skipDialogueOrCinematic()}
      />

      {/* Heartshot Minimal First-Person Aim Reticle */}
      {telemetry.carnivalOverlay?.showReticle && (
        <div className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center">
          <div
            className={`w-5 h-5 rounded-full border transition-all duration-150 flex items-center justify-center ${
              telemetry.carnivalOverlay.reticleHovered
                ? 'border-rose-400 bg-rose-400/20 shadow-[0_0_10px_rgba(251,113,133,0.85)] scale-110'
                : 'border-white/45 bg-white/5'
            }`}
          >
            <div
              className={`w-1 h-1 rounded-full ${
                telemetry.carnivalOverlay.reticleHovered
                  ? 'bg-rose-300'
                  : 'bg-white/75'
              }`}
            />
          </div>
        </div>
      )}

      {/* Romantic Midway / Carnival Active Attraction & Prize Reveal Card (Lower-Left Safe Area) */}
      {telemetry.carnivalOverlay && (
        <div className="pointer-events-auto absolute bottom-7 left-7 z-30 w-[340px] max-w-[calc(100vw-3.5rem)]">
          <div className="flex flex-col gap-2 bg-slate-950/92 border border-rose-300/35 rounded-xl p-3.5 shadow-2xl">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-amber-300">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>{telemetry.carnivalOverlay.subtitle}</span>
            </div>
            <h2 className="font-display text-base font-semibold text-white leading-tight">
              {telemetry.carnivalOverlay.title}
            </h2>

            {telemetry.carnivalOverlay.prizeName && (
              <div className="my-0.5 px-3 py-1.5 rounded-lg bg-rose-950/60 border border-amber-300/35 flex flex-col items-center text-center">
                <span className="text-[10px] uppercase tracking-wider text-amber-200/90 font-semibold">
                  {telemetry.carnivalOverlay.prizeCategory || 'Keepsake Revealed'}
                </span>
                <span className="font-display text-base font-bold text-amber-200 mt-0.5">
                  {telemetry.carnivalOverlay.prizeName}
                </span>
              </div>
            )}

            {telemetry.carnivalOverlay.captionLine && (
              <p className="text-xs leading-relaxed text-amber-50 font-serif italic">
                {telemetry.carnivalOverlay.captionLine}
              </p>
            )}

            {typeof telemetry.carnivalOverlay.powerMeter === 'number' && (
              <div className="w-full my-0.5 flex flex-col gap-1">
                <div className="relative h-2.5 w-full rounded-full bg-slate-900 border border-white/15 overflow-hidden">
                  {/* Center bullseye sweet-spot indicator */}
                  <div className="absolute inset-y-0 left-[35%] right-[35%] bg-emerald-400/25 border-x border-emerald-300/50" />
                  <div
                    className="h-full bg-amber-300 rounded-full"
                    style={{
                      width: `${Math.round(telemetry.carnivalOverlay.powerMeter * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {telemetry.carnivalOverlay.progressText && (
              <span className="text-[11px] font-medium text-rose-200">
                {telemetry.carnivalOverlay.progressText}
              </span>
            )}

            {telemetry.carnivalOverlay.instruction && (
              <span className="text-[11px] text-slate-300 leading-snug">
                {telemetry.carnivalOverlay.instruction}
              </span>
            )}

            <div className="mt-1 pt-2 border-t border-white/10 w-full flex items-center justify-between text-[11px] text-slate-300">
              <button
                type="button"
                onClick={() => controllerRef.current?.skipDialogueOrCinematic()}
                className="flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <kbd className="px-1.5 py-0.5 bg-slate-900 rounded border border-white/15 font-mono text-[10px] text-slate-300">
                  Esc
                </kbd>
                <span>Exit</span>
              </button>

              {telemetry.carnivalOverlay.state === 'PLAYING' &&
                !telemetry.carnivalOverlay.requiresEnterToContinue &&
                !telemetry.carnivalOverlay.showReticle && (
                  <button
                    type="button"
                    onClick={() =>
                      controllerRef.current?.performCarnivalGameAction()
                    }
                    className="px-2.5 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold transition-colors cursor-pointer"
                  >
                    Action (Space/Click)
                  </button>
                )}

              {telemetry.carnivalOverlay.requiresEnterToContinue && (
                <button
                  type="button"
                  onClick={() => controllerRef.current?.advanceDialogue()}
                  className="flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  <span>Press Enter →</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Romantic Midway Proximity Prompt: E Play / E Ride / E Enter */}
      {telemetry.carnivalPrompt && !telemetry.carnivalOverlay && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-rose-300/40 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-rose-200">
              {telemetry.carnivalPrompt.title}
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                [E]
              </kbd>{' '}
              {telemetry.carnivalPrompt.verb.replace(/^E\s+/, '')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerCarnivalAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            [{telemetry.carnivalPrompt.verb}]
          </button>
        </div>
      )}

      {/* Grand Entrance Hall Fountain Hologram & Starlight Orchid Floating Caption */}
      {telemetry.castleFountainCaption && !telemetry.carnivalOverlay && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 w-full max-w-lg px-4">
          <div className="flex flex-col items-center gap-1.5 bg-slate-950/92 border border-pink-300/50 rounded-2xl px-6 py-3.5 text-center shadow-[0_0_28px_rgba(244,114,182,0.32)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-widest uppercase text-amber-300">
              <Sparkles className="w-3.5 h-3.5 text-pink-300" />
              <span>
                {telemetry.castleFountainCaption === 'I Love u Mandu 💕'
                  ? 'Starlight Orchid Conservatory • Yeshwanth & Harsha'
                  : telemetry.regionName === 'Royal Aquarium Exhibit' ||
                      telemetry.castleFountainCaption.includes('Caught at:') ||
                      telemetry.castleFountainCaption.includes('Not Yet')
                    ? 'Royal Aquarium & Keepsake Hall • Exhibit Plaque'
                    : telemetry.regionName === 'Playful Brick District'
                      ? 'Playful Brick District • LEGO World Workshop'
                      : 'Crystal Lotus Fountain • Yeshwanth & Harsha'}
              </span>
            </div>
            <p className="text-sm sm:text-base leading-relaxed text-amber-100 font-serif italic font-semibold drop-shadow-[0_0_10px_rgba(244,114,182,0.7)]">
              {telemetry.castleFountainCaption}
            </p>
          </div>
        </div>
      )}

      {/* LEGO Workshop: "Choose What to Build" Interactive Modal */}
      {telemetry.legoWorkshopState?.mode === 'lego_build' &&
        telemetry.legoWorkshopState.isChoosingBlueprint &&
        !telemetry.carnivalOverlay && (
          <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
            <div className="w-full max-w-2xl rounded-2xl bg-slate-950/95 border border-pink-300/50 p-6 text-white shadow-[0_0_40px_rgba(244,114,182,0.35)]">
              <div className="flex items-center justify-between border-b border-pink-300/25 pb-3 mb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
                    <Sparkles className="w-4 h-4 text-pink-400" />
                    <span>Playful Brick District • LEGO World Workshop</span>
                  </div>
                  <h2 className="text-xl font-bold text-pink-100 mt-0.5">
                    🧱 Choose What You Want to Build
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.interactCreativeWingKey('Escape')}
                  className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-pink-200 text-xs font-semibold border border-pink-300/30 cursor-pointer"
                >
                  [Esc] Close
                </button>
              </div>

              <p className="text-xs text-slate-300 mb-4">
                Select a royal blueprint or freeform mode below (or press keys{' '}
                <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-pink-300/30 text-amber-200 font-mono">
                  1
                </kbd>
                –
                <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-pink-300/30 text-amber-200 font-mono">
                  6
                </kbd>
                ). Each brick starts at the <strong className="text-amber-200">Top-Left</strong> of the mat — move it with{' '}
                <strong className="text-pink-200">[WASD / Arrows]</strong>, rotate with{' '}
                <strong className="text-pink-200">[R]</strong>, place with{' '}
                <strong className="text-pink-200">[Space / E]</strong>, and press{' '}
                <strong className="text-amber-300">[P] Bring to Life!</strong>
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  {
                    idx: 0,
                    key: '1',
                    icon: '🚗',
                    title: 'Royal Roadster',
                    sub: '8 Bricks • Drive & Wheelie Jump',
                  },
                  {
                    idx: 1,
                    key: '2',
                    icon: '🦖',
                    title: 'Cute Baby Dino',
                    sub: '7 Bricks • Hop & Heart Roar',
                  },
                  {
                    idx: 2,
                    key: '3',
                    icon: '🤖',
                    title: 'Heart-Bot',
                    sub: '7 Bricks • March & 360° Spin',
                  },
                  {
                    idx: 3,
                    key: '4',
                    icon: '🚀',
                    title: 'Starlight Cruiser',
                    sub: '6 Bricks • Fly & Barrel Roll',
                  },
                  {
                    idx: 4,
                    key: '5',
                    icon: '🏠',
                    title: 'Love Cottage',
                    sub: '8 Bricks • Music-Box & Smoke',
                  },
                  {
                    idx: 5,
                    key: '6',
                    icon: '🎨',
                    title: 'Free Build',
                    sub: 'Unlimited • Custom Invention',
                  },
                ].map((opt) => {
                  const isSelected =
                    telemetry.legoWorkshopState?.activeGuideIndex === opt.idx;
                  return (
                    <button
                      key={opt.idx}
                      type="button"
                      onClick={() => controllerRef.current?.selectLegoBlueprint(opt.idx)}
                      className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-pink-600/35 border-amber-300 shadow-[0_0_16px_rgba(244,114,182,0.4)]'
                          : 'bg-slate-900/90 hover:bg-slate-800 border-pink-300/30'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-xl">{opt.icon}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono font-bold text-amber-200 border border-amber-300/30">
                          [{opt.key}]
                        </span>
                      </div>
                      <span className="text-sm font-bold text-white">{opt.title}</span>
                      <span className="text-[11px] text-pink-200/80 mt-0.5">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      {/* Active LEGO Build Table Controls & Quick Build Switcher */}
      {telemetry.legoWorkshopState?.mode === 'lego_build' &&
        !telemetry.legoWorkshopState.isChoosingBlueprint &&
        !telemetry.carnivalOverlay && (
          <div className="pointer-events-auto absolute bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-full max-w-3xl px-4">
            <div className="flex flex-col gap-2 bg-slate-950/95 border border-pink-300/45 rounded-2xl p-3.5 text-white shadow-2xl">
              {/* Row 1: Choose What to Build Quick Options */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap border-b border-pink-300/20 pb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mr-1">
                  Build Options:
                </span>
                {[
                  { idx: 0, label: '1: 🚗 Roadster' },
                  { idx: 1, label: '2: 🦖 Dino' },
                  { idx: 2, label: '3: 🤖 Robot' },
                  { idx: 3, label: '4: 🚀 Cruiser' },
                  { idx: 4, label: '5: 🏠 Cottage' },
                  { idx: 5, label: '6: 🎨 Free Build' },
                ].map((opt) => {
                  const active = telemetry.legoWorkshopState?.activeGuideIndex === opt.idx;
                  return (
                    <button
                      key={opt.idx}
                      type="button"
                      onClick={() => controllerRef.current?.selectLegoBlueprint(opt.idx)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-pink-500 text-white border-amber-300 shadow-sm'
                          : 'bg-slate-800/90 hover:bg-slate-700 text-pink-200 border-pink-300/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => controllerRef.current?.openLegoBlueprintSelector()}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[11px] font-semibold border border-amber-300/40 cursor-pointer"
                >
                  [G] All Options
                </button>
              </div>

              {/* Row 2: Step Progress, Top-Left Brick Position Status & Alignment Feedback */}
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/50 shrink-0"
                    style={{ backgroundColor: telemetry.legoWorkshopState.heldColorHex }}
                  />
                  <span className="font-bold text-pink-200">
                    {telemetry.legoWorkshopState.activeGuideIndex < 5
                      ? `Step ${ Math.min(telemetry.legoWorkshopState.activeGuideStep + 1, telemetry.legoWorkshopState.totalGuideSteps) }/${telemetry.legoWorkshopState.totalGuideSteps}: ${telemetry.legoWorkshopState.requiredBrickLabel}`
                      : `Free Build (${telemetry.legoWorkshopState.placedBricksCount} bricks) • Held: ${telemetry.legoWorkshopState.heldBrickLabel}`}
                  </span>
                </div>
                <div className="text-[11px] font-medium">
                  {telemetry.legoWorkshopState.activeGuideIndex < 5 &&
                  telemetry.legoWorkshopState.activeGuideStep >=
                    telemetry.legoWorkshopState.totalGuideSteps ? (
                    <span className="text-emerald-300 font-bold">
                      🎉 Build Complete! Press [P] to Bring to Life!
                    </span>
                  ) : telemetry.legoWorkshopState.targetStudX !== null &&
                    telemetry.legoWorkshopState.targetStudZ !== null ? (
                    !telemetry.legoWorkshopState.isPositionMatched ? (
                      <span className="text-amber-200">
                        🎯 Brick at ({telemetry.legoWorkshopState.cursorStudX + 1},{' '}
                        {telemetry.legoWorkshopState.cursorStudZ + 1}) → Move [WASD] to Target (
                        {telemetry.legoWorkshopState.targetStudX + 1},{' '}
                        {telemetry.legoWorkshopState.targetStudZ + 1})
                      </span>
                    ) : !telemetry.legoWorkshopState.isRotationMatched ? (
                      <span className="text-pink-300 font-bold">
                        🔄 Position Matched! Now Press [R] to Rotate Brick to Match Target!
                      </span>
                    ) : (
                      <span className="text-emerald-300 font-bold">
                        ✅ Target &amp; Rotation Aligned! Press [Space] or [E] to Place!
                      </span>
                    )
                  ) : (
                    <span className="text-slate-300">
                      Brick at ({telemetry.legoWorkshopState.cursorStudX + 1},{' '}
                      {telemetry.legoWorkshopState.cursorStudZ + 1}) • Move [WASD], Rotate [R], Place [Space]
                    </span>
                  )}
                </div>
              </div>

              {/* Row 3: Action Buttons (Move, Rotate, Place, 360° View, Bring to Life, Exit) */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold mr-1">
                    Move:
                  </span>
                  {[
                    { key: 'w', label: '↑ W' },
                    { key: 'a', label: '← A' },
                    { key: 's', label: '↓ S' },
                    { key: 'd', label: '→ D' },
                  ].map((mv) => (
                    <button
                      key={mv.key}
                      type="button"
                      onClick={() => controllerRef.current?.interactCreativeWingKey(mv.key)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-mono font-semibold border border-slate-600 cursor-pointer"
                    >
                      {mv.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.interactCreativeWingKey('r')}
                    className="ml-1 px-2.5 py-1 rounded bg-purple-700 hover:bg-purple-600 text-white text-xs font-semibold border border-purple-300/40 cursor-pointer"
                  >
                    🔄 [R] Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.interactCreativeWingKey(' ')}
                    className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border border-emerald-300/50 cursor-pointer"
                  >
                    🧱 [Space] Place Brick
                  </button>
                  {telemetry.legoWorkshopState.activeGuideIndex === 5 && (
                    <button
                      type="button"
                      onClick={() => controllerRef.current?.interactCreativeWingKey('c')}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-pink-200 text-xs font-semibold border border-pink-300/30 cursor-pointer"
                    >
                      🎨 [C] Color
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.orbitLegoCamera(-0.68, 0)}
                    title="Orbit Left 45° (or swipe 2 fingers on trackpad)"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 text-xs font-semibold border border-cyan-400/35 cursor-pointer"
                  >
                    ◀ 360°
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.toggleLegoAutoOrbit360()}
                    title="Toggle 360° Turntable Auto-Spin"
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      telemetry.legoWorkshopState.isAutoOrbit360
                        ? 'bg-cyan-500 text-slate-950 border-amber-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-cyan-200 border-cyan-400/35'
                    }`}
                  >
                    🔄 {telemetry.legoWorkshopState.cameraYawDeg}° Spin
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.orbitLegoCamera(0.68, 0)}
                    title="Orbit Right 45° (or swipe 2 fingers on trackpad)"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 text-xs font-semibold border border-cyan-400/35 cursor-pointer"
                  >
                    360° ▶
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.resetLegoCamera()}
                    title="Reset 360° Camera View"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold border border-slate-600 cursor-pointer"
                  >
                    Reset View
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.interactCreativeWingKey('p')}
                    className="px-3 py-1 rounded-lg bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 text-xs font-bold shadow-md cursor-pointer"
                  >
                    ✨ [P] Bring to Life!
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.interactCreativeWingKey('Escape')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-600 cursor-pointer"
                  >
                    [Esc] Exit
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      {/* Dream Castle & Playful Brick District Interaction Prompt */}
      {telemetry.castlePrompt &&
        !telemetry.carnivalOverlay &&
        telemetry.legoWorkshopState?.mode !== 'lego_build' && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/92 border border-pink-300/40 rounded-xl px-3.5 py-1.5 text-white shadow-xl max-w-2xl">
          <Sparkles className="w-4 h-4 text-pink-300 shrink-0" />
          {!(telemetry.castlePrompt.includes('Freestyle Dance') || telemetry.castlePrompt.includes('Choose Song')) && (
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-pink-200">
                {telemetry.castlePrompt.includes('Heartline')
                  ? 'Heartline — The Sky of Our Dreams'
                  : telemetry.regionName === 'Royal Aquarium Exhibit' ||
                      telemetry.castlePrompt.includes('Plaque') ||
                      telemetry.castlePrompt.includes('Aquarium')
                    ? 'Royal Aquarium Exhibit • Dream Castle'
                    : telemetry.regionName === 'Playful Brick District' ||
                        telemetry.castlePrompt.includes('LEGO') ||
                        telemetry.castlePrompt.includes('Build Studio') ||
                        telemetry.castlePrompt.includes('Guidebook') ||
                        telemetry.castlePrompt.includes('Bring to Life')
                      ? 'Playful Brick District • LEGO Workshop'
                      : 'Pastel Dream Castle'}
              </span>
              <span className="text-xs text-slate-200 whitespace-nowrap">
                {telemetry.castlePrompt}
              </span>
            </div>
          )}
          {telemetry.castlePrompt.includes('Select Floor') ? (
            <div className="ml-2 flex items-center gap-1.5">
              {[
                { label: '1', floor: 1 },
                { label: '2', floor: 2 },
                { label: '3', floor: 3 },
                { label: '4', floor: 4 },
                { label: 'B', floor: -1 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() =>
                    controllerRef.current?.selectElevatorFloor(btn.floor)
                  }
                  className="px-2.5 py-1 rounded-lg bg-pink-500 hover:bg-pink-400 text-white text-xs font-semibold border border-amber-200/40 transition-colors cursor-pointer"
                >
                  [{btn.label}]
                </button>
              ))}
              <button
                type="button"
                onClick={() => controllerRef.current?.triggerCastleAction()}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-pink-200 text-xs font-semibold border border-pink-300/35 transition-colors cursor-pointer"
              >
                [E] Step Out
              </button>
            </div>
          ) : telemetry.castlePrompt.includes('Freestyle Dance') ||
            telemetry.castlePrompt.includes('Choose Song') ? (
            <div className="flex flex-col gap-1 text-[10px] w-full">
              {/* Row 1: Songs & Finish */}
              <div className="flex items-center gap-1.5 flex-nowrap">
                <span className="text-pink-300 font-semibold uppercase tracking-wider text-[9px] whitespace-nowrap">Songs:</span>
                {[
                  { label: '1', name: 'Pop', idx: 0 },
                  { label: '2', name: 'Waltz', idx: 1 },
                  { label: '3', name: 'R&B', idx: 2 },
                  { label: '4', name: 'Electro', idx: 3 },
                  { label: '5', name: 'Serenade', idx: 4 },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => controllerRef.current?.selectDanceSong(s.idx)}
                    className="px-1.5 py-0.5 rounded bg-pink-600/70 hover:bg-pink-500 text-white text-[10px] font-medium border border-pink-300/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [{s.label}] {s.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => controllerRef.current?.triggerCastleAction()}
                  className="ml-auto px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-white text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  [E] Finish
                </button>
              </div>
              {/* Row 2: Moves & Choreo */}
              <div className="flex items-center gap-1 flex-nowrap text-[9px] text-amber-200">
                <span className="text-amber-300 font-semibold uppercase tracking-wider whitespace-nowrap">Moves:</span>
                {[
                  { key: 'W', name: 'Leap' },
                  { key: 'A', name: 'Sway' },
                  { key: 'S', name: 'Dip' },
                  { key: 'G', name: 'Spin' },
                  { key: 'H', name: '💕' },
                  { key: 'J', name: 'Jeté' },
                  { key: 'L', name: 'Curtsy' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => controllerRef.current?.performManualDance(m.key)}
                    className="px-1 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-amber-200 font-medium border border-amber-300/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="font-bold text-white">[{m.key}]</span> {m.name}
                  </button>
                ))}
                <span className="text-rose-300 font-semibold ml-1 whitespace-nowrap">Choreo:</span>
                {[
                  { key: '6', title: 'Pirouette' },
                  { key: '7', title: 'Arabesque' },
                  { key: '8', title: 'Pop Groove' },
                  { key: '9', title: 'Grand Jeté' },
                  { key: '0', title: 'Swan Waltz' },
                ].map((c, i) => (
                  <button
                    key={c.key}
                    type="button"
                    title={c.title}
                    onClick={() => controllerRef.current?.performPredefinedDance(i)}
                    className="px-1 py-0.5 rounded bg-purple-900/80 hover:bg-purple-700 text-pink-200 font-medium border border-pink-300/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    [{c.key}]
                  </button>
                ))}
              </div>
            </div>
          ) : telemetry.castlePrompt.includes('Romantic Memory') ||
            telemetry.castlePrompt.includes('Memory Frames') ||
            telemetry.castlePrompt.includes('Gallery') ? (
            <div className="ml-2 flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-pink-300 mr-1 whitespace-nowrap">
                Select 0-10 to view:
              </span>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  title={`View Memory ${idx}`}
                  onClick={() => {
                    setSelectedGalleryFrame(idx);
                    controllerRef.current?.selectGalleryFrame(idx);
                  }}
                  className={`w-6 h-6 flex items-center justify-center rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                    selectedGalleryFrame === idx
                      ? 'bg-pink-500 text-white border-amber-300 shadow-sm ring-1 ring-amber-300/60'
                      : 'bg-slate-800 hover:bg-slate-700 text-pink-200 border-pink-300/30'
                  }`}
                >
                  {idx}
                </button>
              ))}
              <button
                type="button"
                onClick={() => controllerRef.current?.triggerCastleAction()}
                className="ml-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-pink-200 text-xs font-semibold border border-pink-300/30 transition-colors cursor-pointer whitespace-nowrap"
              >
                [E] View / Return
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => controllerRef.current?.triggerCastleAction()}
              className="ml-2 px-3 py-1.5 rounded-lg bg-pink-500 hover:bg-pink-400 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Interact
            </button>
          )}
        </div>
      )}

      {/* Floating Interaction Prompt: [E] Pick up Broom & Fly */}
      {telemetry.broomPromptMode === 'pickup' && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/90 border border-amber-300/35 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-amber-200">
              Ancient Realm Travel Stand
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                [E]
              </kbd>{' '}
              Pick up Broom &amp; Fly
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerBroomAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            [E] Pick up Broom &amp; Fly
          </button>
        </div>
      )}

      {/* Floating Flight Prompt: [E] Dismount Broom */}
      {telemetry.broomPromptMode === 'dismount' && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-950/90 border border-violet-300/35 rounded-xl px-4 py-2.5 text-white shadow-xl">
          <Wind className="w-4 h-4 text-violet-300 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-violet-200">
              {telemetry.isOverCastleTerrace
                ? 'Castle Landing Terrace Below — Ready to Land'
                : 'Enchanted Broom Flight Active'}
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-violet-200">
                [E]
              </kbd>{' '}
              Dismount Broom{' '}
              <span className="text-slate-400">
                (Broom returns home to Travel Stand)
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => controllerRef.current?.triggerBroomAction()}
            className="ml-2 px-3 py-1.5 rounded-lg bg-violet-400 hover:bg-violet-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            [E] Dismount Broom
          </button>
        </div>
      )}

      {/* Floating Return-to-Home Status Banner */}
      {telemetry.broomPromptMode === 'returning' &&
        telemetry.mysteryPromptMode === 'none' &&
        !isInMysteryCinematic && (
          <div className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 bg-slate-950/90 border border-amber-300/30 rounded-xl px-4 py-2 text-xs text-amber-200 shadow-xl">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              Broom is banking through the air back to its Travel Stand at the
              Ancient Realm Gateway…
            </span>
          </div>
        )}

      {/* Floating Special Gate Threshold Prompt: [E] Enter Private Romantic World (Sequel / Part VI) */}
      {storyPhase === 'DREAM_WORLD' && nearSpecialGate && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-slate-950/95 border border-rose-400/60 rounded-xl px-4 py-2.5 text-white shadow-[0_0_28px_rgba(244,63,94,0.4)]">
          <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-rose-200">
              The Special Gate Threshold • Private Romantic World
            </span>
            <span className="text-xs text-slate-200">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                [E]
              </kbd>{' '}
              Step Through the Special Gate into the Private Sanctuary
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStoryPhase('EPILOGUE')}
            className="ml-2 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
          >
            [E] Enter Private World
          </button>
        </div>
      )}

      {/* Emerald Foothills Fishing Pond: Unobstructed Compact Pier Prompt, Right-Side Hook-Reverse Reel Meter & Catch Card */}
      {storyPhase === 'DREAM_WORLD' &&
        !isInMysteryCinematic &&
        !revealUiState.active &&
        !nearSpecialGate &&
        !telemetry.carnivalOverlay &&
        telemetry.legoWorkshopState?.mode !== 'lego_build' &&
        (fishingPondHud.nearPier || fishingPondHud.phase !== 'IDLE') && (
          <>
            {/* 1. IDLE Pier Cast Prompt: slim single-line bar at bottom-16 so Harsha & the pond are never blocked */}
            {fishingPondHud.phase === 'IDLE' && (
              <div className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 bg-slate-950/90 border border-teal-300/40 rounded-xl px-3.5 py-2 text-white shadow-xl">
                <Sparkles className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                <span className="text-xs font-medium text-slate-100">
                  Press{' '}
                  <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-white/15 font-mono text-amber-200">
                    [E]
                  </kbd>{' '}
                  to Cast Line
                </span>
                <span className="px-1.5 py-0.5 rounded bg-teal-950/80 border border-teal-400/30 text-[10px] font-mono-tabular text-teal-200">
                  {fishingPondHud.discoveredFishIds.length}/
                  {EMERALD_POND_FISH_VARIETIES.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const ctrl = controllerRef.current;
                    const pond = fishingPondRef.current;
                    if (!ctrl || !pond) return;
                    if (
                      pond.handlePrimaryAction(
                        ctrl.getPosition(),
                        ambientSoundRef.current?.isMuted() ?? false,
                      )
                    ) {
                      setFishingPondHud({ ...pond.getHudState() });
                    }
                  }}
                  className="ml-1 px-2.5 py-1 rounded-lg bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cast [E]
                </button>
              </div>
            )}

            {/* 2. CASTING / WAITING_FOR_BITE / BITE_REELING: Docked at Top-Right (right-6 top-5) so the 3D Pond, Pier, Hook & Fish are 100% unobstructed! */}
            {(fishingPondHud.phase === 'CASTING' ||
              fishingPondHud.phase === 'WAITING_FOR_BITE' ||
              fishingPondHud.phase === 'BITE_REELING') && (
              <div className="pointer-events-auto fixed top-5 right-6 z-30 w-80 max-w-[calc(100vw-3rem)]">
                <div className="flex flex-col gap-2.5 bg-slate-950/92 border border-teal-300/45 rounded-2xl p-3.5 text-white shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-200">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        {fishingPondHud.phase === 'BITE_REELING'
                          ? `${fishingPondHud.hookedFishVariety?.name ?? 'Koi'} Hooked!`
                          : 'Fishing Line Cast'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {fishingPondHud.discoveredFishIds.length}/
                      {EMERALD_POND_FISH_VARIETIES.length} Found
                    </span>
                  </div>

                  {/* Interactive Hook-Reverse & Continuous Spacebar Tug-of-War Meter */}
                  {fishingPondHud.phase === 'BITE_REELING' ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span
                          className={
                            fishingPondHud.isFishPullingBack
                              ? 'text-rose-300 font-semibold'
                              : 'text-emerald-300 font-semibold'
                          }
                        >
                          {fishingPondHud.isFishPullingBack
                            ? '◀ Fish Pulling Hook Back!'
                            : 'Reeling Hook to Pier ▶'}
                        </span>
                        <span className="font-mono-tabular text-amber-200 font-semibold">
                          {fishingPondHud.hookDistanceMeters.toFixed(1)}m to
                          Pier
                        </span>
                      </div>

                      {/* Tug-of-war track: Left (0%) = Deep Pond, Right (100%) = Landed at Pier */}
                      <div className="relative h-4 w-full rounded-full bg-slate-900 border border-white/20 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-75 ${
                            fishingPondHud.isFishPullingBack
                              ? 'bg-gradient-to-r from-rose-500/80 to-amber-400'
                              : 'bg-gradient-to-r from-teal-500 to-emerald-400'
                          }`}
                          style={{
                            width: `${Math.round(fishingPondHud.reelProgress * 100)}%`,
                          }}
                        />
                        {/* Hook / Fish indicator icon along the track */}
                        <div
                          className="absolute top-0 bottom-0 w-3 -ml-1.5 rounded-full bg-white border-2 border-amber-400 shadow"
                          style={{
                            left: `${Math.round(fishingPondHud.reelProgress * 100)}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-tabular">
                        <span>Deep Pond (Escape)</span>
                        <span className="text-teal-300 font-semibold">
                          Tap [Space] Repeatedly!
                        </span>
                        <span>Pier (Catch)</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300 leading-snug">
                      {fishingPondHud.statusHint}
                    </p>
                  )}

                  <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        fishingPondRef.current?.cancelFishing();
                        if (fishingPondRef.current) {
                          setFishingPondHud({
                            ...fishingPondRef.current.getHudState(),
                          });
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium border border-white/15 transition-colors cursor-pointer"
                    >
                      [Esc] Cancel
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const ctrl = controllerRef.current;
                        const pond = fishingPondRef.current;
                        if (!ctrl || !pond) return;
                        pond.handlePrimaryAction(
                          ctrl.getPosition(),
                          ambientSoundRef.current?.isMuted() ?? false,
                        );
                        setFishingPondHud({ ...pond.getHudState() });
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        fishingPondHud.phase === 'BITE_REELING'
                          ? 'bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 shadow-md'
                          : 'bg-teal-500/25 hover:bg-teal-500/35 text-teal-200 border border-teal-400/40'
                      }`}
                    >
                      {fishingPondHud.phase === 'BITE_REELING'
                        ? 'Tap [Space] to Reel In!'
                        : 'Jig Hook [Space]'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 3. CAUGHT_SHOWCASE Romantic Fish Keepsake Card: Docked Top-Right so Harsha & the leaping 3D fish on the pier stay completely visible */}
            {fishingPondHud.phase === 'CAUGHT_SHOWCASE' &&
              fishingPondHud.lastCatch && (
                <div className="pointer-events-auto fixed top-5 right-6 z-30 w-88 max-w-[calc(100vw-3rem)]">
                  <div className="flex flex-col gap-2 bg-slate-950/95 border border-amber-300/55 rounded-2xl p-4 text-white shadow-2xl">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                        <Sparkles className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                        <span>{fishingPondHud.lastCatch.rarity}</span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-teal-200">
                        {fishingPondHud.discoveredFishIds.length}/
                        {EMERALD_POND_FISH_VARIETIES.length}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0"
                        style={{
                          backgroundColor:
                            fishingPondHud.lastCatch.primaryColorHex,
                        }}
                      />
                      <h2 className="font-display text-lg font-bold text-white">
                        {fishingPondHud.lastCatch.name}
                      </h2>
                    </div>

                    <span className="text-xs font-semibold text-teal-300">
                      {fishingPondHud.lastCatch.keepsakeTitle}
                    </span>

                    <p className="text-xs leading-relaxed text-amber-100 font-serif italic">
                      &ldquo;{fishingPondHud.lastCatch.keepsakeMessage}&rdquo;
                    </p>

                    <div className="rounded-lg bg-slate-900/85 border border-teal-400/25 px-2.5 py-1.5 text-[11px] text-slate-300">
                      <span className="font-semibold text-amber-300">
                        Caught at:{' '}
                      </span>
                      <span>{fishingPondHud.lastCatch.catchLocation}</span>
                      <span className="block text-[10px] text-teal-300/90 mt-0.5">
                        Now on display with its plaque in the Castle Aquarium
                        Exhibit!
                      </span>
                    </div>

                    {/* Collectible Variety Badges */}
                    <div className="w-full pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1">
                      {EMERALD_POND_FISH_VARIETIES.map((v) => {
                        const isFound =
                          fishingPondHud.discoveredFishIds.includes(v.id);
                        return (
                          <span
                            key={v.id}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                              isFound
                                ? 'bg-teal-950/90 text-teal-200 border-teal-400/45'
                                : 'bg-slate-900/70 text-slate-500 border-white/10'
                            }`}
                          >
                            {isFound ? v.name : '???'}
                          </span>
                        );
                      })}
                    </div>

                    <div className="w-full pt-1.5 border-t border-white/10 flex items-center justify-between gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          fishingPondRef.current?.cancelFishing();
                          if (fishingPondRef.current) {
                            setFishingPondHud({
                              ...fishingPondRef.current.getHudState(),
                            });
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 font-medium border border-white/15 transition-colors cursor-pointer"
                      >
                        [Esc] Done
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const startW = castleLocalToWorld(0.0, 2.2);
                          const lookW = castleLocalToWorld(0.0, -6.5);
                          const castleBaseY = getTerrainHeight(88.0, 18.0);
                          handleTeleport(
                            startW.x,
                            startW.z,
                            Math.atan2(
                              lookW.x - startW.x,
                              lookW.z - startW.z,
                            ),
                            castleBaseY - 4.5,
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-teal-500/25 hover:bg-teal-500/40 text-teal-200 font-semibold border border-teal-400/40 transition-colors cursor-pointer"
                      >
                        Castle Aquarium
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const ctrl = controllerRef.current;
                          const pond = fishingPondRef.current;
                          if (!ctrl || !pond) return;
                          pond.handlePrimaryAction(
                            ctrl.getPosition(),
                            ambientSoundRef.current?.isMuted() ?? false,
                          );
                          setFishingPondHud({ ...pond.getHudState() });
                        }}
                        className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition-colors cursor-pointer"
                      >
                        [E] Cast Again
                      </button>
                    </div>
                  </div>
                </div>
              )}
          </>
        )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      {storyPhase === 'DREAM_WORLD' &&
        !isInMysteryCinematic &&
        !revealUiState.active &&
        telemetry.legoWorkshopState?.mode !== 'lego_build' && (
        <div className="pointer-events-auto absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center w-full max-w-[min(1020px,95vw)]">
          {/* Collapse / Expand Tab */}
          <button
            type="button"
            onClick={() => setHudCollapsed((prev) => !prev)}
            className="mb-1.5 flex items-center gap-1.5 px-3.5 py-1 rounded-lg bg-slate-950/85 border border-white/10 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0 shadow cursor-pointer"
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls (H)</span>
              </>
            )}
          </button>

          {!hudCollapsed && (
          <div className="w-full bg-slate-950/90 border border-white/12 rounded-2xl px-5 py-3.5 text-white shadow-2xl flex flex-col gap-3">
            {/* Row 1: Camera Controls & Waypoint Quick-Jump */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Camera Perspective Switcher */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-900 border border-white/10 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      controllerRef.current?.setCameraMode('third-person');
                      setTelemetry((prev) => ({
                        ...prev,
                        cameraMode: 'third-person',
                      }));
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      telemetry.cameraMode === 'third-person'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>3rd Person</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      controllerRef.current?.setCameraMode('first-person');
                      setTelemetry((prev) => ({
                        ...prev,
                        cameraMode: 'first-person',
                      }));
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      telemetry.cameraMode === 'first-person'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>1st Person (V)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode =
                        telemetry.cameraMode === 'camera-control'
                          ? 'third-person'
                          : 'camera-control';
                      controllerRef.current?.setCameraMode(nextMode);
                      setTelemetry((prev) => ({
                        ...prev,
                        cameraMode: nextMode,
                      }));
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      telemetry.cameraMode === 'camera-control'
                        ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>Camera Move (C)</span>
                  </button>
                </div>

                {/* Follow Distance Slider (Active in 3rd Person Walk) */}
                {telemetry.cameraMode === 'third-person' &&
                  telemetry.locomotionState === 'walk' && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
                      <span>Zoom</span>
                      <input
                        type="range"
                        min={2.8}
                        max={14.5}
                        step={0.2}
                        value={telemetry.cameraDistance}
                        onChange={(e) =>
                          handleDistanceChange(parseFloat(e.target.value))
                        }
                        className="w-20 accent-rose-400 cursor-pointer"
                      />
                      <span className="font-mono-tabular text-slate-400 w-9">
                        {telemetry.cameraDistance.toFixed(1)}m
                      </span>
                    </label>
                  )}
              </div>

              {/* Quick Theme-Park Vista Waypoints */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                <span className="flex items-center gap-1 text-xs text-slate-400 mr-1 whitespace-nowrap shrink-0">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <span>Vistas:</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleTeleport(
                      EMERALD_POND_POS.x,
                      EMERALD_POND_POS.z - 6.8,
                      0,
                    )
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 border border-teal-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Fishing Pond (Foothills)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const startW = castleLocalToWorld(0.0, 2.2);
                    const lookW = castleLocalToWorld(0.0, -6.5);
                    const castleBaseY = getTerrainHeight(88.0, 18.0);
                    handleTeleport(
                      startW.x,
                      startW.z,
                      Math.atan2(lookW.x - startW.x, lookW.z - startW.z),
                      castleBaseY - 4.5,
                    );
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 border border-cyan-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Castle Aquarium Exhibit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTeleport(
                      BROOM_STAND_POS.x + 2.2,
                      BROOM_STAND_POS.z - 2.0,
                      Math.atan2(
                        CASTLE_KEEP_POS.x - BROOM_STAND_POS.x,
                        CASTLE_KEEP_POS.z - BROOM_STAND_POS.z,
                      ),
                    )
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Broom Stand (NW)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTeleport(
                      CASTLE_TERRACE_POS.x,
                      CASTLE_TERRACE_POS.z,
                      Math.atan2(
                        CASTLE_KEEP_POS.x - CASTLE_TERRACE_POS.x,
                        CASTLE_KEEP_POS.z - CASTLE_TERRACE_POS.z,
                      ),
                    )
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-400/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Castle Terrace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const startW = castleLocalToWorld(9.2, 38.4);
                    const lookW = castleLocalToWorld(18.0, 38.0);
                    handleTeleport(
                      startW.x,
                      startW.z,
                      Math.atan2(lookW.x - startW.x, lookW.z - startW.z),
                    );
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Greenhouse Exit (F1)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const startW = castleLocalToWorld(39.4, 12.2);
                    const lookW = castleLocalToWorld(46.0, 4.0);
                    handleTeleport(
                      startW.x,
                      startW.z,
                      Math.atan2(lookW.x - startW.x, lookW.z - startW.z),
                    );
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-400/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ancient Forest (F2)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleTeleport(88.0, 1.5, 0)
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-pink-500/20 hover:bg-pink-500/30 text-pink-200 border border-pink-400/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Dream Castle (5L)
                </button>
                {ISLAND_ZONES.map((zone) => (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() =>
                      handleTeleport(
                        zone.id === 'coaster-ridge'
                          ? 42.0
                          : zone.id === 'southern-tip'
                            ? 0
                            : zone.x,
                        zone.id === 'coaster-ridge'
                          ? 61.0
                          : zone.id === 'southern-tip'
                            ? -105.5
                            : zone.z,
                        zone.id === 'coaster-ridge'
                          ? Math.PI / 4
                          : zone.id === 'brick-valley'
                            ? 0
                            : zone.id === 'southern-tip'
                              ? Math.PI
                              : undefined,
                      )
                    }
                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {zone.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setStoryPhase('PROLOGUE')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Prologue · Ch 1 (10:30 PM)
                </button>
                <button
                  type="button"
                  onClick={() => setStoryPhase('EPILOGUE')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Private World (Finale)
                </button>
              </div>
            </div>

            {/* Row 2: Clean Input Instructions (Flight vs Camera Control vs Walk) */}
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-slate-200 font-medium">
                  <Footprints className="w-3.5 h-3.5 text-amber-300" />
                  <span>
                    {telemetry.locomotionState === 'flight'
                      ? 'W Forward (15 m/s) · Shift+W Boost (22 m/s) · S Brake/Reverse · A/D Yaw & Bank · Space Ascend · Ctrl/C Descend · E/Esc Dismount'
                      : telemetry.cameraMode === 'camera-control'
                        ? 'Camera Position Mode: WASD Move Camera (Fwd/Back/Left/Right) · R/F or PageUp/PageDown Move Up/Down · Mouse/Arrows Rotate · Press C or Esc to Return'
                        : 'WASD / Arrows to Walk · Hold Shift to Sprint · Press C for Free Camera Position · Press E to Interact · Press P for Poster Placement'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <MousePointerClick className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>
                  {telemetry.isPointerLocked
                    ? 'Mouse Aim Active (Press Esc to unlock)'
                    : 'Click island or drag mouse to rotate camera 360°'}
                </span>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Hidden file input for uploading a custom photo backdrop inside The Portrait Atelier */}
      <input
        ref={portraitFileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePortraitBackdropUpload}
        className="hidden"
      />

      {/* Cinematic 4-Stage Dream World Appearance Overlay (Stage A Veil, Stage D Dedication Card, Skip Control) */}
      {storyPhase === 'DREAM_WORLD' && revealUiState.active && (
        <div
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
          aria-live="polite"
        >
          {/* Stage A: Blindfold Removal Dark-to-Golden Veil */}
          {revealUiState.warmVeilOpacity > 0.01 && (
            <div
              className="absolute inset-0 bg-[#07080c]"
              style={{ opacity: revealUiState.warmVeilOpacity }}
            />
          )}

          {/* Stage A: Warm Golden-Rose Atmospheric Light Crest */}
          {revealUiState.warmTintOpacity > 0.01 && (
            <div
              className="absolute inset-0"
              style={{
                opacity: revealUiState.warmTintOpacity,
                background:
                  'radial-gradient(circle at 50% 45%, rgba(251, 191, 36, 0.55), rgba(244, 114, 182, 0.28), rgba(9, 10, 13, 0.0))',
              }}
            />
          )}

          {/* Stage D: Soft Interior Mist & Depth Veil — Veils inner island contents while keeping the heart silhouette & warm lights visible */}
          {revealUiState.interiorMistVeilOpacity > 0.01 && (
            <div
              className="absolute inset-0"
              style={{
                opacity: revealUiState.interiorMistVeilOpacity,
                background:
                  'radial-gradient(ellipse 36% 32% at 50% 52%, rgba(254, 243, 199, 0.24) 0%, rgba(244, 114, 182, 0.14) 48%, rgba(9, 11, 16, 0.42) 100%)',
              }}
            />
          )}

          {/* Stage D: Subtle Romantic Title Card During Grand Heart-Island Pullback */}
          {revealUiState.dedicationOpacity > 0.01 && (
            <div
              className="absolute inset-x-0 top-[14%] flex flex-col items-center justify-center px-6 text-center"
              style={{ opacity: revealUiState.dedicationOpacity }}
            >
              <div className="px-10 py-6 rounded-2xl bg-gradient-to-b from-slate-950/65 via-slate-950/35 to-transparent">
                <p className="text-xs font-medium tracking-[0.28em] uppercase text-amber-200/90 mb-2">
                  For Harsha &middot; Valentine&rsquo;s Day
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                  &ldquo;This world is yours my love&rdquo;
                </h2>
              </div>
            </div>
          )}

          {/* Bottom-Right Stage Indicator & Skip Reveal [Esc] Control */}
          <div className="pointer-events-auto absolute bottom-6 right-6 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-950/88 border border-white/15 text-xs text-slate-200 shadow-2xl">
            <span className="text-amber-200/90 font-medium">
              {revealUiState.stageLabel}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              &middot;
            </span>
            <button
              type="button"
              onClick={() => revealDirectorRef.current?.skipToEnd()}
              className="flex items-center gap-1.5 text-slate-200 hover:text-amber-300 font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Skip Reveal</span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/15 font-mono text-[11px] text-amber-300">
                Esc
              </kbd>
            </button>
          </div>
        </div>
      )}

      {/* Standalone Prequel Game Module (src/prequel — Prologue · Chapter 1: The Ordinary Night) */}
      {storyPhase === 'PROLOGUE' && (
        <div className="absolute inset-0 z-50">
          <PrequelGame
            initialChapter={prequelTargetChapter}
            chapterJumpSignal={prequelJumpSignal}
            onEnterDreamWorld={() => {
              triggerDreamWorldReveal(false);
            }}
            onJumpToEpilogue={() => {
              setStoryPhase('EPILOGUE');
            }}
          />
        </div>
      )}

      {/* Chapter III: Sequel / Epilogue (Part VI: Beyond The Special Gate — The Private Romantic World) */}
      {storyPhase === 'EPILOGUE' && (
        <SequelScene
          telemetry={privateWorldTelemetry}
          pathTelemetry={privatePathTelemetry}
          debugVisible={privateDebugVisible}
          vegetationVisible={privateVegetationVisible}
          onToggleDebugVisible={() => {
            const next = !privateDebugVisible;
            setPrivateDebugVisible(next);
            privateWorldSceneRef.current?.setDebugVisible(next);
          }}
          onToggleVegetationVisible={() => {
            const next = !privateVegetationVisible;
            setPrivateVegetationVisible(next);
            privateWorldSceneRef.current?.setVegetationVisible(next);
          }}
          onToggleTopDownView={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            const nextTopDown = !ctrl.isTopDownView();
            ctrl.setTopDownView(nextTopDown);
            atmosphereRef.current?.setPrivateWorldMoonlightMode(
              true,
              nextTopDown,
            );
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onTeleportToAnchor={(x, z, yaw, forcedElevationY) => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.teleportTo(x, z, yaw, forcedElevationY);
            atmosphereRef.current?.setPrivateWorldMoonlightMode(true, false);
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onTriggerPrimaryInteraction={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.triggerPrimaryInteraction();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onAdvanceProposalSequence={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.advanceProposalSequence();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onTriggerWeddingCelebration={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.triggerWeddingCelebration();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onStopWeddingCelebration={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.stopWeddingCelebration();
            ctrl.setCameraViewPreset('STANDARD');
            atmosphereRef.current?.setPrivateWorldMoonlightMode(true, false);
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onZoomCamera={(deltaDist) => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.zoomCameraBy(deltaDist);
            atmosphereRef.current?.setPrivateWorldMoonlightMode(true, false);
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onSetCameraViewPreset={(preset) => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.setCameraViewPreset(preset);
            atmosphereRef.current?.setPrivateWorldMoonlightMode(true, false);
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onExitInteractionMode={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.exitInteractionMode();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onSkipIntro={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.skipIntroCinematic();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onReplayIntro={() => {
            const ctrl = privateWorldControllerRef.current;
            if (!ctrl) return;
            ctrl.startIntroCinematic();
            setPrivateWorldTelemetry(ctrl.getTelemetry());
          }}
          onReturnToDreamWorld={() => {
            setStoryPhase('DREAM_WORLD');
            handleTeleport(0, -104.5, 0);
          }}
          onReplayFullStory={() => {
            hasTriggeredFromPrequelRef.current = false;
            setPrequelTargetChapter('CHAPTER_1');
            setPrequelJumpSignal((s) => s + 1);
            setStoryPhase('PROLOGUE');
          }}
        />
      )}

      {/* Global Dev Mode Bar: Hidden until unlocked via cheat code (MANDU, HARSHA, or DEVMODE) */}
      {devSwitcherOpen && (
        <div className="pointer-events-auto fixed top-3 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-1.5">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/95 border border-white/15 shadow-2xl text-xs">
            <span className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 select-none">
              Dev Mode
            </span>
            <button
              type="button"
              onClick={() => {
                hasTriggeredFromPrequelRef.current = false;
                setPrequelTargetChapter('CHAPTER_1');
                setPrequelJumpSignal((s) => s + 1);
                setStoryPhase('PROLOGUE');
              }}
              title="Switch to Prequel Chapter 1 (Alt+1)"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'PROLOGUE' &&
                prequelTargetChapter === 'CHAPTER_1'
                  ? 'bg-amber-400 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              1 · Prequel
            </button>
            <button
              type="button"
              onClick={() => {
                hasTriggeredFromPrequelRef.current = false;
                setPrequelTargetChapter('CHAPTER_2');
                setPrequelJumpSignal((s) => s + 1);
                setStoryPhase('PROLOGUE');
              }}
              title="Jump directly to Chapter 2: The Unknown Journey (Alt+5)"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'PROLOGUE' &&
                prequelTargetChapter === 'CHAPTER_2'
                  ? 'bg-amber-400 text-slate-950 font-semibold shadow-sm'
                  : 'text-sky-300 hover:text-white hover:bg-sky-500/20 border border-sky-400/25'
              }`}
            >
              Ch 2 · Journey
            </button>
            <button
              type="button"
              onClick={() => {
                hasTriggeredFromPrequelRef.current = false;
                setPrequelTargetChapter('CELL_04');
                setPrequelJumpSignal((s) => s + 1);
                setStoryPhase('PROLOGUE');
              }}
              title="Jump directly to Cell 04: The Awakening (Alt+4)"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'PROLOGUE' &&
                prequelTargetChapter === 'CELL_04'
                  ? 'bg-amber-400 text-slate-950 font-semibold shadow-sm'
                  : 'text-amber-300 hover:text-white hover:bg-amber-500/20 border border-amber-400/25'
              }`}
            >
              Cell 04
            </button>
            <button
              type="button"
              onClick={() => setStoryPhase('DREAM_WORLD')}
              title="Switch to 3D Dream World (Alt+2)"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'DREAM_WORLD' && !revealUiState.active
                  ? 'bg-rose-500 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              2 · World
            </button>
            <button
              type="button"
              onClick={() => triggerDreamWorldReveal(true)}
              title="Replay the 4-Stage Cinematic Dream World Appearance Sequence (Alt+R)"
              className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'DREAM_WORLD' && revealUiState.active
                  ? 'bg-amber-400 text-slate-950 font-semibold shadow-sm'
                  : 'text-amber-200 hover:text-white hover:bg-amber-500/20 border border-amber-400/25'
              }`}
            >
              Replay Reveal
            </button>
            <button
              type="button"
              onClick={() => {
                revealDirectorRef.current?.skipToEnd();
                setStoryPhase('DREAM_WORLD');
                window.setTimeout(() => {
                  handleTeleport(0, -105.5, Math.PI);
                }, 40);
              }}
              title="Jump directly to The Special Gate in the 3D World"
              className="px-2.5 py-1.5 rounded-lg font-medium text-rose-200 hover:text-white hover:bg-rose-500/20 border border-rose-400/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              Special Gate
            </button>
            <button
              type="button"
              onClick={() => setStoryPhase('EPILOGUE')}
              title="Switch to Sequel / Private Romantic World (Alt+3)"
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyPhase === 'EPILOGUE'
                  ? 'bg-purple-500 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              3 · Sequel
            </button>
            <button
              type="button"
              onClick={() => setDevSwitcherOpen(false)}
              title="Hide Dev Mode (re-type MANDU or DEVMODE to open)"
              className="ml-0.5 px-2 py-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
