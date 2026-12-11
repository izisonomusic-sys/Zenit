import {NextRequest,NextResponse} from "next/server";
import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {createClient} from "@/lib/supabase/server";

const label:Record<string,string>={ga4:"Google Analytics 4",google_ads:"Google Ads",youtube:"YouTube",instagram:"Instagram",facebook:"Facebook",meta_ads:"Meta Ads",tiktok:"TikTok",linkedin:"LinkedIn",shopify:"Shopify"};
function credentials(provider:string){
 if(provider==="ga4"||provider==="youtube"||provider==="google_ads")return{id:process.env.GOOGLE_CLIENT_ID,secret:process.env.GOOGLE_CLIENT_SECRET};
 if(provider==="instagram"||provider==="facebook"||provider==="meta_ads")return{id:process.env.META_APP_ID,secret:process.env.META_APP_SECRET};
 if(provider==="tiktok")return{id:process.env.TIKTOK_CLIENT_KEY,secret:process.env.TIKTOK_CLIENT_SECRET};
 if(provider==="shopify")return{id:process.env.SHOPIFY_CLIENT_ID,secret:process.env.SHOPIFY_CLIENT_SECRET};
 return{id:process.env.LINKEDIN_CLIENT_ID,secret:process.env.LINKEDIN_CLIENT_SECRET};
}
async function readJson(response:Response){
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.error||data.error_description)throw new Error(String(data.error_description||data.error?.message||data.error||"OAuth token exchange failed"));
 return data;
}
function validShopDomain(value:string){
 const shop=value.trim().toLowerCase();
 return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)?shop:null;
}
function validShopifyHmac(searchParams:URLSearchParams,secret:string){
 const supplied=searchParams.get("hmac")||"";
 if(!/^[a-f0-9]{64}$/i.test(supplied))return false;
 const message=[...searchParams.entries()]
  .filter(([key])=>key!=="hmac"&&key!=="signature")
  .sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv))
  .map(([key,value])=>key+"="+value)
  .join("&");
 const digest=createHmac("sha256",secret).update(message).digest("hex");
 const left=Buffer.from(digest,"hex"),right=Buffer.from(supplied,"hex");
 return left.length===right.length&&timingSafeEqual(left,right);
}
export async function GET(request:NextRequest){
 const providerState=request.nextUrl.searchParams.get("state")||"";
 const stateParts=providerState.split(".");
 const provider=stateParts[0]||"";
 const code=request.nextUrl.searchParams.get("code");
 const providerError=request.nextUrl.searchParams.get("error");
 const fail=(reason:string)=>NextResponse.redirect(new URL("/dashboard/integrations?oauth_error="+encodeURIComponent(reason),request.url));
 if(!label[provider])return fail("invalid_state");
 if(providerError||!code)return fail(providerError||"missing_code");
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.redirect(new URL("/login",request.url));

 const stateHash=createHash("sha256").update(providerState).digest("hex");
 const {data:stateRows,error:stateError}=await supabase.rpc("zenit_consume_oauth_state",{p_state_hash:stateHash,p_provider:provider});
 const state=Array.isArray(stateRows)?stateRows[0]:stateRows;
 if(stateError||!state?.workspace_id||state.user_id!==user.id)return fail("invalid_or_expired_state");
 const creds=credentials(provider);
 if(!creds.id||!creds.secret)return fail("provider_not_configured");

 try{
  const siteUrl=(process.env.NEXT_PUBLIC_SITE_URL||new URL(request.url).origin).replace(/\/+$/,"");
  const redirectUri=siteUrl+"/api/integrations/oauth/callback";
  let tokenData:any;
  let shopDomain:string|undefined;

  if(provider==="shopify"){
   const decodedDomain=stateParts.length===3?Buffer.from(stateParts[1],"base64url").toString("utf8"):"";
   const callbackDomain=validShopDomain(request.nextUrl.searchParams.get("shop")||"");
   shopDomain=validShopDomain(decodedDomain)||undefined;
   if(!shopDomain||!callbackDomain||callbackDomain!==shopDomain)return fail("invalid_shop_domain");
   if(!validShopifyHmac(request.nextUrl.searchParams,creds.secret))return fail("invalid_shopify_hmac");
   const body=new URLSearchParams({
    client_id:creds.id,
    client_secret:creds.secret,
    code,
    expiring:"1"
   });
   tokenData=await readJson(await fetch("https://"+shopDomain+"/admin/oauth/access_token",{
    method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body,cache:"no-store"
   }));
  }else if(provider==="ga4"||provider==="youtube"||provider==="google_ads"||provider==="linkedin"){
   const tokenUrl=provider==="ga4"||provider==="youtube"||provider==="google_ads"?"https://oauth2.googleapis.com/token":"https://www.linkedin.com/oauth/v2/accessToken";
   const body=new URLSearchParams({grant_type:"authorization_code",code,client_id:creds.id,client_secret:creds.secret,redirect_uri:redirectUri});
   tokenData=await readJson(await fetch(tokenUrl,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body,cache:"no-store"}));
  }else if(provider==="tiktok"){
   const body=new URLSearchParams({client_key:creds.id,client_secret:creds.secret,code,grant_type:"authorization_code",redirect_uri:redirectUri});
   const result=await readJson(await fetch("https://open.tiktokapis.com/v2/oauth/token/",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body,cache:"no-store"}));
   tokenData=result.data||result;
  }else{
   const tokenUrl=new URL("https://graph.facebook.com/v27.0/oauth/access_token");
   tokenUrl.searchParams.set("client_id",creds.id);tokenUrl.searchParams.set("client_secret",creds.secret);tokenUrl.searchParams.set("redirect_uri",redirectUri);tokenUrl.searchParams.set("code",code);
   tokenData=await readJson(await fetch(tokenUrl,{cache:"no-store"}));
  }

  const accessToken=tokenData.access_token;
  if(!accessToken)return fail("token_missing");
  let profile:any={};
  try{
   if(provider==="shopify"&&shopDomain){
    const apiVersion=process.env.SHOPIFY_API_VERSION||"2026-10";
    const response=await fetch("https://"+shopDomain+"/admin/api/"+apiVersion+"/graphql.json",{
     method:"POST",headers:{"Content-Type":"application/json","X-Shopify-Access-Token":accessToken},
     body:JSON.stringify({query:"{ shop { id name myshopifyDomain } }"}),cache:"no-store"
    });
    const result=await readJson(response);
    profile=result.data?.shop||{};
   }else{
    const profileUrl=provider==="ga4"||provider==="youtube"||provider==="google_ads"?"https://www.googleapis.com/oauth2/v2/userinfo":provider==="instagram"||provider==="facebook"||provider==="meta_ads"?"https://graph.facebook.com/v27.0/me?fields=id,name":provider==="tiktok"?"https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name":"https://api.linkedin.com/v2/userinfo";
    const profileResponse=await fetch(profileUrl,{headers:{Authorization:"Bearer "+accessToken},cache:"no-store"});
    if(profileResponse.ok)profile=await profileResponse.json();
   }
  }catch(error){
   if(provider==="shopify")throw error;
  }
  const externalId=String(profile.id||profile.sub||profile.open_id||shopDomain||"");
  const displayName=String(profile.name||profile.displayName||profile.display_name||profile.email||shopDomain||label[provider]);
  const rawScopes=tokenData.scope||tokenData.scope_list||"";
  const scopes=Array.isArray(rawScopes)?rawScopes.map(String):String(rawScopes).split(/[ ,]+/).filter(Boolean);
  const payload={
   access_token:accessToken,
   refresh_token:tokenData.refresh_token||null,
   refresh_expires_at:tokenData.refresh_token_expires_in?new Date(Date.now()+Number(tokenData.refresh_token_expires_in)*1000).toISOString():null,
   token_type:tokenData.token_type||"Bearer",
   expires_at:tokenData.expires_in?new Date(Date.now()+Number(tokenData.expires_in)*1000).toISOString():null,
   scope:scopes,
   provider_account_id:externalId,
   ...(shopDomain?{shop_domain:shopDomain}:{})
  };
  const {error:saveError}=await supabase.rpc("zenit_save_oauth_connection",{
   p_workspace_id:state.workspace_id,p_provider:provider,p_display_name:displayName,p_external_account_id:externalId,p_scopes:scopes,p_token_payload:payload
  });
  if(saveError)return fail("token_storage_failed");
  return NextResponse.redirect(new URL("/dashboard/integrations?oauth=success&provider="+provider,request.url));
 }catch(error){
  console.error("[ZENIT OAuth callback]",provider,error);
  return fail("provider_error");
 }
}
