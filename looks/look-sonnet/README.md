# look-sonnet

The recorded match, drawn in WebGL2 with our own shaders and models.

- Blue's **Warden**: hammer bow, armoured midship, swept wings, two engine pods (two trails).
- Red's **Reaver**: two claws past the bow, armoured heart with a reactor eye, one great drive (one trail).
- Worlds are painted once at the start and lit by one far sun; a failing world splits with light and bursts.
- A dying ship flashes, burns in its side's colour and breaks in two.

`index.html?scene=wide-battle` plays it; add `&step=1` to drive it through `window.fleets`.

| file | what |
| --- | --- |
| `main.js` | the match, the clock, `window.fleets` |
| `render.js` | the passes of a frame |
| `shaders.js` | every shader |
| `mesh.js` | the two hulls |
| `fx.js` | what is remembered between ticks |
