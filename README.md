# Big Orange Heads

A party game for one shared screen and **3–8 phones on the same Wi-Fi**. Everyone competes in a Genie showdown to decide the first Genie. Everyone else works together until it’s time to decide who becomes the next Genie.

**Only the current Genie can win.** When every human has an orange head, the Genie wins immediately. Humans at zero IQ get a head the next time they make a wish.

## Play online

Open [Big Orange Heads](https://stuffbyalex.net/big-orange-heads/) on the shared screen. Have 3–8 players scan the QR code or open the copied join link on their phones. Enter a name, allow motion and pick an available mask. Each seat reserves its own mask until you switch designs or the host removes the seat. Tap **Tap to wave** to identify yourself on the shared screen. Your phone previews your choice. The shared lobby Genie always wears Stephane. Once everyone is connected and has picked a mask, the host or the first player to join can press **Start game**. Keep the shared screen open. Refreshing it ends the room.

During play, only the current Genie wears a mask. When the role changes hands, the new Genie wears their own choice. Drama reacts to round results during play.

The shared screen plays music in the lobby. If your browser blocks autoplay, click anywhere in the lobby to start it. Use the speaker button beside **Connections** to mute or unmute the music. The browser remembers your choice. Music pauses when you switch tabs and stops when the game starts.

Use the same Wi-Fi for the fastest controls. The website uses Firebase for pairing and as a fallback if direct WebRTC fails. Everyone needs internet access. For single-player, choose **Play demo** or open [the solo demo](https://stuffbyalex.net/big-orange-heads/?demo).

## Solo demo

You can ask a coding agent working in this checkout to “Launch the solo demo and leave it ready for me” or “Start Bumper Balls 64 as the Genie so I can aim a metal ball.”

With the server running, click **Play demo** in the lobby or open `/?demo` on the host. The demo opens separately and leaves the original room running. It defaults to four temporary players and never stores credentials or joins a multiplayer room.

1. Choose Grant, Peaches, Olive or Pip under **Play as** before each round. The Genie is marked in the list. Bots take the other seats, play the games and make their own selections.
2. At Ready, open **Genie mask** and pick one of eight portraits for the current Genie. Hover over a portrait or focus it with the keyboard to preview the mask. You can try several masks without changing seats or resetting the round.
3. Press **I’m ready** on the built-in controller. Use clicks or drags for touch controls. In Playing the Ponies, humans back a winner and the Genie predicts last place.
4. Open **New demo** to switch games. Choose **Full reign** or open `/?demo=reign` to compete for the first Genie spot.

| Start here | What to try |
| --- | --- |
| `/?demo` | Ride Epona and predict last place in Playing the Ponies. |
| `/?demo=head` | Choose any wish as Grant and tap **Take this wish** to see the Big Orange Head transformation. |
| `/?demo=midgame` | Start round four as Grant with a head. Pick a horse, fire two Nitro Boosts and throw two peels at unfinished horses. Switch to Pip to try the Genie’s shockwave. |
| `/?demo=chess` | Defend the white king or switch to a human and attack with Black’s pawns and rooks. |
| `/?demo=omega` | Aim an Omega Genie attack or dodge waves as a runner. |
| `/?demo=omega-wishes` | Try Omega Genie boss wishes with 100 starting energy. Aim with a drag or hold G and use the arrow keys for Goo Blob. |
| `/?demo=omega-arsenal` | Play as the Genie with [all 46 new wishes](docs/omega-arsenal.md). Choose a Special and drag Cast to aim. |
| `/?demo=omega-runners` | Choose Peaches to try movement, low-ammo and linked reload wishes. |
| `/?demo=penguins` | Play as Peaches in a last-penguin-standing showdown. Switch to Grant to watch from overhead. |
| `/?demo=geen` | Play [Killer Geen Black](spec/big-orange-heads-game.md#killer-geen-black). Fly freely as the Queen and aim your dash with the stick. On the ground, dash in the direction you face. Switch seats to collect berries, jump and throw. On a keyboard, use WASD or arrows to move, Space to dash or jump, and F to throw. |
| `/?demo=geen&builds` | Choose Peaches for Worker Wings and all three flight upgrades. Drag up to fly and tap the right half to throw. Choose Olive for the three kick wishes. Carry a berry and run into a second one. |
| `/?demo=geen&builds&seats=3&twist=grounded` | As Grant, hold Right and tap Space twice in quick succession. The second dash launches a Fireball from the next ledge. |
| `/?demo=geen&seats=8&twist=bombs` | Try the largest map with bombs. Choose 3–8 seats and a twist from `classic`, `pinball`, `heavy`, `bombs`, `overdrive` or `grounded`. |
| `/?demo=geen&twist=grounded` | Run and jump at double speed as the flightless Queen. Press W or ↑ to jump and Space to dash horizontally. |
| `/?demo=temple` | Drop an anvil as the outgoing Genie or switch to a human and roll to dodge. |
| `/?demo=showdown` | Aim a metal ball at the island or steer a human in Bumper Balls 64. |

Close the demo tab to return to your original room. **Lobby** opens a fresh multiplayer room in this tab.

## Play on a local network

1. Download your platform’s ZIP from a successful [Publish Big Orange Heads run](https://github.com/aleburbridge/big-orange-heads/actions/workflows/publish.yml). Extract the full game folder. The packaged Rust server and all assets run locally.
2. Open **Play Big Orange Heads.command** on macOS, **Play Big Orange Heads.cmd** on Windows or **./play.sh** on Linux. Keep the launcher and shared browser tab open.
3. Have each player scan the QR code, enter a name, pick a mask and tap **Tap to wave**. Check that the right seat responds. Once everyone is connected, start from the host or the first phone to join.
4. Let the Genie choose a game and twist, read the objective and tap **I’m ready** on each phone.

The default launcher uses unencrypted HTTP on a trusted private network. For encrypted connections use [trusted HTTPS](docs/network.md). Avoid guest networks that isolate devices.

If a phone drops, play pauses. Reopen its tab or rescan in the same browser to reclaim the seat. Refreshing the shared screen ends the room. A rematch keeps the players and resets all progress.

## How a reign works

The opening showdown randomly selects Penguin’s Arena, Temple Run or Bumper Balls 64. Everyone competes without interference. The winner becomes the first Genie and chooses one game and twist. Each human win costs the Genie one of two hearts. A Genie win costs each human 15 IQ in the first round of the first reign. Add 5 for each previous reign and 5 for each earlier round in the current reign. The Genie’s penalty wishes add to that loss.

After each continuing round, pick a personal wish from three options if you won or five if you lost. Copies stack until the reign ends. At zero IQ a human’s next offer forces a head. A head locks IQ at zero and grants two picks on future offers.

The last heart loss skips Results and wishes and draws another showdown. The outgoing Genie watches Penguin’s Arena and can interfere every eight seconds in Temple Run or Bumper Balls 64. The winning human starts a fresh reign as Genie. See the [game rules](spec/big-orange-heads-game.md).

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

- [Gameplay](spec/big-orange-heads-game.md) covers the four regular games, three showdowns, wishes, modifiers and scoring.
- [Playtest settings](spec/big-orange-heads-options.json) apply to the next game. Rejoining keeps the running game’s original values.
- [Technical specification](spec/big-orange-heads-technical.md) explains game modules, event ordering, restore behavior and the physical playtest checklist.
- [UI design guidebook](studies/ui-design.html) includes the [Forum scoreboard](studies/host.html#forum), [Cloud Palace](studies/host.html#palace), [Wish Book](studies/wish-book.html) and [motion curves](studies/motion.html). Open the HTML files locally to turn the scene, separate its layers and compare motion with still poses.
- [Paper skies](studies/backgrounds.html) compares three procedural 3D backdrops with the original blue print. Use the arrows to change the cut, hide the foreground with **Title**, or drag **Side view** to inspect the layers. Bookmark the address to return to a cut.
- [Collage and animation principles](docs/art.md#collage-and-animation-principles) cover hand-cut edges, print textures and stop-motion expressions. The [source credits](docs/art.md#how-to-trace-a-cut) and [clipping register](spec/clippings.json) trace each piece.

Browser tests use simulated players. Start real-device testing with three people. Record the first laugh, the first deliberate loss and the first lull. Test permission denial, room noise and a mid-game disconnect. Measure touch-to-screen delay separately from network round trips.
