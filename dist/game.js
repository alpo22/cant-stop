(function (root, factory) {
  const game = factory();
  if (typeof module === "object" && module.exports) module.exports = game;
  else root.CantStop = game;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const LENGTHS = [3, 5, 7, 9, 11, 13, 11, 9, 7, 5, 3];
  const NAMES = ["H", "J", "K", "C"];
  const PAIRINGS = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ];

  function createGame(players) {
    if (!Array.isArray(players) || players.length < 2 || players.length > 4 ||
        new Set(players).size !== players.length || players.some((player) => !NAMES.includes(player))) {
      throw new Error("Choose at least two different players.");
    }
    return {
      players: [...players],
      current: 0,
      progress: Object.fromEntries(players.map((player) => [player, Array(11).fill(0)])),
      claimed: Array(11).fill(null),
      runners: {},
      phase: "roll",
      dice: null,
      options: [],
      message: `${players[0]} goes first.`,
      winner: null,
    };
  }

  function optionsFor(game, dice) {
    const player = game.players[game.current];
    const results = [];
    for (const pairs of PAIRINGS) {
      const sums = pairs.map(([a, b]) => dice[a] + dice[b]);
      const candidates = [];
      for (const order of [[0, 1], [1, 0]]) {
        const runners = { ...game.runners };
        const used = [];
        for (const index of order) {
          const sum = sums[index];
          const column = sum - 2;
          if (game.claimed[column] || runners[sum] === LENGTHS[column]) continue;
          if (!(sum in runners) && Object.keys(runners).length >= 3) continue;
          const position = runners[sum] || game.progress[player][column];
          if (position >= LENGTHS[column]) continue;
          runners[sum] = position + 1;
          used.push(index);
        }
        if (used.length) candidates.push({ pairs, sums, runners, used });
      }
      const max = Math.max(0, ...candidates.map((candidate) => candidate.used.length));
      for (const candidate of candidates) {
        if (candidate.used.length !== max) continue;
        const key = JSON.stringify([[...sums].sort((a, b) => a - b), candidate.runners]);
        if (!results.some((result) => result.key === key)) results.push({ ...candidate, key });
      }
    }
    return results;
  }

  function nextTurn(game, message) {
    game.current = (game.current + 1) % game.players.length;
    game.runners = {};
    game.phase = "roll";
    game.options = [];
    game.message = `${message} ${game.players[game.current]}'s turn.`;
  }

  function roll(game, dice) {
    if (game.phase !== "roll" && game.phase !== "decision") throw new Error("You cannot roll now.");
    if (!Array.isArray(dice) || dice.length !== 4 || dice.some((die) => !Number.isInteger(die) || die < 1 || die > 6)) {
      throw new Error("A roll must contain four dice from 1 to 6.");
    }
    game.dice = [...dice];
    game.options = optionsFor(game, dice);
    if (!game.options.length) {
      const player = game.players[game.current];
      nextTurn(game, `${player} busted and lost this turn's progress.`);
      return false;
    }
    game.phase = "choose";
    game.message = `${game.players[game.current]}, choose a pairing.`;
    return true;
  }

  function choose(game, index) {
    if (game.phase !== "choose" || !Number.isInteger(index) || !game.options[index]) {
      throw new Error("Choose an available pairing.");
    }
    game.runners = { ...game.options[index].runners };
    game.options = [];
    game.phase = "decision";
    game.message = `${game.players[game.current]}, roll again or stop and save your progress.`;
  }

  function bank(game) {
    if (game.phase !== "decision") throw new Error("You cannot stop now.");
    const player = game.players[game.current];
    const won = [];
    for (const [number, position] of Object.entries(game.runners)) {
      const column = Number(number) - 2;
      game.progress[player][column] = position;
      if (position === LENGTHS[column]) {
        game.claimed[column] = player;
        won.push(number);
        for (const other of game.players) {
          if (other !== player) game.progress[other][column] = 0;
        }
        if (game.claimed.filter((owner) => owner === player).length >= 3) {
          game.winner = player;
          game.phase = "over";
          game.runners = {};
          game.message = `${player} wins the game!`;
          return;
        }
      }
    }
    nextTurn(game, won.length ? `${player} claimed ${won.join(", ")}.` : `${player} saved their progress.`);
  }

  function randomDice() {
    return Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
  }

  function chooseComputerOption(game) {
    const player = game.players[game.current];
    const score = (option) => Object.entries(option.runners).reduce((total, [number, position]) => {
      const column = Number(number) - 2;
      const gain = position - game.progress[player][column];
      return total + gain / LENGTHS[column] + (position === LENGTHS[column] ? 1 : 0);
    }, 0);
    return game.options.reduce((best, option, index) => score(option) > score(game.options[best]) ? index : best, 0);
  }

  function computerShouldBank(game) {
    const player = game.players[game.current];
    const runners = Object.entries(game.runners);
    if (runners.some(([number, position]) => position === LENGTHS[Number(number) - 2])) return true;
    const steps = runners.reduce((total, [number, position]) => total + position - game.progress[player][Number(number) - 2], 0);
    return steps >= 3;
  }

  return { LENGTHS, createGame, optionsFor, roll, choose, bank, randomDice, chooseComputerOption, computerShouldBank };
});
