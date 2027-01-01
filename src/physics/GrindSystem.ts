/**
 * Grind System
 * Handles rail detection, snapping, and grinding physics
 */

import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from './PhysicsWorld';

export interface Rail {
  id: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  direction: THREE.Vector3;
  length: number;
  /** Grind surface height at the rail. Derived from start/end y. */
  height: number;
  mesh?: THREE.Object3D;
}

export interface GrindState {
  isGrinding: boolean;
  rail: Rail | null;
  progress: number;      // 0-1 along rail
  direction: number;     // 1 = forward, -1 = backward
  speed: number;
  entrySpeed: number;
  /** The way he faces, while he comes round from one rail to the next. */
  yaw?: number;
}

export class GrindSystem {
  private rails: Rail[] = [];
  private grindState: GrindState = {
    isGrinding: false,
    rail: null,
    progress: 0,
    direction: 1,
    speed: 0,
    entrySpeed: 0
  };
  
  // Cooldown to prevent immediate re-grinding
  private grindCooldown = 0;
  private readonly GRIND_COOLDOWN_TIME = 0.8;  // seconds before can grind again
  
  // Config
  //
  // The capture window is deliberately generous. At 12 m/s a chair covers 0.2 m per frame,
  // so a 0.6 m lateral window is roughly three frames of overlap for a perpendicular
  // approach and effectively zero for a shallow one — the level had 211 rails and the
  // player caught none of them. THPS is forgiving here on purpose: you aim at the rail and
  // the game meets you. Widening this is the single biggest difference between "there are
  // rails in the level" and "the level is made of lines".
  private readonly SNAP_DISTANCE = 1.5;        // Lateral capture radius, metres
  private readonly SNAP_HEIGHT_TOLERANCE = 0.85; // Vertical capture window, metres
  /**
   * The chair rides with its body centre this far above the rail while grinding, so the
   * height test has to compare against the rail's height there + RIDE_HEIGHT, not the bare rail.
   * Comparing against the bare rail height biased every check by a third of a metre and
   * put the 1.4 m cubicle tops — 140 of the level's 211 rails — permanently out of reach.
   */
  private readonly RIDE_HEIGHT = 0.3;
  private readonly MIN_SPEED_TO_GRIND = 2.5;   // Min speed to start grinding
  // Per-frame, so 0.995 is a 26%/s bleed — enough to make a long rail end slower than it
  // started and to break the line that follows it. A grind should hand your speed back.
  private readonly PICK_UP = 1.35; private readonly PICK_UP_RATE = 3.4; private readonly PICK_UP_LIMIT = 19;
  private readonly GRIND_FRICTION = 0.9992;
  private readonly MIN_GRIND_SPEED = 3.0;      // Don't go slower than this while grinding
  
  // A handrail goes down and a hubba is kinked: some of the hill comes through, and one rail hands on to the next.
  private readonly HILL = 6;                   // m/s² along a vertical rail, if there were one
  private readonly HILL_LIMIT = 4;             // no more than this over the speed he came with
  private readonly JOIN = 0.45;                // metres between ends that still count as touching
  private readonly JOIN_COS = 0.6;             // and how far the next may turn (53 degrees)
  private readonly TURN = 8;                   // rad/s he comes round at
  
  /**
   * Clear all registered rails
   */
  clearRails(): void {
    this.rails = [];
    this.forceEndGrind();
  }
  
  /**
   * Register a rail for grind detection
   */
  addRail(start: THREE.Vector3, end: THREE.Vector3, id?: string, mesh?: THREE.Object3D): Rail {
    const direction = new THREE.Vector3().subVectors(end, start).normalize();
    const length = start.distanceTo(end);
    
    const rail: Rail = {
      id: id || `rail_${this.rails.length}`,
      start: start.clone(),
      end: end.clone(),
      direction,
      length,
      height: (start.y + end.y) * 0.5,
      mesh
    };
    
    this.rails.push(rail);
    return rail;
  }
  
  /**
   * Update cooldown timer
   */
  updateCooldown(dt: number): void {
    if (this.grindCooldown > 0) {
      this.grindCooldown -= dt;
    }
  }
  
