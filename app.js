(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const storageKey = "cant-stop-winners-v1";
  const namesKey = "cant-stop-player-names-v1";
  const colorsKey = "cant-stop-player-colors-v1";
  const skillKey = "cant-stop-computer-skill-v1";
  const defaultColors = { H: "#c62551", J: "#00795d", K: "#985300", C: "#395bc8" };
  const colors = { ...defaultColors };
  const dicePips = [
    [4], [0, 8], [0, 4, 8], [0, 2, 6, 8],
    [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]
  ];
  let game = null;
  let computerTimer = null;
  let computerSkill = CantStop.DEFAULT_SKILL;
  let history = [];
  let historyAvailable = true;
  let names = { H: "Hannah", J: "Jamie", K: "Kerri", C: "Computer" };
  let lastRenderedDice = null;
  let bustPending = false;
  let audioContext = null;
  const samples = {};
  const samplesLoading = {};
  let soundEnabled = true;
  let audioUnavailable = false;
  let winnerConfetti = null;

  document.addEventListener("gesturestart", (event) => event.preventDefault(), { passive: false });
  document.addEventListener("gesturechange", (event) => event.preventDefault(), { passive: false });
  document.addEventListener("touchmove", (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function initial(name, fallback) {
    return (Array.from(name.trim())[0] || fallback).toUpperCase();
  }

  function loadHistory() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed) || parsed.some((entry) =>
          !entry || !["H", "J", "K", "C"].includes(entry.winner) ||
          (entry.name !== undefined && typeof entry.name !== "string") ||
          typeof entry.date !== "string" || Number.isNaN(Date.parse(entry.date)))) {
          throw new Error("Invalid winner history.");
        }
        history = parsed;
      }
    } catch (error) {
      historyAvailable = false;
      $("storage-message").textContent = "Winner history could not be loaded. Games will still work, but new results will not be saved.";
      console.error("Could not load winner history:", error);
    }
  }

  function saveWinner(winner) {
    if (!historyAvailable) return;
    const updated = [{ winner, name: names[winner], date: new Date().toISOString() }, ...history];
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
      history = updated;
      renderHistory();
    } catch (error) {
      historyAvailable = false;
      $("storage-message").textContent = "This result could not be saved on this device. Games will still work.";
      console.error("Could not save winner history:", error);
    }
  }

  function renderHistory() {
    const container = $("history");
    container.replaceChildren();
    if (!history.length) {
      const empty = element("div", "history-empty");
      empty.append(element("span", "history-icon", "✳"), element("div", "", "No winners yet"), element("small", "", "Your first game is waiting."));
      container.append(empty);
      return;
    }
    const totals = element("div", "history-totals");
    const winners = new Map();
    for (const entry of history) {
      const name = entry.name || (entry.winner === "C" ? "Computer" : entry.winner);
      const key = `${entry.winner}:${name}`;
      const previous = winners.get(key);
      winners.set(key, { player: entry.winner, name, count: previous ? previous.count + 1 : 1 });
    }
    for (const { player, name, count } of winners.values()) {
      const item = element("div", "history-total");
      item.append(element("span", `avatar ${player.toLowerCase()}`, initial(name, player)), element("span", "winner-name", name), element("strong", "", String(count)), element("small", "", count === 1 ? "WIN" : "WINS"));
      totals.append(item);
    }
    container.append(totals);
    const latest = element("p", "latest-winner");
    const last = history[0];
    latest.textContent = `LATEST WINNER: ${last.name || (last.winner === "C" ? "Computer" : last.winner)} · ${new Date(last.date).toLocaleDateString()}`;
    container.append(latest);
  }

  function renderScoreboard() {
    const scoreboard = $("scoreboard");
    scoreboard.replaceChildren();
    game.players.forEach((player, index) => {
      const active = game.phase !== "over" && index === game.current;
      const item = element("div", `score-item${active ? " active" : ""}`);
      const avatar = element("span", `avatar ${player.toLowerCase()}`, initial(names[player], player));
      const info = element("div", "score-info");
      const label = player === "C" ? `${names.C} (${CantStop.SKILLS[computerSkill - 1].name})` : names[player];
      info.append(element("strong", "", label));
      if (active) item.setAttribute("aria-label", `${label}, current player`);
      if (active) {
        const remaining = 3 - Object.keys(game.runners).length;
        const tokens = element("span", "tokens-remaining");
        tokens.setAttribute("role", "img");
        tokens.setAttribute("aria-label", `${remaining} ${remaining === 1 ? "token" : "tokens"} left`);
        for (let i = 0; i < remaining; i++) tokens.append(element("span", `remaining-token ${player.toLowerCase()}`));
        info.append(tokens);
      }
      const score = element("span", "score-count", `${game.claimed.filter((owner) => owner === player).length} / 3`);
      item.append(avatar, info, score);
      scoreboard.append(item);
    });
  }

  const board = { game: null, pieces: new Map(), tracks: [], cells: [] };

  function buildBoard() {
    const container = $("board");
    container.replaceChildren();
    board.game = game;
    board.pieces = new Map();
    board.tracks = [];
    board.cells = [];
    const scene = element("div", "scene");
    scene.append(element("div", "scene-mountain"), element("div", "scene-ground"));
    for (const name of ["scene-cloud", "scene-cloud", "scene-cloud", "scene-cloud", "scene-tree", "scene-tree", "scene-tree", "scene-tree"]) {
      scene.append(element("div", name));
    }
    const tracks = element("div", "tracks");
    CantStop.LENGTHS.forEach((length, column) => {
      const track = element("div", "track");
      track.append(element("div", "track-heading", String(column + 2)));
      const cells = element("div", "track-cells");
      board.cells[column] = [];
      for (let position = length; position >= 1; position--) {
        const cell = element("div", `cell${position === length ? " summit" : ""}`);
        cell.style.setProperty("--position", position);
        board.cells[column][position] = cell;
        cells.append(cell);
      }
      track.append(cells);
      tracks.append(track);
      board.tracks[column] = { track, cells };
    });
    container.append(scene, tracks);
  }

  function renderBoard() {
    if (board.game !== game) buildBoard();
    const current = game.players[game.current];
    const wanted = new Map();
    game.players.forEach((player) => game.progress[player].forEach((position, column) => {
      const owner = game.claimed[column];
      if (position > 0 && (!owner || owner === player)) {
        wanted.set(`${player}:${column}`, { player, column, position, win: owner === player });
      }
    }));
    Object.entries(game.runners).forEach(([number, position]) => {
      wanted.set(`runner:${Number(number) - 2}`, { player: current, column: Number(number) - 2, position, runner: true });
    });

    const stacks = new Map();
    for (const info of wanted.values()) {
      const key = `${info.column}:${info.position}`;
      info.stackIndex = (stacks.get(key) || 0);
      stacks.set(key, info.stackIndex + 1);
    }

    for (const [key, piece] of board.pieces) {
      if (wanted.has(key)) continue;
      board.pieces.delete(key);
      piece.classList.add("leaving");
      piece.style.setProperty("--pos", 0);
      setTimeout(() => piece.remove(), 750);
    }

    for (const [key, info] of wanted) {
      let piece = board.pieces.get(key);
      const isNew = !piece;
      if (isNew) {
        piece = element("span", "piece entering");
        piece.setAttribute("aria-hidden", "true");
        piece.style.setProperty("--pos", 0);
        board.tracks[info.column].cells.append(piece);
        board.pieces.set(key, piece);
        void piece.offsetWidth;
        piece.classList.remove("entering");
      }
      piece.className = `piece ${info.runner ? "runner" : info.player.toLowerCase()}${info.win ? " win" : ""}`;
      piece.textContent = initial(names[info.player], info.player);
      const count = stacks.get(`${info.column}:${info.position}`);
      piece.style.setProperty("--dx", `${(info.stackIndex - (count - 1) / 2) * 10}px`);
      piece.style.setProperty("--pos", info.position);
    }

    CantStop.LENGTHS.forEach((length, column) => {
      const owner = game.claimed[column];
      const { track } = board.tracks[column];
      track.classList.toggle("claimed", Boolean(owner));
      if (owner) track.dataset.owner = owner.toLowerCase();
      else delete track.dataset.owner;
      for (let position = 1; position <= length; position++) {
        const descriptions = game.players.filter((player) => game.progress[player][column] === position).map((player) => `${names[player]} saved`);
        if (Number(game.runners[column + 2]) === position) descriptions.push(`${names[current]} this turn`);
        board.cells[column][position].setAttribute("aria-label", `Column ${column + 2}, space ${position}${descriptions.length ? `: ${descriptions.join(", ")}` : ": empty"}`);
      }
    });
  }

  function renderDice() {
    const container = $("dice");
    const justRolled = game.dice && game.dice !== lastRenderedDice;
    container.replaceChildren();
    for (let index = 0; index < 4; index++) {
      const value = game.dice && game.dice[index];
      const die = element("span", `die${value ? "" : " empty"}${justRolled ? " rolling" : ""}`);
      const face = element("span", "die-face");
      face.setAttribute("aria-hidden", "true");
      if (value) {
        for (const position of dicePips[value - 1]) {
          const pip = element("span", "die-pip");
          pip.style.gridArea = `${Math.floor(position / 3) + 1} / ${(position % 3) + 1}`;
          face.append(pip);
        }
      }
      die.append(face);
      die.setAttribute("role", "img");
      die.setAttribute("aria-label", value ? `Die ${index + 1}: ${value}` : `Die ${index + 1}: not rolled`);
      container.append(die);
    }
    lastRenderedDice = game.dice;
  }

  function renderTurn() {
    const player = game.players[game.current];
    renderDice();
    $("roll-count").textContent = `ROLLS THIS TURN: ${game.rolls}`;
    const pairings = $("pairings");
    const actions = $("actions");
    pairings.replaceChildren();
    actions.replaceChildren();
    if (game.phase === "choose") {
      pairings.append(element("div", "pairings-label", "CHOOSE COLUMNS TO MOVE"));
      const displayed = new Set();
      game.options.forEach((option, index) => {
        const counts = new Map();
        for (const pairIndex of option.used) {
          const number = option.sums[pairIndex];
          counts.set(number, (counts.get(number) || 0) + 1);
        }
        const moves = [...counts].sort(([a], [b]) => a - b);
        const key = JSON.stringify(moves);
        if (displayed.has(key)) return;
        displayed.add(key);
        const button = element("button", "pairing");
        button.type = "button";
        button.setAttribute("aria-label", moves.map(([number, count]) =>
          `Move column ${number} ${count} ${count === 1 ? "space" : "spaces"}`).join(" and "));
        const skippedSums = option.sums.filter((number, pairIndex) => !option.used.includes(pairIndex) && !counts.has(number));
        if (skippedSums.length) button.setAttribute("aria-label", `${button.getAttribute("aria-label")}. Column ${skippedSums.join(" and ")} cannot move.`);
        const numbers = element("span", "pair-numbers");
        for (const [number, count] of moves) {
          const move = element("span", "pair-move");
          move.append(element("span", "pair-number", String(number)));
          if (count > 1) move.append(element("span", "pair-count", `×${count}`));
          numbers.append(move);
        }
        option.sums.forEach((number, pairIndex) => {
          if (option.used.includes(pairIndex) || counts.has(number)) return;
          const skipped = element("span", "pair-number pair-skipped", String(number));
          skipped.title = "No free runner for this column";
          numbers.append(skipped);
        });
        button.append(numbers, element("span", "pair-arrow", "↗"));
        button.disabled = player === "C";
        button.addEventListener("click", () => { CantStop.choose(game, index); render(); });
        pairings.append(button);
      });
    }
    if (game.phase === "roll" || game.phase === "decision") {
      const roll = element("button", "button button-dark", game.phase === "roll" ? "ROLL THE DICE" : "ROLL AGAIN");
      roll.type = "button";
      roll.append(element("span", "", "↗"));
      roll.disabled = player === "C";
      roll.addEventListener("click", rollDice);
      actions.append(roll);
      if (game.phase === "decision") {
        const stop = element("button", "button button-outline", "STOP & SAVE");
        stop.type = "button";
        stop.disabled = player === "C";
        stop.addEventListener("click", stopTurn);
        actions.append(stop);
      }
    }
    if (game.phase === "over") {
      const again = element("button", "button button-dark", "PLAY AGAIN");
      again.type = "button";
      again.append(element("span", "", "↗"));
      again.addEventListener("click", showSetup);
      actions.append(again);
    }
  }

  function stopTurn() {
    const claimedBefore = game.claimed.filter(Boolean).length;
    CantStop.bank(game);
    if (game.phase === "over") window.removeEventListener("beforeunload", confirmLeaveGame);
    if (game.winner) playVictorySound();
    else if (game.claimed.filter(Boolean).length > claimedBefore) playWinSound();
    if (game.winner) saveWinner(game.winner);
    render();
    if (game.winner) showWinner(game.winner);
  }

  function showWinner(winner) {
    const message = `${names[winner]} wins!`;
    $("winner-banner").textContent = message;
    $("winner-banner").hidden = false;
    $("winner-title").textContent = message;
    $("winner-dialog").showModal();
    $("confetti-message").hidden = true;
    try {
      if (typeof window.confetti !== "function") throw new Error("Confetti library is not available.");
      // Set the size here: the library measures the turned canvas incorrectly in portrait.
      const canvas = $("confetti");
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      winnerConfetti = window.confetti.create(canvas, { disableForReducedMotion: true });
      const options = { particleCount: 90, spread: 75, startVelocity: 48, colors: ["#c62551", "#3156bb", "#00795d", "#e8a320"] };
      winnerConfetti({ ...options, angle: 60, origin: { x: 0.1, y: 0.7 } });
      winnerConfetti({ ...options, angle: 120, origin: { x: 0.9, y: 0.7 } });
    } catch (error) {
      console.error("Could not start the confetti celebration:", error);
      $("confetti-message").textContent = "The confetti could not be displayed.";
      $("confetti-message").hidden = false;
    }
  }

  function prepareAudio() {
    if (!soundEnabled || audioUnavailable) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error("Web Audio is not available.");
      if (!audioContext) audioContext = new AudioContext();
      if (audioContext.state === "suspended") {
        audioContext.resume().catch(reportAudioError);
      }
      loadSample("dice-rolling", "dice");
      loadSample("yay", "win");
      loadSample("yay-victory", "victory");
      loadSample("smash", "bust");
    } catch (error) {
      reportAudioError(error);
    }
  }

  function loadSample(name, key) {
    if (samples[key] || samplesLoading[key]) return;
    samplesLoading[key] = true;
    fetch(`sounds/${name}.mp3`)
      .then((response) => {
        if (!response.ok) throw new Error(`Sound request failed: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => audioContext.decodeAudioData(data))
      .then((buffer) => { samples[key] = buffer; })
      .catch((error) => console.warn(`Using the fallback ${key} sound instead:`, error))
      .finally(() => { samplesLoading[key] = false; });
  }

  function playSample(key) {
    if (!samples[key]) return false;
    const source = audioContext.createBufferSource();
    source.buffer = samples[key];
    source.connect(audioContext.destination);
    source.start(audioContext.currentTime);
    return true;
  }

  function playVictorySound() {
    if (!soundEnabled || audioUnavailable || !audioContext || audioContext.state !== "running") return;
    try {
      if (!playSample("victory")) playWinSound();
    } catch (error) {
      reportAudioError(error);
    }
  }

  function reportAudioError(error) {
    audioUnavailable = true;
    $("audio-message").textContent = "Game sounds are not available on this device. You can still play.";
    console.error("Could not play game sounds:", error);
  }

  function playDiceSound() {
    if (!soundEnabled || audioUnavailable || !audioContext || audioContext.state !== "running") return;
    try {
      if (playSample("dice")) return;
      const start = audioContext.currentTime;
      const duration = 0.055;
      const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * duration), audioContext.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioContext.sampleRate * 0.012));
      }
      for (const [offset, volume] of [[0, 0.16], [0.07, 0.11], [0.13, 0.14], [0.2, 0.09], [0.27, 0.12]]) {
        const source = audioContext.createBufferSource();
        const filter = audioContext.createBiquadFilter();
        const gain = audioContext.createGain();
        source.buffer = buffer;
        filter.type = "bandpass";
        filter.frequency.value = 1400;
        gain.gain.value = volume;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);
        source.start(start + offset);
      }
    } catch (error) {
      reportAudioError(error);
    }
  }

  function playBustSound() {
    if (!soundEnabled || audioUnavailable || !audioContext || audioContext.state !== "running") return;
    try {
      if (playSample("bust")) return;
      const start = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sawtooth";
      oscillator.frequency.setValueAtTime(190, start);
      oscillator.frequency.exponentialRampToValueAtTime(105, start + 0.45);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.45);
    } catch (error) {
      reportAudioError(error);
    }
  }

  function playWinSound() {
    if (!soundEnabled || audioUnavailable || !audioContext || audioContext.state !== "running") return;
    try {
      if (playSample("win")) return;
      const start = audioContext.currentTime;
      [[523.25, 0], [659.25, 0.11], [783.99, 0.22], [1046.5, 0.33]].forEach(([frequency, offset], index, notes) => {
        const last = index === notes.length - 1;
        const length = last ? 0.55 : 0.16;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = "triangle";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, start + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + length);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start + offset);
        oscillator.stop(start + offset + length);
      });
    } catch (error) {
      reportAudioError(error);
    }
  }

  function rollDice() {
    const player = game.players[game.current];
    const canMove = CantStop.roll(game, CantStop.randomDice());
    if (!canMove) {
      playBustSound();
      bustPending = true;
      $("bust-message").textContent = `${names[player]} can't move and loses the progress made this turn.`;
      $("bust-next").textContent = `Next up: ${names[game.players[game.current]]}`;
      $("bust-dialog").showModal();
    } else {
      playDiceSound();
    }
    render();
  }

  function scheduleComputer() {
    if (bustPending || computerTimer || game.phase === "over" || game.players[game.current] !== "C") return;
    computerTimer = setTimeout(() => {
      computerTimer = null;
      if (!game || game.players[game.current] !== "C" || game.phase === "over") return;
      if (game.phase === "choose") CantStop.choose(game, CantStop.chooseComputerOption(game, computerSkill));
      else if (game.phase === "decision" && CantStop.computerShouldBank(game, computerSkill)) {
        stopTurn();
        return;
      } else {
        rollDice();
        return;
      }
      render();
    }, 750);
  }

  function render() {
    $("game").classList.toggle("game-over", game.phase === "over");
    renderScoreboard();
    renderBoard();
    renderTurn();
    scheduleComputer();
  }

  function confirmLeaveGame(event) {
    event.preventDefault();
    event.returnValue = "";
  }

  function showSetup() {
    window.removeEventListener("beforeunload", confirmLeaveGame);
    clearTimeout(computerTimer);
    computerTimer = null;
    game = null;
    lastRenderedDice = null;
    $("game").hidden = true;
    $("new-game").hidden = true;
    $("winner-banner").hidden = true;
    $("winner-banner").textContent = "";
    if (winnerConfetti) winnerConfetti.reset();
    $("setup").hidden = false;
    $("history-section").hidden = false;
    $("setup-error").textContent = "";
    document.documentElement.classList.remove("game-active");
    $("setup").scrollIntoView({ behavior: "smooth" });
  }

  function applyColor(id, color) {
    colors[id] = color;
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
    const root = document.documentElement.style;
    root.setProperty(`--player-${id.toLowerCase()}`, color);
    root.setProperty(`--player-${id.toLowerCase()}-ink`, light ? "#17224d" : "#fff");
    $(`color-${id}`).value = color;
  }

  function loadColors() {
    let saved = {};
    try {
      const raw = localStorage.getItem(colorsKey);
      if (raw) saved = JSON.parse(raw);
    } catch (error) {
      $("storage-message").textContent = "Saved colours could not be loaded. You can still pick colours for this game.";
      console.error("Could not load player colours:", error);
    }
    for (const id of Object.keys(defaultColors)) {
      const color = saved && typeof saved[id] === "string" && /^#[0-9a-f]{6}$/i.test(saved[id]) ? saved[id] : defaultColors[id];
      applyColor(id, color);
      $(`color-${id}`).addEventListener("input", (event) => {
        applyColor(id, event.target.value);
        try {
          localStorage.setItem(colorsKey, JSON.stringify(colors));
        } catch (error) {
          $("storage-message").textContent = "Colours could not be saved on this device. You can still play.";
          console.error("Could not save player colours:", error);
        }
      });
    }
  }

  function updateSetupAvatar(id) {
    document.querySelector(`.player-select .avatar.${id.toLowerCase()}`).textContent = initial($(`name-${id}`).value, id);
  }

  function loadNames() {
    try {
      const saved = localStorage.getItem(namesKey);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || ["H", "J", "K"].some((id) =>
        typeof parsed[id] !== "string" || !parsed[id].trim() || parsed[id].length > 24)) {
        throw new Error("Invalid saved player names.");
      }
      for (const id of ["H", "J", "K"]) {
        names[id] = parsed[id];
        $(`name-${id}`).value = parsed[id];
        updateSetupAvatar(id);
      }
    } catch (error) {
      $("storage-message").textContent = "Saved player names could not be loaded. You can still enter names for this game.";
      console.error("Could not load player names:", error);
    }
  }

  function applySkill(skill) {
    computerSkill = skill;
    const name = CantStop.SKILLS[skill - 1].name;
    $("computer-skill").value = String(skill);
    $("computer-skill").setAttribute("aria-valuetext", name);
    $("computer-skill-name").textContent = name.toUpperCase();
  }

  // Moves the slider to the finger at once. Without this, iOS needs a precise hold on the handle and can select text.
  function followTouch(event) {
    event.preventDefault();
    const slider = event.currentTarget;
    const box = slider.getBoundingClientRect();
    const thumb = parseFloat(getComputedStyle(slider).getPropertyValue("--thumb"));
    const share = (event.targetTouches[0].clientX - box.left - thumb / 2) / (box.width - thumb);
    const min = Number(slider.min);
    const max = Number(slider.max);
    const value = Math.round(min + Math.min(1, Math.max(0, share)) * (max - min));
    if (value === Number(slider.value)) return;
    slider.value = String(value);
    slider.dispatchEvent(new Event("input"));
  }

  function loadSkill() {
    let skill = CantStop.DEFAULT_SKILL;
    try {
      const saved = Number(localStorage.getItem(skillKey));
      if (Number.isInteger(saved) && saved >= 1 && saved <= CantStop.SKILLS.length) skill = saved;
    } catch (error) {
      $("storage-message").textContent = "The saved computer skill could not be loaded. You can still set it for this game.";
      console.error("Could not load the computer skill:", error);
    }
    $("computer-skill").max = String(CantStop.SKILLS.length);
    applySkill(skill);
    $("computer-skill").addEventListener("touchstart", followTouch, { passive: false });
    $("computer-skill").addEventListener("touchmove", followTouch, { passive: false });
    $("computer-skill").addEventListener("input", (event) => {
      applySkill(Number(event.target.value));
      try {
        localStorage.setItem(skillKey, String(computerSkill));
      } catch (error) {
        $("storage-message").textContent = "The computer skill could not be saved on this device. You can still play.";
        console.error("Could not save the computer skill:", error);
      }
    });
  }

  for (const id of ["H", "J", "K"]) {
    $(`name-${id}`).addEventListener("input", () => updateSetupAvatar(id));
  }
  $("start-button").addEventListener("click", () => {
    const players = Array.from(document.querySelectorAll('input[name="player"]:checked'), (input) => input.value);
    if (players.length < 2) {
      $("setup-error").textContent = "Choose at least two players to start.";
      return;
    }
    for (const id of ["H", "J", "K"]) {
      const value = $(`name-${id}`).value.trim();
      if (!value) {
        $("setup-error").textContent = `Enter a name for player ${id}.`;
        $(`name-${id}`).focus();
        return;
      }
      names[id] = value;
      $(`name-${id}`).value = value;
    }
    try {
      localStorage.setItem(namesKey, JSON.stringify({ H: names.H, J: names.J, K: names.K }));
    } catch (error) {
      $("storage-message").textContent = "Player names could not be saved on this device. You can still play.";
      console.error("Could not save player names:", error);
    }
    game = CantStop.createGame(players);
    window.addEventListener("beforeunload", confirmLeaveGame);
    $("setup-error").textContent = "";
    $("setup").hidden = true;
    $("history-section").hidden = true;
    $("game").hidden = false;
    $("new-game").hidden = false;
    document.body.scrollTo(0, 0);
    document.documentElement.classList.add("game-active");
    render();
    if (!fullscreenElement()) enterFullscreen();
    prepareAudio();
  });
  document.querySelectorAll('input[name="player"]').forEach((input) => input.addEventListener("change", () => { $("setup-error").textContent = ""; }));
  $("new-game").addEventListener("click", () => {
    if (game.phase === "over" || window.confirm("Start a new game? The current game will be lost.")) showSetup();
  });
  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement;
  }
  async function enterFullscreen() {
    const root = document.documentElement;
    const standard = document.fullscreenEnabled && root.requestFullscreen && document.exitFullscreen;
    const webkit = document.webkitFullscreenEnabled && root.webkitRequestFullscreen && document.webkitExitFullscreen;
    if (!standard && !webkit) return;
    try {
      if (standard) await root.requestFullscreen();
      else await root.webkitRequestFullscreen();
    } catch (error) {
      console.error("Could not enter full screen mode:", error);
      return;
    }
    try {
      await screen.orientation.lock("landscape");
    } catch {
      // Many browsers, such as Safari, cannot lock. The styles keep the layout landscape.
    }
  }
  let landscapeAngle = null;
  // In portrait, turn the layout to the side that matches the last landscape position.
  function followOrientation() {
    const { type, angle } = screen.orientation;
    if (type.startsWith("landscape")) landscapeAngle = angle;
    else if (landscapeAngle !== null) {
      document.documentElement.classList.toggle("turn-left", (landscapeAngle - angle + 360) % 360 === 270);
    }
  }
  if (screen.orientation) {
    followOrientation();
    screen.orientation.addEventListener("change", followOrientation);
  }
  $("rules-button").addEventListener("click", () => $("rules-dialog").showModal());
  $("sound-toggle").addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    $("sound-toggle").setAttribute("aria-pressed", String(soundEnabled));
    $("sound-toggle").replaceChildren(document.createTextNode(soundEnabled ? "SOUND ON " : "SOUND OFF "), element("span", "", "♪"));
    $("sound-toggle").lastElementChild.setAttribute("aria-hidden", "true");
    if (soundEnabled) prepareAudio();
  });
  $("bust-continue").addEventListener("click", () => $("bust-dialog").close());
  $("winner-continue").addEventListener("click", () => $("winner-dialog").close());
  $("winner-dialog").addEventListener("close", () => {
    if (winnerConfetti) winnerConfetti.reset();
  });
  $("bust-dialog").addEventListener("close", () => {
    bustPending = false;
    if (game) scheduleComputer();
  });
  $("close-rules").addEventListener("click", () => $("rules-dialog").close());
  $("got-it").addEventListener("click", () => $("rules-dialog").close());
  loadNames();
  loadColors();
  loadSkill();
  loadHistory();
  renderHistory();
})();
