// Plain JSON-like map data for Dropship Lobby and The Skeld.
// Zero DOM/Node dependencies — used on both server (collision/vision/anti-cheat) and client (rendering).
// SKELD_MAP is traced 1:1 from games/amongus/assets/skeld-map.jpg (2048 x 1146, base 1024 x 573 -> 3482 x 1948 at SCALE = 3.4).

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
// THE SKELD — 1:1 traced from games/amongus/assets/skeld-map.jpg (base 1024 x 573)
// Scaled up to 3482 x 1948 so rooms & hallways feel spacious relative to crewmates.
// ---------------------------------------------------------------------------
const IMG_W = 1024;
const IMG_H = 573;
const SCALE = 3.4;
const SKELD_W = Math.round(IMG_W * SCALE); // 3482
const SKELD_H = Math.round(IMG_H * SCALE); // 1948
const TILE = 16; // crisp collision grid (~4.7px in base image coordinates)

const sx = (v) => Math.round(v * SCALE);
const sRect = (x, y, w, h) => ({ x: sx(x), y: sx(y), w: sx(w), h: sx(h) });
const sPoly = (pts) => pts.map(([x, y]) => [sx(x), sx(y)]);
const sSeg = (x1, y1, x2, y2) => ({ x1: sx(x1), y1: sx(y1), x2: sx(x2), y2: sx(y2) });

// Walkable polygons in base image coordinates (1024 x 573)
const SKELD_ROOM_POLYS = [
  { id: "cafeteria", name: "Cafeteria", poly: [[496, 20], [640, 20], [702, 84], [702, 178], [636, 244], [512, 244], [458, 190], [458, 62]], color: "#526072" },
  { id: "upper_engine", name: "Upper Engine", poly: [[182, 80], [260, 80], [260, 174], [180, 174], [180, 96]], color: "#4b5563" },
  { id: "lower_engine", name: "Lower Engine", poly: [[180, 358], [260, 358], [260, 440], [180, 440]], color: "#4b5563" },
  { id: "reactor", name: "Reactor", poly: [[102, 176], [166, 176], [166, 336], [102, 336]], color: "#3f4a5c" },
  { id: "security", name: "Security", poly: [[286, 204], [336, 204], [336, 306], [286, 306]], color: "#454f5e" },
  { id: "medbay", name: "MedBay", poly: [[346, 180], [448, 180], [456, 208], [468, 272], [346, 272]], color: "#3b5b6b" },
  { id: "electrical", name: "Electrical", poly: [[378, 302], [466, 302], [466, 426], [378, 426]], color: "#4d4638" },
  { id: "storage", name: "Storage", poly: [[520, 328], [608, 328], [608, 518], [520, 518], [486, 476], [486, 366]], color: "#5c4d3e" },
  { id: "admin", name: "Admin", poly: [[642, 280], [744, 280], [744, 366], [642, 366]], color: "#3f524a" },
  { id: "o2", name: "O2", poly: [[698, 190], [760, 190], [760, 246], [698, 246]], color: "#365345" },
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
  sRect(258, 108, 204, 32),  // Upper Engine <-> Cafeteria
  sRect(386, 136, 36, 48),   // MedBay neck
  sRect(700, 108, 74, 34),   // Cafeteria <-> Weapons
  sRect(208, 172, 34, 190),  // West spine
  sRect(162, 240, 50, 36),   // Reactor <-> West spine
  sRect(238, 240, 52, 36),   // Security <-> West spine
  sRect(258, 398, 98, 28),   // Lower Engine -> bend
  sRect(328, 400, 28, 70),   // bend down
  sRect(328, 444, 162, 28),  // bottom-left <-> Storage
  sRect(392, 422, 34, 28),   // Electrical -> bottom corridor
  sRect(564, 242, 30, 92),   // Central spine
  sRect(590, 276, 56, 30),   // Admin branch
  sRect(606, 408, 150, 32),  // Storage <-> Shields
  sRect(702, 434, 34, 18),   // Comms branch down
  sRect(792, 164, 36, 84),   // East spine top
  sRect(756, 206, 46, 34),   // O2 junction
  sRect(800, 210, 56, 62),   // Nav junction
  sRect(796, 270, 32, 82),   // East spine down to Shields
  sRect(852, 228, 82, 32),   // Navigation branch
];