  /**
   * Check if player can start grinding (automatic - no button required)
   */
  tryStartGrind(
    playerPos: THREE.Vector3,
    playerVel: THREE.Vector3,
    _grindPressed: boolean = true  // Keep param for compatibility but ignore it
  ): Rail | null {
    // Don't grind if already grinding or in cooldown
    if (this.grindState.isGrinding) return null;
    if (this.grindCooldown > 0) return null;
    
    const speed = new THREE.Vector3(playerVel.x, 0, playerVel.z).length();
    if (speed < this.MIN_SPEED_TO_GRIND) return null;
    
    const velDir = new THREE.Vector3(playerVel.x, 0, playerVel.z).normalize();

    // Find nearest rail
    let nearestRail: Rail | null = null;
    let nearestDist = this.SNAP_DISTANCE;
    let nearestProgress = 0;

    for (const rail of this.rails) {
      const result = this.getClosestPointOnRail(playerPos, rail);

      // Reject rails we would immediately run off the end of. The closest point on a rail
      // is clamped to its endpoints, so approaching from beyond one end used to "capture"
      // at progress 1 and end the grind on the very next frame — a lock-on that lasted one
      // sixtieth of a second and read to the player as the rail not working at all.
      const travelSign = velDir.dot(rail.direction) >= 0 ? 1 : -1;
      const remaining = (travelSign > 0 ? 1 - result.progress : result.progress) * rail.length;
      if (remaining < 0.8) continue;

      // Check horizontal distance
      const horizontalDist = new THREE.Vector2(
        playerPos.x - result.point.x,
        playerPos.z - result.point.z
      ).length();
      
      // Check height against the pose the chair would actually hold on this rail.
      // (Cubicle-panel tops sit at 1.4 m, floor rails at 0.8 m.)
      const heightDiff = playerPos.y - (result.point.y + this.RIDE_HEIGHT);
      // Dropping onto a rail from above is the normal way to catch one, so the window is
      // asymmetric: forgiving from above, tight from below.
      const withinHeight = heightDiff < this.SNAP_HEIGHT_TOLERANCE
        && heightDiff > -this.SNAP_HEIGHT_TOLERANCE * 0.6;

      if (horizontalDist < nearestDist && withinHeight) {
        nearestDist = horizontalDist;
        nearestRail = rail;
        nearestProgress = result.progress;
      }
    }
    
    if (nearestRail) {
      // Determine grind direction based on velocity
      const dot = velDir.dot(nearestRail.direction);

      this.grindState = {
        isGrinding: true,
        rail: nearestRail,
        progress: nearestProgress,
        direction: dot >= 0 ? 1 : -1,
            speed: speed,
        entrySpeed: speed
      };
      
      return nearestRail;
    }
    
    return null;
  }
  
  /**
   * Slide along the rail. Balance is NOT here: BalanceSystem owns it, draws it and decides when it is
   * lost. A second, invisible balance used to run in this function, and a tenth of a second of A or D
   * (which is how you balance) took it past its limit and dropped the player off a rail whose meter
   * read dead centre.
   */
  updateGrind(
    dt: number,
    physics: PhysicsWorld,
    chairBody: RAPIER.RigidBody,
  ): { position: THREE.Vector3; velocity: THREE.Vector3 } | null {
    if (!this.grindState.isGrinding || !this.grindState.rail) {
      return null;
    }
    
    const rail = this.grindState.rail;
    
    // Apply friction but maintain minimum speed
    // A rail is quicker the longer he is on it: it picks up as it goes, up to a third over the speed he came with.
    const g0 = this.grindState, top = Math.min(this.PICK_UP_LIMIT, g0.entrySpeed * this.PICK_UP);
    if (g0.speed < top) g0.speed = Math.min(top, g0.speed + this.PICK_UP_RATE * dt); else g0.speed *= this.GRIND_FRICTION;
    if (this.grindState.speed < this.MIN_GRIND_SPEED) {
      this.grindState.speed = this.MIN_GRIND_SPEED;
    }
    
    // Update progress along rail
    const progressDelta = (this.grindState.speed * dt / rail.length) * this.grindState.direction;
    this.grindState.progress += progressDelta;
    
    // The end of the rail: on to the next if one carries on from here, off otherwise.
    if ((this.grindState.progress < 0 || this.grindState.progress > 1) && !this.join()) return this.endGrind(physics, chairBody);
    const g = this.grindState, on = g.rail!, climb = on.direction.y * g.direction;
    g.speed = Math.min(Math.max(g.speed, g.entrySpeed + this.HILL_LIMIT), g.speed - climb * this.HILL * dt);
    
    // On the rail where he is, not at its average height: a handrail used to run through his knees at the top and pass a
    // metre under him at the bottom.
    const position = new THREE.Vector3().lerpVectors(on.start, on.end, g.progress);
    position.y += this.RIDE_HEIGHT;
    
    // Calculate velocity (for camera and animations)
    const velocity = on.direction.clone().multiplyScalar(g.speed * g.direction);
    
    // Snap physics body to rail position
    physics.setPosition(chairBody, position);
    physics.setVelocity(chairBody, velocity);
    
    // Face along the rail
    const to = Math.atan2(on.direction.x * g.direction, on.direction.z * g.direction), off = Math.atan2(Math.sin(to - (g.yaw ?? to)), Math.cos(to - (g.yaw ?? to)));
    g.yaw = to - Math.sign(off) * Math.max(0, Math.abs(off) - this.TURN * dt);
    physics.setRotationY(chairBody, g.yaw);
    
    return { position, velocity };
  }
  
