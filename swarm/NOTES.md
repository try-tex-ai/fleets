# Notes

## Player
- Round 1 request (cliff@meetglen.ai): "Build round 1 of BRIEF.md." No likes or dislikes said yet.

## Decisions (round 1)
- Layout: rules in `game/rules/` (API at the top of `game/rules/index.js`), ships in `game/ships/`, rival in `game/rival.js`, screen in `game/main.js`, `game/draw/`, `game/input/`, scenes scripted in `game/scenes.js`. Scenes use fixed scripted orders, never the rival, so they never change when the rival does.
- The one map, `mirror`, is a mirror image for both sides. The rules treat both sides as mirror images (`test/mirror.test.js`). Any rule that favours one side fails it.
- Fairness (PR #8): over seeds 1–40, rival vs rival went from blue 6 / red 34 to blue 19 / red 21. The median match went from 1.7 min to 3.8 min, and 35 of 40 matches last 3–5 min.
- Basic ship: `fighter`, now speed 50 and cost 12. Planets have `build` (the kind they make), `twin` and `made`.
- `npm test` takes about 40 s of its 1-minute budget. Round 2's 8 × 30 balance matches will need a cheaper simulation or a smaller sample.
- The game has not been played by hand in a browser by any agent (no Chrome in the sandbox). Only the scene pictures were seen.

## Round 1 trial: the Mender (heals friends within 40 px; weak in combat)
- ship-coder-haiku (#7) did better. It heals smoothly at 2 hp/s, matching the "few hp per second" asked. It tests every case, including that the Mender does not heal itself, and it opened a new branch rather than overwrite #6's. Got wrong: the hollow-ring drawing may be faint, and its tests use a stand-in API rather than a real match.
- ship-coder-luna (#6): heals 1 hp in one lump each second, below what was asked. It draws a black cross on a filled disc, which may be hard to see on the dark map. It does not test self-healing, and its tests use a stand-in API too.
- Sent back: neither (one commit each, approved first time). The approvals were reported by the coders and do not show as GitHub reviews.
- Both closed. #7 is the first ship of round 2.
