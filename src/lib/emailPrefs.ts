// Unsubscribe links in lifecycle emails (migration 094). The token is a random uuid per member that only the
// emails carry; reading or changing a preference needs it. Pure helpers, shared by the page and the route.

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseEmailPrefToken(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  return TOKEN.test(value) ? value.toLowerCase() : null;
}
