# Backlog

- A scene with a FULL planet. No picture shows the FULL tag yet.
- Have the rival use shields more often, so that the recharge time matters; then tune it again.
- Normal and hard: all three simulated people lost every match (0/8). Decide whether normal should be winnable by a careful player.
- A scene showing easy's slower build pips (needs `scenes.json` and `game/scenes.js`).
- `npm test` takes about 33 s on GitHub and 84 s in the sandbox. In `makeApi` (`game/rules/match.js`), a plain `tick` field instead of the getter cut a match's processor time by about 25% in a trial, with six matches ending the same.
- The Easy button says "Rival is slow"; "builds slowly" would need a new button layout.
- reviewer-luna trial, skipped in round 3.

## Left from round 4
- On a real phone: how long loading takes (it grew by about 4 s on a machine with no graphics card), whether it is smooth, and whether one frame still stalls near 1:38. No agent has a phone, and that stall was never reproduced.
- `battle.js`: blue ships piled up in `chain` still run together. In the densest red pile only the jaw tips of the hulls behind show.
- `battle.js`: a red ship that reaches a planet after the match has ended may overlap its neighbours wrongly (found by reading, not seen).
- `worlds.js`: the won planet takes about 3 s after the end screen's words to slide clear of the buttons.
- `worlds.js`: four neutral planets peep out behind the start screen's title and buttons.
- Close up, a soft glow in the old owner's colour stays at a planet's edge for about a quarter of a second after a capture (not `marks.js`).
- `marks.js`: red's teeth nearly vanish into the glow just before its planet falls. The top planets' counts sit close under the corner words.
- The 200-ship speed test shares the processors with the matches now: up to 1.34 ms a tick against its limit of 4. If it ever fails at random, look there first.
