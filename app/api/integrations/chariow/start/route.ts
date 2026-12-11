import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { beginChariowMcpAuthorization } from "@/lib/chariow/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=%2Fdashboard%2Fintegrations", request.url));

  const { data: memberships, error: membershipError } = await supabase
    .from("workspace_members")
    .select("workspace_id,role")
    .eq("user_id", user.id)
    .limit(1);

  const membership = memberships?.[0];
  if (membershipError || !membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.redirect(new URL("/dashboard/integrations?chariow_oauth_error=permission", request.url));
  }

  try {
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/+$/, "");
    const authorization = await beginChariowMcpAuthorization(siteUrl);
    const { error } = await supabase.rpc("zenit_create_chariow_mcp_oauth_state", {
      p_state_hash: authorization.stateHash,
      p_metadata: authorization.metadata
    });
    if (error) throw new Error("Could not persist the Chariow OAuth state.");

    return NextResponse.redirect(authorization.authorizationUrl);
  } catch (error) {
    console.error("[ZENIT Chariow MCP OAuth start]", error);
    return NextResponse.redirect(new URL("/dashboard/integrations?chariow_oauth_error=setup", request.url));
  }
}
