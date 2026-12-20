// Plain JSON-like map data for the Dropship Lobby and The Skeld.
// Zero DOM/Node dependencies — used on both server (collision/vision) and client (rendering).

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
  // Outer walls + interior props (crates & console)
  walls: [
    // Outer bounds
    { x: 60, y: 40, w: 840, h: 40 },
    { x: 60, y: 500, w: 840, h: 40 },
    { x: 60, y: 40, w: 40, h: 500 },
    { x: 860, y: 40, w: 40, h: 500 },
    // Decorative cargo crates (solid props)
    { x: 140, y: 120, w: 96, h: 64 },
    { x: 724, y: 120, w: 96, h: 64 },
    { x: 140, y: 396, w: 84, h: 68 },
    { x: 736, y: 396, w: 84, h: 68 },
    // Central engine console pedestal (solid)
    { x: 424, y: 106, w: 112, h: 44 },
  ],
  stations: [
    {
      id: "laptop",
      type: "rules_laptop",
      label: "Game Rules",
      x: 480,
      y: 162,
      radius: 78,
      color: "#38bdf8",
    },
    {
      id: "wardrobe",
      type: "dress_area",
      label: "Customize",
      x: 240,
      y: 290,
      radius: 82,
      color: "#f59e0b",
    },
  ],
  // 16 non-overlapping spawn points spread around the dropship floor
  spawns: [
    { x: 380, y: 270 }, { x: 440, y: 270 }, { x: 520, y: 270 }, { x: 580, y: 270 },
    { x: 350, y: 330 }, { x: 410, y: 330 }, { x: 480, y: 330 }, { x: 550, y: 330 }, { x: 610, y: 330 },
    { x: 380, y: 390 }, { x: 440, y: 390 }, { x: 520, y: 390 }, { x: 580, y: 390 },
    { x: 410, y: 445 }, { x: 480, y: 445 }, { x: 550, y: 445 },
  ],
});

// Placeholder Skeld room list for teleport dropdown / Milestone 3 full layout expansion.
export const SKELD_ROOMS = Object.freeze([
  { id: "cafeteria", name: "Cafeteria" },
  { id: "weapons", name: "Weapons" },
  { id: "o2", name: "O2" },
  { id: "navigation", name: "Navigation" },
  { id: "shields", name: "Shields" },
  { id: "communications", name: "Communications" },
  { id: "storage", name: "Storage" },
  { id: "admin", name: "Admin" },
  { id: "electrical", name: "Electrical" },
  { id: "lower_engine", name: "Lower Engine" },
  { id: "security", name: "Security" },
  { id: "reactor", name: "Reactor" },
  { id: "upper_engine", name: "Upper Engine" },
  { id: "medbay", name: "MedBay" },
]);
