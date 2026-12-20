// Among Us shared simulation rules (pure plain JS, zero DOM/Node/network APIs).
// Runs authoritatively on the Node server and can run locally for client prediction.

import {
  BASE_MOVE_SPEED,
  COLORS,
  CREWMATE_ROLES,
  DEFAULT_SETTINGS,
  ENABLE_WIN_CONDITIONS,
  HATS,
  IMPOSTOR_ROLES,
  LOBBY_PICKABLE_ROLES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  OUTFITS,
  PLAYER_RADIUS,
  SNAPSHOT_INTERVAL_MS,
  TEST_MODE,
  sanitizeSettings,
} from "./config.js";
import { LOBBY_MAP } from "./skeld-map.js";

export const AMONGUS_EVENTS = Object.freeze([
  "in", // high-frequency movement input: [dx, dy]
  "set_setting", // host updates a single setting: { key, value }
  "set_dress", // player changes color/hat/outfit: { color?, hat?, outfit? }
  "pick_role", // TEST_MODE: player chooses desired role for next match
  "start_match", // host transitions lobby -> active match
  "return_lobby", // host returns match -> lobby
]);

function shuffle(list, randomFn) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getActiveMap(state) {
  // Milestone 3 will switch to SKELD_MAP when phase === "playing"
  return LOBBY_MAP;
}

// Circle vs Axis-Aligned Bounding Box push-out resolution (smooth wall sliding).
export function resolveCircleRect(x, y, r, rect) {
  const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - closestX;
  const dy = y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) return { x, y, collided: false };

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    return {
      x: x + (dx / dist) * push,
      y: y + (dy / dist) * push,
      collided: true,
    };
  }

  // Center is inside rect — push out along shallowest axis
  const left = x - rect.x;
  const right = rect.x + rect.w - x;
  const top = y - rect.y;
  const bottom = rect.y + rect.h - y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: rect.x - r, y, collided: true };
  if (m === right) return { x: rect.x + rect.w + r, y, collided: true };
  if (m === top) return { x, y: rect.y - r, collided: true };
  return { x, y: rect.y + rect.h + r, collided: true };
}

export function stepPosition(x, y, dx, dy, speedPx, dtSec, map, noclip = false) {
  let len = Math.hypot(dx, dy);
  if (len < 0.001) return { x, y, moving: false };
  if (len > 1) {
    dx /= len;
    dy /= len;
  }

  const totalDist = Math.hypot(dx * speedPx * dtSec, dy * speedPx * dtSec);
  const steps = Math.max(1, Math.ceil(totalDist / (PLAYER_RADIUS * 0.5)));
  const stepX = (dx * speedPx * dtSec) / steps;
  const stepY = (dy * speedPx * dtSec) / steps;

  let nx = x;
  let ny = y;
  for (let s = 0; s < steps; s++) {
    nx += stepX;
    ny += stepY;
    if (!noclip && map && Array.isArray(map.walls)) {
      for (let pass = 0; pass < 2; pass++) {
        for (const wall of map.walls) {
          const res = resolveCircleRect(nx, ny, PLAYER_RADIUS, wall);
          if (res.collided) {
            nx = res.x;
            ny = res.y;
          }
        }
      }
    }
  }

  // Keep inside world bounds
  nx = Math.max(PLAYER_RADIUS, Math.min(map.width - PLAYER_RADIUS, nx));
  ny = Math.max(PLAYER_RADIUS, Math.min(map.height - PLAYER_RADIUS, ny));

  return { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10, moving: true };
}

function firstAvailableColor(takenSet) {
  for (const c of COLORS) {
    if (!takenSet.has(c.id)) return c.id;
  }
  return COLORS[0].id;
}

