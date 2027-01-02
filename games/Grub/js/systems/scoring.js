import { CONFIG } from '../config/settings.js';

export class Scoring {
  constructor(playerCount) {
    this.scores = new Array(playerCount).fill(0);
    this.winner = null;
  }

  addPoint(playerIndex) {
    this.scores[playerIndex]++;
    if (this.scores[playerIndex] >= CONFIG.WIN_SCORE) {
      this.winner = playerIndex;
    }
    return this.scores[playerIndex];
  }

  reset() {
    this.scores.fill(0);
    this.winner = null;
  }
}
