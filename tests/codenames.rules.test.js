import assert from "node:assert/strict";
import test from "node:test";

import {
  CODENAMES_CONFIG,
  CODENAMES_EVENTS,
  createInitialState,
  reduce,
  tick,
  onPlayerLeave,
  getPublicState,
  validateClue,
} from "../games/codenames/rules.js";
import { gameRegistry } from "../games/registry.js";
import { createRoomHost } from "../shared/room.js";
import { makeCreate, makeJoin, makeGameStart, makeGameEvent } from "../shared/protocol.js";

function makePlayers(count = 4) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
  }));
}

function deterministicRandom(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test("setup menu assigns 2 teams, spymasters, options, and starts 5x5 board with exact counts", () => {
  const rand = deterministicRandom(1);
  let state = createInitialState({
    players: makePlayers(4),
    ownerId: "p1",
    random: rand,
    options: { startingTeam: "red", timerSeconds: 90 },
  });
  assert.equal(state.phase, "setup");

  // Join team & swap spymaster
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.SET_ROLE, from: "p3", data: { role: "spymaster" } }, { random: rand }));
  assert.equal(state.players.p3.role, "spymaster");
  assert.equal(state.players.p1.role, "operative");

  ({ state } = reduce(state, { name: CODENAMES_EVENTS.JOIN_TEAM, from: "p4", data: { team: "red" } }, { random: rand }));
  assert.equal(state.players.p4.team, "red");

  // Non-owner cannot start
  const blocked = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p2", data: {} }, { random: rand });
  assert.equal(blocked.state.phase, "setup");

  // Owner starts
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p1", data: {} }, { now: 1000, random: rand }));
  assert.equal(state.phase, "clue");
  assert.equal(state.board.length, 25);
  assert.equal(state.startingTeam, "red");
  assert.equal(state.currentTeam, "red");
  assert.equal(state.turnDeadline, 91000);

  const counts = { red: 0, blue: 0, neutral: 0, assassin: 0 };
  for (const c of state.board) counts[c.color]++;
  assert.equal(counts.red, CODENAMES_CONFIG.STARTING_AGENTS);
  assert.equal(counts.blue, CODENAMES_CONFIG.SECOND_AGENTS);
  assert.equal(counts.neutral, CODENAMES_CONFIG.BYSTANDERS);
  assert.equal(counts.assassin, CODENAMES_CONFIG.ASSASSINS);
});

test("operatives never receive unrevealed card colors while spymasters see full key", () => {
  const rand = deterministicRandom(7);
  let state = createInitialState({
    players: makePlayers(4),
    ownerId: "p1",
    options: { startingTeam: "red" },
  });
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p1", data: {} }, { random: rand }));

  const spyId = Object.values(state.players).find((p) => p.team === "red" && p.role === "spymaster").id;
  const opId = Object.values(state.players).find((p) => p.team === "red" && p.role === "operative").id;

  const spyView = getPublicState(state, spyId);
  const opView = getPublicState(state, opId);

  assert.equal(spyView.board.every((c) => c.color !== null), true);
  assert.equal(opView.board.every((c) => c.color === null), true);
  assert.equal(spyView.canGiveClue, true);
  assert.equal(opView.canGiveClue, false);
});

test("clue validation rejects spaces, invalid numbers, and unrevealed board words", () => {
  const board = [
    { index: 0, word: "STARFISH", color: "red", revealed: false },
    { index: 1, word: "OCEAN", color: "blue", revealed: true },
  ];
  assert.equal(validateClue("two words", 1, board).ok, false);
  assert.equal(validateClue("STARFISH", 1, board).ok, false);
  assert.equal(validateClue("STAR", 1, board).ok, false);
  assert.equal(validateClue("OCEAN", 1, board).ok, true); // revealed word is allowed
  assert.equal(validateClue("GALAXY", 10, board).ok, false);
  assert.equal(validateClue("GALAXY", 0, board).ok, true);
  assert.equal(validateClue("GALAXY", "unlimited", board).ok, true);
});

test("guessing honors N+1 limit, requires 1 guess to end turn, and switches on wrong guess", () => {
  const rand = deterministicRandom(11);
  let state = createInitialState({
    players: makePlayers(4),
    ownerId: "p1",
    options: { startingTeam: "red" },
  });
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p1", data: {} }, { random: rand }));

  const redSpy = Object.values(state.players).find((p) => p.team === "red" && p.role === "spymaster").id;
  const redOp = Object.values(state.players).find((p) => p.team === "red" && p.role === "operative").id;
  const redCards = state.board.filter((c) => c.color === "red");
  const neutralCard = state.board.find((c) => c.color === "neutral");

  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GIVE_CLUE, from: redSpy, data: { word: "ZZZZZ", number: 1 } }));
  assert.equal(state.phase, "guess");
  assert.equal(state.maxGuesses, 2); // 1 + 1 rule

  // Cannot end turn before making 1 guess
  const earlyEnd = reduce(state, { name: CODENAMES_EVENTS.END_TURN, from: redOp, data: {} });
  assert.equal(earlyEnd.state.phase, "guess");
  assert.equal(earlyEnd.state.currentTeam, "red");

  // First correct guess
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GUESS_CARD, from: redOp, data: { index: redCards[0].index } }));
  assert.equal(state.currentTeam, "red");
  assert.equal(state.guessesUsed, 1);

  // Second correct guess hits max (2) -> automatically advances to blue
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GUESS_CARD, from: redOp, data: { index: redCards[1].index } }));
  assert.equal(state.currentTeam, "blue");
  assert.equal(state.phase, "clue");

  // Blue gives unlimited clue, hits neutral -> switches back to red
  const blueSpy = Object.values(state.players).find((p) => p.team === "blue" && p.role === "spymaster").id;
  const blueOp = Object.values(state.players).find((p) => p.team === "blue" && p.role === "operative").id;
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GIVE_CLUE, from: blueSpy, data: { word: "YYYYY", number: "unlimited" } }));
  assert.equal(state.maxGuesses, null);
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GUESS_CARD, from: blueOp, data: { index: neutralCard.index } }));
  assert.equal(state.currentTeam, "red");
  assert.equal(state.phase, "clue");
});

