// Plain JSON-like map data for Dropship Lobby and The Skeld.
// Zero DOM/Node dependencies — used on both server (collision/vision/anti-cheat) and client (rendering).
// SKELD_MAP is traced 1:1 from games/amongus/assets/skeld-map.jpg (1024 x 573 -> 2560 x 1433 at SCALE = 2.5).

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

// Point-in-polygon (ray casting) for baking angled rooms accurately onto the collision grid.
function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polyBounds(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// ---------------------------------------------------------------------------
// THE SKELD — 1:1 traced from games/amongus/assets/skeld-map.jpg (1024 x 573)
// ---------------------------------------------------------------------------
const IMG_W = 1024;
const IMG_H = 573;
const SCALE = 2.5;
const SKELD_W = Math.round(IMG_W * SCALE); // 2560
const SKELD_H = Math.round(IMG_H * SCALE); // 1433
const TILE = 20; // 8px in image space — crisp walls & angled hull fidelity

const sx = (v) => Math.round(v * SCALE);
const sRect = (x, y, w, h) => ({ x: sx(x), y: sx(y), w: sx(w), h: sx(h) });
const sPoly = (pts) => pts.map(([x, y]) => [sx(x), sx(y)]);

// Walkable polygons in image pixel coordinates (1024 x 573)
const SKELD_ROOM_POLYS = [
  { id: "cafeteria", name: "Cafeteria", poly: [[496, 20], [640, 20], [702, 84], [702, 178], [636, 244], [512, 244], [457, 191], [457, 62]], color: "#526072" },
  { id: "upper_engine", name: "Upper Engine", poly: [[184, 68], [264, 68], [264, 174], [180, 174], [180, 96]], color: "#4b5563" },
  { id: "lower_engine", name: "Lower Engine", poly: [[180, 358], [264, 358], [264, 440], [180, 440]], color: "#4b5563" },
  { id: "reactor", name: "Reactor", poly: [[102, 176], [166, 176], [166, 336], [102, 336]], color: "#3f4a5c" },
  { id: "security", name: "Security", poly: [[286, 204], [336, 204], [336, 306], [286, 306]], color: "#454f5e" },
  { id: "medbay", name: "MedBay", poly: [[346, 180], [470, 180], [470, 272], [346, 272]], color: "#3b5b6b" },
  { id: "electrical", name: "Electrical", poly: [[378, 302], [478, 302], [478, 430], [378, 430]], color: "#4d4638" },
  { id: "storage", name: "Storage", poly: [[520, 328], [610, 328], [610, 514], [520, 514], [482, 476], [482, 366]], color: "#5c4d3e" },
  { id: "admin", name: "Admin", poly: [[642, 280], [744, 280], [744, 366], [642, 366]], color: "#3f524a" },
  { id: "o2", name: "O2", poly: [[694, 188], [762, 188], [762, 248], [694, 248]], color: "#365345" },
  { id: "weapons", name: "Weapons", poly: [[770, 56], [812, 56], [866, 112], [866, 168], [770, 168]], color: "#475569" },
  { id: "navigation", name: "Navigation", poly: [[932, 204], [996, 204], [996, 286], [932, 286]], color: "#3c4c63" },
  { id: "shields", name: "Shields", poly: [[754, 342], [840, 342], [840, 460], [754, 460]], color: "#4c5669" },
  { id: "communications", name: "Communications", poly: [[632, 446], [736, 446], [736, 522], [632, 522]], color: "#434c5e" },
];

const SKELD_ROOM_DEFS = SKELD_ROOM_POLYS.map((r) => {
  const poly = sPoly(r.poly);
  const b = polyBounds(poly);
  return { id: r.id, name: r.name, poly, ...b, color: r.color };
});

// Walkable corridors in world units
const SKELD_CORRIDORS = [
  sRect(262, 108, 198, 32),  // Upper Engine <-> Cafeteria
  sRect(386, 136, 36, 48),   // MedBay neck
  sRect(700, 108, 74, 34),   // Cafeteria <-> Weapons
  sRect(208, 172, 34, 190),  // West spine
  sRect(162, 240, 50, 36),   // Reactor <-> West spine
  sRect(238, 240, 52, 36),   // Security <-> West spine
  sRect(262, 398, 94, 28),   // Lower Engine -> bend
  sRect(328, 400, 28, 70),   // bend down
  sRect(328, 444, 158, 28),  // bottom-left <-> Storage
  sRect(392, 424, 34, 26),   // Electrical -> bottom corridor
  sRect(564, 242, 30, 92),   // Central spine
  sRect(590, 276, 56, 30),   // Admin branch
  sRect(608, 408, 148, 32),  // Storage <-> Shields
  sRect(702, 434, 34, 18),   // Comms branch down
  sRect(792, 164, 36, 84),   // East spine top
  sRect(758, 206, 44, 36),   // O2 junction
  sRect(800, 210, 56, 68),   // Nav junction
  sRect(796, 272, 32, 80),   // East spine down to Shields
  sRect(852, 228, 82, 32),   // Navigation branch
];

// Solid interior walls (block BOTH walking collision AND line-of-sight vision!)
const INNER_WALL_RECTS = [
  sRect(378, 344, 58, 34),   // Electrical L-shaped panel block
];

// Solid low obstacles (block walking collision, do NOT block vision!)
const TABLE_RECT = sRect(548, 111, 56, 38); // Cafeteria center emergency table
const LOW_OBSTACLE_RECTS = [
  TABLE_RECT,
  sRect(492, 54, 58, 38),    // Cafeteria TL table
  sRect(602, 54, 58, 38),    // Cafeteria TR table
  sRect(492, 169, 58, 38),   // Cafeteria BL table
  sRect(602, 169, 58, 38),   // Cafeteria BR table
  sRect(520, 396, 62, 64),   // Storage central crates
  sRect(664, 326, 56, 26),   // Admin map table
];

function buildWallRectsFromWalkable(width, height, roomPolys, corridors, tileSize) {
  const cols = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  const solid = Array.from({ length: rows }, () => new Uint8Array(cols).fill(1));

  // Carve rooms (polygon accurate!)
  for (const r of roomPolys) {
    const c0 = Math.max(0, Math.floor(r.x / tileSize));
    const r0 = Math.max(0, Math.floor(r.y / tileSize));
    const c1 = Math.min(cols - 1, Math.ceil((r.x + r.w) / tileSize) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((r.y + r.h) / tileSize) - 1);
    for (let row = r0; row <= r1; row++) {
      const py = (row + 0.5) * tileSize;
      for (let col = c0; col <= c1; col++) {
        const px = (col + 0.5) * tileSize;
        if (pointInPoly(px, py, r.poly)) {
          solid[row][col] = 0;
        }
      }
    }
  }

  // Carve corridors
  for (const c of corridors) {
    const c0 = Math.max(0, Math.floor(c.x / tileSize));
    const r0 = Math.max(0, Math.floor(c.y / tileSize));
    const c1 = Math.min(cols - 1, Math.ceil((c.x + c.w) / tileSize) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((c.y + c.h) / tileSize) - 1);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        solid[row][col] = 0;
      }
    }
  }

  // Merge adjacent solid tiles bordering walkable cells into thin strips for crisp, fast raycasting
  const walls = [];
  for (let row = 0; row < rows; row++) {
    let start = -1;
    for (let col = 0; col <= cols; col++) {
      const isSolid = col < cols && solid[row][col] === 1;
      if (isSolid && start === -1) {
        start = col;
      } else if (!isSolid && start !== -1) {
        let touchesWalkable = false;
        for (let cc = start; cc < col; cc++) {
          if (
            (row > 0 && solid[row - 1][cc] === 0) ||
            (row < rows - 1 && solid[row + 1][cc] === 0) ||
            (cc > 0 && solid[row][cc - 1] === 0) ||
            (cc < cols - 1 && solid[row][cc + 1] === 0)
          ) {
            touchesWalkable = true;
            break;
          }
        }
        if (touchesWalkable) {
          walls.push({
            x: start * tileSize,
            y: row * tileSize,
            w: (col - start) * tileSize,
            h: tileSize,
          });
        }
        start = -1;
      }
    }
  }
  return walls;
}

