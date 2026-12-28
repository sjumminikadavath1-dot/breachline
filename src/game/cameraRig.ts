/**
 * UE5.8-inspired Camera Modifier Stack (mirrors APlayerCameraManager::ApplyCameraModifiers).
 * Composes recoil kicks, damped explosion/damage shakes, landing compression dips,
 * dynamic strafe/dash roll tilt, and smooth FOV transitions in deterministic priority order.
 */

export interface CameraPOV {
  offsetY: number;
  pitchOffset: number;
  yawOffset: number;
  rollOffset: number;
  fov: number;
}

interface ActiveShake {
  intensity: number;
  freq: number;
  duration: number;
  elapsed: number;
  seed: number;
}

export class CameraModifierStack {
  private shakes: ActiveShake[] = [];
  private recoilKickPitch = 0;
  private recoilKickYaw = 0;
  private landDip = 0;
  private landVel = 0;
  private rollCurrent = 0;
  private fovCurrent = 74;

  /** Trigger a damped camera shake (explosions, hits, heavy sniper recoil, Spike blast). */
  addShake(intensity: number, duration = 0.22, freq = 34) {
    this.shakes.push({
      intensity,
      duration,
      freq,
      elapsed: 0,
      seed: Math.random() * 100
    });
    if (this.shakes.length > 6) this.shakes.shift();
  }

  /** Instant crisp weapon kick impulse layered over player aim without permanently drifting aim. */
  addRecoilImpulse(pitchKick: number, yawKick: number) {
    this.recoilKickPitch = Math.min(0.08, this.recoilKickPitch + pitchKick);
    this.recoilKickYaw = Math.max(-0.04, Math.min(0.04, this.recoilKickYaw + yawKick));
  }

  /** Spring-damped downward dip on jump landing. */
  addLandingImpulse(fallSpeed: number) {
    const strength = Math.min(0.24, Math.max(0.04, Math.abs(fallSpeed) * 0.016));
    this.landVel -= strength * 12;
  }

  /** Evaluate all modifiers in priority order for this frame. */
  evaluate(dt: number, strafeInputX: number, isDashing: boolean, targetFov: number): CameraPOV {
    let shakePitch = 0;
    let shakeYaw = 0;
    let shakeRoll = 0;

    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i];
      s.elapsed += dt;
      if (s.elapsed >= s.duration) {
        this.shakes.splice(i, 1);
        continue;
      }
      const env = Math.pow(1 - s.elapsed / s.duration, 2);
      const t = s.elapsed * s.freq + s.seed;
      shakePitch += Math.sin(t * 1.13) * s.intensity * env;
      shakeYaw += Math.cos(t * 0.91) * s.intensity * env * 0.72;
      shakeRoll += Math.sin(t * 1.47 + 1.1) * s.intensity * env * 0.55;
    }

    // Damped recoil recovery
    this.recoilKickPitch *= Math.max(0, 1 - dt * 16);
    this.recoilKickYaw *= Math.max(0, 1 - dt * 16);

    // Damped spring landing compression
    const stiffness = 120;
    const damping = 16;
    const force = -stiffness * this.landDip - damping * this.landVel;
    this.landVel += force * dt;
    this.landDip = Math.max(-0.26, Math.min(0.06, this.landDip + this.landVel * dt));

    // Subtle dynamic strafe/dash roll tilt
    const targetRoll = -strafeInputX * (isDashing ? 0.045 : 0.018);
    this.rollCurrent += (targetRoll - this.rollCurrent) * Math.min(1, dt * 11);

    // Smooth FOV blend
    this.fovCurrent += (targetFov - this.fovCurrent) * Math.min(1, dt * 13);

    return {
      offsetY: this.landDip,
      pitchOffset: this.recoilKickPitch + shakePitch,
      yawOffset: this.recoilKickYaw + shakeYaw,
      rollOffset: this.rollCurrent + shakeRoll,
      fov: this.fovCurrent
    };
  }

  reset() {
    this.shakes.length = 0;
    this.recoilKickPitch = 0;
    this.recoilKickYaw = 0;
    this.landDip = 0;
    this.landVel = 0;
    this.rollCurrent = 0;
  }
}
