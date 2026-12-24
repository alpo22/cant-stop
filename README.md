# Can't Stop

[Play Can't Stop](https://alpo22.github.io/cant-stop/)

A pass-and-play dice game for two to four players, including an optional computer player. The game runs in the browser. It does not need a server or a database after deployment.

The board and dice use CSS 3D-style effects. The app does not need Three.js or a WebGL-capable device.

## Play

Select at least two players. Edit the human player names, then select **Let's play**. The first selected player starts. Pass the device to the next player when a turn ends.

The game enters full screen when it starts, if the browser supports it. On an iPad, use Safari's **Share → Add to Home Screen**, then open the game from the Home Screen.

The game always uses a landscape layout on touch devices. If you turn the device to portrait, the layout stays in the same position on the device.

The game prevents pinch and double-tap zoom. In landscape mode on a screen at least 701 pixels wide and 600 pixels high, the game board stays in view without page scrolling. The setup and past winners screen can still scroll.

Dice rolls (`sounds/dice-rolling.mp3`), busts (`sounds/smash.mp3`), column wins (`sounds/yay.mp3`), and game wins (`sounds/yay-victory.mp3`) make sounds. If a recording cannot load, a fallback sound plays instead. Use the **Sound on/off** button at the top to control them. Check the device's volume and silent mode if you cannot hear them.
On a bust, the smash sound plays immediately instead of the dice sound.

Set the computer player's **Skill** slider on the setup screen. The browser saves the slider position for the next game. There are five levels:

- **Beginner** stops after three spaces or at the top of a column.
- **Easy** and **Medium** calculate the chance of a bust. They roll for longer on good columns, such as 6, 7, and 8, but they are careful.
- **Hard** and **Expert** also compare the players' positions. They take more risk when they are behind and less risk when they are ahead. Expert is the least careful.

Names, the computer skill, and winner history are saved in the browser on that device when a game starts or ends. They are not shared between devices or browsers. Clearing browser data can remove them. A shared URL opens a separate pass-and-play game on each device; it does not connect players online.

The browser may ask for confirmation before you refresh or leave during a game. This warning depends on the browser and may not appear in all cases. The current game is not saved and cannot be restored after a refresh.

Roll four dice and choose one of the displayed pairings. Each sum advances a runner. You can use at most three columns in a turn. Stop to save progress; a bust loses all progress from that turn. Stop after reaching a column's top to claim it. The first player to claim three columns wins. Select **How to play** in the app for the rules.

Black circles show the current turn's runners; coloured circles show saved progress.
Coloured circles on the current player's card show the turn tokens still available.

When a player claims a third column, the game shows a winner banner and a confetti celebration.

## Run and test locally

You need Node.js 18 or later. Install the dependencies before starting the game:

```sh
npm ci
npm start
```

Open <http://localhost:8000>. To test on an iPad, connect it to the same network and open `http://<your-computer-local-IP>:8000`. The development server listens on the local network; use it only on a trusted network. Press Ctrl+C to stop it. Set `PORT` to use a different port.

```sh
npm test
npm run build
```

The test command runs the game-rule tests. The build command copies the app files, sounds, and the `canvas-confetti` library into `dist/`.

## Deploy

Each push to `main` runs the GitHub Actions workflow, which builds `dist/` and deploys it to [GitHub Pages](https://alpo22.github.io/cant-stop/). Check the repository's **Actions** tab for deployment status.

Each workflow attempt uses its own Pages artifact name so that a retry does not conflict with artifacts from earlier attempts.

You can also upload the contents of `dist/` to another static host. The app uses relative paths and needs no back end. Browser storage may not work in some private-browsing or restricted-storage settings; the app reports storage errors and still allows play.
