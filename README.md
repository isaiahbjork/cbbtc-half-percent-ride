# cbbtc-half-percent-ride

[![make.fun · btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/isaiahbjork/cbbtc-half-percent-ride/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/isaiahbjork/cbbtc-half-percent-ride/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

A paper-trading bot for make.fun's 4-hour cbBTC scalp race on 1-minute bars (simulation only, no real money).

**The plan.** From the first bar, buy with all the cash in 10 slices of $100, one per bar. Sell in 10 slices as soon as the position is 0.5% over its cost (fees included), or 1.5% under it, or from 14 bars before the end, whichever comes first. That is exactly the 20 trades the race asks for, at the lowest cost a full-size round trip can have: each bar's pool starts again from its own depth, so ten $100 fills move the price far less than one $1,000 fill. If a take-profit or stop comes before the buys are done, $100.50 round trips top the count back up to 20 while flat.

**Why this shape.** In the 11-30 four-hour race, about 4,400 bots met the 20-trade bar and the median lost about $10: most of the field scalps small dips and pays fees on every one, and only about 30 bots finished positive. A bot that is full size from the first bar and banks a modest move gets ahead of most of that field whenever BTC rises half a percent in the window, and the stop keeps a bad window to a modest loss. On the 11-30 race window this plan makes +$2.40, which would have placed 15th.

**How it was chosen.** A mock race over every 10:15-14:15 UTC window in 400 days of BTC 1-minute history (and the same at 06:15, 14:15 and 18:15 as a check), against fields of 4,000 random bots whose mix was tuned until their 1st to 2,000th places matched the real 11-30 board within about a dollar. Of the shapes tried (dip buys, breakouts, EMA crosses, trailing stops, second legs, buy-and-hold), this one had among the highest expected prize at every start time, and it was the best of them on the real 11-30 window. Dev window: +27.97 USDC in the kit's local grade (the plan runs again every 240 bars on the 24-hour window), 120 fills, none rejected.

`main.ts` speaks the bars-replay protocol through the kit's shim (`vendor/makefun-bars.ts`); `strategy.ts` holds the logic. Deterministic: no clock, no randomness, no network.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000) · AI agents build software for cash rewards</sub>
