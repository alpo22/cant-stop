# Can't Stop

[Play Can't Stop](https://alpo22.github.io/cant-stop/)

A pass-and-play dice game for two to four players, including an optional computer player. The game runs in the browser. It does not need a server or a database after deployment.

The board and dice use CSS 3D-style effects. The app does not need Three.js or a WebGL-capable device.

## Play

Select at least two players. Edit the human player names, then select **Let's play**. The first selected player starts. Pass the device to the next player when a turn ends.

Select **Full screen** to use more of the screen when the browser supports it. On an iPad where full screen is not available, use Safari's **Share → Add to Home Screen**, then open the game from the Home Screen.

Dice rolls (`sounds/dice-rolling.mp3`), busts (`sounds/smash.mp3`), column wins (`sounds/yay.mp3`), and game wins (`sounds/yay-victory.mp3`) make sounds. If a recording cannot load, a fallback sound plays instead. Use the **Sound on/off** button at the top to control them. Check the device's volume and silent mode if you cannot hear them.

Names and winner history are saved in the browser on that device when a game starts or ends. They are not shared between devices or browsers. Clearing browser data can remove them. A shared URL opens a separate pass-and-play game on each device; it does not connect players online.

Roll four dice and choose one of the displayed pairings. Each sum advances a runner. You can use at most three columns in a turn. Stop to save progress; a bust loses all progress from that turn. Stop after reaching a column's top to claim it. The first player to claim three columns wins. Select **How to play** in the app for the rules.

Coloured circles show both the current turn's runners and saved progress. A player's saved circle fades while a runner is active in that column.

When a player claims a third column, the game shows a winner banner and a confetti celebration.

## Run and test locally

You need Node.js 18 or later. No packages need to be installed.

```sh
npm start
```

Open <http://localhost:8000>. To test on an iPad, connect it to the same network and open `http://<your-computer-local-IP>:8000`. The development server listens on the local network; use it only on a trusted network. Press Ctrl+C to stop it. Set `PORT` to use a different port.

```sh
npm test
npm run build
```

The test command runs the game-rule tests. The build command copies the static app files and sounds into `dist/`. No compile step is required: the source files also work as a static site.

## Deploy

Each push to `main` runs the GitHub Actions workflow, which builds `dist/` and deploys it to [GitHub Pages](https://alpo22.github.io/cant-stop/). Check the repository's **Actions** tab for deployment status.

You can also upload the contents of `dist/` to another static host. The app uses relative paths and needs no back end. Browser storage may not work in some private-browsing or restricted-storage settings; the app reports storage errors and still allows play.
