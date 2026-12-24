"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Game = require("../game.js");

test("requires at least two distinct valid players", () => {
  for (const players of [[], ["H"], ["H", "H"], ["H", "X"]]) {
    assert.throws(() => Game.createGame(players));
  }
  assert.deepEqual(Game.createGame(["H", "C"]).players, ["H", "C"]);
});

test("pairs all four dice and moves both sums or the same sum twice", () => {
  const game = Game.createGame(["H", "J"]);
  Game.roll(game, [1, 2, 3, 4]);
  assert.deepEqual(game.options.map((option) => option.sums), [[3, 7], [4, 6], [5, 5]]);
  Game.choose(game, 2);
  assert.deepEqual(game.runners, { 5: 2 });
  assert.equal(game.phase, "decision");
});

test("with one runner available either usable sum can be selected", () => {
  const game = Game.createGame(["H", "J"]);
  game.runners = { 2: 1, 12: 1 };
  game.phase = "decision";
  Game.roll(game, [1, 2, 3, 4]);
  const firstPair = game.options.filter((option) => option.sums.join(",") === "3,7");
  assert.equal(firstPair.length, 2);
  assert.deepEqual(firstPair.map((option) => Object.keys(option.runners).sort().join(",")).sort(), ["12,2,3", "12,2,7"]);
  assert.ok(firstPair.every((option) => option.used.length === 1));
});

test("a runner at the top cannot move, and a double moves only to the top", () => {
  const game = Game.createGame(["H", "J"]);
  game.progress.H[0] = 2;
  Game.roll(game, [1, 1, 1, 1]);
  assert.equal(game.options.length, 1);
  assert.deepEqual(game.options[0].runners, { 2: 3 });
  assert.equal(game.options[0].used.length, 1);
  Game.choose(game, 0);
  assert.equal(Game.optionsFor(game, [1, 1, 1, 1]).length, 0);
});

test("a bust removes temporary progress but preserves saved progress", () => {
  const game = Game.createGame(["H", "J"]);
  game.progress.H[0] = 1;
  game.runners = { 2: 2, 3: 1, 4: 1 };
  game.phase = "decision";
  assert.equal(Game.roll(game, [6, 6, 6, 6]), false);
  assert.equal(game.progress.H[0], 1);
  assert.deepEqual(game.runners, {});
  assert.equal(game.current, 1);
  assert.match(game.message, /busted/);
});

test("banking saves progress, claims columns and removes opponents' markers", () => {
  const game = Game.createGame(["H", "J"]);
  game.runners = { 2: 3, 7: 4 };
  game.progress.J[0] = 2;
  game.phase = "decision";
  Game.bank(game);
  assert.equal(game.claimed[0], "H");
  assert.equal(game.progress.H[5], 4);
  assert.equal(game.progress.J[0], 0);
  assert.equal(game.current, 1);
  assert.ok(Game.optionsFor(game, [1, 1, 1, 1]).length === 0);
});

test("winning occurs only when the third column is banked", () => {
  const game = Game.createGame(["H", "J"]);
  game.claimed[0] = "H";
  game.claimed[1] = "H";
  game.runners = { 4: 7 };
  game.phase = "decision";
  assert.equal(game.winner, null);
  Game.bank(game);
  assert.equal(game.winner, "H");
  assert.equal(game.phase, "over");
  assert.throws(() => Game.bank(game));
});

test("the game ends as soon as a third column is claimed", () => {
  const game = Game.createGame(["H", "J"]);
  game.claimed[0] = "H";
  game.claimed[1] = "H";
  game.runners = { 4: 7, 5: 9 };
  game.phase = "decision";
  Game.bank(game);
  assert.equal(game.winner, "H");
  assert.equal(game.claimed.filter((owner) => owner === "H").length, 3);
});

