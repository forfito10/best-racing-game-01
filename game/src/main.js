// EMBER GP — main.js
// The game itself: state machine (menu → countdown → race → results),
// the fixed-step loop, and the wiring between input, physics, AI, particles
// and rendering. No network, no storage, no libraries — the whole game is
// the modules this file imports.

import { RACE, VIEW } from './config.js';
import { TRACKS } from './tracks.js';
import { PLAYER_CARS, RIVALS } from './cars.js';
import { makeCarState, stepCar, gridSlots } from './physics.js';
import { makeAiState, driveAi } from './ai.js';
import { makeParticles, stepParticles, spawnSmoke, spawnSparks, addSkid } from './particles.js';
import { makeInput, insideRect } from './input.js';
import { makeRng } from './random.js';
import {
  uiButtons, clearButtons, updateCamera,
  drawWorld, drawHud, drawCountdown, drawMenu, drawResults, drawPause,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const input = makeInput(canvas);

// ------------------------------------------------------------- game state ---

const G = {
  screen: 'menu', // menu | countdown | race | results | paused
  prevScreen: 'race',
  track: TRACKS[0],
  trackIndex: 0,
  racers: [],
  aiStates: [],
  particles: makeParticles(),
  rng: makeRng(20261203),
  raceTime: 0,
  countdownT: RACE.countdownSeconds,
  message: '',
  messageT: 0,
  resultsAt: 0,
  camera: { x: 0, y: 0, zoom: 0.8, speed: 0 },
  menu: { trackIndex: 0, carIndex: 0 },
  menuData: { TRACKS, PLAYER_CARS },
  shotMode: null,
};

// Debug handle for automated play-testing (read-only inspection).
window.__ember = G;

/** Build a fresh grid for the chosen track and car. */
function buildRace() {
  G.track = TRACKS[G.menu.trackIndex];
  G.trackIndex = G.menu.trackIndex;
  const playerCar = PLAYER_CARS[G.menu.carIndex];
  const slots = gridSlots(G.track, RACE.cars);
  G.racers = [];
  G.aiStates = [];
  const allCars = [playerCar, ...RIVALS];
  for (let i = 0; i < RACE.cars; i += 1) {
    const slot = slots[i];
    const racer = makeCarState(allCars[i], slot.x, slot.y, slot.angle);
    racer.trackIndex = 0;
    // Seed each car's track position so lap counting starts clean.
    racer.s = G.track.length - 60 - Math.floor(i / 2) * 70;
    racer.prevS = racer.s;
    racer.lapStart = 0;
    G.racers.push(racer);
    G.aiStates.push(makeAiState(G.rng, allCars[i]));
  }
  G.particles = makeParticles();
  G.raceTime = 0;
  G.countdownT = RACE.countdownSeconds;
  G.message = '';
  G.messageT = 0;
  G.resultsAt = 0;
  const player = G.racers[0];
  G.camera.x = player.x;
  G.camera.y = player.y;
  G.camera.zoom = 0.8;
  G.camera.speed = 0;
}

/** Start a race from the menu (or re-start one). Used by shots.js too. */
G.startRace = function startRace() {
  buildRace();
  G.screen = 'countdown';
};

function showMessage(text, seconds = 2.2) {
  G.message = text;
  G.messageT = seconds;
}

/** The player crossed the line for the last time — settle the results. */
G.finishRace = function finishRace() {
  if (G.screen === 'results') return;
  G.screen = 'results';
  G.resultsAt = G.raceTime;
};

// ------------------------------------------------------------- race step ---

function stepRace(dt) {
  const player = G.racers[0];
  const playerInput = input.raceInput();
  // The player drives; rivals drive themselves.
  const events = stepCar(player, playerInput, G.track, dt, G.raceTime);
  for (let i = 1; i < G.racers.length; i += 1) {
    const racer = G.racers[i];
    const aiInput = driveAi(G.aiStates[i], racer, G.track, dt, player.progress);
    stepCar(racer, aiInput, G.track, dt, G.raceTime);
  }

  // Lap messages and finishing.
  if (events.crossedLine) {
    if (player.lap > RACE.laps) {
      player.finished = true;
      player.finishTime = G.raceTime;
      showMessage('FINISH!', 3);
    } else if (player.lap === RACE.laps) {
      showMessage('FINAL LAP', 2.2);
    } else {
      showMessage(`LAP ${player.lap}`, 1.6);
    }
  }
  for (let i = 1; i < G.racers.length; i += 1) {
    const racer = G.racers[i];
    if (!racer.finished && racer.lap > RACE.laps) {
      racer.finished = true;
      racer.finishTime = G.raceTime;
    }
  }
  // Results once the player is done and the field has settled (or the grace
  // period runs out).
  if (player.finished && G.screen === 'race') {
    const allDone = G.racers.every((r) => r.finished);
    if (allDone || G.raceTime - player.finishTime > RACE.resultsGraceSeconds) {
      G.finishRace();
    }
  }

  // Feel: smoke and skid marks while drifting, sparks while scraping.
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
      spawnSparks(G.particles, racer.x + nx * (racer.d > 0 ? 14 : -14), racer.y + ny * (racer.d > 0 ? 14 : -14), nx, ny);
    }
    if (racer.offTrack && speed > 120) {
      const bx = Math.cos(racer.angle);
      const by = Math.sin(racer.angle);
      spawnSmoke(G.particles, racer.x - bx * 14, racer.y - by * 14, racer.vx * 0.5, racer.vy * 0.5, 0.3);
    }
  }
  stepParticles(G.particles, dt);
}

