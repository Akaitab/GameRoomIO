// Plain JSON-like map data for Dropship Lobby and The Skeld.
// Zero DOM/Node dependencies — used on both server (collision/vision/anti-cheat) and client (rendering).

export const LOBBY_MAP = Object.freeze({
  id: "lobby",
  name: "Dropship Lobby",
  width: 960,
  height: 580,
  floorColor: "#3a4556",
  wallColor: "#1b2230",
  rooms: [
    { id: "dropship", name: "Dropship", x: 100, y: 80, w: 760, h: 420, color: "#434f63" },
  ],
  walls: [
    { x: 60, y: 40, w: 840, h: 40 },
    { x: 60, y: 500, w: 840, h: 40 },
    { x: 60, y: 40, w: 40, h: 500 },
    { x: 860, y: 40, w: 40, h: 500 },
    { x: 140, y: 120, w: 96, h: 64 },
    { x: 724, y: 120, w: 96, h: 64 },
    { x: 140, y: 396, w: 84, h: 68 },
    { x: 736, y: 396, w: 84, h: 68 },
    { x: 424, y: 106, w: 112, h: 44 },
  ],
  stations: [
    { id: "laptop", type: "rules_laptop", label: "Game Rules", x: 480, y: 162, radius: 78, color: "#38bdf8" },
    { id: "wardrobe", type: "dress_area", label: "Customize", x: 240, y: 290, radius: 82, color: "#f59e0b" },
  ],
  spawns: [
    { x: 380, y: 270 }, { x: 440, y: 270 }, { x: 520, y: 270 }, { x: 580, y: 270 },
    { x: 350, y: 330 }, { x: 410, y: 330 }, { x: 480, y: 330 }, { x: 550, y: 330 }, { x: 610, y: 330 },
    { x: 380, y: 390 }, { x: 440, y: 390 }, { x: 520, y: 390 }, { x: 580, y: 390 },
    { x: 410, y: 445 }, { x: 480, y: 445 }, { x: 550, y: 445 },
  ],
  doors: [],
  vents: [],
  cameras: [],
  tasks: [],
  wallSegments: [],
});

// Helper: convert rect {x,y,w,h} to 4 line segments for fast 2D raycasting.
function rectToSegments(r) {
  return [
    { x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y },
    { x1: r.x + r.w, y1: r.y, x2: r.x + r.w, y2: r.y + r.h },
    { x1: r.x + r.w, y1: r.y + r.h, x2: r.x, y2: r.y + r.h },
    { x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y },
  ];
}

// ---------------------------------------------------------------------------
// THE SKELD (2400 x 1400 world units, faithful 14-room layout)
// Walkable areas = rooms + corridors; walls are solid rects around/between them.
// ---------------------------------------------------------------------------

const SKELD_ROOM_DEFS = [
  // Row 1 (top)
  { id: "upper_engine", name: "Upper Engine", x: 340, y: 120, w: 280, h: 240, color: "#4b5563" },
  { id: "medbay", name: "MedBay", x: 760, y: 220, w: 250, h: 230, color: "#3b5b6b" },
  { id: "cafeteria", name: "Cafeteria", x: 1120, y: 100, w: 460, h: 360, color: "#526072" },
  { id: "weapons", name: "Weapons", x: 1740, y: 140, w: 260, h: 220, color: "#475569" },

  // Row 2 (mid)
  { id: "reactor", name: "Reactor", x: 80, y: 500, w: 210, h: 360, color: "#3f4a5c" },
  { id: "security", name: "Security", x: 460, y: 560, w: 180, h: 200, color: "#454f5e" },
  { id: "electrical", name: "Electrical", x: 720, y: 690, w: 280, h: 250, color: "#4d4638" },
  { id: "admin", name: "Admin", x: 1380, y: 600, w: 280, h: 220, color: "#3f524a" },
  { id: "o2", name: "O2", x: 1620, y: 450, w: 190, h: 160, color: "#365345" },
  { id: "navigation", name: "Navigation", x: 2080, y: 520, w: 240, h: 280, color: "#3c4c63" },

  // Row 3 (bottom)
  { id: "lower_engine", name: "Lower Engine", x: 340, y: 980, w: 280, h: 240, color: "#4b5563" },
  { id: "storage", name: "Storage", x: 1080, y: 900, w: 320, h: 360, color: "#5c4d3e" },
  { id: "communications", name: "Communications", x: 1520, y: 1020, w: 220, h: 180, color: "#434c5e" },
  { id: "shields", name: "Shields", x: 1820, y: 960, w: 230, h: 220, color: "#4c5669" },
];

