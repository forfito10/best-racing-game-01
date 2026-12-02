// EMBER GP — ai.js
// The rival drivers. Each one chases a point a little way ahead on the
// centreline, offset sideways by its own racing line, and picks a target speed
// from how tight the corners ahead are — so a grippy car brakes later and a
// fast car stretches its legs on the straights, and the field stays close.
// A gentle rubber band keeps the race alive: a rival ahead of the player
// eases off a touch, one behind pushes a touch harder. No teleporting, no
// cheating — rivals drive the same physics as the player.

import { TRACK } from './config.js';
import { curvatureAhead, pointAt } from './tracks.js';

/** Per-driver runtime state: a slowly wandering racing-line offset. */
export function makeAiState(rng, car) {
  return {
    rng,
    lineOffset: (rng() - 0.5) * 70,
    lineTarget: 0,
    lineTimer: 0,
    skill: car.skill ?? 0.95,
    aggression: car.aggression ?? 0.5,
  };
}

/**
 * Drive `state` (a physics car state) for one step.
 * Returns the same input shape stepCar takes.
 * `playerProgress` is the player's race progress, for the rubber band.
 */
export function driveAi(ai, state, track, dt, playerProgress) {
  const car = state.car;
  const forwardSpeed = state.vx * Math.cos(state.angle) + state.vy * Math.sin(state.angle);

  // The racing line wanders: pick a new lateral offset every few seconds.
  ai.lineTimer -= dt;
  if (ai.lineTimer <= 0) {
    ai.lineTimer = 2.5 + ai.rng() * 3;
    ai.lineTarget = (ai.rng() - 0.5) * (TRACK.width - 110);
  }
  ai.lineOffset += (ai.lineTarget - ai.lineOffset) * Math.min(1, dt * 0.6);

  // Look ahead further the faster we go.
  const lookAhead = 130 + Math.max(0, forwardSpeed) * 0.55;
  const aim = pointAt(track, state.s + lookAhead);
  const nx = -Math.sin(aim.angle);
  const ny = Math.cos(aim.angle);
  const tx = aim.x + nx * ai.lineOffset;
  const ty = aim.y + ny * ai.lineOffset;

  // Steer toward the aim point.
  const dx = tx - state.x;
  const dy = ty - state.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - state.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Target speed: slow for the corners ahead, flat out on the straights.
  const curve = curvatureAhead(track, state.s, lookAhead);
  // curvature ~0.004 on a sweeper, ~0.02 in a hairpin.
  const cornerSpeed = 660 - Math.min(420, curve * 26000);
  let target = Math.min(car.topSpeed, cornerSpeed) * ai.skill;
  // Rubber band: ±6% by gap to the player, capped so it never looks rigged.
  const gap = playerProgress - state.progress;
  if (gap > 0) target *= 1 + Math.min(0.06, gap / 9000);
  else target *= 1 - Math.min(0.05, -gap / 12000);

  const throttle = forwardSpeed < target ? 1 : 0;
  const brake = forwardSpeed > target + 25 ? 1 : 0;
  // Handbrake through a very tight corner when carrying too much speed.
  const handbrake = Math.abs(steer) > 0.9 && forwardSpeed > 430 && curve > 0.012;
  return { throttle, brake, steer, handbrake };
}

/**
 * The autopilot used for screenshots: the same AI brain, driving the player's
 * car with the player's skill, so a shot shows a real race, not a posed car.
 */
export function driveAutopilot(ai, state, track, dt) {
  return driveAi(ai, state, track, dt, state.progress);
}
