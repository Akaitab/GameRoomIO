// Game module registry.
//
// Each registered module matches the GameModule shape documented in games/README.md.

import { bluffGame } from "./bluff/index.js";

/**
 * @typedef {Object} GameModule
 * @property {string} id Stable id. It is stored in room.game.id when this game is active.
 * @property {string} title Short name shown to players.
 * @property {number} [minPlayers] Minimum players required to start.
 * @property {number} [maxPlayers] Maximum players allowed.
 * @property {string[]} events Event names accepted by this game's rules.
 * @property {(context: {players: Array<{id: string, nickname: string, connected?: boolean}>, now?: number, random?: () => number, options?: unknown}) => unknown} createInitialState
 *   Return the first plain JSON-serializable game state. Called on the host.
 * @property {(state: unknown, event: {name: string, from: string, data?: unknown}, context: {players: Array<{id: string, nickname: string, connected?: boolean}>, now?: number, random?: () => number}) => {state: unknown, effects?: unknown[]}} reduce
 *   Pure shared rules. Validate the event, return the next state. Never call transport or DOM code.
 * @property {(state: unknown, context: {players: Array<{id: string, nickname: string, connected?: boolean}>, now?: number, random?: () => number}) => {state: unknown, changed: boolean} | null} [tick]
 *   Optional timer/disconnect advance hook called periodically by the host.
 * @property {(state: unknown, playerId: string, context: {now?: number}) => {state: unknown, changed: boolean} | null} [onPlayerLeave]
 *   Optional hook called when a player leaves or is kicked mid-game.
 * @property {(state: unknown, viewerId: string) => unknown} getPublicState
 *   Return only the part of the state that this player may see. Sent to clients in room/game sync messages.
 * @property {{ mount: (container: HTMLElement, api: object) => void, update?: (view: unknown) => void, unmount?: () => void }} ui
 *   Browser-only UI hooks. Values shown to players must use plain text (textContent), never HTML strings.
 */

/** @type {Readonly<Record<string, GameModule>>} */
export const gameRegistry = Object.freeze({
  [bluffGame.id]: bluffGame,
});
