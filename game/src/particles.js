// EMBER GP — particles.js
// The visible evidence of speed and mistakes: tyre smoke when a car drifts,
// sparks when it scrapes the wall, skid marks that stay on the asphalt.
// Everything here is cosmetic — it never changes the race, only how it reads.

export function makeParticles() {
  return {
    smoke: [], // {x, y, vx, vy, life, maxLife, size}
    sparks: [], // {x, y, vx, vy, life}
    skids: [], // {x1, y1, x2, y2, life} — fades slowly, caps itself
  };
}

const MAX_SKIDS = 420;

export function spawnSmoke(p, x, y, vx, vy, strength) {
  if (p.smoke.length > 220) p.smoke.shift();
  p.smoke.push({
    x: x + (Math.random() - 0.5) * 8,
    y: y + (Math.random() - 0.5) * 8,
    vx: vx * 0.25 + (Math.random() - 0.5) * 22,
    vy: vy * 0.25 + (Math.random() - 0.5) * 22,
    life: 0.9,
    maxLife: 0.9,
    size: 9 + Math.random() * 8 + strength * 6,
  });
}

export function spawnSparks(p, x, y, nx, ny) {
  for (let i = 0; i < 5; i += 1) {
    if (p.sparks.length > 160) p.sparks.shift();
    p.sparks.push({
      x,
      y,
      vx: nx * (60 + Math.random() * 160) + (Math.random() - 0.5) * 120,
      vy: ny * (60 + Math.random() * 160) + (Math.random() - 0.5) * 120,
      life: 0.28 + Math.random() * 0.2,
    });
  }
}

/** A skid point from one rear wheel, laid down while drifting. */
export function addSkid(p, x, y, angle) {
  const bx = Math.cos(angle);
  const by = Math.sin(angle);
  const rx = -by;
  const ry = bx;
  const back = -14;
  for (let wheel = 0; wheel < 2; wheel += 1) {
    const side = wheel === 0 ? -1 : 1;
    p.skids.push({
      x: x + bx * back + rx * side * 9,
      y: y + by * back + ry * side * 9,
      wheel,
      life: 9,
    });
  }
  if (p.skids.length > MAX_SKIDS * 2) p.skids.splice(0, p.skids.length - MAX_SKIDS * 2);
}

export function stepParticles(p, dt) {
  for (let i = p.smoke.length - 1; i >= 0; i -= 1) {
    const s = p.smoke[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.size += 14 * dt;
    if (s.life <= 0) p.smoke.splice(i, 1);
  }
  for (let i = p.sparks.length - 1; i >= 0; i -= 1) {
    const s = p.sparks[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 1 - 3 * dt;
    s.vy *= 1 - 3 * dt;
    if (s.life <= 0) p.sparks.splice(i, 1);
  }
  for (let i = p.skids.length - 1; i >= 0; i -= 1) {
    p.skids[i].life -= dt;
    if (p.skids[i].life <= 0) p.skids.splice(i, 1);
  }
}

export function drawParticles(ctx, p) {
  // Skid marks: connect consecutive points from the same wheel.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  for (let i = 1; i < p.skids.length; i += 1) {
    const a = p.skids[i - 1];
    const b = p.skids[i];
    if (a.wheel !== b.wheel) continue;
    if (Math.hypot(b.x - a.x, b.y - a.y) > 40) continue; // a jump, not a trail
    const alpha = Math.min(0.55, (a.life / 9) * 0.55);
    ctx.strokeStyle = `rgba(15,15,18,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Smoke: soft grey puffs that grow and fade.
  for (const s of p.smoke) {
    const t = s.life / s.maxLife;
    ctx.fillStyle = `rgba(210,210,205,${(t * 0.4).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sparks: short bright streaks.
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 2;
  for (const s of p.sparks) {
    ctx.globalAlpha = Math.min(1, s.life * 4);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
    ctx.stroke();
  }
  ctx.restore();
}
