export const dynamic = "force-dynamic";

// Open Vault tabs always check the current deployment instead of a cached manifest.
export function GET() {
  return Response.json(
    { build: process.env.NEXT_PUBLIC_SHADOWFOX_BUILD_ID || null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
