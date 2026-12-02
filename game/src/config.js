// EMBER GP — config.js
// Every tunable number of the game lives here, so a balance change is one edit.
// Units: world pixels, seconds. Speeds are world pixels per second.

export const VIEW = {
  width: 1280,
  height: 720,
};

export const RACE = {
  laps: 3,
  cars: 5,
  countdownSeconds: 3,
  // How long after the player finishes before the results screen shows anyway.
  resultsGraceSeconds: 6,
};

export const TRACK = {
  width: 190, // asphalt half-width is width / 2
  runoff: 70, // grass band outside the asphalt before the wall
  kerbEvery: 26, // world units between kerb stripes along the edge
};

export const CAMERA = {
  zoomSlow: 0.92, // zoom when crawling (menu / grid)
  zoomFast: 0.58, // zoom at top speed — the world rushes past
  lookAhead: 0.22, // fraction of velocity added to the camera target
};

export const PHYSICS = {
  // Drag that always applies, per second.
  drag: 0.22,
  // Extra drag on grass (off the asphalt).
  grassDrag: 1.6,
  // How fast sideways slide is scrubbed off. Low while handbraking = drift.
  grip: 9.5,
  gripHandbrake: 2.4,
  gripGrass: 4.5,
  // Steering: radians per second at full lock, scaled by speed below.
  steerRate: 2.6,
  // Steering fades as speed rises so the car stays controllable flat out.
  steerAtTopSpeed: 0.45,
  // Wall scrape: how much speed survives a scrape.
  wallKeep: 0.72,
};

export const HUD = {
  // km/h shown per world unit per second.
  kmhPerUnit: 0.42,
};
