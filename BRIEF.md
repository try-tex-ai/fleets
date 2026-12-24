# Fleets: the brief

This is what the Captain builds from. It sits at the root of the game's
repository as `BRIEF.md`. A person wrote it, and only a person changes it.

## The game

Fleets is a small strategy game in space, played in a browser with a mouse,
or by touch on a phone held sideways.
Planets build ships. You send ships to take more planets. You win when the
other side has no planets and no ships.

- **One screen, no scrolling, no menus to learn.** A match takes three to
  five minutes.
- **Planets** belong to you, to a rival, or to no one. Yours build ships
  steadily, bigger planets faster. Ships orbit the planet they belong to.
- **Sending ships** is the one thing you do: drag from your planet to any
  other, and half of its ships fly there. Sending from several planets at
  once takes one gesture.
- **Taking a planet:** ships that arrive at a planet that is not yours fight
  what orbits it, then wear down the planet itself, and it changes hands.
- **Ships fight on their own** when they meet. The player decides where they
  go, not whom they shoot.
- **Space is open.** No terrain, no walls, no pathfinding.

What makes it worth a second match is choosing where and when: which planet
to take next, when to send, and where to raise a shield. There is one kind
of ship and no upgrades; many kinds were found too much to manage.

### Feel

- Something moves within a tenth of a second of every click or touch.
- On a phone held sideways the 1280 by 720 game is drawn at about half
  size, so words and numbers a player needs are at least 26 pixels tall in
  the game's own size, and a finger can hit every button.
- You can tell at a glance who owns what, with colour and with shape, so a
  colour-blind player can too.
- A battle of 200 ships runs at 60 frames a second on an ordinary laptop.
- It says what just happened without words: a planet changing hands, a ship
  dying and a lost match each look like what they are.

## Ours alone

The kind of game is old, and anyone may make one. Everything in this one is
original:

- **No code from another game,** and none copied from memory. No library
  either: plain JavaScript, HTML and CSS.
- **No art, sound or font files.** Everything is drawn in code on a canvas.
- **No name from another game, film or book,** for ships, planets, sides or
  the game. Name a ship for what it does.
- Do not look up, describe or imitate a particular game's looks, levels,
  numbers or ship list.

## How the code is laid out

These are fixed, because the checks, the pictures and the video rely on them.

- **`game/`** is the whole game, and is published as it is. It runs from
  `game/index.html` on a plain file server, with no build step.
- **One file per ship** in `game/ships/`, with everything about that ship: its
  numbers, how it is drawn, and its ability. Adding a ship adds one file and
  its line in `game/ships/index.js`, and changes nothing else.
- **The rules know nothing of the screen.** They run in Node with no
  browser, in fixed steps of a sixtieth of a second, from a seed. The same
  seed and orders give the same match, every time.
- **`npm test`** runs every check with Node's own test runner, needs no
  network, installs nothing, and takes under a minute. It includes the
  computer playing itself.
- **`scenes.json`**, at the root, lists up to 12 fixed scenes, each `{"name",
  "seed", "ticks", "about"}`. `game/index.html?scene=NAME&seed=N&step=1`
  opens one standing still, and sets `window.fleets` to `{ready: true, tick,
  advance(n)}`, where `advance(n)` runs exactly `n` steps, draws once and
  returns the new tick. The same scene and seed always draw the same picture.
  A scene stays for good: a later round never renames or removes one.
- **`.github/CHECKS.md`** says which checks a change must pass, how to look
  at its pictures, and how to release.
- **`GUIDE.md`** tells a coder how to add a ship, with one worked example.
- **`swarm/`** is the Captain's: notes, backlog and log.
- **`.github/`** is a person's. No agent changes it.

## Round 1: it works

A person opens the page and plays a whole match with no instructions.

1. One map of about nine planets, the same for both sides, one kind of ship,
   you against one rival.
2. A rival that expands, defends and attacks well enough to beat someone who
   does nothing, and loses to someone who pays attention.
3. A start, an end that says who won and why, and a way to play again.
4. Everything under "How the code is laid out", with three scenes: the
   opening, a battle of at least 60 ships, and a planet changing hands.
5. Tests for the rules, for a match repeating from its seed, and for 20
   matches of the computer against itself that all end.

Not in round 1: a second kind of ship, sound, more maps, a settings page.

## Round 2: shields, difficulty, build speed

Still one kind of ship, and no upgrades. Dragging sends half, as before.

1. **Shields.** Press and hold still on one of your planets for about half
   a second to raise a shield there; a ring fills while you hold. Letting go
   early does nothing, moving starts the usual drag, and a quick tap does
   nothing. For 15 seconds that side's ships orbiting that planet take half
   damage. One shield at a time on a planet; a bright mark shows it, and it
   ends on its own. Each side starts with 2 shields and holds up to 3; one
   comes back every 60 seconds while it has fewer than 3. The player's
   shields show as three icons, the next one filling up, and the rival's
   count shows too. The rival follows the same rules on normal and hard, and
   has no shields on easy. The recharge is tuned with the computer playing
   itself, trying 45, 60 and 90 seconds and keeping the one with the closest
   matches. A shield helps defenders who are somewhat outnumbered, and never
   makes a planet impossible to take.
2. **Easy, normal and hard:** three big buttons on the start screen. On easy
   the rival decides more slowly and never attacks the player's home planet
   in the first two minutes. Normal is fair to someone who pays attention.
   Hard is at least as strong as round 1's rival. `npm test` checks that
   hard beats normal and normal beats easy in most matches.
3. **Build speed:** every planet shows how fast it builds ships, so a new
   player sees that bigger planets build faster, and shows clearly when it
   is full and has stopped building.
4. The start screen says plainly that each drag sends half of a planet's
   ships. New scenes: a raised shield, and the start screen.

Not in round 2, at the player's word: a warning when ships are coming, a
pause button, a slower game speed, a choice of how many ships to send, more
kinds of ships, upgrades.

## Round 3: the player's call

Whatever the player asks for.

## What good looks like

A stranger plays it twice. If a thing on the list would not help with that,
it can wait.
