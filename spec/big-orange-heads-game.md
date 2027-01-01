# Big Orange Heads

Big Orange Heads is a party game for 3–8 people. The first Genie is chosen at random. The other 2–7 players are humans who play as a team. Everyone watches the same screen and uses a phone as a controller. The Genie stays in the role for as many sets as it takes to trigger a showdown.

**Only the current Genie can win the game.** The Genie wins immediately when every human currently has a big orange head. A head that came off no longer counts. Humans can win minigames and sets, but to win the whole game, a human must first become the Genie.

**Spin → Play → Wish → Rematch or finish the set.** Win together as humans, then compete for the Genie’s jewel. The Genie can throw a round to force a human at 0 IQ to take a head. Humans can spot the trap and try to lose first. Keep that choice possible, even when losing a round would cost the set.

**Playtest baseline.** Five of the nine regular minigames are on the wheel. The game also includes one Genie Showdown, ten active wishes and five random popups. The rules below give the next table one way to play where the prototypes differed. Tune numbers in `big-orange-heads-options.json` between games.

## Art direction

See the [collage and animation principles](../docs/art.md#collage-and-animation-principles) for how the Genie's mismatched eyes and grin move.

**More Genie, less circus.** Build a playful world out of real public-domain clippings. A brass lamp breathes smoke cut from a painting. A winged tiger floats over a wish book. A blinking eye wears Saturn as a crown. Give each scene one impossible thing to watch and space around it. Let paper layers lift, bounce and settle when a player acts.

Use public-domain fragments for illustration in scenes, controls, mockups and placeholders. Keep their print character and original colors. Draw mechanical parts and masks with simple vector shapes. Code may arrange the fragments and light the scoreboard. Use local shading and deliberate grayscale for materials such as the Forum tickets. Leave generated illustration, arbitrary recoloring and uncut full-picture backdrops out of the game. If a piece is missing, recut the composition or use a label. See [artwork and construction](../docs/art.md#artwork-and-construction).

Mix letters from different printed alphabets across the app, including within a title. Keep scores steady and instructions easy to read. The shared screen stages the spectacle. The phone gives the thumb one clear job. On the host, Cloud Palace frames the lobby, intermissions and victory. The Forum board and player tickets appear at Ready and during choices. Keep the field clear during gameplay. The Wish Book remains a phone layout study.

## Joining and playing

Connect the shared screen and phones to the same Wi-Fi. Open the game on the host, scan the room QR code, enter a name and tap to test the connection. Each tap should identify the right seat on the shared screen. Start with 3–8 players. Only returning players can join after that.

Choose an available mask in the lobby. Wave to identify your seat. During play, only the current Genie’s character wears a mask. At handoff the previous Genie returns to human artwork and the new Genie wears their chosen mask. Keep everyone’s selection for future turns.

**Allow motion on joining.** Use trusted HTTPS for sensors. Touch is available for Punching and Don’t Spill. Phone Throw requires motion and times out if no lift is detected. Keep hold of the phone throughout play.

The first seat or the host can start once 3–8 phones are connected. Seats keep their unique masks through reconnects. The lobby Genie always wears Bejeweled.

The shared screen shows the current Genie, teams, set score and player stats. Before each game, explain how to win, the Genie’s advantage and the modifier in one short cue. Each phone shows its owner’s controls and wishes. When every phone is ready, the Genie counts down from five fingers to one on the shared screen and phones. Play starts after the last beat. Afterward, show the decisive score or move and the IQ change before players pick wishes.

A disconnected phone pauses play for everyone. Reopen the room in the same browser or scan again and resume the saved seat. Keep the score, private choices and time remaining. The host can restart or return to the lobby during a pause. Refreshing the host page ends the session.

## How a set works

Spin the wheel once for each new Genie. Keep playing that game across sets until the Genie changes. Async Chess and Playing the Ponies are best of three. Heart Attack, Penguin’s Arena and Temple Run are one-offs. A game can also use best of five. Every available minigame has one equal slice. A spin leaves the wheel intact, so the same game can come up again.

Phone Throw, Thing-Thing Arena Classic, Don’t Spill and Punching are disabled by default on the wheel and in **New demo**. Their rules and settings remain available for testing.

1. **Play the selected minigame.** Each minigame gives the Genie cheats and adjusts them to the number of players. Apply the minigame’s IQ change before offering wishes.
2. **The winners choose wishes.** Each winning human draws three cards from the deck. A winning Genie gets five eligible options from the catalog. Repeatable picks also enter the deck. Choose one card, or two different cards if you already had a big orange head when the offer appeared. There’s no need to rank your picks. Two separate copies of the same wish are valid picks. If another round is due, the losing side chooses its perk at the same time. Resolve both choices when everyone confirms or time runs out. If a wish needs a partner, its owner chooses privately before the shared reveal.
3. **Score the round.** A one-off ends now. In a best of three or five, the first side to two or three wins respectively wins the set.
4. **If there’s a rematch**, use the chosen perk for that round only. A losing Genie picks directly. Losing humans each vote and the host draws one ballot at random. Skip this if the game has no modifiers. Replay the selected game from step 1. Each new set starts without a perk.
5. **Award the set.** A human win adds 25 shared Genieousness. A Genie win adds 3 Humanity. These amounts are the same for every set length.
6. **Check for a showdown.** At 100 or more Genieousness, play a Genie Showdown. Otherwise keep the Genie and start the same game again at 0–0.

**Taking your time is allowed.** You can change your picks or vote until you confirm. Popups can still pay out while players deliberate. For the first playtest, you have 30 seconds per required choice, including wish offers, partner choices and modifier votes. When time runs out, keep valid drafts and fill the remaining slots at random from the legal choices. Dragon purchases and wagers always require confirmation.

**Victory can interrupt any step.** If the last human without a head gets one, the current Genie wins on the spot. Deliberately losing a minigame to make a human at 0 IQ pick a wish is a valid strategy.

**After victory**, the shared screen announces the winning Genie. The host can start a fresh game with the same lobby or return to the lobby to change players.

### How games affect IQ

Every minigame except Async Chess costs players IQ. The dumber the minigame, the bigger the penalty. IQ bottoms out at 0. Penalties grow as the overall game goes on, including across sets. **Async Chess always grants 1 IQ** regardless of how late it comes up. Humans with big orange heads stay at 0 IQ even during Chess.

For the first playtest, add 10% of the starting penalty for each round after the first. Round the loss to the nearest whole point. For example, punching costs 6 IQ in round 1, 9 in round 6 and 12 in round 11.

| Minigame | Round 1 | Round 11 |
| --- | --- | --- |
| Async Chess | +1 | +1 |
| Don’t Spill the Liquid | −3 | −6 |
| Temple Run | −4 | −8 |
| Heart Attack | −4 | −8 |
| Penguin’s Arena | −4 | −8 |
| Thing-Thing Arena Classic | −4 | −8 |
| Playing the Ponies | −5 | −10 |
| Punching | −6 | −12 |
| Throw Your Phone in the Air | −7 | −14 |

## Minigames

The best human result represents the team in Throw and Liquid. Punching uses the team average. In all three, an exact tie between sides gives each side a 50% chance, even if several humans tied the Genie. Chess uses the first decisive action the host accepts. Playing the Ponies breaks ties among picked horses at the finish line.

Apply the Genie’s advantage at the start of each minigame. Apply strength in every game except Playing the Ponies. The Genie gets more help against a larger team except in Penguin’s Arena, where the reload bonus is fixed. Show the advantage before play so everyone knows what the Genie can get away with.

### Heart Attack

**One-off.** The humans win together when the Genie reaches zero health, including a simultaneous knockout. The Genie wins by eliminating every runner. No respawns or time limit. Runners start with 100 HP. The Genie starts with 1,200 HP against two runners and gains 600 for each additional runner. Each point of starting Strength adds 1% to that player's damage.

Move left or right and tap Jump to dodge. Land before jumping again. Hold Shoot to fire straight up at 10 rounds per second. Releasing saves ammunition. Emptying the 30-round magazine starts a three-second reload. A bullet deals 1 base damage. Each eye takes 4× damage. At 25% health the Genie's head splits open, revealing a heart that also takes 4× damage. Both eyes stay vulnerable.

The Genie starts empty. The lower bar fills at 20 percentage points per second while sparks fly below 40%, then 10 per second. Recharge continues during attacks. Use one attack button at a time. Once a slam lands, you can fire while its wave travels.

- **Mega Blast.** At 100% energy, press and drag to aim the tracer. Releasing before 0.3 seconds cancels the shot and keeps the energy. Otherwise release to spend the full bar and lock the line. After 0.4 seconds, the beam hits everyone in its path for 75 base damage.
- **Machine Gun.** Hold and drag to sweep the field. Each shot costs 4% and deals 5 damage. Press again after running out.
- **Ground Slam.** Pick a side for 40% energy. After a 0.6-second warning the fist hits for 40 damage. Other runners must jump the wave or take 20 damage.

Use `/?demo=heart` to play as Grant. Choose another seat at Ready to play a runner. Tune the fight under `minigames.heartAttack`.

### Temple Run

**One-off.** The first runner to reach the fish wins for their side. The Genie races as Jake and humans race as cats. Human phones show Jake following the Genie’s path. The Genie sees the human runners as cats. Opponents appear at 60% opacity and your own runner stays solid. Small versions of Jake or the cats below the hotbar mark runners who have fallen behind the camera. Everyone races the same three-lane course, with slightly different bends, gaps and arrow positions each round. A typical race takes about 45 seconds. The host shows each runner’s level, XP bar and progress toward the fish.

Follow the XP trail when the center of the bridge drops away. Swipe sideways onto the surviving blocks and out of growing shadows. Falling anvils shatter on impact and hit anyone in their lane, even mid-jump or mid-roll. Swipe up over gaps and lava streams. Swipe down under arrows. Only a roll clears the volley. Nearby orbs drift toward you, speeding up as you close in. Each glowing orb gives one XP. Each time the green bar fills, you hear a chime and gain a level. Every level increases your current speed by 5% for the rest of the race. The first level takes seven orbs. Each new level takes two more orbs than the last. The Genie starts faster. Strength gives you more room to collect XP during a lane change. You still need to move into the orb’s lane.

Your runner turns red and tumbles when hit. Arrows and anvils cost 0.7 seconds. After a fall or a missed lava jump, you regain control in two seconds. A small portrait of your runner above your landing lane grows as you return to view. You keep your XP and miss any orbs you skipped. The first finish locks the result before the winner claims the fish and the floor collapses. If both sides arrive at exactly the same time, each side has an equal chance to win.

### Penguin’s Arena

**One-off.** Play on a smaller version of Flow of Ice. The Genie wins by knocking every human off the ice. Humans win when the Genie falls. Falling ends your turn and switches your phone to the overhead view. Snowballs pass through teammates. If both sides fall together or both survive 90 seconds, a coin toss decides the round. Falls on the last tick count before the coin toss.

Watch the ice from above on the host. Hold your phone sideways for a landscape first-person view. Move with the left thumb. Hold the right stick to throw repeatedly and drag it sideways to turn. The Genie and the Genie’s regular snowballs each have four times the hit radius of their human counterparts. With two humans, each human snowball has 70% of the Genie’s base knockback. Subtract 10 percentage points for each additional human, down to 20% with seven. Falls do not change this percentage. Each point of starting Strength adds 1% to your snowballs’ knockback. The Genie reloads in 0.6 seconds, twice as fast as a human, at every team size. Knockback rises continuously to 2× at 15 seconds, 3× at 30 seconds and 11× at 60 seconds. It stays at 11× for the rest of the round.

Walk over a weapon under an arrow to equip it. Either side can carry one weapon at a time. Hold it through ordinary shots and tap Use to fire it when reloaded. The spot refills 10 seconds after pickup. Each effect scales with the thrower’s current snowball knockback.

- **Big Bomb** hits one opponent for 3× knockback.
- **Dynamite Fish** bursts on contact. The target takes 2× knockback. Nearby opponents get pushed away from the target, with less force farther out.
- **Gust of Clownfishes** fires ten fish in one burst at ¼× knockback each. Keep aiming while they fly.

### Thing-Thing Arena Classic

**One-off.** The Genie has 90 seconds to find the keycard and reach the fixed exit in the lower left of The Boiler. Each round places the keycard at one of three reachable spots. The humans win if the Genie dies or time runs out. The shared camera shows the entire 50 × 34 chamber. When the outcome is decided, play stops and everyone sees the result for 2.8 seconds.

Move left or right with the sliding stick. Tap Jump separately. The Genie can aim and fire with the right stick at the same time. The pistol has unlimited ammunition. Walking over a shotgun, submachine gun, assault rifle, sniper rifle or grenade launcher replaces the current gun. Emptying it restores the pistol. Each of five single-use packs restores up to 15 missing HP.

Each human moves and jumps as a zombie. Contact deals 10 base damage once a second per zombie, so several zombies can hit together. Zombies have 45 HP. The Genie has 80 HP against two humans and 20 more per extra human. Each point of starting Strength adds 1% to that player’s damage.

Zombies enter on separate ledges away from the Genie’s aim. A defeated zombie returns after three seconds. New arrivals have one second of protection that ends on attack. The room walls stop players at the edges.

### Async Chess

The Genie plays White with a full army. Humans share one full row of black pawns per human. Extend the board beyond eight ranks to keep at least two empty ranks between armies. Tap a piece and its destination. Everyone moves independently, with a three-second wait after a legal move. A teammate can immediately move the same pawn. The host takes the first legal move in a clash. A rejected move costs no time.

Humans win by taking the white king or reaching the far edge. White wins by capturing or permanently blocking every black pawn, or surviving the clock. The clock starts at 60 seconds before adjustments. Extra humans shorten it. Relative strength shifts it in the stronger side’s favor. There is no check, castling or en passant. White pawns promote to queens.

**Modifier choice** — Shorten move waits by 25% or shift the clock by 15 seconds in your side’s favor.

### Throw Your Phone in the Air

**The throw is virtual. Never let go.** Lift gently once within ten seconds after the countdown. A stronger lift launches higher. A missed attempt scores zero. The highest simulated throw wins. Strength and the Genie bonus raise launch height.

**One-off.** No modifier vote.

### Punch as Many Times as Possible in 15 Seconds

Show one masked boxer in the active Genie’s lane and on that player’s phone. Give each human the Steeplechase Face boxer on both screens.

Make gentle forward jabs or tap for 15 seconds. A return movement never scores. Strength and the Genie bonus shorten recovery and make jabs easier to detect.

**The higher average wins.** Include humans who scored zero and compare without rounding. Three humans with 14, 10 and 6 average 10 and lose to a Genie with 12. Scores of 13, 13 and 13 average 13 and beat that same Genie.

**One-off.** No modifier vote.

### Don’t Spill the Liquid

Start in a comfortable position. Tilt from that angle to follow the moving ring with the dot. Drag if motion is unavailable. After 40 seconds the fullest glass wins. Strength and the Genie bonus widen the safe angle.

**One-off.** No modifier vote.

### Playing the Ponies

Pick a horse on your phone. Humans can back Sakura Dash, Symboli Runner or Gold Star, including a horse another player picked. The Genie has one exclusive pick, Ganondorf’s Horse. When the timer runs out, the host randomly fills any missing picks from that player’s choices.

All four horses run automatically and change pace randomly. Ganondorf’s Horse is 50% bigger, gets a 1% head start per human and breaks through the four hurdles. Each regular horse has an independent 50% chance to clear each hurdle. On a miss, the horse flashes and runs at half speed for one second. Its section of the hurdle stays intact. Strength has no effect.

The first picked horse to cross the 320-unit finish wins for its side. Keep racing if an unpicked horse finishes first. If picked horses cross at exactly the same time, choose one of those horses at random.

**Modifier choice** — Start an extra eighth of a track ahead or double every sixth step. Apply the perk once per picked horse on that side.

## Becoming the Genie

The humans share one Genieousness meter. The current Genie builds Humanity. Both start at zero. Four human set wins trigger a showdown on their own. If a wish reaches 100 during a set, finish it and pay all rewards, even if the Genie wins that set. Immediate Genie victory still takes priority.

### Bumper Balls 64

Find your ball number on Ready and during the countdown. Match it to your rider on the island. Drag anywhere on your phone to steer. The gold ring marks the shrinking edge.

All 2–7 humans, including those with heads, compete for the Genie’s jewel. Touch anywhere on the phone arena and drag to steer. Lift to coast and touch again to recenter. Knock other players off the platform as it shrinks. Strength adds mass and helps resist knockback with diminishing returns. The last player on the platform becomes Genie. If all finalists fall together, pick uniformly among just those finalists.

Only the outgoing Genie plays Pachinko with **10 free balls plus 3 per Humanity**. Four Genie set wins earn 12 Humanity for 46 balls. Tap the gold strip to drop one ball at that position. With a keyboard, focus the strip, aim with the left and right arrows or Home and End, then press Enter or Space to drop. Holding and dragging never release extra balls. The eleven pockets from left to right are +25 gold, +1 strength, ✦, +10 love, +1 IQ, ✦, +1 luck, +10 respect, ✦, +100 piousness and +25 gold.

Each ✦ earns one **Terrorize the Game** token. Switch between Pachinko and the live arena at any time. Tap a spot on the platform to spend one token. A metal ball arcs up from below the screen and lands on the marked spot. It sends out a shockwave and rolls until it falls off or play ends.

The showdown gives no ordinary round or set rewards and never advances the IQ penalty. When a winner emerges, controls close and unused balls and tokens expire. Finish falling Pachinko balls and pay stat prizes to the outgoing Genie, including separate gains for each hit. Late tokens expire. Settle bets, change roles and reset both meters.

**Changing roles leaves your IQ unchanged.** The first Genie starts at 100 IQ like everyone else. If you become the Genie at 25 IQ, you keep 25 IQ and each character has a 25% chance of remaining readable.

## Living with a big orange head

Choosing **BIG ORANGE HEAD!!!** gives you a big orange head. It replaces the original wish entirely. You gain no effect from the card it replaces. You keep the wishes you already own. You get your first extra pick the next time you receive an offer.

While you have a big orange head, your **IQ is locked at 0**. You cannot wish for another head. On future offers you choose two different cards. All wish text appears in Wingdings, and wishes keep their normal effects subject to the IQ lock.

You can still become the Genie at 0 IQ. Your head comes off immediately and you go back to one wish per offer. Your IQ stays at 0, but you can earn IQ again.

## Wishes

### Building the wish deck

Start each game with **12 common cards and four random cards from the larger wish pool**. Every wish has a rarity of Common, Uncommon, Rare or Legendary.

**Starting mix.** Use seven different Common wishes and five extra copies of those wishes to make the 12 common cards. Add enough extra Common copies for all humans to draw three cards at once.

| Total players | Human players | Common copies | Random additions | Starting deck |
| --- | --- | --- | --- | --- |
| 3–6 | 2–5 | 12 | 4 | 16 |
| 7 | 6 | 14 | 4 | 18 |
| 8 | 7 | 17 | 4 | 21 |

Deal each card copy to only one person at a time. Two players can see the same wish if the deck contains two copies. After the choices are made, discard all drawn cards except claimed Legendaries. Unchosen Legendaries remain available. When the deck runs out, shuffle the discard pile to refill it. Keep any cards still in players’ hands out of the shuffle.

For the four extra starting cards, draw from Uncommon, Rare and Legendary wishes with relative weights of 27, 10 and 3. Skip empty tiers for every draw. The current catalog has no Rare wishes. Extra Common copies rotate through a shuffled list of the seven Commons.

The Genie draws five eligible options from the catalog separately. The starting weights are 60 for Common, 27 for Uncommon, 10 for Rare and 3 for Legendary. The Genie gains the chosen wish immediately. For a repeatable wish, insert a new copy at a random position in the remaining draw pile. Discarding a card never removes a wish a player already owns.

### Persistent wishes

**Each Legendary can be chosen once per match across all players.** The deck can hold at most one of each Legendary. When a human or the Genie chooses it, remove it from the deck and future Genie offers.

**Wishes last for the rest of the game. Common, Uncommon and Rare wishes stack.** You keep them across minigames, sets and changes of Genie. Each copy gives you its full effect. If you own three copies of a wish that grants 2 IQ for picking the leftmost card, your next leftmost pick grants 6 IQ.

Picking up a wish never triggers the new copy. Copies share progress. If you lose twice with **Thoughts and Prayers** and pick a second copy, your next loss pays out both copies for 200 piousness. Wishes can also trigger other wishes. The game handles simultaneous effects internally. You never have to rank your picks.

Every wish must work across games. A loss in the last round of a set followed by a win in the first round of the next set counts for The Comeback Kid. The sequence still counts if the Genie changes between sets.

### Wishes to playtest

Each row describes one copy. On a stacked phone layout the first card counts as leftmost. The middle card is second of three or third of five.

#### Wishes, heads and the Genie

| # | Wish | Rarity | Card text |
| --- | --- | --- | --- |
| 1 | **Leftmost Wish** | Common | Pick wish #1 for +2 IQ. |
| 2 | **Middle Management** | Common | Pick the middle wish for +25 gold. |
| 3 | **I’ll Have What They’re Having** | Common | +2 respect when someone picks a wish you own. |
| 4 | **Fluent in Wingdings** | Legendary | Pick a wish with symbols for +5 shared Genieousness or +1 Humanity as Genie. |
| 5 | **Freshly Squeezed** | Common | +40 gold when someone else gets an orange head. |
| 6 | **Severance Pay** | Common | Leave the Genie role with +100 gold and +2 luck. |

#### Results, votes and partnerships

| # | Wish | Rarity | Card text |
| --- | --- | --- | --- |
| 7 | **The Comeback Kid** | Common | Lost a round? Win the next for +2 strength. |
| 8 | **I Voted for the Other One** | Uncommon | +5 shared Genieousness if your perk loses the vote. |
| 9 | **Thoughts and Prayers** | Common | +100 piousness every 3 losses. |
| 10 | **My Nakama** | Legendary | Gain 1 strength when your partner gets stronger. Lose 1 IQ per 2 gained. |

Your partner stays with you across sets and Genie changes. Each gain counts once regardless of its size. If your partner buys the dragon, they gain 25 strength and you gain 1. If they later gain strength from The Comeback Kid, you gain another point and lose 1 IQ. Other sources of your own strength never count toward that cost.

## Player stats

Everyone starts with the same stats, including the first Genie. Wishes, minigames and popups can change them. IQ can rise above 100. IQ and gold cannot fall below zero. Each effect decides whether other stats can go negative.

| Stat | Start | What it does |
| --- | --- | --- |
| **IQ** | 100 | Affects wish text and choices. |
| **Strength** | 1 | Gives you an advantage in every minigame except Playing the Ponies. Adds mass in Bumper Balls 64. |
| **Piousness** | 0 | Purely for laughs. It has no effect on play. |
| **Love** | 0 | Its effect is undecided. |
| **Respect** | 0 | Its effect is undecided. |
| **Luck** | 1 | Makes popups and other chance-based bonuses more likely. It leaves wish readability and modifier vote shares unchanged. |
| **Gold** | 100 | Stake it on bets or buy one dragon for 3,000 gold. |

### What IQ does to your wishes

* Your IQ is the percentage chance that each character stays readable. At 100 IQ or more you can read everything. At 20 IQ about one character in five remains readable. At zero, all characters become Wingdings.
* Spaces stay in place. The same letters stay visible until you choose. A wish with any Wingdings counts for Fluent in Wingdings.
* **Humans at 0 IQ without a head** see “BIG ORANGE HEAD!!!” in every slot. The original effects are lost.
* **Humans with a big orange head** choose two ordinary wishes written entirely in Wingdings on future offers.
* **The Genie at 0 IQ** sees every wish in Wingdings. All wishes keep their normal effects, and the Genie can still gain IQ.

## Popups

Only one player sees a popup at a time, outside minigames. When a minigame begins, unfinished popups close without reward or penalty. A bet you already placed still stands.

When your player card jumps and shows a red exclamation mark, check your phone. The mark stays until the popup closes. Only you can see the offer.

### Buy the dragon

As soon as you have at least 3,000 gold, a popup offers you the dragon at the next available opportunity. Luck has no effect on this offer. Buying it costs 3,000 gold and gives you 25 strength. You can buy only one dragon per game. If you decline or let the offer expire, it can return after the next minigame if you still qualify.

### Random popups

At starting luck, each player has a 5% chance to qualify every five seconds while random popups are available. Higher luck increases your chances. If several people qualify, one is chosen at random.

### Quick challenges

A bet costs its stake immediately. A win pays the displayed total including the stake. A loss pays nothing. If the game ends before the prediction can be settled, return the stake. Each of the other four challenges awards **+10 to one randomly chosen unlocked stat**. Exclude IQ while a head locks it. Neither progress meter is a personal stat. A Genie prediction names a current human and stays open across sets until the next showdown.

| Popup | How to play |
| --- | --- |
| **BET NOW BET NOW** | An ad offers a bet on an upcoming event, such as “Grant will lose the next minigame” or “Chris will win the next Genie Showdown”. Decline the bet or use the slider to choose how much gold to wager. If the prediction comes true, you receive **double or triple your wager**. The starting mix is 75% double and 25% triple. |
| **Simon Says Color Game** | Tap Play, then get ready during a five-second countdown. Watch seven colors flash in quick succession. Tap all seven in the same order. |
| **Bop It** | Tap once and swipe in each of four directions in the order shown. You have two seconds per prompt. |
| **Confusing Color Tap** | Tap the square named by the word within three seconds. If “RED” appears in green, tap the red square. |
| **Pop All the Bubbles** | Pop all ten bubbles before they disappear. Bubbles appear one at a time in rapid succession, and each lasts two seconds. |

## What to learn at the table

Play a three-person game before adding more minigames. Record the first laugh, the first deliberate loss and the first lull. Ask each player what they were trying to achieve at those moments.

* **Pacing.** Track minutes, rounds, sets, IQ by player, first and last heads, and how often heads arrive together. If everyone hits zero together, test ways for individual choices to change IQ. If nobody builds a combination, slow the penalties. If the ending drags, check how often Chess and wishes restore IQ.
* **Rivalry.** Note how the team earned its showdown, when the jewel changed hands and whether the new Genie understood why. Compare Genie win rates by game and team size before changing individual advantages.
* **Replay.** Prioritize wishes that interact across games and force a choice between helping a teammate and protecting yourself. Keep the round loop short.

### Still open

* How can wishes change the wheel?
* Should love and respect change play beyond tracking their totals?
* Which Genie advantages feel powerful and fair at three, four, six and eight players?
