import { vi } from "vitest";

export interface MockResponse<T = unknown> {
  data: T | null;
  error: unknown | null;
  count?: number | null;
}

type ResponseConfig = MockResponse | MockResponse[];

export function makeDbMock(
  tableResponses: Record<string, ResponseConfig>,
  rpcResponses: Record<string, ResponseConfig> = {}
) {
  const callCounts: Record<string, number> = {};
  const rpcCallCounts: Record<string, number> = {};

  function nextResponse(table: string): MockResponse {
    const config = tableResponses[table] ?? { data: null, error: null };
    if (!Array.isArray(config)) return config;
    const i = callCounts[table] ?? 0;
    callCounts[table] = i + 1;
    return config[Math.min(i, config.length - 1)];
  }

  function nextRpcResponse(fn: string): MockResponse {
    const config = rpcResponses[fn] ?? { data: null, error: null };
    if (!Array.isArray(config)) return config;
    const i = rpcCallCounts[fn] ?? 0;
    rpcCallCounts[fn] = i + 1;
    return config[Math.min(i, config.length - 1)];
  }

  function chain(table: string) {
    const response = nextResponse(table);
    const builder: Record<string, unknown> = {};
    const methods = [
      "select",
      "insert",
      "update",
      "delete",
      "upsert",
      "eq",
      "neq",
      "in",
      "not",
      "or",
      "is",
      "gte",
      "lte",
      "gt",
      "lt",
      "order",
      "limit",
      "range",
    ];
    for (const m of methods) builder[m] = vi.fn(() => builder);
    builder.single = vi.fn(() => Promise.resolve(response));
    builder.maybeSingle = vi.fn(() => Promise.resolve(response));
    builder.then = (resolve: (v: MockResponse) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject);
    return builder;
  }

  return {
    from: vi.fn((table: string) => chain(table)),
    rpc: vi.fn((fn: string) => Promise.resolve(nextRpcResponse(fn))),
    callCounts,
    rpcCallCounts,
  };
}
