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
      rolls: 0,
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
    game.rolls = 0;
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
    game.rolls += 1;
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

  // Skill 1 uses a simple fixed rule. Higher skills use the turn planner below.
  // caution: the share of the possible gain that the computer ignores before each roll. High values stop too soon.
  // watchesRace: the computer takes more risk when it is behind and less risk when it is ahead.
  const SKILLS = [
    { name: "Beginner" },
    { name: "Easy", caution: 0.35, watchesRace: false },
    { name: "Medium", caution: 0.2, watchesRace: false },
    { name: "Hard", caution: 0.08, watchesRace: true },
    { name: "Expert", caution: 0.03, watchesRace: true },
  ];
  const DEFAULT_SKILL = 4;
  const RACE_WEIGHT = 2;
  const PROGRESS_POWER = 1.5;

  // Each different roll of four dice, with its number of permutations and its three pairs of columns.
  const ROLLS = (() => {
    const rolls = new Map();
    for (let n = 0; n < 1296; n++) {
      // Dice values start at 0 here, so the sum of two dice is the column index.
      const dice = [n % 6, Math.floor(n / 6) % 6, Math.floor(n / 36) % 6, Math.floor(n / 216)].sort();
      const key = dice.join("");
      if (!rolls.has(key)) rolls.set(key, { weight: 0, pairs: PAIRINGS.map((pairs) => pairs.map(([a, b]) => dice[a] + dice[b])) });
      rolls.get(key).weight++;
    }
    return [...rolls.values()];
  })();

  // The value of a player's three best columns. Progress near the top has more value.
  function strength(progress, isClosed) {
    let first = 0, second = 0, third = 0;
    for (let column = 0; column < 11; column++) {
      if (isClosed(column)) continue;
      const value = (progress[column] / LENGTHS[column]) ** PROGRESS_POWER;
      if (value > first) { third = second; second = first; first = value; }
      else if (value > second) { third = second; second = value; }
      else if (value > third) third = value;
    }
    return first + second + third;
  }

  // Calculates the best choices for the current turn. A value is an estimate of the chance to win the game.
  function createPlanner(game, { caution, watchesRace }) {
    const player = game.players[game.current];
    const opponents = game.players.filter((other) => other !== player);
    const saved = game.progress[player];
    const claimedCount = game.claimed.filter((owner) => owner === player).length;
    const startStrength = strength(saved, (column) => game.claimed[column] && game.claimed[column] !== player);
    const threats = new Map();
    const values = new Map();
    const trioRolls = new Map();

    function threat(topped) {
      if (!threats.has(topped)) {
        threats.set(topped, opponents.reduce((total, other) => total + Math.exp(RACE_WEIGHT * (watchesRace
          ? strength(game.progress[other], (column) => (game.claimed[column] && game.claimed[column] !== other) || topped & (1 << column))
          : startStrength)), 0));
      }
      return threats.get(topped);
    }

    function bankValue(columns, positions) {
      const progress = saved.slice();
      let topped = 0;
      let claims = claimedCount;
      columns.forEach((column, index) => {
        progress[column] = positions[index];
        if (positions[index] === LENGTHS[column]) { topped |= 1 << column; claims++; }
      });
      if (claims >= 3) return 1;
      const own = Math.exp(RACE_WEIGHT * strength(progress, (column) => game.claimed[column] && game.claimed[column] !== player));
      return own / (own + threat(topped));
    }

    const bustValue = bankValue([], []);

    // With three runners, only their columns matter. Equal rolls are grouped to keep the search fast.
    function rollsFor(columns) {
      const key = columns.join();
      if (!trioRolls.has(key)) {
        const groups = new Map();
        for (const { weight, pairs } of ROLLS) {
          const moves = new Map();
          for (const pair of pairs) {
            const move = pair.filter((column) => columns.includes(column)).sort((a, b) => a - b);
            if (move.length) moves.set(move.join(), move);
          }
          if (!moves.size) continue;
          const id = [...moves.keys()].sort().join("|");
          if (!groups.has(id)) groups.set(id, { weight: 0, pairs: [...moves.values()] });
          groups.get(id).weight += weight;
        }
        trioRolls.set(key, [...groups.values()]);
      }
      return trioRolls.get(key);
    }

    // Moves one column. Returns null if the column cannot move.
    function move(state, column) {
      const index = state.columns.indexOf(column);
      if (index >= 0) {
        if (state.positions[index] === LENGTHS[column]) return null;
        const positions = state.positions.slice();
        positions[index]++;
        return { columns: state.columns, positions };
      }
      if (state.columns.length === 3 || game.claimed[column]) return null;
      let place = 0;
      while (place < state.columns.length && state.columns[place] < column) place++;
      const columns = state.columns.slice();
      const positions = state.positions.slice();
      columns.splice(place, 0, column);
      positions.splice(place, 0, saved[column] + 1);
      return { columns, positions };
    }

    function pairValue(state, [a, b]) {
      const first = move(state, a);
      if (b === undefined) return first ? value(first) : -1;
      const both = first && move(first, b);
      if (both) return value(both);
      const second = move(state, b);
      return Math.max(first ? value(first) : -1, second ? value(second) : -1);
    }

    function rollValue(state) {
      const rolls = state.columns.length === 3 ? rollsFor(state.columns) : ROLLS;
      let gain = 0;
      for (const { weight, pairs } of rolls) {
        let best = -1;
        for (const pair of pairs) best = Math.max(best, pairValue(state, pair));
        if (best >= 0) gain += weight * (best - bustValue);
      }
      return bustValue + (gain / 1296) * (1 - caution);
    }

    function value(state) {
      let key = 0;
      for (let index = 0; index < state.columns.length; index++) key = key * 160 + state.columns[index] * 14 + state.positions[index] + 1;
      let result = values.get(key);
      if (result === undefined) {
        const bank = bankValue(state.columns, state.positions);
        result = bank === 1 ? 1 : Math.max(bank, rollValue(state));
        values.set(key, result);
      }
      return result;
    }

    function stateOf(runners) {
      const numbers = Object.keys(runners).map(Number).sort((a, b) => a - b);
      return { columns: numbers.map((number) => number - 2), positions: numbers.map((number) => runners[number]) };
    }

    return {
      optionValue: (option) => value(stateOf(option.runners)),
      shouldBank: (runners) => {
        const state = stateOf(runners);
        const bank = bankValue(state.columns, state.positions);
        return bank === 1 || bank >= rollValue(state);
      },
    };
  }

  // Saved progress does not change during a turn, so one planner serves the full turn.
  let planner = null;
  let plannerKey = "";
  function plannerFor(game, skill) {
    const key = JSON.stringify([skill, game.players, game.current, game.progress, game.claimed]);
    if (key !== plannerKey) {
      planner = createPlanner({ ...game, progress: JSON.parse(JSON.stringify(game.progress)), claimed: [...game.claimed] }, SKILLS[skill - 1]);
      plannerKey = key;
    }
    return planner;
  }

  function simpleOptionValue(game, option) {
    const player = game.players[game.current];
    return Object.entries(option.runners).reduce((total, [number, position]) => {
      const column = Number(number) - 2;
      const gain = position - game.progress[player][column];
      return total + gain / LENGTHS[column] + (position === LENGTHS[column] ? 1 : 0);
    }, 0);
  }

  function checkSkill(skill) {
    if (!Number.isInteger(skill) || skill < 1 || skill > SKILLS.length) throw new Error("Choose a valid computer skill.");
  }

  function chooseComputerOption(game, skill = DEFAULT_SKILL) {
    checkSkill(skill);
    const scores = game.options.map(skill === 1
      ? (option) => simpleOptionValue(game, option)
      : plannerFor(game, skill).optionValue);
    return scores.indexOf(Math.max(...scores));
  }

  function computerShouldBank(game, skill = DEFAULT_SKILL) {
    checkSkill(skill);
    if (skill > 1) return plannerFor(game, skill).shouldBank(game.runners);
    const player = game.players[game.current];
    const runners = Object.entries(game.runners);
    if (runners.some(([number, position]) => position === LENGTHS[Number(number) - 2])) return true;
    const steps = runners.reduce((total, [number, position]) => total + position - game.progress[player][Number(number) - 2], 0);
    return steps >= 3;
  }

  return { LENGTHS, SKILLS, DEFAULT_SKILL, createGame, optionsFor, roll, choose, bank, randomDice, chooseComputerOption, computerShouldBank };
});
