import type { SupabaseClient } from "@supabase/supabase-js";
type Token={access_token:string;refresh_token?:string|null;expires_at?:string|null;token_type?:string;scope?:string[];[key:string]:unknown};
export type MetricRow={metric_key:string;metric_date:string;metric_value:number;dimensions:Record<string,string>};
async function requestJson(url:string,init:RequestInit={}){const r=await fetch(url,{...init,cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok||d?.error)throw new Error(String(d?.error?.message||d?.error_description||d?.message||("Provider API "+r.status)).slice(0,400));return d;}
const headers=(t:Token)=>({Authorization:"Bearer "+t.access_token});
const date=(v:string)=>/^\d{8}$/.test(v)?v.slice(0,4)+"-"+v.slice(4,6)+"-"+v.slice(6,8):String(v).slice(0,10);
function row(key:string,day:string,value:unknown,provider:string,account:string,extra:Record<string,string>={}):MetricRow{const n=Number(value);return{metric_key:key,metric_date:date(day),metric_value:Number.isFinite(n)?n:0,dimensions:{provider,account,...extra}};}
export async function refreshProviderToken(provider:string,current:Token):Promise<Token>{
 if(!current.expires_at||new Date(current.expires_at).getTime()>Date.now()+600000)return current;
 let url="",method="POST";const form=new URLSearchParams();
 if(["ga4","youtube","google_ads"].includes(provider)){
  if(!current.refresh_token||!process.env.GOOGLE_CLIENT_ID||!process.env.GOOGLE_CLIENT_SECRET)throw new Error("Identifiants de renouvellement Google manquants : reconnectez le compte.");
  url="https://oauth2.googleapis.com/token";form.set("client_id",process.env.GOOGLE_CLIENT_ID);form.set("client_secret",process.env.GOOGLE_CLIENT_SECRET);form.set("refresh_token",String(current.refresh_token));form.set("grant_type","refresh_token");
 }else if(provider==="tiktok"){
  if(!current.refresh_token||!process.env.TIKTOK_CLIENT_KEY||!process.env.TIKTOK_CLIENT_SECRET)throw new Error("Identifiants de renouvellement TikTok manquants : reconnectez le compte.");
  url="https://open.tiktokapis.com/v2/oauth/token/";form.set("client_key",process.env.TIKTOK_CLIENT_KEY);form.set("client_secret",process.env.TIKTOK_CLIENT_SECRET);form.set("refresh_token",String(current.refresh_token));form.set("grant_type","refresh_token");
 }else if(["instagram","facebook","meta_ads"].includes(provider)){
  if(!process.env.META_APP_ID||!process.env.META_APP_SECRET)throw new Error("Identifiants OAuth Meta manquants.");
  const q=new URLSearchParams({grant_type:"fb_exchange_token",client_id:process.env.META_APP_ID,client_secret:process.env.META_APP_SECRET,fb_exchange_token:current.access_token});url="https://graph.facebook.com/v27.0/oauth/access_token?"+q.toString();method="GET";
 }else if(provider==="shopify"){
  const shop=String(current.shop_domain||"");
  if(!/^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$/.test(shop)||!current.refresh_token||!process.env.SHOPIFY_CLIENT_ID||!process.env.SHOPIFY_CLIENT_SECRET)throw new Error("La connexion Shopify doit être réautorisée : jeton ou identifiants manquants.");
  if(current.refresh_expires_at&&new Date(String(current.refresh_expires_at)).getTime()<=Date.now())throw new Error("Le jeton de renouvellement Shopify a expiré. Reconnectez la boutique.");
  url="https://"+shop+"/admin/oauth/access_token";
  form.set("client_id",process.env.SHOPIFY_CLIENT_ID);
  form.set("client_secret",process.env.SHOPIFY_CLIENT_SECRET);
  form.set("grant_type","refresh_token");
  form.set("refresh_token",String(current.refresh_token));
 }else return current;
 const d=await requestJson(url,{method,headers:{"Content-Type":"application/x-www-form-urlencoded"},body:method==="GET"?undefined:form.toString()});const x=d.data||d;
 if(!x.access_token)throw new Error("Le fournisseur n’a pas retourné de nouveau jeton.");
 return{...current,access_token:x.access_token,refresh_token:x.refresh_token||current.refresh_token||null,token_type:x.token_type||current.token_type||"Bearer",expires_at:x.expires_in?new Date(Date.now()+Number(x.expires_in)*1000).toISOString():current.expires_at||null,refresh_expires_at:x.refresh_token_expires_in?new Date(Date.now()+Number(x.refresh_token_expires_in)*1000).toISOString():current.refresh_expires_at,scope:x.scope?String(x.scope).split(/[ ,]+/).filter(Boolean):current.scope||[]};
}
async function ga4(t:Token):Promise<MetricRow[]>{const h=headers(t);const a=await requestJson("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",{headers:h});const p=(a.accountSummaries||[]).flatMap((x:any)=>x.propertySummaries||[])[0]?.property;if(!p)throw new Error("Aucune propriété GA4 accessible pour ce compte.");const d=await requestJson("https://analyticsdata.googleapis.com/v1beta/"+p+":runReport",{method:"POST",headers:{...h,"Content-Type":"application/json"},body:JSON.stringify({dateRanges:[{startDate:"30daysAgo",endDate:"yesterday"}],dimensions:[{name:"date"}],metrics:["activeUsers","sessions","screenPageViews","eventCount","totalRevenue"].map(name=>({name})),limit:1000})});const out:MetricRow[]=[];for(const r of d.rows||[]){const day=r.dimensionValues?.[0]?.value;["ga4_active_users","ga4_sessions","ga4_page_views","ga4_events","ga4_revenue"].forEach((k,i)=>out.push(row(k,day,r.metricValues?.[i]?.value,"ga4",p,{property_id:p})));}return out;}
async function youtube(t:Token):Promise<MetricRow[]>{const end=new Date(Date.now()-86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);const q=new URLSearchParams({ids:"channel==MINE",startDate:start,endDate:end,metrics:"views,likes,comments,subscribersGained,subscribersLost,estimatedMinutesWatched",dimensions:"day",sort:"day",maxResults:"200"});const d=await requestJson("https://youtubeanalytics.googleapis.com/v2/reports?"+q,{headers:headers(t)});return(d.rows||[]).flatMap((r:any[])=>["views","likes","comments","subscribers_gained","subscribers_lost","watch_minutes"].map((k,i)=>row("youtube_"+k,r[0],r[i+1],"youtube","mine")));}
async function metaAds(t:Token):Promise<MetricRow[]>{const b="https://graph.facebook.com/v27.0",a=await requestJson(b+"/me/adaccounts?fields=id,name&limit=50",{headers:headers(t)}),out:MetricRow[]=[];for(const x of(a.data||[]).slice(0,10)){const q=new URLSearchParams({fields:"spend,impressions,clicks,reach,actions",date_preset:"last_30d",time_increment:"1",limit:"100"}),d=await requestJson(b+"/"+x.id+"/insights?"+q,{headers:headers(t)});for(const v of d.data||[]){out.push(row("meta_ads_spend",v.date_start,v.spend,"meta_ads",x.id),row("meta_ads_impressions",v.date_start,v.impressions,"meta_ads",x.id),row("meta_ads_clicks",v.date_start,v.clicks,"meta_ads",x.id),row("meta_ads_reach",v.date_start,v.reach,"meta_ads",x.id));out.push(row("meta_ads_conversions",v.date_start,(v.actions||[]).filter((z:any)=>["purchase","lead","complete_registration"].includes(z.action_type)).reduce((n:number,z:any)=>n+Number(z.value||0),0),"meta_ads",x.id));}}if(!out.length)throw new Error("Aucun compte publicitaire Meta ou aucune statistique accessible.");return out;}
async function instagram(t:Token):Promise<MetricRow[]>{const b="https://graph.facebook.com/v27.0",p=await requestJson(b+"/me/accounts?fields=id,name,instagram_business_account&limit=50",{headers:headers(t)}),out:MetricRow[]=[],since=Math.floor(Date.now()/1000)-30*86400,until=Math.floor(Date.now()/1000);for(const page of(p.data||[]).filter((x:any)=>x.instagram_business_account?.id).slice(0,10)){const id=page.instagram_business_account.id,q=new URLSearchParams({metric:"reach,views,total_interactions",period:"day",since:String(since),until:String(until)}),d=await requestJson(b+"/"+id+"/insights?"+q,{headers:headers(t)});for(const s of d.data||[])for(const v of s.values||[])out.push(row("instagram_"+s.name,v.end_time,v.value,"instagram",id));}if(!out.length)throw new Error("Aucun compte Instagram professionnel éligible ou aucune statistique accessible.");return out;}
async function facebook(t:Token):Promise<MetricRow[]>{const b="https://graph.facebook.com/v27.0",p=await requestJson(b+"/me/accounts?fields=id,name,access_token&limit=50",{headers:headers(t)}),out:MetricRow[]=[],since=Math.floor(Date.now()/1000)-30*86400,until=Math.floor(Date.now()/1000);for(const page of(p.data||[]).slice(0,10)){const q=new URLSearchParams({metric:"page_post_engagements,page_daily_follows,page_total_actions",period:"day",since:String(since),until:String(until)}),d=await requestJson(b+"/"+page.id+"/insights?"+q,{headers:{Authorization:"Bearer "+(page.access_token||t.access_token)}});for(const s of d.data||[])for(const v of s.values||[])out.push(row("facebook_"+s.name,v.end_time,v.value,"facebook",page.id));}if(!out.length)throw new Error("Aucune statistique Facebook Page disponible pour ce compte.");return out;}
async function tiktok(t:Token):Promise<MetricRow[]>{const f="id,create_time,video_description,view_count,like_count,comment_count,share_count",d=await requestJson("https://open.tiktokapis.com/v2/video/list/?fields="+encodeURIComponent(f),{method:"POST",headers:{...headers(t),"Content-Type":"application/json"},body:JSON.stringify({max_count:20})}),today=new Date().toISOString().slice(0,10),out:MetricRow[]=[];for(const v of d.data?.videos||[]){const extra={video_id:String(v.id),description:String(v.video_description||"").slice(0,100)};for(const [k,n] of [["views",v.view_count],["likes",v.like_count],["comments",v.comment_count],["shares",v.share_count]] as [string,unknown][])out.push(row("tiktok_video_"+k,today,n,"tiktok","creator",extra));}if(!out.length)throw new Error("TikTok ne retourne aucune vidéo. Vérifiez la permission video.list.");return out;}
async function googleAds(t:Token):Promise<MetricRow[]>{const dev=process.env.GOOGLE_ADS_DEVELOPER_TOKEN;if(!dev)throw new Error("GOOGLE_ADS_DEVELOPER_TOKEN est requis pour synchroniser Google Ads.");const h={...headers(t),"developer-token":dev},c=await requestJson("https://googleads.googleapis.com/v26/customers:listAccessibleCustomers",{headers:h}),id=String(c.resourceNames?.[0]||"").split("/").pop();if(!id)throw new Error("Aucun compte Google Ads accessible.");const d=await requestJson("https://googleads.googleapis.com/v26/customers/"+id+"/googleAds:searchStream",{method:"POST",headers:{...h,"Content-Type":"application/json"},body:JSON.stringify({query:"SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM customer WHERE segments.date DURING LAST_30_DAYS"})}),out:MetricRow[]=[];for(const chunk of(Array.isArray(d)?d:[d]))for(const x of chunk.results||[]){const m=x.metrics||{};out.push(row("google_ads_impressions",x.segments.date,m.impressions,"google_ads",id),row("google_ads_clicks",x.segments.date,m.clicks,"google_ads",id),row("google_ads_cost",x.segments.date,Number(m.costMicros||0)/1e6,"google_ads",id),row("google_ads_conversions",x.segments.date,m.conversions,"google_ads",id));}if(!out.length)throw new Error("Google Ads n’a retourné aucune statistique.");return out;}

async function shopifyGraphQL(t:Token,query:string,variables:Record<string,unknown>={}){
 const shop=String(t.shop_domain||"");
 if(!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop))throw new Error("Domaine Shopify invalide.");
 const version=process.env.SHOPIFY_API_VERSION||"2026-10";
 const response=await fetch("https://"+shop+"/admin/api/"+version+"/graphql.json",{
  method:"POST",
  headers:{"Content-Type":"application/json","X-Shopify-Access-Token":t.access_token},
  body:JSON.stringify({query,variables}),
  cache:"no-store"
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.errors?.length)throw new Error(String(data.errors?.[0]?.message||"Shopify GraphQL API "+response.status).slice(0,400));
 return data.data||{};
}
async function syncShopifyCommerce(client:SupabaseClient,connectionId:string,t:Token){
 const productQuery="query Products($after:String){products(first:100,after:$after){edges{cursor node{id title handle status productType onlineStoreUrl featuredImage{url} priceRangeV2{minVariantPrice{amount currencyCode}}}} pageInfo{hasNextPage endCursor}}}";
 const products:any[]=[];
 let productCursor:string|null=null;
 for(let page=0;page<20;page++){
  const data=await shopifyGraphQL(t,productQuery,{after:productCursor});
  const connection=data.products;
  for(const edge of connection?.edges||[]){
   const p=edge.node||{},price=p.priceRangeV2?.minVariantPrice;
   products.push({
    external_product_id:String(p.id||""),name:String(p.title||"Produit Shopify"),
    product_type:String(p.productType||""),
    product_status:String(p.status||"unknown"),
    price:price?.amount??null,currency:price?.currencyCode??null,
    public_url:p.onlineStoreUrl??(p.handle?"https://"+String(t.shop_domain)+"/products/"+p.handle:null),
    image_url:p.featuredImage?.url??null,inventory_quantity:null,
    payload:{handle:p.handle??null}
   });
  }
  if(!connection?.pageInfo?.hasNextPage)break;
  productCursor=connection.pageInfo.endCursor||null;
  if(!productCursor)break;
 }
 const since=new Date(Date.now()-60*86400000).toISOString().slice(0,10);
 const orderQuery="query Orders($after:String,$query:String){orders(first:100,after:$after,sortKey:CREATED_AT,reverse:true,query:$query){edges{cursor node{id name createdAt processedAt displayFinancialStatus displayFulfillmentStatus currentTotalPriceSet{shopMoney{amount currencyCode}} lineItems(first:10){edges{node{title quantity}}}}} pageInfo{hasNextPage endCursor}}}";
 const sales:any[]=[];
 let orderCursor:string|null=null;
 for(let page=0;page<20;page++){
  const data=await shopifyGraphQL(t,orderQuery,{after:orderCursor,query:"created_at:>="+since});
  const connection=data.orders;
  for(const edge of connection?.edges||[]){
   const order=edge.node||{},money=order.currentTotalPriceSet?.shopMoney;
   const lines=(order.lineItems?.edges||[]).map((line:any)=>({title:line.node?.title??null,quantity:line.node?.quantity??0}));
   sales.push({
    external_sale_id:String(order.id||""),sale_status:String(order.displayFulfillmentStatus||"unfulfilled"),
    payment_status:String(order.displayFinancialStatus||"unknown"),
    amount:money?.amount??null,currency:money?.currencyCode??null,
    channel:"Shopify",product_id:null,product_name:lines[0]?.title??null,product_type:"product",
    external_created_at:order.createdAt??null,external_completed_at:order.processedAt??null,
    payload:{order_name:order.name??null,line_items:lines}
   });
  }
  if(!connection?.pageInfo?.hasNextPage)break;
  orderCursor=connection.pageInfo.endCursor||null;
  if(!orderCursor)break;
 }
 const {data:written,error}=await client.rpc("zenit_write_commerce_snapshot",{
  p_connection_id:connectionId,p_products:products,p_sales:sales
 });
 if(error)throw new Error("Shopify catalog/sales write failed: "+error.message);
 return Number(written?.products_written||0)+Number(written?.sales_written||0);
}
export async function collectProviderMetrics(provider:string,t:Token):Promise<MetricRow[]>{switch(provider){case"ga4":return ga4(t);case"youtube":return youtube(t);case"meta_ads":return metaAds(t);case"instagram":return instagram(t);case"facebook":return facebook(t);case"tiktok":return tiktok(t);case"google_ads":return googleAds(t);default:throw new Error("La synchronisation de ce fournisseur n’est pas encore prise en charge.");}}
export async function processIntegrationConnection(client:SupabaseClient,c:{connection_id:string;provider:string;token_payload:Token}){
 const refreshed=await refreshProviderToken(c.provider,c.token_payload);
 if(refreshed!==c.token_payload){
  const{error}=await client.rpc("zenit_update_oauth_token",{p_connection_id:c.connection_id,p_token_payload:refreshed});
  if(error)throw new Error("Échec de sauvegarde du jeton renouvelé : "+error.message);
 }
 if(c.provider==="shopify")return syncShopifyCommerce(client,c.connection_id,refreshed);
 const metrics=await collectProviderMetrics(c.provider,refreshed);
 const{data,error}=await client.rpc("zenit_write_integration_metrics",{p_connection_id:c.connection_id,p_metrics:metrics});
 if(error)throw new Error(error.message);
 return Number(data||0);
}
