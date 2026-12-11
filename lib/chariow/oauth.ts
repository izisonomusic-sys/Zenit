import { createHash, randomBytes } from "node:crypto";

export const CHARIOW_MCP_ENDPOINT = "https://mcp.chariow.com/public";
const REDIRECT_PATH = "/api/integrations/chariow/callback";

type ResourceMetadata = {
  resource?: string;
  authorization_servers?: string[];
  scopes_supported?: string[];
};

type AuthorizationServerMetadata = {
  issuer?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
  registration_endpoint?: string;
  scopes_supported?: string[];
  authorization_response_iss_parameter_supported?: boolean;
  client_id_metadata_document_supported?: boolean;
};

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function codeChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

function isTrustedChariowUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "chariow.com" || url.hostname.endsWith(".chariow.com"));
  } catch {
    return false;
  }
}

function resourceMetadataCandidates(issuer: string) {
  const url = new URL(issuer);
  const path = url.pathname.replace(/^\/+|\/+$/g, "");
  const pathAware = new URL(
    "/.well-known/oauth-protected-resource" + (path ? "/" + path : ""),
    url.origin
  ).toString();

  return [
    pathAware,
    new URL("/.well-known/oauth-protected-resource", url.origin).toString(),
    new URL((path ? "/" + path : "") + "/.well-known/oauth-protected-resource", url.origin).toString()
  ];
}

function authorizationMetadataCandidates(issuer: string) {
  const url = new URL(issuer);
  const path = url.pathname.replace(/^\/+|\/+$/g, "");
  return [
    new URL("/.well-known/oauth-authorization-server" + (path ? "/" + path : ""), url.origin).toString(),
    new URL((path ? "/" + path : "") + "/.well-known/oauth-authorization-server", url.origin).toString()
  ];
}

function parseResourceMetadataChallenge(value: string | null) {
  if (!value) return null;
  const match = value.match(/resource_metadata="([^"]+)"/i) ||
    value.match(/resource_metadata=([^,\s]+)/i);
  if (!match?.[1]) return null;
  return match[1].replace(/^"|"$/g, "");
}

async function fetchJson(url: string, init?: RequestInit) {
  if (!isTrustedChariowUrl(url)) throw new Error("Chariow OAuth discovery returned an untrusted URL.");
  const headers = new Headers({ "MCP-Protocol-Version": "2025-03-26", accept: "application/json" });
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(url, { ...init, headers, cache: "no-store", redirect: "error" });
  const body = await response.text();
  let json: any = null;
  try { json = body ? JSON.parse(body) : null; } catch { /* parsed below as a protocol error */ }
  if (!response.ok) throw new Error("Chariow OAuth discovery returned HTTP " + response.status);
  if (!json || typeof json !== "object") throw new Error("Chariow OAuth discovery returned invalid metadata.");
  return json;
}

async function discoverResourceMetadata(): Promise<ResourceMetadata> {
  const probe = await fetch(CHARIOW_MCP_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "Zenit", version: "1.0.0" }
      }
    }),
    cache: "no-store",
    redirect: "error"
  }).catch(() => null);

  const challengeUrl = parseResourceMetadataChallenge(probe?.headers.get("www-authenticate") || null);
  const candidates = [
    ...(challengeUrl ? [challengeUrl] : []),
    ...resourceMetadataCandidates(CHARIOW_MCP_ENDPOINT)
  ];

  for (const candidate of [...new Set(candidates)]) {
    try {
      const metadata = await fetchJson(candidate) as ResourceMetadata;
      if (Array.isArray(metadata.authorization_servers) && metadata.authorization_servers.length) {
        return metadata;
      }
    } catch {
      // Try the next standard discovery location.
    }
  }

  throw new Error("Chariow n'a pas publié ses métadonnées OAuth sur les chemins MCP standards.");
}

