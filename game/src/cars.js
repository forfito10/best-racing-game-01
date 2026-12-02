// EMBER GP — cars.js
// The cars. Three are pickable by the player; the four rivals are AI-only.
// Each car is a different silhouette and a different handling deal:
// top speed, acceleration, grip and steering trade against each other, so
// the pick changes how a corner has to be driven.

export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    driver: 'You',
    body: '#e8b13c',
    trim: '#2b2f36',
    silhouette: 'gt',
    topSpeed: 620,
    accel: 430,
    grip: 9.5,
    steer: 2.6,
    blurb: 'Balanced — quick everywhere, forgiving in the hairpin',
  },
  {
    id: 'viper',
    name: 'Viper X',
    driver: 'You',
    body: '#d8442e',
    trim: '#1c1e24',
    silhouette: 'wedge',
    topSpeed: 685,
    accel: 470,
    grip: 7.6,
    steer: 2.9,
    blurb: 'Fastest on the straights, loose at the limit — brake early',
  },
  {
    id: 'badger',
    name: 'Badger G',
    driver: 'You',
    body: '#3f7d4e',
    trim: '#22261f',
    silhouette: 'box',
    topSpeed: 575,
    accel: 400,
    grip: 11.5,
    steer: 2.4,
    blurb: 'Grippy and planted — carries speed through the sweepers',
  },
];

export const RIVALS = [
  {
    id: 'kestrel',
    name: 'Kestrel',
    driver: 'Kestrel',
    body: '#3b82c4',
    trim: '#16202c',
    silhouette: 'gt',
    topSpeed: 640,
    accel: 440,
    grip: 9.0,
    steer: 2.6,
    skill: 0.97,
    aggression: 0.55,
    blurb: 'Fast and tidy',
  },
  {
    id: 'mole',
    name: 'Mole',
    driver: 'Mole',
    body: '#8a5a2b',
    trim: '#2a1f14',
    silhouette: 'box',
    topSpeed: 600,
    accel: 410,
    grip: 11.0,
    steer: 2.4,
    skill: 0.93,
    aggression: 0.4,
    blurb: 'Slow in, fast out',
  },
  {
    id: 'heron',
    name: 'Heron',
    driver: 'Heron',
    body: '#c4c9d1',
    trim: '#33383f',
    silhouette: 'wedge',
    topSpeed: 665,
    accel: 455,
    grip: 8.0,
    steer: 2.8,
    skill: 0.95,
    aggression: 0.7,
    blurb: 'Darty on the straights',
  },
  {
    id: 'fox',
    name: 'Fox',
    driver: 'Fox',
    body: '#c46a9e',
    trim: '#2c1620',
    silhouette: 'gt',
    topSpeed: 625,
    accel: 435,
    grip: 9.8,
    steer: 2.7,
    skill: 0.99,
    aggression: 0.85,
    blurb: 'The one to beat',
  },
];

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

/**
 * Draw one car, top-down, at world position (x, y) facing `angle`.
 * Silhouettes differ by shape: the wedge is a dart, the GT a long-nose coupe,
 * the box a short hatch — so rivals are told apart at a glance, not by colour.
 */
export function drawCar(ctx, car, x, y, angle, opts = {}) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  const drift = opts.drift || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Soft shadow under the car.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L * 0.55, W * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body, by silhouette.
  ctx.fillStyle = car.body;
  ctx.strokeStyle = car.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (car.silhouette === 'wedge') {
    ctx.moveTo(L * 0.52, 0);
    ctx.lineTo(L * 0.28, -W * 0.5);
    ctx.lineTo(-L * 0.42, -W * 0.46);
    ctx.quadraticCurveTo(-L * 0.52, 0, -L * 0.42, W * 0.46);
    ctx.lineTo(L * 0.28, W * 0.5);
    ctx.closePath();
  } else if (car.silhouette === 'box') {
    ctx.moveTo(L * 0.4, -W * 0.42);
    ctx.lineTo(L * 0.48, -W * 0.2);
    ctx.lineTo(L * 0.48, W * 0.2);
    ctx.lineTo(L * 0.4, W * 0.42);
    ctx.lineTo(-L * 0.44, W * 0.44);
    ctx.quadraticCurveTo(-L * 0.52, 0, -L * 0.44, -W * 0.44);
    ctx.closePath();
  } else {
    // GT coupe: long nose, tapered tail.
    ctx.moveTo(L * 0.5, 0);
    ctx.lineTo(L * 0.34, -W * 0.44);
    ctx.lineTo(-L * 0.3, -W * 0.5);
    ctx.lineTo(-L * 0.46, -W * 0.34);
    ctx.lineTo(-L * 0.46, W * 0.34);
    ctx.lineTo(-L * 0.3, W * 0.5);
    ctx.lineTo(L * 0.34, W * 0.44);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // Cabin glass.
  ctx.fillStyle = 'rgba(20,26,34,0.9)';
  ctx.beginPath();
  if (car.silhouette === 'wedge') {
    ctx.moveTo(L * 0.22, -W * 0.26);
    ctx.lineTo(-L * 0.12, -W * 0.3);
    ctx.lineTo(-L * 0.16, W * 0.3);
    ctx.lineTo(L * 0.22, W * 0.26);
  } else {
    ctx.moveTo(L * 0.16, -W * 0.3);
    ctx.lineTo(-L * 0.18, -W * 0.32);
    ctx.lineTo(-L * 0.2, W * 0.32);
    ctx.lineTo(L * 0.16, W * 0.3);
  }
  ctx.closePath();
  ctx.fill();
  // Spoiler at the tail — wider on the wedge, chunky on the box.
  ctx.fillStyle = car.trim;
  const spoilerW = car.silhouette === 'wedge' ? W * 1.06 : W * 0.9;
  ctx.fillRect(-L * 0.52, -spoilerW / 2, 5, spoilerW);
  // Headlights at the nose.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(L * 0.44, -W * 0.32, 4, 5);
  ctx.fillRect(L * 0.44, W * 0.32 - 5, 4, 5);
  // Brake lights flare when the car is braking.
  if (opts.braking) {
    ctx.fillStyle = '#ff2e1f';
    ctx.fillRect(-L * 0.52, -W * 0.34, 4, 6);
    ctx.fillRect(-L * 0.52, W * 0.34 - 6, 4, 6);
  }
  // Drift angle hint: the car yaws a touch more than its velocity.
  if (drift > 0.12) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-L * 0.3, 0);
    ctx.lineTo(-L * 0.62, drift * 40);
    ctx.stroke();
  }
  ctx.restore();
  // Driver name tag above the car, only when asked (race view, not menu).
  if (opts.label) {
    ctx.save();
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const tw = ctx.measureText(car.driver).width + 10;
    ctx.fillRect(x - tw / 2, y - 34, tw, 17);
    ctx.fillStyle = opts.isPlayer ? '#ffd34d' : '#ffffff';
    ctx.fillText(car.driver, x, y - 21);
    ctx.restore();
  }
}