// 13 Sabotage Doors aligned directly over the steel doorways in skeld-map.jpg
const SKELD_DOORS = [
  { id: "door_cafe_w", room: "cafeteria", ...sRect(450, 108, 10, 32) },
  { id: "door_cafe_e", room: "cafeteria", ...sRect(700, 108, 10, 34) },
  { id: "door_cafe_s", room: "cafeteria", ...sRect(564, 240, 30, 10) },
  { id: "door_medbay", room: "medbay", ...sRect(386, 168, 36, 10) },
  { id: "door_upper_e", room: "upper_engine", ...sRect(262, 108, 10, 32) },
  { id: "door_upper_s", room: "upper_engine", ...sRect(208, 170, 34, 10) },
  { id: "door_lower_n", room: "lower_engine", ...sRect(208, 354, 34, 10) },
  { id: "door_lower_e", room: "lower_engine", ...sRect(262, 398, 10, 28) },
  { id: "door_security", room: "security", ...sRect(278, 240, 10, 36) },
  { id: "door_electrical", room: "electrical", ...sRect(392, 426, 34, 10) },
  { id: "door_storage_w", room: "storage", ...sRect(474, 444, 10, 28) },
  { id: "door_storage_n", room: "storage", ...sRect(564, 324, 30, 10) },
  { id: "door_storage_e", room: "storage", ...sRect(606, 408, 10, 32) },
];