export function assignRoles(players, settings, randomFn = Math.random) {
  const result = new Map(); // playerId -> role
  const remaining = [];

  let pickedImpostors = 0;

  // TEST_MODE: respect explicit player role picks first
  if (TEST_MODE) {
    for (const p of players) {
      const pick = p.pickedRole || "random";
      if (pick !== "random" && LOBBY_PICKABLE_ROLES.includes(pick)) {
        result.set(p.id, pick);
        if (IMPOSTOR_ROLES.includes(pick)) pickedImpostors++;
      } else {
        remaining.push(p);
      }
    }
  } else {
    remaining.push(...players);
  }

  const shuffled = shuffle(remaining, randomFn);
  const targetImpostors = Math.max(0, settings.impostorCount - pickedImpostors);
  const maxImpAllowed = Math.min(targetImpostors, shuffled.length);

  // Build pool of special Impostor roles based on count + chance
  const impRolePool = [];
  const impConfigs = [
    ["shapeshifter", settings.shapeshifterCount, settings.shapeshifterChance],
    ["phantom", settings.phantomCount, settings.phantomChance],
    ["viper", settings.viperCount, settings.viperChance],
  ];
  for (const [role, count, chance] of impConfigs) {
    for (let i = 0; i < count; i++) {
      if (randomFn() * 100 < chance) impRolePool.push(role);
    }
  }
  const shuffledImpRoles = shuffle(impRolePool, randomFn);

  // Assign Impostors
  const impPlayers = shuffled.slice(0, maxImpAllowed);
  for (let i = 0; i < impPlayers.length; i++) {
    const role = shuffledImpRoles[i] || "impostor";
    result.set(impPlayers[i].id, role);
  }

  // Build pool of special Crewmate roles based on count + chance
  const crewPlayers = shuffled.slice(maxImpAllowed);
  const crewRolePool = [];
  const crewConfigs = [
    ["engineer", settings.engineerCount, settings.engineerChance],
    ["scientist", settings.scientistCount, settings.scientistChance],
    ["tracker", settings.trackerCount, settings.trackerChance],
    ["noisemaker", settings.noisemakerCount, settings.noisemakerChance],
  ];
  for (const [role, count, chance] of crewConfigs) {
    for (let i = 0; i < count; i++) {
      if (randomFn() * 100 < chance) crewRolePool.push(role);
    }
  }
  const shuffledCrewRoles = shuffle(crewRolePool, randomFn);

  for (let i = 0; i < crewPlayers.length; i++) {
    const role = shuffledCrewRoles[i] || "crewmate";
    result.set(crewPlayers[i].id, role);
  }

  return result;
}

// Empty hook kept ready for later when ENABLE_WIN_CONDITIONS is flipped to true.
export function checkWinConditions(/* state */) {
  if (!ENABLE_WIN_CONDITIONS) return null;
  return null;
}

