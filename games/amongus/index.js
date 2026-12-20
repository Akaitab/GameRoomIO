// Among Us game module entry point conforming to games/registry.js.

import {
  AMONGUS_CONFIG,
  AMONGUS_EVENTS,
  createInitialState,
  reduce,
  tick,
  onPlayerLeave,
  getPublicState,
} from "./rules.js";
import { amongUsUI } from "./ui.js";

export const amongUsGame = Object.freeze({
  id: "amongus",
  title: "Among Us",
  minPlayers: AMONGUS_CONFIG.MIN_PLAYERS,
  maxPlayers: AMONGUS_CONFIG.MAX_PLAYERS,
  events: Object.freeze([
    AMONGUS_EVENTS.MOVE,
    AMONGUS_EVENTS.DO_TASK,
    AMONGUS_EVENTS.KILL,
    AMONGUS_EVENTS.REPORT,
    AMONGUS_EVENTS.EMERGENCY,
    AMONGUS_EVENTS.VOTE,
    AMONGUS_EVENTS.FINISH_VOTING,
  ]),
  createInitialState,
  reduce,
  tick,
  onPlayerLeave,
  getPublicState,
  ui: amongUsUI,
});