const SKELD_CORRIDORS = [
  // Upper Engine <-> Cafeteria (top horizontal)
  { x: 620, y: 170, w: 500, h: 80, color: "#364152" },
  // MedBay branch down from top corridor
  { x: 850, y: 200, w: 70, h: 30, color: "#364152" },
  // Cafeteria <-> Weapons
  { x: 1580, y: 190, w: 160, h: 80, color: "#364152" },
  // Upper Engine <-> Reactor <-> Lower Engine (west vertical spine)
  { x: 350, y: 360, w: 80, h: 620, color: "#364152" },
  // Reactor <-> West corridor
  { x: 290, y: 630, w: 65, h: 90, color: "#364152" },
  // Security <-> West corridor
  { x: 425, y: 630, w: 40, h: 70, color: "#364152" },
  // Lower Engine <-> Storage (bottom-left horizontal)
  { x: 620, y: 1050, w: 460, h: 90, color: "#364152" },
  // Electrical <-> Bottom corridor
  { x: 830, y: 940, w: 70, h: 115, color: "#364152" },
  // Cafeteria <-> Storage (central vertical spine)
  { x: 1210, y: 460, w: 90, h: 440, color: "#364152" },
  // Admin <-> Central corridor
  { x: 1295, y: 670, w: 90, h: 80, color: "#364152" },
  // Storage <-> Shields (bottom-right horizontal)
  { x: 1400, y: 1060, w: 420, h: 90, color: "#364152" },
  // Comms branch up from bottom-right corridor
  { x: 1600, y: 990, w: 70, h: 75, color: "#364152" },
  // Weapons <-> Shields (east vertical spine)
  { x: 1890, y: 360, w: 80, h: 600, color: "#364152" },
  // O2 branch from east corridor
  { x: 1805, y: 495, w: 90, h: 70, color: "#364152" },
  // Navigation branch from east corridor
  { x: 1965, y: 620, w: 120, h: 90, color: "#364152" },
];

// Explicit grid-baked solid walls generated from walkable union (fast, zero leaks!).
const TILE = 40;
const SKELD_W = 2400;
const SKELD_H = 1320;

function buildWallRectsFromWalkable(width, height, walkables, tileSize) {
  const cols = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  const solid = Array.from({ length: rows }, () => new Uint8Array(cols).fill(1));

  for (const w of walkables) {
    const c0 = Math.max(0, Math.floor(w.x / tileSize));
    const r0 = Math.max(0, Math.floor(w.y / tileSize));
    const c1 = Math.min(cols - 1, Math.ceil((w.x + w.w) / tileSize) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((w.y + w.h) / tileSize) - 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        solid[r][c] = 0;
      }
    }
  }

  // Merge adjacent solid tiles horizontally into thin wall strips for speed & crisp raycasting
  const walls = [];
  for (let r = 0; r < rows; r++) {
    let start = -1;
    for (let c = 0; c <= cols; c++) {
      const isSolid = c < cols && solid[r][c] === 1;
      if (isSolid && start === -1) {
        start = c;
      } else if (!isSolid && start !== -1) {
        // Only emit wall strips bordering at least one walkable cell (cuts raycast count drastically!)
        let touchesWalkable = false;
        for (let cc = start; cc < c; cc++) {
          if (
            (r > 0 && solid[r - 1][cc] === 0) ||
            (r < rows - 1 && solid[r + 1][cc] === 0) ||
            (cc > 0 && solid[r][cc - 1] === 0) ||
            (cc < cols - 1 && solid[r][cc + 1] === 0)
          ) {
            touchesWalkable = true;
            break;
          }
        }
        if (touchesWalkable) {
          walls.push({
            x: start * tileSize,
            y: r * tileSize,
            w: (c - start) * tileSize,
            h: tileSize,
          });
        }
        start = -1;
      }
    }
  }
  return walls;
}

const SKELD_DOORS = [
  { id: "door_cafe_w", room: "cafeteria", x: 1100, y: 170, w: 22, h: 82 },
  { id: "door_cafe_e", room: "cafeteria", x: 1578, y: 190, w: 22, h: 82 },
  { id: "door_cafe_s", room: "cafeteria", x: 1210, y: 458, w: 92, h: 22 },
  { id: "door_medbay", room: "medbay", x: 850, y: 215, w: 72, h: 22 },
  { id: "door_upper_e", room: "upper_engine", x: 618, y: 170, w: 22, h: 82 },
  { id: "door_upper_s", room: "upper_engine", x: 350, y: 358, w: 82, h: 22 },
  { id: "door_lower_n", room: "lower_engine", x: 350, y: 960, w: 82, h: 22 },
  { id: "door_lower_e", room: "lower_engine", x: 618, y: 1050, w: 22, h: 92 },
  { id: "door_security", room: "security", x: 444, y: 630, w: 22, h: 72 },
  { id: "door_electrical", room: "electrical", x: 830, y: 938, w: 72, h: 22 },
  { id: "door_storage_w", room: "storage", x: 1060, y: 1050, w: 22, h: 92 },
  { id: "door_storage_n", room: "storage", x: 1210, y: 880, w: 92, h: 22 },
  { id: "door_storage_e", room: "storage", x: 1398, y: 1060, w: 22, h: 92 },
];

