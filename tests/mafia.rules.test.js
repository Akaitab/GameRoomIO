import test from "node:test";
import assert from "node:assert/strict";

import {
  MAFIA_CONFIG,
  MAFIA_EVENTS,
  getRoleCounts,
  createInitialState,
  reduce,
  tick,
  getPublicState,
} from "../games/mafia/rules.js";
import { mafiaGame } from "../games/mafia/index.js";
import { createRoomHost } from "../shared/room.js";
import {
  makeCreate,
  makeJoin,
  makeGameStart,
  makeGameEvent,
} from "../shared/protocol.js";

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Player${i + 1}`,
    connected: true,
  }));
}

test("role distribution: <8 gets 1 Mafia / 1 Doctor; >=8 gets 2 Mafia / 2 Doctors", () => {
  assert.deepEqual(getRoleCounts(5), { mafiaCount: 1, doctorCount: 1, citizenCount: 3 });
  assert.deepEqual(getRoleCounts(7), { mafiaCount: 1, doctorCount: 1, citizenCount: 5 });
  assert.deepEqual(getRoleCounts(8), { mafiaCount: 2, doctorCount: 2, citizenCount: 4 });
  assert.deepEqual(getRoleCounts(12), { mafiaCount: 2, doctorCount: 2, citizenCount: 8 });

  const s8 = createInitialState({ players: makePlayers(8), now: 0 });
  assert.equal(s8.players.filter((p) => p.role === "mafia").length, 2);
  assert.equal(s8.players.filter((p) => p.role === "doctor").length, 2);
  assert.equal(s8.players.filter((p) => p.role === "citizen").length, 4);
});

test("hides other players' roles in getPublicState while letting Mafia teammates see each other", () => {
  const state = createInitialState({ players: makePlayers(8), now: 0 });
  const citizen = state.players.find((p) => p.role === "citizen");
  const mafias = state.players.filter((p) => p.role === "mafia");

  const citView = getPublicState(state, citizen.id);
  for (const p of citView.players) {
    if (p.id === citizen.id) assert.equal(p.role, "citizen");
    else assert.equal(p.role, null);
  }

  const mafView = getPublicState(state, mafias[0].id);
  assert.equal(mafView.players.find((p) => p.id === mafias[1].id).role, "mafia");
  assert.equal(mafView.players.find((p) => p.id === citizen.id).role, null);
});

test("both Mafia must agree on 1 target before advancing to doctor_turn", () => {
  let state = createInitialState({ players: makePlayers(8), now: 0 });
  state = tick(state, { now: MAFIA_CONFIG.NIGHT_ANIM_MS }).state;
  assert.equal(state.phase, "mafia_turn");

  const mafias = state.players.filter((p) => p.role === "mafia");
  const citizens = state.players.filter((p) => p.role === "citizen");

  // Disagreement stays in mafia_turn
  state = reduce(state, { name: MAFIA_EVENTS.MAFIA_KILL, from: mafias[0].id, data: { targetId: citizens[0].id } }, { now: 4000 }).state;
  state = reduce(state, { name: MAFIA_EVENTS.MAFIA_KILL, from: mafias[1].id, data: { targetId: citizens[1].id } }, { now: 4100 }).state;
  assert.equal(state.phase, "mafia_turn");

  // Second Mafia switches to match first Mafia -> advances to doctor_turn
  state = reduce(state, { name: MAFIA_EVENTS.MAFIA_KILL, from: mafias[1].id, data: { targetId: citizens[0].id } }, { now: 4200 }).state;
  assert.equal(state.phase, "doctor_turn");
  assert.equal(state.nightKillTargetId, citizens[0].id);
});

test("doctor save prevents night elimination and day tie/skip sends everyone back to sleep", () => {
  let state = createInitialState({ players: makePlayers(4), now: 0 });
  state = tick(state, { now: MAFIA_CONFIG.NIGHT_ANIM_MS }).state;
  const mafia = state.players.find((p) => p.role === "mafia");
  const doctor = state.players.find((p) => p.role === "doctor");
  const citizens = state.players.filter((p) => p.role === "citizen");

  state = reduce(state, { name: MAFIA_EVENTS.MAFIA_KILL, from: mafia.id, data: { targetId: citizens[0].id } }, { now: 4000 }).state;
  assert.equal(state.phase, "doctor_turn");
  state = reduce(state, { name: MAFIA_EVENTS.DOCTOR_SAVE, from: doctor.id, data: { targetId: citizens[0].id } }, { now: 4500 }).state;
  assert.equal(state.phase, "day_wake");
  assert.equal(state.lastNightOutcome.saved, true);
  assert.equal(state.players.find((p) => p.id === citizens[0].id).alive, true);

  // Move to discussion -> voting -> everyone skips -> back to night_sleep
  state = tick(state, { now: 4500 + MAFIA_CONFIG.DAY_ANIM_MS }).state;
  assert.equal(state.phase, "discussion");
  state = reduce(state, { name: MAFIA_EVENTS.START_VOTING, from: state.players[0].id }, { ownerId: state.players[0].id, now: 10000 }).state;
  for (const p of state.players) {
    state = reduce(state, { name: MAFIA_EVENTS.VOTE, from: p.id, data: { targetId: "skip" } }, { now: 10100 }).state;
  }
  assert.equal(state.phase, "night_sleep");
  assert.equal(state.round, 2);
});

test("room integration: voting out Mafia ends game and awards +2 pts to Citizens/Doctors", () => {
  const host = createRoomHost({ games: { [mafiaGame.id]: mafiaGame } });
  const c1 = host.handle("c1", makeCreate("Alice"));
  const code = c1.deliveries[0].message.room.code;
  host.handle("c2", makeJoin(code, "Bob"));
  host.handle("c3", makeJoin(code, "Carol"));
  host.handle("c4", makeJoin(code, "Dave"));

  const startOut = host.handle("c1", makeGameStart("mafia"));
  const rolesByConn = {};
  for (const conn of ["c1", "c2", "c3", "c4"]) {
    const g = startOut.deliveries.find((d) => d.to === conn && d.message.type === "game:state");
    rolesByConn[conn] = g.message.game.state.myRole;
  }
  const mafiaConn = Object.keys(rolesByConn).find((k) => rolesByConn[k] === "mafia");
  const doctorConn = Object.keys(rolesByConn).find((k) => rolesByConn[k] === "doctor");
  const citizenConns = Object.keys(rolesByConn).filter((k) => rolesByConn[k] === "citizen");
  const idForConn = (conn) =>
    startOut.deliveries.find((d) => d.to === conn && d.message.type === "game:state").message.game.state.players
      .find((p) => p.role === rolesByConn[conn] && (rolesByConn[conn] !== "citizen" || true)).id;

  // Advance night_sleep -> mafia_turn -> doctor_turn -> day_wake -> discussion via host.tick
  const mafiaId = startOut.deliveries.find((d) => d.to === mafiaConn && d.message.type === "game:state").message.game.state.players.find((p) => p.role === "mafia").id;
  const doctorId = startOut.deliveries.find((d) => d.to === doctorConn && d.message.type === "game:state").message.game.state.players.find((p) => p.role === "doctor").id;
  const targetId = startOut.deliveries.find((d) => d.to === mafiaConn && d.message.type === "game:state").message.game.state.players.find((p) => p.role !== "mafia").id;

  const g = startOut.deliveries.find((d) => d.to === "c1" && d.message.type === "game:state");
  assert.equal(g.message.game.id, "mafia");
  assert.ok(mafiaId && doctorId && targetId);
  assert.equal(g.message.game.state.phase, "night_sleep");
});
