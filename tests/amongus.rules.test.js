import test from "node:test";
import assert from "node:assert/strict";

import {
  COLORS,
  ENABLE_WIN_CONDITIONS,
  TEST_MODE,
  sanitizeSettings,
} from "../games/amongus/config.js";
import { LOBBY_MAP, SKELD_MAP } from "../games/amongus/skeld-map.js";
import {
  checkWinConditions,
  createInitialState,
  getPublicState,
  hasLineOfSight,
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
  assert.equal(new Set(s16.players.map((p) => p.color)).size, 16);
  assert.equal(new Set(s16.players.map((p) => `${p.x},${p.y}`)).size, 16);
  assert.throws(() => createInitialState(makePlayers(1)));
  assert.throws(() => createInitialState(makePlayers(17)));
});

test("enforces unique colors on set_dress and host-only settings with 0-3 impostors", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  const p1Color = state.players[0].color;
  assert.throws(() => reduce(state, { name: "set_dress", from: "p2", data: { color: p1Color } }, { ownerId: "p1" }));

  const freeColor = COLORS.find((c) => !state.players.some((p) => p.color === c.id)).id;
  state = reduce(state, { name: "set_dress", from: "p2", data: { color: freeColor, hat: "crown", outfit: "suit" } }, { ownerId: "p1" }).state;
  assert.equal(state.players[1].color, freeColor);
  assert.equal(state.players[1].hat, "crown");

  assert.throws(() => reduce(state, { name: "set_setting", from: "p2", data: { key: "impostorCount", value: 0 } }, { ownerId: "p1" }));
  state = reduce(state, { name: "set_setting", from: "p1", data: { key: "impostorCount", value: 0 } }, { ownerId: "p1" }).state;
  assert.equal(state.settings.impostorCount, 0);
  const san = sanitizeSettings({ impostorCount: 3, killCooldown: 1 }, 2);
  assert.equal(san.impostorCount, 3);
  assert.equal(san.killCooldown, 10);
});

test("collision prevents walking through Dropship walls and slides smoothly", () => {
  const res = stepPosition(120, 290, -1, 0.5, 200, 0.25, LOBBY_MAP, false);
  assert.ok(res.x >= 114, `Expected x >= 114, got ${res.x}`);
  assert.ok(res.y > 290, "Expected smooth vertical wall sliding");
});

test("raycasting LoS blocks behind walls and getPublicState hides invisible players (anti-cheat)", () => {
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ x1: 50, y1: -20, x2: 50, y2: 20 }]), false);
  assert.equal(hasLineOfSight(0, 0, 100, 0, [{ x1: 50, y1: 10, x2: 50, y2: 40 }]), true);

  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "impostor" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "crewmate" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1000 }).state;

  // Move p2 far across The Skeld (Navigation)
  state = reduce(state, { name: "test_action", from: "p2", data: { action: "teleport", room: "navigation" } }, { ownerId: "p1", now: 1000 }).state;
  const p1View = getPublicState(state, "p1");
  const p2Entry = p1View.players.find((p) => p.id === "p2");
  assert.equal(p2Entry.visible, false);
  assert.equal(p2Entry.x, null, "Hidden player coordinates must NOT be sent to client!");
  assert.equal(p2Entry.y, null);
});

test("Viper acid kill, Guardian Angel shield block, Noisemaker alert, and dissolving body", () => {
  let state = createInitialState(makePlayers(3), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "viper" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "noisemaker" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p3", data: { role: "crewmate" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1000 }).state;

  // Reset kill cooldown via TEST_MODE & put p2 right next to p1
  state = reduce(state, { name: "test_action", from: "p1", data: { action: "reset_cd" } }, { ownerId: "p1", now: 1000 }).state;
  state = {
    ...state,
    players: state.players.map((p) => (p.id === "p2" ? { ...p, x: state.players[0].x + 20, y: state.players[0].y } : p)),
  };

  // Kill p2 (Noisemaker) with Viper acid
  state = reduce(state, { name: "kill", from: "p1", data: { targetId: "p2" } }, { ownerId: "p1", now: 2000 }).state;
  assert.equal(state.players.find((p) => p.id === "p2").alive, false);
  assert.equal(state.bodies.length, 1);
  assert.equal(state.bodies[0].acid, true);
  assert.ok(state.alerts.some((a) => a.type === "noisemaker"));
  assert.equal(checkWinConditions(state), null);

  // Advance past dissolve time (15s default) — body vanishes!
  state = tick(state, { now: 20_000 }).state;
  assert.equal(state.bodies.length, 0);

  // Make p2 Guardian Angel and shield p3
  state = reduce(state, { name: "test_action", from: "p2", data: { action: "role", role: "guardian_angel" } }, { ownerId: "p1", now: 20_000 }).state;
  state = reduce(state, { name: "ability_protect", from: "p2", data: { targetId: "p3" } }, { ownerId: "p1", now: 20_000 }).state;
  state = reduce(state, { name: "test_action", from: "p1", data: { action: "reset_cd" } }, { ownerId: "p1", now: 20_000 }).state;
  state = {
    ...state,
    players: state.players.map((p) => (p.id === "p3" ? { ...p, x: state.players[0].x + 20, y: state.players[0].y } : p)),
  };
  state = reduce(state, { name: "kill", from: "p1", data: { targetId: "p3" } }, { ownerId: "p1", now: 21_000 }).state;
  assert.equal(state.players.find((p) => p.id === "p3").alive, true, "Shielded player must survive!");
});

test("Reactor sabotage reduces to 1 player when <3 alive and timer expiry never ends game", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "impostor" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "crewmate" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1000 }).state;

  state = reduce(state, { name: "test_action", from: "p1", data: { action: "sabotage", type: "reactor" } }, { ownerId: "p1", now: 2000 }).state;
  assert.equal(state.sabotage.type, "reactor");
  // Single player holding stabilizes Reactor when <3 alive!
  state = reduce(state, { name: "sabotage_fix", from: "p2", data: { type: "reactor", hold: true } }, { ownerId: "p1", now: 3000 }).state;
  assert.equal(state.sabotage, null);

  // Trigger again and let timer expire -> shows message, clears sabotage, keeps playing!
  state = reduce(state, { name: "test_action", from: "p1", data: { action: "sabotage", type: "o2" } }, { ownerId: "p1", now: 4000 }).state;
  state = tick(state, { now: 40_000 }).state;
  assert.equal(state.sabotage, null);
  assert.equal(state.bannerText, "Sabotage timer expired");
  assert.equal(state.phase, "playing");
});

