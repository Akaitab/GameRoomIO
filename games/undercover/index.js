// Undercover game module entry point conforming to games/registry.js.

import {
  UNDERCOVER_CONFIG,
  UNDERCOVER_EVENTS,
  createInitialState,
  reduce,
  tick,
  onPlayerLeave,
  getPublicState,
} from "./rules.js";
import { undercoverUI } from "./ui.js";

export const undercoverGame = Object.freeze({
  id: "undercover",
  title: "Undercover",
  minPlayers: UNDERCOVER_CONFIG.MIN_PLAYERS,
  maxPlayers: UNDERCOVER_CONFIG.MAX_PLAYERS,
  events: Object.freeze([
    UNDERCOVER_EVENTS.START_VOTING,
    UNDERCOVER_EVENTS.VOTE,
    UNDERCOVER_EVENTS.FINISH_VOTING,
    UNDERCOVER_EVENTS.RPS_CHOICE,
    UNDERCOVER_EVENTS.GUESS_WORD,
  ]),
  createInitialState,
  reduce,
  tick,
  onPlayerLeave,
  getPublicState,
  ui: undercoverUI,
});
