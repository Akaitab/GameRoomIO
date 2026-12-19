// Pure DOM/SVG skribbl.io-style avatar builder. Zero external assets, zero innerHTML.

const SVG_NS = "http://www.w3.org/2000/svg";

export const SKIN_COLORS = Object.freeze([
  "#4f46e5", // Indigo
  "#ef4444", // Red
  "#f97316", // Orange
  "#eab308", // Gold
  "#16a34a", // Green
  "#0d9488", // Teal
  "#0284c7", // Sky
  "#7c3aed", // Violet
  "#db2777", // Pink
  "#334155", // Slate
]);

export const EYE_NAMES = Object.freeze([
  "Dots",
  "Happy",
  "Wink",
  "Cool",
  "Wide",
  "Sleepy",
]);

export const MOUTH_NAMES = Object.freeze([
  "Smile",
  "Grin",
  "Line",
  "Oh!",
  "Smirk",
  "Tongue",
]);

export const SKIN_STORAGE_KEY = "gameroom:skin";

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

export function normalizeSkin(skin) {
  const src = skin && typeof skin === "object" ? skin : {};
  const clamp = (val, max) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return ((Math.trunc(n) % max) + max) % max;
  };
  return {
    color: clamp(src.color, SKIN_COLORS.length),
    eyes: clamp(src.eyes, EYE_NAMES.length),
    mouth: clamp(src.mouth, MOUTH_NAMES.length),
  };
}

export function randomSkin() {
  return {
    color: Math.floor(Math.random() * SKIN_COLORS.length),
    eyes: Math.floor(Math.random() * EYE_NAMES.length),
    mouth: Math.floor(Math.random() * MOUTH_NAMES.length),
  };
}

export function loadSavedSkin() {
  try {
    const raw = window.localStorage.getItem(SKIN_STORAGE_KEY);
    if (raw) return normalizeSkin(JSON.parse(raw));
  } catch {
    // ignore storage errors
  }
  return randomSkin();
}

export function saveSkin(skin) {
  try {
    window.localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(normalizeSkin(skin)));
  } catch {
    // ignore storage errors
  }
}

