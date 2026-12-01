"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/game.js": ["game.js", "text/javascript; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/vendor/confetti.browser.js": ["node_modules/canvas-confetti/dist/confetti.browser.js", "text/javascript; charset=utf-8"],
  "/sounds/dice-rolling.mp3": ["sounds/dice-rolling.mp3", "audio/mpeg"],
  "/sounds/yay.mp3": ["sounds/yay.mp3", "audio/mpeg"],
  "/sounds/yay-victory.mp3": ["sounds/yay-victory.mp3", "audio/mpeg"],
  "/sounds/smash.mp3": ["sounds/smash.mp3", "audio/mpeg"],
};
const port = Number(process.env.PORT || 8000);
const server = http.createServer((request, response) => {
  const file = files[new URL(request.url, "http://localhost").pathname];
  if (!file || !["GET", "HEAD"].includes(request.method)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  fs.readFile(path.join(root, file[0]), (error, content) => {
    if (error) {
      console.error(`Could not read ${file[0]}:`, error);
      response.writeHead(500);
      response.end("Could not read file");
      return;
    }
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(request.method === "HEAD" ? undefined : content);
  });
});
server.listen(port, "0.0.0.0", () => console.log(`Open http://localhost:${port}/. For an iPad on the same network, use this computer's local IP address and port ${port}.`));
