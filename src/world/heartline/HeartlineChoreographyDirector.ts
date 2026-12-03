import * as THREE from 'three';
import { BoardingCueEvents } from './HeartlineTrainSolver';
import { LOVE_MEADOW_CENTER } from './HeartlineTrackSpline';

export interface ChoreographyTargets {
  departureBeaconsMesh: THREE.InstancedMesh;
  departureBeaconCount: number;
  crystalTunnelRibsMesh: THREE.InstancedMesh;
  crystalTunnelRibCount: number;
  heartlineBeaconsMesh: THREE.InstancedMesh;
  heartlineBeaconCount: number;
  meadowButterfliesMesh: THREE.InstancedMesh;
  meadowButterflyCount: number;
  queueGlowMaterial: THREE.MeshStandardMaterial;
  castleGardenGlowMaterial: THREE.MeshStandardMaterial;
}

export interface HeartlineChoreographyDirector {
  playTicketConfirmationCue: () => void;
  processBoardingCues: (cues: BoardingCueEvents) => void;
  update: (
    dt: number,
    elapsedTime: number,
    leadU: number,
    speed: number,
    isPlayerRiding: boolean,
    ticketConfirmed: boolean
  ) => void;
  dispose: () => void;
}

const _scratchColor = new THREE.Color();
const _scratchBaseCyan = new THREE.Color(0x0ea5e9);
const _scratchBrightCyan = new THREE.Color(0x7dd3fc);
const _scratchBaseLavender = new THREE.Color(0xa855f7);
const _scratchBrightWhiteCyan = new THREE.Color(0xe0f2fe);
const _scratchMatrix = new THREE.Matrix4();
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchScale = new THREE.Vector3();
const _scratchEuler = new THREE.Euler();

