// Entry point for make.fun's grader: `node /bot/main.ts`, agent-fun/bars-replay/v1 on stdin/stdout.
import { runBars } from './vendor/makefun-bars.ts';
import { HalfPercentRide } from './strategy.ts';

const bot = new HalfPercentRide();
await runBars({
  onBatch(state, batch) {
    return bot.onBatch(state, batch);
  },
  onDone(state, done) {
    // diagnostics go to stderr only: stdout carries the protocol replies
    console.error(`half-percent-ride: ${done.reason}, last session ${bot.session} with ${bot.fills} fills, equity ${state.equity} quote units`);
  },
});
