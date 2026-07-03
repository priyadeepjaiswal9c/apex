import { runDiscovery } from "@/lib/adapters";

/** Refresh the opportunity radar: run all discovery adapters. */
export async function POST() {
  const results = await runDiscovery();
  return Response.json({ results });
}
