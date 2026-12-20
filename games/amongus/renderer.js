// HTML5 Canvas renderer for Among Us (zero external images, everything drawn in code).

import { getColorById } from "./config.js";

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawCrewmate(ctx, x, y, opts = {}) {
  const scale = opts.scale || 1;
  const facing = opts.facing === -1 ? -1 : 1;
  const moving = Boolean(opts.moving);
  const animT = opts.animT || 0;
  const color = getColorById(opts.color || "red");
  const hat = opts.hat || "none";
  const outfit = opts.outfit || "none";
  const alpha = opts.alpha ?? 1;

  const bob = moving ? Math.abs(Math.sin(animT * 11)) * 3.5 : 0;
  const legSwing = moving ? Math.sin(animT * 11) * 5.5 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  // Soft ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.34)";
  ctx.beginPath();
  ctx.ellipse(0, 18 * scale, 15 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -bob * scale);
  ctx.scale(scale * facing, scale);

  const outline = "#12151c";
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = outline;
  ctx.lineJoin = "round";

  // Backpack (behind body)
  ctx.fillStyle = color.shadow;
  roundRectPath(ctx, -20, -8, 10, 20, 4);
  ctx.fill();
  ctx.stroke();

  // Legs
  ctx.fillStyle = color.shadow;
  // Back leg
  roundRectPath(ctx, -10 + legSwing * 0.6, 8, 8.5, 11, 3.5);
  ctx.fill();
  ctx.stroke();
  // Front leg
  ctx.fillStyle = color.main;
  roundRectPath(ctx, 1.5 - legSwing * 0.6, 8, 8.5, 11, 3.5);
  ctx.fill();
  ctx.stroke();

  // Bean body (shadow base)
  ctx.fillStyle = color.shadow;
  roundRectPath(ctx, -13, -18, 26, 30, 12.5);
  ctx.fill();

  // Two-tone main fill clipped inside body
  ctx.save();
  roundRectPath(ctx, -13, -18, 26, 30, 12.5);
  ctx.clip();
  ctx.fillStyle = color.main;
  ctx.beginPath();
  ctx.ellipse(2.5, -5, 15, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outfit overlay (clipped inside body)
  drawOutfit(ctx, outfit);
  ctx.restore();

  // Body outline
  roundRectPath(ctx, -13, -18, 26, 30, 12.5);
  ctx.stroke();

  // Glass visor
  ctx.fillStyle = "#5c8ea6";
  roundRectPath(ctx, -2, -11.5, 17, 11.5, 5.5);
  ctx.fill();
  ctx.fillStyle = "#9ad7f5";
  roundRectPath(ctx, 0.5, -10, 13, 6.8, 3.5);
  ctx.fill();
  // Visor highlight
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.ellipse(7.5, -7.8, 4.2, 1.7, -0.2, 0, Math.PI * 2);
  ctx.fill();
  roundRectPath(ctx, -2, -11.5, 17, 11.5, 5.5);
  ctx.stroke();

  // Hat (on top of head)
  drawHat(ctx, hat, color);

  ctx.restore();

  // Name tag (always upright)
  if (opts.name) {
    ctx.save();
    ctx.font = `700 ${Math.round(12 * Math.max(0.9, scale * 0.9))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const ty = y - 28 * scale - bob * scale - (hat !== "none" ? 9 * scale : 0);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(10, 14, 22, 0.88)";
    ctx.strokeText(opts.name, x, ty);
    ctx.fillStyle = opts.nameColor || "#f8fafc";
    ctx.fillText(opts.name, x, ty);
    ctx.restore();
  }
}

function drawOutfit(ctx, outfit) {
  if (outfit === "suit") {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-13, 2, 26, 12);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(5, 2);
    ctx.lineTo(2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(0.5, 2);
    ctx.lineTo(2.5, 2);
    ctx.lineTo(3, 9);
    ctx.lineTo(1.5, 11);
    ctx.lineTo(0, 9);
    ctx.closePath();
    ctx.fill();
  } else if (outfit === "labcoat") {
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(-13, 1, 26, 12);
    ctx.fillStyle = "#334155";
    ctx.fillRect(-1, 1, 4, 12);
  } else if (outfit === "vest") {
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-13, 1, 26, 12);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-13, 5, 26, 2.5);
    ctx.fillRect(-13, 9.5, 26, 2);
  } else if (outfit === "badge") {
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(-13, 2, 26, 12);
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(6, 7, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit === "scarf") {
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-13, 0, 26, 5.5);
    ctx.fillRect(4, 3, 4.5, 9);
  }
}

function drawHat(ctx, hat, color) {
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#12151c";
  if (hat === "cap") {
    ctx.fillStyle = color.main;
    ctx.beginPath();
    ctx.arc(0, -16, 11, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color.shadow;
    ctx.beginPath();
    ctx.ellipse(9, -15.5, 8, 2.6, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hat === "tophat") {
    ctx.fillStyle = "#1e293b";
    roundRectPath(ctx, -14, -19, 28, 4, 2);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -9, -33, 18, 15, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(-9, -22, 18, 3);
  } else if (hat === "beanie") {
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(0, -15, 12, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(0, -28, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hat === "crown") {
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(-11, -27);
    ctx.lineTo(-4, -22);
    ctx.lineTo(0, -29);
    ctx.lineTo(4, -22);
    ctx.lineTo(11, -27);
    ctx.lineTo(10, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === "sprout") {
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(0, -26);
    ctx.stroke();
    ctx.fillStyle = "#4ade80";
    ctx.strokeStyle = "#12151c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-6, -26, 6, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(6, -26, 6, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hat === "horns") {
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(-13, -29);
    ctx.lineTo(-4, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(9, -15);
    ctx.lineTo(13, -29);
    ctx.lineTo(4, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === "halo") {
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, -27, 11, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hat === "wizard") {
    ctx.fillStyle = "#4f46e5";
    ctx.beginPath();
    ctx.moveTo(-14, -16);
    ctx.lineTo(0, -36);
    ctx.lineTo(14, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(0, -24, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawLobbyWorld(ctx, canvas, map, players, camera, animT, highlightStationId) {
  const cw = canvas.width;
  const ch = canvas.height;

  // Starfield space backdrop
  ctx.fillStyle = "#090e1a";
  ctx.fillRect(0, 0, cw, ch);

  // Subtle deterministic stars
  ctx.fillStyle = "rgba(226, 232, 240, 0.55)";
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 197 + 31) % map.width) - camera.x + cw / 2;
    const sy = ((i * 353 + 17) % map.height) - camera.y + ch / 2;
    const r = i % 5 === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(Math.round(cw / 2 - camera.x), Math.round(ch / 2 - camera.y));

  // Dropship room floor
  for (const room of map.rooms) {
    ctx.fillStyle = room.color;
    roundRectPath(ctx, room.x, room.y, room.w, room.h, 16);
    ctx.fill();

    // Subtle metal floor deck lines
    ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
    ctx.lineWidth = 2;
    for (let gx = room.x + 64; gx < room.x + room.w; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, room.y);
      ctx.lineTo(gx, room.y + room.h);
      ctx.stroke();
    }
    for (let gy = room.y + 64; gy < room.y + room.h; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(room.x, gy);
      ctx.lineTo(room.x + room.w, gy);
      ctx.stroke();
    }
  }

  // Walls & crates
  for (const w of map.walls) {
    ctx.fillStyle = map.wallColor;
    roundRectPath(ctx, w.x, w.y, w.w, w.h, 6);
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Interactive stations
  for (const st of map.stations) {
    const isNear = st.id === highlightStationId;
    ctx.save();
    // Subtle glow pad
    ctx.fillStyle = isNear ? "rgba(250, 204, 21, 0.22)" : "rgba(148, 163, 184, 0.14)";
    ctx.strokeStyle = isNear ? "#facc15" : st.color;
    ctx.lineWidth = isNear ? 3.2 : 2;
    ctx.beginPath();
    ctx.arc(st.x, st.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (st.type === "rules_laptop") {
      // Laptop icon
      ctx.fillStyle = "#1e293b";
      roundRectPath(ctx, st.x - 18, st.y - 14, 36, 22, 3);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(st.x - 14, st.y - 10, 28, 14);
      ctx.fillStyle = "#64748b";
      roundRectPath(ctx, st.x - 22, st.y + 8, 44, 6, 2);
      ctx.fill();
    } else if (st.type === "dress_area") {
      // Wardrobe / hanger icon
      ctx.fillStyle = "#78350f";
      roundRectPath(ctx, st.x - 20, st.y - 16, 40, 32, 5);
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(st.x - 6, st.y, 2.5, 0, Math.PI * 2);
      ctx.arc(st.x + 6, st.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = isNear ? "#fef08a" : "#e2e8f0";
    ctx.fillText(st.label, st.x, st.y + 40);
    ctx.restore();
  }

  // Sort players by Y for natural depth overlap
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    drawCrewmate(ctx, p.x, p.y, {
      color: p.color,
      hat: p.hat,
      outfit: p.outfit,
      facing: p.facing,
      moving: p.moving,
      animT,
      name: p.name,
      nameColor: p.isImpostorTeam ? "#f87171" : "#f8fafc",
      alpha: p.connected === false ? 0.5 : 1,
    });
  }

  ctx.restore();
}

export function drawCharacterPreview(canvas, appearance, animT = 0) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCrewmate(ctx, canvas.width / 2, canvas.height / 2 + 12, {
    scale: 1.9,
    color: appearance.color,
    hat: appearance.hat,
    outfit: appearance.outfit,
    facing: 1,
    moving: false,
    animT,
  });
}
