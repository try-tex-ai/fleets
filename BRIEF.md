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

## Round 3: an Easy the player can win

The player played round 2 and still struggled, even on easy, and found
that the best strategy seemed to be to wait and build up a big fleet.
Playing the real rules with simulated people, 8 matches each: on round 2's
easy a careful player who attacks from the start won 0 of 8, one who waits
two minutes first won 1 of 8, and a slow beginner won 0 of 8. Making easy
decide more slowly, start later or attack less barely changed that. Making
only easy's rival build ships more slowly did: at 60 percent of the normal
speed the careful and the waiting player each won 8 of 8. The slow beginner
still lost 8 of 8 at 60 percent, was ahead in all 8 after seven minutes at
40 percent, and did best when easy also decided every 6 seconds and left
the player alone for the first two minutes.

1. **Easy's rival builds ships more slowly:** somewhere from 40 to 60
   percent of the normal speed, tuned, with slower decisions and a longer
   peace at the start if they help. A slow beginner should usually win.
   The easy button says in a few plain words that this rival builds
   slowly. On easy, the build speed shown on the rival's planets is the
   true, slower one.
2. **Attacking early on easy** works at least as well as waiting two
   minutes and building a big fleet.
3. **`npm test` plays every level against people,** not only the computer
   against itself. It simulates three, from the rules alone: a careful
   player who gives one order every 4 seconds, sends half from one or more
   planets when that beats what is there, and defends and shields; the
   same player who sends nothing for the first two minutes; and a slow
   beginner who waits 15 seconds, gives one order every 7 seconds from one
   planet at a time, and never defends. On easy it tests that the first
   two win nearly always, that the beginner wins most matches, and that
   attacking early wins at least as often as waiting. For normal and hard
   it only prints the results, for the next round to act on. All of
   `npm test` stays under a minute.
4. **The start screen explains shields:** press and hold still on one of
   your planets.

Normal and hard stay exactly as strong as they are. Existing scenes stay.
Words are at least 26 pixels tall in the game's own size.

Not in round 3, at the player's word: new kinds of ships, upgrades, a
pause button, a slower game speed, a warning when ships are coming, more
maps, and a choice of how many ships to send.

## Round 4: worth stopping to watch

The player wants a before and an after, where the after is a graphical tour de
force: ships you want a closer look at, explosions, zooms and amazing planets.
Push that as far as it goes. The game plays as it does now. What changes is
that someone who sees ten seconds of it over a shoulder asks what it is.

Three agents each drew the same battle, and the player picked one: `look-opus`,
on the branch `look/look-opus`. "The look that was picked", below, says what is
strong in it and what it lacks. The build goes in three steps, and the player
says when the next one starts:

1. **Into the game.** The picked look becomes the game's own drawing, with
   everything a player needs that it does not draw yet.
2. **Finished.** Its parts are taken as far as they go, at the same time.
3. **Released,** once the player has tried it on a phone held sideways.

**Where it is drawn.** `game/draw/gl/` draws the ships in this look, in
`battle.js`. How a ship is drawn in its own file in `game/ships/` is for the
simple look. Under "How the code is laid out", all else holds.

**The match does not change.** Rules, rival, levels, one kind of ship: all
stay. The same seed and orders give the same match, and every test of rounds 1
to 3 still passes as it is written.

**It is still a game on a phone held sideways, played by touch:**

- Who owns each planet, how many ships are there and which planets are
  shielded can be read at a glance, in the thick of a battle, by a colour-blind
  player too. Words are at least 26 pixels tall in the game's own size.
- A drag and the camera never fight. While a match is on, the map stays where
  it is under a finger. Big zooms are for the start, for the end, and for
  moments when no finger is down, and a touch ends one at once.
- It is smooth on an ordinary phone, held sideways. That is about 2100 by 1180
  dots on a recent one. The battle is drawn with at most 1600 by 900 of them,
  and the words and marks over it with every dot the screen has. When frames
  keep coming late the battle drops to 1280 by 720, then to 960 by 540, and
  stays there for the match. In step mode it never drops, and `?dots=full`
  lifts the limit, for filming. It falls back to the simpler look of round 3
  where WebGL2 is missing or fails. `?look=simple` asks for that look, whose
  ships stay as they were.
- For someone whose system asks for less motion there is no shake, no flash
  and no zoom.
- When the last planet falls, it is seen to fall. The end screen waits about two
  seconds, or for a tap.
