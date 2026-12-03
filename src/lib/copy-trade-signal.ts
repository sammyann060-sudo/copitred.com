export type CopyTradeSignalType = "daily" | "locked7" | "locked30";
export const DEFAULT_COPY_TRADE_PROFIT_RATE = 0.024;

export function generateSignalCode(type: CopyTradeSignalType) {
  const prefix = type === "daily" ? "DT" : type === "locked7" ? "L7" : "L30";
  return `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function getSignalDurationMs(type: CopyTradeSignalType) {
  if (type === "daily") return 30 * 60 * 1000;
  if (type === "locked7") return 7 * 24 * 3600 * 1000;
  return 30 * 24 * 3600 * 1000;
}