export function createHeartlineChoreographyDirector(
  targets: ChoreographyTargets
): HeartlineChoreographyDirector {
  let audioCtx: AudioContext | null = null;
  let lastChainClickTime = 0;
  let lastReefBubbleTime = 0;
  let lastPlayedZone:
    | 'none'
    | 'summit'
    | 'heart_loop'
    | 'crystal_tunnel'
    | 'underwater_reef' = 'none';

  // Continuous Coaster Ride Sound Graph (active while isPlayerRiding is true)
  let rideGraphReady = false;
  let trackRumbleFilter: BiquadFilterNode | null = null;
  let trackRumbleGain: GainNode | null = null;
  let wheelHumOsc: OscillatorNode | null = null;
  let wheelHumGain: GainNode | null = null;
  let windRushFilter: BiquadFilterNode | null = null;
  let windRushGain: GainNode | null = null;
  let reefDroneOsc: OscillatorNode | null = null;
  let reefDroneGain: GainNode | null = null;
  let noiseSourceTrack: AudioBufferSourceNode | null = null;
  let noiseSourceWind: AudioBufferSourceNode | null = null;

  function createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function ensureRideSoundGraph(): AudioContext | null {
    const ctx = ensureAudioContext();
    if (!ctx) return null;
    if (rideGraphReady) return ctx;

    try {
      const noiseBuf = createPinkNoiseBuffer(ctx, 4.0);
      const now = ctx.currentTime;

      // 1. Steel-Track & Urethane Wheel Rolling Rumble
      const trackSrc = ctx.createBufferSource();
      trackSrc.buffer = noiseBuf;
      trackSrc.loop = true;

      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'bandpass';
      tFilter.frequency.setValueAtTime(160, now);
      tFilter.Q.setValueAtTime(1.3, now);

      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.0001, now);

      trackSrc.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(ctx.destination);
      trackSrc.start(0);

      // 2. Low Harmonic Rail Vibration Hum
      const wOsc = ctx.createOscillator();
      wOsc.type = 'sawtooth';
      wOsc.frequency.setValueAtTime(65, now);

      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'lowpass';
      wFilter.frequency.setValueAtTime(190, now);

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, now);

      wOsc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(ctx.destination);
      wOsc.start(0);

      // 3. High-Speed Drop & Turn Aerodynamic Wind Rush
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const wndFilter = ctx.createBiquadFilter();
      wndFilter.type = 'bandpass';
      wndFilter.frequency.setValueAtTime(520, now);
      wndFilter.Q.setValueAtTime(0.95, now);

      const wndGain = ctx.createGain();
      wndGain.gain.setValueAtTime(0.0001, now);

      windSrc.connect(wndFilter);
      wndFilter.connect(wndGain);
      wndGain.connect(ctx.destination);
      windSrc.start(0, 1.7);

      // 4. Underwater Coral Reef Sub-Aquatic Resonance Pad
      const rOsc = ctx.createOscillator();
      rOsc.type = 'sine';
      rOsc.frequency.setValueAtTime(110, now);

      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.0001, now);

      rOsc.connect(rGain);
      rGain.connect(ctx.destination);
      rOsc.start(0);

      noiseSourceTrack = trackSrc;
      trackRumbleFilter = tFilter;
      trackRumbleGain = tGain;
      wheelHumOsc = wOsc;
      wheelHumGain = wGain;
      noiseSourceWind = windSrc;
      windRushFilter = wndFilter;
      windRushGain = wndGain;
      reefDroneOsc = rOsc;
      reefDroneGain = rGain;
      rideGraphReady = true;
    } catch {
      // Ignore Web Audio graph error
    }
    return ctx;
  }

  function playTone(freq: number, duration: number, delaySec = 0, type: OscillatorType = 'sine', gainPeak = 0.08): void {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playFrequencySweep(
    startFreq: number,
    endFreq: number,
    duration: number,
    delaySec = 0,
    type: OscillatorType = 'sine',
    gainPeak = 0.05
  ): void {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.04, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playTicketConfirmationCue(): void {
    // Rising crystalline sapphire arpeggio (C5 -> E5 -> G5 -> B5 -> C6)
    playTone(523.25, 0.28, 0.0, 'triangle', 0.09);
    playTone(659.25, 0.28, 0.09, 'triangle', 0.09);
    playTone(783.99, 0.32, 0.18, 'triangle', 0.10);
    playTone(987.77, 0.36, 0.27, 'sine', 0.10);
    playTone(1046.5, 0.55, 0.36, 'sine', 0.12);
  }

  function playRestraintClick(): void {
    // Double mechanical latch lock click at T+1.5s
    playTone(185, 0.07, 0.0, 'square', 0.07);
    playTone(260, 0.09, 0.08, 'triangle', 0.08);
    playTone(420, 0.05, 0.14, 'sine', 0.06);
  }

  function playConsoleChime(): void {
    // Warm two-note station dispatch chime at T+2.0s
    playTone(587.33, 0.35, 0.0, 'sine', 0.09);
    playTone(880.0, 0.55, 0.18, 'sine', 0.11);
  }

  function playBrakeReleaseHiss(): void {
    // Low pneumatic release pulse + compressed air hiss at T+4.0s
    ensureRideSoundGraph();
    playTone(110, 0.26, 0.0, 'sawtooth', 0.045);
    playTone(165, 0.22, 0.05, 'triangle', 0.05);
    playFrequencySweep(680, 190, 0.32, 0.02, 'triangle', 0.04);
  }

  function playArrivalChime(): void {
    // Gentle major chord on station return
    playTone(523.25, 0.5, 0.0, 'sine', 0.08);
    playTone(659.25, 0.55, 0.12, 'sine', 0.08);
    playTone(783.99, 0.65, 0.24, 'sine', 0.09);
    playTone(1046.5, 0.85, 0.36, 'triangle', 0.08);
  }

  function processBoardingCues(cues: BoardingCueEvents): void {
    if (cues.restraintLockedJustNow) {
      playRestraintClick();
    }
    if (cues.consoleChimeJustNow) {
      playConsoleChime();
    }
    if (cues.brakeReleaseJustNow) {
      playBrakeReleaseHiss();
    }
    if (cues.rideCompleteJustNow) {
      playArrivalChime();
    }
  }

  function updateRideAudio(
    elapsedTime: number,
    leadU: number,
    speed: number,
    isPlayerRiding: boolean
  ): void {
    if (!isPlayerRiding) {
      lastPlayedZone = 'none';
      if (rideGraphReady && audioCtx && trackRumbleGain && wheelHumGain && windRushGain && reefDroneGain) {
        const now = audioCtx.currentTime;
        trackRumbleGain.gain.setTargetAtTime(0.0001, now, 0.18);
        wheelHumGain.gain.setTargetAtTime(0.0001, now, 0.18);
        windRushGain.gain.setTargetAtTime(0.0001, now, 0.18);
        reefDroneGain.gain.setTargetAtTime(0.0001, now, 0.18);
      }
      return;
    }

    const ctx = ensureRideSoundGraph();
    if (!ctx || !trackRumbleFilter || !trackRumbleGain || !wheelHumOsc || !wheelHumGain || !windRushFilter || !windRushGain || !reefDroneOsc || !reefDroneGain) {
      return;
    }

    const now = ctx.currentTime;
    const normSpeed = THREE.MathUtils.clamp(speed / 24.0, 0.0, 1.0);
    const inUnderwaterReef = leadU >= 0.565 && leadU <= 0.77;

    // 1. Continuous Steel-Track Rolling Rumble & Wheel Roar (scales with speed)
    const rumbleFreq = inUnderwaterReef
      ? 110 + normSpeed * 140
      : 135 + normSpeed * 260;
    const rumbleGainVal = speed > 0.4 ? 0.03 + normSpeed * 0.14 : 0.0001;
    trackRumbleFilter.frequency.setTargetAtTime(rumbleFreq, now, 0.08);
    trackRumbleGain.gain.setTargetAtTime(rumbleGainVal, now, 0.08);

    // 2. Low Rail Harmonic Vibration Hum
    const railFreq = 52 + normSpeed * 95;
    const railGainVal = speed > 0.4 ? 0.012 + normSpeed * 0.045 : 0.0001;
    wheelHumOsc.frequency.setTargetAtTime(railFreq, now, 0.08);
    wheelHumGain.gain.setTargetAtTime(railGainVal, now, 0.08);

    // 3. High-Speed Drop & Banked-Turn Aerodynamic Wind Rush
    const windFactor = THREE.MathUtils.clamp((speed - 5.5) / 18.0, 0.0, 1.0);
    const windFreq = inUnderwaterReef
      ? 280 + windFactor * 240
      : 420 + windFactor * 780;
    const windGainVal = windFactor > 0.02 ? windFactor * windFactor * 0.16 : 0.0001;
    windRushFilter.frequency.setTargetAtTime(windFreq, now, 0.08);
    windRushGain.gain.setTargetAtTime(windGainVal, now, 0.08);

    // 4. Chain-Lift Anti-Rollback Dog Ratchet Clack-Clack (u = 0.09..0.215)
    if (leadU >= 0.09 && leadU <= 0.215 && speed > 1.0) {
      const clickInterval = THREE.MathUtils.clamp(0.95 / Math.max(2.0, speed), 0.12, 0.24);
      if (elapsedTime - lastChainClickTime >= clickInterval) {
        lastChainClickTime = elapsedTime;
        // Authentic dual-transient metallic ratchet clack
        playTone(480, 0.028, 0.0, 'square', 0.032);
        playTone(920, 0.022, 0.012, 'triangle', 0.028);
      }
    }

    // 5. Zone Signature Musical & Environmental Cues along the Track
    if (leadU >= 0.216 && leadU <= 0.255 && lastPlayedZone !== 'summit') {
      lastPlayedZone = 'summit';
      // Summit "I LOVE YOU ❤️" Meadow Crest Euphoric Harp Arpeggio
      playTone(523.25, 0.35, 0.0, 'triangle', 0.065);
      playTone(659.25, 0.38, 0.08, 'triangle', 0.065);
      playTone(783.99, 0.42, 0.16, 'sine', 0.07);
      playTone(1046.5, 0.55, 0.24, 'sine', 0.075);
    } else if (leadU >= 0.33 && leadU <= 0.38 && lastPlayedZone !== 'heart_loop') {
      lastPlayedZone = 'heart_loop';
      // Great Heart Loop Apex Soaring Shimmer
      playFrequencySweep(392.0, 783.99, 0.48, 0.0, 'sine', 0.06);
      playTone(987.77, 0.45, 0.14, 'triangle', 0.065);
      playTone(1174.66, 0.55, 0.26, 'sine', 0.07);
    } else if (leadU >= 0.522 && leadU <= 0.562 && lastPlayedZone !== 'crystal_tunnel') {
      lastPlayedZone = 'crystal_tunnel';
      // Gemstone Crystal Tunnel Crystalline Dive Cascade
      const crystalNotes = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
      for (let i = 0; i < crystalNotes.length; i++) {
        playTone(crystalNotes[i], 0.28, i * 0.065, 'sine', 0.06);
      }
    } else if (inUnderwaterReef && lastPlayedZone !== 'underwater_reef') {
      lastPlayedZone = 'underwater_reef';
      // Plunge into Underwater Coral Reef Glider
      playFrequencySweep(440, 130.81, 0.45, 0.0, 'sine', 0.07);
    }

    // 6. Underwater Coral Reef Sub-Aquatic Resonance & Bubbling Droplets (u = 0.565..0.77)
    if (inUnderwaterReef) {
      reefDroneOsc.frequency.setTargetAtTime(
        130.81 + Math.sin(elapsedTime * 1.8) * 6.0,
        now,
        0.15
      );
      reefDroneGain.gain.setTargetAtTime(0.055, now, 0.15);

      if (elapsedTime - lastReefBubbleTime >= 0.28) {
        lastReefBubbleTime = elapsedTime;
        const bubbleStart = 380 + ((Math.floor(elapsedTime * 17) % 7) * 85);
        playFrequencySweep(bubbleStart, bubbleStart * 1.65, 0.11, 0.0, 'sine', 0.038);
      }
    } else {
      reefDroneGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
  }

  function update(
    _dt: number,
    elapsedTime: number,
    leadU: number,
    speed: number,
    isPlayerRiding: boolean,
    ticketConfirmed: boolean
  ): void {
    // 1. Update continuous rollercoaster ride soundscape & track zone cues
    updateRideAudio(elapsedTime, leadU, speed, isPlayerRiding);

    // 2. Queue Garden Path & Lantern Glow (brightens when ticket is confirmed)
    const targetQueueEmissive = ticketConfirmed
      ? 1.25 + Math.sin(elapsedTime * 3.2) * 0.2
      : 0.75 + Math.sin(elapsedTime * 1.8) * 0.1;
    targets.queueGlowMaterial.emissiveIntensity = targetQueueEmissive;

    // 3. Act 2: Progressive Departure Beacons (LIGHT 1 -> LIGHT 5 along u = 0.04..0.09)
    for (let i = 0; i < targets.departureBeaconCount; i++) {
      const pairIdx = Math.floor(i / 2);
      const beaconU = 0.042 + (pairIdx / Math.max(1, targets.departureBeaconCount / 2 - 1)) * 0.045;
      const distU = leadU - beaconU;
      let pulse = 0.25 + 0.15 * Math.sin(elapsedTime * 2.5 + pairIdx * 0.7);
      if (leadU >= 0.035 && leadU <= 0.11 && distU >= -0.012) {
        pulse = Math.min(1.0, 0.85 + 0.15 * Math.sin(elapsedTime * 8.0));
      }
      _scratchColor.lerpColors(_scratchBaseCyan, _scratchBrightWhiteCyan, pulse);
      targets.departureBeaconsMesh.setColorAt(i, _scratchColor);
    }
    if (targets.departureBeaconsMesh.instanceColor) {
      targets.departureBeaconsMesh.instanceColor.needsUpdate = true;
    }

    // 4. Act 10–11: Castle Flyby Garden Glow (brightens as train sweeps past u = 0.44..0.54)
    const inCastleFlyby = leadU >= 0.42 && leadU <= 0.55;
    targets.castleGardenGlowMaterial.emissiveIntensity = inCastleFlyby
      ? 1.45 + Math.sin(elapsedTime * 5.0) * 0.25
      : 0.85 + Math.sin(elapsedTime * 2.0) * 0.12;

    // 5. Act 12–14: Gemstone Crystal Tunnel Sequential Wave (u = 0.524..0.562)
    // "TRAIN -> 💡1 -> 💡2 -> 💡3 -> 💡4 -> 💡5" ahead of the lead car as it plunges into the ocean reef!
    for (let i = 0; i < targets.crystalTunnelRibCount; i++) {
      const frac = i / Math.max(1, targets.crystalTunnelRibCount - 1);
      const ribU = 0.524 + frac * 0.038;
      // Base cyan-to-lavender gradient along the tunnel
      _scratchColor.lerpColors(_scratchBaseCyan, _scratchBaseLavender, frac);

      // Travelling wave ahead of the train + ambient shimmer
      const aheadDelta = ribU - leadU;
      let waveBoost = 0.15 * (0.5 + 0.5 * Math.sin(elapsedTime * 3.0 - i * 0.55));
      if (aheadDelta >= -0.012 && aheadDelta <= 0.025) {
        const proximity = 1.0 - Math.abs(aheadDelta - 0.006) / 0.018;
        waveBoost = Math.max(waveBoost, Math.max(0, proximity) * 0.95);
      }
      _scratchColor.lerp(_scratchBrightWhiteCyan, THREE.MathUtils.clamp(waveBoost, 0, 1));
      targets.crystalTunnelRibsMesh.setColorAt(i, _scratchColor);
    }
    if (targets.crystalTunnelRibsMesh.instanceColor) {
      targets.crystalTunnelRibsMesh.instanceColor.needsUpdate = true;
    }

    // 6. Act 15: Underwater Coral Reef & Heartline Element Sequential Pulse (u = 0.64..0.75)
    for (let i = 0; i < targets.heartlineBeaconCount; i++) {
      const frac = i / Math.max(1, targets.heartlineBeaconCount - 1);
      const nodeU = 0.64 + frac * 0.11;
      const dist = Math.abs(leadU - nodeU);
      let glow = 0.35 + 0.25 * Math.sin(elapsedTime * 4.0 - i * 0.6);
      if (dist < 0.025) {
        glow = 1.0;
      }
      _scratchColor.lerpColors(_scratchBaseCyan, _scratchBrightCyan, glow);
      targets.heartlineBeaconsMesh.setColorAt(i, _scratchColor);
    }
    if (targets.heartlineBeaconsMesh.instanceColor) {
      targets.heartlineBeaconsMesh.instanceColor.needsUpdate = true;
    }

    // 7. Act 5–7: Summit "I LOVE YOU ❤️" Meadow Ambient Butterflies (gentle orbital flutter)
    for (let i = 0; i < targets.meadowButterflyCount; i++) {
      const seed = i * 1.618;
      const angle = elapsedTime * (0.35 + (i % 5) * 0.06) + seed * 6.28;
      const rx = 5.0 + (i % 7) * 2.4;
      const rz = 3.5 + (i % 4) * 2.1;
      const bx = LOVE_MEADOW_CENTER.x + Math.cos(angle) * rx;
      const bz = LOVE_MEADOW_CENTER.z + Math.sin(angle * 1.2) * rz;
      const by = LOVE_MEADOW_CENTER.y + 1.8 + Math.sin(elapsedTime * 2.6 + seed) * 0.65;

      _scratchPos.set(bx, by, bz);
      _scratchEuler.set(
        Math.sin(elapsedTime * 8.0 + seed) * 0.35,
        -angle + Math.PI / 2,
        Math.cos(elapsedTime * 8.0 + seed) * 0.25
      );
      _scratchQuat.setFromEuler(_scratchEuler);
      const wingScale = 0.85 + 0.25 * Math.sin(elapsedTime * 11.0 + seed);
      _scratchScale.set(wingScale, 1.0, 1.0);
      _scratchMatrix.compose(_scratchPos, _scratchQuat, _scratchScale);
      targets.meadowButterfliesMesh.setMatrixAt(i, _scratchMatrix);
    }
    targets.meadowButterfliesMesh.instanceMatrix.needsUpdate = true;
  }

  function dispose(): void {
    try {
      noiseSourceTrack?.stop();
      noiseSourceWind?.stop();
      wheelHumOsc?.stop();
      reefDroneOsc?.stop();
    } catch {
      // Ignore stop errors
    }
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  }

  return {
    playTicketConfirmationCue,
    processBoardingCues,
    update,
    dispose,
  };
}
