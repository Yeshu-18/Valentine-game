import * as THREE from 'three';
import { PlayerAvatarBundle } from '../PlayerCharacter';
import { CircleCollider } from '../VegetationSystem';
import { dampAlpha, dampValue, smoothstep01 } from '../terrainMath';
import {
  PRIVATE_WORLD_ANCHORS,
  PROPOSAL_GARDEN_CENTER,
  getPrivatePlayerGroundHeight,
  getPrivateRegionAtPosition,
  getPrivateTerrainHeight,
  isNearPrivateReturnGate,
  isPrivateWalkablePosition,
} from './privateWorldMath';
import {
  PrivateInteractionMode,
  PrivateInteractionPrompt,
  ProposalSequenceState,
  STARGAZING_TELESCOPE_POS,
  TelescopeViewState,
  createPrivateWorldInteractionSystem,
  getSeatedCameraPose,
} from './PrivateWorldInteractionSystem';
import { TrailDestinationId } from './PrivateTrailSignSystem';

export type PrivateCameraViewPreset =
  | 'STANDARD'
  | 'PHOTO_CLOSEUP'
  | 'BIRDS_EYE';

export interface PrivateWorldTelemetry {
  x: number;
  y: number;
  z: number;
  terrainElevation: number;
  speed: number;
  isSprinting: boolean;
  regionName: string;
  regionSubtitle: string;
  nearReturnGate: boolean;
  isTopDownView: boolean;
  cameraViewPreset: PrivateCameraViewPreset;
  cameraZoomDistance: number;
  debugOverlayEnabled: boolean;
  activeInteractionPrompt: PrivateInteractionPrompt | null;
  interactionMode: PrivateInteractionMode;
  telescopeView: TelescopeViewState | null;
  connectedSkyNodesCount: number;
  discoveredLettersMask?: number;
  proposalState?: ProposalSequenceState;
  routeDistances?: Record<TrailDestinationId, number>;
  introActive?: boolean;
  introProgress?: number;
  introStageLabel?: string;
}

export interface PrivateWorldControllerCallbacks {
  onReturnGateInteract?: () => void;
  onTouchPondWater?: (waterX: number, waterZ: number) => void;
  onTelescopeStateChange?: (
    active: boolean,
    highlightStrength: number,
    enteringOrExiting?: boolean,
    connectedSkyNodesCount?: number,
    focusedNodeIndex?: number,
    discoveredLettersMask?: number,
  ) => void;
  onSeatedStateChange?: (sitting: boolean) => void;
  onProposalStateChange?: (state: ProposalSequenceState) => void;
  getRouteDistanceTo?: (
    playerX: number,
    playerZ: number,
    destinationId: TrailDestinationId,
  ) => number;
}

