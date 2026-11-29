/**
 * Region-Aware Procedural Background Ambient Sound Controller
 * Synthesizes soft bird chirping and organic wind/foliage rustling effects
 * using the Web Audio API, dynamically adapting to the player's current
 * `regionName` in telemetry.
 */

export interface RegionAmbientProfile {
  id: string;
  soundscapeLabel: string;
  /** Base continuous low-mid wind swell gain (0..1 scale before master volume) */
  windGain: number;
  /** High-mid leaf and grass canopy rustling gain (0..1 scale before master volume) */
  rustleGain: number;
  /** Center cutoff frequency (Hz) for the primary wind filter */
  windBaseCutoffHz: number;
  /** Center cutoff frequency (Hz) for the foliage rustle bandpass filter */
  rustleCenterHz: number;
  /** Gain for procedural bird chirps (0 = no birds, e.g. deep indoor hall) */
  birdGain: number;
  /** Minimum interval in seconds between bird chirp phrases */
  chirpIntervalMinSec: number;
  /** Maximum interval in seconds between bird chirp phrases */
  chirpIntervalMaxSec: number;
  /** Base frequency range [minHz, maxHz] for bird calls in this region */
  birdFreqRangeHz: readonly [number, number];
  /** Bird call character style */
  birdStyle: 'meadow' | 'woodland' | 'waterside' | 'highland' | 'twilight';
}

