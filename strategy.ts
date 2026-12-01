// Half-percent ride: a 4-hour cbBTC plan for make.fun's 1-minute scalp race (paper money only).
//
// Each 240-bar session (the race is exactly one; a longer window, like the 24-hour dev window, runs
// the plan again every 240 bars):
//   1. From the session's first bar, buy with all the cash in 10 equal slices, one per bar.
//   2. Sell in 10 slices once the position is 0.5% over its cost (fees included), or 1.5% under it,
//      or from 14 bars before the session's last bar, whichever comes first.
//   3. If the session still has fewer than 20 fills, top it up with $100.50 round trips while flat.
// Fills are counted from the batch reports, so a rejected slice is simply sent again next bar.
// No clock, no randomness, no network: the same bars always give the same orders.

import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

export const SYMBOL = 'CBBTC';
export const SESSION_BARS = 240;
export const SLICES_IN = 10;
export const SLICES_OUT = 10;
export const TAKE_PROFIT_BPS = 50n;
export const STOP_LOSS_BPS = 150n;
export const EXIT_LEAD = 14;
export const MIN_TRADES = 20;

const USDC = 1_000_000n;
const MIN_BUY = 100n * USDC;
const SAFE_NOTIONAL = 100n * USDC + 500_000n; // $100.50: a slice that stays over the $100 floor
const BUY_SLIPPAGE_BPS = 300;
const SELL_SLIPPAGE_BPS = 10_000;

type Phase = 'wait' | 'buy' | 'hold' | 'sell' | 'done';

export class HalfPercentRide {
  phase: Phase = 'wait';
  session = -1;
  fills = 0;         // filled orders of this session (the window's closing flatten never counts)
  buysFilled = 0;
  sellsFilled = 0;
  slicesIn = 0;
  sliceCash = 0n;
  sliceQty = 0n;
  fillerOpen = false;
  firstClose = -1;

  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    if (this.firstClose < 0) this.firstClose = state.hello.first_close_ms;
    const bar = Math.round((batch.t - this.firstClose) / 60_000);
    const session = Math.floor(bar / SESSION_BARS);
    const left = SESSION_BARS - 1 - (bar % SESSION_BARS); // batches after this one in the session

    for (const f of batch.fills) {
      if (f.status !== 'filled' || f.client_id.startsWith('_')) continue;
      this.fills++;
      if (f.client_id.includes('-in-')) this.buysFilled++;
      if (f.client_id.includes('-out-')) this.sellsFilled++;
    }
    if (session !== this.session) this.startSession(session, state);

    const close = state.close(SYMBOL);
    if (close === null) return [];
    const pos = state.positions.get(SYMBOL);
    const qty = pos?.qty ?? 0n;
    const cost = pos?.cost ?? 0n;
    const cash = state.cash;
    const id = (kind: string) => `hpr-${batch.seq}-${kind}-${this.session}`;

    // the filler's buy came in: sell it straight back
    if (this.fillerOpen) {
      this.fillerOpen = false;
      if (qty > 0n) return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SELL_SLIPPAGE_BPS, client_id: id('fill-sell') }];
    }

    if (this.phase === 'wait' && left > EXIT_LEAD + SLICES_IN + 2 && cash >= MIN_BUY) {
      const n = cash / MIN_BUY;
      this.slicesIn = Number(n < BigInt(SLICES_IN) ? n : BigInt(SLICES_IN));
      this.sliceCash = cash / BigInt(this.slicesIn);
      this.phase = 'buy';
    }

    if ((this.phase === 'buy' || this.phase === 'hold') && qty > 0n) {
      const value = state.value(SYMBOL, qty, close);
      const gainBps = ((value - cost) * 10_000n) / cost;
      if (gainBps >= TAKE_PROFIT_BPS || gainBps <= -STOP_LOSS_BPS || left <= EXIT_LEAD) {
        this.phase = 'sell';
        this.sellsFilled = 0;
        this.sliceQty = qty / BigInt(SLICES_OUT);
      }
    }

    if (this.phase === 'buy') {
      const remaining = this.slicesIn - this.buysFilled;
      if (remaining <= 0 || cash < MIN_BUY) {
        this.phase = 'hold';
        return [];
      }
      const spend = remaining === 1 || cash < this.sliceCash ? cash : this.sliceCash;
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: BUY_SLIPPAGE_BPS, client_id: id('in') }];
    }

    if (this.phase === 'sell') {
      if (qty === 0n) {
        this.phase = 'done';
      } else {
        const floorQty = this.qtyWorth(state, SAFE_NOTIONAL, close);
        let q = this.sliceQty > floorQty ? this.sliceQty : floorQty;
        if (SLICES_OUT - this.sellsFilled <= 1 || q >= qty || left <= 1) q = qty;
        return [{ side: 'sell', symbol: SYMBOL, qty: q, max_slippage_bps: SELL_SLIPPAGE_BPS, client_id: id('out') }];
      }
    }

    if (this.phase === 'done' && this.fills < MIN_TRADES && qty === 0n && left > 1 && cash >= SAFE_NOTIONAL) {
      this.fillerOpen = true;
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: SAFE_NOTIONAL, max_slippage_bps: BUY_SLIPPAGE_BPS, client_id: id('fill-buy') }];
    }
    return [];
  }

  startSession(session: number, state: BarsState): void {
    this.session = session;
    this.fills = 0;
    this.buysFilled = 0;
    this.sellsFilled = 0;
    this.fillerOpen = false;
    const held = state.positions.get(SYMBOL)?.qty ?? 0n;
    this.phase = held > 0n ? 'sell' : 'wait';
    if (held > 0n) this.sliceQty = held / BigInt(SLICES_OUT);
  }

  /** The smallest quantity worth at least `notional` quote units at `price`. */
  qtyWorth(state: BarsState, notional: bigint, price: bigint): bigint {
    const s = state.symbols.get(SYMBOL)!;
    const scale = 10n ** BigInt(s.qty_scale + s.price_scale);
    const quote = 10n ** BigInt(state.hello.capital.quote_scale);
    const den = price * quote;
    return (notional * scale + den - 1n) / den;
  }
}
