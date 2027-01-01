# Big Orange Heads technical specification

Big Orange Heads is a local party game for 3–8 players. One Genie faces a team of 2–7 humans. Everyone watches the same screen and plays from a phone.

**Only the current Genie can win. Victory is immediate when every current human has a big orange head.** The wheel selects one game per Genie tenure. Set wins advance the winning side’s meter once per set.

**Devices.** The shared screen and 3–8 phones run websites. The host browser coordinates play and renders the shared screen. Each phone runs its own controller and can compute its player’s results locally. Bundle all assets for local play. Prefer a direct connection on the same Wi-Fi. The Rust server serves the game and pairs browsers. The host browser owns the match.

## Solo demo

The [solo demo](../README.md#solo-demo) at `/?demo` runs one host session and an embedded controller in the same tab. The four seats are temporary. The player can change seats at Ready while three bots submit ordinary game inputs and required choices. The demo creates no network room and stores no phone identity. Joining a real room through `/join/<room>` still opens a phone controller.

The `/?demo=showdown` preset uses a validated `showdownReady` checkpoint with 100 Genieousness and 12 Humanity. After the handoff the standalone demo reloads that preset. For regular games, the demo supplies a single game to the session so every spin repeats Playing the Ponies or the game selected through **New demo**. It caps the wheel spin at 6 seconds, Async Chess at a base of 25 seconds, Don’t Spill at 20 seconds and Punching at 10 seconds. These caps apply only to the demo’s in-memory settings. Scoring, wishes and subsequent spins use the shared match logic.

The `/?demo=temple` preset selects Temple Run with Grant as the Genie. The normal course length and speed apply. Bots steer, roll and jump from the same snapshots as the selected player. Each deliberately misses one jump and three rolls. A typical bot reaches the fish in about 40–41 seconds of running plus the entrance.

## Technology stack

| Area | Choice | Responsibility |
| --- | --- | --- |
| Browser applications | TypeScript and Vite | Build the host and phone views. Share types for the small framework interfaces and keep each game’s message types with that game. |
| Interface | React | Render the lobby, scoreboard, choices and controller screens. Mount each game in its own area and clean up on exit. |
| Minigame rendering | HTML or Canvas 2D | Each game chooses. For continuous motion, draw with `requestAnimationFrame` and handle input directly without requiring a React render per sample or frame. |
| Gameplay connections | Native WebRTC data channels | Connect each phone to the host with one peer connection. No phone-to-phone connections are needed. |
| Server | Rust with Axum and Tokio | Serve the built app and options, isolate rooms, broker WebRTC over WebSockets and provide a local fallback route. |
| Session state | Plain TypeScript objects and a small free-text event bus | Keep shared game state in host memory. Phones keep their own local state. No database or separate state management library. |
| Tests | Vitest and `cargo test` | Use Vitest for browser game rules, wishes, message handling and lifecycle behavior. Use `cargo test` for lobby isolation, signaling message routing and reconnection. Use real phones for permissions, hardware and latency tests. |

Use trusted HTTPS for motion. Request access on Join and verify live readings separately. Keep listening through stationary periods. Offer touch for Punching and Don’t Spill. Let Phone Throw time out if motion is unavailable. Test Chrome on desktop and Android, then Safari on iPhone. Preserve progress if a player changes input modes.

**Scope.** The multiplayer baseline includes five enabled games, one showdown and ten active wishes. The gameplay spec gives the round order and outcomes. The values below are playtest defaults. The mixed-type Genie studies guide presentation only. Their staged opponents, scores and accelerated timelines must never enter live play.

## Framework scope

**Design for understanding at two levels.** At the application level, a reader should be able to trace a round through the responsibilities and promises of each module. Inside a module, its author should be free to change how it fulfills those promises without requiring callers to change.

For example, a minigame reports a winner through `finish`. The session accepts at most one result per round. A game can change how it computes the winner locally. Changing when the session accepts a result or runs the associated scoring effects changes the contract for every game, even if the function signature stays the same.

**Review state changes as carefully as interface changes.** Before adding a field or changing what it means, identify which future decision depends on it. Keep one source of truth in the module that owns the decision. For example, My Nakama needs to remember the chosen partner’s ID across rounds. The partner’s current name can be read from the roster. Check that live and restored play still agree.

**Keep incidental behavior simple and fair.** When the rules leave the order of nearly simultaneous effects open, use the simplest consistent order that preserves the intended outcomes. Players may learn how that order works. Add special handling only when the order breaks a gameplay guarantee or creates an unfair advantage, such as routinely awarding a contested reward to whoever joined first.

**Keep the framework small.** A minigame owns its rules, shared screen and phone controller. A wish owns its trigger, conditions, counters and reward. Keep similar code in two games if sharing it would force either game to adopt the other’s mechanics.

For example, Async Chess sends a move from a phone and checks the player’s three-second timer. Playing the Ponies sends a horse number and checks the player’s options. Both need a player identity, a way to exchange messages and a way to finish a round. Chess tracks a board and cooldowns. Playing the Ponies tracks picks and stride times.

| Owner | Responsibility |
| --- | --- |
| Shared framework | Identify connections, route private messages, coordinate readiness and pause, start and stop controllers, deliver free-text events and accept one result per round. |
| Big Orange Heads rules | Run the lobby, roster, stats, roles, win checks, sets, wheel, offers and votes. Keep these rules in the game application. |
| Each minigame | Decide which work runs on the phone or host. Own the controls, visuals, simulation, scoring, IQ change, Genie balance, stat effects and modifier choices. |
| Each wish | Listen for events, decide whether they count, maintain any private progress and apply its own reward. |
| Each popup or modifier | Own its behavior, timing and any UI it needs. A popup can appear only outside minigames. |

Do not build a universal controller layout, input vocabulary, physics engine, cooldown service, stat formula system or configurable trigger language. An ordinary function is enough for a new mechanic. Add a shared helper only when an existing need is genuinely common. A new game or wish should usually change only its own code, settings and catalog entry.

### Match checkpoints

Every settled phase between minigames can be a starting point. The host constructs a [GameState](../src/gameState.ts) with `createGame` or takes one with `session.checkpoint()`. In both cases `new Session(state, runtime)` rebuilds the match and the first `start()` initializes controllers and activates the pausable match clock. Further starts have no effect. Deliver inputs, connections and ticks only after start and before disposal. See [starting and resuming a match](../docs/development.md#starting-and-resuming-a-match).

| State owner | What must survive restoration |
| --- | --- |
| Session and match clock | Elapsed time and disconnected seats |
| Match progression | Roster, settings, roles, set and round numbers, scores, shared Genieousness, Humanity and previous outcome |
| Wheel, Ready and choices | Selected game, modifier ID and side, readiness, offered options, drafts, locks and deadlines. Keep the result summary during the wish offer, reveal rows during partner choice and reveal, and the outgoing Genie ID during handoff. |
| Wishes | Draw and discard order, human hands and whole-hand head replacements, ordered Genie design IDs, slot masks, activation order and per-wish progress. Rebuild card details from the catalog without rerolling or rechecking current IQ. |
| Bonuses | Popup progress, cooldowns, dragon queue, notices and unsettled wagers |

Keep each module’s data serializable and restore its runtime behavior inside the same module. Each module copies mutable data on restoration. The original checkpoint must survive subsequent play and disposal unchanged. Resolve player IDs against the restored roster. Use deadlines on the pausable match clock. Reuse decisions already made and draw future random values from the supplied runtime. Restoring a match must never repeat an acquisition, payment or event.

The checkpoint belongs to the host. The shared display reads `session.view()` and a phone receives a filtered snapshot for one seat. Both views contain detached data. Each new session generates a fresh routing ID, even after a page reload, so delayed inputs from the previous session cannot apply. A live minigame owns its simulation and releases it after submitting its result. Checkpointing during play or a partially settled transition is unsupported.

Validate relationships such as inventory and activation counts, hand ownership and unique card IDs before startup. Use the same [phase construction](../src/phases.ts) for live play and restoration. The [progression module](../src/progression.ts) controls scoring and transitions. Live play and checkpoint validation share [rules](../src/progressionRules.ts) for scores, sides, eligibility and victory. Derive the target from the selected game. The final score survives any showdown and handoff, then resets before the next spin. Victory requires an orange head on every human. The session exposes `start`, `tick`, `input`, `connections`, `view`, `checkpoint` and `dispose`.

The [demo](../src/demo/) is a client of these interfaces. It constructs ordinary initial states, supplies a local transport and sends controller messages. The application entry point owns the route and lobby link. The match and minigames have no demo-specific inputs, branches or bot strategies.

### What the phone can decide

**Trust the phone for player-local results when that improves responsiveness or keeps the code simpler.** A controller can handle input, update its display immediately and report a completed action or score. The host can accept that result directly. Keep a single implementation of each calculation. Cheating prevention is outside the initial scope.

* **Punching.** Each phone detects and counts punches locally. Show the count immediately and send cumulative progress for the shared screen. Send the final total reliably. The host’s punching code compares the side averages once, without replaying motion samples.
* **Async Chess.** Give immediate local feedback when a square is tapped. The host owns the shared board and resolves conflicting moves because several phones can change the same position.
* **Popups.** The host accepts responses only for the active offer and settles each reward once.

The host owns the shared outcome, including round completion, set score, wish ownership and victory. Keep checks for the correct player, active round or prompt, usable message shape and duplicate submissions. Each feature decides which local state it needs to restore on reconnect. No general score verification or state replication system is needed.

## Playtest options

**Edit [the options file](big-orange-heads-options.json) to tune the game.** Keep the file alongside the two specifications. The JSON file is the source of numeric defaults. Numbers in the examples describe the initial playtest. Gameplay rules such as victory, who gets to vote and how punching scores are compared stay in the feature that owns them.

### How to use the file

1. The host reads the file when a new game starts. Use that snapshot for all players, sets and reconnects until the game ends. Apply edits to the next game.
2. Pass only the relevant values to each feature. A wish can capture its own options when the catalog is built. A minigame can send its phone controls their timing or sensor settings through `round.send`. Keep the existing game and wish function signatures.
3. Derive displayed reward amounts, countdowns and thresholds from the same values used for scoring. Keep private offers and random outcomes on the host until needed.
4. Each feature checks its own settings before play and reports errors by exact key. For example, punching checks that its reset threshold is below its peak threshold. The wheel checks that at least one minigame is available. The host parses the file and reports errors without maintaining a schema for individual mechanics.

Each feature chooses its own option names and structure. Two games may use the same keys today and change independently later. Use explicit units for time and percentages. A value of 5 in a percentage field means 5%.

| Change | Edit these keys |
| --- | --- |
| Starting stats for all players | `startingStats` |
| Wish readability | `iq.wingdingsPercentByIQ` |
| Games excluded from the wheel and demo picker | `wheel.disabled` lists minigame IDs. An empty list enables the full catalog. |
| IQ changes and spin time | `minigames.<id>` for each game’s IQ settings and `wheel.spinSeconds` |
| Choice timeout | `choices.timeoutSeconds` |
| Dragon | `balance.dragonPriceGold`, `balance.dragonStrengthBonus` |
| Draws and card rewards | `deck`, `wishes.<id>` |
| Minigame tuning | `minigames.<id>` for the settings that specific game uses, such as punch detection thresholds or Playing the Ponies track length |
| Popup frequency and luck | `popups` |
| Challenge rewards and wagers | `popups.<id>` for each challenge, including `popups.betNow` |
| Latency targets for playtests | `testing` |

**Versioning.** Read the packaged JSON at game start, including after rematch. Validate finite amounts, positive durations, integer counts, consistent detector thresholds, nonempty draw pools and a legal payment range before seating players in a match. Show a recoverable host error for bad settings. A reconnect always receives the in-progress snapshot.

### Wingdings probability

Roll independently for each non-space character of each title and description at offer time. The chance of substitution is 100% minus IQ, clamped to 0–100%. Validate the linear curve in `iq.wingdingsPercentByIQ`. Luck has no effect. Store the substitution pattern per slot across redraws, reconnects, checkpoints and second picks. Any substitution qualifies for Fluent in Wingdings.

**At 0 IQ, every ordinary wish appears in Wingdings.** The Genie and humans who already have a head keep the original card effects. The Genie can still gain IQ. For humans without a head, the “BIG ORANGE HEAD!!!” replacement takes precedence over the readability rule and replaces both the text and effect.

## Implementation interfaces

The [runtime types](../src/types.ts) connect the host and phone. React supplies the containers. Games can mount React controls or work directly with the DOM.

### Shared values

```ts
type PlayerId = string
type Side = "genie" | "humans"
type Stat = "iq" | "strength" | "piousness"
          | "love" | "respect" | "luck" | "gold"

type PlayerData = {
  readonly id: PlayerId
  name: string
  readonly mask?: Mask
  stats: Record<Stat, number>
  hasOrangeHead: boolean
  wishIds: string[]
}

type PlayerState = PlayerData & { readonly checkpoint?: never }
type Player = PlayerData & { checkpoint(): PlayerState }
type Emit = (name: string, data?: unknown) => void
type On = <T = unknown>(name: string, listener: (data: T) => void) => () => void
```

The lobby assigns an available [mask](../src/genie/selection.ts) to each seat. Disable reserved designs on other phones and reject conflicting selections on the host. A reconnect keeps the reservation. Changing masks or removing a seat releases its old design. The lobby Genie stays Bejeweled, including during waves. At game start, save the choice on the player. Derive `genieMask` from the current Genie for both host and phone views. Keep saved preferences in checkpoints. Expose a mask on the shared and minigame rosters only for the player whose ID matches the current Genie. Use the role ID to choose character art. Older checkpoints without a mask use Bejeweled for the Genie. In Punching, only the active Genie’s lane, badge and controller use the selected mask. Human lanes and controllers keep their human artwork across reconnects and handoffs.

A player retains the same identity across rounds and roles. The host keeps the live player records. Each entry in `wishIds` represents one accepted copy. The Big Orange Heads player record keeps IQ and gold at or above zero and locks IQ at zero for humans with heads. IQ may exceed 100. Each mechanic decides its own limits for other stats and checks the cost before a purchase.

### Minigame and phone controller

Each game checks its settings in `validate`. During play the [host session](../src/session.ts) calls `start` and each [phone session](../src/phoneSession.ts) calls `controller`. A game can list perks in `modifierOptions`. It defines its own JSON messages. Delivery defaults to `reliable`.

```ts
type Delivery = "reliable" | "fast"
type RoundPlayer = Readonly<Pick<PlayerState, "id" | "name" | "mask" | "hasOrangeHead">> & {
  readonly stats: Readonly<PlayerState["stats"]>
}
type RoundEffect = (adjust: (id: PlayerId, stat: Stat, delta: number) => void) => void

type Round = {
  screen: HTMLElement
  roundNumber: number
  players: readonly RoundPlayer[]
  genieId: PlayerId
  modifier?: { id: string, side: Side }
  send: (to: PlayerId, message: unknown, delivery?: Delivery) => void
  emit: Emit
  finish: (winner: Side, onAccepted?: RoundEffect) => void
  options: Options
  random: () => number
  result?: (summary: string) => void
  now: () => number
}

type Phone = {
  root: HTMLElement
  playerId: PlayerId
  send: (message: unknown, delivery?: Delivery) => void
  options: Options
  now: () => number
}

type Game = {
  bestOf?: 1 | 3 | 5
  title: string
  instructions: string
  phoneReady?: { landscape?: boolean, genie?: string, humans?: string }
  wheelLabel?: string
  readyCue?: (options: Options) => string | undefined
  validate: (options: Options) => void
  modifierOptions?: (side: Side) => readonly { id: string, label: string }[]
  start(round: Round): {
    input?: (from: PlayerId, message: unknown) => void
    reconnect?: (playerId: PlayerId) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
  controller(phone: Phone): {
    ready?: Promise<void>
    receive?: (message: unknown) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
}
```

**Ready screens.** Use `instructions` on both displays by default. A game can set `phoneReady.genie` or `phoneReady.humans` for different controls and `phoneReady.landscape` for a rotation hint in portrait. The TV uses `readyCue(options)` for a short settings-dependent hint. The wheel uses the title unless the game supplies a shorter `wheelLabel`.

**Ready and start.** Mount `game.controller(phone)` once on each phone. A controller is ready when it returns, or when its optional `ready` promise resolves after setup such as a permission prompt. At Ready, setup enables the player’s button. Once everyone confirms, the host calls `game.start(round)` and holds gameplay through the countdown. The [round panel](../src/RoundPanel.tsx) shows the active Genie’s hand on the host and phones. Use the session count for both the raised fingers and the screen-reader text. Between consecutive counts, show a closed fist for 150 ms while turning the wrist 9°. Snap to the new pose and turn back over the next 150 ms. Keep the fist out of the spoken count. On reconnect, a skipped beat or reduced motion, show the current number immediately. Only the host plays the beeps. On a live reconnect the replacement controller reports readiness automatically so the host can resend its private frame. Ignore input, late setup results and failures from retired controllers, even within the same round. Never wait for a message from `start` to resolve `ready`.

**Genie balance.** Each minigame uses `round.players` and `round.genieId` to decide how its cheats work against two to seven humans in a 3–8 player room. It also decides whether and how strength helps a player. The framework supplies the roster and raw stats. It never calculates an advantage or adjusts the result. If a game needs a tuning value, give it a name specific to that mechanic under `minigames.<id>` in the options file. Other games need no matching field.

**Routing.** Bind each connection to a player and each controller instance to a round. Use a fresh round ID even for back-to-back rounds of the same game. Keep that routing information outside the game’s payload. Deliver initial updates once the controller has mounted. Use the existing connection for choices and popups. Route replies to the originating prompt so a late answer cannot become a move.

**Input.** Route `phone.send(message)` to `input(from, message)` for that round. Use the player ID bound to the connection. The game may accept an action, a state update or a final result from the phone. Only the host-side implementation calls `finish` and publishes shared events, so a result is settled once.

**Output.** The host game draws into `round.screen`. Calling `round.send(id, message)` delivers a private update to that phone’s `receive`. The controller owns everything inside `phone.root`, including buttons, board layout, touch gestures and sensor handling. A game can send role-specific setup, a single value or its own view of the board.

**Host layout.** The current minigame or Showdown fills the viewport. Keep player stats, set scores and progress meters off the field. Moving to the top edge, tabbing into a control or pausing reveals the host toolbar over the game without resizing it. At Ready and during wish, partner and perk selection, show player stats along the bottom of the shared screen. During wish and partner selection, include the just-won point on the board and announce a deciding set win in the result tag. Record the point after the reveal. Keep individual choices on phones until the reveal.

**Team emblems.** The result and return cues carry the winning side for minigames. Both screens use a smiling hash brown for a human team win and a gem for the Genie. A Showdown names the individual winner and keeps the gem without a team side. Repeat the hash brown on the human round or set result tag and beside the Human role on phones.

**Phone layout.** The phone application gives the minigame, popups and between-round choices separate containers. Only the minigame gets `phone.root`. Each feature draws its own controls and cleans up its own listeners. Ending a round clears its controller. Put any lingering popup receipt in the player bar so it cannot move the controls. The backpack shows the owner’s stats and wishes in a scrollable sheet. Use two columns for multiple wishes on wide screens. Show everyone’s stats on the shared screen.

**Starting conditions.** Each game receives its own roster snapshot, settings and modifier. Bonuses can change a player’s live stats while play continues. The game chooses any rewards or penalties and passes them to `finish` as deltas so those live changes survive.

**Finish once.** The session rejects results during the entrance, countdown or a pause. It closes the round on the first valid finish before calling back into the game. Run `onAccepted(adjust)` synchronously once if provided. Only calls to `adjust(playerId, stat, delta)` during that callback affect the live roster. Ignore duplicate or stale finishes, including their callbacks. Immediate victory ends the match here. Otherwise emit `round.ended` once and resolve triggered wishes before dealing offers.

Stop the phone controls when play ends. Keep the host’s final frame through the victory screen, then release the renderer and clear its container after the return flight.

| Example | Phone sends | Host implementation | Phone receives |
| --- | --- | --- | --- |
| Async Chess | `{from: 8, to: 16}` | Validate the move against the current board, side and that player’s timer. Update the shared board. | The new board and that player’s remaining wait. |
| Punching | `{score: 17, final: true}` over the reliable channel | Record one final total for this player. Compare side averages when all totals are in. | The phone already displays its own count. |
| Penguin’s Arena | Movement, heading, throw, sequence and epoch. A separate Use press carries the pickup tick and epoch. | Resolve snowball impacts and falls at 60 Hz. | Give each phone its own viewpoint and reload time. |
| Heart Attack | Move, jump, fire or drag to aim, sequence and epoch | Simulate the fight and settle simultaneous hits. | Send health, ammo or energy and attack feedback. |
| Thing-Thing Arena Classic | Movement, jump, latest jump sequence, aim vector, sequence and epoch | Simulate the shared arena on the match clock. Reject stale controls. | Send each player their own status and the visible target coordinates. |
| Playing the Ponies | `{horse: 3}` | Lock the first legal pick for that seat. Advance the four horses automatically. | Legal choices, then the selected horse, live place and distance. |

The chess coordinates and horse picks are examples local to those two games. Neither format is part of the framework. A new controller can use a completely different format without a transport change.

### Wish

A wish supplies an activation function. Stateful wishes also define their [initial progress and validation](../src/wishes/behavior.ts). Attach it once for each distinct wish a player owns. All copies share that listener’s progress. Build the card’s text and rarity from its options when creating the catalog. In the examples, `options` is the host’s settings snapshot for the current game.

```ts
type Rarity = "common" | "uncommon" | "rare" | "legendary"
type WishProgress = Record<string, unknown>
type Wish<S extends WishProgress = WishProgress> = (owner: Player, on: On, emit: Emit, copies: () => number, progress: S, partner: () => string | undefined) => void
```

Call `card.activate(player, on, emit, copies, progress, getPartnerId)` on first acquisition. The local `copies()` function counts how often that card ID appears in the owner’s `wishIds`. Additional copies share the existing listener and progress object. On restoration, attach each distinct wish once in its original registration order with its saved progress. Each wish decides how its effect stacks and advances its own counters.

Wishes, bonuses and accepted round effects use [adjustStat](../src/players.ts) for rewards. The player record enforces the IQ lock. The helper emits a gain event only for the amount actually gained. Keep any temporary effect and its expiry in the code that grants it.

```ts
const leftmostWish: Wish = (owner, on, emit, copies) => {
  on<{ playerId: PlayerId, slot: number }>("wish.chosen", pick => {
    if (pick.playerId !== owner.id || pick.slot !== 0) return
    adjustStat(owner, emit, "iq", options.wishes.leftmostWish.iq * copies())
  })
}

const thoughtsAndPrayers: Wish<{ losses: number }> = (owner, on, emit, copies, progress) => {
  const card = options.wishes.thoughtsAndPrayers
  on<{ losers: PlayerId[] }>("round.ended", round => {
    if (!round.losers.includes(owner.id)) return
    progress.losses++
    if (progress.losses < card.lossesRequired) return
    progress.losses = 0
    adjustStat(owner, emit, "piousness", card.piousness * copies())
  })
}
```

After two losses, a second copy keeps the count at two. The next loss grants 200 piousness. A wish can subscribe to a fact emitted by another wish. The IQ lock suppresses a gain and therefore suppresses the gain event. Never reinstall wishes merely because a round ended or a phone reconnected.

### Free-text events

Keep one in-memory event bus per game session. Its entire public interface is `on(name, listener)` and `emit(name, data)`. The name is an ordinary case-sensitive string. Use exact matches. Adding a name requires no registration, central enum, schema file or switch statement.

* The code that knows an action succeeded emits the event once. For example, a scoring routine can call `emit("round.ended", { winners, losers })` after accepting the result. A game reports its own facts with `round.emit(name, data)`. The session prefixes the name with `minigame.` so games can share a trigger without emitting framework events such as `round.ended` or `wish.progress`. Each wish still needs a trigger that works across several minigames.
* Use a consistent order. The host delivers events in first-in, first-out order and calls listeners in registration order. Finish the current event before handling events raised by its listeners. A name with no listeners is harmless. The producer and its listeners agree on the payload. The generic type in the examples documents that agreement locally.
* Treat selected cards as an unordered set of distinct offer slots. Never ask the player to rank them or use tap order as a rule. Once all wishes are locked, shuffle the sorted recipient IDs with the match random source. Resolve each player's cards in slot order, stopping immediately on victory. Joining or confirming earlier gives no priority. Keep the public reveal in roster order. Resolve each accepted card and its chain of effects once. During development, stop a runaway event chain and report the recent event names and listeners. Keep this diagnostic out of gameplay rules.
* Calling `on` returns an unsubscribe function. The session supplies each wish with an `on` function that retains its unsubscribe callbacks. At game end, release all subscriptions and discard the bus. Round cleanup leaves persistent wishes intact.
* Keep controller traffic separate from events. For example, `phone.send("round.ended")` is input for the active game. It cannot end the round or pay out a wish.

### How the playtest wishes connect

These names and payloads are working examples for the [current wishes](../src/wishes/catalog.ts). Keep each emission beside the action it describes. The table is a reference for authors. The bus accepts any string, including names absent from this table.

| Producer and event | Useful data | Listeners |
| --- | --- | --- |
| Wish selection emits `wish.chosen` | `playerId`, resolved `wishId`, zero-based displayed `slot`, `optionCount`, `wingdings` | Leftmost Wish, Middle Management, I’ll Have What They’re Having, Fluent in Wingdings |
| Head change emits `head.gained` | `playerId` | Freshly Squeezed |
| Role change emits `genie.changed` | `previousId`, `nextId` | Severance Pay |
| Round result emits `round.ended` | `winners` and `losers` as player IDs recorded at finish | The Comeback Kid, Thoughts and Prayers |
| Modifier draw emits `modifier.drawn` | `selectedId` and `votesByPlayer` | I Voted for the Other One |
| Set scoring emits `set.scored` | Updated `genieWins` and `humanWins` | Score observers |
| Set completion emits `set.ended` | Final scores and losing player IDs | Set observers |
| Meter wish emits `wish.progress` | `playerId` and copy count | Progression credits the current side |
| Positive strength gain emits `strength.gained` | `playerId`, actual `gain` | My Nakama |

Unless immediate victory has ended play, use the accepted result’s player IDs when rewarding a win or loss. A later change of Genie must not rewrite who won that round. Resolve any rematch ballot alongside the wishes. Emit `set.scored` once per scored round after the reveal. Emit `set.ended` at the selected game’s win target.

### One round from controller to wish

1. A Playing the Ponies controller calls `phone.send({horse: 3})`. The host delivers `input("chris", {horse: 3})` to that round’s game.
2. Playing the Ponies checks that Chris is human and has no earlier pick. It locks #3 for Chris and sends back a private race card. The host runs the race automatically once picks close.
3. Suppose Chris’s horse is the first picked horse to cross the line. Playing the Ponies calls `round.finish("humans", penalty(round, settings))` to award the win and apply IQ loss.
4. The host accepts the result, runs that function once and emits `round.ended`. If Chris won after losing the preceding race, two active copies of The Comeback Kid grant a total of 4 strength.
5. The round’s controls and timers end. Chris’s wishes remain subscribed through wish selection, any rematch vote and the next round.

### Adding content

1. **New minigame.** Follow the [implementation guide](../docs/minigames.md). Add a game entry with its own host and phone functions. Keep its art, state, rules, controls, score conversion and cleanup together. Register its key in the catalog and settings.
2. **New wish.** Add the card text, rarity and one function. Subscribe to an existing fact or emit a new fact at its source. Test it across several games. The shared transport and round code should rarely change.
3. **New popup or modifier.** Write the specific prompt or rule where it runs. Reuse phone delivery and event subscriptions only as needed. Do not require every content type to implement the minigame interface.

## Game flow

### Setup and the wheel

Initialize everyone from `startingStats`, then pick the first Genie at random. Everyone starts with 100 IQ, 100 gold, 1 strength and 1 luck. Piousness, love and respect start at 0. The match owns two meters, shared Genieousness and Humanity. Both start at 0.

Spin at match start and after each Genie handoff. Reset scores between sets and go straight to Ready with the same game while the Genie stays. Read the selected game’s `bestOf` (default 3). Use 1 for Phone Throw, Punching, Don’t Spill, Temple Run, Heart Attack, Penguin’s Arena and Thing-Thing Arena Classic. Support 5 for future games. Derive the target as half the length rounded up. Exclude IDs in `wheel.disabled` from both draws and the displayed wheel. Use one equal slice per remaining minigame ID. Choose uniformly and animate the result for `wheel.spinSeconds` (12 seconds by default). Turn the labels with the wheel and place one peg at each slice boundary. Each passing peg deflects the finger and makes one click on the host. Pause the clicks with the match and skip them when motion is reduced or game audio is muted. Slow to a stop with the winning label upright under the finger. With reduced motion, show the settled wheel immediately and keep the same deadline. All enabled games remain eligible next time. Defer changes to the wheel from wishes.

### IQ and round results

Use a one-based `roundNumber` across the whole game, including later sets. Each non-chess game chooses its own IQ penalty. The penalty increases with game progress and scales with how dumb the minigame is. Async Chess grants exactly 1 IQ regardless of round number. A human with a head stays at 0 IQ.

Each minigame supplies its IQ calculation as the optional callback to `round.finish`. Apply it to each participant only after the host accepts the result. The host creates wish offers using the resulting IQ. Only humans at 0 without a head get replacement choices when they win. The Genie may deliberately lose to make that happen.

For this playtest, the eight games that cost IQ each use their own `baseIqLoss` and `iqLossGrowthPercentPerRound`. Start at 3 for liquid, 4 for Temple Run, Heart Attack, Penguin’s Arena and Thing-Thing Arena Classic, 5 for Playing the Ponies, 6 for punching and 7 for the throw. Each starts with 10% growth. For example, punching rounds `6 × (1 + (round.roundNumber − 1) × 0.10)` to the nearest integer, with halves rounded up. That costs 6, 9 and 12 IQ in rounds 1, 6 and 11. Stop at 0. Each game can change its calculation independently. Chess reads only its own `iqGain` for this step. The framework supplies the round number and never calculates IQ changes.

### Minigames and rewards

Each minigame automatically adapts its own Genie cheats to the size of the human team. Record the winning side once and use that result to determine who chooses wishes and who chooses a modifier.

| Minigame winner | Wish choices | Losing side’s choice on a rematch |
| --- | --- | --- |
| Humans | Each human chooses from three wishes drawn from the deck. | The Genie picks a modifier that helps the Genie. |
| Genie | The Genie chooses from five wishes drawn from the eligible catalog. Only repeatable picks enter the deck. | The humans vote on a modifier that helps the team. |

Set the number of picks once when creating the offer. A player who already has a head gets two picks. Everyone else gets one. Acquiring a head affects only future offers. Resolve the winners’ choices before selecting the next game.

When the result leaves a rematch, offer the losing side a ballot alongside the winning side’s wishes, sharing the same deadline. Ask the same game for `modifierOptions(losingSide)`. It supplies its own IDs and labels. The losing Genie picks one directly. For losing humans, draw one option with probability proportional to its votes. Three votes for one option and one for another give them a 75% and 25% chance. Skip the vote and omit the modifier if the game supplies no options. Pass the selected ID and side as `round.modifier` for that game alone. Only that game implements the effect.

Clear the perk after that round. On a set win, award progress and check for a showdown before starting another set. Start play when all controllers are ready. Stop immediately at overall victory, even if a choice or spin is pending.

### Required choices and timeouts

Allow stalling. Keep normal popup opportunities and rewards active while players decide. For the first playtest, give each player `choices.timeoutSeconds` (30 seconds) per required wish offer, partner choice or modifier vote. Use one deadline for the whole offer. Let players revise their picks until confirmation. Track the latest valid draft privately. Confirmation locks the selection. At timeout, keep valid draft picks and fill each missing pick uniformly from the remaining legal options without replacement. Accept each result once, including when a tap races the timeout. Never make an optional purchase or wager on a player’s behalf.

Keep both types of choices private until everyone has confirmed or timed out. Resolve the wishes, draw any modifier, complete partner choices and reveal the wishes together. Trigger effects only on accepted selections. Check victory immediately when a head is acquired and cancel any remaining resolutions on victory.

### Sets and Genieousness

Each new set starts at 0–0.

Award 25 shared Genieousness for a human set win or 3 Humanity for a Genie set win, including one-offs. Each qualifying wish copy pays 5 Genieousness or 1 Humanity based on its owner’s role when it fires. At 100 or more Genieousness finish the set and start the showdown, even on a Genie win. Otherwise keep the Genie and begin a fresh set.

### Genie Showdown

[Session](../src/session.ts) starts [Bumper Balls 64](../src/showdown/) on the host after all players confirm at `showdownReady`. A showdown gets a detached roster, the outgoing Genie ID, Humanity, the shared screen, private send function, randomness and elapsed time. It returns a human winner ID and ordered stat prizes. Keep the ordinary winning-side contract unchanged. The showdown never advances the normal round number, IQ penalty, wishes, modifiers or set score.

The [arena](../src/showdown/arena.ts) owns the shrinking platform, floating joystick steering, mass, impacts and eliminations. Shuffle starting positions and collision order. Resolve a simultaneous final fall uniformly among that step’s finalists only. Only the outgoing Genie can use the [Pachinko board](../src/showdown/board.ts). Its [peg simulation](../src/showdown/pinball.ts) runs at 240 Hz and drains a stuck ball into the pocket below after eight seconds. Give the Genie 10 balls plus 3 per Humanity and use the [eleven pockets](big-orange-heads-game.md#bumper-balls-64). Validate the target before spending a token. Show the landing marker immediately. Throw the metal ball from below the camera to that spot in 0.68 seconds. With reduced motion, show the marker alone until impact. The landing shockwave applies an outward impulse of 1.2 at the center, falling linearly to zero at a distance of 0.68. Divide the impulse by rider mass to get the change in speed along that direction. The ball then rolls with a collision mass of 2.5, relative to 1 for a rider with zero strength.

The [3D arena](../src/showdown/island.ts) projects the same ground positions on the host and controller. Use the public Genie seat to assign riders consistently through eliminations and reconnects. Show each human their ball number on Ready and during the countdown. Show the steering pad before the first touch. Mark the platform edge as it shrinks. Map a Genie tap through the displayed camera to the ground plane. If WebGL 2 or the model is unavailable, use the overhead canvas and its matching input coordinates.

Both activities share the pausable clock. Only the Genie receives the private board. Switching views keeps both simulations running. Use reliable messages for taps and replaceable snapshots for motion. On disconnect freeze both, clear steering and reject old inputs on resume. From Ready through settlement, suspend both timers for random popups (the next check and any remaining cooldown). Preserve their remaining time across checkpoint restore. Dismiss unfinished offers on entry and keep accepted wagers.

Close controls on the last elimination. Expire unused balls and tokens, then settle balls in flight for stats only. Apply each prize to the outgoing Genie once through normal stat events. Settle bets, appoint the winner, remove their head and unlock IQ without changing it. Reset both meters, emit `genie.changed` once and show `handoff`. Allow saves before and after live play. Keep physics, inputs and token balances out of checkpoints.

**Immediate victory takes priority.** Whenever a human gains a head, check whether every current human has one. End play immediately if so, even with outstanding picks, votes or rewards. A past wish never substitutes for a current head.

**End and rematch.** Show the winning Genie on the shared screen. Cancel outstanding game timers and prompts, release listeners, and ignore messages from that game. A rematch reuses the lobby and connections with fresh game state, a new event bus and a fresh random Genie. Returning to the lobby allows roster changes.

## Art direction and assets

**Build a whimsical Genie world in cut paper.** Follow the last mixed-letter Tiger Club studies from the Velvet Fever exploration. Give the action room to breathe. Use one expressive focal character, a clear game objective and restrained secondary motion. Keep the circus influence in the timing of a reveal. The setting belongs to the Genie.

* **Source the illustration.** Cut characters, scenery and decorative lettering from public-domain sources. Record creator, source URL, rights basis and crop or mask. Preserve the print and its colors. Exclude generated illustrations, arbitrary tints, synthetic artwork fills and whole-image backdrops from mockups and the game. Use readable text when a cut is unavailable.
* **Build the physical parts.** Author vector geometry for structure, masks and mechanisms. Compose sourced fragments programmatically and render changing displays such as the five-by-seven lamps. Keep shading and deliberate grayscale local, reversible and documented in [artwork and construction](../docs/art.md#artwork-and-construction). Record the pixel and color for samples such as the [Genie's grin](../docs/art.md#the-cloud-palace-genie).
* **Mix the lettering.** Share the printed alphabets across the whole game. Combine serif, condensed, bold and ornamental cuts within a heading and vary short instructions by word. Choose deterministically so a score update never reshuffles letters. Use stable digits and readable body text. Provide one accessible text label for the assembled phrase. A deliberately scrambled wish must stay scrambled in the accessible label.
* **Animate the cutouts.** Move layered pieces around physical pivots. Keep smoke attached to the lamp spout as it bobs. Let the eye blink, planets orbit and the selected card spring up and settle. Keep hit areas fixed. Respect reduced motion and never wait on a decorative animation to record input.
* **Stage the two screens separately.** On TV, let winged riders race across a clipped meteor chart. Keep the finish line, names and live standings legible from the sofa. At Ready and during choices, show the Forum board and tickets. Remove both and the scenery during gameplay. On a phone, prioritize one thumb action, immediate feedback and a visible deadline. Keep the collection and optional spending clear of play. Test at 320 px wide, 390 × 844, short landscape and 720p TV with eight players.
* **Use the studies as references.** The [guidebook](../docs/ui-design.html#screens) maps each screen to its primary action. The host uses Cloud Palace and the Forum board. The Wish Book is an exploration of controls on paper. Verify motion and stills for the lobby, wheel, all nine regular games, Bumper Balls 64, wishes and finale on both screens.

## Player state and rewards

Keep each player’s stats, wish copies and current head status across rounds. Retain the current role until the completed set’s handoff.

### Wish deck

* **Catalog.** The [wish settings](big-orange-heads-options.json) assign a rarity to each [playtest design](big-orange-heads-game.md#wishes-to-playtest). The defaults include seven Commons, one Uncommon and two Legendaries. Skip the empty Rare tier.
* **Starting deck.** Use 12 Common copies covering every Common design, plus four random non-Common cards. Add extra Common copies when needed. Use `max(startingCommonCopies + randomAdditions, humanOfferSize × humanCount)` total copies. For 3–6, 7 and 8 players this produces 16, 18 and 21 cards respectively.
* **Rarity draws.** Start with one of each Common. Fill extra Common slots from shuffled passes through the Common designs. For each random addition, choose a non-Common tier by relative weight, then a card uniformly within it. Sample Legendaries without replacement and allow separate copies of other rarities. For the Genie’s five options, use the remaining eligible catalog, choose distinct designs for the offer and renormalize weights after a tier runs out. Weights start at 60, 27, 10 and 3 in increasing rarity order. These are catalog draws. Human hands still come from the physical deck.
* **Human offers.** Give each deck copy a unique identity separate from the card definition. Deal three per human without replacement. Keep dealt copies reserved until the offers resolve. A single copy can occupy only one slot. Separate copies of the same wish can appear simultaneously.
* **Discard.** Discard every drawn card except claimed Legendaries. If the draw pile empties mid-deal, shuffle only discarded copies into a fresh draw pile and continue. Never include reserved cards. Acquired effects remain with players after discard.
* **Legendary claims.** The [deck](../src/wishes/deck.ts) records each claimed design and its physical copy ID if present. Retire the physical card from draw or discard and exclude the design from Genie offers, even if there was no physical card. When removal leaves too few cards to deal all human hands, add one random Common to discard. Require enough weighted repeatable designs to offer a full Genie hand after all Legendaries are gone.
* **Genie offers.** Sample five eligible options independently of the human draw pile. For repeatable designs, insert a new physical copy uniformly among the remaining draw pile’s positions, including the top and bottom. Leave held and discarded cards alone. Unselected catalog options do not enter the deck.

### Offers and stats

Keep the identity of an offered wish separate from the text shown on the phone. Associate each selection with the player and offer that produced it, even when multiple options display identical text. Apply a resolved choice only once if a phone repeats its submission.

The [player module](../src/players.ts) defines the seven personal stats and validates their [starting values](big-orange-heads-options.json). Random challenge rewards draw uniformly from currently unlocked stats. While a human has a head, remove IQ from that pool before drawing. Genieousness and Humanity belong to the match.

**Private projection.** Keep undealt cards, other players’ drafts and original scrambled text on the host. Send only the recipient’s visible slots and draft. Convert Wingdings to bundled Unicode symbols before transmission, including on reconnect. Use the same slot order in rows and stacks. The top slot is index 0. Only odd offer sizes have a middle. Reveal confirmed picks together.

| Stat | Defined behavior |
| --- | --- |
| IQ | Affects wish readability. Only humans at 0 without a head get head replacements. A head locks IQ at 0 until becoming Genie. |
| Strength | Gives the player an advantage in every minigame except Playing the Ponies. Each game applies its own benefit. |
| Piousness | Visible for comic effect only. |
| Love | Track the value. Its effect is deferred. |
| Respect | Track the value. Its effect is deferred. |
| Luck | Increases eligible chances, including how frequently that player receives popups outside minigames. Leave the IQ curve, modifier vote shares and dragon eligibility unchanged. |
| Gold | Place bets or buy one dragon per player per game. |

### Resolving wishes

* Apply **BIG ORANGE HEAD!!!** in place of the original card. The original card never activates. Existing wishes remain active.
* Record the resolved card, original displayed slot and Wingdings flag. A two-pick offer requires two distinct slots. Reject a repeated slot, including on retries. Two physical copies of the same wish in different slots are valid. Keep the original positions for Leftmost Wish and Middle Management.
* Resolve `wish.chosen` and its triggered events using the owner’s existing copies before adding the new one. The new copy never triggers from acquiring itself. For example, picking Leftmost Wish on the left with no prior copy gives 0 IQ. Picking a second copy there grants 2 IQ from the first. The next leftmost pick grants 4 IQ, subject to the lock.
* Keep effects and shared counters across rounds, sets and role changes. Wishes can trigger other wishes. The same gain must never be counted twice because a message was retried.
* Remove all copies and their listeners when the game ends. A new game starts with a fresh event bus.

### Partnership wish

[My Nakama](../src/wishes/myNakama.ts) is always Legendary. After wish resolution, use the private `partner` phase to choose another seat before revealing the cards. Restore drafts, remaining time and the selected partner by player ID. Use the normal timeout rule. Preserve the assignment through role changes.

Each positive strength event from that partner grants one permanent strength regardless of amount or expiry. Track the remainder earned through this wish alone and subtract one IQ per two points. Respect the normal IQ floor and head lock. A single owner and a distinct partner rule out cycles. The event bus keeps its ordinary FIFO behavior.

## Minigames

Use the following playtest rules when the earlier implementations differ. Freeze starting advantages for the active round. Let H be the number of humans and S the player’s strength above starting strength, floored at zero. The Genie receives both personal and team-size bonuses except in Penguin’s Arena, which fixes the Genie reload rate across all rosters. Show what changed before play and the deciding result afterward. Each game can supply its own rematch modifier choices and calls `round.finish` once.

**Ties.** Compare the best human to the Genie for Throw and Liquid. Compare unrounded side averages in Punching. An exact tie in these three games draws one of the two sides uniformly, regardless of how many humans tied. Chess uses host acceptance order. Playing the Ponies draws uniformly among tied picked horses.

### Async Chess

White has a full army. All humans can move any black pawn. Start with one row per human and max(8, humans + 4) ranks. Validate each move on the current board in arrival order. Reject stale, illegal and conflicting moves without charging a cooldown. A legal move starts a three-second personal wait. Only the mover waits. A teammate may move that pawn immediately. Use normal movement including double opening pawn steps and diagonal captures. Omit check, castling and en passant. Promote white pawns to queens.

Black wins immediately on reaching the far edge or capturing the white king. White wins if all black pawns are captured or permanently blocked, or the clock expires. Ignore cooldowns when checking for permanent blocks. Start with 60 seconds, subtract 2 per human beyond the first and add 0.5 times the difference between mean human strength and Genie strength in seconds. The clock modifier adds a quarter of the base duration for humans or subtracts it for White. Clamp the adjusted clock to 50–200% of base. The other modifier shortens the beneficiary’s move waits by 25%.

### Virtual throw

Keep hold of the device. The ten-second window opens on Go. Measure upward acceleration from linear and gravity-inclusive readings, with a filtered gravity estimate for raw accelerometers. If only linear acceleration is available, use its magnitude. Capture the strongest sample over 180 ms after crossing 1.8 m/s². Divide by 12 m/s² and clamp power to [0, 1]. Square power and multiply by the adjusted 30 m maximum. Add 0.75% per S and 2% per H for the Genie. Tailwind adds 12 percentage points. Do-over grants a second attempt and keeps the better height. A missing lift scores zero. Reject duplicate attempts.

### Don’t Spill the Liquid

Start full. Over 40 seconds lose 0.5 percentage points of the original volume per second for every degree beyond 8°. Clamp at zero. Add 0.1° per S and 0.3° per H for the Genie. Taller Rim adds 3°. Thick Juice reduces the loss rate by 35%. Calibrate on Go and track the same moving ring with tilt or touch. Keep the same score and elapsed time on mode changes. The host plays [N. Sanity Island](../public/music/dont-spill.mp3) after the countdown, pauses it with the round and fades it out over the final second.

### Playing the Ponies

After the countdown, accept one reliable pick per player. The Genie can only choose #2 Ganondorf’s Horse. Humans can share #1, #3 or #4. Keep each pick private and show the group count on the TV. Start once everyone has picked or at the `choices.timeoutSeconds` deadline (30 seconds by default). Fill missing picks uniformly from each seat’s legal options. Ignore late, repeated or invalid picks. On reconnect, send that seat its choices or locked horse, then its live place and distance.

Run all four horses on the pausable round clock. Each draws a stride duration uniformly from 60% to 140% of `strideMs` (default 100 ms) at the start and every eight strides. Process strides in timestamp order across horses, even when one frame covers several steps. The Genie starts 1% of `trackUnits` per human ahead. Strength has no effect. Apply the side’s modifier once per picked horse. Flying Start adds 12.5 percentage points. Cap the combined lead at 40% and round to whole units. Gallop doubles every sixth step.

After drawing opening paces, roll once for each of the four hurdles for each regular horse, in bib order and then course order. Each draw below 0.5 clears the rail at normal pace. Otherwise, the horse runs at half speed for one second from nose contact. This affects stride timing, splits and the finish. Keep the current pace changes and Gallop bonuses. Each miss plays one bonk. Successful jumps are silent. The regular horses leave their rails intact. The horse flashes on the TV and on each backer’s phone while slowed. Use a steady dimmed sprite with reduced motion. Include the slowdown in updates and reconnects without rerolling.

An unpicked finisher keeps its place but cannot end the race. Stop when a picked horse reaches `trackUnits` (default 320). Draw uniformly among picked horses crossing at the same instant. The finish and split times exclude selection time and follow the leading picked horse.

The TV follows one continuous lap from the stalls to the finish on the same straight. Each horse follows its own lane and faces its direction of travel. Interpolate between strides for display only. Frame the entire field using the horses’ positions on the ground so a jump or lead change never causes a camera cut. With reduced motion, keep the camera on the straight. Each bend has one hurdle. Ganondorf’s Horse smashes through its lane at full pace. The host plays a wooden snap and explosion together at the broken rail. Show a fireball fading into smoke for 0.75 seconds. Use one stationary fading pose with reduced motion. The lower lamps show the winning side and bib. The board lists every horse’s place, name, pick count and distance.

### Temple Run

The [race](../src/arcade/temple/match.ts) starts after a 2.4-second entrance. Draw one seed per round. Every seat builds the same [330-block route](../src/arcade/temple/course.ts). Each of 15 sections has an arrow volley and a two-block jump. Seven jumps cross flowing lava and eight cross open gaps. The opening uses rows 5 and 13. Later sections shift the volley within rows 2–4 and the jump within rows 13–15 relative to the section start. Mirror the XP trail and bridges together. Nine sections narrow to one outside lane on rows 5–9. Some also narrow on rows 17–19. The other five sections after the opening drop an anvil on row 7 or 8 in a lane away from the trail. At 10.5 blocks per second, a jump covers 8.4 blocks and a roll covers 6.825. Faster runners complete these moves over the same distances so even the closest pair of obstacles leaves room for the next swipe.

At the defaults each runner starts at 6 blocks per second, plus 0.065 per human for the Genie. Each orb grants one XP. Level `n` requires `n² + 6n` total XP. Speed is `startingSpeed × (1 + speedPerLevel)ⁿ`, including the Genie’s starting bonus. The setting is a fraction from 0 to 0.05 and defaults to 0.05. Every completed level through level 15 grants the full boost. The phone plays a level-up chime instead of the usual pickup when a new snapshot crosses a threshold in the same connection epoch. Subsequent pickup sounds are quieter for 0.9 seconds. Each orb checks the runner’s lateral distance at its row. Pickup reach is 0.30 lane plus 0.04 lane per S, capped at 0.45 lane. Each snapshot includes the runner’s pickup reach and the last three collected rows. Inside that lateral reach, orbs drift toward the runner over the last 2.6 blocks and accelerate into the current pose. Reduced motion skips the pull. Missed orbs pass behind the runner. Only the host’s row crossing awards XP.

Use the supplied Jake animation clips for the Genie’s entrance, race, recovery and victory. Draw Jake and his trail at half the standard runner scale, with the same jump arc and pickup reach. The respawn marker keeps its full-size portrait. Humans retain the cat and filmed cutaways. The host shows each runner in a separate panel. On human phones, draw one Jake at 60% opacity over the local runner using the Genie’s movement from six ticks ago. This keeps him visible when the larger cat shares his lane. Skip it during the entrance, Genie recovery and finish. The Genie phone receives each human’s current movement and recovery timer and skips the Jake trail. Draw these cats on one layer at 60% opacity so overlapping runners stay translucent. Keep runners behind the camera visible as miniatures in their lanes below the hotbar. Neither overlay affects collisions or pickups.

A hit clears the current move. The runner tumbles and its red tint fades as it gets up. Arrows and anvils stop forward progress for 0.7 seconds. A fall from a bridge, into a gap or into lava takes exactly 120 ticks (two seconds) from impact to restored controls, including the crossing and landing. For a fall, include the impact tick and position in the runner’s snapshots during recovery. Glide the camera to the landing block and drop the runner from above before controls resume. While the runner is off screen, show only a small portrait pointing to the landing lane. Increase its size slightly as the runner approaches and fade it at the visible edge of each screen. Reduced motion holds the red pose on solid ground and skips the marker. A fall returns the runner to solid stone, lining up with any narrow bridge within two rows. For a full-width gap or stream, skip to the far bank without awarding the intervening orbs. Every volley checks for an active roll. Anvils check the nearest lane on crossing regardless of jump or roll. The shadow grows over the last 1.5 seconds of approach. Both hits and misses start a 28-tick debris animation that advances during recovery. The phone and host show the runner’s level above the green XP bar starting at level one. The host shows course progress as a thin bar under each name without a distance counter. The hearts refill during the ending.

Run at 60 fixed steps per second. Accept one reliable `{epoch, seq, swipe}` per gesture. Left or right moves one lane in nine steps, up jumps for 48 steps and down rolls for 39 steps, ending a jump early if necessary. Above 10.5 blocks per second, advance these actions by `speed / 10.5` per step on both host and phone. Recovery and respawn still use real game seconds. Reject duplicate inputs and refresh each seat’s epoch on reconnect and pause changes. Send each phone its own runner, course seed and opposing poses (lane, lateral position, distance, speed, jump and roll). The host compares crossing times within the final step. Break an exact tie between sides with one fair draw. Human teammates who finish together share the winning cutaway. Freeze all runners, show the result for 4.8 seconds, then finish once with the progressive 4 IQ penalty. No rematch follows.

### Penguin’s Arena

Use [Flow of Ice](../assets/penguins/README.md#flow-of-ice) at 80% of its original horizontal scale relative to the penguins. Scale the kororā and its collision radius by 4. Use a body radius of 2.4 for the Genie, 0.6 for humans and snowball radii of 0.76 for the Genie and 0.19 for humans. The larger snowball changes reach without adding force. All three special weapons use a 0.19 projectile radius for both sides. Use one level surface for horizontal shots. Use the same 3D map and shoreline for first-person and overhead views. Retry a failed scene load during the round. Eliminate a penguin the first time its center crosses that shoreline, including when a single hit carries it across an inlet. Snowballs pass over water and through teammates.

The [phone controller](../src/arcade/penguins/phone.ts) fills the available viewport without requesting fullscreen or an orientation lock. Rotate the interface clockwise in a portrait viewport and apply the inverse rotation to stick input. Clear held controls on rotation. The host shows the overhead view and player names. Keep the clock, knockback multiplier and remaining human count in the accessible description only. Hide the header and minimap during play. Keep the two thumbsticks and dim the supplied crosshair during reload.

The [arena simulation](../src/arcade/penguins/match.ts) owns movement, snowballs, reloads and elimination. At 60 Hz, round half the configured reload time to ticks for the Genie and double that count for each human. Genie shots start at 18 units of knockback. For H humans at round start, human shots start at `18 × (90 − 10 × H) / 100` units. Keep this value through falls and reconnects. Multiply this by 1 plus 1% per point of starting Strength and by the time multiplier at impact. Interpolate linearly through (0s, 1×), (15s, 2×), (30s, 3×) and (60s, 11×), then hold. Find the nearest opponent along each segment and apply every hit before checking falls.

Use the three fixed weapon positions from the mission. After movement, the nearest living player within their body radius plus 0.7 units takes the weapon if their slot is empty. Break exact ties uniformly among eligible players. Refill each spot 600 simulation ticks after collection. Send the equipped weapon only to its owner. Keep it across reconnects. Only a reliable Use press matching the current input epoch and pickup tick can queue the weapon for the next available shot. Reset the queue on disconnect. Regular fire preserves the pickup.

Multiply the shooter’s normal knockback by 3 for Big Bomb, 2 for Dynamite Fish and 0.25 per clownfish. Big Bomb hits only the first opponent. Dynamite Fish detonates on the first opponent, pushing that target along the shot direction and other opponents radially with linear falloff to zero at five units. One press fires ten clownfish six ticks apart using the current heading. Keep the slot occupied until the last fish, then start the usual reload. A fall cancels any remaining shots.

Any fall removes that seat’s controls. Losing the Genie awards the round to humans. Losing the last human awards it to the Genie. Check these outcomes before timeout. If both sides fall in the same tick or both survive the deadline, draw once uniformly between sides. Lock play for two seconds of reactions and finish once with the progressive 4 IQ penalty. Clear held input and change control epochs on pause, resume and reconnect.

### Heart Attack

Run the fight on the host at 60 fixed steps per second of unpaused round time. Resolve all damage in a step before checking for a winner. Check Genie defeat first. Keep fractional health and snapshot Strength at the start. Mark each runner hit by a slam so its wave cannot hit that runner twice. Discard held gestures on pause or reconnect and preserve committed shots and waves. The two roles use the same game and settings in a room and in the demo. See [the fight rules](big-orange-heads-game.md#heart-attack).

### Thing-Thing Arena Classic

The `thingThing` game owns the 60 Hz simulation in `src/arcade/thing`. It uses a 50 × 34 chamber from the original tile grid and rectangles in `boiler.json`. Keep all players visible. Reserve one second of spawn protection until the zombie attacks. Use independent horizontal, jump and aim controls. The host applies touch input, resolves weapon hits and individual cooldowns, and calls the normal finish callback once. A lethal hit resolves before escape on the same tick. A surviving escape on the final tick beats timeout.

Pause, reconnect and respawn invalidate old inputs. Clear held controls and preserve the remaining match time. No active simulation is checkpointed. The demo opener `/?demo=thing` uses the regular game with Grant as Genie. The demo bots send normal controller messages.

Combat effects use a separate random sequence. On a decisive tick the host freezes play and sends the outcome reliably to all controllers. For 168 more ticks on the same pause-aware clock, only visual effects and sound continue. The normal finish callback then reports the result using the original decisive tick.

The host reserves a strip below the camera for the original HUD and a minimap of The Boiler. The center combo meter displays keycard status and the next objective. Controller frames include maximum health and weapon capacity for the touch meters. A capacity of zero means unlimited ammunition.

### Punching score

The punching minigame divides the humans’ total punch count by the number of human players, including players who scored zero. The Genie is a side of one. Compare the averages without rounding. Call `round.finish("humans", applyPunchingIQ)` if the human average is higher or `round.finish("genie", applyPunchingIQ)` if the Genie’s count is higher. Resolve equal averages with one fair side draw.

Keep this calculation inside the punching minigame. Verify that human scores of 14 and 6 lose to a Genie score of 12, while 13 and 12 beat 12 by half a punch. A single human’s average equals their own count.

Detect one outward jab per cycle over 15 seconds. Base peak is 3.8 m/s², reset is 2 m/s² and minimum gap is 180 ms. Reduce gap and thresholds by 0.5% per S and 2% per H for the Genie. Quick Hands adds 15 percentage points to gap reduction. Featherweight adds 15 points to threshold reduction and half that benefit to gap reduction. Cap assistance at 40% before averaging for Featherweight. Touch uses the same recovery interval.

### Motion controls

* **Access.** Use a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts) on each phone. Request [motion permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static) from a user tap where required. Show permission status separately from sensor activity. A quiet phone stays subscribed. Allow Ready even without readings.
* **Throw.** Open the motion window automatically at the end of the countdown. Report simulated height only. Never instruct a player to release the device. A missed attempt times out with zero height.
* **Punches.** Use [device motion acceleration](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/acceleration) or remove estimated gravity from raw readings. Count one outward motion per cycle. Calibrate against recorded examples of punches, returns and ordinary hand movement. Keep detection and counting together on the phone. Use the host’s round start and pause signals to coordinate the attempt.
* **Liquid.** Read front-to-back and side-to-side tilt from [device orientation](https://developer.mozilla.org/en-US/docs/Web/API/Window/deviceorientation_event). Account for screen rotation. Use virtual liquid.

## Popups

Show one popup at a time outside minigames. When play starts, dismiss unfinished prompts without reward or penalty and ignore late responses. An accepted bet remains active independently of its prompt and can settle during play.

While a popup is open, mark its recipient’s scoreboard card with an exclamation mark to prompt a phone check. Give the card one small hop when the mark appears, unless reduced motion is enabled. Keep the mark through an active challenge and remove it when the popup closes. Only the recipient’s phone sees the offer details.

### Dragon purchase

When a player has at least `balance.dragonPriceGold` (3,000) and has never bought the dragon this game, queue a purchase popup for the next available opening outside a minigame. Bypass luck, random draws and random popup cooldowns. Avoid duplicate prompts for a pending offer. On acceptance, recheck funds and ownership, charge once, record ownership for the rest of the game and grant `balance.dragonStrengthBonus` (+25) once. A repeated message or reconnect cannot buy a second dragon. After a decline or expiry, wait until the next minigame ends before rechecking eligibility.

### Random popup selection

**Luck affects the random recipient draw.** Compute the bonus percentage as `min(luckMaxBonusPercent, luckBonusPercentPerPoint × max(0, luck − startingStats.luck))` using the two luck settings in `popups`. Multiply `chancePerPlayerPercent` by `1 + bonus / 100` and cap the chance at 100%. The defaults give 5% at 1 luck and 10% at 51 luck. Each other feature decides how luck affects its own chances. Preserve the IQ curve and vote shares.

Check every five eligible seconds when no popup is active. Roll per player at a base 5% chance adjusted for luck. Choose one qualifying player uniformly, then draw a popup by its relative weight. All five start equally likely. Wait at least ten seconds after a random popup closes before offering another random one.

### Quick challenges

Each challenge checks success and pays its own reward once, even if a phone repeats a completion message. Simon Says, Bop It, Confusing Color Tap and Pop All the Bubbles each read their own `randomStatBonus`, initially +10 to one unlocked personal stat. Exclude both progress meters. BET NOW BET NOW settles its own wagers in gold. The popup selector only decides when to show a prompt, who receives it and which prompt appears.

| Popup | One round | Success check |
| --- | --- | --- |
| **BET NOW BET NOW** | Show a brief ad with one prediction about an upcoming event, such as “Grant will lose the next minigame” or “Chris will win the next Genie Showdown”. Let the player decline or set a gold wager with a slider. | For an accepted bet, track the player, prediction, target event, wager and multiplier. If the prediction comes true, return **2× or 3× the wager** in gold. The multiplier starts at 75% double and 25% triple. Select a current human for showdown bets. Keep those bets across sets until the next showdown. Debit once at acceptance. Winning totals include the stake. Pay nothing on a loss. Refund unsettled bets at game end. |
| **Simon Says Color Game** | After Play, count down five seconds before flashing seven colors. Enable taps and start the response timer after the sequence. | All seven taps match the order exactly. |
| **Bop It** | Shuffle a tap and four directional swipes. Require 28 CSS pixels per swipe. | The player completes all five actions in order. |
| **Confusing Color Tap** | Show a color name in a conflicting color for three seconds. | The player taps the square matching the word within three seconds. “RED” in green means red. |
| **Pop All the Bubbles** | Spawn bubbles individually in rapid succession. Each expires two seconds after appearing. | The player taps every bubble before its own deadline. |

For the memory challenge, show each color for 450 ms with a 150 ms gap and allow ten seconds to answer. Allow two seconds per action for Bop It. Start ten bubbles at 450 ms intervals and give each two seconds. Keep the ad and color cues within [WCAG flash limits](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html). Use a pulsing border or a moving highlight to avoid large, rapid flashes.

## Networking

### Lobby and session lifetime

Display a QR code for the reachable LAN address and room. Provide a tap test that identifies the correct seat. Show the connected count and confirm removal of a player. A phone scans it, enters a display name and receives a stable player ID and a private way to rejoin its seat. Names are labels only. The host accepts a start from the shared screen or the first seat once all 3–8 players are connected. Lock the roster when starting. Reject new seats during play. Keep the game in host memory. Reloading the host ends the session. Host controls allow restart with the same lobby or a return to the open lobby.

### Disconnect and resume

Pause play if any participant disconnects. Stop accepting gameplay inputs and finishes while paused. Preserve the remaining time for active choices and popups. Notify running instances through `paused(true)` where needed. Each game suspends its own simulation and timers. Keep the host controls available.

Rebind the returning phone to its existing seat and invalidate its old connection. Restore the current prompt, draft and remaining deadline or remount its controller for the active round. After the controller is ready, call the active game’s optional `reconnect(playerId)` so it can resend private state via `round.send`. For example, Chess can send the board and the player’s remaining wait. Resume with `paused(false)` once everyone is connected and ready. Never restart the running game, reroll an offer or reinstall a wish on reconnect. For a phone-owned score, the game can resume from the last cumulative count it received or restore a retained local count. Replace the previous count instead of adding it again.

**Freeze the whole session clock.** Save remaining round time, choice and popup deadlines, cooldowns and in-flight balls or active throw windows. Preserve horse picks, distances and stride clocks, Chess position, locked picks, slot flags, hands and private drafts. Reject stale input by session, round or prompt ID and current connection. A superseded socket closing must never evict its replacement. Invalidate pending start or restart callbacks when returning to the lobby.

### Host delivery

Run the same Rust server on macOS, Linux and Windows. Package the executable with built browser assets, local type and credits, editable settings and launch instructions. Supply a one-line native packager. Smoke-test opening from a clean directory without a development server. Show the advertised LAN origin. Allow touch-only HTTP on trusted private Wi-Fi. For sensors, provide HTTPS with a certificate the phones trust and a name matching the QR URL. A self-signed development certificate can trigger warnings.

### Connection setup

1. The host creates a lobby on the Rust signaling server. A phone uses the lobby link in the QR code to reach that service.
2. The Rust server uses Axum’s WebSocket support to forward [WebRTC offers, answers and ICE candidates](https://webrtc.org/getting-started/peer-connections) between the host and each joining phone. Keep only short-lived connection and lobby information there.
3. The host opens two [data channels](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel) on the same peer connection for each phone. On a direct connection gameplay bypasses the signaling service. A reconnect can use the service again.
4. Prefer a direct local path. When direct pairing fails, offer a local WebSocket connection through the same Rust host. Label the route and measure it separately. Keep the same message validation, privacy and seat binding. Show an actionable retry if both routes fail.

### Choosing a channel

| Channel | Configuration | Use |
| --- | --- | --- |
| `reliable` (default) | Ordered with retransmission | Chess moves, horse picks, Genie Pachinko drops, confirmed choices, final scores and lifecycle messages. |
| `fast` (opt in) | `ordered: false`, `maxRetransmits: 0` | Replaceable values such as current tilt, aim or a cumulative count shown during play. |

For example, punching can call `phone.send({ count }, "fast")` for display updates and `phone.send({ count, final: true })` to finish. A later total supersedes a missed update. The game ignores older progress and all progress after accepting a final result, even if a fast message arrives late. Other games choose their own payloads and rules for recognizing stale values. Never rely on ordering between the two channels.

### Connection recovery

Keep one active route per seat. Invalidate callbacks from failed or replaced attempts. Verify isolation between rooms, two tabs attempting one seat and a rejected late join. A local WebSocket fallback must preserve reliable actions and may drop obsolete progress under load.

### Portfolio multiplayer

The portfolio build uses Firebase anonymous authentication and Realtime Database in place of the LAN server. The shared browser owns the roster, game session and private seat credentials. The QR link identifies the room using a URL fragment. Each connection gets a new signaling session. The host checks the seat token before replacing a connection, including when the roster is locked. Direct WebRTC remains the preferred route. When it fails, the same packet protocol runs through per-phone Firebase paths. The host shows this route separately from direct connections. Internet access is required for hosted multiplayer.

## Real-device networking checks

1. Display the lobby QR code on the host. Start with two phones and repeat with up to eight. Give each phone a large button that immediately changes a matching area of the shared screen when tapped.
2. Show each phone’s connection status, selected route and application round-trip times on the host. Use WebRTC `getStats()` to inspect the selected candidate pair. Flag relay use and verify that traffic stays on the local network during the direct-path test.
3. Send rapid taps while streaming replaceable motion updates. Check that taps arrive once, stale samples are ignored and a reliable final total wins over late progress. Test disconnection and rejoining.
4. Measure application round trips by echoing small messages back to the sender. Aim for under 10 ms on a healthy local network. Measure actual touch-to-screen time separately by filming the phone and host display together at high frame rate. Report median and 95th percentile for each player count. Use the existing `testing` targets of 50 ms median and 80 ms at the 95th percentile.

These are playtest targets. Record measured results before deciding whether to investigate native hosting.

## Framework regression suite

Use two test games with fixed outcomes to isolate framework behavior from the nine games in the catalog.

1. **Reuse the prototype connections.** Identify three players, reject starts from later seats and reject a late join. Test starting from both the first phone and the shared screen. Send one private reply. Check that an input resembling an event cannot trigger a wish.
2. **Keep state on the host.** Initialize players and stats. Add a session event bus with exact names, multiple listeners, unsubscribe and harmless events with no listeners.
3. **Switch games at handoff.** Use two test controllers with unrelated inputs, such as a square picker and two tap buttons. Delay one controller’s readiness. Verify no early start and no stale input after switching. Let one controller compute its own result and let the other send actions to a shared simulation.
4. **Finish once.** Submit two finishes with callbacks. Expect one IQ update, one accepted result, one `round.ended` and one score update. Verify the same behavior for a late finish from the previous round.
5. **Keep wishes across rounds.** Give a player two copies of The Comeback Kid. Lose one test game and win the other for 4 strength. Verify shared progress with a counter wish. Add another wish without changing the event bus.
6. **Complete a set.** Deal and reveal wishes each round. Verify the losing side votes during wish selection and only the next round gets the perk. Check for a showdown after rewards. Start another set with the same game if the Genie stays. Spin again only after a handoff.
7. **Resume and replay.** Disconnect during play and during a choice. Restore the same player, game state, draft and remaining time. Finish, announce the winner and rematch without carrying old effects into the new game.
8. **Check extension cost.** Add a third test game with unfamiliar controls. It should need only its own implementation, settings and catalog entry.

## Full game verification

**Check the options.** At 100 IQ verify all characters remain visible even with a zero roll. At 25 IQ, confirm identical Wingdings rolls for the Genie and a human. At 0 IQ, verify that every ordinary wish appears in Wingdings with its effect intact for both the Genie and humans with heads, even at a roll of 0.99999. Humans without a head still receive only head replacements. At 1 IQ, verify that rolls of 0.989 and 0.990 produce Wingdings and readable text respectively. Reopen an offer and check that the flags stay fixed. Change one setting, start a new game and verify that the host and controller agree. Verify that the owning feature rejects an invalid negative timer by name. Change only punching’s IQ growth and confirm the other four games keep their IQ results. Change only the Simon Says reward and check that the other three stat rewards and bet payouts stay unchanged.

1. **Connect the controllers.** Repeat the real-device measurements under load with 3–8 phones. Check that simultaneous inputs remain tied to the correct player. Keep local and relayed results separate. Compare local WebSockets on the same devices and network.
2. **Test scoring and rewards.** Simulate one-offs, 2–0 and 2–1 sets and a best of five for either side. Check that all lengths pay the same meter rewards. Check wish counts, deck additions and modifier vote weights. After the final reveal, go directly to the showdown or Ready for the same game. Verify that only the selected game supplies modifier options, skipping the vote if none exist.
3. **Check player state.** Verify that getting a head adds no pick until the next offer. Reject a duplicate slot and accept two different copies of a wish. Verify each wish across several different minigames, including a Genie handoff that changes games between triggers. Choose the same wish twice, switch roles after a set and verify that both copies still apply in the next set. Replay one choice message and verify the copy count stays at two. Confirm that a new game clears the copies. Have a player with a head win the showdown and verify the head disappears immediately on appointment. Their next offer has one pick at 0 IQ. Confirm Chess can then raise their IQ to 1.
4. **Test the nine regular minigames.** Run the checks above with three through eight players. Test missing sensor data and denied permissions on the phones. Verify that each minigame uses its own balancing rules for each team size and that the framework accepts its winning side unchanged. Check strength and modifiers within each game. Run packaged builds from outside the source tree.
5. **Test popup timing and rewards.** Check that new popups never appear during a minigame or for two players simultaneously. Compare offer rates with different luck values. Test failed and successful challenges, expired bubbles, declined bets and both winning multipliers. Start a round with a pending prompt and verify it closes without a payout or penalty. Confirm that a previously accepted bet can still settle.
6. **Test the wish collection.** Open the backpack before and after earning wishes. Check stack counts, private partner details and readable descriptions in both orientations. Keep the last entry and close button reachable on short screens.
7. **Test succession and victory.** At 95 shared Genieousness, trigger a +5 wish. Finish the set before starting the showdown. Check that only tied finalists can win. Verify reconnection, paused popup clocks, ordered prizes, bet settlement and both meter resets. With two and seven humans, give the last human a head before the showdown and verify immediate victory and a bet refund.
8. **Test dealing.** With eight players, deal 21 distinct copy IDs. Repeat with a partially depleted deck. Verify reshuffling excludes all open offers, both selected and unselected cards return through discard, and the Genie can add a card absent from the starting deck. Check possible insertion positions with a controlled random draw, including an empty draw pile.
9. **Test wish chains and IQ.** Verify the first and second Leftmost Wish picks, the two-loss progress example and a chain from one wish to another. Check stable outcomes for simultaneous effects. Compare early and late IQ penalties, confirm Chess still grants just 1 and verify the IQ lock. Verify one slice per available game on every spin.
10. **Test timeouts and stalling.** Let a player answer a popup while choosing. Time out a two-pick offer with one valid pick and preserve that pick. Repeat with no picks, an unanswered vote and a partner choice. Send a late reply and check the reward is applied only once. Revise a draft before confirmation and verify no wish is revealed or activated early.
11. **Test the dragon.** Cross the gold threshold at different luck values, including during a minigame. Show the offer only when a popup can appear. Check that accepting twice, reconnecting or earning another 3,000 gold never grants another dragon.
12. **Test popups.** Verify a lost bet, a refund, a locked IQ draw and a dragon offer returning after one completed round.
13. **Test stale state.** Race a restart against a return to the lobby. Resubmit a late input from a replaced controller. Inspect outgoing private packets for unmasked text. Rejoin during a partially completed choice and an active popup. Verify no timer advances while paused, no effect fires twice and no expired callback opens a different room.

## What the prototypes established

Browser runs exercised the full wheel, eight simulated seats, direct WebRTC, mid-race and mid-offer recovery, victory and rematch. One load test matched 700 of 700 taps across rooms of two to eight simulated players. Another run finished 700 simulated games with valid Genie victories. These checks cover software behavior. Physical sensor accuracy, room Wi-Fi latency, balance and real game duration still need measurement.

### Next playtest

Start with three people. Record first laugh, first intentional loss, first lull, game duration, side wins, Genie handoffs, wish combinations, individual IQ trajectories and simultaneous heads. Check whether players recognize the Genie’s advantage and can still make a choice while a popup is available. Then compare small and large rooms. Adjust IQ penalties, bonuses and wish interactions before adding games. Test motion permission denial, interrupted readings, orientation, backgrounding, lock-screen recovery and simultaneous touch and sensor traffic.

## Deferred decisions

* **Wishes and stats.** Decide how wishes change the wheel, and whether love and respect affect play.
* **Balance.** Compare the chosen clock, ties, bonuses and side-specific modifiers at real tables. Keep larger Genie powers as experiments until play shows a need.
* **Delivery.** Measure hardware and routes on real devices before extending the supported device list or adding internet relay infrastructure.