const REGION_AMBIENT_PROFILES: Record<string, RegionAmbientProfile> = {
  'Central Plaza': {
    id: 'central-plaza',
    soundscapeLabel: 'Plaza Breeze & Garden Finches',
    windGain: 0.24,
    rustleGain: 0.28,
    windBaseCutoffHz: 340,
    rustleCenterHz: 1350,
    birdGain: 0.45,
    chirpIntervalMinSec: 2.2,
    chirpIntervalMaxSec: 5.0,
    birdFreqRangeHz: [2300, 3500],
    birdStyle: 'meadow',
  },
  'Aurora Lake Vista': {
    id: 'aurora-lake',
    soundscapeLabel: 'Lakeside Breeze & Water Swallows',
    windGain: 0.32,
    rustleGain: 0.34,
    windBaseCutoffHz: 390,
    rustleCenterHz: 1480,
    birdGain: 0.48,
    chirpIntervalMinSec: 2.0,
    chirpIntervalMaxSec: 4.8,
    birdFreqRangeHz: [2150, 3400],
    birdStyle: 'waterside',
  },
  'Enchanted Ancient Realm': {
    id: 'ancient-realm',
    soundscapeLabel: 'Highland Winds & Ridge Skylarks',
    windGain: 0.46,
    rustleGain: 0.32,
    windBaseCutoffHz: 460,
    rustleCenterHz: 1220,
    birdGain: 0.34,
    chirpIntervalMinSec: 3.0,
    chirpIntervalMaxSec: 6.5,
    birdFreqRangeHz: [2400, 3700],
    birdStyle: 'highland',
  },
  'Castle Landing Terrace': {
    id: 'castle-terrace',
    soundscapeLabel: 'Cliffside Draft & Distant Skylarks',
    windGain: 0.48,
    rustleGain: 0.26,
    windBaseCutoffHz: 480,
    rustleCenterHz: 1180,
    birdGain: 0.28,
    chirpIntervalMinSec: 3.4,
    chirpIntervalMaxSec: 7.2,
    birdFreqRangeHz: [2350, 3600],
    birdStyle: 'highland',
  },
  'The Great Hall of Harsha': {
    id: 'great-hall',
    soundscapeLabel: 'Soft Atrium Draft & Distant Courtyard Birds',
    windGain: 0.14,
    rustleGain: 0.08,
    windBaseCutoffHz: 240,
    rustleCenterHz: 920,
    birdGain: 0.12,
    chirpIntervalMinSec: 4.8,
    chirpIntervalMaxSec: 9.5,
    birdFreqRangeHz: [2000, 2900],
    birdStyle: 'meadow',
  },
  'Cathedral Library & Restricted Section': {
    id: 'wizarding-library',
    soundscapeLabel: 'Hushed Casement Breeze & Distant Songbirds',
    windGain: 0.12,
    rustleGain: 0.07,
    windBaseCutoffHz: 220,
    rustleCenterHz: 880,
    birdGain: 0.1,
    chirpIntervalMinSec: 5.2,
    chirpIntervalMaxSec: 10.0,
    birdFreqRangeHz: [1950, 2800],
    birdStyle: 'meadow',
  },
  'Potions Apothecary & Patronus Circle': {
    id: 'wizarding-potions',
    soundscapeLabel: 'Sanctuary Draft & Whispering Leaves',
    windGain: 0.13,
    rustleGain: 0.09,
    windBaseCutoffHz: 230,
    rustleCenterHz: 910,
    birdGain: 0.1,
    chirpIntervalMinSec: 5.0,
    chirpIntervalMaxSec: 9.8,
    birdFreqRangeHz: [1950, 2850],
    birdStyle: 'woodland',
  },
  'Enchanted Conservatory & Frog Pond': {
    id: 'wizarding-conservatory',
    soundscapeLabel: 'Botanical Rustle & Greenhouse Songbirds',
    windGain: 0.2,
    rustleGain: 0.42,
    windBaseCutoffHz: 310,
    rustleCenterHz: 1560,
    birdGain: 0.56,
    chirpIntervalMinSec: 1.6,
    chirpIntervalMaxSec: 3.8,
    birdFreqRangeHz: [2250, 3650],
    birdStyle: 'woodland',
  },
  'Enchanted Topiary Garden': {
    id: 'topiary-garden',
    soundscapeLabel: 'Topiary Leaf Rustle & Garden Warblers',
    windGain: 0.26,
    rustleGain: 0.48,
    windBaseCutoffHz: 340,
    rustleCenterHz: 1620,
    birdGain: 0.62,
    chirpIntervalMinSec: 1.4,
    chirpIntervalMaxSec: 3.4,
    birdFreqRangeHz: [2300, 3750],
    birdStyle: 'meadow',
  },
  'Overgrown Garden Edge': {
    id: 'overgrown-garden',
    soundscapeLabel: 'Wild Thicket Rustle & Woodland Thrushes',
    windGain: 0.3,
    rustleGain: 0.52,
    windBaseCutoffHz: 360,
    rustleCenterHz: 1520,
    birdGain: 0.58,
    chirpIntervalMinSec: 1.5,
    chirpIntervalMaxSec: 3.6,
    birdFreqRangeHz: [1950, 3450],
    birdStyle: 'woodland',
  },
  'The Ancient Forest': {
    id: 'ancient-forest',
    soundscapeLabel: 'Deep Canopy Rustling & Forest Songbirds',
    windGain: 0.34,
    rustleGain: 0.58,
    windBaseCutoffHz: 330,
    rustleCenterHz: 1420,
    birdGain: 0.66,
    chirpIntervalMinSec: 1.2,
    chirpIntervalMaxSec: 3.1,
    birdFreqRangeHz: [1850, 3350],
    birdStyle: 'woodland',
  },
  'The Giant Ancient Tree': {
    id: 'giant-ancient-tree',
    soundscapeLabel: 'Ancient Bough Whisper & Sanctuary Robins',
    windGain: 0.32,
    rustleGain: 0.62,
    windBaseCutoffHz: 315,
    rustleCenterHz: 1380,
    birdGain: 0.68,
    chirpIntervalMinSec: 1.2,
    chirpIntervalMaxSec: 2.9,
    birdFreqRangeHz: [1800, 3300],
    birdStyle: 'woodland',
  },
  'The Hidden Northern Forest': {
    id: 'northern-forest',
    soundscapeLabel: 'Sun-Dappled Pines & Northern Songbirds',
    windGain: 0.36,
    rustleGain: 0.56,
    windBaseCutoffHz: 350,
    rustleCenterHz: 1490,
    birdGain: 0.64,
    chirpIntervalMinSec: 1.3,
    chirpIntervalMaxSec: 3.2,
    birdFreqRangeHz: [1950, 3500],
    birdStyle: 'woodland',
  },
  'Mirror Lake Cove': {
    id: 'mirror-lake-cove',
    soundscapeLabel: 'Tranquil Cove Breeze & Water Warblers',
    windGain: 0.26,
    rustleGain: 0.44,
    windBaseCutoffHz: 325,
    rustleCenterHz: 1460,
    birdGain: 0.58,
    chirpIntervalMinSec: 1.6,
    chirpIntervalMaxSec: 3.7,
    birdFreqRangeHz: [2050, 3450],
    birdStyle: 'waterside',
  },
  'The Hidden Spring': {
    id: 'hidden-spring',
    soundscapeLabel: 'Hollow Whisper & Springtime Nightingales',
    windGain: 0.22,
    rustleGain: 0.46,
    windBaseCutoffHz: 295,
    rustleCenterHz: 1510,
    birdGain: 0.65,
    chirpIntervalMinSec: 1.3,
    chirpIntervalMaxSec: 3.0,
    birdFreqRangeHz: [2100, 3600],
    birdStyle: 'waterside',
  },
  'The Heartwood Sanctuary': {
    id: 'heartwood-sanctuary',
    soundscapeLabel: 'Sacred Heartwood Leaves & Harmony Birds',
    windGain: 0.28,
    rustleGain: 0.6,
    windBaseCutoffHz: 310,
    rustleCenterHz: 1440,
    birdGain: 0.7,
    chirpIntervalMinSec: 1.1,
    chirpIntervalMaxSec: 2.8,
    birdFreqRangeHz: [1900, 3550],
    birdStyle: 'woodland',
  },
  'Playful Brick District': {
    id: 'brick-valley',
    soundscapeLabel: 'Valley Breeze & Cheerful Meadow Sparrows',
    windGain: 0.28,
    rustleGain: 0.3,
    windBaseCutoffHz: 360,
    rustleCenterHz: 1380,
    birdGain: 0.46,
    chirpIntervalMinSec: 2.0,
    chirpIntervalMaxSec: 4.5,
    birdFreqRangeHz: [2400, 3680],
    birdStyle: 'meadow',
  },
  'Heartline — The Sky of Our Dreams': {
    id: 'heartline-precinct',
    soundscapeLabel: 'Lagoon Skywalk Breeze & Botanical Finches',
    windGain: 0.42,
    rustleGain: 0.38,
    windBaseCutoffHz: 430,
    rustleCenterHz: 1480,
    birdGain: 0.48,
    chirpIntervalMinSec: 2.0,
    chirpIntervalMaxSec: 4.4,
    birdFreqRangeHz: [2350, 3650],
    birdStyle: 'highland',
  },
  'Pastel Dreamscape': {
    id: 'pastel-dreamscape',
    soundscapeLabel: 'Rose Boulevard Breeze & Couture Garden Birds',
    windGain: 0.25,
    rustleGain: 0.36,
    windBaseCutoffHz: 335,
    rustleCenterHz: 1520,
    birdGain: 0.52,
    chirpIntervalMinSec: 1.8,
    chirpIntervalMaxSec: 4.0,
    birdFreqRangeHz: [2350, 3700],
    birdStyle: 'meadow',
  },
  'Pastel Dream Castle': {
    id: 'pastel-dream-castle',
    soundscapeLabel: 'Palace Garden Breeze & Rose Finches',
    windGain: 0.22,
    rustleGain: 0.38,
    windBaseCutoffHz: 320,
    rustleCenterHz: 1540,
    birdGain: 0.5,
    chirpIntervalMinSec: 1.9,
    chirpIntervalMaxSec: 4.2,
    birdFreqRangeHz: [2300, 3650],
    birdStyle: 'meadow',
  },
  'Romantic Midway': {
    id: 'romantic-midway',
    soundscapeLabel: 'Boardwalk Coastal Breeze & Shore Birds',
    windGain: 0.34,
    rustleGain: 0.3,
    windBaseCutoffHz: 390,
    rustleCenterHz: 1340,
    birdGain: 0.42,
    chirpIntervalMinSec: 2.3,
    chirpIntervalMaxSec: 5.2,
    birdFreqRangeHz: [2100, 3350],
    birdStyle: 'waterside',
  },
  'The Special Gate Threshold': {
    id: 'special-gate',
    soundscapeLabel: 'Southern Cape Wind & Twilight Songbirds',
    windGain: 0.4,
    rustleGain: 0.36,
    windBaseCutoffHz: 410,
    rustleCenterHz: 1390,
    birdGain: 0.44,
    chirpIntervalMinSec: 2.2,
    chirpIntervalMaxSec: 4.9,
    birdFreqRangeHz: [2050, 3300],
    birdStyle: 'twilight',
  },
  'Golden Shoreline': {
    id: 'golden-shoreline',
    soundscapeLabel: 'Coastal Wind & Shoreline Swallows',
    windGain: 0.44,
    rustleGain: 0.32,
    windBaseCutoffHz: 440,
    rustleCenterHz: 1320,
    birdGain: 0.42,
    chirpIntervalMinSec: 2.4,
    chirpIntervalMaxSec: 5.4,
    birdFreqRangeHz: [2000, 3250],
    birdStyle: 'waterside',
  },
  'Emerald Foothills': {
    id: 'emerald-foothills',
    soundscapeLabel: 'Foothill Grass Rustle & Meadow Songbirds',
    windGain: 0.34,
    rustleGain: 0.48,
    windBaseCutoffHz: 370,
    rustleCenterHz: 1480,
    birdGain: 0.58,
    chirpIntervalMinSec: 1.6,
    chirpIntervalMaxSec: 3.6,
    birdFreqRangeHz: [2150, 3550],
    birdStyle: 'meadow',
  },
  'Stargazing Deck': {
    id: 'stargazing-deck',
    soundscapeLabel: 'Moonlit Sanctuary Breeze & Twilight Nightingales',
    windGain: 0.24,
    rustleGain: 0.36,
    windBaseCutoffHz: 310,
    rustleCenterHz: 1420,
    birdGain: 0.42,
    chirpIntervalMinSec: 2.4,
    chirpIntervalMaxSec: 5.2,
    birdFreqRangeHz: [1950, 3250],
    birdStyle: 'twilight',
  },
  'Proposal Garden': {
    id: 'proposal-garden',
    soundscapeLabel: 'Blossom Meadow Rustle & Starlight Nightingales',
    windGain: 0.22,
    rustleGain: 0.45,
    windBaseCutoffHz: 295,
    rustleCenterHz: 1520,
    birdGain: 0.5,
    chirpIntervalMinSec: 2.0,
    chirpIntervalMaxSec: 4.4,
    birdFreqRangeHz: [2050, 3400],
    birdStyle: 'twilight',
  },
};

