// WebSocket close codes in log lines (BuzzerCore `WebSocketCloseCode`).

const MEANINGS: Readonly<Record<number, string>> = {
  1000: 'normal closure',
  1001: 'going away: tab closed, reloaded or navigated away',
  1002: 'protocol error',
  1003: 'unsupported data',
  1005: 'no status code',
  1006: 'abnormal closure',
  1007: 'invalid payload',
  1008: 'policy violation',
  1009: 'message too big',
  1011: 'internal error',
}

/** "1001 going away: tab closed, reloaded or navigated away", "code 4321" or "no status code". */
export function describeCloseCode(code: number | undefined): string {
  if (code === undefined) return 'no status code'
  const meaning = MEANINGS[code]
  return meaning === undefined ? `code ${code}` : `${code} ${meaning}`
}
