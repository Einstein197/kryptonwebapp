// Pure flavor content - fictional Kryptonville companies for the news
// ticker's stock-quote items. No gameplay logic reads this.
export interface StockTicker {
  symbol: string;
  name: string;
}

export const STOCK_TICKERS: StockTicker[] = [
  { symbol: "HEN", name: "Henhouse Holdings" },
  { symbol: "WOOL", name: "WoolWorks Sheep Co." },
  { symbol: "TRF", name: "Truffle Bros." },
  { symbol: "MOO", name: "MooDairy Co-op" },
  { symbol: "SHOE", name: "Horseshoe Futures" },
  { symbol: "GRN", name: "Kryptonville Grain Exchange" },
  { symbol: "MILL", name: "Feed Mill Holdings" },
  { symbol: "SILO", name: "Silo Systems Inc." },
  { symbol: "WELL", name: "Kryptonville Waterworks" },
  { symbol: "GOLD", name: "Golden Crop Futures" },
];

export interface StockQuote {
  symbol: string;
  name: string;
  changePercent: number;
}

export function randomStockQuote(): StockQuote {
  const ticker = STOCK_TICKERS[Math.floor(Math.random() * STOCK_TICKERS.length)];
  const magnitude = Math.random() * 9.8 + 0.2;
  const direction = Math.random() < 0.5 ? -1 : 1;
  return { symbol: ticker.symbol, name: ticker.name, changePercent: Math.round(magnitude * direction * 10) / 10 };
}
