// EMBER GP — physics.js
// The driving model: a velocity-vector arcade model. The car has a heading and
// a velocity; engine force pushes along the heading, steering turns the heading,
// and grip scrubs sideways slide away. Hold the handbrake (or steer hard at
// speed) and grip drops, so the tail steps out — a real drift with smoke and
// skid marks, and a corner taken too hot costs time. Grass drags, the wall
// scrapes: sparks, a speed penalty and a push back onto the asphalt.

import { PHYSICS, TRACK } from './config.js';
import { locateOnTrack, pointAt } from './tracks.js';

/** A fresh car state for one racer. */
export function makeCarState(car, x, y, angle) {
  return {
    car,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    // Track position, refreshed every step.
    s: 0,
    d: 0,
    trackIndex: 0,
    lap: 1,
    checkpoints: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    bestLap: 0,
    // Feel: 0..1, how sideways the car is travelling.
    drift: 0,
    offTrack: false,
    scraping: false,
    braking: false,
    // Progress used for positions: completed laps * length + s.
    progress: 0,
  };
}

const CHECKPOINTS = [0.2, 0.4, 0.6, 0.8];

/**
 * Step one car for dt seconds.
 * input: { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: bool }
 * Returns events the race layer may care about: { crossedLine, lapTime }.
 */
export function stepCar(state, input, track, dt, raceTime) {
  const car = state.car;
  const fx = Math.cos(state.angle);
  const fy = Math.sin(state.angle);
  const rx = -fy;
  const ry = fx;
  let forwardSpeed = state.vx * fx + state.vy * fy;
  let lateralSpeed = state.vx * rx + state.vy * ry;

  const loc = locateOnTrack(track, state.x, state.y, state.trackIndex);
  state.s = loc.s;
  state.d = loc.d;
  state.trackIndex = loc.index;
  const halfWidth = TRACK.width / 2;
  const offTrack = Math.abs(loc.d) > halfWidth;
  state.offTrack = offTrack;

  // --- Steering: full lock at low speed, fading toward top speed. ---
  const speed01 = Math.min(1, Math.abs(forwardSpeed) / car.topSpeed);
  const steerAuthority = 1 - (1 - PHYSICS.steerAtTopSpeed) * speed01;
  const steerRate = input.steer * car.steer * steerAuthority;
  // Only turn when moving; reverse steers the other way, like a real car.
  const direction = forwardSpeed >= 0 ? 1 : -1;
  state.angle += steerRate * direction * Math.min(1, Math.abs(forwardSpeed) / 60) * dt;

  // Recompute axes after the turn.
  const nfx = Math.cos(state.angle);
  const nfy = Math.sin(state.angle);
  const nrx = -nfy;
  const nry = nfx;
  forwardSpeed = state.vx * nfx + state.vy * nfy;
  lateralSpeed = state.vx * nrx + state.vy * nry;

  // --- Engine / brakes. ---
  state.braking = input.brake > 0;
  if (input.throttle > 0 && forwardSpeed < car.topSpeed) {
    const power = offTrack ? 0.45 : 1;
    forwardSpeed += car.accel * input.throttle * power * dt;
    if (forwardSpeed > car.topSpeed) forwardSpeed = car.topSpeed;
  }
  if (input.brake > 0) {
    if (forwardSpeed > 8) {
      forwardSpeed -= car.accel * 1.9 * input.brake * dt;
    } else {
      // Stopped (or nearly): brake becomes reverse, capped low.
      forwardSpeed -= car.accel * 0.55 * input.brake * dt;
      if (forwardSpeed < -140) forwardSpeed = -140;
    }
  }

  // --- Grip: scrub sideways velocity. Handbrake (or a hard steer at speed)
  // drops grip, so the car drifts instead of gripping. ---
  const drifting = input.handbrake || (Math.abs(input.steer) > 0.85 && Math.abs(forwardSpeed) > 340);
  const grip = offTrack ? PHYSICS.gripGrass : drifting ? PHYSICS.gripHandbrake : car.grip;
  const keep = Math.max(0, 1 - grip * dt);
  lateralSpeed *= keep;
  state.drift = Math.min(1, Math.abs(lateralSpeed) / 160);

  // --- Drag: air always, grass heavily. ---
  const drag = PHYSICS.drag + (offTrack ? PHYSICS.grassDrag : 0);
  forwardSpeed *= Math.max(0, 1 - drag * dt);
  lateralSpeed *= Math.max(0, 1 - drag * 0.4 * dt);

  state.vx = nfx * forwardSpeed + nrx * lateralSpeed;
  state.vy = nfy * forwardSpeed + nry * lateralSpeed;
  state.x += state.vx * dt;
  state.y += state.vy * dt;

  // --- Wall: the track edge plus runoff is a wall. Scrape along it. ---
  const after = locateOnTrack(track, state.x, state.y, state.trackIndex);
  state.s = after.s;
  state.d = after.d;
  state.trackIndex = after.index;
  const limit = halfWidth + TRACK.runoff;
  state.scraping = false;
  if (Math.abs(after.d) > limit) {
    state.scraping = true;
    // Push the car back inside the wall along the track normal.
    const nx = -Math.sin(after.index >= 0 ? track.points[after.index].angle : 0);
    const ny = Math.cos(after.index >= 0 ? track.points[after.index].angle : 0);
    const over = Math.abs(after.d) - limit;
    const sign = after.d > 0 ? 1 : -1;
    state.x -= nx * sign * over;
    state.y -= ny * sign * over;
    // Kill the outward velocity and take a bite of speed.
    const outward = state.vx * nx * sign + state.vy * ny * sign;
    if (outward > 0) {
      state.vx -= nx * sign * outward * 1.4;
      state.vy -= ny * sign * outward * 1.4;
    }
    state.vx *= PHYSICS.wallKeep;
    state.vy *= PHYSICS.wallKeep;
  }

  // --- Laps: crossing the line counts only after every checkpoint. ---
  const events = {};
  const prevS = state.prevS ?? state.s;
  const wrappedForward = prevS > track.length * 0.75 && state.s < track.length * 0.25;
  if (wrappedForward && state.checkpoints >= CHECKPOINTS.length) {
    const lapTime = raceTime - state.lapStart;
    state.lapTimes.push(lapTime);
    if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lap += 1;
    state.lapStart = raceTime;
    state.checkpoints = 0;
    events.crossedLine = true;
    events.lapTime = lapTime;
  }
  for (let i = 0; i < CHECKPOINTS.length; i += 1) {
    const cp = CHECKPOINTS[i] * track.length;
    if (prevS < cp && state.s >= cp && state.checkpoints === i) state.checkpoints = i + 1;
  }
  state.prevS = state.s;
  state.progress = (state.lap - 1) * track.length + state.s;
  return events;
}

/** Place the whole grid behind the start line, staggered two abreast. */
export function gridSlots(track, count) {
  const slots = [];
  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const s = track.length - 60 - row * 70;
    const p = pointAt(track, s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    slots.push({
      x: p.x + nx * side * 42,
      y: p.y + ny * side * 42,
      angle: p.angle,
    });
  }
  return slots;
}