// 14 vents in the exact 6-loop Skeld network
const SKELD_VENTS = [
  // Loop 1: Reactor (N) <-> Upper Engine
  { id: "v_reactor_n", room: "reactor", x: 190, y: 545, links: ["v_upper_engine"] },
  { id: "v_upper_engine", room: "upper_engine", x: 560, y: 165, links: ["v_reactor_n"] },
  // Loop 2: Reactor (S) <-> Lower Engine
  { id: "v_reactor_s", room: "reactor", x: 190, y: 815, links: ["v_lower_engine"] },
  { id: "v_lower_engine", room: "lower_engine", x: 560, y: 1170, links: ["v_reactor_s"] },
  // Loop 3: Electrical <-> MedBay <-> Security
  { id: "v_electrical", room: "electrical", x: 765, y: 745, links: ["v_medbay", "v_security"] },
  { id: "v_medbay", room: "medbay", x: 810, y: 405, links: ["v_electrical", "v_security"] },
  { id: "v_security", room: "security", x: 590, y: 605, links: ["v_electrical", "v_medbay"] },
  // Loop 4: Admin <-> Cafeteria <-> Hallway (East)
  { id: "v_admin", room: "admin", x: 1615, y: 775, links: ["v_cafeteria", "v_hallway_e"] },
  { id: "v_cafeteria", room: "cafeteria", x: 1525, y: 410, links: ["v_admin", "v_hallway_e"] },
  { id: "v_hallway_e", room: "weapons", x: 1930, y: 560, links: ["v_admin", "v_cafeteria"] },
  // Loop 5: Nav (N) <-> Weapons
  { id: "v_nav_n", room: "navigation", x: 2260, y: 565, links: ["v_weapons"] },
  { id: "v_weapons", room: "weapons", x: 1945, y: 185, links: ["v_nav_n"] },
  // Loop 6: Nav (S) <-> Shields
  { id: "v_nav_s", room: "navigation", x: 2260, y: 755, links: ["v_shields"] },
  { id: "v_shields", room: "shields", x: 1995, y: 1130, links: ["v_nav_s"] },
];

// 4 Hallway Security Cameras
const SKELD_CAMERAS = [
  { id: "cam_nw", label: "NW Hall (MedBay)", x: 880, y: 205 },
  { id: "cam_w", label: "W Hall (Security)", x: 390, y: 665 },
  { id: "cam_c", label: "Central (Admin)", x: 1255, y: 705 },
  { id: "cam_e", label: "East Hall (Nav)", x: 1930, y: 660 },
];

// Interactive task & sabotage stations across all 14 rooms
const SKELD_TASKS = [
  // Common
  { id: "swipe_card", title: "Swipe Card", kind: "common", room: "admin", x: 1560, y: 685 },
  { id: "wire_elec", title: "Fix Wiring (1/3)", kind: "common", room: "electrical", x: 785, y: 715 },
  { id: "wire_stor", title: "Fix Wiring (2/3)", kind: "common", room: "storage", x: 1125, y: 955 },
  { id: "wire_cafe", title: "Fix Wiring (3/3)", kind: "common", room: "cafeteria", x: 1495, y: 155 },

  // Short
  { id: "calibrate_dist", title: "Calibrate Distributor", kind: "short", room: "electrical", x: 960, y: 730 },
  { id: "chart_course", title: "Chart Course", kind: "short", room: "navigation", x: 2265, y: 650 },
  { id: "clean_o2", title: "Clean O2 Filter", kind: "short", room: "o2", x: 1685, y: 500 },
  { id: "clean_vent", title: "Clean Vent", kind: "short", room: "medbay", x: 810, y: 405 },
  { id: "clear_asteroids", title: "Clear Asteroids", kind: "short", room: "weapons", x: 1850, y: 245, visual: true },
  { id: "divert_power", title: "Divert Power", kind: "short", room: "electrical", x: 890, y: 720 },
  { id: "accept_power", title: "Accept Power", kind: "short", room: "navigation", x: 2150, y: 565 },
  { id: "prime_shields", title: "Prime Shields", kind: "short", room: "shields", x: 1935, y: 1085, visual: true },
  { id: "stabilize_steer", title: "Stabilize Steering", kind: "short", room: "navigation", x: 2260, y: 710 },
  { id: "unlock_manifolds", title: "Unlock Manifolds", kind: "short", room: "reactor", x: 135, y: 605 },
  { id: "download_data", title: "Download Data", kind: "short", room: "cafeteria", x: 1170, y: 150 },
  { id: "upload_data", title: "Upload Data", kind: "short", room: "admin", x: 1455, y: 640 },

  // Long
  { id: "align_engine", title: "Align Engine Output", kind: "long", room: "upper_engine", x: 430, y: 215 },
  { id: "empty_garbage", title: "Empty Garbage", kind: "long", room: "storage", x: 1295, y: 1200, visual: true },
  { id: "fuel_engines", title: "Fuel Engines", kind: "long", room: "lower_engine", x: 430, y: 1110 },
  { id: "inspect_sample", title: "Inspect Sample", kind: "long", room: "medbay", x: 960, y: 315 },
  { id: "start_reactor", title: "Start Reactor", kind: "long", room: "reactor", x: 135, y: 705 },
  { id: "submit_scan", title: "Submit Scan", kind: "long", room: "medbay", x: 895, y: 365, visual: true },
];