  /** At the end of a rail: is there one that starts here and goes on much the same way? Then he is on it. */
  private join(): boolean {
    const g = this.grindState, was = g.rail!, over = g.progress > 1, at = over ? was.end : was.start, spare = (over ? g.progress - 1 : -g.progress) * was.length, way = was.direction.clone().multiplyScalar(g.direction);
    let best: { rail: Rail; dir: number } | null = null, most = this.JOIN_COS;
    for (const rail of this.rails) {
      if (rail === was || rail.length < 0.4) continue;
      for (const dir of [1, -1]) { const from = dir > 0 ? rail.start : rail.end, c = way.dot(rail.direction) * dir; if (c > most && from.distanceToSquared(at) < this.JOIN * this.JOIN) { most = c; best = { rail, dir }; } }
    }
    if (!best) return false;
    g.yaw ??= Math.atan2(way.x, way.z); g.rail = best.rail; g.direction = best.dir; const t = Math.min(0.5, spare / best.rail.length); g.progress = best.dir > 0 ? t : 1 - t; return true;
  }
  
  /**
   * End grind normally (reached end of rail)
   */
  private endGrind(physics: PhysicsWorld, chairBody: RAPIER.RigidBody): { position: THREE.Vector3; velocity: THREE.Vector3 } {
    const rail = this.grindState.rail!;
    
    // Exit position at end of rail
    const exitPos = this.grindState.progress > 1 ? rail.end.clone() : rail.start.clone();
    exitPos.y += this.RIDE_HEIGHT;
    
    // Exit velocity maintains speed along rail direction
    const exitVel = rail.direction.clone()
      .multiplyScalar(this.grindState.speed * this.grindState.direction);
    
    // A little pop off the end, or whatever an uphill rail throws him with
    exitVel.y = Math.max(3, exitVel.y);
    
    this.resetGrindState();
    
    physics.setPosition(chairBody, exitPos);
    physics.setVelocity(chairBody, exitVel);
    
    return { position: exitPos, velocity: exitVel };
  }
  
  /**
   * Reset grind state
   */
  private resetGrindState(): void {
    this.grindState = {
      isGrinding: false,
      rail: null,
      progress: 0,
      direction: 1,
        speed: 0,
      entrySpeed: 0
    };
    // Start cooldown to prevent immediate re-grinding
    this.grindCooldown = this.GRIND_COOLDOWN_TIME;
  }
  
  /**
   * Read-only look for the rail a player is most plausibly lining up for — the same tests
   * as tryStartGrind, without the height window, so the HUD can say "E to grind" before the
   * lock-on is possible and the game can offer an assisted pop onto a rail that is too
   * high to reach from the floor. Rails behind the player are ignored.
   */
  probeRail(playerPos: THREE.Vector3, playerVel: THREE.Vector3, radius = 2.2): {
    rail: Rail; horizontalDist: number; heightDiff: number; capturable: boolean;
  } | null {
    if (this.grindState.isGrinding) return null;
    const speed = Math.hypot(playerVel.x, playerVel.z);
    if (speed < this.MIN_SPEED_TO_GRIND) return null;
    const velDir = new THREE.Vector3(playerVel.x, 0, playerVel.z).normalize();
    let best: { rail: Rail; horizontalDist: number; heightDiff: number; capturable: boolean } | null = null;
    for (const rail of this.rails) {
      const r = this.getClosestPointOnRail(playerPos, rail);
      const travelSign = velDir.dot(rail.direction) >= 0 ? 1 : -1;
      const remaining = (travelSign > 0 ? 1 - r.progress : r.progress) * rail.length;
      if (remaining < 1.2) continue;
      const dx = r.point.x - playerPos.x, dz = r.point.z - playerPos.z;
      const hd = Math.hypot(dx, dz);
      if (hd > radius) continue;
      // Behind you and moving away: not a line you are taking.
      if (hd > 0.6 && (dx * velDir.x + dz * velDir.z) / hd < -0.3) continue;
      const heightDiff = playerPos.y - (r.point.y + this.RIDE_HEIGHT);
      if (heightDiff < -1.6 || heightDiff > 2.5) continue;
      const capturable = this.grindCooldown <= 0 && hd < this.SNAP_DISTANCE
        && heightDiff < this.SNAP_HEIGHT_TOLERANCE && heightDiff > -this.SNAP_HEIGHT_TOLERANCE * 0.6;
      if (!best || hd < best.horizontalDist) best = { rail, horizontalDist: hd, heightDiff, capturable };
    }
    return best;
  }

  /**
   * Get closest point on a rail to a position
   */
  private getClosestPointOnRail(pos: THREE.Vector3, rail: Rail): { point: THREE.Vector3; progress: number } {
    const startToPos = new THREE.Vector3().subVectors(pos, rail.start);
    const startToEnd = new THREE.Vector3().subVectors(rail.end, rail.start);
    
    const progress = Math.max(0, Math.min(1,
      startToPos.dot(startToEnd) / startToEnd.lengthSq()
    ));
    
    const point = new THREE.Vector3().lerpVectors(rail.start, rail.end, progress);
    
    return { point, progress };
  }
  
  /**
   * Get current grind state
   */
  getState(): GrindState {
    return { ...this.grindState };
  }
  
  /**
   * Check if currently grinding
   */
  isGrinding(): boolean {
    return this.grindState.isGrinding;
  }
  
  /**
   * Force end grind (e.g., player jumped off)
   */
  forceEndGrind(): void {
    this.resetGrindState();
  }
  
  /**
   * Get all rails (for debugging)
   */
  getRails(): Rail[] {
    return this.rails;
  }
}
