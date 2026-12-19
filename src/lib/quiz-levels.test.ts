import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { quizLevelConfig, quizScore } from './quiz-levels';
import { GAMES } from './survival-game';
describe('quiz levels', () => {
  it('timer gets faster and points rise per level', () => {
    assert.ok(quizLevelConfig(3).secondsPerQuestion < quizLevelConfig(1).secondsPerQuestion);
    assert.ok(quizScore(3, 10, 2) > quizScore(1, 10, 2));
  });
  it('every game has 3 levels of 3 scenes', () => {
    for (const g of GAMES) assert.equal(g.scenes.length, 9);
  });
});
