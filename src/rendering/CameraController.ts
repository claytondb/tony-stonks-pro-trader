/**
 * Camera Controller
 *
 * In a Tony Hawk game the camera is a gameplay system, not a viewport. It sells speed,
 * keeps the line readable, and tells the player what is about to matter. This file is
 * therefore a small state machine, not a follow-cam:
 *
 *   cruise  — the default line-reading rig. Low and close at speed, tight yaw at walking
 *             pace so the chair is controllable.
 *   air     — pulls BACK and DROPS so the trick reads against the ceiling. Dutch roll is
 *             suppressed here because in the air the chair's yaw rate is a spin trick, not
 *             a turn, and rolling with it just makes the frame tumble.
 *   grind   — swings out to the side and looks further down the line, so the RAIL is the
 *             subject of the shot and the player can see where the grind ends.
 *   manual  — pulls in low and tight. A manual is a balance minigame; the player needs the
 *             chair big in frame and the ground close for the pitch to be legible.
 *   bail    — breaks from the follow rig entirely. See `startBail()`.
 *
 * Every one of those is a `Framing` record; the live framing is a damped blend toward the
 * active state's record, so a state change can never pop and two states can never fight —
 * there is exactly one set of numbers driving the rig at any instant.
 */

import * as THREE from 'three';

/**
 * Frame-rate-independent smoothing factor.
 *
 * Every smoothing term in this file used to be written `lerp(target, k * dt)`, which is
 * only stable while `k * dt < 1`. At 60fps and k=30 that is 0.5 and looks fine — but a
 * single long frame (level load, GC pause, a slower machine, a backgrounded tab) makes
 * `k * dt` exceed 1, and lerp then OVERSHOOTS the target and oscillates. That is what
 * made the camera swing when the chair turned.
 *
 * `1 - exp(-k * dt)` is the exact solution to the same exponential decay. It approaches 1
 * but never reaches or exceeds it, so it cannot overshoot at any frame rate, and the
 * perceived smoothing speed is identical regardless of dt.
 *
 * EVERY smoothing term added to this file from here on must go through this function.
 */
function damp(k: number, dt: number): number {
  return 1 - Math.exp(-k * dt);
}

/** Hermite ease between two edges, clamped. Used to taper speed-driven terms back OUT. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Camera-local forward axis, reused for the dutch-roll quaternion. */
const FORWARD_AXIS = /*@__PURE__*/ new THREE.Vector3(0, 0, 1);
const UP_AXIS = /*@__PURE__*/ new THREE.Vector3(0, 1, 0);