// 14 vents in the exact 6-loop Skeld network
const SKELD_VENTS = [
  // Loop 1: Reactor (N) <-> Upper Engine
  { id: "v_reactor_n", room: "reactor", x: sx(152), y: sx(196), links: ["v_upper_engine"] },
  { id: "v_upper_engine", room: "upper_engine", x: sx(248), y: sx(94), links: ["v_reactor_n"] },
  // Loop 2: Reactor (S) <-> Lower Engine
  { id: "v_reactor_s", room: "reactor", x: sx(152), y: sx(316), links: ["v_lower_engine"] },
  { id: "v_lower_engine", room: "lower_engine", x: sx(248), y: sx(420), links: ["v_reactor_s"] },
  // Loop 3: Electrical <-> MedBay <-> Security
  { id: "v_electrical", room: "electrical", x: sx(398), y: sx(322), links: ["v_medbay", "v_security"] },
  { id: "v_medbay", room: "medbay", x: sx(366), y: sx(256), links: ["v_electrical", "v_security"] },
  { id: "v_security", room: "security", x: sx(304), y: sx(222), links: ["v_electrical", "v_medbay"] },
  // Loop 4: Admin <-> Cafeteria <-> Hallway (East)
  { id: "v_admin", room: "admin", x: sx(722), y: sx(348), links: ["v_cafeteria", "v_hallway_e"] },
  { id: "v_cafeteria", room: "cafeteria", x: sx(680), y: sx(158), links: ["v_admin", "v_hallway_e"] },
  { id: "v_hallway_e", room: "weapons", x: sx(812), y: sx(202), links: ["v_admin", "v_cafeteria"] },
  // Loop 5: Nav (N) <-> Weapons
  { id: "v_nav_n", room: "navigation", x: sx(948), y: sx(222), links: ["v_weapons"] },
  { id: "v_weapons", room: "weapons", x: sx(804), y: sx(74), links: ["v_nav_n"] },
  // Loop 6: Nav (S) <-> Shields
  { id: "v_nav_s", room: "navigation", x: sx(948), y: sx(268), links: ["v_shields"] },
  { id: "v_shields", room: "shields", x: sx(772), y: sx(442), links: ["v_nav_s"] },
];

// 4 Hallway Security Cameras
const SKELD_CAMERAS = [
  { id: "cam_nw", label: "NW Hall (MedBay)", x: sx(404), y: sx(122) },
  { id: "cam_w", label: "W Hall (Security)", x: sx(226), y: sx(258) },
  { id: "cam_c", label: "Central (Admin)", x: sx(580), y: sx(292) },
  { id: "cam_e", label: "East Hall (Nav)", x: sx(836), y: sx(244) },
];