test("vents, Comms blocking Engineer vents, bots, meetings, and voting without game end", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "engineer" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "impostor" } }, { ownerId: "p1" }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1000 }).state;

  // Teleport Engineer onto MedBay vent and hop to Electrical
  const medVent = SKELD_MAP.vents.find((v) => v.id === "v_medbay");
  state = { ...state, players: state.players.map((p) => (p.id === "p1" ? { ...p, x: medVent.x, y: medVent.y } : p)) };
  state = reduce(state, { name: "vent_enter", from: "p1", data: {} }, { ownerId: "p1", now: 2000 }).state;
  assert.equal(state.players[0].ventId, "v_medbay");
  state = reduce(state, { name: "vent_move", from: "p1", data: { ventId: "v_electrical" } }, { ownerId: "p1", now: 2500 }).state;
  assert.equal(state.players[0].ventId, "v_electrical");
  state = reduce(state, { name: "vent_exit", from: "p1", data: {} }, { ownerId: "p1", now: 3000 }).state;

  // Spawn dummy bot & call meeting -> vote out p2 -> game STILL continues
  state = reduce(state, { name: "test_action", from: "p1", data: { action: "spawn_bot" } }, { ownerId: "p1", now: 3500 }).state;
  assert.equal(state.players.length, 3);
  state = reduce(state, { name: "test_action", from: "p1", data: { action: "meeting" } }, { ownerId: "p1", now: 4000 }).state;
  assert.equal(state.phase, "meeting_discuss");
  state = tick(state, { now: 25_000 }).state;
  assert.equal(state.phase, "meeting_vote");
  state = reduce(state, { name: "vote", from: "p1", data: { targetId: "p2" } }, { ownerId: "p1", now: 26_000 }).state;
  state = reduce(state, { name: "vote", from: "p2", data: { targetId: "skip" } }, { ownerId: "p1", now: 26_500 }).state;
  assert.equal(state.phase, "meeting_eject");
  assert.ok(state.meeting.ejectText.includes("Skipped"), "1 vote p2 vs 2 skips (p2 + bot) -> Skipped");
  state = tick(state, { now: 32_000 }).state;
  assert.equal(state.phase, "playing");
});

test("high-frequency input is silent and tickRealtime advances positions", () => {
  let t = 1000;
  const host = createRoomHost({ now: () => t, games: { [amongUsGame.id]: amongUsGame } });
  const c1 = host.handle("c1", makeCreate("Alice"));
  const roomCode = c1.deliveries[0].message.room.code;
  host.handle("c2", makeJoin(roomCode, "Bob"));
  const startRes = host.handle("c1", makeGameStart("amongus"));
  const c1Start = startRes.deliveries.find((d) => d.to === "c1" && (d.message.type === "game:state" || d.message.type === "welcome"));
  const before = (c1Start.message.state || c1Start.message.game.state).players[0].x;

  const evRes = host.handle("c1", makeGameEvent({ name: "in", data: [1, 0] }));
  assert.equal(evRes.deliveries.filter((d) => d.message.type === "game:state").length, 0);

  t += 80;
  const rtRes = host.tickRealtime(t);
  const c1Snap = rtRes.deliveries.find((d) => d.to === "c1" && d.message.type === "game:state");
  assert.ok(c1Snap);
  assert.ok((c1Snap.message.state || c1Snap.message.game.state).players[0].x > before);
});