const DEFAULT_AMBIENT_PROFILE: RegionAmbientProfile =
  REGION_AMBIENT_PROFILES['Emerald Foothills'];

export function resolveRegionAmbientProfile(
  regionName: string,
): RegionAmbientProfile {
  const trimmed = (regionName || '').trim();
  if (REGION_AMBIENT_PROFILES[trimmed]) {
    return REGION_AMBIENT_PROFILES[trimmed];
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('forest') ||
    lower.includes('tree') ||
    lower.includes('heartwood')
  ) {
    return REGION_AMBIENT_PROFILES['The Ancient Forest'];
  }
  if (
    lower.includes('garden') ||
    lower.includes('topiary') ||
    lower.includes('conservatory')
  ) {
    return REGION_AMBIENT_PROFILES['Enchanted Topiary Garden'];
  }
  if (lower.includes('proposal')) {
    return REGION_AMBIENT_PROFILES['Proposal Garden'];
  }
  if (lower.includes('stargazing')) {
    return REGION_AMBIENT_PROFILES['Stargazing Deck'];
  }
  if (
    lower.includes('lake') ||
    lower.includes('spring') ||
    lower.includes('cove') ||
    lower.includes('shore')
  ) {
    return REGION_AMBIENT_PROFILES['Aurora Lake Vista'];
  }
  if (lower.includes('heartline') || lower.includes('coaster')) {
    return REGION_AMBIENT_PROFILES['Heartline — The Sky of Our Dreams'];
  }
  if (lower.includes('castle') || lower.includes('dreamscape')) {
    return REGION_AMBIENT_PROFILES['Pastel Dream Castle'];
  }
  if (lower.includes('midway') || lower.includes('carnival')) {
    return REGION_AMBIENT_PROFILES['Romantic Midway'];
  }
  if (
    lower.includes('library') ||
    lower.includes('potions') ||
    lower.includes('great hall')
  ) {
    return REGION_AMBIENT_PROFILES['The Great Hall of Harsha'];
  }
  if (lower.includes('realm') || lower.includes('terrace')) {
    return REGION_AMBIENT_PROFILES['Enchanted Ancient Realm'];
  }

  return DEFAULT_AMBIENT_PROFILE;
}

