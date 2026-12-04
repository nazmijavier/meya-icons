// Aggregate interactions for the free kit in Workers Logs. No visitor identifier.
export async function POST(request) {
  const url = new URL(request.url);
  const event = url.searchParams.get("event");
  if (request.headers.get("Origin") !== url.origin || !["view", "figma", "checkout"].includes(event)) {
    return new Response(null, { status: 400 });
  }
  console.log(JSON.stringify({ campaign: "navigation-kit", event }));
  return new Response(null, { status: 204 });
}
