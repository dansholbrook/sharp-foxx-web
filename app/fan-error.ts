// ============================================================================
// WHAT A FAN READS WHEN A REQUEST FAILS. Errors from api.ts are "<status> <server text>"
// so that callers can branch on the status ("404…"). That string is for code. Everything
// a fan page prints goes through here:
//   * the status number comes off ("409 Cards are closed" -> "Cards are closed");
//   * a crash, a lost connection, or text carrying an internal id becomes one plain line;
//   * any other sentence the server wrote for the fan is kept as written.
// ============================================================================
export const PLAIN_FAILURE = 'Something went wrong on our side. Try again in a minute.';
const OFFLINE = 'We couldn’t reach SharpFoxx. Check your connection and try again.';

const BARE_STATUS = /^(unauthorized|forbidden( resource)?|not found|bad request|conflict|internal server error|bad gateway|service unavailable|gateway time-?out|too many requests|unprocessable entity|cannot (get|post|put|patch|delete) .*)?$/i;
const NO_CONNECTION = /^(failed to fetch|load failed|networkerror\b.*)$/i;
const INTERNAL_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function fanError(message: string): string {
  const status = /^([45]\d\d)(?:\s+|$)/.exec(message);
  const text = (status ? message.slice(status[0].length) : message).trim();
  if (NO_CONNECTION.test(text)) return OFFLINE;
  if (status && ['500', '502', '504'].includes(status[1])) return PLAIN_FAILURE;
  if (BARE_STATUS.test(text) || INTERNAL_ID.test(text)) return PLAIN_FAILURE;
  return text;
}