export function createInitialState(input, maybeOptions = {}, maybeContext = {}) {
  const isContextObj = input && !Array.isArray(input) && Array.isArray(input.players);
  const players = isContextObj ? input.players : input;
  const options = isContextObj ? (input.options || maybeOptions || {}) : (maybeOptions || {});
  const context = isContextObj ? input : (maybeContext || {});
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`Among Us requires ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  }

  const now = typeof context.now === "number" ? context.now : Date.now();
  const takenColors = new Set();

  const gamePlayers = players.map((p, idx) => {
    const spawn = LOBBY_MAP.spawns[idx % LOBBY_MAP.spawns.length];
    const color = firstAvailableColor(takenColors);
    takenColors.add(color);
    return {
      id: p.id,
      name: p.name,
      connected: p.connected !== false,
      x: spawn.x,
      y: spawn.y,
      facing: 1, // 1 right, -1 left
      vx: 0,
      vy: 0,
      moving: false,
      color,
      hat: "none",
      outfit: "none",
      alive: true,
      role: "crewmate",
      pickedRole: "random", // TEST_MODE: lobby dropdown pick
      noclip: false, // TEST_MODE
    };
  });

  const ownerId =
    players.find((p) => p.isOwner)?.id ||
    (context && context.ownerId) ||
    gamePlayers[0].id;

  return {
    phase: "lobby", // "lobby" | "playing"
    ownerId,
    settings: sanitizeSettings(options.settings || DEFAULT_SETTINGS, gamePlayers.length),
    players: gamePlayers,
    inputs: {}, // playerId -> [dx, dy]
    matchNumber: 0,
    lastTickAt: now,
    lastSnapshotAt: now,
    dirty: true,
  };
}

export function reduce(state, event, context = {}) {
  if (!state || typeof event !== "object") {
    throw new Error("Invalid game event.");
  }
  const actor = state.players.find((p) => p.id === event.from);
  if (!actor) throw new Error("Player not in game.");

  const isHost = (context && context.ownerId ? context.ownerId : state.ownerId) === actor.id;

  if (event.name === "in") {
    const data = event.data;
    let dx = 0;
    let dy = 0;
    if (Array.isArray(data) && data.length >= 2) {
      dx = Number(data[0]) || 0;
      dy = Number(data[1]) || 0;
    } else if (data && typeof data === "object") {
      dx = Number(data.dx) || 0;
      dy = Number(data.dy) || 0;
    }
    dx = Math.max(-1, Math.min(1, dx));
    dy = Math.max(-1, Math.min(1, dy));

    const inputs = { ...state.inputs, [actor.id]: [dx, dy] };
    return { state: { ...state, inputs }, silent: true };
  }

  if (event.name === "set_setting") {
    if (!isHost) throw new Error("Only the host can edit game settings.");
    if (state.phase !== "lobby") throw new Error("Settings can only be changed in the lobby.");
    const { key, value } = event.data || {};
    if (typeof key !== "string" || !(key in DEFAULT_SETTINGS)) {
      throw new Error(`Unknown setting: ${key}`);
    }
    const nextSettings = sanitizeSettings(
      { ...state.settings, [key]: value },
      state.players.length,
    );
    return { state: { ...state, settings: nextSettings, dirty: true } };
  }

  if (event.name === "set_dress") {
    const data = event.data || {};
    const nextPlayers = state.players.map((p) => {
      if (p.id !== actor.id) return p;
      const updated = { ...p };
      if (typeof data.color === "string" && COLORS.some((c) => c.id === data.color)) {
        const takenByOther = state.players.some((o) => o.id !== actor.id && o.color === data.color);
        if (takenByOther) throw new Error("That color is already taken by another player.");
        updated.color = data.color;
      }
      if (typeof data.hat === "string" && HATS.some((h) => h.id === data.hat)) {
        updated.hat = data.hat;
      }
      if (typeof data.outfit === "string" && OUTFITS.some((o) => o.id === data.outfit)) {
        updated.outfit = data.outfit;
      }
      return updated;
    });
    return { state: { ...state, players: nextPlayers, dirty: true } };
  }

  // TEST_MODE: player chooses desired role for the next match
  if (event.name === "pick_role") {
    if (!TEST_MODE) return { state, silent: true };
    const role = String((event.data && event.data.role) || "random");
    if (!LOBBY_PICKABLE_ROLES.includes(role)) {
      throw new Error(`Invalid role pick: ${role}`);
    }
    const nextPlayers = state.players.map((p) =>
      p.id === actor.id ? { ...p, pickedRole: role } : p,
    );
    return { state: { ...state, players: nextPlayers, dirty: true } };
  }

  if (event.name === "start_match") {
    if (!isHost) throw new Error("Only the host can start the match.");
    if (state.phase !== "lobby") throw new Error("Match already started.");
    if (state.players.length < MIN_PLAYERS || state.players.length > MAX_PLAYERS) {
      throw new Error(`Need ${MIN_PLAYERS}-${MAX_PLAYERS} players to start.`);
    }

    const randomFn = typeof context.random === "function" ? context.random : Math.random;
    const roleMap = assignRoles(state.players, state.settings, randomFn);

    const nextPlayers = state.players.map((p, idx) => {
      const spawn = LOBBY_MAP.spawns[idx % LOBBY_MAP.spawns.length];
      return {
        ...p,
        role: roleMap.get(p.id) || "crewmate",
        alive: true,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        moving: false,
      };
    });

    return {
      state: {
        ...state,
        phase: "playing",
        matchNumber: state.matchNumber + 1,
        players: nextPlayers,
        inputs: {},
        dirty: true,
      },
    };
  }

  if (event.name === "return_lobby") {
    if (!isHost) throw new Error("Only the host can return to the lobby.");
    const nextPlayers = state.players.map((p, idx) => {
      const spawn = LOBBY_MAP.spawns[idx % LOBBY_MAP.spawns.length];
      return {
        ...p,
        alive: true,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        moving: false,
        noclip: false,
      };
    });
    return {
      state: {
        ...state,
        phase: "lobby",
        players: nextPlayers,
        inputs: {},
        dirty: true,
      },
    };
  }

  throw new Error(`Unknown event: ${event.name}`);
}

export function tick(state, context = {}) {
  const now = typeof context.now === "number" ? context.now : Date.now();
  const rawDt = (now - (state.lastTickAt || now)) / 1000;
  const dtSec = Math.max(0, Math.min(0.1, rawDt)); // clamp spikes to 100ms

  const map = getActiveMap(state);
  const speedPx = BASE_MOVE_SPEED * (state.settings.playerSpeed || 1.25);

  let movedAny = false;
  const nextPlayers = state.players.map((p) => {
    const inp = state.inputs[p.id];
    const dx = inp ? inp[0] : 0;
    const dy = inp ? inp[1] : 0;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
      if (p.moving || p.vx !== 0 || p.vy !== 0) {
        movedAny = true;
        return { ...p, moving: false, vx: 0, vy: 0 };
      }
      return p;
    }

    const res = stepPosition(p.x, p.y, dx, dy, speedPx, dtSec, map, Boolean(TEST_MODE && p.noclip));
    const facing = dx < -0.05 ? -1 : dx > 0.05 ? 1 : p.facing;
    if (res.x !== p.x || res.y !== p.y || !p.moving || facing !== p.facing) {
      movedAny = true;
      return {
        ...p,
        x: res.x,
        y: res.y,
        facing,
        vx: Math.round(dx * speedPx),
        vy: Math.round(dy * speedPx),
        moving: true,
      };
    }
    return p;
  });

  const nextState = {
    ...state,
    players: movedAny ? nextPlayers : state.players,
    lastTickAt: now,
    dirty: state.dirty || movedAny,
  };

  // Throttle network snapshots to ~15 Hz for smooth, lightweight phone-hotspot play
  const sinceSnap = now - (state.lastSnapshotAt || 0);
  if (nextState.dirty && sinceSnap >= SNAPSHOT_INTERVAL_MS) {
    nextState.lastSnapshotAt = now;
    nextState.dirty = false;
    return { state: nextState, changed: true };
  }

  return { state: nextState, changed: false };
}

export function getPublicState(state, viewerId) {
  const viewer = state.players.find((p) => p.id === viewerId);
  const viewerIsImpostor = Boolean(viewer && IMPOSTOR_ROLES.includes(viewer.role));

  return {
    phase: state.phase,
    ownerId: state.ownerId,
    testMode: TEST_MODE,
    enableWinConditions: ENABLE_WIN_CONDITIONS,
    settings: state.settings,
    matchNumber: state.matchNumber,
    youId: viewerId,
    players: state.players.map((p) => {
      const isSelf = p.id === viewerId;
      const isImp = IMPOSTOR_ROLES.includes(p.role);
      const canSeeRole =
        state.phase === "playing" &&
        (isSelf || (viewerIsImpostor && isImp));

      return {
        id: p.id,
        name: p.name,
        connected: p.connected,
        x: p.x,
        y: p.y,
        facing: p.facing,
        moving: p.moving,
        color: p.color,
        hat: p.hat,
        outfit: p.outfit,
        alive: p.alive,
        role: canSeeRole ? p.role : null,
        isImpostorTeam: state.phase === "playing" && viewerIsImpostor && isImp,
        pickedRole: TEST_MODE && isSelf ? p.pickedRole : undefined,
      };
    }),
  };
}

export function onPlayerLeave(state, playerId) {
  // Keep disconnected player standing still (rejoining restores them)
  const nextInputs = { ...state.inputs };
  delete nextInputs[playerId];
  const nextPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, connected: false, moving: false, vx: 0, vy: 0 } : p,
  );
  return { state: { ...state, players: nextPlayers, inputs: nextInputs, dirty: true } };
}