export function renderAvatarSvg(rawSkin, size = 40) {
  const skin = normalizeSkin(rawSkin);
  const bodyColor = SKIN_COLORS[skin.color];

  const svg = svgEl("svg", {
    viewBox: "0 0 64 64",
    width: size,
    height: size,
    class: "skin-svg",
    "aria-hidden": "true",
  });

  // Fixed rounded body shape (skribbl.io-style)
  svg.append(svgEl("ellipse", {
    cx: 32,
    cy: 56,
    rx: 20,
    ry: 5,
    fill: "rgba(15, 23, 42, 0.14)",
  }));
  svg.append(svgEl("path", {
    d: "M12 34 C12 16, 20 8, 32 8 C44 8, 52 16, 52 34 C52 49, 44 55, 32 55 C20 55, 12 49, 12 34 Z",
    fill: bodyColor,
    stroke: "#1e1b4b",
    "stroke-width": 2.5,
  }));
  // Subtle forehead highlight
  svg.append(svgEl("ellipse", {
    cx: 24,
    cy: 18,
    rx: 7,
    ry: 3.5,
    fill: "rgba(255, 255, 255, 0.25)",
    transform: "rotate(-20 24 18)",
  }));

  // Eyes
  const eyeGroup = svgEl("g", {});
  switch (skin.eyes) {
    case 0: // Dots
      eyeGroup.append(svgEl("circle", { cx: 23, cy: 29, r: 3.4, fill: "#111827" }));
      eyeGroup.append(svgEl("circle", { cx: 41, cy: 29, r: 3.4, fill: "#111827" }));
      eyeGroup.append(svgEl("circle", { cx: 24, cy: 27.8, r: 1.1, fill: "#fff" }));
      eyeGroup.append(svgEl("circle", { cx: 42, cy: 27.8, r: 1.1, fill: "#fff" }));
      break;
    case 1: // Happy arcs
      eyeGroup.append(svgEl("path", { d: "M19 30 Q23 24 27 30", fill: "none", stroke: "#111827", "stroke-width": 3, "stroke-linecap": "round" }));
      eyeGroup.append(svgEl("path", { d: "M37 30 Q41 24 45 30", fill: "none", stroke: "#111827", "stroke-width": 3, "stroke-linecap": "round" }));
      break;
    case 2: // Wink
      eyeGroup.append(svgEl("circle", { cx: 23, cy: 29, r: 3.4, fill: "#111827" }));
      eyeGroup.append(svgEl("circle", { cx: 24, cy: 27.8, r: 1.1, fill: "#fff" }));
      eyeGroup.append(svgEl("path", { d: "M37 29 Q41 25 45 29", fill: "none", stroke: "#111827", "stroke-width": 3, "stroke-linecap": "round" }));
      break;
    case 3: // Cool glasses
      eyeGroup.append(svgEl("rect", { x: 16, y: 24, width: 13, height: 9, rx: 3, fill: "#0f172a" }));
      eyeGroup.append(svgEl("rect", { x: 35, y: 24, width: 13, height: 9, rx: 3, fill: "#0f172a" }));
      eyeGroup.append(svgEl("line", { x1: 29, y1: 28, x2: 35, y2: 28, stroke: "#0f172a", "stroke-width": 2.6 }));
      eyeGroup.append(svgEl("line", { x1: 18, y1: 26, x2: 22, y2: 26, stroke: "rgba(255,255,255,0.6)", "stroke-width": 1.5, "stroke-linecap": "round" }));
      eyeGroup.append(svgEl("line", { x1: 37, y1: 26, x2: 41, y2: 26, stroke: "rgba(255,255,255,0.6)", "stroke-width": 1.5, "stroke-linecap": "round" }));
      break;
    case 4: // Wide surprised
      eyeGroup.append(svgEl("circle", { cx: 23, cy: 29, r: 5.2, fill: "#fff", stroke: "#111827", "stroke-width": 2 }));
      eyeGroup.append(svgEl("circle", { cx: 41, cy: 29, r: 5.2, fill: "#fff", stroke: "#111827", "stroke-width": 2 }));
      eyeGroup.append(svgEl("circle", { cx: 23, cy: 29, r: 2.2, fill: "#111827" }));
      eyeGroup.append(svgEl("circle", { cx: 41, cy: 29, r: 2.2, fill: "#111827" }));
      break;
    case 5: // Sleepy / cool brows
    default:
      eyeGroup.append(svgEl("path", { d: "M19 29 Q23 33 27 29", fill: "none", stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      eyeGroup.append(svgEl("path", { d: "M37 29 Q41 33 45 29", fill: "none", stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      eyeGroup.append(svgEl("line", { x1: 18, y1: 23, x2: 27, y2: 25, stroke: "#111827", "stroke-width": 2.5, "stroke-linecap": "round" }));
      eyeGroup.append(svgEl("line", { x1: 37, y1: 25, x2: 46, y2: 23, stroke: "#111827", "stroke-width": 2.5, "stroke-linecap": "round" }));
      break;
  }
  svg.append(eyeGroup);

  // Mouth
  const mouthGroup = svgEl("g", {});
  switch (skin.mouth) {
    case 0: // Smile
      mouthGroup.append(svgEl("path", { d: "M24 39 Q32 46 40 39", fill: "none", stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      break;
    case 1: // Grin
      mouthGroup.append(svgEl("path", { d: "M22 38 Q32 49 42 38 Z", fill: "#fff", stroke: "#111827", "stroke-width": 2.2, "stroke-linejoin": "round" }));
      break;
    case 2: // Neutral line
      mouthGroup.append(svgEl("line", { x1: 25, y1: 41, x2: 39, y2: 41, stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      break;
    case 3: // Oh!
      mouthGroup.append(svgEl("ellipse", { cx: 32, cy: 41, rx: 4.5, ry: 5.5, fill: "#111827" }));
      break;
    case 4: // Smirk
      mouthGroup.append(svgEl("path", { d: "M25 42 Q33 43 40 37", fill: "none", stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      break;
    case 5: // Tongue out
    default:
      mouthGroup.append(svgEl("path", { d: "M24 39 Q32 46 40 39", fill: "none", stroke: "#111827", "stroke-width": 2.8, "stroke-linecap": "round" }));
      mouthGroup.append(svgEl("path", { d: "M28 42 C28 49, 36 49, 36 42 Z", fill: "#f43f5e", stroke: "#111827", "stroke-width": 1.6 }));
      break;
  }
  svg.append(mouthGroup);

  return svg;
}