test("rejects invalid actions and dice", () => {
  const game = Game.createGame(["H", "J"]);
  assert.throws(() => Game.bank(game));
  assert.throws(() => Game.choose(game, 0));
  assert.throws(() => Game.roll(game, [1, 2, 3, 7]));
  assert.throws(() => Game.roll(game, [1, 2, 3]));
});

test("beginner computer stops on a summit or after gaining three spaces", () => {
  const game = Game.createGame(["C", "H"]);
  game.runners = { 7: 3 };
  assert.equal(Game.computerShouldBank(game, 1), true);
  game.runners = { 2: 3 };
  game.progress.C[0] = 2;
  assert.equal(Game.computerShouldBank(game, 1), true);
  game.runners = { 7: 1 };
  assert.equal(Game.computerShouldBank(game, 1), false);
});

test("skilled computer rolls for longer on good columns, and more so at higher skill", () => {
  const spacesBeforeStop = (columns, skill) => {
    const game = Game.createGame(["C", "H"]);
    game.runners = Object.fromEntries(columns.map((column) => [column, 1]));
    let spaces = 3;
    while (!Game.computerShouldBank(game, skill)) game.runners[columns[spaces++ % 3]]++;
    return spaces;
  };
  let previous = spacesBeforeStop([6, 7, 8], 1);
  for (const skill of [2, 3, 4, 5]) {
    const good = spacesBeforeStop([6, 7, 8], skill);
    assert.ok(good > spacesBeforeStop([2, 3, 12], skill));
    assert.ok(good > previous);
    previous = good;
  }
});

test("skilled computer takes more risk when it is behind", () => {
  const spacesBeforeStop = (opponentClaims, opponentProgress) => {
    const game = Game.createGame(["C", "H"]);
    for (const column of opponentClaims) game.claimed[column] = "H";
    game.progress.H[7] = opponentProgress;
    for (let spaces = 1; spaces <= 11; spaces++) {
      game.runners = { 5: 2, 6: 2, 7: spaces };
      if (Game.computerShouldBank(game, 5)) return spaces;
    }
    return 12;
  };
  assert.ok(spacesBeforeStop([0, 10], 8) > spacesBeforeStop([], 0));
});

test("skilled computer stops when it has won, and rejects an invalid skill", () => {
  const game = Game.createGame(["C", "H"]);
  game.claimed[0] = "C";
  game.claimed[1] = "C";
  game.runners = { 7: 13 };
  for (const skill of [1, 2, 3, 4, 5]) assert.equal(Game.computerShouldBank(game, skill), true);
  for (const skill of [0, 6, 2.5]) assert.throws(() => Game.computerShouldBank(game, skill));
});

for (const [skill, games] of [[1, 50], [2, 3], [3, 3], [4, 3], [5, 3]]) test(`computer at skill ${skill} can complete repeated games under normal rules`, () => {
  for (let iteration = 0; iteration < games; iteration++) {
    const game = Game.createGame(["H", "C"]);
    for (let turn = 0; turn < 10000 && game.phase !== "over"; turn++) {
      if (game.phase === "choose") Game.choose(game, Game.chooseComputerOption(game, skill));
      else if (game.phase === "decision" && Game.computerShouldBank(game, skill)) Game.bank(game);
      else Game.roll(game, Game.randomDice());
    }
    assert.equal(game.phase, "over");
    assert.equal(game.claimed.filter((owner) => owner === game.winner).length, 3);
  }
});

test("counts the rolls in a turn and resets the count for the next turn", () => {
  const game = Game.createGame(["H", "J"]);
  assert.equal(game.rolls, 0);
  Game.roll(game, [1, 2, 3, 4]);
  Game.choose(game, 0);
  Game.roll(game, [1, 2, 3, 4]);
  assert.equal(game.rolls, 2);
  Game.choose(game, 0);
  Game.bank(game);
  assert.equal(game.rolls, 0);

  game.claimed = Array(11).fill("H");
  assert.equal(Game.roll(game, [1, 2, 3, 4]), false);
  assert.equal(game.rolls, 0);
});