test("assassin immediately loses for guessing team and finding all agents wins", () => {
  const rand = deterministicRandom(13);
  let state = createInitialState({
    players: makePlayers(4),
    ownerId: "p1",
    options: { startingTeam: "red" },
  });
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p1", data: {} }, { random: rand }));

  const redSpy = Object.values(state.players).find((p) => p.team === "red" && p.role === "spymaster").id;
  const redOp = Object.values(state.players).find((p) => p.team === "red" && p.role === "operative").id;
  const assassin = state.board.find((c) => c.color === "assassin");

  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GIVE_CLUE, from: redSpy, data: { word: "QQQQ", number: 2 } }));
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GUESS_CARD, from: redOp, data: { index: assassin.index } }));
  assert.equal(state.phase, "ended");
  assert.equal(state.winner, "blue");
  assert.equal(state.winReason, "assassin");

  // Play again & reveal all red agents
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.PLAY_AGAIN, from: "p1", data: {} }, { random: rand }));
  assert.equal(state.phase, "clue");
  const redSpy2 = Object.values(state.players).find((p) => p.team === state.currentTeam && p.role === "spymaster").id;
  const redOp2 = Object.values(state.players).find((p) => p.team === state.currentTeam && p.role === "operative").id;
  const team = state.currentTeam;
  const teamCards = state.board.filter((c) => c.color === team);

  ({ state } = reduce(state, { name: CODENAMES_EVENTS.GIVE_CLUE, from: redSpy2, data: { word: "WWWW", number: "unlimited" } }));
  for (const c of teamCards) {
    ({ state } = reduce(state, { name: CODENAMES_EVENTS.GUESS_CARD, from: redOp2, data: { index: c.index } }));
  }
  assert.equal(state.phase, "ended");
  assert.equal(state.winner, team);
  assert.equal(state.winReason, "all_found");
});

test("tick advances turn on timer expiry and onPlayerLeave marks disconnected", () => {
  const rand = deterministicRandom(19);
  let state = createInitialState({
    players: makePlayers(4),
    ownerId: "p1",
    options: { startingTeam: "red", timerSeconds: 60 },
  });
  ({ state } = reduce(state, { name: CODENAMES_EVENTS.START_GAME, from: "p1", data: {} }, { now: 1000, random: rand }));
  assert.equal(state.currentTeam, "red");

  const early = tick(state, { now: 50000 });
  assert.equal(early.changed, false);

  const expired = tick(state, { now: 61000 });
  assert.equal(expired.changed, true);
  assert.equal(expired.state.currentTeam, "blue");

  const left = onPlayerLeave(expired.state, "p2");
  assert.equal(left.changed, true);
  assert.equal(left.state.players.p2.disconnected, true);
});

test("room host starts Codenames cleanly via shared/room.js contract", () => {
  let t = 1000;
  const host = createRoomHost({ now: () => t, games: gameRegistry });
  const c1 = host.handle("c1", makeCreate("Alice"));
  const code = c1.deliveries[0].message.room.code;
  host.handle("c2", makeJoin(code, "Bob"));

  const startRes = host.handle("c1", makeGameStart("codenames"));
  const err = startRes.deliveries.find((d) => d.message.type === "error");
  assert.equal(err, undefined, `Start should succeed, got error: ${err && err.message.message}`);

  const c1State = startRes.deliveries.find((d) => d.to === "c1" && d.message.type === "game:state");
  assert.ok(c1State);
  assert.equal(c1State.message.game.id, "codenames");
  assert.equal(c1State.message.game.state.phase, "setup");
  assert.equal(c1State.message.game.state.players.length, 2);

  // Start the game from the setup menu via event
  const beginRes = host.handle("c1", makeGameEvent({ name: CODENAMES_EVENTS.START_GAME, data: {} }));
  const c1Playing = beginRes.deliveries.find((d) => d.to === "c1" && d.message.type === "game:state");
  assert.ok(c1Playing);
  assert.equal(c1Playing.message.game.state.phase, "clue");
  assert.equal(c1Playing.message.game.state.board.length, 25);
});