// Interactive task stations mapped onto their real locations on skeld-map.jpg
const SKELD_TASKS = [
  // Common
  { id: "swipe_card", title: "Swipe Card", kind: "common", room: "admin", x: sx(706), y: sx(338) },
  { id: "wire_elec", title: "Fix Wiring (1/3)", kind: "common", room: "electrical", x: sx(408), y: sx(316) },
  { id: "wire_stor", title: "Fix Wiring (2/3)", kind: "common", room: "storage", x: sx(542), y: sx(342) },
  { id: "wire_cafe", title: "Fix Wiring (3/3)", kind: "common", room: "cafeteria", x: sx(656), y: sx(48) },

  // Short
  { id: "calibrate_dist", title: "Calibrate Distributor", kind: "short", room: "electrical", x: sx(462), y: sx(318) },
  { id: "chart_course", title: "Chart Course", kind: "short", room: "navigation", x: sx(982), y: sx(232) },
  { id: "clean_o2", title: "Clean O2 Filter", kind: "short", room: "o2", x: sx(726), y: sx(206) },
  { id: "clean_vent", title: "Clean Vent", kind: "short", room: "medbay", x: sx(366), y: sx(256) },
  { id: "clear_asteroids", title: "Clear Asteroids", kind: "short", room: "weapons", x: sx(808), y: sx(118), visual: true },
  { id: "divert_power", title: "Divert Power", kind: "short", room: "electrical", x: sx(436), y: sx(318) },
  { id: "accept_power", title: "Accept Power", kind: "short", room: "navigation", x: sx(952), y: sx(214) },
  { id: "prime_shields", title: "Prime Shields", kind: "short", room: "shields", x: sx(776), y: sx(412), visual: true },
  { id: "stabilize_steer", title: "Stabilize Steering", kind: "short", room: "navigation", x: sx(982), y: sx(258) },
  { id: "unlock_manifolds", title: "Unlock Manifolds", kind: "short", room: "reactor", x: sx(118), y: sx(218) },
  { id: "download_data", title: "Download Data", kind: "short", room: "cafeteria", x: sx(476), y: sx(68) },
  { id: "upload_data", title: "Upload Data", kind: "short", room: "admin", x: sx(668), y: sx(292) },

  // Long
  { id: "align_engine", title: "Align Engine Output", kind: "long", room: "upper_engine", x: sx(224), y: sx(122) },
  { id: "empty_garbage", title: "Empty Garbage", kind: "long", room: "storage", x: sx(590), y: sx(494), visual: true },
  { id: "fuel_engines", title: "Fuel Engines", kind: "long", room: "lower_engine", x: sx(224), y: sx(404) },
  { id: "inspect_sample", title: "Inspect Sample", kind: "long", room: "medbay", x: sx(454), y: sx(226) },
  { id: "start_reactor", title: "Start Reactor", kind: "long", room: "reactor", x: sx(118), y: sx(264) },
  { id: "submit_scan", title: "Submit Scan", kind: "long", room: "medbay", x: sx(426), y: sx(252), visual: true },
];

// Special consoles (Emergency Button, Security Cameras, Admin Map, Sabotage Fixes)
const SKELD_STATIONS = [
  { id: "emergency_btn", type: "emergency", label: "Emergency", room: "cafeteria", x: sx(576), y: sx(130), radius: 84, color: "#ef4444" },
  { id: "security_cam", type: "cameras", label: "Cameras", room: "security", x: sx(312), y: sx(226), radius: 68, color: "#38bdf8" },
  { id: "admin_map", type: "admin", label: "Admin Map", room: "admin", x: sx(692), y: sx(338), radius: 74, color: "#22c55e" },
  // Sabotage fix consoles
  { id: "sab_lights", type: "fix_lights", label: "Fix Lights", room: "electrical", x: sx(412), y: sx(384), radius: 68, color: "#facc15" },
  { id: "sab_comms", type: "fix_comms", label: "Fix Comms", room: "communications", x: sx(686), y: sx(504), radius: 68, color: "#a855f7" },
  { id: "sab_reactor_n", type: "fix_reactor", label: "Reactor N", room: "reactor", x: sx(122), y: sx(196), radius: 68, color: "#ef4444" },
  { id: "sab_reactor_s", type: "fix_reactor", label: "Reactor S", room: "reactor", x: sx(122), y: sx(312), radius: 68, color: "#ef4444" },
  { id: "sab_o2_o2", type: "fix_o2", label: "O2 Keypad", room: "o2", x: sx(746), y: sx(232), radius: 68, color: "#0ea5e9" },
  { id: "sab_o2_admin", type: "fix_o2", label: "Admin O2", room: "admin", x: sx(722), y: sx(304), radius: 68, color: "#0ea5e9" },
];

// 16 non-overlapping spawns arranged cleanly around the Cafeteria emergency table
const SKELD_SPAWNS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  return {
    x: Math.round(sx(576) + Math.cos(angle) * 116),
    y: Math.round(sx(130) + Math.sin(angle) * 86),
  };
});

const bakedWalls = buildWallRectsFromWalkable(
  SKELD_W,
  SKELD_H,
  SKELD_ROOM_DEFS,
  SKELD_CORRIDORS,
  TILE,
);
bakedWalls.push(...INNER_WALL_RECTS);

// Build vision segments BEFORE adding low obstacles (tables, crates, admin table)
// so they block walking collision without blocking line-of-sight!
const wallSegments = [];
for (const w of bakedWalls) {
  wallSegments.push(...rectToSegments(w));
}
bakedWalls.push(...LOW_OBSTACLE_RECTS);

export const SKELD_MAP = Object.freeze({
  id: "skeld",
  name: "The Skeld",
  width: SKELD_W,
  height: SKELD_H,
  backgroundImage: "./games/amongus/assets/skeld-map.jpg",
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
    if (r.poly) {
      if (pointInPoly(x, y, r.poly)) return r;
    } else if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r;
    }
  }
  return null;
}

export function rectSegments(r) {
  return rectToSegments(r);
}