- Nothing is loaded, compiled or drawn for the first time during a match.
  Every shader, texture and buffer is made, and used once, before the start
  screen takes a tap.

**The ships must look like ships.** This is a must, not a wish:

- A ship has a designed hull with parts you can name, light and shadow across
  it, and engines that glow and leave a trail. A plain triangle, dart or
  arrowhead fails, however good the glow around it.
- The two sides differ in outline as well as colour, so that someone who sees
  no colour can tell them apart at normal play size. It is still one kind of
  ship, with the same numbers on both sides.
- A hull is drawn 20 to 26 of the map's pixels long, 24 to aim for, and at
  most 13 wide, wings and all. Both sides are the same length. Trails and
  glow may reach further, faint enough to see the next ship through.
- They read as ships at that size, not only in a zoom. A zoom may show more.
- Neutral ships take either outline, in grey.
- Ships that circle together hide parts of each other. The rules decide that,
  and the counts on top make up for it.
- Counts, shields and build tags are drawn over ships, never under.
- This is drawing only. Where ships are, how fast they go and what they hit
  stay as the rules have them.

The design is the artist's.

**All of it is ours,** drawn in our own code. WebGL2 and our own shaders are
allowed. "Ours alone" above holds as it is.

### The scenes

`scenes.json` has six moments of one recorded match (`game/recorded.js`):
`wide-battle`, `planet-close`, `planet-taken`, `chain`, `last-planet` and
`ships`, which is a few ships of each side, close and at a phone's size. A
seventh, `crowd`, is 200 ships by the same rules. They are what the before and
after are filmed from, so nobody changes them.
`.github/eyes/see.mjs` plays them (`.github/CHECKS.md`, "Watching it move").

`window.fleets` gains `look(x, y, width)`: from the next draw on, that part of
the map fills the canvas, with none of the corner counts. A close-up is then
drawn as finely as a zoom in play would be. What moves by itself follows the
match's ticks, so a scene still draws the same picture every time.

### How it is scored

An art director gives each of these 1 to 5, from the strips. 3 is a good browser game; 5 is a picture people send to a friend.

1. **Stop and look.** Would one still from this scene make a stranger ask what
   it is?
2. **Weight.** Do things have size, light and force? Does a hit feel like one,
   and does a planet falling feel larger than a ship dying?
3. **Movement.** From one moment to the next, does it build, burst and settle,
   or only blink on and off?
4. **One world.** Do the planets, ships, fire and sky belong together, as one
   hand would have drawn them?
5. **Read at a glance.** At a phone's size, who owns what, how many, and who is
   winning?
6. **Ships.** Scored twice, from `ships-phone.png`: once from its close
   column, once from the column that shows a phone's own dots. A plain
   triangle, dart or arrowhead gets 1 in both. So does a pair of sides that
   differ only in colour. The lower of the two counts.

The fifth and the sixth matter as much as the first. The list says what to
reach, not how.

### The look that was picked

`looks/look-opus/` on the branch `look/look-opus`, at `b8357a36`. The player
chose it from films of the three. The notes here are from those who looked at
it closely since.

**Keep these.** They are why it is worth looking at:

- the sun rising over the huge planet under the battle, and its light raking
  every hull;
- the hulls themselves, blue's twin engines against red's single one;
- the tilted rings of a planet's fall, torn through the dust;
- a sky that goes from cold on blue's side to warm on red's.

**It lacks these.** A player needs them, and they have to win against all that
light:

- the drag: rings round the planets it sends from, lines to the finger, the
  number that will fly;
- shields: the mark round a planet and its time running out, the hold that
  raises one, and the three in each top corner with the next one filling;
- build marks under each planet: one, two or three, how fast, and FULL;
- planets and ships counted in the top corners, in words, and the start and
  end screens.

**It does these badly:**

- A count covers most of a small planet. Two counts in a fight touch each
  other, and explosions wash them out. `look/look-sonnet` hangs each count on
  a badge at its planet's edge, which reads better. Take the idea, not the
  code.
- Blue ships that circle a planet melt into one pale ring.
- On a browser that has never shown it, one frame of `wide-battle` takes about
  a quarter of a second, near 1:38 in the match, and never again. Something is
  used there for the first time.

Not in round 4: sound, a second kind of ship, more maps, a pause button, a
slower speed, or anything that changes who wins.

## What good looks like

A stranger plays it twice. If a thing on the list would not help with that,
it can wait.
