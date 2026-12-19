// Survival quiz levels: each level is faster (less time) and worth more.
export const QUIZ_MAX_LEVEL = 3;
export const QUIZ_SCENES_PER_LEVEL = 3;
export function quizLevelConfig(level: number) {
  const l = Math.max(1, Math.min(QUIZ_MAX_LEVEL, Math.floor(level)));
  return {
    level: l,
    secondsPerQuestion: l === 1 ? 30 : l === 2 ? 20 : 12,
    basePoints: l * 10,
    unlock: l === 1 ? 'Learn the basics' : l === 2 ? '⏱️ Faster timer + streak bonus' : '🔥 12-second lightning round + big time bonus',
  };
}
/** Correct answer: base + 1 point per second left (level 2+) + streak bonus. */
export function quizScore(level: number, secondsLeft: number, streak: number) {
  const cfg = quizLevelConfig(level);
  return cfg.basePoints + (level >= 2 ? Math.max(0, Math.floor(secondsLeft)) : 0) + (level >= 2 ? Math.min(20, streak * 5) : 0);
}