// Explicit SOLID interior walls (block BOTH walking collision AND vision/darkness!)
const INNER_WALL_RECTS = [
  // Electrical <-> Storage thick solid dividing wall (fixes image_3bdfbc leak)
  sRect(466, 298, 20, 134),
  // Upper Engine upper-right solid corner above doorway (fixes image_3bd7d8)
  sRect(260, 68, 10, 40),
  // Lower Engine upper-right solid corner above doorway (fixes image_3bd75f)
  sRect(260, 356, 10, 42),
  // O2 bottom & left solid perimeter (fixes image_3bdbb7)
  sRect(688, 246, 74, 12),
  sRect(688, 184, 10, 72),
  sRect(760, 240, 36, 30),
  // Storage right solid wall & bottom hazard edge (fixes image_3bdf59)
  sRect(608, 326, 10, 82),
  sRect(608, 440, 10, 82),
  sRect(516, 518, 100, 10),
  // MedBay / Cafeteria upper vertical divider (fixes image_3bd01f)
  sRect(448, 160, 10, 44),
];

// Extra exact diagonal vision-blocking segments (matches red lines cleanly with zero stair-stepping!)
const EXTRA_VISION_SEGMENTS = [
  // Cafeteria BL <-> MedBay angled wall (fixes image_3bd01f)
  sSeg(454, 180, 512, 246),
  // O2 top-left diagonal wall (fixes image_3bdbb7)
  sSeg(688, 210, 718, 182),
  // Electrical right angled edge against Storage (fixes image_3bdfbc)
  sSeg(468, 302, 468, 430),
  // Storage bottom-right wall (fixes image_3bdf59)
  sSeg(610, 328, 610, 520),
  sSeg(520, 520, 612, 520),
];

// Solid LOW obstacles (blue/purple lines: block WALKING ONLY, do NOT block vision or darken!)
const TABLE_RECT = sRect(548, 111, 56, 38); // Cafeteria center emergency table
const LOW_OBSTACLE_RECTS = [
  TABLE_RECT,
  sRect(492, 54, 58, 38),    // Cafeteria TL table
  sRect(602, 54, 58, 38),    // Cafeteria TR table
  sRect(492, 169, 58, 38),   // Cafeteria BL table
  sRect(602, 169, 58, 38),   // Cafeteria BR table
  sRect(520, 396, 62, 64),   // Storage central crates
  sRect(664, 326, 56, 26),   // Admin map table
  sRect(176, 98, 76, 46),    // Upper Engine thruster (image_3bd7d8 blue box)
  sRect(176, 378, 76, 46),   // Lower Engine thruster (image_3bd75f blue box)
  sRect(376, 342, 58, 36),   // Electrical breaker panel (image_3bdfbc blue box)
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
  { id: "door_upper_e", room: "upper_engine", ...sRect(258, 108, 10, 32) },
  { id: "door_upper_s", room: "upper_engine", ...sRect(208, 170, 34, 10) },
  { id: "door_lower_n", room: "lower_engine", ...sRect(208, 354, 34, 10) },
  { id: "door_lower_e", room: "lower_engine", ...sRect(258, 398, 10, 28) },
  { id: "door_security", room: "security", ...sRect(278, 240, 10, 36) },
  { id: "door_electrical", room: "electrical", ...sRect(392, 424, 34, 10) },
  { id: "door_storage_w", room: "storage", ...sRect(478, 444, 10, 28) },
  { id: "door_storage_n", room: "storage", ...sRect(564, 324, 30, 10) },
  { id: "door_storage_e", room: "storage", ...sRect(604, 408, 10, 32) },
];

