import { isShaking, type World, type Point, type Block } from '@/lib/survival-world';
import {
  drawBuilding, drawCivilian, drawEnemyBot, drawFlame, drawHelicopter,
  drawLootCrate, drawShelter, drawSoldier, drawTable, drawTank, drawTree,
  type Palette,
} from './sprites';

export type { Palette } from './sprites';
export type Camera = { x: number; y: number; scale: number; width: number; height: number };
const DEPTH = 0.65;
export function screenToWorld(x: number, y: number, c: Camera): Point {
  return { x: (x - c.width / 2) / c.scale + c.x, y: (y - c.height * 0.52) / (c.scale * DEPTH) + c.y };
}

export function drawWorld(ctx: CanvasRenderingContext2D, w: World, c: Camera, p: Palette, reduced: boolean): void {
  const W = c.width;
  const H = c.height;
  const t = w.time;
  const shake = isShaking(w) && !reduced ? Math.sin(t * 65) * 3 : 0;
  ctx.clearRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, p.grass);
  sky.addColorStop(1, p.ground);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 - c.x * c.scale + shake, H * 0.52 - c.y * DEPTH * c.scale);
  ctx.scale(c.scale, c.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const rect = (x: number, y: number, ww: number, hh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y * DEPTH, ww, hh * DEPTH);
  };
  const label = (text: string, x: number, y: number, color = p.ink, size = 13) => {
    ctx.font = `800 ${size}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y * DEPTH);
  };
  const point = (pos: Point): Point => ({ x: pos.x, y: pos.y * DEPTH });
  const groundPatch = (x: number, y: number, size: number) => {
    ctx.strokeStyle = p.leafLight;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.48;
    for (let blade = 0; blade < 3; blade++) {
      ctx.beginPath();
      ctx.moveTo(x + blade * 4, y * DEPTH);
      ctx.lineTo(x + blade * 4 - 3 + blade * 2, y * DEPTH - size - blade * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  // Bright, textured ground; every visible object is drawn locally with Canvas.
  rect(0, 0, w.width, w.height, w.mode === 'fire' ? p.tile : p.grass);
  for (let y = 30; y < w.height; y += 68) {
    for (let x = 30; x < w.width; x += 73) {
      const ox = (y * 17) % 39;
      groundPatch(x + ox, y, 5 + ((x + y) % 5));
      if ((x + y) % 4 === 0) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = p.muted;
        ctx.beginPath();
        ctx.ellipse(x + 18, (y + 17) * DEPTH, 7, 4, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  if (w.mode === 'fire') {
    rect(120, 250, 1810, 1140, p.roof);
    for (let y = 260; y < 1380; y += 64) {
      for (let x = 140; x < 1900; x += 64) {
        ctx.globalAlpha = 0.18;
        rect(x, y, 60, 2, p.line);
        rect(x, y, 2, 60, p.line);
        ctx.globalAlpha = 1;
      }
    }
    rect(1920, 500, 165, 1000, p.road);
    for (let y = 550; y < 1400; y += 36) rect(1930, y, 145, 7, p.roadLine);
    label('OUTDOOR STAIRS', 2010, 450, p.paper, 15);
    label('EXIT →', 1820, 1360, p.safe, 24);
    rect(50, 1460, 2300, 210, p.road);
    for (let x = 70; x < 2350; x += 100) rect(x, 1560, 45, 6, p.roadLine);
  } else {
    // Roads have pale sidewalks, dark asphalt and dashed yellow center lines.
    for (const x of [470, 1040, 1610, 2180]) {
      rect(x - 10, 0, 180, w.height, p.line);
      rect(x, 0, 160, w.height, p.road);
      rect(x + 3, 0, 4, w.height, p.muted);
      rect(x + 153, 0, 4, w.height, p.muted);
      for (let y = 0; y < 1800; y += 90) rect(x + 75, y, 7, 39, p.roadLine);
    }
    for (const y of [150, 620, 1070, 1510]) {
      rect(0, y - 10, 2400, 115, p.line);
      rect(0, y, 2400, 95, p.road);
      rect(0, y + 3, 2400, 4, p.muted);
      rect(0, y + 88, 2400, 4, p.muted);
      for (let x = 0; x < 2400; x += 110) rect(x, y + 43, 48, 6, p.roadLine);
    }
  }

  if (w.mode === 'flood') {
    rect(1020, 700, 350, 150, p.water);
    for (let i = 0; i < 20; i++) {
      ctx.globalAlpha = 0.35;
      rect(1040 + i * 15, 710 + Math.sin(t * 2 + i) * 12, 10, 110, p.paper);
    }
    ctx.globalAlpha = 1;
    if (!w.bridgeBroken) {
      rect(990, 725, 420, 70, p.wood);
      for (let x = 1000; x < 1400; x += 25) rect(x, 730, 4, 60, p.line);
    } else {
      rect(990, 725, 80, 70, p.wood);
      rect(1330, 725, 80, 70, p.wood);
      label('⚠', 1200, 720, p.danger, 30);
    }
    label(w.bridgeBroken ? 'BRIDGE CLOSED' : 'WEAK BRIDGE', 1190, 690, p.danger, 15);
    ctx.globalAlpha = 0.52;
    rect(0, 0, 2400, w.water, p.water);
    ctx.globalAlpha = 1;
    for (let x = 0; x < 2400; x += 100) {
      ctx.strokeStyle = p.paper;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, w.water * DEPTH);
      ctx.quadraticCurveTo(x + 30, (w.water + Math.sin(t + x) * 12) * DEPTH, x + 65, w.water * DEPTH);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const nodes: Array<{ y: number; draw: () => void }> = [];
  const addBlock = (b: Block, index: number) => {
    const offset = b.kind === 'building' ? Math.sin(t * 30 + b.x) * (isShaking(w) && !reduced ? 4 : 0) : 0;
    const x = b.x + offset;
    const y = b.y * DEPTH;
    const z = b.height;
    if (b.kind === 'pole') {
      ctx.strokeStyle = p.wood;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - z);
      ctx.moveTo(x - 31, y - z + 8);
      ctx.lineTo(x + 31, y - z + 8);
      ctx.stroke();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 31, y - z + 8);
      ctx.lineTo(x + 90, y - z + 20);
      ctx.stroke();
      label('⚡ DANGER', x + 54, b.y - 130, p.danger, 14);
      return;
    }
    if (b.kind === 'lift') {
      ctx.fillStyle = p.metal;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 3;
      ctx.fillRect(x, y - z, b.w, b.h * DEPTH + z);
      ctx.strokeRect(x, y - z, b.w, b.h * DEPTH + z);
      ctx.fillStyle = p.rubber;
      ctx.fillRect(x + 12, y + 4, b.w - 24, b.h * DEPTH - 4);
      label('✕ NO LIFT', x + b.w / 2, b.y - 135, p.danger, 16);
      return;
    }
    if (b.kind === 'wall') {
      const base = (b.y + b.h) * DEPTH;
      const top = base - z;
      ctx.fillStyle = p.wall;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 2.5;
      ctx.fillRect(x, top, b.w, base - top);
      ctx.strokeRect(x, top, b.w, base - top);
      ctx.fillStyle = p.roofLight;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + b.w, top);
      ctx.lineTo(x + b.w + 14, top - 12);
      ctx.lineTo(x + 14, top - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
    drawBuilding(ctx, b, p, offset, index);
  };

  w.blocks.forEach((block, index) => nodes.push({ y: block.y + block.h, draw: () => addBlock(block, index) }));
  nodes.push({ y: w.safe.y, draw: () => drawShelter(ctx, point(w.safe), p, t, reduced) });

  // Trees, shrubs and crates create the lush toy-city look without image downloads.
  if (w.mode !== 'fire') {
    const trees = [
      { x: 95, y: 410 }, { x: 390, y: 440 }, { x: 735, y: 390 }, { x: 925, y: 520 },
      { x: 1360, y: 400 }, { x: 1880, y: 450 }, { x: 2310, y: 380 }, { x: 120, y: 940 },
      { x: 720, y: 920 }, { x: 1320, y: 960 }, { x: 1880, y: 940 }, { x: 2290, y: 1320 },
      { x: 340, y: 1380 }, { x: 850, y: 1410 }, { x: 1430, y: 1430 },
    ];
    trees.forEach((tree, index) => nodes.push({ y: tree.y, draw: () => drawTree(ctx, tree.x, tree.y * DEPTH, p, 0.8 + (index % 3) * 0.1) }));
  }

  for (const gear of w.gear) {
    if (!gear.taken) nodes.push({ y: gear.y, draw: () => drawLootCrate(ctx, { ...gear, y: gear.y * DEPTH }, p) });
  }
  for (const table of w.tables) nodes.push({ y: table.y + 12, draw: () => drawTable(ctx, point(table), p) });

  if (w.mode === 'war') {
    for (let i = 0; i < 2; i++) {
      const x = 550 + i * 1080;
      const y = 255 + (t * 45 + i * 530) % 1100;
      nodes.push({ y, draw: () => drawTank(ctx, x, y * DEPTH, p, i) });
    }
  }

  for (const person of w.people) {
    if (person.state === 'safe') continue;
    nodes.push({
      y: person.y,
      draw: () => {
        drawCivilian(ctx, point(person), p, person.name, t, person.state === 'following', person.state === 'following');
        if (person.state === 'waiting') {
          label('RESCUE', person.x, person.y - 240, p.danger, 14);
          label(person.name, person.x, person.y + 35, p.paper, 13);
        }
      },
    });
  }

  for (const enemy of w.enemies) {
    nodes.push({
      y: enemy.y,
      draw: () => {
        if (enemy.kind === 'snake') {
          const y = enemy.y * DEPTH;
          ctx.strokeStyle = enemy.stunned > 0 ? p.muted : p.uniformDark;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(enemy.x - 29, y);
          ctx.bezierCurveTo(enemy.x - 15, y - 26, enemy.x + 7, y + 21, enemy.x + 29, y - 3);
          ctx.stroke();
          ctx.fillStyle = p.uniform;
          ctx.beginPath();
          ctx.ellipse(enemy.x + 31, y - 6, 10, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          drawEnemyBot(ctx, enemy.x, enemy.y * DEPTH, p, t, enemy.stunned > 0);
          label(enemy.stunned > 0 ? 'DIZZY' : 'ENEMY BOT', enemy.x, enemy.y - 260, enemy.stunned > 0 ? p.roadLine : p.danger, 12);
        }
      },
    });
  }

  nodes.push({
    y: w.player.y,
    draw: () => {
      drawSoldier(ctx, point(w.player), p, {
        time: t,
        moving: w.moving,
        facing: w.facing,
        cover: w.cover > 0,
        rifle: w.mode === 'war',
        shield: w.inventory.includes('shield'),
        stick: w.inventory.includes('stick'),
        boat: w.mode === 'flood' && w.inventory.includes('boat'),
        reduced,
      });
      label('YOU', w.player.x, w.player.y - 310, p.paper, 13);
    },
  });
  nodes.sort((a, b) => a.y - b.y).forEach(node => node.draw());

  for (const flame of w.flames) drawFlame(ctx, flame.x, flame.y * DEPTH, p, t);

  for (const hazard of w.hazards) {
    const x = hazard.x;
    const y = hazard.y * DEPTH;
    ctx.strokeStyle = p.danger;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 + Math.sin(t * 8) * 5, 56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (hazard.age < 2) {
      label('!', x, hazard.y, p.danger, 31);
      const fallY = y - (2 - hazard.age) * 210;
      if (w.mode === 'war') {
        ctx.save();
        ctx.translate(x, fallY);
        ctx.rotate(0.18);
        ctx.fillStyle = p.rubber;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 27, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.danger;
        ctx.fillRect(-12, -5, 24, 8);
        ctx.beginPath();
        ctx.moveTo(-12, 15);
        ctx.lineTo(-25, 29);
        ctx.lineTo(-8, 25);
        ctx.moveTo(12, 15);
        ctx.lineTo(25, 29);
        ctx.lineTo(8, 25);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = p.muted;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(x - 15, fallY - 12, 30, 24);
        ctx.strokeRect(x - 15, fallY - 12, 30, 24);
      }
    } else {
      ctx.globalAlpha = Math.max(0, 3.2 - hazard.age);
      if (w.mode === 'war') {
        ctx.fillStyle = p.fire;
        ctx.strokeStyle = p.danger;
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let ray = 0; ray < 20; ray++) {
          const angle = ray * Math.PI / 10;
          const radius = ray % 2 ? 34 : 72;
          const rx = x + Math.cos(angle) * radius;
          const ry = y + Math.sin(angle) * radius * 0.65;
          if (ray === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.paper;
        ctx.beginPath();
        ctx.ellipse(x, y, 25, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  if (w.effect > 0) {
    label(w.mode === 'fire' ? 'CLEAR!' : 'DODGE! ★', w.player.x + 50, w.player.y - 105, p.roadLine, 20);
  }
  if (w.mode === 'war') {
    const x = (t * 100) % 2700 - 150;
    const y = 350 + Math.sin(t * 0.3) * 130;
    drawHelicopter(ctx, x, y * DEPTH - 190, p, t, reduced);
  }
  ctx.restore();

  // Compact live mini-map with clear player, rescue and safe-zone markers.
  const mw = Math.min(142, W * 0.3);
  const mh = mw * 0.72;
  const mx = W - mw - 12;
  const my = 12;
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = p.ink;
  ctx.beginPath();
  ctx.roundRect(mx - 6, my - 6, mw + 12, mh + 36, 10);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.grass;
  ctx.fillRect(mx, my, mw, mh);
  const mini = (v: Point) => ({ x: mx + v.x / w.width * mw, y: my + v.y / w.height * mh });
  for (const b of w.blocks) {
    ctx.fillStyle = p.muted;
    const v = mini(b);
    ctx.fillRect(v.x, v.y, Math.max(2, b.w / w.width * mw), Math.max(2, b.h / w.height * mh));
  }
  for (const person of w.people) {
    if (person.state === 'waiting') {
      const v = mini(person);
      ctx.fillStyle = p.fire;
      ctx.fillRect(v.x - 2, v.y - 2, 5, 5);
    }
  }
  for (const [pt, color, size] of [[w.safe, p.safe, 6], [w.player, p.paper, 5]] as const) {
    const v = mini(pt);
    ctx.fillStyle = color;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(v.x, v.y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = p.paper;
  ctx.textAlign = 'center';
  ctx.font = '700 10px "DM Sans", sans-serif';
  ctx.fillText('YOU ●   SAFE ●', mx + mw / 2, my + mh + 20);
}
