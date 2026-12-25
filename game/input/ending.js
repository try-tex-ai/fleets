// The end of a match, before the end screen: the last planet is seen to fall
// for END_WAIT ticks, or until a tap.
//
//   const ending = createEnding();
//   ending.tick(over), after every tick     -> true once: show the end screen
//   ending.tap(over), when a finger goes down -> the same
//   ending.waited: ticks since the match ended, 0 before
//   ending.clear(): a new match

export const END_WAIT = 120; // two seconds

export function createEnding() {
  let shown = false;
  const show = () => { shown = true; return true; };
  return {
    waited: 0,
    tick(over) {
      if (!over || shown) return false;
      return ++this.waited >= END_WAIT && show();
    },
    tap(over) {
      return Boolean(over) && !shown && show();
    },
    clear() {
      shown = false;
      this.waited = 0;
    },
  };
}