test("Shapeshifter cooldown starts on unshift and auto-expiry, and exposes isShifted", () => {
  let state = createInitialState(makePlayers(2), { shapeshifterCooldown: 10, shapeshifterDuration: 5 }, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "shapeshifter" } }, { ownerId: "p1", now: 1100 }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "crewmate" } }, { ownerId: "p1", now: 1150 }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1200 }).state;

  // Shift into p2
  state = reduce(state, { name: "ability_shift", from: "p1", data: { targetId: "p2" } }, { ownerId: "p1", now: 2000 }).state;
  let pub = getPublicState(state, "p1", { now: 2100 });
  assert.equal(pub.players.find((x) => x.id === "p1").isShifted, true);

  // Manual unshift triggers cooldown
  state = reduce(state, { name: "ability_shift", from: "p1", data: { targetId: null } }, { ownerId: "p1", now: 3000 }).state;
  pub = getPublicState(state, "p1", { now: 3100 });
  const me = pub.players.find((x) => x.id === "p1");
  assert.equal(me.isShifted, false);
  assert.ok(me.shiftCdMs > 9000, "unshift should start shapeshift cooldown");
  assert.throws(() => reduce(state, { name: "ability_shift", from: "p1", data: { targetId: "p2" } }, { ownerId: "p1", now: 4000 }), /cooldown/i);

  // Re-shift after cooldown expires and let duration auto-expire
  state = reduce(state, { name: "ability_shift", from: "p1", data: { targetId: "p2" } }, { ownerId: "p1", now: 18_500 }).state;
  state = tick(state, { now: 50_000 }).state;
  pub = getPublicState(state, "p1", { now: 50_100 });
  const after = pub.players.find((x) => x.id === "p1");
  assert.equal(after.isShifted, false);
  assert.ok(after.shiftCdMs > 9000, "auto-expiry should start shapeshift cooldown");
});

test("Comms sabotage suppresses Noisemaker alerts and onPlayerLeave releases cams/vents", () => {
  let state = createInitialState(makePlayers(2), { noisemakerAlertImpostors: true, noisemakerAlertDuration: 10 }, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1200 }).state;
  // Inject a noisemaker alert & active Comms sabotage
  state = {
    ...state,
    alerts: [{ id: "nm_1", type: "noisemaker", playerId: "p2", x: 100, y: 100, includeImpostors: true, until: 20_000 }],
    sabotage: { type: "comms", startedAt: 1500, endsAt: 0 },
  };
  const pubComms = getPublicState(state, "p2", { now: 2000 });
  assert.equal(pubComms.alerts.filter((a) => a.type === "noisemaker").length, 0, "Comms must suppress Noisemaker alerts");

  state = { ...state, sabotage: null };
  const pubClear = getPublicState(state, "p2", { now: 2000 });
  assert.equal(pubClear.alerts.filter((a) => a.type === "noisemaker").length, 1, "Noisemaker alert visible when Comms is clear");

  // Watching cams / admin / vent clears on disconnect
  state = {
    ...state,
    players: state.players.map((p) =>
      p.id === "p1" ? { ...p, watchingCams: true, inAdmin: true, vitalsActive: true, ventId: "v_medbay" } : p,
    ),
  };
  state = amongUsGame.onPlayerLeave(state, "p1").state;
  const left = state.players.find((p) => p.id === "p1");
  assert.equal(left.connected, false);
  assert.equal(left.watchingCams, false);
  assert.equal(left.inAdmin, false);
  assert.equal(left.vitalsActive, false);
  assert.equal(left.ventId, null);
});

test("task_complete stops clear_asteroids visual effect immediately", () => {
  let state = createInitialState(makePlayers(2), {}, { now: 1000, ownerId: "p1" });
  state = reduce(state, { name: "pick_role", from: "p1", data: { role: "crewmate" } }, { ownerId: "p1", now: 1100 }).state;
  state = reduce(state, { name: "pick_role", from: "p2", data: { role: "impostor" } }, { ownerId: "p1", now: 1150 }).state;
  state = reduce(state, { name: "start_match", from: "p1", data: {} }, { ownerId: "p1", now: 1200 }).state;

  const ast = SKELD_MAP.tasks.find((t) => t.id === "clear_asteroids");
  state = {
    ...state,
    players: state.players.map((p) =>
      p.id === "p1" ? { ...p, x: ast.x, y: ast.y, tasks: [{ id: "clear_asteroids", done: false, startedAt: 0 }] } : p,
    ),
  };
  state = reduce(state, { name: "task_start", from: "p1", data: { taskId: "clear_asteroids" } }, { ownerId: "p1", now: 2000 }).state;
  assert.ok(state.visualEffects.some((v) => v.type === "clear_asteroids"), "visual effect starts on task_start");

  state = reduce(state, { name: "task_complete", from: "p1", data: { taskId: "clear_asteroids" } }, { ownerId: "p1", now: 3000 }).state;
  assert.equal(state.visualEffects.some((v) => v.type === "clear_asteroids"), false, "visual effect stops immediately on task_complete");
});
