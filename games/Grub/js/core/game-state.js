
export const GameState = {
  current: 'menu',

  set(state) {
    this.current = state;
  },

  is(state) {
    return this.current === state;
  }
};
