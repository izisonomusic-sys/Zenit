import { NextResponse } from "next/server";
import { Buffer } from "node:buffer";
import { createClient } from "@/lib/supabase/server";
import { hashChariowOAuthState, isTrustedChariowOAuthEndpoint } from "@/lib/chariow/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function returnToDashboard(request: Request, query: string) {
  return NextResponse.redirect(new URL("/dashboard?" + query, request.url));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError = url.searchParams.get("error");

  if (providerError) {
    return returnToDashboard(request, "chariow_oauth_error=denied");
  }
  if (!code || !state || !/^[a-f0-9]{64}$/.test(state)) {
    return returnToDashboard(request, "chariow_oauth_error=state");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login?next=%2Fdashboard", request.url));
  }

  const { data: stateRows, error: stateError } = await supabase.rpc(
    "zenit_consume_chariow_mcp_oauth_state",
    { p_state_hash: hashChariowOAuthState(state) }
  );

  const pending = Array.isArray(stateRows) ? stateRows[0] : stateRows;
  if (stateError || !pending || pending.user_id !== user.id || !pending.metadata) {
    return returnToDashboard(request, "chariow_oauth_error=state");
  }

  const metadata = pending.metadata as Record<string, unknown>;
  const tokenEndpoint = String(metadata.token_endpoint || "");
  const clientId = String(metadata.client_id || "");
  const redirectUri = String(metadata.redirect_uri || "");
  const verifier = String(metadata.code_verifier || "");
  const resource = String(metadata.resource || "");
  const clientSecret = metadata.client_secret ? String(metadata.client_secret) : "";
  const tokenAuthMethod = String(metadata.token_endpoint_auth_method || "none");

  if (
    !isTrustedChariowOAuthEndpoint(tokenEndpoint) ||
    !clientId ||
    !redirectUri ||
    verifier.length < 32 ||
    !resource
  ) {
    return returnToDashboard(request, "chariow_oauth_error=configuration");
  }

  const iss = url.searchParams.get("iss");
  if (metadata.authorization_response_iss_parameter_supported === true &&
      iss !== String(metadata.authorization_server || "")) {
    return returnToDashboard(request, "chariow_oauth_error=issuer");
  }

  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: verifier,
      resource
    });
    const tokenHeaders: Record<string, string> = {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json"
    };
    if (tokenAuthMethod === "client_secret_post" && clientSecret) {
      body.set("client_secret", clientSecret);
    } else if (tokenAuthMethod === "client_secret_basic" && clientSecret) {
      tokenHeaders.authorization = "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64");
    } else if (tokenAuthMethod !== "none") {
      return returnToDashboard(request, "chariow_oauth_error=configuration");
    }

    const tokenResponse = await fetch(tokenEndpoint, {
      method: "POST",
      headers: tokenHeaders,
      body,
      cache: "no-store",
      redirect: "error"
    });

    const token = await tokenResponse.json().catch(() => null);
    if (!tokenResponse.ok || !token?.access_token) {
      console.error("[ZENIT Chariow MCP OAuth token exchange]", {
        status: tokenResponse.status,
        error: token?.error || "invalid_token_response"
      });
      return returnToDashboard(request, "chariow_oauth_error=exchange");
    }

    const expiresAt = token.expires_in
      ? new Date(Date.now() + Number(token.expires_in) * 1000).toISOString()
      : null;

    const tokenPayload = {
      auth_type: "mcp_oauth",
      access_token: String(token.access_token),
      refresh_token: token.refresh_token ? String(token.refresh_token) : null,
      token_type: String(token.token_type || "Bearer"),
      expires_at: expiresAt,
      client_id: clientId,
      client_secret: clientSecret || null,
      token_endpoint_auth_method: tokenAuthMethod,
      token_endpoint: tokenEndpoint,
      authorization_server: String(metadata.authorization_server || ""),
      resource,
      redirect_uri: redirectUri,
      scope: String(token.scope || "")
    };

    const scopes = String(token.scope || "").split(/\s+/).filter(Boolean);
    const { error: saveError } = await supabase.rpc("zenit_save_chariow_mcp_connection", {
      p_workspace_id: pending.workspace_id,
      p_scopes: scopes,
      p_token_payload: tokenPayload
    });

    if (saveError) {
      console.error("[ZENIT Chariow MCP OAuth save]", saveError.message);
      return returnToDashboard(request, "chariow_oauth_error=save");
    }

    // Chariow is synchronized through its own MCP reader, not the generic OAuth cron.
    await supabase.from("integration_connections")
      .update({ next_sync_at: null })
      .eq("workspace_id", pending.workspace_id)
      .eq("provider", "chariow")
      .eq("external_account_id", "chariow-mcp");

    return returnToDashboard(request, "oauth=success&provider=chariow");
  } catch (error) {
    console.error("[ZENIT Chariow MCP OAuth callback]", error);
    return returnToDashboard(request, "chariow_oauth_error=exchange");
  }
}
