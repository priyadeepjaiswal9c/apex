import { buildFeed } from "@/lib/feed";
import { getOrSeedProfile, profileData } from "@/lib/profile";

/** ODYSSEY content feed — the one locked cross-project contract. */
export async function GET() {
  const profile = await getOrSeedProfile();
  const feed = buildFeed(profileData(profile));
  return Response.json(feed, {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
