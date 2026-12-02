// EMBER GP — render.js
// Everything the player sees: the track and cars in the world, the HUD in
// screen space, the menu, the start lights and the results. The HUD lives in
// the top bar and the corners, never over the road, and stays readable when
// the screenshots shrink to a contact sheet.
//
// Menu buttons register themselves in `uiButtons` each frame they are drawn,
// so main.js can answer a click by id without knowing the layout.

import { CAMERA, HUD, RACE, TRACK, VIEW } from './config.js';
import { CAR_LENGTH, drawCar } from './cars.js';
import { pointAt } from './tracks.js';
import { drawParticles } from './particles.js';
import { makeRng } from './random.js';

export const uiButtons = [];

/** A button the menu draws and main.js can click: {id, x, y, w, h}. */
export function registerButton(id, x, y, w, h) {
  uiButtons.push({ id, x, y, w, h });
}

export function clearButtons() {
  uiButtons.length = 0;
}

// ---------------------------------------------------------------- camera ---

/** Smooth-follow camera: sits on the player, looks a little way down the road,
 *  and zooms out as speed rises so the speed is visible in the frame. */
export function updateCamera(G, dt) {
  const player = G.racers[0];
  const speed = Math.hypot(player.vx, player.vy);
  const targetZoom = CAMERA.zoomSlow + (CAMERA.zoomFast - CAMERA.zoomSlow) * Math.min(1, speed / 620);
  const tx = player.x + player.vx * CAMERA.lookAhead;
  const ty = player.y + player.vy * CAMERA.lookAhead;
  const k = Math.min(1, dt * 5);
  G.camera.x += (tx - G.camera.x) * k;
  G.camera.y += (ty - G.camera.y) * k;
  G.camera.zoom += (targetZoom - G.camera.zoom) * Math.min(1, dt * 2.5);
  G.camera.speed = speed;
}

function applyCamera(ctx, G) {
  const { width, height } = VIEW;
  ctx.translate(width / 2, height / 2);
  ctx.scale(G.camera.zoom, G.camera.zoom);
  ctx.translate(-G.camera.x, -G.camera.y);
}

// ------------------------------------------------------------------ decor ---

// One decor set per track, built once from a fixed seed so every run agrees.
const decorCache = new Map();

function decorFor(track) {
  if (decorCache.has(track.id)) return decorCache.get(track.id);
  let seed = 7;
  for (const ch of track.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = makeRng(seed);
  const items = [];
  const pts = track.points;
  // World bounds from the centreline.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  for (let i = 0; i < 900 && items.length < 240; i += 1) {
    const x = minX - 260 + rng() * (maxX - minX + 520);
    const y = minY - 260 + rng() * (maxY - minY + 520);
    let near = Infinity;
    for (const p of pts) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < near) near = d;
    }
    if (near < TRACK.width / 2 + TRACK.runoff + 46) continue;
    items.push({
      x,
      y,
      r: 12 + rng() * 26,
      kind: track.decor === 'dune' ? (rng() < 0.45 ? 'cactus' : 'rock') : (rng() < 0.6 ? 'tree' : 'rock'),
      shade: rng(),
    });
  }
  decorCache.set(track.id, items);
  return items;
}

