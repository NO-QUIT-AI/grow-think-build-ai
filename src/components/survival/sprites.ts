import type { Block, Gear, Point } from '@/lib/survival-world';

export type Palette = Record<
  | 'ground' | 'tile' | 'road' | 'line' | 'wall' | 'roof' | 'side'
  | 'ink' | 'muted' | 'safe' | 'danger' | 'fire' | 'water' | 'skin'
  | 'hero' | 'shadow' | 'paper' | 'grass' | 'uniform' | 'uniformLight'
  | 'uniformDark' | 'glass' | 'metal' | 'metalLight' | 'rubber' | 'wood'
  | 'roadLine' | 'roofLight' | 'buildingAlt' | 'buildingTeal' | 'leafLight',
  string
>;

type Ctx = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;

function polygon(ctx: Ctx, points: Point[], fill: Paint, stroke: string, width = 2.5) {
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: Paint, stroke?: string, width = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: Paint, stroke = '', width = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function line(ctx: Ctx, points: Point[], color: string, width: number) {
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function label(ctx: Ctx, text: string, x: number, y: number, color: string, size = 12) {
  ctx.font = `800 ${size}px "DM Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawRifle(ctx: Ctx, p: Palette) {
  // Recognizable code-drawn AK silhouette: wooden stock, curved magazine and front sight.
  polygon(ctx, [{ x: -30, y: -77 }, { x: -5, y: -85 }, { x: 5, y: -75 }, { x: -19, y: -65 }], p.wood, p.ink, 2.5);
  rounded(ctx, -3, -84, 48, 15, 4, p.rubber, p.ink, 2.5);
  rounded(ctx, 3, -81, 31, 5, 2, p.metal, p.ink, 1.5);
  polygon(ctx, [{ x: 40, y: -82 }, { x: 65, y: -79 }, { x: 63, y: -67 }, { x: 41, y: -69 }], p.wood, p.ink, 2.5);
  line(ctx, [{ x: 62, y: -74 }, { x: 100, y: -72 }], p.ink, 6);
  line(ctx, [{ x: 65, y: -75 }, { x: 100, y: -73 }], p.metalLight, 2);
  line(ctx, [{ x: 88, y: -75 }, { x: 88, y: -83 }], p.ink, 3);
  polygon(ctx, [{ x: 17, y: -69 }, { x: 34, y: -68 }, { x: 39, y: -48 }, { x: 29, y: -43 }, { x: 20, y: -57 }], p.rubber, p.ink, 2.5);
  line(ctx, [{ x: 4, y: -69 }, { x: 11, y: -57 }, { x: 20, y: -57 }], p.ink, 3);
  rounded(ctx, 43, -86, 5, 7, 1, p.metalLight, p.ink, 1.5);
}

export function drawSoldier(
  ctx: Ctx,
  pos: Point,
  p: Palette,
  options: { time: number; moving: boolean; facing: number; cover: boolean; rifle: boolean; shield: boolean; stick: boolean; boat: boolean; reduced: boolean },
) {
  const phase = options.moving && !options.reduced ? Math.sin(options.time * 14) : 0;
  const bob = options.moving && !options.reduced ? -Math.abs(Math.sin(options.time * 14)) * 4 : Math.sin(options.time * 2) * 0.8;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ellipse(ctx, 0, 4, options.boat ? 53 : 37, 11, p.shadow);
  if (options.boat) {
    ellipse(ctx, 0, -1, 54, 18, p.wood, p.ink, 3);
    ellipse(ctx, 0, -4, 42, 10, p.side, p.ink, 2);
    line(ctx, [{ x: 30, y: -20 }, { x: 62, y: 12 }], p.wood, 5);
    ellipse(ctx, 64, 14, 10, 4, p.wood, p.ink, 2);
  }
  ctx.scale(options.facing, 1);
  if (options.cover) {
    ctx.rotate(-0.18);
    ctx.translate(-4, 15);
  }
  ctx.translate(0, bob);

  // Backpack and rear arm sit behind the torso.
  rounded(ctx, -43, -96, 28, 53, 10, p.uniformDark, p.ink, 3);
  rounded(ctx, -48, -85, 12, 24, 4, p.uniform, p.ink, 2);
  line(ctx, [{ x: -24, y: -84 }, { x: -40 - phase * 6, y: -63 }, { x: -25 - phase * 8, y: -48 }], p.ink, 18);
  line(ctx, [{ x: -24, y: -84 }, { x: -40 - phase * 6, y: -63 }, { x: -25 - phase * 8, y: -48 }], p.uniformDark, 12);

  // Two articulated legs with opposite knee and boot swings.
  const rearKnee = { x: -13 + phase * 18, y: -27 + Math.abs(phase) * 3 };
  const rearBoot = { x: -22 + phase * 31, y: -3 - Math.max(0, phase) * 8 };
  const frontKnee = { x: 14 - phase * 18, y: -27 + Math.abs(phase) * 3 };
  const frontBoot = { x: 23 - phase * 31, y: -3 - Math.max(0, -phase) * 8 };
  line(ctx, [{ x: -13, y: -54 }, rearKnee, rearBoot], p.ink, 20);
  line(ctx, [{ x: -13, y: -54 }, rearKnee, rearBoot], p.uniformDark, 14);
  line(ctx, [rearBoot, { x: rearBoot.x + 15, y: rearBoot.y + 1 }], p.ink, 14);
  line(ctx, [{ x: rearBoot.x + 1, y: rearBoot.y - 2 }, { x: rearBoot.x + 13, y: rearBoot.y - 1 }], p.rubber, 8);
  line(ctx, [{ x: 12, y: -54 }, frontKnee, frontBoot], p.ink, 21);
  line(ctx, [{ x: 12, y: -54 }, frontKnee, frontBoot], p.uniform, 14);
  line(ctx, [frontBoot, { x: frontBoot.x + 16, y: frontBoot.y + 1 }], p.ink, 15);
  line(ctx, [{ x: frontBoot.x + 1, y: frontBoot.y - 2 }, { x: frontBoot.x + 14, y: frontBoot.y - 1 }], p.rubber, 9);
  line(ctx, [{ x: rearKnee.x - 5, y: rearKnee.y }, { x: rearKnee.x + 5, y: rearKnee.y }], p.uniformLight, 3);
  line(ctx, [{ x: frontKnee.x - 5, y: frontKnee.y }, { x: frontKnee.x + 5, y: frontKnee.y }], p.uniformLight, 3);

  // Full torso, vest, belt, pouches and camouflage patches.
  const uniformShade = ctx.createLinearGradient(-32, -105, 34, -45);
  uniformShade.addColorStop(0, p.uniformLight);
  uniformShade.addColorStop(0.45, p.uniform);
  uniformShade.addColorStop(1, p.uniformDark);
  polygon(ctx, [{ x: -29, y: -100 }, { x: 24, y: -100 }, { x: 34, y: -54 }, { x: 18, y: -43 }, { x: -22, y: -45 }, { x: -35, y: -61 }], uniformShade, p.ink, 3.5);
  polygon(ctx, [{ x: -23, y: -94 }, { x: 19, y: -94 }, { x: 25, y: -58 }, { x: -22, y: -57 }], p.uniformDark, p.ink, 2);
  polygon(ctx, [{ x: -20, y: -90 }, { x: -5, y: -91 }, { x: -9, y: -77 }, { x: -23, y: -78 }], p.uniformLight, p.ink, 0);
  polygon(ctx, [{ x: 7, y: -86 }, { x: 20, y: -82 }, { x: 17, y: -69 }, { x: 5, y: -73 }], p.uniform, p.ink, 0);
  rounded(ctx, -22, -62, 47, 9, 3, p.rubber, p.ink, 2);
  rounded(ctx, -20, -60, 13, 17, 3, p.uniformLight, p.ink, 2);
  rounded(ctx, 7, -60, 13, 17, 3, p.uniformLight, p.ink, 2);
  line(ctx, [{ x: -19, y: -97 }, { x: -7, y: -83 }], p.paper, 2);
  line(ctx, [{ x: 17, y: -97 }, { x: 6, y: -83 }], p.paper, 2);

  // Front arm bends around the weapon rather than hanging like a stick.
  line(ctx, [{ x: 25, y: -88 }, { x: 40 + phase * 3, y: -71 }, { x: 48, y: -65 }], p.ink, 19);
  line(ctx, [{ x: 25, y: -88 }, { x: 40 + phase * 3, y: -71 }, { x: 48, y: -65 }], p.uniform, 13);
  if (options.rifle) drawRifle(ctx, p);
  ellipse(ctx, 48, -68, 8, 7, p.skin, p.ink, 2);
  ellipse(ctx, 5, -73, 8, 7, p.skin, p.ink, 2);
  if (!options.rifle) {
    line(ctx, [{ x: -22, y: -85 }, { x: -37, y: -63 + phase * 5 }, { x: -29, y: -48 }], p.uniform, 12);
    ellipse(ctx, -28, -46, 7, 7, p.skin, p.ink, 2);
  }
  if (options.stick && !options.rifle) line(ctx, [{ x: 33, y: -45 }, { x: 48, y: -106 }], p.wood, 6);
  if (options.shield) {
    ellipse(ctx, -36, -68, 22, 31, p.metal, p.ink, 4);
    ellipse(ctx, -36, -68, 15, 23, p.glass, p.paper, 2);
    label(ctx, '✓', -36, -68, p.paper, 20);
  }

  // Large expressive cartoon head and ears.
  ellipse(ctx, -32, -121, 9, 13, p.skin, p.ink, 2.5);
  ellipse(ctx, 32, -121, 9, 13, p.skin, p.ink, 2.5);
  const skinShade = ctx.createLinearGradient(-28, -154, 31, -84);
  skinShade.addColorStop(0, p.paper);
  skinShade.addColorStop(0.16, p.skin);
  skinShade.addColorStop(1, p.fire);
  ellipse(ctx, 0, -122, 35, 39, skinShade, p.ink, 3.5);
  ellipse(ctx, -18, -104, 10, 5, p.fire);
  ctx.globalAlpha = 0.32;
  ellipse(ctx, 19, -104, 10, 5, p.fire);
  ctx.globalAlpha = 1;
  ellipse(ctx, -13, -122, 10, 13, p.paper, p.ink, 2.5);
  ellipse(ctx, 14, -122, 10, 13, p.paper, p.ink, 2.5);
  ellipse(ctx, -10, -120, 5, 8, p.wood, p.ink, 1.5);
  ellipse(ctx, 17, -120, 5, 8, p.wood, p.ink, 1.5);
  ellipse(ctx, -9, -119, 2.5, 5, p.ink);
  ellipse(ctx, 18, -119, 2.5, 5, p.ink);
  ellipse(ctx, -12, -125, 2.5, 3, p.paper);
  ellipse(ctx, 15, -125, 2.5, 3, p.paper);
  line(ctx, [{ x: -23, y: -139 }, { x: -7, y: -135 }], p.ink, 4);
  line(ctx, [{ x: 7, y: -135 }, { x: 24, y: -140 }], p.ink, 4);
  ellipse(ctx, 2, -108, 5, 4, p.skin, p.ink, 1.5);
  ctx.beginPath();
  ctx.arc(2, -101, 13, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Oversized helmet, camouflage, strap and glass goggles match the reference silhouette.
  ctx.beginPath();
  ctx.arc(0, -148, 45, Math.PI, Math.PI * 2);
  ctx.lineTo(45, -139);
  ctx.quadraticCurveTo(36, -132, 30, -137);
  ctx.lineTo(-37, -137);
  ctx.quadraticCurveTo(-47, -134, -47, -143);
  ctx.closePath();
  const helmetShade = ctx.createLinearGradient(-35, -188, 39, -133);
  helmetShade.addColorStop(0, p.uniformLight);
  helmetShade.addColorStop(0.48, p.uniform);
  helmetShade.addColorStop(1, p.uniformDark);
  ctx.fillStyle = helmetShade;
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  polygon(ctx, [{ x: -34, y: -166 }, { x: -13, y: -184 }, { x: 3, y: -181 }, { x: -9, y: -163 }], p.uniformLight, p.ink, 0);
  polygon(ctx, [{ x: 17, y: -181 }, { x: 34, y: -168 }, { x: 38, y: -151 }, { x: 22, y: -157 }], p.uniformDark, p.ink, 0);
  rounded(ctx, -46, -151, 91, 12, 5, p.uniformDark, p.ink, 2.5);
  rounded(ctx, -35, -165, 70, 29, 12, p.rubber, p.ink, 3);
  rounded(ctx, -30, -161, 27, 20, 8, p.glass, p.uniformLight, 2);
  rounded(ctx, 4, -161, 27, 20, 8, p.glass, p.uniformLight, 2);
  ctx.globalAlpha = 0.65;
  polygon(ctx, [{ x: -25, y: -158 }, { x: -13, y: -158 }, { x: -23, y: -145 }, { x: -29, y: -145 }], p.paper, p.paper, 0);
  polygon(ctx, [{ x: 10, y: -158 }, { x: 18, y: -158 }, { x: 9, y: -145 }, { x: 5, y: -145 }], p.paper, p.paper, 0);
  ctx.globalAlpha = 1;
  line(ctx, [{ x: -34, y: -139 }, { x: -26, y: -96 }], p.uniformDark, 4);
  line(ctx, [{ x: 34, y: -139 }, { x: 27, y: -97 }], p.uniformDark, 4);
  ctx.restore();
}

export function drawCivilian(ctx: Ctx, pos: Point, p: Palette, name: string, time: number, running: boolean, following: boolean) {
  const child = name === 'Child';
  const elder = name === 'Elder';
  const scale = child ? 0.76 : 0.92;
  const phase = running ? Math.sin(time * 13 + pos.x * 0.02) * 13 : 0;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.scale(scale, scale);
  ellipse(ctx, 0, 3, 26, 8, p.shadow);
  line(ctx, [{ x: -9, y: -42 }, { x: -10 + phase, y: -19 }, { x: -15 + phase, y: 0 }], p.ink, 13);
  line(ctx, [{ x: -9, y: -42 }, { x: -10 + phase, y: -19 }, { x: -15 + phase, y: 0 }], p.side, 8);
  line(ctx, [{ x: 9, y: -42 }, { x: 10 - phase, y: -19 }, { x: 15 - phase, y: 0 }], p.ink, 13);
  line(ctx, [{ x: 9, y: -42 }, { x: 10 - phase, y: -19 }, { x: 15 - phase, y: 0 }], p.side, 8);
  line(ctx, [{ x: -17 + phase, y: 0 }, { x: -7 + phase, y: 0 }], p.rubber, 9);
  line(ctx, [{ x: 13 - phase, y: 0 }, { x: 23 - phase, y: 0 }], p.rubber, 9);
  rounded(ctx, -24, -89, 48, 52, 15, elder ? p.buildingAlt : p.fire, p.ink, 3);
  line(ctx, [{ x: -20, y: -79 }, { x: -32 - phase * 0.4, y: -53 }], p.skin, 10);
  line(ctx, [{ x: 20, y: -79 }, { x: 32 + phase * 0.4, y: -53 }], p.skin, 10);
  ellipse(ctx, 0, -111, 28, 31, p.skin, p.ink, 3);
  ctx.beginPath();
  ctx.arc(0, -119, 29, Math.PI, Math.PI * 2);
  ctx.lineTo(28, -117);
  ctx.quadraticCurveTo(10, -128, -4, -119);
  ctx.quadraticCurveTo(-17, -130, -29, -116);
  ctx.closePath();
  ctx.fillStyle = elder ? p.paper : p.wood;
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ellipse(ctx, -10, -109, 4, 6, p.ink);
  ellipse(ctx, 11, -109, 4, 6, p.ink);
  ellipse(ctx, -9, -111, 1.4, 2, p.paper);
  ellipse(ctx, 12, -111, 1.4, 2, p.paper);
  ctx.beginPath();
  ctx.arc(1, -99, 9, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (following) label(ctx, 'FOLLOWING', 0, -157, p.safe, 11);
  ctx.restore();
}

export function drawEnemyBot(ctx: Ctx, x: number, y: number, p: Palette, time: number, stunned: boolean) {
  const phase = stunned ? 0 : Math.sin(time * 8 + x) * 7;
  ctx.save();
  ctx.translate(x, y);
  ellipse(ctx, 0, 3, 29, 9, p.shadow);
  line(ctx, [{ x: -12, y: -42 }, { x: -16 + phase, y: -19 }, { x: -20 + phase, y: -2 }], p.ink, 14);
  line(ctx, [{ x: -12, y: -42 }, { x: -16 + phase, y: -19 }, { x: -20 + phase, y: -2 }], p.metal, 9);
  line(ctx, [{ x: 12, y: -42 }, { x: 16 - phase, y: -19 }, { x: 20 - phase, y: -2 }], p.ink, 14);
  line(ctx, [{ x: 12, y: -42 }, { x: 16 - phase, y: -19 }, { x: 20 - phase, y: -2 }], p.metal, 9);
  ellipse(ctx, -20 + phase, -1, 13, 7, p.rubber, p.ink, 2);
  ellipse(ctx, 20 - phase, -1, 13, 7, p.rubber, p.ink, 2);
  polygon(ctx, [{ x: -25, y: -91 }, { x: 25, y: -91 }, { x: 30, y: -47 }, { x: 0, y: -35 }, { x: -30, y: -47 }], p.metal, p.ink, 3);
  rounded(ctx, -16, -79, 32, 20, 5, p.rubber, p.ink, 2);
  ellipse(ctx, 0, -69, 7, 7, stunned ? p.muted : p.danger, p.ink, 2);
  line(ctx, [{ x: -24, y: -81 }, { x: -39, y: -59 }, { x: -28, y: -46 }], p.metalLight, 10);
  line(ctx, [{ x: 24, y: -81 }, { x: 39, y: -59 }, { x: 28, y: -46 }], p.metalLight, 10);
  rounded(ctx, -25, -65, 70, 12, 4, p.rubber, p.ink, 2.5);
  line(ctx, [{ x: 40, y: -59 }, { x: 65, y: -58 }], p.ink, 5);
  polygon(ctx, [{ x: 5, y: -53 }, { x: 18, y: -53 }, { x: 14, y: -40 }, { x: 7, y: -42 }], p.rubber, p.ink, 2);
  ellipse(ctx, 0, -112, 29, 28, p.metalLight, p.ink, 3);
  rounded(ctx, -24, -120, 48, 20, 8, p.rubber, p.ink, 2);
  ellipse(ctx, -10, -110, 6, 6, stunned ? p.muted : p.danger, p.ink, 1.5);
  ellipse(ctx, 11, -110, 6, 6, stunned ? p.muted : p.danger, p.ink, 1.5);
  line(ctx, [{ x: 0, y: -139 }, { x: 0, y: -154 }], p.ink, 3);
  ellipse(ctx, 0, -157, 5, 5, p.danger, p.ink, 2);
  if (stunned) {
    label(ctx, '★  ★', 0, -174, p.roadLine, 18);
  }
  ctx.restore();
}

export function drawTank(ctx: Ctx, x: number, y: number, p: Palette, index: number) {
  ctx.save();
  ctx.translate(x, y);
  ellipse(ctx, 4, 17, 83, 22, p.shadow);
  polygon(ctx, [{ x: -79, y: -18 }, { x: 45, y: -18 }, { x: 78, y: 2 }, { x: 64, y: 27 }, { x: -65, y: 27 }, { x: -84, y: 9 }], p.rubber, p.ink, 4);
  for (let wheel = -56; wheel <= 48; wheel += 26) {
    ellipse(ctx, wheel, 9, 14, 14, p.uniformDark, p.metal, 3);
    ellipse(ctx, wheel, 9, 6, 6, p.uniformLight, p.ink, 2);
  }
  polygon(ctx, [{ x: -70, y: -30 }, { x: 42, y: -30 }, { x: 70, y: -10 }, { x: 49, y: 3 }, { x: -65, y: 3 }, { x: -82, y: -11 }], p.uniform, p.ink, 3.5);
  polygon(ctx, [{ x: -69, y: -29 }, { x: -33, y: -29 }, { x: -19, y: -12 }, { x: -54, y: -10 }], p.uniformLight, p.ink, 0);
  polygon(ctx, [{ x: 12, y: -29 }, { x: 42, y: -28 }, { x: 56, y: -15 }, { x: 28, y: -11 }], p.uniformDark, p.ink, 0);
  ellipse(ctx, -4, -40, 43, 24, p.uniform, p.ink, 3.5);
  rounded(ctx, -38, -61, 66, 29, 13, p.uniform, p.ink, 3);
  ellipse(ctx, -8, -62, 17, 8, p.uniformLight, p.ink, 2.5);
  ellipse(ctx, -8, -64, 9, 4, p.rubber, p.ink, 2);
  line(ctx, [{ x: 23, y: -49 }, { x: 103, y: -39 }], p.ink, 13);
  line(ctx, [{ x: 26, y: -51 }, { x: 101, y: -41 }], p.uniformLight, 7);
  ellipse(ctx, 104, -39, 8, 9, p.rubber, p.ink, 2);
  line(ctx, [{ x: -24, y: -68 }, { x: -25, y: -88 }], p.ink, 3);
  ellipse(ctx, -25, -89, 4, 4, p.rubber, p.ink, 1);
  label(ctx, '★', -10, -44, p.paper, 20);
  label(ctx, `0${index + 1}`, -48, -17, p.paper, 10);
  ctx.restore();
}

export function drawHelicopter(ctx: Ctx, x: number, y: number, p: Palette, time: number, reduced: boolean) {
  const rotor = reduced ? 0.4 : Math.sin(time * 45) * 34;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.18;
  ellipse(ctx, 0, -57, 104, 15, p.paper);
  ctx.globalAlpha = 1;
  line(ctx, [{ x: 37, y: -12 }, { x: 123, y: -41 }, { x: 139, y: -63 }], p.ink, 15);
  line(ctx, [{ x: 37, y: -14 }, { x: 121, y: -43 }, { x: 137, y: -64 }], p.glass, 10);
  polygon(ctx, [{ x: 120, y: -44 }, { x: 135, y: -96 }, { x: 148, y: -93 }, { x: 143, y: -46 }], p.glass, p.ink, 3);
  ellipse(ctx, 145, -56, 6, 26, p.metalLight, p.ink, 2);
  line(ctx, [{ x: 137, y: -81 }, { x: 151, y: -30 }], p.paper, 2);
  ellipse(ctx, -7, -11, 62, 39, p.glass, p.ink, 4);
  polygon(ctx, [{ x: -63, y: -22 }, { x: -33, y: -46 }, { x: 2, y: -48 }, { x: -4, y: -7 }, { x: -45, y: 2 }], p.rubber, p.ink, 3);
  polygon(ctx, [{ x: -55, y: -23 }, { x: -32, y: -40 }, { x: -12, y: -41 }, { x: -17, y: -13 }, { x: -43, y: -7 }], p.glass, p.metalLight, 2);
  ctx.globalAlpha = 0.65;
  polygon(ctx, [{ x: -46, y: -25 }, { x: -32, y: -36 }, { x: -24, y: -36 }, { x: -40, y: -14 }], p.paper, p.paper, 0);
  ctx.globalAlpha = 1;
  ellipse(ctx, -24, -24, 7, 9, p.skin, p.ink, 1.5);
  rounded(ctx, 7, -35, 31, 38, 7, p.side, p.ink, 2.5);
  rounded(ctx, 13, -29, 20, 20, 4, p.glass, p.metalLight, 2);
  ellipse(ctx, 23, -19, 5, 7, p.skin, p.ink, 1);
  ellipse(ctx, 38, 2, 16, 12, p.rubber, p.ink, 2);
  line(ctx, [{ x: -35, y: 22 }, { x: -43, y: 36 }, { x: 48, y: 36 }, { x: 59, y: 26 }], p.ink, 5);
  line(ctx, [{ x: 28, y: 18 }, { x: 37, y: 29 }], p.ink, 4);
  line(ctx, [{ x: -7, y: -49 }, { x: -7, y: -63 }], p.ink, 5);
  ellipse(ctx, -7, -64, 10, 5, p.metal, p.ink, 2);
  line(ctx, [{ x: -108 + rotor, y: -66 }, { x: 94 - rotor, y: -62 }], p.ink, 4);
  line(ctx, [{ x: -79 - rotor * 0.5, y: -78 }, { x: 65 + rotor * 0.5, y: -49 }], p.metalLight, 2.5);
  ctx.restore();
}

export function drawTree(ctx: Ctx, x: number, y: number, p: Palette, size = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ellipse(ctx, 3, 4, 32, 9, p.shadow);
  polygon(ctx, [{ x: -7, y: 0 }, { x: -4, y: -48 }, { x: 7, y: -50 }, { x: 11, y: 0 }], p.wood, p.ink, 2.5);
  ellipse(ctx, -19, -52, 25, 27, p.ground, p.ink, 2.5);
  ellipse(ctx, 20, -53, 26, 29, p.ground, p.ink, 2.5);
  ellipse(ctx, 0, -78, 31, 34, p.grass, p.ink, 2.5);
  ellipse(ctx, -10, -88, 17, 15, p.leafLight);
  ellipse(ctx, 18, -67, 12, 12, p.leafLight);
  ctx.restore();
}

export function drawLootCrate(ctx: Ctx, gear: Gear, p: Palette) {
  const { x, y } = gear;
  ctx.save();
  ctx.translate(x, y);
  ellipse(ctx, 0, 7, 34, 10, p.shadow);
  polygon(ctx, [{ x: -28, y: -35 }, { x: 17, y: -35 }, { x: 32, y: -46 }, { x: -12, y: -46 }], p.buildingAlt, p.ink, 2.5);
  polygon(ctx, [{ x: 17, y: -35 }, { x: 32, y: -46 }, { x: 32, y: -10 }, { x: 17, y: 1 }], p.wood, p.ink, 2.5);
  rounded(ctx, -28, -35, 45, 36, 2, p.buildingAlt, p.ink, 2.5);
  line(ctx, [{ x: -23, y: -31 }, { x: 12, y: -3 }], p.wood, 5);
  line(ctx, [{ x: 12, y: -31 }, { x: -23, y: -3 }], p.wood, 5);
  rounded(ctx, -8, -24, 14, 13, 2, p.roadLine, p.ink, 2);
  if (gear.kind === 'shield') {
    ellipse(ctx, -1, -52, 12, 15, p.metalLight, p.ink, 2);
    label(ctx, '✓', -1, -52, p.safe, 13);
  } else if (gear.kind === 'stick') {
    line(ctx, [{ x: -10, y: -43 }, { x: 13, y: -72 }], p.wood, 5);
  } else if (gear.kind === 'boat') {
    ellipse(ctx, 0, -50, 25, 8, p.wood, p.ink, 2);
  } else {
    rounded(ctx, -7, -70, 15, 28, 5, p.danger, p.ink, 2);
    line(ctx, [{ x: 5, y: -67 }, { x: 17, y: -70 }], p.ink, 3);
  }
  label(ctx, gear.kind === 'stick' ? 'BATON' : gear.kind.toUpperCase(), 0, 24, p.paper, 11);
  ctx.restore();
}

export function drawTable(ctx: Ctx, point: Point, p: Palette) {
  const { x, y } = point;
  polygon(ctx, [{ x: x - 48, y: y - 26 }, { x: x + 36, y: y - 26 }, { x: x + 52, y: y - 40 }, { x: x - 32, y: y - 40 }], p.wood, p.ink, 3);
  polygon(ctx, [{ x: x - 48, y: y - 26 }, { x: x + 36, y: y - 26 }, { x: x + 36, y: y - 15 }, { x: x - 48, y: y - 15 }], p.buildingAlt, p.ink, 2);
  line(ctx, [{ x: x - 40, y: y - 15 }, { x: x - 40, y: y + 16 }], p.ink, 7);
  line(ctx, [{ x: x + 29, y: y - 15 }, { x: x + 29, y: y + 16 }], p.ink, 7);
  label(ctx, 'COVER', x, y - 58, p.paper, 12);
}

export function drawFlame(ctx: Ctx, x: number, y: number, p: Palette, time: number) {
  const sway = Math.sin(time * 8 + x) * 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.2;
  for (let i = 0; i < 3; i++) ellipse(ctx, Math.sin(time + i) * 13, -65 - ((time * 22 + i * 29) % 90), 14 + i * 3, 17 + i * 3, p.muted);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(-27, 0);
  ctx.quadraticCurveTo(-38, -26, -12 + sway, -55);
  ctx.quadraticCurveTo(-11, -30, 2 + sway, -77);
  ctx.quadraticCurveTo(38, -34, 26, 0);
  ctx.closePath();
  ctx.fillStyle = p.danger;
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.quadraticCurveTo(-17, -21, 2 - sway * 0.4, -45);
  ctx.quadraticCurveTo(23, -17, 14, 0);
  ctx.closePath();
  ctx.fillStyle = p.fire;
  ctx.fill();
  ellipse(ctx, 2, -8, 7, 11, p.paper);
  ctx.restore();
}

export function drawShelter(ctx: Ctx, safe: Point, p: Palette, time: number, reduced: boolean) {
  const pulse = reduced ? 0.25 : 0.2 + Math.sin(time * 3) * 0.06;
  ctx.save();
  ctx.globalAlpha = pulse;
  ellipse(ctx, safe.x, safe.y, 154, 91, p.safe);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = p.safe;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(safe.x, safe.y, 145, 82, 0, 0, Math.PI * 2);
  ctx.stroke();
  const x = safe.x - 88;
  const base = safe.y - 12;
  const top = base - 105;
  polygon(ctx, [{ x, y: top }, { x: x + 154, y: top }, { x: x + 181, y: top - 24 }, { x: x + 27, y: top - 24 }], p.roofLight, p.ink, 3);
  polygon(ctx, [{ x, y: top }, { x: x + 154, y: top }, { x: x + 154, y: base }, { x, y: base }], p.buildingTeal, p.ink, 3);
  polygon(ctx, [{ x: x + 154, y: top }, { x: x + 181, y: top - 24 }, { x: x + 181, y: base - 24 }, { x: x + 154, y: base }], p.side, p.ink, 3);
  rounded(ctx, safe.x - 24, base - 55, 45, 55, 3, p.uniformDark, p.ink, 2.5);
  rounded(ctx, safe.x - 70, top + 19, 34, 32, 3, p.glass, p.paper, 3);
  rounded(ctx, safe.x + 37, top + 19, 34, 32, 3, p.glass, p.paper, 3);
  rounded(ctx, safe.x - 75, top - 56, 150, 34, 8, p.safe, p.ink, 3);
  label(ctx, '✓ SAFE ZONE', safe.x, top - 39, p.ink, 17);
  ctx.globalAlpha = 0.18;
  polygon(ctx, [{ x: safe.x - 22, y: top - 59 }, { x: safe.x + 22, y: top - 59 }, { x: safe.x + 54, y: safe.y + 30 }, { x: safe.x - 54, y: safe.y + 30 }], p.safe, p.safe, 0);
  ctx.globalAlpha = 1;
  rounded(ctx, safe.x - 74, safe.y + 48, 148, 32, 10, p.ink, p.safe, 2);
  label(ctx, 'SAFE ZONE', safe.x, safe.y + 64, p.safe, 17);
  ctx.restore();
}

export function drawBuilding(ctx: Ctx, block: Block, p: Palette, shake: number, index: number) {
  const x = block.x + shake;
  const y = block.y * 0.65;
  const z = block.height;
  const iso = Math.min(30, block.w * 0.14);
  const base = y + block.h * 0.65;
  const top = base - z;
  const front = index % 3 === 0 ? p.buildingTeal : index % 3 === 1 ? p.buildingAlt : p.wall;
  ellipse(ctx, x + block.w / 2, base + 8, block.w * 0.57, 15, p.shadow);
  polygon(ctx, [{ x, y: top }, { x: x + block.w, y: top }, { x: x + block.w + iso, y: top - 23 }, { x: x + iso, y: top - 23 }], p.roof, p.ink, 3);
  polygon(ctx, [{ x, y: top }, { x: x + block.w, y: top }, { x: x + block.w, y: base }, { x, y: base }], front, p.ink, 3);
  polygon(ctx, [{ x: x + block.w, y: top }, { x: x + block.w + iso, y: top - 23 }, { x: x + block.w + iso, y: base - 23 }, { x: x + block.w, y: base }], p.side, p.ink, 3);
  line(ctx, [{ x: x + 4, y: top + 4 }, { x: x + block.w - 3, y: top + 4 }], p.roofLight, 6);
  line(ctx, [{ x: x + 4, y: base - 5 }, { x: x + block.w - 3, y: base - 5 }], p.side, 7);

  const floors = z > 95 ? 2 : 1;
  const columns = Math.max(2, Math.floor(block.w / 80));
  for (let floor = 0; floor < floors; floor++) {
    for (let col = 0; col < columns; col++) {
      const wx = x + 20 + col * ((block.w - 48) / columns);
      const wy = top + 22 + floor * 42;
      if (wy + 28 < base - 30) {
        rounded(ctx, wx, wy, 30, 29, 2, p.paper, p.ink, 2);
        rounded(ctx, wx + 5, wy + 5, 20, 19, 1, p.glass, p.side, 1.5);
        line(ctx, [{ x: wx + 8, y: wy + 7 }, { x: wx + 15, y: wy + 7 }], p.paper, 2);
      }
    }
  }
  for (let floor = 0; floor < floors; floor++) {
    const wy = top + 24 + floor * 42;
    if (wy + 25 < base - 27) {
      polygon(ctx, [{ x: x + block.w + 6, y: wy }, { x: x + block.w + iso - 6, y: wy - 16 }, { x: x + block.w + iso - 6, y: wy + 7 }, { x: x + block.w + 6, y: wy + 23 }], p.glass, p.paper, 2);
    }
  }
  rounded(ctx, x + block.w / 2 - 19, base - 48, 38, 48, 3, p.uniformDark, p.ink, 2.5);
  rounded(ctx, x + block.w / 2 - 11, base - 39, 21, 25, 2, p.glass, p.paper, 1.5);
  ellipse(ctx, x + block.w / 2 + 12, base - 22, 2.5, 2.5, p.roadLine);

  // Rooftop machinery adds the same top-plane detail as the reference city.
  const rx = x + block.w * 0.62;
  const ry = top - 17;
  polygon(ctx, [{ x: rx, y: ry }, { x: rx + 37, y: ry }, { x: rx + 46, y: ry - 8 }, { x: rx + 9, y: ry - 8 }], p.metalLight, p.ink, 1.8);
  rounded(ctx, rx, ry, 37, 23, 2, p.metal, p.ink, 1.8);
  for (let vent = 6; vent < 32; vent += 7) line(ctx, [{ x: rx + vent, y: ry + 5 }, { x: rx + vent, y: ry + 17 }], p.ink, 1.5);
  if (index % 2 === 0) {
    ellipse(ctx, x + 42, top - 35, 20, 8, p.metalLight, p.ink, 2);
    rounded(ctx, x + 22, top - 35, 40, 28, 4, p.glass, p.ink, 2);
    ellipse(ctx, x + 42, top - 7, 20, 8, p.glass, p.ink, 2);
  }
  if (index % 3 === 1) {
    rounded(ctx, x + 20, base - 41, 67, 24, 3, p.paper, p.ink, 2);
    label(ctx, 'SHOP', x + 53, base - 29, p.ink, 13);
    for (let stripe = 0; stripe < 5; stripe++) {
      polygon(ctx, [{ x: x + 12 + stripe * 18, y: base - 49 }, { x: x + 28 + stripe * 18, y: base - 49 }, { x: x + 25 + stripe * 18, y: base - 40 }, { x: x + 10 + stripe * 18, y: base - 40 }], stripe % 2 ? p.paper : p.fire, p.ink, 0.8);
    }
  }
  rounded(ctx, x + block.w - 76, base - 30, 67, 20, 4, p.danger, p.ink, 1.8);
  label(ctx, 'UNSAFE ✕', x + block.w - 42, base - 20, p.paper, 10);
}
