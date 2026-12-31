const PROFILE_URL = "https://www.free4talk.com/external-app-client.html";

export type ProfileType = "name" | "avatar";

export function profileUrl(
  type: ProfileType,
  participantId: string,
  params: Record<string, string> = {},
): string {
  const url = new URL(PROFILE_URL);
  url.searchParams.set("type", type);
  url.searchParams.set("id", participantId);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}