function drawDecor(ctx, track) {
  for (const item of decorFor(track)) {
    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.kind === 'tree') {
      ctx.fillStyle = item.shade < 0.5 ? '#2c4a22' : '#37592a';
      ctx.beginPath();
      ctx.arc(0, 0, item.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(-item.r * 0.3, -item.r * 0.3, item.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'cactus') {
      ctx.strokeStyle = '#4d7a35';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, item.r);
      ctx.lineTo(0, -item.r);
      ctx.moveTo(0, 0);
      ctx.lineTo(-item.r * 0.7, -item.r * 0.4);
      ctx.moveTo(0, -item.r * 0.2);
      ctx.lineTo(item.r * 0.7, -item.r * 0.6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#6f6a5e';
      ctx.beginPath();
      ctx.ellipse(0, 0, item.r, item.r * 0.7, item.shade * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------- track draw ---

function offsetPath(track, side) {
  // A polyline parallel to the centreline, offset to one side.
  const pts = track.points;
  const out = [];
  const off = side * (TRACK.width / 2);
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    out.push([p.x - Math.sin(p.angle) * off, p.y + Math.cos(p.angle) * off]);
  }
  return out;
}

function strokePath(ctx, path, close) {
  ctx.beginPath();
  ctx.moveTo(path[0][0], path[0][1]);
  for (let i = 1; i < path.length; i += 1) ctx.lineTo(path[i][0], path[i][1]);
  if (close) ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx, track) {
  const pts = track.points;
  const centre = pts.map((p) => [p.x, p.y]);

  // Asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = track.asphalt;
  ctx.lineWidth = TRACK.width;
  strokePath(ctx, centre, true);

  // Subtle centre dashes so the direction of travel reads.
  ctx.strokeStyle = 'rgba(240,240,230,0.16)';
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 44]);
  strokePath(ctx, centre, true);
  ctx.setLineDash([]);

  // Kerbs: red/white stripes on both edges.
  for (const side of [-1, 1]) {
    const edge = offsetPath(track, side);
    ctx.strokeStyle = track.kerbA;
    ctx.lineWidth = 11;
    ctx.setLineDash([TRACK.kerbEvery, TRACK.kerbEvery]);
    ctx.lineDashOffset = 0;
    strokePath(ctx, edge, true);
    ctx.strokeStyle = track.kerbB;
    ctx.lineDashOffset = TRACK.kerbEvery;
    strokePath(ctx, edge, true);
    ctx.setLineDash([]);
  }

  // Start/finish: a checkered band across the asphalt at s = 0.
  const start = pointAt(track, 0);
  const half = TRACK.width / 2;
  const rows = 2;
  const cols = 10;
  const cellW = (TRACK.width / cols);
  const cellH = 13;
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
      ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------ world draw ---

export function drawWorld(ctx, G) {
  const track = G.track;
  ctx.save();
  applyCamera(ctx, G);
  // Grass background, with a mown checker of darker squares for texture.
  // Drawn in world space so it always covers the camera's whole view.
  const vw = VIEW.width / G.camera.zoom;
  const vh = VIEW.height / G.camera.zoom;
  ctx.fillStyle = track.grass;
  ctx.fillRect(G.camera.x - vw / 2 - 20, G.camera.y - vh / 2 - 20, vw + 40, vh + 40);
  const cell = 420;
  ctx.fillStyle = track.grassDark;
  const x0 = Math.floor((G.camera.x - vw / 2) / cell) * cell;
  const y0 = Math.floor((G.camera.y - vh / 2) / cell) * cell;
  for (let x = x0; x < G.camera.x + vw / 2; x += cell) {
    for (let y = y0; y < G.camera.y + vh / 2; y += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) ctx.fillRect(x, y, cell, cell);
    }
  }
  drawDecor(ctx, track);
  drawTrack(ctx, track);
  drawParticles(ctx, G.particles);
  // Cars, furthest first so the leader draws on top in a pack.
  const order = G.racers.slice().sort((a, b) => a.progress - b.progress);
  for (const racer of order) {
    drawCar(ctx, racer.car, racer.x, racer.y, racer.angle, {
      drift: racer.drift,
      braking: racer.braking,
      label: true,
      isPlayer: racer === G.racers[0],
    });
  }
  ctx.restore();

  // Speed lines at the screen edges when the player is flat out.
  const speed = G.camera.speed || 0;
  if (speed > 430 && (G.screen === 'race' || G.screen === 'countdown')) {
    const strength = Math.min(1, (speed - 430) / 220);
    ctx.save();
    ctx.globalAlpha = strength * 0.35;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      const edge = i % 4;
      const t = ((i * 97 + (G.raceTime || 0) * 900) % 720) / 720;
      const len = 26 + strength * 40;
      if (edge === 0) {
        ctx.beginPath(); ctx.moveTo(8, t * 720); ctx.lineTo(8 + len, t * 720); ctx.stroke();
      } else if (edge === 1) {
        ctx.beginPath(); ctx.moveTo(1272, t * 720); ctx.lineTo(1272 - len, t * 720); ctx.stroke();
      } else if (edge === 2) {
        ctx.beginPath(); ctx.moveTo(t * 1280, 8); ctx.lineTo(t * 1280, 8 + len); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(t * 1280, 712); ctx.lineTo(t * 1280, 712 - len); ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------- HUD ---

/** mm:ss.t for race times. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  if (seconds <= 0) return '0:00.0';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Positions right now, best progress first. */
export function standings(G) {
  return G.racers.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.fillStyle = `rgba(12,14,18,${alpha})`;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The race HUD: top bar (lap, position, speed, time) + tower + minimap. */
export function drawHud(ctx, G) {
  const player = G.racers[0];
  const speed = Math.hypot(player.vx, player.vy);
  const kmh = Math.round(speed * HUD.kmhPerUnit);
  const order = standings(G);
  const pos = order.indexOf(player) + 1;
  const lapShown = Math.min(player.lap, RACE.laps);

  // Top bar.
  panel(ctx, 12, 10, 1256, 64, 0.78);
  ctx.save();
  ctx.textBaseline = 'middle';
  // Lap counter, left.
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${lapShown}/${RACE.laps}`, 30, 42);
  ctx.fillStyle = '#cfd3d8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(G.track.name.toUpperCase(), 30, 62 - 14 + 8);
  // Position, centre-left.
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(ordinal(pos), 330, 42);
  ctx.fillStyle = '#cfd3d8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`of ${G.racers.length}`, 330, 62);
  // Race clock + best lap, centre.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(formatTime(G.raceTime), 560, 40);
  ctx.fillStyle = '#9aa0a8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`BEST ${player.bestLap ? formatTime(player.bestLap) : '--:--.-'}`, 560, 62);
  // Speed readout, right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, 1150, 44);
  ctx.fillStyle = '#9aa0a8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('km/h', 1215, 46);
  // Speed bar under the number.
  const barW = 150;
  const frac = Math.min(1, speed / player.car.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(1065, 62, barW, 6);
  ctx.fillStyle = frac > 0.92 ? '#ff5a3c' : '#ffd34d';
  ctx.fillRect(1065, 62, barW * frac, 6);
  ctx.restore();

  // Position tower, right edge.
  const towerX = 1092;
  let towerY = 88;
  panel(ctx, towerX, towerY, 176, 30 + order.length * 24, 0.72);
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#9aa0a8';
  ctx.fillText('POSITIONS', towerX + 12, towerY + 15);
  order.forEach((racer, i) => {
    const y = towerY + 30 + i * 24 + 10;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = racer === player ? '#ffd34d' : '#e8eaec';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, towerX + 12, y);
    ctx.fillStyle = racer.car.body;
    ctx.fillRect(towerX + 30, y - 5, 14, 10);
    ctx.fillStyle = racer === player ? '#ffd34d' : '#e8eaec';
    ctx.fillText(racer.car.driver, towerX + 52, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '13px system-ui, sans-serif';
    if (racer.finished) {
      ctx.fillText(formatTime(racer.finishTime), towerX + 164, y);
    } else if (i > 0) {
      const gap = (order[0].progress - racer.progress) / 620;
      ctx.fillText(`+${gap.toFixed(1)}s`, towerX + 164, y);
    } else {
      ctx.fillText('LEADER', towerX + 164, y);
    }
  });
  ctx.restore();

  // Minimap, bottom-right: the track shape with a dot per car.
  const mapW = 210;
  const mapH = 150;
  const mapX = VIEW.width - mapW - 14;
  const mapY = VIEW.height - mapH - 14;
  panel(ctx, mapX, mapY, mapW, mapH, 0.72);
  const pts = G.track.points;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((mapW - 24) / (maxX - minX), (mapH - 24) / (maxY - minY));
  const ox = mapX + (mapW - (maxX - minX) * scale) / 2;
  const oy = mapY + (mapH - (maxY - minY) * scale) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = ox + (p.x - minX) * scale;
    const y = oy + (p.y - minY) * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick on the minimap.
  const start = pts[0];
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(ox + (start.x - minX) * scale - 3, oy + (start.y - minY) * scale - 3, 6, 6);
  for (const racer of G.racers) {
    ctx.fillStyle = racer.car.body;
    ctx.strokeStyle = racer === player ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = racer === player ? 2 : 1;
    ctx.beginPath();
    ctx.arc(ox + (racer.x - minX) * scale, oy + (racer.y - minY) * scale, racer === player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Off-track warning, bottom centre.
  if (player.offTrack && G.screen === 'race') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffb03c';
    ctx.fillText('OFF TRACK — BACK ON THE ASPHALT!', VIEW.width / 2, VIEW.height - 30);
    ctx.restore();
  }

  // Centre message (GO!, FINAL LAP, LAP 2...).
  if (G.message && G.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.messageT * 2);
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 12;
    ctx.fillText(G.message, VIEW.width / 2, 150);
    ctx.restore();
  }
}

// ---------------------------------------------------------- start lights ---

/** The 3-2-1-GO lights over the track at the start. */
export function drawCountdown(ctx, G) {
  const t = G.countdownT;
  const lit = t <= 0 ? 3 : 3 - Math.floor(t);
  const cx = VIEW.width / 2;
  const cy = 210;
  panel(ctx, cx - 130, cy - 42, 260, 84, 0.85);
  for (let i = 0; i < 3; i += 1) {
    const x = cx - 76 + i * 76;
    const on = i < lit;
    ctx.save();
    ctx.fillStyle = on ? '#ff2e1f' : '#3a1512';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, cy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (on) {
      ctx.fillStyle = 'rgba(255,80,60,0.35)';
      ctx.beginPath();
      ctx.arc(x, cy, 33, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (t <= 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillStyle = '#7dff6a';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 14;
    ctx.fillText('GO!', cx, cy + 110);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ menu ---

function drawMiniTrack(ctx, track, x, y, w, h) {
  const pts = track.points;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min(w / (maxX - minX), h / (maxY - minY));
  const ox = x + (w - (maxX - minX) * scale) / 2;
  const oy = y + (h - (maxY - minY) * scale) / 2;
  ctx.save();
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = ox + (p.x - minX) * scale;
    const py = oy + (p.y - minY) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(ox + (pts[0].x - minX) * scale - 3, oy + (pts[0].y - minY) * scale - 3, 6, 6);
  ctx.restore();
}

export function drawMenu(ctx, G) {
  const { TRACKS } = G.menuData;
  const { PLAYER_CARS } = G.menuData;
  ctx.save();
  // Backdrop: dark asphalt gradient with a faint track ghost.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#171a20');
  grad.addColorStop(1, '#0c0e12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.globalAlpha = 0.10;
  drawMiniTrack(ctx, G.track, 240, 90, 800, 540);
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER GP', VIEW.width / 2, 92);
  ctx.fillStyle = '#e8eaec';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Five cars. Three laps. One finish line that means something.', VIEW.width / 2, 126);

  // Track cards.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9aa0a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR TRACK', 90, 168);
  TRACKS.forEach((track, i) => {
    const x = 90 + i * 560;
    const y = 180;
    const selected = G.menu.trackIndex === i;
    panel(ctx, x, y, 530, 190, selected ? 0.95 : 0.6);
    if (selected) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, 530, 190, 10);
      ctx.stroke();
    }
    drawMiniTrack(ctx, track, x + 24, y + 22, 200, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(track.name, x + 250, y + 52);
    ctx.fillStyle = '#cfd3d8';
    ctx.font = '15px system-ui, sans-serif';
    const words = track.tagline.split(' ');
    let line = '';
    let ly = y + 84;
    for (const word of words) {
      if ((line + word).length > 34) {
        ctx.fillText(line, x + 250, ly);
        ly += 20;
        line = '';
      }
      line += `${word} `;
    }
    ctx.fillText(line, x + 250, ly);
    registerButton(`track-${i}`, x, y, 530, 190);
  });

  // Car cards.
  ctx.fillStyle = '#9aa0a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR CAR', 90, 412);
  PLAYER_CARS.forEach((car, i) => {
    const x = 90 + i * 370;
    const y = 424;
    const selected = G.menu.carIndex === i;
    panel(ctx, x, y, 350, 164, selected ? 0.95 : 0.6);
    if (selected) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, 350, 164, 10);
      ctx.stroke();
    }
    drawCar(ctx, car, x + 175, y + 52, 0, {});
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(car.name, x + 175, y + 96);
    ctx.fillStyle = '#cfd3d8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(car.blurb, x + 175, y + 118);
    // Stat bars: speed / grip.
    const bar = (label, frac, by) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9aa0a8';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(label, x + 24, by);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 74, by - 8, 200, 7);
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(x + 74, by - 8, 200 * frac, 7);
    };
    bar('SPEED', car.topSpeed / 700, y + 136);
    bar('GRIP', car.grip / 12, y + 154);
    ctx.textAlign = 'left';
    registerButton(`car-${i}`, x, y, 350, 164);
  });

  // Start button.
  const bx = VIEW.width / 2 - 160;
  const by = 606;
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.roundRect(bx, by, 320, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#17110a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE', VIEW.width / 2, by + 37);
  registerButton('start', bx, by, 320, 56);

  ctx.fillStyle = '#9aa0a8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · Space handbrake-drift · R restart · Esc pause · Click to choose', VIEW.width / 2, 692);
  ctx.restore();
}

// --------------------------------------------------------------- results ---

export function drawResults(ctx, G) {
  const order = standings(G);
  const player = G.racers[0];
  const pos = order.indexOf(player) + 1;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,13,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 90, 600, 500, 0.96);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(pos).toUpperCase()}`, 640, 160);
  ctx.fillStyle = '#cfd3d8';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`${G.track.name} · ${RACE.laps} laps · ${G.racers.length} cars`, 640, 192);

  ctx.textAlign = 'left';
  let y = 232;
  order.forEach((racer, i) => {
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = racer === player ? '#ffd34d' : '#ffffff';
    ctx.fillText(`${i + 1}`, 380, y);
    ctx.fillStyle = racer.car.body;
    ctx.fillRect(416, y - 13, 18, 13);
    ctx.fillStyle = racer === player ? '#ffd34d' : '#e8eaec';
    ctx.fillText(racer.car.driver, 446, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfd3d8';
    ctx.font = '17px system-ui, sans-serif';
    const lapText = racer.lapTimes.length > 0
      ? `best ${formatTime(racer.bestLap)}`
      : '—';
    ctx.fillText(racer.finished ? `${formatTime(racer.finishTime)}  ·  ${lapText}` : 'did not finish', 900, y);
    ctx.textAlign = 'left';
    y += 34;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa0a8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Your best lap ${formatTime(player.bestLap)} · total ${formatTime(player.finishTime || G.raceTime)}`, 640, y + 14);
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to race again · M to change track', 640, y + 52);
  registerButton('again', 480, y + 66, 320, 44);
  ctx.fillStyle = 'rgba(255,211,77,0.15)';
  ctx.beginPath();
  ctx.roundRect(480, y + 66, 320, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN', 640, y + 95);
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,13,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.fillStyle = '#cfd3d8';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Esc to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 30);
  ctx.restore();
}
