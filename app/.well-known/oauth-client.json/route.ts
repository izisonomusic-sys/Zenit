import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://zenit-unv7.onrender.com").replace(/\/+$/, "");
  const metadataUrl = new URL("/.well-known/oauth-client.json", siteUrl).toString();
  const redirectUri = new URL("/api/integrations/chariow/callback", siteUrl).toString();

  return NextResponse.json({
    client_id: metadataUrl,
    client_name: "Zenit",
    application_type: "web",
    client_uri: siteUrl,
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none"
  }, {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