// 14 vents in the exact 6-loop Skeld network
const SKELD_VENTS = [
  // Loop 1: Reactor (N) <-> Upper Engine
  { id: "v_reactor_n", room: "reactor", x: sx(152), y: sx(196), links: ["v_upper_engine"] },
  { id: "v_upper_engine", room: "upper_engine", x: sx(248), y: sx(92), links: ["v_reactor_n"] },
  // Loop 2: Reactor (S) <-> Lower Engine
  { id: "v_reactor_s", room: "reactor", x: sx(152), y: sx(316), links: ["v_lower_engine"] },
  { id: "v_lower_engine", room: "lower_engine", x: sx(248), y: sx(426), links: ["v_reactor_s"] },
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
  { id: "swipe_card", title: "Swipe Card", kind: "common", room: "admin", x: sx(726), y: sx(338) },
  { id: "wire_elec", title: "Fix Wiring (1/3)", kind: "common", room: "electrical", x: sx(408), y: sx(316) },
  { id: "wire_stor", title: "Fix Wiring (2/3)", kind: "common", room: "storage", x: sx(542), y: sx(342) },
  { id: "wire_cafe", title: "Fix Wiring (3/3)", kind: "common", room: "cafeteria", x: sx(656), y: sx(48) },

  // Short
  { id: "calibrate_dist", title: "Calibrate Distributor", kind: "short", room: "electrical", x: sx(454), y: sx(318) },
  { id: "chart_course", title: "Chart Course", kind: "short", room: "navigation", x: sx(982), y: sx(232) },
  { id: "clean_o2", title: "Clean O2 Filter", kind: "short", room: "o2", x: sx(726), y: sx(206) },
  { id: "clean_vent", title: "Clean Vent", kind: "short", room: "medbay", x: sx(366), y: sx(256) },
  { id: "clear_asteroids", title: "Clear Asteroids", kind: "short", room: "weapons", x: sx(808), y: sx(118), visual: true },
  { id: "divert_power", title: "Divert Power", kind: "short", room: "electrical", x: sx(432), y: sx(318) },
  { id: "accept_power", title: "Accept Power", kind: "short", room: "navigation", x: sx(952), y: sx(214) },
  { id: "prime_shields", title: "Prime Shields", kind: "short", room: "shields", x: sx(776), y: sx(412), visual: true },
  { id: "stabilize_steer", title: "Stabilize Steering", kind: "short", room: "navigation", x: sx(982), y: sx(258) },
  { id: "unlock_manifolds", title: "Unlock Manifolds", kind: "short", room: "reactor", x: sx(118), y: sx(218) },
  { id: "download_data", title: "Download Data", kind: "short", room: "cafeteria", x: sx(476), y: sx(68) },
  { id: "upload_data", title: "Upload Data", kind: "short", room: "admin", x: sx(668), y: sx(292) },

  // Long
  { id: "align_engine", title: "Align Engine Output", kind: "long", room: "upper_engine", x: sx(224), y: sx(156) },
  { id: "empty_garbage", title: "Empty Garbage", kind: "long", room: "storage", x: sx(590), y: sx(494), visual: true },
  { id: "fuel_engines", title: "Fuel Engines", kind: "long", room: "lower_engine", x: sx(224), y: sx(368) },
  { id: "inspect_sample", title: "Inspect Sample", kind: "long", room: "medbay", x: sx(446), y: sx(226) },
  { id: "start_reactor", title: "Start Reactor", kind: "long", room: "reactor", x: sx(118), y: sx(264) },
  { id: "submit_scan", title: "Submit Scan", kind: "long", room: "medbay", x: sx(426), y: sx(252), visual: true },
];

// Special consoles (Emergency Button, Security Cameras, Admin Map, Sabotage Fixes)
const SKELD_STATIONS = [
  { id: "emergency_btn", type: "emergency", label: "Emergency", room: "cafeteria", x: sx(576), y: sx(130), radius: 112, color: "#ef4444" },
  { id: "security_cam", type: "cameras", label: "Cameras", room: "security", x: sx(312), y: sx(226), radius: 80, color: "#38bdf8" },
  { id: "admin_map", type: "admin", label: "Admin Map", room: "admin", x: sx(692), y: sx(338), radius: 96, color: "#22c55e" },
  // Sabotage fix consoles
  { id: "sab_lights", type: "fix_lights", label: "Fix Lights", room: "electrical", x: sx(412), y: sx(392), radius: 80, color: "#facc15" },
  { id: "sab_comms", type: "fix_comms", label: "Fix Comms", room: "communications", x: sx(686), y: sx(504), radius: 80, color: "#a855f7" },
  { id: "sab_reactor_n", type: "fix_reactor", label: "Reactor N", room: "reactor", x: sx(122), y: sx(196), radius: 80, color: "#ef4444" },
  { id: "sab_reactor_s", type: "fix_reactor", label: "Reactor S", room: "reactor", x: sx(122), y: sx(312), radius: 80, color: "#ef4444" },
  { id: "sab_o2_o2", type: "fix_o2", label: "O2 Keypad", room: "o2", x: sx(744), y: sx(232), radius: 80, color: "#0ea5e9" },
  { id: "sab_o2_admin", type: "fix_o2", label: "Admin O2", room: "admin", x: sx(722), y: sx(304), radius: 80, color: "#0ea5e9" },
];

// 16 non-overlapping spawns arranged cleanly around the Cafeteria emergency table
const SKELD_SPAWNS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  return {
    x: Math.round(sx(576) + Math.cos(angle) * 142),
    y: Math.round(sx(130) + Math.sin(angle) * 108),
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

// Build vision segments BEFORE adding low obstacles (tables, crates, engine thrusters, electrical panel)
// so they block walking collision WITHOUT blocking vision or darkening!
const wallSegments = [];
for (const w of bakedWalls) {
  wallSegments.push(...rectToSegments(w));
}
wallSegments.push(...EXTRA_VISION_SEGMENTS);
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