// Special consoles (Emergency Button, Security Cameras, Admin Map, Sabotage Fixes)
const SKELD_STATIONS = [
  { id: "emergency_btn", type: "emergency", label: "Emergency", room: "cafeteria", x: 1350, y: 270, radius: 72, color: "#ef4444" },
  { id: "security_cam", type: "cameras", label: "Cameras", room: "security", x: 525, y: 655, radius: 68, color: "#38bdf8" },
  { id: "admin_map", type: "admin", label: "Admin Map", room: "admin", x: 1520, y: 740, radius: 68, color: "#22c55e" },
  // Sabotage fix consoles
  { id: "sab_lights", type: "fix_lights", label: "Fix Lights", room: "electrical", x: 810, y: 845, radius: 68, color: "#facc15" },
  { id: "sab_comms", type: "fix_comms", label: "Fix Comms", room: "communications", x: 1630, y: 1120, radius: 68, color: "#a855f7" },
  { id: "sab_reactor_n", type: "fix_reactor", label: "Reactor N", room: "reactor", x: 205, y: 585, radius: 68, color: "#ef4444" },
  { id: "sab_reactor_s", type: "fix_reactor", label: "Reactor S", room: "reactor", x: 205, y: 765, radius: 68, color: "#ef4444" },
  { id: "sab_o2_o2", type: "fix_o2", label: "O2 Keypad", room: "o2", x: 1735, y: 545, radius: 68, color: "#0ea5e9" },
  { id: "sab_o2_admin", type: "fix_o2", label: "Admin O2", room: "admin", x: 1615, y: 660, radius: 68, color: "#0ea5e9" },
];

// 16 non-overlapping spawns arranged in a ring around the Cafeteria table
const SKELD_SPAWNS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  return {
    x: Math.round(1350 + Math.cos(angle) * 112),
    y: Math.round(270 + Math.sin(angle) * 90),
  };
});

// Solid cafeteria center table (decorative obstacle)
const TABLE_RECT = { x: 1300, y: 230, w: 100, h: 80 };

const bakedWalls = buildWallRectsFromWalkable(
  SKELD_W,
  SKELD_H,
  [...SKELD_ROOM_DEFS, ...SKELD_CORRIDORS],
  TILE,
);
// Build vision segments BEFORE adding the low Cafeteria meeting table
// so the table blocks walking collision without blocking line-of-sight!
const wallSegments = [];
for (const w of bakedWalls) {
  wallSegments.push(...rectToSegments(w));
}
bakedWalls.push(TABLE_RECT);

export const SKELD_MAP = Object.freeze({
  id: "skeld",
  name: "The Skeld",
  width: SKELD_W,
  height: SKELD_H,
  floorColor: "#334155",
  wallColor: "#0f172a",
  rooms: SKELD_ROOM_DEFS,
  corridors: SKELD_CORRIDORS,
  walls: bakedWalls,
  wallSegments,
  doors: SKELD_DOORS,
  vents: SKELD_VENTS,
  cameras: SKELD_CAMERAS,
  tasks: SKELD_TASKS,
  stations: SKELD_STATIONS,
  spawns: SKELD_SPAWNS,
  tableRect: TABLE_RECT,
});

export const SKELD_ROOMS = Object.freeze(
  SKELD_ROOM_DEFS.map((r) => ({
    id: r.id,
    name: r.name,
    cx: Math.round(r.x + r.w / 2),
    cy: Math.round(r.y + r.h / 2),
  })),
);

export function getRoomAt(map, x, y) {
  if (!map || !Array.isArray(map.rooms)) return null;
  for (const r of map.rooms) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

export function rectSegments(r) {
  return rectToSegments(r);
}