// ------------------------------------------------------------------ menu ---

function handleMenuClick(click) {
  for (const button of uiButtons) {
    if (!insideRect(click.x, click.y, button)) continue;
    if (button.id === 'start') {
      G.startRace();
      return;
    }
    if (button.id.startsWith('track-')) {
      G.menu.trackIndex = Number(button.id.slice(6));
      G.track = TRACKS[G.menu.trackIndex];
      return;
    }
    if (button.id.startsWith('car-')) {
      G.menu.carIndex = Number(button.id.slice(4));
    }
  }
}

function stepMenu() {
  const click = input.consumeClick();
  if (click) handleMenuClick(click);
  if (input.keys.has('Enter')) {
    input.keys.delete('Enter');
    G.startRace();
  }
  if (input.keys.has('ArrowLeft') || input.keys.has('ArrowRight')) {
    const dir = input.keys.has('ArrowLeft') ? -1 : 1;
    input.keys.delete('ArrowLeft');
    input.keys.delete('ArrowRight');
    G.menu.trackIndex = (G.menu.trackIndex + dir + TRACKS.length) % TRACKS.length;
    G.track = TRACKS[G.menu.trackIndex];
  }
}

// ------------------------------------------------------------------- loop ---

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Global keys.
  if (input.keys.has('Escape')) {
    input.keys.delete('Escape');
    if (G.screen === 'race' || G.screen === 'countdown') {
      G.prevScreen = G.screen;
      G.screen = 'paused';
    } else if (G.screen === 'paused') {
      G.screen = G.prevScreen;
    }
  }
  if (input.keys.has('KeyR')) {
    input.keys.delete('KeyR');
    if (G.screen === 'race' || G.screen === 'results' || G.screen === 'paused' || G.screen === 'countdown') {
      G.startRace();
    }
  }
  if (input.keys.has('KeyM')) {
    input.keys.delete('KeyM');
    if (G.screen === 'results' || G.screen === 'paused') {
      G.screen = 'menu';
    }
  }

  // Buttons are cleared after input handling, just before drawing re-registers
  // them: a click must be answered against the buttons the last frame drew.
  if (G.screen === 'menu') {
    stepMenu();
    clearButtons();
    drawMenu(ctx, G);
  } else if (G.screen === 'paused') {
    const click = input.consumeClick();
    if (click) {
      // Any click resumes.
      G.screen = G.prevScreen;
    }
    clearButtons();
    drawWorld(ctx, G);
    drawHud(ctx, G);
    drawPause(ctx);
  } else if (G.screen === 'countdown') {
    G.countdownT -= dt;
    if (G.countdownT <= 0) {
      G.screen = 'race';
      G.raceTime = 0;
      showMessage('GO!', 1.2);
    }
    updateCamera(G, dt);
    clearButtons();
    drawWorld(ctx, G);
    drawHud(ctx, G);
    drawCountdown(ctx, G);
  } else if (G.screen === 'race') {
    G.raceTime += dt;
    if (G.messageT > 0) G.messageT -= dt;
    stepRace(dt);
    updateCamera(G, dt);
    clearButtons();
    drawWorld(ctx, G);
    drawHud(ctx, G);
  } else if (G.screen === 'results') {
    const click = input.consumeClick();
    if (click) {
      for (const button of uiButtons) {
        if (button.id === 'again' && insideRect(click.x, click.y, button)) {
          G.startRace();
        }
      }
    }
    clearButtons();
    drawWorld(ctx, G);
    drawHud(ctx, G);
    drawResults(ctx, G);
  }

  // Screen-reader status line, updated sparingly.
  if (G.screen === 'race' || G.screen === 'countdown') {
    const player = G.racers[0];
    statusEl.textContent = `Lap ${Math.min(player.lap, RACE.laps)} of ${RACE.laps}, ${Math.round(Math.hypot(player.vx, player.vy) * 0.42)} kilometres per hour`;
  }

  requestAnimationFrame(frame);
}

// ------------------------------------------------------------ screenshot ---

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  // A deterministic screenshot scene: build the race, stage it, draw once.
  G.shotMode = shot;
  const seed = Number(params.get('seed') || 1);
  G.rng = makeRng(20261203 + seed * 7919);
  stageShot(shot, G);
  updateCamera(G, 1);
  // Cover: pull the camera wide so the whole circuit reads in one frame.
  if (shot === 'cover') G.camera.zoom = 0.5;
  clearButtons();
  drawWorld(ctx, G);
  if (shot === 'start') {
    drawHud(ctx, G);
    drawCountdown(ctx, G);
  } else if (shot === 'finish') {
    drawHud(ctx, G);
    drawResults(ctx, G);
  } else {
    drawHud(ctx, G);
  }
  document.title = `EMBER GP — shot ${shot}`;
} else {
  buildRace();
  G.screen = 'menu';
  requestAnimationFrame(frame);
}
