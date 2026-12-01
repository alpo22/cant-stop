"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const destination = path.join(root, "dist");
fs.mkdirSync(destination, { recursive: true });
for (const file of ["index.html", "style.css", "game.js", "app.js"]) {
  fs.copyFileSync(path.join(root, file), path.join(destination, file));
}
fs.mkdirSync(path.join(destination, "sounds"), { recursive: true });
for (const sound of ["dice-rolling.mp3", "yay.mp3", "yay-victory.mp3", "smash.mp3"]) {
  fs.copyFileSync(path.join(root, "sounds", sound), path.join(destination, "sounds", sound));
}
console.log("Static site built in dist/.");
