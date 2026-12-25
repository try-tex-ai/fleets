# Notes

## Player
- Round 1 request (the player): "Build round 1 of BRIEF.md." No likes or dislikes said yet.

- Round 2 (the player): the game is "fun", but eight kinds of ships would be "too chaotic to manage". Keep one kind of ship and add no upgrades. Wanted: shields, Easy/Normal/Hard, build speed shown on every planet, a clear "each drag sends half" hint, and play on a phone held sideways. Said no to: an incoming warning, pause, a slower speed, and choosing how many ships to send.
- Never write a person's name or email in this public repo; say "the player". Every task to an agent says the same.

## Decisions (round 4)
- The picked look (`look-opus`) is the game's own drawing, in three steps at the player's word: into the game (#24), finished (#25 to #33), released.
- `game/draw/gl/` has a file for each part, so three artists could work at once: `marks.js`, `worlds.js`, `battle.js`. `index.js` holds what each is given. Round 3's drawing stays as the simple look (`?look=simple`, no WebGL2, or a lost context).
- The rules, the rival and the levels did not change.
- The player tried step 1 on a phone, won on easy and said it "looks very cool", but the line while sending ships was hard to see and the numbers maybe too small. So in #26 the map dims under a thick arrow that stops short of the finger, and counts went from 28 to 40 px and stand clear of circling ships.
- Ships launch straight across their planet in the rules. That stays; the drawing hides them behind the planet they leave (#25).
- No zoom during a match: the player needs the whole map. The camera moves only at the start and the end, and a touch ends a zoom for good (#27, #29, #33).
- When frames keep coming late the battle drops to fewer dots and stays there until the page is reloaded, not only for the match as `BRIEF.md` says. Kept on purpose, so that a slow phone does not stutter again at each start. The player was told.
- `npm test`: 122 tests. #30 took its median on GitHub from 42 s to 33 s without testing less; about 84 s in the 2-core sandbox.
- After the art director's one look at the whole, three repairs were made (#31, #32, #33). The player then wanted to move on, so the whole was not scored again.

### The art director's last scores
Of the whole of main at 6b53bc2, before the three repairs. 1 to 5.

| Scene | Stop and look | Weight | Movement | One world | Read at a glance | Ships |
| --- | --- | --- | --- | --- | --- | --- |
| wide-battle | 4 | 4 | 4 | 5 | 5 | 4 |
| planet-close | 5 | 4 | 4 | 5 | 5 | 4 |
| planet-taken | 5 | 5 | 5 | 5 | 4 | 4 |
| chain | 4 | 4 | 4 | 4 | 4 | 3 |
| last-planet | 5 | 5 | 5 | 5 | 4 | 4 |
| ships | 4 | 4 | 4 | 4 | - | 3 |
| crowd | 4 | 4 | 4 | 5 | 5 | 4 |
| start screen | 3 | - | 4 | 4 | 4 | - |
| end screen | 3 | - | 4 | 4 | 5 | - |

The repairs went after the 3s, and each passed the art director's look at its own pull request.

## Decisions (round 3)
- BRIEF.md's Round 3 section was replaced with the player's plan (PR #18), with a person's permission.
- Easy (#20): the rival's side builds at 40% speed (`buildRate`, a real rule of the match; a planet builds at its current owner's rate), decides every 360 ticks, no shields, leaves the player's home alone for 2 min. Chosen because at 50% the slow beginner won 1 of 8 and at 45% 5 of 8; at 40% 8 of 8. A 3-minute peace changed nothing.
- Normal and hard: unchanged. 70 fingerprinted matches are identical on main and on #20. Self-play stays blue 18 / red 22; hard beats normal 20/20. Normal now beats easy 20/20 (16/20 before).
- Simulated people (`test/people.js`, `test/people.test.js`, `tools/people-vs-rival.js`): careful, waiting (nothing for 2 min) and slow beginner. Easy asserts careful and waiting ≥ 5/6, beginner > half, careful ≥ waiting. Normal and hard only print.
- Wins (tools, full matches): easy careful 16/16, waiting 16/16, beginner 16/16 (4.7–8.0 min, median 4.95). Normal 0/8 for all three. Hard 0/8 for all three. Normal and hard are far too strong for these people: next round's question.
- The beginner sends half of its fullest planet to the nearest planet it does not own, without counting what is there; with that reading round 2's easy reproduces the player's numbers (0/8, 1/8, 0/8).
- Build pips: on a slowed side each pip is only partly bright. No scene shows it (unit test only).
- Start screen (#19): a shield line, and the Easy button's second line "Rival is slow". "Rival builds slowly" needed 300 px buttons, which covered the edge planets.
- `npm test`: 73 tests, about 30 s on GitHub, 55 s in the 2-core sandbox, 1 m 28 s on the reviewer's machine.
- The reviewer-luna trial was skipped this round to save credit, at the operator's budget limit.

## Decisions (round 2)
- BRIEF.md changed at the player's word (PR #10): round 2 is now shields, levels, build speed and phone play, and the kinds-of-ships lines are gone.
- Shields (#12, #15): hold still on your own planet for 500 ms (moving more than 12 px cancels) to raise one. It lasts 15 s and halves damage to that side's ships there. Start with 2, hold up to 3, get one back every 60 s. 8 shielded defenders hold against 10 attackers; 20 attackers still take the planet.
- Recharge tuning (`tools/tune-shields.js`): 45, 60 and 90 s gave the same gap at 3 min (0.463) and nearly the same match lengths (47, 48 and 48 of 60 lasting 3–5 min). Kept 60 s. It barely matters because the rival raises about one shield a match.
- Levels (#14): easy decides every 180 ticks, has no shields and leaves your home alone until 2 min. Normal decides every 100 ticks. Hard decides every 40 ticks and uses shields. Tests: hard beats normal 20/20 and normal beats easy 16/20. At normal, self-play is blue 18 / red 22.
- Build speed (#13): 1–3 pips under each planet, and a solid FULL tag when the planet is full.
- Phone: text is at least 26 px at game size and buttons are at least 100 px tall. The scenes now include `start` and `shield`.
- `npm test`: 62 tests, about 48 s locally and 38 s on GitHub.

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

## Round 2 trial: reviewer-luna against the reviewer (PRs #11–#15, each at the commit it was first opened at)
- #11 start screen: the reviewer sent it back because the Play again button was too short; reviewer-luna missed that. Reviewer-luna sent it back because the levels change nothing, but that was the plan: #14 made the levels work. It did not look at the pictures because the PR had moved past that commit.
- #12 shield rules: both approved.
- #13 build speed: both found the pips too small and the FULL tag unclear. Only the reviewer found the FULL tag covered and no picture of a full planet.
- #14 rival levels: the reviewer approved. Reviewer-luna sent it back because the browser never passes the level, which was #11's part.
- #15 shields on screen: reviewer-luna approved. A second commit after opening (the next shield's icon shows its recharge) was probably a send-back from the reviewer.
- Verdict: the reviewer is better for now. Reviewer-luna judges each PR alone, so it sends back work that was split across PRs on purpose, and it skips the pictures. If it reviews again, its task should say which other PRs carry the rest of the work, and that it may use main's pictures.
