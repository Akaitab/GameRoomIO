import test from "node:test";
import assert from "node:assert/strict";

import {
  COLORS,
  ENABLE_WIN_CONDITIONS,
  TEST_MODE,
  sanitizeSettings,
} from "../games/amongus/config.js";
import { LOBBY_MAP } from "../games/amongus/skeld-map.js";
import {
  checkWinConditions,
  createInitialState,
  getPublicState,
  reduce,
  stepPosition,
  tick,
} from "../games/amongus/rules.js";
import { amongUsGame } from "../games/amongus/index.js";
import { createRoomHost } from "../shared/room.js";
import {
  makeCreate,
  makeGameEvent,
  makeGameStart,
  makeJoin,
} from "../shared/protocol.js";

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isOwner: i === 0,
    connected: true,
  }));
}

test("supports 2 to 16 players with unique colors and non-overlapping spawns", () => {
  assert.equal(ENABLE_WIN_CONDITIONS, false);
  assert.equal(TEST_MODE, true);
  assert.ok(COLORS.length >= 16);

  const s16 = createInitialState(makePlayers(16), {}, { now: 1000, ownerId: "p1" });
  assert.equal(s16.players.length, 16);
  const colors = new Set(s16.players.map((p) => p.color));
  assert.equal(colors.size, 16);
  const spawns = new Set(s16.players.map((p) => `${p.x},${p.y}`));
  assert.equal(spawns.size, 16);

  assert.throws(() => createInitialState(makePlayers(1)));
  assert.throws(() => createInitialState(makePlayers(17)));
});

test("enforces unique colors on set_dress and allows hat/outfit changes", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  const p1Color = state.players[0].color;

  // p2 cannot steal p1's color
  assert.throws(() =>
    reduce(state, { name: "set_dress", from: "p2", data: { color: p1Color } }, { ownerId: "p1" }),
  );

  // p2 can pick a free color, hat, and outfit
  const freeColor = COLORS.find((c) => !state.players.some((p) => p.color === c.id)).id;
  state = reduce(
    state,
    { name: "set_dress", from: "p2", data: { color: freeColor, hat: "crown", outfit: "suit" } },
    { ownerId: "p1" },
  ).state;
  assert.equal(state.players[1].color, freeColor);
  assert.equal(state.players[1].hat, "crown");
  assert.equal(state.players[1].outfit, "suit");
});

test("host-only settings validation supports 0-3 impostors in TEST_MODE", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });

  // Non-host cannot edit
  assert.throws(() =>
    reduce(state, { name: "set_setting", from: "p2", data: { key: "impostorCount", value: 0 } }, { ownerId: "p1" }),
  );

  // Host sets 0 impostors and clamps speed
  state = reduce(state, { name: "set_setting", from: "p1", data: { key: "impostorCount", value: 0 } }, { ownerId: "p1" }).state;
  assert.equal(state.settings.impostorCount, 0);

  state = reduce(state, { name: "set_setting", from: "p1", data: { key: "playerSpeed", value: 99 } }, { ownerId: "p1" }).state;
  assert.equal(state.settings.playerSpeed, 3.0);

  const sanitized = sanitizeSettings({ impostorCount: 3, killCooldown: 1 }, 2);
  assert.equal(sanitized.impostorCount, 3);
  assert.equal(sanitized.killCooldown, 10);
});

test("TEST_MODE role picker guarantees picked roles and supports 0 or 2 impostors with 2 players", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "viper" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "scientist" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1" }).state;

  assert.equal(state.phase, "playing");
  assert.equal(state.players[0].role, "viper");
  assert.equal(state.players[1].role, "scientist");

  // Role secrecy check
  const p2View = getPublicState(state, "p2");
  assert.equal(p2View.players[0].role, null);
  assert.equal(p2View.players[1].role, "scientist");

  // Return to lobby works and win check stays disabled
  assert.equal(checkWinConditions(state), null);
  state = reduce(state, { name: "return_lobby", from: "p1", data: {} }, { ownerId: "p1" }).state;
  assert.equal(state.phase, "lobby");
});

test("collision prevents walking through Dropship walls and slides smoothly", () => {
  // Start just inside the left wall (wall ends at x=100)
  const res = stepPosition(120, 290, -1, 0.5, 200, 0.25, LOBBY_MAP, false);
  assert.ok(res.x >= 100 + 18, `Expected x >= 118, got ${res.x}`);
  assert.ok(res.y > 290, "Expected smooth vertical wall sliding");
});

test("high-frequency input is silent and tickRealtime advances positions", () => {
  let t = 1000;
  const host = createRoomHost({
    now: () => t,
    games: { [amongUsGame.id]: amongUsGame },
  });

  const c1 = host.handle("c1", makeCreate("Alice"));
  const roomCode = c1.deliveries[0].message.room.code;
  host.handle("c2", makeJoin(roomCode, "Bob"));
  const startRes = host.handle("c1", makeGameStart("amongus"));
  const c1Start = startRes.deliveries.find((d) => d.to === "c1" && (d.message.type === "game:state" || d.message.type === "welcome"));
  const initState = c1Start.message.state || (c1Start.message.game && c1Start.message.game.state);
  const before = initState.players[0].x;

  const evRes = host.handle("c1", makeGameEvent({ name: "in", data: [1, 0] }));
  assert.equal(
    evRes.deliveries.filter((d) => d.message.type === "game:state").length,
    0,
    "High-frequency 'in' event should be silent",
  );

  t += 80;
  const rtRes = host.tickRealtime(t);
  const c1Snap = rtRes.deliveries.find((d) => d.to === "c1" && d.message.type === "game:state");
  assert.ok(c1Snap, "Expected realtime snapshot delivered to c1");
  const afterState = c1Snap.message.state || (c1Snap.message.game && c1Snap.message.game.state);
  const after = afterState.players[0].x;
  assert.ok(after > before, `Expected player to move right (${before} -> ${after})`);
  assert.ok(rtRes.deliveries.length >= 2, "Expected snapshots delivered to both players");
});