export class AmbientSoundController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGainNode: GainNode | null = null;
  private rustleFilter: BiquadFilterNode | null = null;
  private rustleGainNode: GainNode | null = null;
  private noiseSourceWind: AudioBufferSourceNode | null = null;
  private noiseSourceRustle: AudioBufferSourceNode | null = null;

  private currentRegionName = 'Central Plaza';
  private currentProfile: RegionAmbientProfile =
    REGION_AMBIENT_PROFILES['Central Plaza'];
  private isMutedState = false;
  private isSceneActive = true;
  private isFlyingState = false;
  private currentSpeed = 0;

  private timerId: number | null = null;
  private nextChirpTimeSec = 0;
  private elapsedSec = 0;
  private isDisposed = false;

  private readonly unlockHandler: () => void;

  constructor() {
    this.unlockHandler = () => {
      if (this.isDisposed) return;
      this.ensureAudioGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.unlockHandler, {
        passive: true,
      });
      window.addEventListener('keydown', this.unlockHandler, {
        passive: true,
      });
      window.addEventListener('touchstart', this.unlockHandler, {
        passive: true,
      });

      // Periodic 120ms modulation & bird-call scheduler loop
      this.timerId = window.setInterval(() => {
        this.tick(0.12);
      }, 120);
    }
  }

  private createPinkNoiseBuffer(
    ctx: AudioContext,
    durationSec: number,
  ): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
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
        output[i] =
          (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  private ensureAudioGraph(): AudioContext | null {
    if (this.isDisposed || typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.setValueAtTime(
        this.isMutedState || !this.isSceneActive ? 0.0001 : 0.14,
        ctx.currentTime,
      );
      master.connect(ctx.destination);
      this.masterGain = master;

      const pinkBuffer = this.createPinkNoiseBuffer(ctx, 6.0);

      // 1. Continuous Soft Wind Swell Generator
      const windSource = ctx.createBufferSource();
      windSource.buffer = pinkBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.setValueAtTime(
        this.currentProfile.windBaseCutoffHz,
        ctx.currentTime,
      );
      windFilter.Q.setValueAtTime(1.15, ctx.currentTime);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(
        this.currentProfile.windGain,
        ctx.currentTime,
      );

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start(0);

      this.noiseSourceWind = windSource;
      this.windFilter = windFilter;
      this.windGainNode = windGain;

      // 2. Foliage & Leaf Canopy Rustling Generator
      const rustleSource = ctx.createBufferSource();
      rustleSource.buffer = pinkBuffer;
      rustleSource.loop = true;

      const rustleFilter = ctx.createBiquadFilter();
      rustleFilter.type = 'bandpass';
      rustleFilter.frequency.setValueAtTime(
        this.currentProfile.rustleCenterHz,
        ctx.currentTime,
      );
      rustleFilter.Q.setValueAtTime(1.8, ctx.currentTime);

      const rustleGain = ctx.createGain();
      rustleGain.gain.setValueAtTime(
        this.currentProfile.rustleGain * 0.45,
        ctx.currentTime,
      );

      rustleSource.connect(rustleFilter);
      rustleFilter.connect(rustleGain);
      rustleGain.connect(master);
      rustleSource.start(0, 2.7); // offset phase from wind loop

      this.noiseSourceRustle = rustleSource;
      this.rustleFilter = rustleFilter;
      this.rustleGainNode = rustleGain;

      this.nextChirpTimeSec =
        this.elapsedSec +
        this.randomRange(
          this.currentProfile.chirpIntervalMinSec,
          this.currentProfile.chirpIntervalMaxSec,
        );

      return ctx;
    } catch {
      return null;
    }
  }

  private randomRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  /**
   * Updates the active region and optional player movement state.
   */
  public setRegion(
    regionName: string,
    options?: {
      isFlying?: boolean;
      speed?: number;
      active?: boolean;
    },
  ): void {
    if (options?.isFlying !== undefined) {
      this.isFlyingState = options.isFlying;
    }
    if (options?.speed !== undefined) {
      this.currentSpeed = options.speed;
    }
    if (options?.active !== undefined && options.active !== this.isSceneActive) {
      this.isSceneActive = options.active;
      this.updateMasterGainTarget();
    }

    if (regionName && regionName !== this.currentRegionName) {
      this.currentRegionName = regionName;
      this.currentProfile = resolveRegionAmbientProfile(regionName);

      // Reschedule next bird chirp promptly when entering a lush bird region
      const maxWait = this.currentProfile.chirpIntervalMaxSec;
      if (this.nextChirpTimeSec - this.elapsedSec > maxWait) {
        this.nextChirpTimeSec =
          this.elapsedSec +
          this.randomRange(0.6, this.currentProfile.chirpIntervalMinSec);
      }
    }
  }

  private updateMasterGainTarget(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target =
      this.isMutedState || !this.isSceneActive ? 0.0001 : 0.14;
    this.masterGain.gain.setTargetAtTime(target, now, 0.35);
  }

  public setMuted(muted: boolean): void {
    this.isMutedState = muted;
    this.updateMasterGainTarget();
  }

  public isMuted(): boolean {
    return this.isMutedState;
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.isMutedState);
    if (!this.isMutedState) {
      this.ensureAudioGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    return this.isMutedState;
  }

  public getCurrentProfile(): RegionAmbientProfile {
    return this.currentProfile;
  }

  private tick(dt: number): void {
    if (this.isDisposed) return;
    this.elapsedSec += dt;

    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.isMutedState || !this.isSceneActive) return;

    const now = this.ctx.currentTime;
    const profile = this.currentProfile;

    // 1. Organic dual-sine LFO modulation for wind swell & leaf canopy rustling
    const gustWaveA = Math.sin(this.elapsedSec * 0.42);
    const gustWaveB = Math.sin(this.elapsedSec * 1.13 + 1.4);
    const gustEnvelope = 0.5 + 0.32 * gustWaveA + 0.18 * gustWaveB; // ~0.0 .. 1.0

    // Add subtle aerodynamic rush when flying on the broom or sprinting
    const speedFactor = Math.min(1.0, this.currentSpeed / 22.0);
    const flightWindBoost = this.isFlyingState
      ? 0.25 + speedFactor * 0.35
      : speedFactor * 0.12;

    if (this.windFilter && this.windGainNode) {
      const targetWindCutoff =
        profile.windBaseCutoffHz * (0.82 + gustEnvelope * 0.48) +
        flightWindBoost * 360;
      const targetWindGain =
        profile.windGain * (0.75 + gustEnvelope * 0.45) +
        flightWindBoost * 0.32;

      this.windFilter.frequency.setTargetAtTime(targetWindCutoff, now, 0.18);
      this.windGainNode.gain.setTargetAtTime(targetWindGain, now, 0.18);
    }

    if (this.rustleFilter && this.rustleGainNode) {
      const rustlePulse =
        0.5 +
        0.35 * Math.sin(this.elapsedSec * 0.78 + 0.7) +
        0.15 * Math.cos(this.elapsedSec * 1.95);
      const targetRustleFreq =
        profile.rustleCenterHz * (0.88 + rustlePulse * 0.28);
      const targetRustleGain =
        profile.rustleGain * 0.42 * (0.65 + rustlePulse * 0.65);

      this.rustleFilter.frequency.setTargetAtTime(targetRustleFreq, now, 0.15);
      this.rustleGainNode.gain.setTargetAtTime(targetRustleGain, now, 0.15);
    }

    // 2. Schedule soft procedural bird chirps according to the region's profile
    if (this.elapsedSec >= this.nextChirpTimeSec) {
      const intervalMin = profile.chirpIntervalMinSec;
      const intervalMax = profile.chirpIntervalMaxSec;
      this.nextChirpTimeSec =
        this.elapsedSec + this.randomRange(intervalMin, intervalMax);

      // Slightly reduce bird calls while flying at high speed
      const flightAttenuation = this.isFlyingState ? 0.55 : 1.0;
      if (profile.birdGain * flightAttenuation > 0.04) {
        this.triggerBirdChirpPhrase(profile, flightAttenuation);
      }
    }
  }

  /**
   * Synthesizes a multi-syllable soft bird chirp phrase tailored to the region's birdStyle.
   */
  private triggerBirdChirpPhrase(
    profile: RegionAmbientProfile,
    attenuation: number,
  ): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const [minHz, maxHz] = profile.birdFreqRangeHz;
    const baseFreq = this.randomRange(minHz, maxHz);
    const noteCount =
      profile.birdStyle === 'woodland'
        ? Math.floor(this.randomRange(2, 5))
        : profile.birdStyle === 'meadow'
          ? Math.floor(this.randomRange(2, 4))
          : Math.floor(this.randomRange(1, 3));

    // Stereo position in the canopy (-0.75 left .. +0.75 right)
    const panValue = this.randomRange(-0.75, 0.75);
    const distanceScale = this.randomRange(0.55, 1.0);
    const peakGain =
      profile.birdGain * attenuation * distanceScale * 0.085;

    let cursorOffsetSec = 0;

    for (let i = 0; i < noteCount; i++) {
      const noteDur =
        profile.birdStyle === 'waterside'
          ? this.randomRange(0.11, 0.19)
          : profile.birdStyle === 'twilight'
            ? this.randomRange(0.12, 0.22)
            : this.randomRange(0.065, 0.13);

      const startHz =
        baseFreq * this.randomRange(0.92, 1.12) + i * 65;
      const inflectHz =
        profile.birdStyle === 'waterside'
          ? startHz * this.randomRange(0.84, 1.18)
          : startHz * this.randomRange(1.12, 1.34);
      const endHz =
        profile.birdStyle === 'twilight'
          ? startHz * this.randomRange(0.96, 1.15)
          : startHz * this.randomRange(0.88, 1.08);

      this.scheduleSingleBirdSyllable(
        ctx,
        master,
        cursorOffsetSec,
        noteDur,
        startHz,
        inflectHz,
        endHz,
        peakGain * (i === noteCount - 1 ? 0.85 : 1.0),
        panValue,
      );

      cursorOffsetSec += noteDur + this.randomRange(0.035, 0.095);
    }
  }

  private scheduleSingleBirdSyllable(
    ctx: AudioContext,
    destination: AudioNode,
    delaySec: number,
    durationSec: number,
    startHz: number,
    midHz: number,
    endHz: number,
    peakGain: number,
    panValue: number,
  ): void {
    const startTime = ctx.currentTime + delaySec;
    const midTime = startTime + durationSec * 0.45;
    const endTime = startTime + durationSec;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(400, startHz), startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(400, midHz),
      midTime,
    );
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(400, endHz),
      endTime,
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(
      peakGain,
      startTime + Math.min(0.018, durationSec * 0.28),
    );
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(env);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panValue, startTime);
      env.connect(panner);
      panner.connect(destination);
    } else {
      env.connect(destination);
    }

    osc.start(startTime);
    osc.stop(endTime + 0.015);
  }

  public dispose(): void {
    this.isDisposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
      window.removeEventListener('touchstart', this.unlockHandler);
      if (this.timerId !== null) {
        window.clearInterval(this.timerId);
        this.timerId = null;
      }
    }
    try {
      this.noiseSourceWind?.stop();
      this.noiseSourceRustle?.stop();
      this.ctx?.close().catch(() => {});
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
