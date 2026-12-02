// EMBER GP — shots.js
// The deterministic screenshot scenes behind ?shot=cover|start|finish|drift.
// Each one builds a real race from a fixed seed and plays it forward with the
// same AI brain that drives the rivals, so the frame is what a short game
// really looks like — the same seed always gives the same frame.

import { RACE } from './config.js';
import { makeAiState, driveAutopilot } from './ai.js';
import { stepCar } from './physics.js';
import { stepParticles, spawnSmoke, spawnSparks, addSkid } from './particles.js';

const STEP = 1 / 60;

/** Mark any racer that has completed the race distance as finished. */
function settleFinishes(G) {
  for (const racer of G.racers) {
    if (!racer.finished && racer.lap > RACE.laps) {
      racer.finished = true;
      racer.finishTime = G.raceTime;
    }
  }
}

/** Run the race forward for `seconds`, player on autopilot, rivals on AI. */
function simulate(G, seconds, playerSkill = 0.97) {
  const playerAi = makeAiState(G.rng, G.racers[0].car);
  playerAi.skill = playerSkill;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    G.raceTime += STEP;
    const playerInput = driveAutopilot(playerAi, G.racers[0], G.track, STEP);
    stepCar(G.racers[0], playerInput, G.track, STEP, G.raceTime);
    for (let r = 1; r < G.racers.length; r += 1) {
      const ai = G.aiStates[r];
      const input = driveAutopilot(ai, G.racers[r], G.track, STEP);
      stepCar(G.racers[r], input, G.track, STEP, G.raceTime);
    }
    settleFinishes(G);
    // The same feel as a real race: smoke and skids while drifting.
    for (const racer of G.racers) {
      const speed = Math.hypot(racer.vx, racer.vy);
      if (racer.drift > 0.22 && speed > 180) {
        const bx = Math.cos(racer.angle);
        const by = Math.sin(racer.angle);
        spawnSmoke(G.particles, racer.x - bx * 16, racer.y - by * 16, racer.vx, racer.vy, racer.drift);
        addSkid(G.particles, racer.x, racer.y, racer.angle);
      }
      if (racer.scraping) {
        const nx = -Math.sin(racer.angle);
        const ny = Math.cos(racer.angle);
        spawnSparks(G.particles, racer.x, racer.y, nx, ny);
      }
    }
    stepParticles(G.particles, STEP);
    // Keep the camera on the player so the shot frames the action.
    G.camera.x = G.racers[0].x;
    G.camera.y = G.racers[0].y;
    G.camera.zoom = 0.72;
  }
}

/**
 * Stage `name` on a fresh race and return the screen to draw.
 * cover: mid-race, lap 2, player mid-pack in a corner.
 * start: the grid under the start lights.
 * finish: the player crossing the line, results up.
 * drift: the player sliding through Ember Loop's hairpin, smoke and skids.
 */
export function stageShot(name, G) {
  // The drift shot runs on the second track: pick it before the race is built.
  if (name === 'drift') G.menu.trackIndex = 1;
  G.startRace();
  if (name === 'start') {
    G.screen = 'countdown';
    G.countdownT = 0.4; // all three lights lit — a start that feels like a start
    return;
  }
  if (name === 'drift') {
    // Dune Sweep's fast desert bowl, mid-race, the player sliding through a
    // sweeper with smoke and skid marks behind.
    G.screen = 'race';
    simulate(G, 26, 0.9);
    return;
  }
  if (name === 'finish') {
    G.screen = 'race';
    // Race the whole distance on autopilot until the player finishes.
    for (let t = 0; t < 240 && !G.racers[0].finished; t += 8) {
      simulate(G, 8, 1.0);
    }
    // Let the rest of the field come home too, so the results are complete.
    simulate(G, 10, 1.0);
    // Freeze the HUD clock at the player's finish, so it agrees with the
    // results panel's total time.
    G.raceTime = G.racers[0].finishTime || G.raceTime;
    G.finishRace();
    return;
  }
  // cover: mid-race action, lap 2, the pack still close.
  G.screen = 'race';
  simulate(G, 30, 0.97);
  const player = G.racers[0];
  // Nudge the shot so the player is visibly mid-pack in a corner: if the
  // player is alone at the front, let the rivals catch up a touch.
  if (player.progress - G.racers[1].progress > 900) {
    simulate(G, 3, 0.82);
  }
}
