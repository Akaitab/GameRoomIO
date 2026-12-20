import test from "node:test";
import assert from "node:assert/strict";

import {
  AMONGUS_CONFIG,
  AMONGUS_EVENTS,
  createInitialState,
  reduce,
  getPublicState,
} from "../games/amongus/rules.js";
import { amongUsGame } from "../games/amongus/index.js";
import { createRoomHost } from "../shared/room.js";
import { makeCreate, makeJoin, makeGameStart, makeGameEvent } from "../shared/protocol.js";

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Player${i + 1}`,
    connected: true,
  }));
}

test("assigns 1 Impostor under 7 players and 2 Impostors at 7+", () => {
  const s4 = createInitialState({ players: makePlayers(4), now: 0 });
  assert.equal(s4.players.filter((p) => p.role === "impostor").length, 1);
  const s7 = createInitialState({ players: makePlayers(7), now: 0 });
  assert.equal(s7.players.filter((p) => p.role === "impostor").length, 2);
});

test("hides Impostor role from Crewmates while letting Impostors see each other", () => {
  const state = createInitialState({ players: makePlayers(7), now: 0 });
  const crew = state.players.find((p) => p.role === "crewmate");
  const imps = state.players.filter((p) => p.role === "impostor");
  assert.equal(getPublicState(state, crew.id).players.find((p) => p.id === imps[0].id).role, null);
  assert.equal(getPublicState(state, imps[0].id).players.find((p) => p.id === imps[1].id).role, "impostor");
});

test("crewmates win immediately when all tasks are completed", () => {
  let state = createInitialState({ players: makePlayers(3), now: 0 });
  for (const p of state.players.filter((x) => x.role === "crewmate")) {
    for (const roomId of p.tasks) {
      state = reduce(state, { name: AMONGUS_EVENTS.MOVE, from: p.id, data: { roomId } }, { now: 100 }).state;
      state = reduce(state, { name: AMONGUS_EVENTS.DO_TASK, from: p.id, data: {} }, { now: 200 }).state;
    }
  }
  assert.equal(state.phase, "finished");
  assert.equal(state.winner, "crewmates");
});

test("impostor kill creates body, report triggers meeting, voting out impostor wins for crewmates", () => {
  let state = createInitialState({ players: makePlayers(4), now: 0 });
  const imp = state.players.find((p) => p.role === "impostor");
  const crew = state.players.filter((p) => p.role === "crewmate");

  state = reduce(state, { name: AMONGUS_EVENTS.MOVE, from: imp.id, data: { roomId: "admin" } }, { now: 100 }).state;
  state = reduce(state, { name: AMONGUS_EVENTS.MOVE, from: crew[0].id, data: { roomId: "admin" } }, { now: 100 }).state;
  state = reduce(state, { name: AMONGUS_EVENTS.KILL, from: imp.id, data: { targetId: crew[0].id } }, { now: 1000 }).state;
  assert.equal(state.bodies.length, 1);

  state = reduce(state, { name: AMONGUS_EVENTS.MOVE, from: crew[1].id, data: { roomId: "admin" } }, { now: 2000 }).state;
  state = reduce(state, { name: AMONGUS_EVENTS.REPORT, from: crew[1].id, data: {} }, { now: 2100 }).state;
  assert.equal(state.phase, "meeting");

  state = reduce(state, { name: AMONGUS_EVENTS.VOTE, from: crew[1].id, data: { targetId: imp.id } }, { now: 3000 }).state;
  state = reduce(state, { name: AMONGUS_EVENTS.VOTE, from: crew[2].id, data: { targetId: imp.id } }, { now: 3000 }).state;
  state = reduce(state, { name: AMONGUS_EVENTS.VOTE, from: imp.id, data: { targetId: "skip" } }, { now: 3000 }).state;
  assert.equal(state.phase, "finished");
  assert.equal(state.winner, "crewmates");
});

test("room integration: Impostor win awards +3 pts to Impostor and 0 to Crewmates", () => {
  const host = createRoomHost({ games: { [amongUsGame.id]: amongUsGame }, now: () => 0 });
  const c1 = host.handle("c1", makeCreate("Alice"));
  const code = c1.deliveries[0].message.room.code;
  host.handle("c2", makeJoin(code, "Bob"));
  const st = host.handle("c1", makeGameStart("amongus"));
  const byConn = {};
  for (const c of ["c1", "c2"]) {
    byConn[c] = st.deliveries.find((d) => d.to === c && d.message.type === "game:state").message.game.state;
  }
  const impConn = byConn.c1.myRole === "impostor" ? "c1" : "c2";
  const crewConn = impConn === "c1" ? "c2" : "c1";
  const crewId = crewConn === "c1" ? "p1" : "p2";
  const impId = impConn === "c1" ? "p1" : "p2";

  const endOut = host.handle(impConn, makeGameEvent({ name: AMONGUS_EVENTS.KILL, data: { targetId: crewId } }));
  const playersMsg = endOut.deliveries.find((d) => d.message.type === "players");
  assert.ok(playersMsg);
  const pts = Object.fromEntries(playersMsg.message.players.map((p) => [p.id, p.points]));
  assert.equal(pts[impId], 3);
  assert.equal(pts[crewId], 0);
});