async function discoverAuthorizationServer(issuer: string): Promise<AuthorizationServerMetadata> {
  if (!isTrustedChariowUrl(issuer)) throw new Error("Chariow OAuth issuer is not trusted.");
  for (const candidate of authorizationMetadataCandidates(issuer)) {
    try {
      const metadata = await fetchJson(candidate) as AuthorizationServerMetadata;
      if (metadata.authorization_endpoint && metadata.token_endpoint) {
        if (!isTrustedChariowUrl(metadata.authorization_endpoint) || !isTrustedChariowUrl(metadata.token_endpoint)) {
          throw new Error("Chariow OAuth metadata contains an untrusted endpoint.");
        }
        if (metadata.registration_endpoint && !isTrustedChariowUrl(metadata.registration_endpoint)) {
          throw new Error("Chariow OAuth registration endpoint is not trusted.");
        }
        return {
          ...metadata,
          issuer: metadata.issuer || issuer,
          registration_endpoint: metadata.registration_endpoint || new URL("/register", new URL(issuer).origin).toString()
        };
      }
    } catch {
      // Try the next standard issuer metadata location.
    }
  }
  // MCP authorization specifies these fallback paths when RFC 8414 metadata is absent.
  const base = new URL(issuer);
  const origin = base.origin;
  return {
    issuer,
    authorization_endpoint: new URL("/authorize", origin).toString(),
    token_endpoint: new URL("/token", origin).toString(),
    registration_endpoint: new URL("/register", origin).toString()
  };
}

export async function beginChariowMcpAuthorization(siteUrl: string) {
  const redirectUri = new URL(REDIRECT_PATH, siteUrl).toString();
  const state = randomBytes(32).toString("hex");
  const verifier = randomBytes(48).toString("base64url");

  const resourceMetadata = await discoverResourceMetadata();
  const issuer = resourceMetadata.authorization_servers?.[0];
  if (!issuer) throw new Error("Chariow n'a pas annoncé de serveur d'autorisation.");
  const authMetadata = await discoverAuthorizationServer(issuer);

  let clientId = "";
  let clientSecret: string | null = null;
  let tokenEndpointAuthMethod = "none";

  if (authMetadata.client_id_metadata_document_supported === true) {
    clientId = new URL("/.well-known/oauth-client.json", siteUrl).toString();
  } else {
    if (!authMetadata.registration_endpoint) throw new Error("Chariow OAuth ne propose ni Client ID Metadata Documents ni enregistrement dynamique.");
    const registration = await fetchJson(authMetadata.registration_endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        client_name: "Zenit",
        application_type: "web",
        client_uri: siteUrl,
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none"
      })
    });
    clientId = String(registration.client_id || "");
    clientSecret = registration.client_secret ? String(registration.client_secret) : null;
    tokenEndpointAuthMethod = String(registration.token_endpoint_auth_method || "none");
    if (!clientId) throw new Error("Chariow n'a pas retourné de client_id après l'enregistrement dynamique.");
  }

  const resource = String(resourceMetadata.resource || CHARIOW_MCP_ENDPOINT);
  if (!isTrustedChariowUrl(resource)) throw new Error("Chariow OAuth resource is not trusted.");
  if (!isTrustedChariowUrl(authMetadata.authorization_endpoint || "")) throw new Error("Chariow authorization endpoint is not trusted.");
  const codeChallengeValue = codeChallenge(verifier);
  const authorizationUrl = new URL(authMetadata.authorization_endpoint!);
  authorizationUrl.searchParams.set("client_id", clientId);
  authorizationUrl.searchParams.set("redirect_uri", redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("code_challenge", codeChallengeValue);
  authorizationUrl.searchParams.set("code_challenge_method", "S256");
  authorizationUrl.searchParams.set("resource", resource);

  const metadata = {
    client_id: clientId,
    client_secret: clientSecret,
    token_endpoint_auth_method: tokenEndpointAuthMethod,
    authorization_server: String(authMetadata.issuer || issuer),
    authorization_endpoint: authMetadata.authorization_endpoint,
    token_endpoint: authMetadata.token_endpoint,
    resource,
    redirect_uri: redirectUri,
    code_verifier: verifier,
    authorization_response_iss_parameter_supported:
      authMetadata.authorization_response_iss_parameter_supported === true
  };

  return {
    authorizationUrl: authorizationUrl.toString(),
    state,
    stateHash: sha256(state),
    metadata
  };
}

export function hashChariowOAuthState(state: string) {
  return sha256(state);
}

export function isTrustedChariowOAuthEndpoint(value: string) {
  return isTrustedChariowUrl(value);
}
