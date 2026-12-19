// Game module registry.
// Each registered module matches the GameModule shape documented in games/README.md.

import { bluffGame } from "./bluff/index.js";
import { undercoverGame } from "./undercover/index.js";

/** @type {Readonly<Record<string, import("./README.md").GameModule>>} */
export const gameRegistry = Object.freeze({
  [bluffGame.id]: bluffGame,
  [undercoverGame.id]: undercoverGame,
});