export interface PrivateWorldControllerBundle {
  setActive: (active: boolean) => void;
  isActive: () => boolean;
  resetToArrivalShore: (playIntro?: boolean) => void;
  startIntroCinematic: () => void;
  skipIntroCinematic: () => void;
  isIntroActive: () => boolean;
  teleportTo: (
    x: number,
    z: number,
    facingYawRadians?: number,
    forcedElevationY?: number,
  ) => void;
  setTopDownView: (topDown: boolean) => void;
  isTopDownView: () => boolean;
  zoomCameraBy: (deltaDistance: number) => void;
  setCameraViewPreset: (preset: PrivateCameraViewPreset) => void;
  getCameraViewPreset: () => PrivateCameraViewPreset;
  triggerPrimaryInteraction: () => void;
  advanceProposalSequence: () => void;
  triggerWeddingCelebration: () => void;
  stopWeddingCelebration: () => void;
  exitInteractionMode: () => void;
  update: (delta: number, elapsedTime: number) => void;
  getPosition: () => THREE.Vector3;
  getVelocity: () => THREE.Vector3;
  getTelemetry: () => PrivateWorldTelemetry;
  dispose: () => void;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _introCamStart = new THREE.Vector3();
const _introCamMid = new THREE.Vector3();
const _introCamEnd = new THREE.Vector3();
const _introLookStart = new THREE.Vector3();
const _introLookMid = new THREE.Vector3();
const _introLookEnd = new THREE.Vector3();

const INTRO_TOTAL_DURATION = 5.8;
const INTRO_WALK_DURATION = 3.5;

function wrapAnglePi(a: number): number {
  let r = (a + Math.PI) % (2.0 * Math.PI);
  if (r < 0) r += 2.0 * Math.PI;
  return r - Math.PI;
}

export function createPrivateWorldController(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  avatar: PlayerAvatarBundle,
  colliders: CircleCollider[],
  onReturnGateInteractOrCallbacks?:
    | (() => void)
    | PrivateWorldControllerCallbacks,
): PrivateWorldControllerBundle {
  const callbacks: PrivateWorldControllerCallbacks =
    typeof onReturnGateInteractOrCallbacks === 'function'
      ? { onReturnGateInteract: onReturnGateInteractOrCallbacks }
      : (onReturnGateInteractOrCallbacks ?? {});

  let active = false;
  let topDownView = false;
  let cameraViewPreset: PrivateCameraViewPreset = 'STANDARD';

  // Cinematic Entry Intro State
  let introActive = false;
  let introElapsed = 0;

  const arrivalAnchor = PRIVATE_WORLD_ANCHORS.ARRIVAL_SHORE;
  const playerPos = new THREE.Vector3(
    arrivalAnchor.x,
    getPrivatePlayerGroundHeight(arrivalAnchor.x, arrivalAnchor.z),
    arrivalAnchor.z,
  );
  const playerVel = new THREE.Vector3();
  const savedBeforeSeatPos = new THREE.Vector3().copy(playerPos);
  let savedBeforeSeatYaw = arrivalAnchor.defaultFacingYaw;

  let cameraYaw = arrivalAnchor.defaultFacingYaw; // Facing East (+X) toward the Stargazing Sanctuary & sky
  let cameraPitch = -0.14; // Tilted slightly upward so the starry sky & constellations are immediately visible!
  let facingYaw = arrivalAnchor.defaultFacingYaw;
  let cameraDistance = 5.6;
  const MIN_CAMERA_DISTANCE = 0.38;
  const MAX_CAMERA_DISTANCE = 38.0;

  // Seated camera gentle look-around offsets
  let seatedLookYawOffset = 0;
  let seatedLookPitchOffset = 0;

  const keys: Record<string, boolean> = {};
  let isDragging = false;
  let prevMouseX = 0;
  let prevMouseY = 0;

  const interactionSystem = createPrivateWorldInteractionSystem({
    onReturnGateInteract: () => {
      callbacks.onReturnGateInteract?.();
    },
    onModeChanged: (nextMode, prevMode) => {
      // Only clear movement keys when entering or leaving a movement-locked mode (TELESCOPE or SEATED_LOVESEAT)
      if (
        nextMode === 'TELESCOPE' ||
        nextMode === 'SEATED_LOVESEAT' ||
        prevMode === 'TELESCOPE' ||
        prevMode === 'SEATED_LOVESEAT'
      ) {
        Object.keys(keys).forEach((k) => {
          keys[k] = false;
        });
        playerVel.set(0, 0, 0);
        seatedLookYawOffset = 0;
        seatedLookPitchOffset = 0;
      }

      if (nextMode === 'TELESCOPE') {
        avatar.group.visible = false;
        const tState = interactionSystem.getTelescopeState();
        callbacks.onTelescopeStateChange?.(
          true,
          tState.highlightStrength,
          true,
          tState.connectedNodesCount,
          tState.focusedNodeIndex,
          tState.discoveredMask,
        );
      } else if (nextMode === 'SEATED_LOVESEAT') {
        if (prevMode !== 'SEATED_LOVESEAT') {
          savedBeforeSeatPos.copy(playerPos);
          savedBeforeSeatYaw = facingYaw;
        }
        const seatPose = getSeatedCameraPose(nextMode);
        if (seatPose) {
          avatar.group.visible = true;
          avatar.group.position.copy(seatPose.avatarPos);
          avatar.group.rotation.set(0, seatPose.avatarYaw, 0);
        }
        const tState = interactionSystem.getTelescopeState();
        callbacks.onTelescopeStateChange?.(
          false,
          0,
          false,
          tState.connectedNodesCount,
          tState.focusedNodeIndex,
          tState.discoveredMask,
        );
        callbacks.onSeatedStateChange?.(true);
      } else if (nextMode === 'PROPOSAL_SEQUENCE') {
        // Keep full player movement and camera freedom active while the kneeling mist figure appears!
        avatar.group.visible = true;
        avatar.setFirstPersonVisibility(false);
        const tState = interactionSystem.getTelescopeState();
        callbacks.onTelescopeStateChange?.(
          false,
          0,
          false,
          tState.connectedNodesCount,
          tState.focusedNodeIndex,
          tState.discoveredMask,
        );
        callbacks.onProposalStateChange?.(interactionSystem.getProposalState());
      } else if (nextMode === 'NONE') {
        avatar.group.visible = true;
        avatar.setFirstPersonVisibility(false);
        const tState = interactionSystem.getTelescopeState();
        if (prevMode === 'TELESCOPE') {
          callbacks.onTelescopeStateChange?.(
            false,
            0,
            true,
            tState.connectedNodesCount,
            tState.focusedNodeIndex,
            tState.discoveredMask,
          );
        } else if (prevMode === 'SEATED_LOVESEAT') {
          callbacks.onTelescopeStateChange?.(
            false,
            0,
            false,
            tState.connectedNodesCount,
            tState.focusedNodeIndex,
            tState.discoveredMask,
          );
          playerPos.copy(savedBeforeSeatPos);
          facingYaw = savedBeforeSeatYaw;
          avatar.group.position.copy(playerPos);
          avatar.group.rotation.set(0, facingYaw, 0);
          callbacks.onSeatedStateChange?.(false);
        } else if (prevMode === 'PROPOSAL_SEQUENCE') {
          callbacks.onProposalStateChange?.(interactionSystem.getProposalState());
        }
      }
    },
  });

  function finishIntroToArrivalPose() {
    introActive = false;
    introElapsed = INTRO_TOTAL_DURATION;
    const groundY = getPrivatePlayerGroundHeight(
      arrivalAnchor.x,
      arrivalAnchor.z,
    );
    playerPos.set(arrivalAnchor.x, groundY, arrivalAnchor.z);
    playerVel.set(0, 0, 0);
    facingYaw = arrivalAnchor.defaultFacingYaw;
    cameraYaw = arrivalAnchor.defaultFacingYaw;
    cameraPitch = -0.14;
    cameraDistance = 5.6;
    cameraViewPreset = 'STANDARD';
    topDownView = false;

    avatar.group.visible = true;
    avatar.setFirstPersonVisibility(false);
    avatar.setActivityPose('none');
    avatar.resetNeutralPose?.();
    avatar.group.position.copy(playerPos);
    avatar.group.rotation.set(0, facingYaw, 0);
    avatar.updateAnimation(0.016, 0, false, 0, false, false, 0, 0, false);

    interactionSystem.updateProximity(playerPos.x, playerPos.z, playerPos.y);
    snapCameraBehindPlayer();
  }

  function startIntroCinematic() {
    interactionSystem.cancelActiveMode();
    topDownView = false;
    cameraViewPreset = 'STANDARD';
    cameraDistance = 5.6;
    cameraYaw = arrivalAnchor.defaultFacingYaw;
    cameraPitch = -0.14;
    facingYaw = arrivalAnchor.defaultFacingYaw;
    introActive = true;
    introElapsed = 0;

    // Start Harsha at the western threshold steps just inside the Special Gate portal
    const startX = -10.35;
    const startZ = 0.0;
    const startY = getPrivatePlayerGroundHeight(startX, startZ);
    playerPos.set(startX, startY, startZ);
    playerVel.set(0, 0, 0);

    avatar.group.visible = true;
    avatar.setFirstPersonVisibility(false);
    avatar.setActivityPose('none');
    avatar.resetNeutralPose?.();
    avatar.group.position.copy(playerPos);
    avatar.group.rotation.set(0, facingYaw, 0);

    // Initialize wide sweeping intro camera behind the western portal arch gazing toward MANDU & the Proposal Peninsula
    _introCamStart.set(-14.6, 6.25, -4.4);
    _introLookStart.set(16.0, 12.8, 4.2);
    camera.position.copy(_introCamStart);
    _currentLookAt.copy(_introLookStart);
    camera.lookAt(_currentLookAt);
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!active) return;
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if (introActive) {
      if (
        e.code === 'Escape' ||
        e.code === 'Space' ||
        e.code === 'Enter' ||
        e.code === 'NumpadEnter'
      ) {
        e.preventDefault();
        finishIntroToArrivalPose();
        return;
      }
      // Allow movement keys to skip the remaining camera sweep once Harsha has stepped through the threshold (> 1.1s)
      if (
        introElapsed > 1.1 &&
        (e.code === 'KeyW' ||
          e.code === 'KeyA' ||
          e.code === 'KeyS' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        finishIntroToArrivalPose();
        keys[e.code] = true;
        return;
      }
    }

    if (e.code === 'Escape') {
      if (interactionSystem.handleKeyEscape()) {
        e.preventDefault();
        return;
      }
    }

    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
      if (interactionSystem.getMode() === 'PROPOSAL_SEQUENCE') {
        interactionSystem.advanceProposalMessage();
      }
      return;
    }

    if (
      interactionSystem.getMode() === 'PROPOSAL_SEQUENCE' &&
      e.code === 'Space'
    ) {
      e.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
      interactionSystem.advanceProposalMessage();
      return;
    }

    if (e.code === 'KeyE') {
      if (introActive) {
        finishIntroToArrivalPose();
      }
      if (interactionSystem.handleKeyE(playerPos.x, playerPos.z, playerPos.y)) {
        e.preventDefault();
        return;
      }
    }

    // Keyboard Zoom In (+ / =) and Zoom Out (- / _) with increased zoom intensity
    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      e.preventDefault();
      applyCameraZoom(-2.4);
      return;
    }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      applyCameraZoom(2.4);
      return;
    }

    if (!interactionSystem.isMovementLocked()) {
      keys[e.code] = true;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys[e.code] = false;
  };

  const onMouseDown = (e: MouseEvent) => {
    if (!active || e.button !== 0) return;
    isDragging = true;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;
  };

  const onMouseUp = () => {
    isDragging = false;
  };

  const onMouseMove = (e: MouseEvent) => {
    if (!active || topDownView || introActive) return;
    const isLocked = document.pointerLockElement === domElement;
    const mode = interactionSystem.getMode();

    if (mode === 'TELESCOPE') {
      const dx = isLocked ? e.movementX : e.clientX - prevMouseX;
      const dy = isLocked ? e.movementY : e.clientY - prevMouseY;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
      if (Math.abs(dx) < 120 && Math.abs(dy) < 120) {
        const teleSens = isLocked || isDragging ? 0.0018 : 0.0012;
        interactionSystem.adjustTelescopeLook(-dx * teleSens, -dy * teleSens);
      }
      return;
    }

    if (!isLocked && !isDragging) return;

    const dx = isLocked ? e.movementX : e.clientX - prevMouseX;
    const dy = isLocked ? e.movementY : e.clientY - prevMouseY;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;

    if (mode === 'SEATED_LOVESEAT') {
      const seatSens = 0.0022;
      seatedLookYawOffset = THREE.MathUtils.clamp(
        seatedLookYawOffset - dx * seatSens,
        -1.15,
        1.15,
      );
      seatedLookPitchOffset = THREE.MathUtils.clamp(
        seatedLookPitchOffset - dy * seatSens,
        -0.35,
        0.65,
      );
      return;
    }

    const sens = 0.0026;
    cameraYaw = wrapAnglePi(cameraYaw - dx * sens);
    cameraPitch = THREE.MathUtils.clamp(
      cameraPitch + dy * sens,
      -0.82,
      1.22,
    );
  };

  function applyCameraZoom(deltaDist: number) {
    if (introActive) {
      finishIntroToArrivalPose();
    }
    if (topDownView) {
      topDownView = false;
    }
    cameraDistance = THREE.MathUtils.clamp(
      cameraDistance + deltaDist,
      MIN_CAMERA_DISTANCE,
      MAX_CAMERA_DISTANCE,
    );
    if (cameraDistance <= 2.9) {
      cameraViewPreset = 'PHOTO_CLOSEUP';
    } else if (cameraDistance >= 14.5) {
      cameraViewPreset = 'BIRDS_EYE';
    } else {
      cameraViewPreset = 'STANDARD';
    }
  }

  const onWheel = (e: WheelEvent) => {
    if (!active || introActive) return;
    const mode = interactionSystem.getMode();
    if (mode === 'TELESCOPE') {
      interactionSystem.adjustTelescopeLook(
        -e.deltaX * 0.0015,
        -e.deltaY * 0.0015,
      );
      return;
    }
    if (mode !== 'NONE' && mode !== 'PROPOSAL_SEQUENCE') return;

    if (Math.abs(e.deltaX) > 0.25 && Math.abs(e.deltaX) >= Math.abs(e.deltaY)) {
      const panDx = THREE.MathUtils.clamp(e.deltaX, -60, 60);
      cameraYaw = wrapAnglePi(cameraYaw - panDx * 0.0042);
      return;
    }
    const zoomStep =
      e.deltaY *
      (cameraDistance > 12.0
        ? 0.02
        : cameraDistance < 3.0
          ? 0.0085
          : 0.013);
    applyCameraZoom(zoomStep);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  domElement.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  domElement.addEventListener('wheel', onWheel, { passive: true });

  function resolveCollisionsAndWalkability(
    startX: number,
    startZ: number,
    targetX: number,
    targetZ: number,
  ): { x: number; z: number } {
    let nx = targetX;
    let nz = targetZ;
    const playerRadius = 0.44;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minDist = c.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        nx += dx * push;
        nz += dz * push;
      }
    }

    if (!isPrivateWalkablePosition(nx, nz)) {
      if (isPrivateWalkablePosition(nx, startZ)) {
        nz = startZ;
      } else if (isPrivateWalkablePosition(startX, nz)) {
        nx = startX;
      } else {
        nx = startX;
        nz = startZ;
      }
    }

    return { x: nx, z: nz };
  }

  function computeCameraHeight(
    camX: number,
    camZ: number,
    vertOffset: number,
  ): number {
    const camTerrainFloor = Math.max(
      0.85,
      getPrivateTerrainHeight(camX, camZ) + 0.65,
    );
    return Math.max(playerPos.y + vertOffset, camTerrainFloor);
  }

  function snapCameraBehindPlayer() {
    if (Math.abs(camera.fov - 60) > 0.05) {
      camera.fov = 60;
      camera.updateProjectionMatrix();
    }
    if (topDownView) {
      camera.position.set(11, 56, 4);
      camera.lookAt(11, 3.8, 9);
      _currentLookAt.set(11, 3.8, 9);
      return;
    }
    const horizDist = Math.cos(cameraPitch) * cameraDistance;
    const vertOffset = Math.sin(cameraPitch) * cameraDistance + 1.55;
    const camX = playerPos.x - Math.sin(cameraYaw) * horizDist;
    const camZ = playerPos.z - Math.cos(cameraYaw) * horizDist;
    const camY = computeCameraHeight(camX, camZ, vertOffset);
    camera.position.set(camX, camY, camZ);
    _currentLookAt.set(playerPos.x, playerPos.y + 1.38, playerPos.z);
    camera.lookAt(_currentLookAt);
  }

  function teleportTo(
    x: number,
    z: number,
    facingYawRadians = Math.PI / 2,
  ) {
    introActive = false;
    interactionSystem.cancelActiveMode();
    const groundY = getPrivatePlayerGroundHeight(x, z);
    playerPos.set(x, groundY, z);
    playerVel.set(0, 0, 0);
    facingYaw = facingYawRadians;
    cameraYaw = facingYawRadians;
    cameraPitch = -0.14;

    avatar.group.visible = true;
    avatar.setFirstPersonVisibility(false);
    avatar.setActivityPose('none');
    avatar.resetNeutralPose?.();
    avatar.group.position.copy(playerPos);
    avatar.group.rotation.set(0, facingYaw, 0);

    interactionSystem.updateProximity(playerPos.x, playerPos.z, playerPos.y);
    snapCameraBehindPlayer();
  }

  return {
    setActive(nextActive: boolean) {
      active = nextActive;
      if (!nextActive) {
        introActive = false;
        interactionSystem.cancelActiveMode();
        if (Math.abs(camera.fov - 60) > 0.05) {
          camera.fov = 60;
          camera.updateProjectionMatrix();
        }
        Object.keys(keys).forEach((k) => {
          keys[k] = false;
        });
        isDragging = false;
      }
    },

    isActive() {
      return active;
    },

    resetToArrivalShore(playIntro = true) {
      if (playIntro) {
        startIntroCinematic();
      } else {
        teleportTo(
          arrivalAnchor.x,
          arrivalAnchor.z,
          arrivalAnchor.defaultFacingYaw,
        );
      }
    },

    startIntroCinematic,

    skipIntroCinematic() {
      if (introActive) {
        finishIntroToArrivalPose();
      }
    },

    isIntroActive() {
      return introActive;
    },

    teleportTo,

    setTopDownView(topDown: boolean) {
      introActive = false;
      if (topDown) {
        interactionSystem.cancelActiveMode();
        cameraViewPreset = 'BIRDS_EYE';
      } else {
        cameraViewPreset = 'STANDARD';
      }
      topDownView = topDown;
      snapCameraBehindPlayer();
    },

    isTopDownView() {
      return topDownView;
    },

    zoomCameraBy(deltaDistance: number) {
      if (!active) return;
      applyCameraZoom(deltaDistance);
    },

    setCameraViewPreset(preset: PrivateCameraViewPreset) {
      if (!active) return;
      introActive = false;
      topDownView = false;
      cameraViewPreset = preset;
      if (preset === 'PHOTO_CLOSEUP') {
        // Move to Proposal Garden if far away so the 360° Memory Sky photos are right around you
        const distToGarden = Math.hypot(
          playerPos.x - PROPOSAL_GARDEN_CENTER.x,
          playerPos.z - PROPOSAL_GARDEN_CENTER.z,
        );
        if (distToGarden > 14.0) {
          teleportTo(19.6, 15.8, 0.72);
          cameraViewPreset = 'PHOTO_CLOSEUP';
        }
        cameraDistance = 0.95;
        cameraPitch = -0.24;
      } else if (preset === 'BIRDS_EYE') {
        // Grand zoomed-out bird's-eye / panoramic view of the entire 360° Memory Sky, floral arch & Star-Heart
        const distToGarden = Math.hypot(
          playerPos.x - PROPOSAL_GARDEN_CENTER.x,
          playerPos.z - PROPOSAL_GARDEN_CENTER.z,
        );
        if (distToGarden > 16.0) {
          teleportTo(19.6, 15.8, 0.72);
          cameraViewPreset = 'BIRDS_EYE';
        }
        cameraDistance = 26.5;
        cameraPitch = 0.42;
      } else {
        cameraDistance = 5.6;
        cameraPitch = -0.14;
      }
    },

    getCameraViewPreset() {
      return cameraViewPreset;
    },

    triggerPrimaryInteraction() {
      if (!active) return;
      if (introActive) {
        finishIntroToArrivalPose();
      }
      interactionSystem.handleKeyE(playerPos.x, playerPos.z, playerPos.y);
    },

    advanceProposalSequence() {
      if (!active) return;
      interactionSystem.advanceProposalMessage();
    },

    triggerWeddingCelebration() {
      if (!active) return;
      interactionSystem.triggerWeddingCelebration();
      callbacks.onProposalStateChange?.(interactionSystem.getProposalState());
    },

    stopWeddingCelebration() {
      if (!active) return;
      interactionSystem.stopWeddingCelebration();
      callbacks.onProposalStateChange?.(interactionSystem.getProposalState());
    },

    exitInteractionMode() {
      interactionSystem.cancelActiveMode();
    },

    update(delta: number, elapsedTime: number) {
      if (!active) return;

      const propState = interactionSystem.updateProposalSequence(delta);
      callbacks.onProposalStateChange?.(propState);

      // 0. 2-Stage 3D Cinematic Intro Sweep & Avatar Walk-In when entering the Private World
      if (introActive) {
        introElapsed += delta;
        if (introElapsed >= INTRO_TOTAL_DURATION) {
          finishIntroToArrivalPose();
          return;
        }

        const totalU = THREE.MathUtils.clamp(
          introElapsed / INTRO_TOTAL_DURATION,
          0,
          1,
        );

        // Avatar walks smoothly from western threshold steps (-10.35, 0) up onto the Stargazing Deck (-6.2, 0)
        const walkU = THREE.MathUtils.clamp(
          introElapsed / INTRO_WALK_DURATION,
          0,
          1,
        );
        const easedWalk = smoothstep01(walkU);
        const startX = -10.35;
        const targetX = arrivalAnchor.x; // -6.2
        const prevX = playerPos.x;
        playerPos.x = THREE.MathUtils.lerp(startX, targetX, easedWalk);
        playerPos.z = 0.0;
        playerPos.y = getPrivatePlayerGroundHeight(playerPos.x, playerPos.z);

        const instWalkSpeed =
          walkU < 0.98
            ? Math.max(0.85, Math.abs(playerPos.x - prevX) / Math.max(0.001, delta))
            : 0;
        playerVel.set(instWalkSpeed, 0, 0);
        facingYaw = arrivalAnchor.defaultFacingYaw;

        avatar.group.visible = true;
        avatar.setFirstPersonVisibility(false);
        avatar.group.position.copy(playerPos);
        avatar.group.rotation.set(0, facingYaw, 0);
        avatar.updateAnimation(
          delta,
          instWalkSpeed,
          false,
          elapsedTime,
          false,
          false,
          0,
          0,
          false,
        );

        interactionSystem.updateProximity(
          playerPos.x,
          playerPos.z,
          playerPos.y,
        );

        // Compute the exact final third-person gameplay camera pose behind Harsha at (-6.2, 3.48, 0.0)
        const finalGroundY = getPrivatePlayerGroundHeight(
          arrivalAnchor.x,
          arrivalAnchor.z,
        );
        const finalHorizDist = Math.cos(-0.14) * 5.6;
        const finalVertOffset = Math.sin(-0.14) * 5.6 + 1.55;
        const finalCamX =
          arrivalAnchor.x -
          Math.sin(arrivalAnchor.defaultFacingYaw) * finalHorizDist;
        const finalCamZ =
          arrivalAnchor.z -
          Math.cos(arrivalAnchor.defaultFacingYaw) * finalHorizDist;
        const finalCamY = Math.max(
          finalGroundY + finalVertOffset,
          getPrivateTerrainHeight(finalCamX, finalCamZ) + 0.65,
        );
        _introCamEnd.set(finalCamX, finalCamY, finalCamZ);
        _introLookEnd.set(
          arrivalAnchor.x,
          finalGroundY + 1.38,
          arrivalAnchor.z,
        );

        // Stage 1 (0..0.48): Wide threshold glide revealing MANDU sky, telescope deck & lantern peninsula
        // Stage 2 (0.48..1.0): Sweeping arc around the Stargazing Deck settling seamlessly behind Harsha
        _introCamStart.set(-14.6, 6.25, -4.4);
        _introCamMid.set(-9.2, 5.35, -5.2);
        _introLookStart.set(16.0, 12.8, 4.2);
        _introLookMid.set(4.5, 6.2, 3.2);

        if (totalU < 0.48) {
          const s1 = smoothstep01(totalU / 0.48);
          _desiredCamPos.lerpVectors(_introCamStart, _introCamMid, s1);
          _desiredLookAt.lerpVectors(_introLookStart, _introLookMid, s1);
        } else {
          const s2 = smoothstep01((totalU - 0.48) / 0.52);
          _desiredCamPos.lerpVectors(_introCamMid, _introCamEnd, s2);
          _desiredLookAt.lerpVectors(_introLookMid, _introLookEnd, s2);
        }

        if (Math.abs(camera.fov - 60.0) > 0.05) {
          camera.fov = 60.0;
          camera.updateProjectionMatrix();
        }
        camera.position.copy(_desiredCamPos);
        _currentLookAt.copy(_desiredLookAt);
        camera.lookAt(_currentLookAt);
        return;
      }

      const mode = interactionSystem.getMode();

      // Dynamic high-magnification telephoto FOV when zoomed in (< 4.6m) to inspect the 360° Memory Sky photos clearly
      // (scales down to 10° FOV at MIN_CAMERA_DISTANCE for 6x optical zoom magnification!)
      let desiredFov = 60.0;
      if (mode === 'TELESCOPE') {
        desiredFov = 34.0;
      } else if (cameraDistance < 4.6) {
        const closeT = THREE.MathUtils.clamp(
          (4.6 - cameraDistance) / (4.6 - MIN_CAMERA_DISTANCE),
          0,
          1,
        );
        desiredFov = THREE.MathUtils.lerp(60.0, 10.0, Math.pow(closeT, 1.12));
      } else if (cameraDistance > 14.0) {
        const wideT = THREE.MathUtils.clamp(
          (cameraDistance - 14.0) / 18.0,
          0,
          1,
        );
        desiredFov = THREE.MathUtils.lerp(60.0, 65.0, wideT);
      }
      if (Math.abs(camera.fov - desiredFov) > 0.02) {
        camera.fov = dampValue(camera.fov, desiredFov, 11.5, delta);
        camera.updateProjectionMatrix();
      }

      // 1. Dedicated Telescope Eyepiece Camera Mode
      if (mode === 'TELESCOPE') {
        const teleState = interactionSystem.getTelescopeState();
        callbacks.onTelescopeStateChange?.(
          true,
          teleState.highlightStrength,
          false,
          teleState.connectedNodesCount,
          teleState.focusedNodeIndex,
          teleState.discoveredMask,
        );

        _desiredCamPos.set(
          STARGAZING_TELESCOPE_POS.x - 0.88,
          STARGAZING_TELESCOPE_POS.y + 1.56,
          STARGAZING_TELESCOPE_POS.z,
        );
        const cosP = Math.cos(teleState.pitch);
        const lookDist = 180.0;
        _desiredLookAt.set(
          _desiredCamPos.x + Math.sin(teleState.yaw) * cosP * lookDist,
          _desiredCamPos.y + Math.sin(teleState.pitch) * lookDist,
          _desiredCamPos.z + Math.cos(teleState.yaw) * cosP * lookDist,
        );

        const camAlpha = dampAlpha(11.0, delta);
        camera.position.lerp(_desiredCamPos, camAlpha);
        _currentLookAt.lerp(_desiredLookAt, camAlpha);
        camera.lookAt(_currentLookAt);
        return;
      }

      // 2. Seated Stargazing Loveseat Mode
      if (mode === 'SEATED_LOVESEAT') {
        const seatPose = getSeatedCameraPose(mode);
        if (seatPose) {
          avatar.group.position.copy(seatPose.avatarPos);
          avatar.group.rotation.set(0, seatPose.avatarYaw, 0);
          avatar.updateAnimation(
            delta,
            0,
            false,
            elapsedTime,
            false,
            false,
            0,
            0,
            false,
          );

          _desiredCamPos.copy(seatPose.camPos);
          const baseDir = _desiredLookAt
            .copy(seatPose.lookAt)
            .sub(seatPose.camPos);
          const baseDist = baseDir.length();
          const baseYaw = Math.atan2(baseDir.x, baseDir.z);
          const basePitch = Math.asin(
            THREE.MathUtils.clamp(
              baseDir.y / Math.max(0.1, baseDist),
              -0.9,
              0.9,
            ),
          );

          const adjYaw = baseYaw + seatedLookYawOffset;
          const adjPitch = THREE.MathUtils.clamp(
            basePitch + seatedLookPitchOffset,
            0.12,
            0.95,
          );
          const cosP = Math.cos(adjPitch);
          _desiredLookAt.set(
            _desiredCamPos.x + Math.sin(adjYaw) * cosP * baseDist,
            _desiredCamPos.y + Math.sin(adjPitch) * baseDist,
            _desiredCamPos.z + Math.cos(adjYaw) * cosP * baseDist,
          );

          const tState = interactionSystem.getTelescopeState();
          callbacks.onTelescopeStateChange?.(
            false,
            0,
            false,
            tState.connectedNodesCount,
            tState.focusedNodeIndex,
            tState.discoveredMask,
          );

          const camAlpha = dampAlpha(8.5, delta);
          camera.position.lerp(_desiredCamPos, camAlpha);
          _currentLookAt.lerp(_desiredLookAt, camAlpha);
          camera.lookAt(_currentLookAt);
        }
        return;
      }

      // 3. Normal Third-Person Movement & Full Camera Freedom across Stargazing Deck, Lantern Path, and Proposal Garden
      // (Remains 100% active during PROPOSAL_SEQUENCE so the player can walk, orbit, and zoom freely while the mist figure appears!)
      const moveForward = Boolean(keys['KeyW'] || keys['ArrowUp']);
      const moveBackward = Boolean(keys['KeyS'] || keys['ArrowDown']);
      const moveLeft = Boolean(keys['KeyA'] || keys['ArrowLeft']);
      const moveRight = Boolean(keys['KeyD'] || keys['ArrowRight']);
      const isSprinting = Boolean(keys['ShiftLeft'] || keys['ShiftRight']);

      const activeCamYaw = topDownView ? 0 : cameraYaw;
      _forward
        .set(Math.sin(activeCamYaw), 0, Math.cos(activeCamYaw))
        .normalize();
      _right.set(-_forward.z, 0, _forward.x).normalize();

      _moveDir.set(0, 0, 0);
      if (moveForward) _moveDir.add(_forward);
      if (moveBackward) _moveDir.sub(_forward);
      if (moveRight) _moveDir.add(_right);
      if (moveLeft) _moveDir.sub(_right);

      const hasInput = _moveDir.lengthSq() > 0.001;
      if (hasInput) {
        _moveDir.normalize();
      }

      const maxSpeed = isSprinting ? 6.8 : 4.2;
      const targetVx = hasInput ? _moveDir.x * maxSpeed : 0;
      const targetVz = hasInput ? _moveDir.z * maxSpeed : 0;

      const accelAlpha = dampAlpha(hasInput ? 11.0 : 14.0, delta);
      playerVel.x += (targetVx - playerVel.x) * accelAlpha;
      playerVel.z += (targetVz - playerVel.z) * accelAlpha;

      const speed = Math.hypot(playerVel.x, playerVel.z);

      if (speed > 0.02) {
        const nextX = playerPos.x + playerVel.x * delta;
        const nextZ = playerPos.z + playerVel.z * delta;
        const resolved = resolveCollisionsAndWalkability(
          playerPos.x,
          playerPos.z,
          nextX,
          nextZ,
        );
        playerPos.x = resolved.x;
        playerPos.z = resolved.z;

        const desiredFacing = Math.atan2(playerVel.x, playerVel.z);
        const yawDiff = wrapAnglePi(desiredFacing - facingYaw);
        facingYaw = wrapAnglePi(facingYaw + yawDiff * dampAlpha(12.0, delta));
      }

      const targetGroundY = getPrivatePlayerGroundHeight(
        playerPos.x,
        playerPos.z,
      );
      playerPos.y = dampValue(playerPos.y, targetGroundY, 18.0, delta);

      interactionSystem.updateProximity(playerPos.x, playerPos.z, playerPos.y);

      const tState = interactionSystem.getTelescopeState();
      callbacks.onTelescopeStateChange?.(
        false,
        0,
        false,
        tState.connectedNodesCount,
        tState.focusedNodeIndex,
        tState.discoveredMask,
      );

      avatar.group.visible = true;
      avatar.setFirstPersonVisibility(false);
      avatar.group.position.copy(playerPos);
      avatar.group.rotation.set(0, facingYaw, 0);
      avatar.updateAnimation(
        delta,
        speed,
        isSprinting && speed > 4.6,
        elapsedTime,
        false,
        false,
        0,
        0,
        false,
      );

      if (topDownView) {
        _desiredCamPos.set(11, 56, 4);
        _desiredLookAt.set(11, 3.8, 9);
        camera.position.lerp(_desiredCamPos, dampAlpha(8.0, delta));
        _currentLookAt.set(11, 3.8, 9);
        camera.lookAt(_currentLookAt);
      } else {
        // When near the Proposal Garden and either zoomed in close for photos OR zoomed far out for Bird's-Eye,
        // smoothly blend the camera pivot toward the Proposal Garden & 360° Memory Sky center so all 3 orbits stay framed!
        const distToGarden = Math.hypot(
          playerPos.x - PROPOSAL_GARDEN_CENTER.x,
          playerPos.z - PROPOSAL_GARDEN_CENTER.z,
        );
        const nearGardenFactor =
          1.0 - THREE.MathUtils.smoothstep(distToGarden, 8.0, 18.0);
        const closeUpBlend =
          nearGardenFactor *
          (1.0 - THREE.MathUtils.smoothstep(cameraDistance, 1.4, 3.2));
        const birdsEyeBlend =
          nearGardenFactor *
          THREE.MathUtils.smoothstep(cameraDistance, 11.0, 20.0);
        const skyCenterBlend = Math.max(closeUpBlend * 0.65, birdsEyeBlend * 0.88);

        const pivotX = THREE.MathUtils.lerp(
          playerPos.x,
          PROPOSAL_GARDEN_CENTER.x,
          skyCenterBlend,
        );
        const pivotZ = THREE.MathUtils.lerp(
          playerPos.z,
          PROPOSAL_GARDEN_CENTER.z,
          skyCenterBlend,
        );
        const baseLookY = playerPos.y + 1.38;
        const skyLookY =
          PROPOSAL_GARDEN_CENTER.stageY +
          (closeUpBlend > 0.2 ? 4.45 : 3.35);
        const pivotY = THREE.MathUtils.lerp(
          baseLookY,
          skyLookY,
          Math.max(closeUpBlend * 0.85, birdsEyeBlend * 0.75),
        );

        const horizDist = Math.cos(cameraPitch) * cameraDistance;
        const vertOffset = Math.sin(cameraPitch) * cameraDistance + 1.55;
        const camX = pivotX - Math.sin(cameraYaw) * horizDist;
        const camZ = pivotZ - Math.cos(cameraYaw) * horizDist;
        const camY = computeCameraHeight(camX, camZ, pivotY - playerPos.y + vertOffset - 1.38);

        _desiredCamPos.set(camX, camY, camZ);
        _desiredLookAt.set(pivotX, pivotY, pivotZ);

        const camAlpha = dampAlpha(14.0, delta);
        camera.position.lerp(_desiredCamPos, camAlpha);
        _currentLookAt.lerp(_desiredLookAt, camAlpha);
        camera.lookAt(_currentLookAt);
      }
    },

    getPosition() {
      return playerPos;
    },

    getVelocity() {
      return playerVel;
    },

    getTelemetry(): PrivateWorldTelemetry {
      const reg = getPrivateRegionAtPosition(playerPos.x, playerPos.z);
      const speed = Math.hypot(playerVel.x, playerVel.z);
      const mode = interactionSystem.getMode();
      const introProg = introActive
        ? THREE.MathUtils.clamp(introElapsed / INTRO_TOTAL_DURATION, 0, 1)
        : 1;
      const introStageLabel = !introActive
        ? ''
        : introProg < 0.48
          ? 'Stage 1 · Crossing the Special Gate Threshold'
          : 'Stage 2 · The Stargazing Sanctuary & Proposal Peninsula';

      return {
        x: playerPos.x,
        y: playerPos.y,
        z: playerPos.z,
        terrainElevation: playerPos.y,
        speed,
        isSprinting: !!(keys['ShiftLeft'] || keys['ShiftRight']) && speed > 4.5,
        regionName: reg.name,
        regionSubtitle: reg.subtitle,
        nearReturnGate: isNearPrivateReturnGate(playerPos.x, playerPos.z),
        isTopDownView: topDownView,
        cameraViewPreset,
        cameraZoomDistance: cameraDistance,
        debugOverlayEnabled: false,
        activeInteractionPrompt: introActive
          ? null
          : interactionSystem.getNearestPrompt(),
        interactionMode: mode,
        telescopeView:
          mode === 'TELESCOPE' ? interactionSystem.getTelescopeState() : null,
        connectedSkyNodesCount: interactionSystem.getConnectedSkyNodesCount(),
        discoveredLettersMask: interactionSystem.getDiscoveredLettersMask(),
        proposalState: interactionSystem.getProposalState(),
        introActive,
        introProgress: introProg,
        introStageLabel,
      };
    },

    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      domElement.removeEventListener('wheel', onWheel);
    },
  };
}

