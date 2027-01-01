# Big Orange Heads

A party game for one shared screen and **3–8 phones on the same Wi-Fi**. One player is the Genie. Everyone else works together until it’s time to decide who gets the Genie’s jewel.

**Only the current Genie can win.** When every human has an orange head, the Genie wins immediately. Humans at zero IQ get a head the next time they make a wish. Sometimes the Genie’s best move is to lose on purpose.

## Play online

Open [Big Orange Heads](https://stuffbyalex.net/big-orange-heads/) on the shared screen. Have 3–8 players scan the QR code or open the copied join link on their phones. Enter a name, allow motion and pick an available mask. Each seat reserves its own mask until you switch designs or the host removes the seat. Tap **Tap to wave** to identify yourself on the shared screen. The lobby Genie always wears Bejeweled. Once everyone is connected, the host or the first player to join can press **Start game**. Keep the shared screen open. Refreshing it ends the room.

During play, only the current Genie wears a mask. When the role changes hands, the new Genie wears their own choice. In Punching, human boxers wear the Steeplechase Face on the shared screen and their phones. Drama reacts to round results during play.

The shared screen plays music in the lobby. If your browser blocks autoplay, click anywhere in the lobby to start it. Use the speaker button beside **Connections** to mute or unmute the music. The browser remembers your choice. Music pauses when you switch tabs and stops when the game starts.

Use the same Wi-Fi for the fastest controls. The website uses Firebase for pairing and as a fallback if direct WebRTC fails. Everyone needs internet access. For single-player, choose **Play demo** or open [the solo demo](https://stuffbyalex.net/big-orange-heads/?demo).

## Solo demo

You can ask a coding agent working in this checkout to “Launch the solo demo and leave it ready for me” or “Start Bumper Balls 64 as the Genie so I can play Pachinko.”

With the server running, click **Play demo** in the lobby or open `/?demo` on the host. The demo opens separately and leaves the original room running. It uses four temporary players and never stores credentials or joins a multiplayer room.

1. Choose Grant, Peaches, Olive or Pip under **Play as** before each round. The Genie is marked in the list. Three bots take the other seats, play the games and make their own selections.
2. At Ready, open **Genie mask** and pick one of eight portraits for the current Genie. Hover over a portrait or focus it with the keyboard to preview the mask. You can try several masks without changing seats or resetting the round.
3. Press **I’m ready** on the built-in controller. Use clicks or drags for touch controls. In Horse Race, alternate left and right. Phone Throw needs motion and times out on a desktop without sensors.
4. Use **New demo** to reset the players and choose any of the nine regular games or Bumper Balls 64. The default is Horse Race. Open `/?demo=heart` for Heart Attack. Each set repeats your chosen game, including after a Genie Showdown. A standalone Bumper Balls 64 demo resets to its starting position after the handoff. The demo shortens spins and some timed games.

For a midgame start, open `/?demo=midgame`. Grant has six wishes in the backpack. Pip is the Genie for Horse Race.

Try **Temple Run** at `/?demo=temple`. Grant starts as the Genie and races as Jake. Humans race as cats and see a translucent Jake following the Genie’s path. The Genie sees translucent cats marking the humans. Follow the glowing XP trail. Nearby orbs speed toward you as you approach. Swipe sideways onto narrow bridges and away from growing anvil shadows, up over gaps and lava streams, and down under arrows. Each time the green bar fills, a chime plays and you run 5% faster. A mouse drag works too. For keyboard play, click inside the controller and use the arrow keys. The first runner to reach the fish wins for its side.

Play **Penguin’s Arena** on a smaller Flow of Ice at `/?demo=penguins`. Grant is the giant kororā with a forehead jewel. The fewer humans start the round, the harder their snowballs hit. Choose another seat to team up against him. Turn your phone sideways and tap **I’m ready**. The game fills the available space in your browser. If your browser stays in portrait, hold the top of your phone to the left. Move with the left stick. Hold the right stick to throw snowballs and slide it left or right to turn. On desktop, focus the controller and use WASD to move, the left and right arrows to turn and Space to throw. The crosshair dims while you reload. The Genie throws snowballs four times as wide. Walk under an arrow to collect Big Bomb, Dynamite Fish or Gust of Clownfishes. Hold it through regular throws and tap **Use** to fire it as soon as your reload finishes. Each weapon returns after 10 seconds. Stay on the ice!

Try **Thing-Thing Arena Classic** at `/?demo=thing`. Grant starts as the Genie. Drag the left stick sideways to run and tap **Jump** separately. Hold the right stick in the direction you want to fire. On desktop, click inside the controller, then use A/D to run and W to jump while aiming with the mouse on the right stick. Choose another seat to play a zombie and deal damage by touching the Genie.

Find the yellow keycard and head for the green exit in the lower left. The Genie has 90 seconds. The small map marks your objective with a ring and the Genie with a green square.

Try **Bumper Balls 64** at `/?demo=showdown` or select it under **New demo**. Grant starts as the outgoing Genie with 46 Pachinko balls. Tap the gold strip to drop one ball. A ✦ pocket earns a token. Switch to **Terrorize the Game** and tap the platform to spend one. To play as a human, choose Peaches, Olive or Pip before pressing Ready. Find your ball number during the countdown, then drag anywhere on the controller to steer.

Try **My Nakama** at `/?demo=nakama`. As Grant, choose a partner. Open the backpack after the reveal to check who you picked. Each time that player gains strength, Grant gains one permanent strength. Every second gain costs Grant one IQ.

Close the demo tab to return to your original room. **Lobby** opens a fresh multiplayer room in this tab.

## Play on a local network

1. Download your platform’s ZIP from a successful [Publish Big Orange Heads run](https://github.com/aleburbridge/big-orange-heads/actions/workflows/publish.yml). Extract the full game folder. The packaged Rust server and all assets run locally.
2. Open **Play Big Orange Heads.command** on macOS, **Play Big Orange Heads.cmd** on Windows or **./play.sh** on Linux. Keep the launcher and shared browser tab open.
3. Have each player scan the QR code, enter a name, pick a mask and tap **Tap to wave**. Check that the right seat responds. Once everyone is connected, start from the host or the first phone to join.
4. Read the objective, choose controls and tap **I’m ready** on each phone. Keep hold of your phone even during Phone Throw. Only the on-screen phone flies.

The default launcher uses unencrypted HTTP on a trusted private network. For motion input use [trusted HTTPS](docs/network.md). Phone Throw requires motion. If no lift registers within ten seconds, the attempt scores zero. Punching and Don’t Spill also support touch. Avoid guest networks that isolate devices.

If a phone drops, play pauses. Reopen its tab or rescan in the same browser to reclaim the seat. Refreshing the shared screen ends the room. A rematch keeps the players and resets all progress.

## How a set works

- **Play.** Race horses, share a pawn army, throw a virtual phone, balance a drink, count punches, throw snowballs on an ice floe, chase a fish over lava or escape a zombie ambush. The Genie gets different advantages as the team grows.
- **Wish.** Winners choose in private. Humans pick from three cards each. The Genie picks from five and adds a copy of any repeatable pick to the deck. IQ gives the chance that each character stays readable. At 20 IQ about one in five characters stays visible. A head locks IQ at zero and grants two picks on future offers.
- **Rematch.** Each Genie spins once and keeps that game across sets until the jewel changes hands. Chess and Horse Race are best of three. If another round remains, the losing side chooses a perk while the winners choose wishes. The Genie picks directly or the humans vote and one ballot is drawn at random. The perk lasts one round.
- **Set rewards.** Any human set win gives the team 25 Genieousness. A Genie win earns 3 Humanity.
- **Genie Showdown.** At 100 shared Genieousness, finish the set and its rewards. All humans steer balls on a shrinking platform. Last one standing takes the jewel, loses any orange head and unlocks IQ. The outgoing Genie plays Pachinko with 10 balls plus 3 per Humanity. Keep stat prizes and spend tokens to throw metal balls onto the island. Both meters reset after the showdown.

Use the backpack to inspect your stats and stacked wishes. Pick the same Common, Uncommon or Rare wish again to stack its effect. Each Legendary wish can be claimed once across the entire match. Bets, challenges and a dragon offer can appear between games. Keep an eye on the timer. Required choices fill missing picks at expiry. Bets and dragon purchases need confirmation.

## Build a native server package

Install Node.js 26 with npm and stable Rust with Cargo. See [platform prerequisites and package contents](docs/packaging.md). Run this from the repository root.

```sh
node scripts/package.mjs
```

The command installs missing web dependencies, builds the browser app and Rust binary, smoke-tests the bundle and writes a ZIP under `release/`. On a Mac, append `--universal` to include Apple silicon and Intel. GitHub Actions builds all three platforms on pushes, pull requests and manual runs. Mac builds use an ad hoc signature and are unnotarized. Windows builds are unsigned.

## Develop and test

See [development workflows](docs/development.md) for a local-only demo, hot reload, targeted checks and troubleshooting. Agents working from source should start with the [agent guide](AGENTS.md).

```sh
npm ci
npm run build
npm start
```

Open the host address printed by the server. Rebuild after editing the web client. For the full suite, install the Playwright browser once, then run the checks.

```sh
npx playwright install chromium
npm run check
```

The Rust process uses Axum and Tokio to serve static files, isolate rooms and negotiate a private WebRTC connection for each seat. If negotiation fails, it relays messages over local WebSockets. The shared browser runs the TypeScript match. Phones supply inputs and local sensor results. This local build runs independently of Firebase.

- [Gameplay](spec/big-orange-heads-game.md) covers the nine regular games, Bumper Balls 64, ten active wishes, modifiers and scoring.
- [Playtest settings](spec/big-orange-heads-options.json) apply to the next game. Rejoining keeps the running game’s original values.
- [Technical specification](spec/big-orange-heads-technical.md) explains game modules, event ordering, restore behavior and the physical playtest checklist.
- [UI design guidebook](docs/ui-design.html) includes the [Forum scoreboard](docs/host.html#forum), [Cloud Palace](docs/host.html#palace), [Wish Book](docs/wish-book.html) and [motion curves](docs/motion.html). Open the HTML files locally to turn the scene, separate its layers and compare motion with still poses.
- [Paper skies](docs/backgrounds.html) compares three procedural 3D backdrops with the original blue print. Use the arrows to change the cut, hide the foreground with **Title**, or drag **Side view** to inspect the layers. Bookmark the address to return to a cut.
- [Collage and animation principles](docs/art.md#collage-and-animation-principles) cover hand-cut edges, print textures and stop-motion expressions. The [source credits](docs/art.md#how-to-trace-a-cut) and [clipping register](docs/clippings.json) trace each piece.

Browser tests use simulated players. Start real-device testing with three people. Record the first laugh, the first deliberate loss and the first lull. Test permission denial, room noise and a mid-game disconnect. Measure touch-to-screen delay separately from network round trips.