/** Shortest signed angular difference, wrapped to [-pi, pi]. */
function angleDelta(to: number, from: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Which rig is driving the frame. `bail` is an overlay, so it is not in this union. */
type RideState = 'cruise' | 'air' | 'grind' | 'manual';

/**
 * One complete camera framing. Everything the rig needs is in here, so blending states
 * is a single loop over these fields and no two systems can ever pull the same number in
 * two directions at once.
 */
interface Framing {
  /** Boom length behind the chair, metres. */
  dist: number;
  /** Boom height above the chair, metres. */
  height: number;
  /** Boom offset along the chair's right, metres. Breaks the one-point-perspective. */
  lateral: number;
  /** Height of the look-at point above the chair. dist/(height-lookHeight) sets the pitch. */
  lookHeight: number;
  /** Look-at offset along the chair's right. Smaller than `lateral`, so the vanishing
   *  point sits off-centre instead of the whole shot sliding sideways. */
  lookLateral: number;
  /** How far ahead of the chair to aim. Higher = more road, more speed. */
  lookAhead: number;
  /** Damping rate at which the boom's yaw chases the chair's yaw. Higher = tighter. */
  yawFollow: number;
  /** Hard cap on how far the boom may trail the chair, radians. */
  yawLag: number;
  /** How much `yawFollow` is allowed to rise as the boom falls behind. 0 = flat follow. */
  yawCatch: number;
  /** Fraction of the chair's own yaw RATE the boom is carried round by, before the spring
   *  below is applied at all. 0 = pure spring (the boom only ever reacts to a gap that
   *  has already opened); 1 = welded. See the yaw-trail block in update(). */
  yawLead: number;
  /** Damping rate for camera position. */
  posFollow: number;
  /** Degrees added to the speed-derived FOV. */
  fovBias: number;
  /** Multiplier on the dutch roll. */
  rollScale: number;
  /** How strongly the speed shaping below applies in this state. */
  speedShape: number;
}

/**
 * The framing table, set from THPS 1+2 (measured 2026-12-27; THPS-REFERENCE.md): a 54 degree lens that does not
 * change with speed, 2.0 m above the floor and 4.15 m behind, rider dead centre with his head on the horizon, looking
 * down 9 degrees. In the air the camera goes UP with him and tips down some 8 degrees more, so you see where you will
 * land, and it takes about 0.4 s to come back down after the landing. (Ours used to drop and look up, which showed the
 * trick and hid the floor.) It trails a turn by about a third of a second, and leans into it slightly.
 */
const FRAMING: Record<RideState, Framing> = {
  cruise: {
    dist: 4.20, height: 1.55, lateral: 0,
    lookHeight: 0.98, lookLateral: 0, lookAhead: 0.30,
    yawFollow: 3.4, yawLag: 0.75, yawCatch: 0.25, yawLead: 0, posFollow: 24,
    fovBias: 0, rollScale: 1.0, speedShape: 0,
  },
  air: {
    dist: 4.20, height: 2.15, lateral: 0,
    lookHeight: 0.62, lookLateral: 0, lookAhead: 0.30,
    yawFollow: 3.4, yawLag: 0.85, yawCatch: 0, yawLead: 0, posFollow: 20,
    fovBias: 0, rollScale: 0.3, speedShape: 0,
  },
  grind: {
    dist: 4.10, height: 1.65, lateral: 0.30,
    lookHeight: 0.86, lookLateral: 0.10, lookAhead: 0.70,
    yawFollow: 4.0, yawLag: 0.78, yawCatch: 0.4, yawLead: 0, posFollow: 18,
    fovBias: 0, rollScale: 0.7, speedShape: 0,
  },
  manual: {
    dist: 4.10, height: 1.50, lateral: 0,
    lookHeight: 0.90, lookLateral: 0, lookAhead: 0.40,
    yawFollow: 3.6, yawLag: 0.70, yawCatch: 0.25, yawLead: 0, posFollow: 22,
    fovBias: 0, rollScale: 1.0, speedShape: 0,
  },
};

const FRAMING_KEYS: (keyof Framing)[] = [
  'dist', 'height', 'lateral', 'lookHeight', 'lookLateral', 'lookAhead',
  'yawFollow', 'yawLag', 'yawCatch', 'yawLead', 'posFollow', 'fovBias', 'rollScale', 'speedShape',
];

function cloneFraming(f: Framing): Framing {
  return { ...f };
}

/**
 * Smooth, deterministic 1-D noise in [-1, 1].
 *
 * Deliberately NOT Math.random(): per-frame white noise reads as pixel crawl rather than
 * an impact, and — more importantly — the play harness measures flow by stepping the game
 * deterministically, so a camera that draws from the global RNG would perturb every other
 * consumer of it and make the flow benchmark irreproducible. Two incommensurable sines
 * give a shake that is smooth, loops on no audible period, and costs nothing.
 */
function shakeNoise(t: number, seed: number): number {
  return Math.sin(t * 27.3 + seed * 1.7) * 0.62 + Math.sin(t * 41.9 + seed * 4.1) * 0.38;
}

export class CameraController {
  /**
   * Set false to stop the controller writing to the camera at all, leaving an
   * external owner (the screenshot harness, a cutscene) in control of it.
   */
  enabled = true;

  private camera: THREE.PerspectiveCamera;
  private target: THREE.Object3D | null = null;

  // ---- state machine --------------------------------------------------------
  private rideState: RideState = 'cruise';
  private airborne = false;
  private airTimeSec = 0;
  private grinding = false;
  private manualing = false;
  /** The live, blended framing. Nothing downstream reads FRAMING directly. */
  private frame: Framing = cloneFraming(FRAMING.cruise);
  /** How fast the rig moves between framings. Fast enough to feel like a cut motivated
   *  by the trick, slow enough that it is a move and not a jump. */
  private framingBlend = 8;

  /** Baseline boom, kept for setZoom() and for the NaN re-seed. */
  private offset = new THREE.Vector3(0, 1.7, -3.4);
  private zoomScale = 1;

  // ---- yaw trailing ---------------------------------------------------------
  // The boom used to be rotated by the chair's yaw directly, so the camera was welded
  // to the chair and inherited every bit of its angular velocity — turn the chair at
  // 258 deg/s and the entire view rotated at 258 deg/s. THPS cameras TRAIL: the boom
  // lags the board through a turn and catches up on the way out, which is what makes a
  // fast turn readable instead of nauseating.
  //
  // `camYaw` is the boom's own yaw. It damps toward the chair's yaw and is hard-limited
  // to the framing's `yawLag` radians behind it, so it always catches up but never snaps.
  //
  // The lag is then modulated by SPEED as well as by state — and the sign of that
  // modulation is the opposite of what it used to be. The trail used to LOOSEN with speed
  // ("the trail is the drama"): 34 deg of permitted lag at walking pace opening to 43 deg
  // flat out, with the follow rate simultaneously dropping from 8 to 5. That is a camera
  // that gets progressively worse at its job exactly when the player needs it most, and it
  // is the single largest contributor to the "camera swinging around, worst once I build up
  // speed" report. In a shipped THPS the camera gets CALMER as you go faster; the world
  // carries the speed. So the boom now chases HARDER and is permitted LESS trail as speed
  // rises: 34 deg -> 24 deg of lag, 8 -> 10.3 of follow rate.
  private camYaw = 0;
  private hasCamYaw = false;
  private vertYaw = 0;
  private vertWas = false;
  private vertY = 0; private vertFall = 0;
  /** Heading of the way the rider is actually travelling, smoothed. */
  private lineYaw = 0;
  private prevPos = new THREE.Vector3();
  private hasPrevPos = false;

  // ---- FOV ------------------------------------------------------------------
  // A speed-coupled FOV ramp is a lens artefact, not world motion. 58 -> 72 deg was a
  // 14-degree zoom-out that peaked at the same instant as the radial blur, the speed
  // lines, the dutch roll and the shake, and the sum of those was the "too much moving on
  // screen" report. The ramp is kept — a little breathing at the lens is a real cue — but
  // it is now small (5 deg total) and it SATURATES at 12 m/s, below the game's realistic
  // 14 m/s push ceiling, so the last third of the speed range adds no lens motion at all.
  private baseFOV = 54;      // vertical; ~85 deg horizontal at 16:9
  private maxFOV = 68;       // FOV once the (early-saturating) speed ramp is full
  private readonly fovFullSpeed = 20;   // m/s at which the ramp is done
  private currentFOV = 54;
  private targetFOV = 54;
  // Slower than the old 6: with a shallower ramp the risk is no longer lag, it is the FOV
  // pumping visibly every time the speed wobbles. 3.5 makes it a drift, not a breath.
  private fovSmoothSpeed = 3.5;
  /** Everything that touches FOV is summed once, here, and clamped once. */
  private readonly minRenderFOV = 42;
  private readonly maxRenderFOV = 90;

  // ---- dutch roll -----------------------------------------------------------
  // A still frame has to sell velocity on its own. Rolling the camera into turns by
  // a few degrees is the cheapest, most legible speed cue there is.
  private lastSpeed = 0;
  private prevTargetYaw = 0;
  private hasPrevYaw = false;
  private rollCurrent = 0;
  private readonly maxRoll = 0.075;   // ~4.3 degrees
  private readonly rollQuat = new THREE.Quaternion();

  // ---- vert air ---------------------------------------------------------------
  private vertActive = false;
  private vertBlend = 0;
  private wallActive = false;
  private lipActive = false;
  private lipBlend = 0;
  private lipAt = new THREE.Vector3();
  private lipN = new THREE.Vector3();
  private _lipPos = new THREE.Vector3();
  private _lipLook = new THREE.Vector3();
  private wallBlend = 0;
  private wallN = new THREE.Vector3();
  private vertCoping = new THREE.Vector3();
  private vertNormal = new THREE.Vector3(0, 0, 1);
  private _vertPos = new THREE.Vector3();
  private _vertLook = new THREE.Vector3();

  /** Game tells the rig when the rider is in a vert air, where the lip is and which way the room is. */
  /** Lip-trick framing: out in the room, facing the ramp, so the stall on the coping is the shot. */
  setLip(active: boolean, coping?: THREE.Vector3, normal?: THREE.Vector3): void {
    this.lipActive = active;
    if (active && coping && normal) { this.lipAt.copy(coping); this.lipN.copy(normal); }
  }

  /** Wallride framing: swing the lens out from the wall so the rider is not shot from inside it. */
  setWallride(active: boolean, normal?: THREE.Vector3): void {
    this.wallActive = active;
    if (active && normal) this.wallN.copy(normal);
  }

  setVertAir(active: boolean, coping?: THREE.Vector3, normal?: THREE.Vector3): void {
    this.vertActive = active;
    if (active && coping && normal) { this.vertCoping.copy(coping); this.vertNormal.copy(normal); }
  }

  // Current state
  private currentOffset = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();

  // ---- shake ----------------------------------------------------------------
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeTimeRemaining = 0;
  private shakeClock = 0;
  private shakeOffset = new THREE.Vector3();
  /** Seconds since the last ACCEPTED shake, for the refractory window in shake(). */
  private shakeSinceLast = 999;
  private lastShakeAccepted = 0;
  private readonly shakeRefractory = 0.25;

  // ---- boom collision -------------------------------------------------------
  // Nothing may ever put the camera inside geometry. `occlusionProbe` is injected by the
  // game (it wraps the physics world's ray cast) so this file stays free of any physics
  // dependency and degrades to "no collision" in the screenshot harness.
  private occlusionProbe: ((origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null) | null = null;
  /** Fraction of the boom currently permitted, 1 = clear. */
  private boomScale = 1;
  /** Never let the boom collapse entirely; at 0.22 the camera is still outside the chair. */
  private readonly minBoomScale = 0.22;
  /** Keep this much clear of the wall. near is 0.3, so 0.42 never clips the plane. */
  private readonly boomMargin = 0.42;
  /** Pull IN fast (a frame of wall in shot is a bug); ease back OUT slowly (a pop is a bug too). */
  private readonly boomInRate = 26;
  private readonly boomOutRate = 3.2;

  // ---- bail rig -------------------------------------------------------------
  private bailTimer = 0;
  private bailBlend = 0;
  private bailPivot = new THREE.Vector3();
  private bailAngle = 0;
  private bailRadius = 4;
  private bailHeight = 1.3;
  private bailDrift = 0.55;
  private bailElapsed = 0;

  // Mouse orbit state
  private isDragging = false;
  private looking = false;
  /** Right stick up looks down. */
  invertLook = false;
  private orbitAngleX = 0;  // Horizontal orbit (yaw)
  private orbitAngleY = 0;  // Vertical orbit (pitch)
  private targetOrbitX = 0;
  private targetOrbitY = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private orbitSensitivity = 0.003;
  private orbitReturnSpeed = 8;  // Very fast snap back — always behind player
  private maxOrbitY = Math.PI / 6;  // Minimal vertical orbit
  private minOrbitY = -Math.PI / 12;

  // ---- scratch --------------------------------------------------------------
  // update() runs every frame; these exist so it allocates nothing.
  private _desiredOffset = new THREE.Vector3();
  private _desiredPos = new THREE.Vector3();
  private _followPos = new THREE.Vector3();
  private _desiredLookAt = new THREE.Vector3();
  private _followLookAt = new THREE.Vector3();
  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _pivot = new THREE.Vector3();
  private _probeDir = new THREE.Vector3();
  private _probeTo = new THREE.Vector3();
  private _boomVec = new THREE.Vector3();
  private _whiskerRight = new THREE.Vector3();
  private _euler = new THREE.Euler();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.currentOffset.copy(this.offset);
  }

  /**
   * Set up mouse event listeners for orbit control
   */
  setupMouseControls(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 2) {  // Left or right click
        this.isDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    canvas.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    canvas.addEventListener('mouseleave', () => {
      this.isDragging = false;
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;

      const deltaX = e.clientX - this.lastMouseX;
      const deltaY = e.clientY - this.lastMouseY;

      this.targetOrbitX += deltaX * this.orbitSensitivity;
      this.targetOrbitY += deltaY * this.orbitSensitivity;

      // Clamp vertical orbit
      this.targetOrbitY = Math.max(this.minOrbitY, Math.min(this.maxOrbitY, this.targetOrbitY));

      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });

    // Prevent context menu on right click
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Right stick: look round the rider for as long as it is held; it swings back behind him on release. */
  setLook(x: number, y: number): void {
    const on = Math.hypot(x, y) > 0;
    if (!on && !this.looking) return;
    this.looking = on;
    if (!on) return;
    if (this.invertLook) y = -y;
    this.targetOrbitX = -x * 2.2;
    this.targetOrbitY = Math.max(-this.maxOrbitY, Math.min(this.maxOrbitY, -y * this.maxOrbitY));
  }

  /**
   * Reset orbit to default view
   */
  resetOrbit(): void {
    this.targetOrbitX = 0;
    this.targetOrbitY = 0;
  }

  /**
   * Inject the world-occlusion test used by the boom collision whisker.
   *
   * Contract: cast a ray from `origin` along the unit vector `dir` for at most `maxDist`
   * metres and return the distance to the first hit, or null for a clear line. The game
   * wires this to the physics world with the player's own body excluded.
   */
  setOcclusionProbe(
    probe: ((origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null) | null,
  ): void {
    this.occlusionProbe = probe;
  }

  setTarget(target: THREE.Object3D): void {
    this.target = target;

    // Initialize camera position
    if (target) {
      this.currentLookAt.copy(target.position);
      this.camera.position.copy(target.position).add(this.offset);
      // Re-seed the trailing yaw on the next update rather than swinging round from
      // whatever the previous target's heading was.
      this.hasCamYaw = false;
      this.hasPrevYaw = false;
      this.rollCurrent = 0;
      this.boomScale = 1;
      this.bailTimer = 0;
      this.bailBlend = 0;
      this.shakeSinceLast = 999;
      this.lastShakeAccepted = 0;
      this.shakeTimeRemaining = 0;
      this.impactZoomCurrent = 0;
      this.frame = cloneFraming(FRAMING.cruise);
    }
  }

  // ===========================================================================
  // State inputs (called by the game once per frame)
  // ===========================================================================

  /**
   * Air state. Named `setTrickZoom` because that is what the game already calls; it is
   * now the AIR STATE input, and the pull-back it used to apply as a separate zoom
   * multiplier is folded into the `air` framing so the two can never fight.
   * @param isAirborne - Whether player is in the air
   * @param airTime - Time in air. Milliseconds (the game's own unit) or seconds; both work.
   */
  setTrickZoom(isAirborne: boolean, airTime: number = 0): void {
    this.airborne = isAirborne;
    // The game stores airTime in ms. Anything above 5 cannot be seconds of hangtime.
    this.airTimeSec = isAirborne ? (airTime > 5 ? airTime / 1000 : airTime) : 0;
  }

  /** Reset trick zoom to default */
  resetTrickZoom(): void {
    this.airborne = false;
    this.airTimeSec = 0;
  }

  /** Manual/nose-manual state: pulls the rig in low and tight. */
  setManualing(isManualing: boolean): void {
    this.manualing = isManualing;
  }

  /**
   * Update FOV based on player speed
   * Creates a sense of velocity - wider FOV when moving fast
   * @param speed - Current player speed (0 to maxSpeed)
   * @param maxSpeed - Speed at which FOV reaches maximum (e.g., 18)
   */
  updateFOVFromSpeed(speed: number, maxSpeed: number = 18): void {
    this.lastSpeed = speed;
    this.speedRatio = Math.min(Math.max(speed / maxSpeed, 0), 1);

    // LINEAR to `fovFullSpeed`, then flat. It used to be `speedRatio ^ 1.35` against an
    // 18 m/s ceiling the chair cannot actually reach, so the lens was still widening
    // through the entire usable speed range and every carve at pace came with a zoom.
    // Saturating early means the top of the speed range — where the player is being asked
    // to read a line through furniture — is rendered at ONE constant focal length.
    const fovRatio = Math.min(Math.max(speed / this.fovFullSpeed, 0), 1);

    // Interpolate between base and max FOV
    this.targetFOV = this.baseFOV + (this.maxFOV - this.baseFOV) * fovRatio;
  }

  /** He is being thrown about and has not turned: keep looking the way he was going. */
  holdLine = false;
  /** 0..1 speed, shared by the FOV ramp, the framing shaping and the speed rumble. */
  private speedRatio = 0;

  /** Reset FOV to default (for menus, pauses, etc.) */
  resetFOV(): void {
    this.targetFOV = this.baseFOV;
  }

  /**
   * Zoom in/out
   */
  setZoom(zoom: number): void {
    // Scaled from the same framing baseline as the cruise record, not from the old
    // 4.2/2.2 pair, or calling setZoom(1) would silently undo the whole composition fix.
    this.zoomScale = zoom;
    this.offset.z = -FRAMING.cruise.dist * zoom;
    this.offset.y = FRAMING.cruise.height * zoom;
  }

  // ===========================================================================
  // The main update
  // ===========================================================================

  update(dt: number): void {
    if (!this.enabled) return;
    if (!this.target) return;
    // A pathological frame (tab restore, breakpoint) should not be integrated literally.
    // damp() is stable at any dt, but the bail clock and the shake are not interesting
    // when advanced by a whole second.
    if (!(dt > 0)) return;
    if (dt > 0.25) dt = 0.25;

    // Smoothly return orbit to default when not dragging.
    // This was `*= (1 - orbitReturnSpeed * dt)`, which goes NEGATIVE once dt exceeds
    // 1/orbitReturnSpeed (0.125s here) — flipping the sign of the orbit angle every
    // frame and turning the return-to-centre into an oscillator. Exponential decay
    // cannot change sign.
    if (!this.isDragging && !this.looking) {
      const keep = Math.exp(-this.orbitReturnSpeed * dt);
      this.targetOrbitX *= keep;
      this.targetOrbitY *= keep;
    }

    // Smooth orbit angle transitions
    const orbitK = damp(5, dt);
    this.orbitAngleX += (this.targetOrbitX - this.orbitAngleX) * orbitK;
    this.orbitAngleY += (this.targetOrbitY - this.orbitAngleY) * orbitK;

    // ---- 1. resolve the ride state and blend the framing ---------------------
    this.rideState = this.grinding ? 'grind'
      : this.airborne ? 'air'
      : this.manualing ? 'manual'
      : 'cruise';

    const want = FRAMING[this.rideState];
    // Leaving the air is a landing: snap back a little harder than a normal blend so the
    // rig is home by the time the player is looking for the next feature.
    const blendK = this.framingBlend * (this.rideState === 'air' ? 0.85 : 1.15);
    const fk = damp(blendK, dt);
    for (const key of FRAMING_KEYS) {
      this.frame[key] += (want[key] - this.frame[key]) * fk;
    }

    // Deeper air = further back. Hangtime is the reward, so let the shot open up with it.
    const airDepth = this.airborne ? Math.min(this.airTimeSec / 0.55, 1) : 0;
    const airPull = airDepth * airDepth * 0.35;

    // ---- 2. speed shaping ----------------------------------------------------
    // "Low and close at speed." The camera drops and tucks in, and the aim point runs
    // further ahead, so the frame fills with oncoming floor instead of trailing chair.
    // The look-at drops with the camera so the pitch stays near 15 deg and the ceiling
    // never takes the frame back.
    //
    // Both of those terms used to be twice this size, and both spend from the same budget
    // as everything else: dropping the camera 0.30 m raises the horizon and speeds up the
    // ground flow across the whole frame, and running the aim point a full metre ahead
    // slides the chair down toward the bottom edge just as the player needs to judge where
    // it is. The drop is halved, and `lookAhead` is both halved AND capped at sr = 0.72
    // (13 m/s) so it stops growing across the part of the range the player actually
    // spends time in — one composition to learn, not a continuously sliding one.
    const sr = this.speedRatio;
    const shape = this.frame.speedShape;
    const dist = (this.frame.dist + airPull - 0.25 * sr * shape) * this.zoomScale;
    const height = (this.frame.height - 0.24 * sr * shape) * this.zoomScale;
    const lookHeight = this.frame.lookHeight - 0.12 * sr * shape;
    const lookAhead = this.frame.lookAhead + 0.55 * Math.min(sr, 0.72) * shape;

    // ---- 3. yaw trail --------------------------------------------------------
    // Tighter and shorter-trailing the FASTER you go — see the `camYaw` note above. This
    // is the deliberate inversion of the old curve, and it is the fix for "the camera
    // swings around, worst once I build up speed".
    const yawFollow = this.frame.yawFollow * (1 + 0.35 * sr);
    const yawLag = this.frame.yawLag * (1 - 0.35 * sr);

    // Behind the LINE, not behind the rider: in the air he spins and the shot must not, and after landing a 180 he is
    // still swivelling round to face the way he is already going.
    const p = this.target.position, riderYaw = this._euler.setFromQuaternion(this.target.quaternion, 'YXZ').y;
    if (this.hasPrevPos) {
      const vx = (p.x - this.prevPos.x) / dt, vz = (p.z - this.prevPos.z) / dt, v = Math.hypot(vx, vz);
      if (this.holdLine) { /* thrown sideways: the shot keeps its nerve */ } else if (v > 2 && v < 40) this.lineYaw += angleDelta(Math.atan2(vx, vz), this.lineYaw) * damp(20, dt); else if (v <= 2) this.lineYaw = riderYaw;
    } else this.lineYaw = riderYaw;
    this.prevPos.copy(p); this.hasPrevPos = true;
    const offLine = Math.abs(angleDelta(riderYaw, this.lineYaw));
    const targetRotationY = (this.airborne && !this.vertActive) || offLine > 0.9 ? this.lineYaw : riderYaw;

    if (!this.hasCamYaw) {
      this.camYaw = targetRotationY;
      this.hasCamYaw = true;
    }

    // The chair's angular velocity, measured once per frame and used twice: to lead the
    // trail (immediately below) and to drive the dutch roll (step 10).
    const chairYawRate = this.hasPrevYaw
      ? angleDelta(targetRotationY, this.prevTargetYaw) / dt : 0;
    this.prevTargetYaw = targetRotationY;
    this.hasPrevYaw = true;

    // LEAD, then spring. A pure spring can only react to a gap that has ALREADY opened, so
    // the boom's motion is a smeared, delayed copy of the chair's: a quick flick of the
    // stick was over before the camera had built up any rate at all, and then the camera
    // swung through the correction after the fact — the swing that reads as a whip is the
    // one that arrives when the input is already finished. Measured: a 6-frame flick turned
    // the chair 10.4 deg and the boom followed only 3.1 of them while it was happening —
    // and then took another 18 frames to deliver the rest, still turning at 1 rad/s a
    // quarter of a second after the stick was back at centre.
    //
    // Carrying the boom round by a FRACTION of the chair's own yaw rate first makes the
    // trail a designed offset rather than an accumulating delay: the camera starts moving
    // on the same frame the chair does (the turn reads), it holds a near-constant angle
    // behind through the carve (the line stays legible), and the instant the chair stops
    // rotating the lead term is zero, so all that is left is the residual gap easing
    // closed instead of a long tail of swing. `yawLead` is per-state and is 0 in the air,
    // where the chair's yaw is a spin trick and the frame is SUPPOSED to sweep past.
    //
    // It cannot overshoot: the term is bounded by the chair's own movement this frame
    // (yawLead <= 1), and the `yawLag` clamp below bounds the result from both sides.
    this.camYaw += this.frame.yawLead * chairYawRate * dt;

    // PROGRESSIVE catch-up. A flat follow rate has to be either loose (a hard carve leaves
    // the boom pointing at nothing and the player loses the line) or tight (every small
    // correction is welded to the lens and the trail stops being drama). Now the rate rises
    // with how far behind the boom actually is, measured against this framing's own lag
    // budget: a nudge trails freely, a full carve is chased down. The chair reaches its
    // steering rate in ~5 frames now, so without this the trail would sit permanently at
    // the `yawLag` clamp and the clamp — a hard limit, not a spring — is what reads as a
    // snap. Still `1 - exp(-k*dt)`; the rate is what changes, never the form.
    const behind = Math.abs(angleDelta(targetRotationY, this.camYaw));
    const catchUp = yawFollow
      * (1 + this.frame.yawCatch * Math.min(1, behind / Math.max(0.05, yawLag)));
    this.camYaw += angleDelta(targetRotationY, this.camYaw) * damp(catchUp, dt);
    const lag = angleDelta(targetRotationY, this.camYaw);
    if (lag > yawLag) this.camYaw = targetRotationY - yawLag;
    else if (lag < -yawLag) this.camYaw = targetRotationY + yawLag;

    // ---- 4. build the boom ---------------------------------------------------
    this._desiredOffset.set(this.frame.lateral, height, -dist);
    this._desiredOffset.applyAxisAngle(UP_AXIS, this.camYaw);
    this._desiredOffset.applyAxisAngle(UP_AXIS, this.orbitAngleX);

    // Grind swing: rotate the boom around to put the rail line across the frame.
    this.updateGrindCamera(dt);
    if (Math.abs(this.grindCameraAngle) > 0.001) {
      this._desiredOffset.applyAxisAngle(UP_AXIS, this.grindCameraAngle);
    }

    // Vertical orbit (pitch) — rotate around the horizontal axis perpendicular to offset
    if (Math.abs(this.orbitAngleY) > 0.0005) {
      this._right.set(-this._desiredOffset.z, 0, this._desiredOffset.x).normalize();
      this._desiredOffset.applyAxisAngle(this._right, this.orbitAngleY);
    }

    // Smooth offset transition (the boom's own swing, separate from the chase)
    this.currentOffset.lerp(this._desiredOffset, damp(14, dt));

    // ---- 5. boom collision ---------------------------------------------------
    // Applied AFTER the boom smoothing and BEFORE the position chase, so a pull-in is a
    // change to the boom's LENGTH rather than a fight with the follow spring.
    //
    // The pivot is a point inside the rider, at roughly the height the lens is aimed at.
    // Casting from the chair's origin instead would start the ray in the floor.
    this._pivot.copy(this.target.position);
    this._pivot.y += lookHeight + 0.30;
    // The real boom is pivot -> (chair + offset), which is not `currentOffset` itself:
    // the pivot is raised above the chair, so the vertical component differs.
    this._boomVec.copy(this.target.position).add(this.currentOffset).sub(this._pivot);
    this.applyBoomCollision(dt);
    this.stepClear(dt);

    // Sliding the lens down the boom toward the pivot is what a pull-in IS.
    this._followPos.copy(this._pivot).addScaledVector(this._boomVec, this.boomScale).addScaledVector(this._whiskerRight, this.aside);

    // ---- 6. look-at ----------------------------------------------------------
    this._forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    this._right.set(this._forward.z, 0, -this._forward.x);
    this._followLookAt.copy(this.target.position)
      .addScaledVector(UP_AXIS, lookHeight)
      .addScaledVector(this._right, this.frame.lookLateral)
      .addScaledVector(this._forward, lookAhead);

    // ---- 7. the bail overlay -------------------------------------------------
    let posFollow = this.updateBail(dt);

    // ---- 7b. vert air: over the top of him -------------------------------------
    // Owner: "the camera should flip around to view them from the top of the ramp while they are in the air." That is
    // THPS exactly, and filming it showed how: the camera never leaves him. It climbs until it looks almost straight
    // down, turns with him as he turns round, and tips back up behind him on the way out, always the same distance
    // off, so he stays the same size in the middle of the frame the whole way through.
    this.vertBlend += ((this.vertActive ? 1 : 0) - this.vertBlend) * damp(this.vertActive ? 7.0 : 3.2, dt);
    if (this.vertBlend > 0.002) {
      const n = this.vertNormal, t = this.target.position, b = this.vertBlend * this.vertBlend * (3 - 2 * this.vertBlend);
      if (!this.vertWas) { this.vertYaw = this.camYaw; this.vertWas = true; this.vertY = t.y; this.vertFall = 0; }
      // Falling: the lens starts for the way out early, so the room is in the picture before the wheels are down.
      this.vertFall += (Math.min(1, Math.max(0, (this.vertY - t.y) / Math.max(dt, 1e-3) / 5)) - this.vertFall) * damp(5, dt); this.vertY = t.y;
      // Turn with him, but not all the way: past about a right angle the lens would be backing into the building. It
      // stops at the side of the wall, looking along the ramp and down at where he will land, and the ordinary chase
      // picks him up from there. Short hops are watched from half way up, big airs from higher.
      const out = Math.atan2(n.x, n.z), side = angleDelta(this.vertYaw, out), LIMIT = 1.05 - 0.5 * this.vertFall;
      let turn = angleDelta(riderYaw, out);
      if (Math.abs(turn) < LIMIT) turn = LIMIT * (Math.sign(Math.abs(side) > 0.2 ? side : turn) || 1);
      this.vertYaw += angleDelta(out + turn, this.vertYaw) * damp(6.5, dt);
      const high = Math.min(1, Math.max(0, t.y - this.vertCoping.y - 0.5) / 2.5);
      const D = 4.45 * this.zoomScale, steep = 0.80 + 0.26 * high - 0.24 * this.vertFall, back = D * Math.cos(steep);
      this._vertPos.set(t.x - Math.sin(this.vertYaw) * back, t.y + D * Math.sin(steep), t.z - Math.cos(this.vertYaw) * back);
      // The building is right behind the coping: slide the lens out of it, into the room.
      const gap = (this._vertPos.x - this.vertCoping.x) * n.x + (this._vertPos.z - this.vertCoping.z) * n.z;
      if (gap < 0.1) this._vertPos.addScaledVector(n, 0.1 - gap);
      this._vertLook.copy(t).addScaledVector(n, 0.75 + 1.1 * this.vertFall); this._vertLook.y -= 0.35;      // room on the side he is coming down
      this._desiredPos.lerp(this._vertPos, b);
      this._desiredLookAt.lerp(this._vertLook, b);
      posFollow = Math.max(posFollow, 16 * b);
      this.camYaw += angleDelta(this.vertYaw, this.camYaw) * damp(9, dt) * b;
    } else this.vertWas = false;

    // ---- 7c. wallride: the chase boom sits almost in the wall; step it out into the room.
    this.wallBlend += ((this.wallActive ? 1 : 0) - this.wallBlend) * damp(this.wallActive ? 7.0 : 3.0, dt);
    if (this.wallBlend > 0.002) {
      const b = this.wallBlend * this.wallBlend * (3 - 2 * this.wallBlend);
      this._desiredPos.addScaledVector(this.wallN, 1.8 * b);
      this._desiredPos.y += 0.5 * b;
    }

    // ---- 7d. lip trick: stand in the room and look at the ramp.
    this.lipBlend += ((this.lipActive ? 1 : 0) - this.lipBlend) * damp(this.lipActive ? 5.0 : 3.0, dt);
    if (this.lipBlend > 0.002) {
      const n = this.lipN;
      this._lipPos.copy(this.lipAt).addScaledVector(n, 4.6);
      this._lipPos.x += -n.z * 1.4; this._lipPos.z += n.x * 1.4;
      this._lipPos.y = this.lipAt.y + 0.6;
      this._lipLook.copy(this.target.position); this._lipLook.y -= 0.3;
      const b = this.lipBlend * this.lipBlend * (3 - 2 * this.lipBlend);
      this._desiredPos.lerp(this._lipPos, b);
      this._desiredLookAt.lerp(this._lipLook, b);
      posFollow = Math.max(posFollow, 8);
    }

    // ---- 7e. never lose him: over whatever stands in the way -------------------
    // The boom is measured from above his head, so a waist-high partition with him lying behind it counted as clear.
    // Look for his middle instead, and go up until it can be seen: straight up, because sideways may be another wall.
    if (this.occlusionProbe) {
      const low = this.bailBlend > 0.3 ? -0.25 : 0.1; let up = 0;
      for (; up < 3.2; up += 0.8) {
        this._probeTo.copy(this.target.position); this._probeTo.y += low;
        this._probeDir.copy(this._desiredPos).sub(this._probeTo); this._probeDir.y += up; const d = this._probeDir.length(); this._probeDir.divideScalar(Math.max(d, 1e-3));
        const hit = this.occlusionProbe(this._probeTo, this._probeDir, d - 0.2); if (hit === null || hit < 0.2) break;
      }
      this.hidden = up > 0 ? this.hidden + dt : 0;
      this.over += ((this.hidden > 0.08 ? up : 0) - this.over) * damp(this.hidden > 0 ? 9 : 1.8, dt);
      if (this.over > 0.01) this._desiredPos.y += this.over;
    }

    // ---- 8. chase ------------------------------------------------------------
    this.camera.position.lerp(this._desiredPos, damp(posFollow, dt));
    this.currentLookAt.lerp(this._desiredLookAt, damp(posFollow, dt));

    // ---- 9. shake ------------------------------------------------------------
    this.applyShake(dt);

    // ---- 10. orientation -----------------------------------------------------
    this.camera.lookAt(this.currentLookAt);
    this.applyRoll(dt, chairYawRate);

    // ---- 11. hard anti-clip --------------------------------------------------
    // The damped boom scale is what stops the camera POPPING; this is what stops it ever
    // being INSIDE something. It runs on the final, shaken, post-chase position, so no
    // later stage can put geometry between the lens and the player.
    this.enforceNoClip();

    // Last line of defence. A single NaN anywhere upstream (a degenerate normalize, a
    // divide by a zero dt) propagates into the camera transform and never clears itself,
    // because every subsequent frame lerps from the poisoned value. Detect it and
    // re-seed from the target rather than leaving the player with a broken view.
    if (
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z) ||
      !Number.isFinite(this.currentLookAt.x) ||
      !Number.isFinite(this.currentOffset.x) ||
      !Number.isFinite(this.boomScale)
    ) {
      console.warn('[CameraController] non-finite transform — re-seeding from target');
      this.currentOffset.copy(this.offset);
      this.currentLookAt.copy(this.target.position);
      this.camera.position.copy(this.target.position).add(this.offset);
      this.camera.up.set(0, 1, 0);
      this.camera.quaternion.identity();
      this.rollCurrent = 0;
      this.boomScale = 1;
      this.bailBlend = 0;
      this.bailTimer = 0;
      this.hasCamYaw = false;
      this.hasPrevYaw = false;
      this.frame = cloneFraming(FRAMING.cruise);
      this.camera.lookAt(this.currentLookAt);
    }

    // ---- 12. FOV -------------------------------------------------------------
    // ONE sum, ONE clamp. Speed ramp, state bias, bail widen and the landing punch all
    // land here as addends so they cannot cancel or stack into a fisheye.
    this.updateImpactZoom(dt);
    const effectiveFOV = THREE.MathUtils.clamp(
      this.targetFOV + this.frame.fovBias + this.bailBlend * 5 - this.impactZoomCurrent,
      this.minRenderFOV,
      this.maxRenderFOV,
    );
    this.currentFOV += (effectiveFOV - this.currentFOV) * damp(this.fovSmoothSpeed, dt);
    this.camera.fov = this.currentFOV;
    this.camera.updateProjectionMatrix();
  }

  // ===========================================================================
  // Boom collision
  // ===========================================================================

  /**
   * Whisker test. Three rays from a pivot inside the player out to where the camera wants
   * to be — one down the boom and one to each side — so a corner post catches the boom
   * before it slides behind the wall rather than after.
   *
   * Pulling in is fast and pushing out is slow, which is the whole trick: the player
   * never sees a wall, and never sees the camera snap back out of one either.
   */
  private applyBoomCollision(dt: number): void {
    let allowed = 1;

    if (this.occlusionProbe) {
      const len = this._boomVec.length();
      if (len > 0.05) {
        // Horizontal perpendicular to the boom, for the two side whiskers.
        this._whiskerRight.set(-this._boomVec.z, 0, this._boomVec.x);
        const wlen = this._whiskerRight.length();
        if (wlen > 1e-4) this._whiskerRight.divideScalar(wlen);
        else this._whiskerRight.set(1, 0, 0);

        for (let i = -1; i <= 1; i++) {
          this._probeTo.copy(this._pivot)
            .add(this._boomVec)
            .addScaledVector(this._whiskerRight, i * 0.45);
          this._probeDir.copy(this._probeTo).sub(this._pivot);
          const d = this._probeDir.length();
          if (d < 1e-4) continue;
          this._probeDir.divideScalar(d);

          const hit = this.occlusionProbe(this._pivot, this._probeDir, d + this.boomMargin);
          if (hit === null || !Number.isFinite(hit)) continue;
          // A hit right on top of the origin means the PIVOT is embedded in geometry —
          // the chair has been shoved into a desk. There is no useful boom length in that
          // case, and collapsing to the minimum would slam the lens into the rider, so
          // ignore the whisker and let the rig ride it out.
          if (hit < 0.15) continue;
          const ratio = Math.max(0, hit - this.boomMargin) / d;
          if (ratio < allowed) allowed = ratio;
        }
      }
    }

    allowed = THREE.MathUtils.clamp(allowed, this.minBoomScale, 1);
    const rate = allowed < this.boomScale ? this.boomInRate : this.boomOutRate;
    this.boomScale += (allowed - this.boomScale) * damp(rate, dt);
    this.boomScale = THREE.MathUtils.clamp(this.boomScale, this.minBoomScale, 1);
  }

  /**
   * A wall running ALONGSIDE the boom never blocks it, and still fills a third of the picture. Feel to either side of
   * where the lens is going and step away from whatever is within arm's reach, up to 1.1 m, gently.
   */
  private aside = 0;
  /** Seconds he has been out of sight, and how far the lens has climbed to see him again. */
  private hidden = 0; private over = 0;
  private stepClear(dt: number): void {
    let want = 0;
    if (this.occlusionProbe) {
      const REACH = 2.0, near = (side: number): number => {
        let least = REACH;
        for (const along of [1, 0.62]) {
          this._probeTo.copy(this._pivot).addScaledVector(this._boomVec, this.boomScale * along);
          this._probeDir.copy(this._whiskerRight).multiplyScalar(side);
          const hit = this.occlusionProbe!(this._probeTo, this._probeDir, REACH);
          if (hit !== null && Number.isFinite(hit) && hit < least) least = hit;
        }
        return least;
      };
      const r = near(1), l = near(-1);
      if (r < REACH || l < REACH) want = THREE.MathUtils.clamp((r - l) * 0.62, -1.1, 1.1);
    }
    this.aside += (want - this.aside) * damp(5, dt);
  }

  /**
   * Absolute guarantee, run on the final transform: if there is world between the pivot
   * and the lens, move the lens to just this side of it. Undamped on purpose — by the
   * time this binds, a pop is strictly better than a wall filling the screen. In practice
   * the damped boom scale above means it almost never does.
   */
  private enforceNoClip(): void {
    if (!this.occlusionProbe || !this.target) return;
    this._probeDir.copy(this.camera.position).sub(this._pivot);
    const d = this._probeDir.length();
    if (d < 0.05) return;
    this._probeDir.divideScalar(d);
    const hit = this.occlusionProbe(this._pivot, this._probeDir, d);
    if (hit === null || !Number.isFinite(hit)) return;
    if (hit < 0.15) return;    // pivot embedded in geometry; see applyBoomCollision
    const safe = Math.max(0.35, hit - 0.2);
    if (safe >= d) return;
    this.camera.position.copy(this._pivot).addScaledVector(this._probeDir, safe);
  }

  // ===========================================================================
  // Bail
  // ===========================================================================

  /**
   * Break from the follow rig and show the wipeout.
   *
   * The rig plants itself at the crash site at chair height, drifts slowly around it, and
   * keeps the (still sliding, still tumbling) player framed. That is the THPS bail: the
   * world stops chasing you and watches you go down. It is an OVERLAY, not a framing
   * state — the follow rig keeps running underneath and `bailBlend` cross-fades between
   * them, so the recovery is the same damped return as everything else and there is no
   * discontinuity to catch up on when it ends.
   */
  startBail(duration = 1.35): void {
    if (!this.target) return;
    // Already showing a wipeout: extend it rather than restarting the move.
    if (this.bailTimer > 0) {
      this.bailTimer = Math.max(this.bailTimer, duration);
      return;
    }

    this.bailPivot.copy(this.target.position);
    const dx = this.camera.position.x - this.bailPivot.x;
    const dz = this.camera.position.z - this.bailPivot.z;
    const r = Math.hypot(dx, dz);
    this.bailRadius = THREE.MathUtils.clamp(r, 3.0, 4.0);
    this.bailAngle = Math.atan2(dx, dz);
    // Low: looking slightly up at the wipeout is what makes it read as a fall.
    this.bailHeight = THREE.MathUtils.clamp(this.camera.position.y - this.bailPivot.y, 0.85, 1.8);
    // Drift away from the side the chair was already leaning towards, so the move looks
    // motivated by the crash rather than arbitrary.
    this.bailDrift = (this.rollCurrent >= 0 ? 1 : -1) * 0.6;
    this.bailTimer = duration;
    this.bailElapsed = 0;
    // A wipeout is worth a jolt even if nothing else calls shake(), and it must survive
    // the refractory window — a bail almost always follows an impact.
    this.shake(0.35, 0.25, true);
  }

  /** True while the bail rig owns the frame. */
  get isBailing(): boolean {
    return this.bailTimer > 0;
  }

  /**
   * Advance the bail rig and write `_desiredPos` / `_desiredLookAt`, cross-faded with the
   * follow rig. Returns the position damping rate to use this frame.
   */
  private updateBail(dt: number): number {
    if (this.bailTimer > 0) {
      this.bailTimer -= dt;
      this.bailElapsed += dt;
    }
    const wantBlend = this.bailTimer > 0 ? 1 : 0;
    this.bailBlend += (wantBlend - this.bailBlend) * damp(wantBlend > 0 ? 12 : 2.2, dt);
    if (this.bailBlend < 0.002) {
      this.bailBlend = 0;
      this._desiredPos.copy(this._followPos);
      this._desiredLookAt.copy(this._followLookAt);
      return this.frame.posFollow;
    }

    // The pivot starts PLANTED at the crash site and then catches up.
    //
    // A fully planted rig was the first attempt and it is wrong for this game: the chair
    // is not a ragdoll, it keeps rolling, and a capture at 0.7 s after the bail had the
    // rider 10.5 m away and four pixels tall. So the plant is a moment, not the whole
    // shot — the camera holds while the wipeout leaves it, then swings after it. The
    // leash below is the hard guarantee that the subject is never lost.
    this.bailPivot.lerp(this.target!.position, damp(2.0 + this.bailElapsed * 7.0, dt));
    const lx = this.target!.position.x - this.bailPivot.x;
    const lz = this.target!.position.z - this.bailPivot.z;
    const lead = Math.hypot(lx, lz);
    const MAX_LEAD = 2.0;
    if (lead > MAX_LEAD) {
      const k = (lead - MAX_LEAD) / lead;
      this.bailPivot.x += lx * k;
      this.bailPivot.z += lz * k;
    }
    this.bailPivot.y += (this.target!.position.y - this.bailPivot.y) * damp(3, dt);

    // Slow arc around the crash site, easing outward so the shot opens as the tumble ends.
    this.bailAngle += this.bailDrift * dt;
    const r = this.bailRadius + Math.min(this.bailElapsed, 2) * 0.20;
    this._desiredPos.set(
      this.bailPivot.x + Math.sin(this.bailAngle) * r,
      this.bailPivot.y + this.bailHeight,
      this.bailPivot.z + Math.cos(this.bailAngle) * r,
    );
    // Frame the player, not the crater — the chair keeps sliding and must stay in shot.
    this._desiredLookAt.copy(this.target!.position);
    this._desiredLookAt.y += 0.55;
    this._desiredLookAt.lerp(this.bailPivot, 0.2);

    this._desiredPos.lerp(this._followPos, 1 - this.bailBlend);
    this._desiredLookAt.lerp(this._followLookAt, 1 - this.bailBlend);

    // Slower than the follow rig — that difference is what reads as the camera losing
    // its grip on the player — but not so slow that a chair still doing 14 m/s outruns
    // it. Measured: at 2.6 the lens trailed the wipeout by 5.6 m all on its own, on top
    // of the pivot's own lag, and the rider was a speck.
    return THREE.MathUtils.lerp(this.frame.posFollow, 9.0, this.bailBlend);
  }

  // ===========================================================================
  // Shake / roll
  // ===========================================================================

  /**
   * Shake camera (for impacts, bails)
   *
   * This is the single entry point for every impulse shake in the game, so it is the
   * right place to enforce the attention budget on shake — measured on a realistic line,
   * shakes fire 0.12/s at 11-13 m/s and 1.40/s above 14.5 m/s. Twelve times the RATE, at
   * the moment the player most needs a stable frame to steer against. Two rules:
   *
   *   1. AMPLITUDE recedes with speed, `1 - 0.4 * speedRatio`. A jolt at rest is a jolt;
   *      at pace it is a nudge, because the world is already moving.
   *   2. A 0.25 s REFRACTORY. A second shake inside that window is dropped unless it is
   *      at least 1.5x stronger than the one that started it, which is what turns a
   *      cascade of small landings into one readable hit instead of continuous rumble.
   *
   * `force` bypasses only the refractory (never the amplitude scale) and exists for the
   * bail, where the jolt IS the event and must land whatever preceded it.
   *
   * @param intensity - Shake strength (0.1 = subtle, 1 = strong)
   * @param duration - Shake duration in seconds
   * @param force - Ignore the refractory window (bails only)
   */
  shake(intensity = 0.5, duration = 0.3, force = false): void {
    const scaled = intensity * (1 - 0.4 * this.speedRatio);
    if (!force
      && this.shakeSinceLast < this.shakeRefractory
      && scaled < this.lastShakeAccepted * 1.5) {
      return;
    }
    // Only start new shake if it would be more intense
    const remaining = this.shakeDuration > 0
      ? this.shakeIntensity * (this.shakeTimeRemaining / this.shakeDuration)
      : 0;
    if (scaled > remaining) {
      this.shakeIntensity = scaled;
      this.shakeDuration = duration;
      this.shakeTimeRemaining = duration;
      this.lastShakeAccepted = scaled;
      this.shakeSinceLast = 0;
    }
  }

  /**
   * One offset for every kind of shake there is, so they add instead of fighting:
   * the impact impulse (decaying) and a speed rumble that only exists on the ground and
   * only above about half speed. Both ride the same smooth noise, so a landing at speed
   * reads as one camera, not two.
   */
  private applyShake(dt: number): void {
    this.shakeClock += dt;
    this.shakeSinceLast += dt;

    let amp = 0;
    if (this.shakeTimeRemaining > 0) {
      this.shakeTimeRemaining -= dt;
      const progress = Math.max(0, this.shakeTimeRemaining) / this.shakeDuration;
      amp += this.shakeIntensity * progress * progress;   // squared: a hit, not a wobble
    }
    if (!this.airborne) {
      // Chair casters on office carpet. Subtle, but it is the difference between "fast"
      // and "a photograph moving" — in the MIDDLE of the range. At the top it FADES BACK
      // OUT: a rumble that peaks flat out jitters every edge in frame at the one moment
      // the player is reading the furthest ahead, and the audio channel (roll gain, carpet
      // filter) is already carrying that information without costing legibility.
      const taper = 1 - smoothstep(0.60, 0.85, this.speedRatio);
      amp += 0.010 * this.speedRatio * this.speedRatio * taper;
    }

    if (amp <= 1e-4) return;
    const t = this.shakeClock;
    this.shakeOffset.set(
      shakeNoise(t, 0) * amp,
      shakeNoise(t, 1) * amp * 0.8,
      shakeNoise(t, 2) * amp * 0.6,
    );
    this.camera.position.add(this.shakeOffset);
  }

  /**
   * Dutch roll into turns. Lateral acceleration ~ yaw rate * forward speed. Applied AFTER
   * lookAt(), which has just overwritten the whole quaternion.
   *
   * The roll is applied as a rotation about the camera's OWN forward axis.
   *
   * This used to be `this.camera.rotation.z = this.rollCurrent`, which is what was
   * flipping the camera upside-down. `camera.rotation` is an Euler with order 'XYZ',
   * and after lookAt() all three of its components are non-zero and COUPLED — the z
   * term is not camera roll, it is the third factor of an XYZ decomposition. Writing
   * it in isolation both applies the wrong rotation and, as the pitch term approaches
   * the XYZ gimbal singularity, recomposes into a wildly different orientation. Skate
   * around long enough to swing the camera through that heading and it inverts.
   *
   * A quaternion multiply on the local Z axis is an exact camera-space roll with no
   * singularity anywhere. Do not "simplify" this back to an Euler write.
   *
   * `yawRate` is the chair's angular velocity, measured once in update() (the yaw trail
   * needs the same number) and passed in, so the two cannot disagree about what frame
   * they are on.
   */
  private applyRoll(dt: number, yawRate: number): void {
    // Lateral accel proxy. The gain below is set so that a FULL carve at cruise is what
    // reaches `maxRoll`: the old 0.010 saturated the cant at about a third of the steering
    // rate, so a flick of the stick canted the horizon exactly as far as a committed turn
    // and the roll stopped carrying any information about how hard you were turning.
    const lateral = yawRate * Math.min(this.lastSpeed, 24);
    // Per-state scale, and killed off entirely while the bail rig owns the frame — a
    // canted horizon there would fight the arc instead of adding to it.
    //
    // The `1 - 0.55 * sr` term is the budget: because `lateral` is yawRate * SPEED, the
    // cant was saturating at the 4.3 deg limit in any committed carve from about 11 m/s
    // up, so the horizon was fully tilted for most of a fast line and the roll stopped
    // carrying any information at all — it was just a tilted frame to steer inside of.
    // Scaling the gain down with speed keeps the roll PROPORTIONAL to how hard you are
    // turning across the whole range (max cant 4.3 -> 2.3 deg), which is both calmer and
    // more informative.
    const scale = this.frame.rollScale * (1 - this.bailBlend) * (1 - 0.55 * this.speedRatio);
    const limit = this.maxRoll * Math.max(scale, 0.001);
    let targetRoll = THREE.MathUtils.clamp(-lateral * 0.0026 * scale, -limit, limit);
    // A single deliberate cant on the wipeout, in the direction the camera is drifting.
    targetRoll += this.bailBlend * 0.085 * Math.sign(this.bailDrift);

    this.rollCurrent += (targetRoll - this.rollCurrent) * damp(8, dt);

    if (Math.abs(this.rollCurrent) > 1e-4) {
      this.rollQuat.setFromAxisAngle(FORWARD_AXIS, this.rollCurrent);
      this.camera.quaternion.multiply(this.rollQuat);
    }
  }

  // ===========================================================================
  // Impact zoom / grind swing
  // ===========================================================================

  // Impact zoom pulse state (brief zoom on big landings)
  private impactZoomCurrent = 0;      // Current FOV reduction
  private impactZoomDecay = 8;        // How fast the pulse fades (higher = faster)

  // Grind camera settings (rotation of the boom to put the rail across the frame)
  private grindCameraAngle = 0;           // Current grind camera rotation
  private targetGrindAngle = 0;           // Target rotation
  private grindAngleMax = Math.PI / 9;    // 20 degrees max rotation
  private grindAngleSmoothSpeed = 4;      // How fast to transition
  private grindRailDirection = new THREE.Vector3();  // Direction of current rail

  /**
   * Trigger an impact zoom pulse on big landings
   * Briefly narrows FOV then returns to normal, creating a "punch" effect
   * @param points - Points scored on this landing (used to scale intensity)
   */
  impactZoomPulse(points: number): void {
    // Only trigger for landings worth 5000+ points
    if (points < 5000) return;

    // Scale intensity based on points (5000 = subtle, 50000+ = dramatic)
    //
    // 5-15 degrees was a bigger FOV move than the ENTIRE speed ramp, fired on a landing —
    // and landings-per-second is one of the things that rises fastest with speed (0.09/s
    // at cruise, 0.40/s above 14.5). Ten times the rate of a fifteen-degree lens punch is
    // just FOV pumping. Halved, and scaled down further with speed for the same reason the
    // shake is: the frame is already busy, so the punch has to be quieter to read as one.
    const pointsFactor = Math.min((points - 5000) / 45000, 1); // 0 at 5000, 1 at 50000
    const fovReduction = (3 + pointsFactor * 5) * (1 - 0.5 * this.speedRatio);

    // Set the impact zoom (will decay back to 0). Never let a smaller, later pulse cut
    // a big one short.
    this.impactZoomCurrent = Math.max(this.impactZoomCurrent, fovReduction);
  }

  /**
   * Update impact zoom (call in main update loop)
   */
  updateImpactZoom(dt: number): void {
    // Decay the impact zoom effect
    if (this.impactZoomCurrent > 0.1) {
      this.impactZoomCurrent -= this.impactZoomCurrent * damp(this.impactZoomDecay, dt);
    } else {
      this.impactZoomCurrent = 0;
    }
  }

  /**
   * Set grind camera state — swings the boom so the RAIL, not the chair, is the subject.
   * Called once on grind entry (the sign is decided from the approach and then held; if
   * it were recomputed every frame the cross product would go to zero as the chair
   * aligned with the rail and the sign would flip back and forth).
   * @param isGrinding - Whether player is currently grinding
   * @param railStart - Start point of the rail (optional, for direction)
   * @param railEnd - End point of the rail (optional, for direction)
   */
  setGrindCamera(isGrinding: boolean, railStart?: THREE.Vector3, railEnd?: THREE.Vector3): void {
    this.grinding = isGrinding;

    if (isGrinding && railStart && railEnd) {
      // Calculate rail direction
      this.grindRailDirection.subVectors(railEnd, railStart).normalize();

      // Rotate the camera to the side the rail is arriving from, so the line ahead opens
      // up across the frame instead of disappearing behind the rider.
      if (this.target) {
        const playerForward = this._forward.set(0, 0, 1).applyQuaternion(this.target.quaternion);

        // Cross product to determine which side the rail is approaching from.
        // Positive Y = rail is to the right, rotate camera left (positive angle).
        const cross = this._right.crossVectors(playerForward, this.grindRailDirection);
        this.targetGrindAngle = cross.y > 0 ? this.grindAngleMax : -this.grindAngleMax;
      }
    } else if (!isGrinding) {
      this.targetGrindAngle = 0;
    }
  }

  /**
   * Update grind camera angle (call in main update loop)
   */
  private updateGrindCamera(dt: number): void {
    // Smoothly transition grind camera angle
    this.grindCameraAngle += (this.targetGrindAngle - this.grindCameraAngle) * damp(this.grindAngleSmoothSpeed, dt);

    // Snap to zero when very close (avoid floating point drift)
    if (Math.abs(this.grindCameraAngle) < 0.001 && Math.abs(this.targetGrindAngle) < 0.001) {
      this.grindCameraAngle = 0;
    }
  }

}
