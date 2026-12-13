// A random id this browser keeps, sent with email-code requests for the API's
// per-device limit (sharp-foxx-api src/modules/join/email-codes.ts). Corroboration,
// never identity: clearing storage just makes a new one. undefined when storage is
// unavailable (private mode), which the API accepts.
export function deviceId(): string | undefined {
  try {
    let id = window.localStorage.getItem('sf-device-id');
    if (!id) { id = crypto.randomUUID(); window.localStorage.setItem('sf-device-id', id); }
    return id;
  } catch { return undefined; }
}
