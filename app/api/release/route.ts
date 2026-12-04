export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { build: process.env.NEXT_PUBLIC_SHADOWFOX_BUILD_ID || null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
