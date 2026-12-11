"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function addDigitalProduct(formData:FormData){
 const name=String(formData.get("name")||"").trim();const url=String(formData.get("url")||"").trim();
 if(name.length<2)redirect("/dashboard/produits-numeriques?error=name");
 try{const parsed=new URL(url);if(!["http:","https:"].includes(parsed.protocol))throw new Error();}catch{redirect("/dashboard/produits-numeriques?error=url");}
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/produits-numeriques?error=permission");
 const{data:project,error}=await supabase.from("tracked_projects").insert({workspace_id:membership.workspace_id,name,platform:"other",website_url:url,created_by:user.id}).select("id").single();
 if(error||!project)redirect("/dashboard/produits-numeriques?error=save");
 const{error:sourceError}=await supabase.from("data_sources").insert({workspace_id:membership.workspace_id,project_id:project.id,name,source:"other",status:"pending",config:{provider:"digital_product",product_url:url,connection_state:"awaiting_events"},created_by:user.id});
 if(sourceError)redirect("/dashboard/produits-numeriques?error=source");
 redirect("/dashboard/produits-numeriques?added=1");
}

export async function connectChariow(formData:FormData){
 const apiKey=String(formData.get("api_key")||"").trim();if(apiKey.length<16)redirect("/dashboard/produits-numeriques?chariow_error=key");
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/produits-numeriques?chariow_error=permission");
 let response:Response;try{response=await fetch("https://api.chariow.com/v1/store",{headers:{Authorization:"Bearer "+apiKey,Accept:"application/json"},cache:"no-store"});}catch{redirect("/dashboard/produits-numeriques?chariow_error=network");}
 if(!response.ok)redirect("/dashboard/produits-numeriques?chariow_error=invalid_key");
 let body:any;try{body=await response.json();}catch{redirect("/dashboard/produits-numeriques?chariow_error=response");}
 const store=body?.data?.store??body?.data??body?.store??body;if(!store?.id)redirect("/dashboard/produits-numeriques?chariow_error=store");
 const{error}=await supabase.rpc("zenit_save_chariow_connection",{p_workspace_id:membership.workspace_id,p_store_id:String(store.id),p_store_name:String(store.name||"Ma boutique Chariow"),p_store_url:String(store.url||""),p_api_key:apiKey});
 if(error)redirect("/dashboard/produits-numeriques?chariow_error=save");
 redirect("/dashboard/produits-numeriques?chariow_connected=1");
}

export async function syncChariow(formData:FormData){
 const connectionId=String(formData.get("connection_id")||"");if(!connectionId)redirect("/dashboard/boutiques?sync_error=connection");
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/boutiques?sync_error=permission");
 const{data:apiKey,error:keyError}=await supabase.rpc("zenit_get_chariow_secret",{p_connection_id:connectionId});if(keyError||!apiKey)redirect("/dashboard/boutiques?sync_error=secret");
 let cursor:string|null=null;let imported=0;let productImported=0;let pages=0;
 try{
  // Importer d'abord le catalogue Chariow (produits digitaux).
  let productCursor:string|null=null;let productPages=0;
  do{
   const productUrl=new URL("https://api.chariow.com/v1/products");
   productUrl.searchParams.set("per_page","100");
   if(productCursor)productUrl.searchParams.set("cursor",productCursor);
   const productResponse=await fetch(productUrl.toString(),{headers:{Authorization:"Bearer "+apiKey,Accept:"application/json"},cache:"no-store"});
   if(!productResponse.ok)throw new Error("Chariow products API error");
   const productResult:any=await productResponse.json();
   const productData=productResult?.data;
   const products:any[]=Array.isArray(productData)?productData:Array.isArray(productData?.data)?productData.data:[];
   if(!products.length)break;
   const productRows=products.filter(product=>product?.id).map(product=>{
    const rawPrice=product.price?.amount??product.price?.value??product.price??product.pricing?.amount??null;
    const rawImage=product.thumbnail?.url??product.image?.url??product.cover?.url??product.image_url??product.images?.[0]?.url??null;
    return {
     workspace_id:membership.workspace_id,connection_id:connectionId,external_product_id:String(product.id),
     name:String(product.name??product.title??"Produit numérique"),
     product_type:String(product.type??product.product_type??product.kind??"digital"),
     product_status:String(product.status??(product.is_published===true?"published":product.is_published===false?"draft":"unknown")),
     price:rawPrice===null?null:Number(rawPrice),
     currency:String(product.price?.currency??product.currency??product.pricing?.currency??"XOF"),
     public_url:product.url??product.public_url??product.checkout_url??null,
     image_url:typeof rawImage==="string"?rawImage:null,
     inventory_quantity:null,
     payload:{description:product.description??null,slug:product.slug??null,created_at:product.created_at??null,updated_at:product.updated_at??null}
    };
   });
   if(productRows.length){
    const{error}=await supabase.from("commerce_products").upsert(productRows,{onConflict:"connection_id,external_product_id"});
    if(error)throw new Error("Products save failed");
    productImported+=productRows.length;
   }
   productPages+=1;
   const productPagination=productResult?.pagination??productData?.pagination;
   productCursor=productPagination?.next_cursor??null;
  }while(productCursor&&productPages<20);

  // Importer les ventes et conserver les mêmes identifiants externes pour les mises à jour.
  do{
   const url=new URL("https://api.chariow.com/v1/sales");url.searchParams.set("per_page","100");if(cursor)url.searchParams.set("cursor",cursor);
   const response=await fetch(url.toString(),{headers:{Authorization:"Bearer "+apiKey,Accept:"application/json"},cache:"no-store"});if(!response.ok)throw new Error("Chariow API error");
   const result:any=await response.json();const data=result?.data;const sales:any[]=Array.isArray(data)?data:Array.isArray(data?.data)?data.data:[];if(!sales.length)break;
   const rows=sales.filter(sale=>sale?.id).map(sale=>({
    workspace_id:membership.workspace_id,connection_id:connectionId,external_sale_id:String(sale.id),sale_status:String(sale.status||"unknown"),
    payment_status:sale.payment?.status??null,amount:sale.amount?.value??sale.payment?.amount?.value??null,original_amount:sale.original_amount?.value??null,
    settlement_amount:sale.settlement?.amount?.value??null,fee_amount:sale.settlement?.fee?.value??sale.settlement?.service_fee?.value??sale.settlement?.payment_fee?.value??null,
    currency:sale.amount?.currency??sale.payment?.amount?.currency??sale.original_amount?.currency??null,channel:sale.channel?.value??sale.channel??null,
    product_id:sale.product?.id??null,product_name:sale.product?.name??null,product_type:sale.product?.type??null,
    external_customer_id:sale.customer?.id??null,external_created_at:sale.created_at??null,external_completed_at:sale.completed_at??null,
    payload:{payment_method:sale.payment?.method?.name??null,payment_gateway:sale.payment?.gateway??null,discount_code:sale.discount?.code??null,reconciled:sale.is_reconciled??null}
   }));
   if(rows.length){const{error}=await supabase.from("commerce_sales").upsert(rows,{onConflict:"connection_id,external_sale_id"});if(error)throw new Error("Sales save failed");imported+=rows.length;}
   pages+=1;const pagination=result?.pagination??data?.pagination;cursor=pagination?.next_cursor??null;
  }while(cursor&&pages<20);
 }catch(error){
  console.error("[ZENIT Chariow sync]",error);
  redirect("/dashboard/boutiques?sync_error=failed");
 }
 const syncedAt=new Date().toISOString();
 await supabase.from("integration_connections").update({last_synced_at:syncedAt}).eq("id",connectionId);
 await supabase.from("data_sources").update({last_synced_at:syncedAt,status:"connected"}).eq("workspace_id",membership.workspace_id).contains("config",{connection_id:connectionId});
 redirect("/dashboard/boutiques?synced="+imported+"&products="+productImported);
}

const MAKETOU_API="https://api.maketou.net/api/v1";
const productDocumentPattern=/^[A-Za-z0-9_-]{8,200}$/;
function safeHttpsUrl(value:string){
 if(!value)return null;
 const parsed=new URL(value);
 if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error("URL HTTPS invalide");
 return parsed.toString();
}
async function getMaketouCredential(supabase:any,connectionId:string){
 const {data,error}=await supabase.rpc("zenit_get_maketou_credential",{p_connection_id:connectionId});
 if(error||!data)throw new Error("Connexion Maketou ou clé API indisponible.");
 return String(data);
}
async function getMaketouConnection(supabase:any,workspaceId:string){
 const {data,error}=await supabase.from("integration_connections").select("id,display_name")
  .eq("workspace_id",workspaceId).eq("provider","maketou").eq("status","connected").order("created_at",{ascending:false}).limit(1).maybeSingle();
 if(error||!data)throw new Error("Connectez d'abord votre boutique Maketou.");
 return data;
}

export async function connectMaketou(formData:FormData){
 const storeName=String(formData.get("store_name")||"").trim();
 const storeUrlInput=String(formData.get("store_url")||"").trim();
 const credential=String(formData.get("api_key")||"").trim();
 if(storeName.length<2||credential.length<16)redirect("/dashboard/produits-numeriques?maketou_error=fields");
 let storeUrl:string|null=null;
 try{storeUrl=safeHttpsUrl(storeUrlInput);}catch{redirect("/dashboard/produits-numeriques?maketou_error=url");}
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);
 const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/produits-numeriques?maketou_error=permission");
 try{
  // Maketou returns 401 for an invalid key and 404 for a valid key with an unknown cart ID.
  const probe=await fetch(MAKETOU_API+"/stores/cart/00000000-0000-4000-8000-000000000000",{
   headers:{Authorization:"Bearer "+credential,Accept:"application/json"},cache:"no-store"
  });
  if(probe.status===401)redirect("/dashboard/produits-numeriques?maketou_error=invalid_key");
  if(probe.status!==404&&!probe.ok)redirect("/dashboard/produits-numeriques?maketou_error=api");
  const {error}=await supabase.rpc("zenit_save_maketou_connection",{
   p_workspace_id:membership.workspace_id,p_store_name:storeName,p_store_url:storeUrl,p_credential:credential
  });
  if(error)redirect("/dashboard/produits-numeriques?maketou_error=save");
 }catch(error){
  if(error&&typeof error==="object"&&"digest" in error)throw error;
  console.error("[ZENIT Maketou connect]",error);
  redirect("/dashboard/produits-numeriques?maketou_error=network");
 }
 redirect("/dashboard/produits-numeriques?maketou_connected=1");
}

export async function addMaketouProduct(formData:FormData){
 const name=String(formData.get("name")||"").trim();
 const productDocumentId=String(formData.get("product_document_id")||"").trim();
 const publicUrlInput=String(formData.get("public_url")||"").trim();
 const priceInput=String(formData.get("price")||"").trim();
 const currency=String(formData.get("currency")||"XOF").toUpperCase();
 if(name.length<2||!productDocumentPattern.test(productDocumentId)||!["XOF","GHS","NGN","USD","EUR"].includes(currency))redirect("/dashboard/produits-numeriques?maketou_error=product");
 const price=priceInput?Number(priceInput):null;
 if(price!==null&&(!Number.isFinite(price)||price<0))redirect("/dashboard/produits-numeriques?maketou_error=product");
 let publicUrl:string|null=null;try{publicUrl=safeHttpsUrl(publicUrlInput);}catch{redirect("/dashboard/produits-numeriques?maketou_error=url");}
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);
 const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/produits-numeriques?maketou_error=permission");
 let connection:any;try{connection=await getMaketouConnection(supabase,membership.workspace_id);}catch{redirect("/dashboard/produits-numeriques?maketou_error=not_connected");}
 const {error}=await supabase.from("commerce_products").upsert({
  workspace_id:membership.workspace_id,connection_id:connection.id,
  external_product_id:productDocumentId,name,product_type:"digital",
  product_status:"referenced",price,currency,public_url:publicUrl,
  payload:{source:"maketou_public_product_document_id",manually_registered:true},synced_at:new Date().toISOString()
 },{onConflict:"connection_id,external_product_id"});
 if(error){console.error("[ZENIT Maketou product]",error);redirect("/dashboard/produits-numeriques?maketou_error=product_save");}
 redirect("/dashboard/produits-numeriques?maketou_product_added=1");
}

export async function createMaketouCheckout(formData:FormData){
 const productDocumentId=String(formData.get("product_document_id")||"").trim();
 const email=String(formData.get("email")||"").trim();
 const firstName=String(formData.get("first_name")||"").trim();
 const lastName=String(formData.get("last_name")||"").trim();
 const phone=String(formData.get("phone")||"").trim();
 if(!productDocumentPattern.test(productDocumentId)||!email.includes("@")||firstName.length<1||lastName.length<1)redirect("/dashboard/produits-numeriques?maketou_error=checkout_fields");
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);
 const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/produits-numeriques?maketou_error=permission");
 let connection:any;let credential="";
 try{connection=await getMaketouConnection(supabase,membership.workspace_id);credential=await getMaketouCredential(supabase,connection.id);}
 catch{redirect("/dashboard/produits-numeriques?maketou_error=not_connected");}
 const {data:product}=await supabase.from("commerce_products").select("name").eq("workspace_id",membership.workspace_id).eq("connection_id",connection.id).eq("external_product_id",productDocumentId).maybeSingle();
 const siteUrl=(process.env.NEXT_PUBLIC_SITE_URL||"https://zenit-unv7.onrender.com").replace(/\/+$/,"");
 let result:any;
 try{
  const response=await fetch(MAKETOU_API+"/stores/cart/checkout",{
   method:"POST",headers:{Authorization:"Bearer "+credential,"Content-Type":"application/json",Accept:"application/json"},
   body:JSON.stringify({
    productDocumentId,email,firstName,lastName,
    ...(phone?{phone}:{}),
    redirectURL:siteUrl+"/dashboard/boutiques?maketou_return=1",
    meta:{source:"zenit",workspaceId:membership.workspace_id,productDocumentId}
   }),cache:"no-store"
  });
  result=await response.json().catch(()=>({}));
  if(!response.ok)redirect("/dashboard/produits-numeriques?maketou_error="+(response.status===401?"invalid_key":response.status===429?"rate_limit":"checkout_api"));
 }catch(error){
  if(error&&typeof error==="object"&&"digest" in error)throw error;
  console.error("[ZENIT Maketou checkout]",error);
  redirect("/dashboard/produits-numeriques?maketou_error=checkout_network");
 }
 const cart=result?.cart??result?.data?.cart??result?.data??result;
 const redirectUrl=result?.redirectUrl??result?.data?.redirectUrl??result?.data?.redirect_url;
 const cartId=String(cart?.id||"");
 if(!cartId||typeof redirectUrl!=="string")redirect("/dashboard/produits-numeriques?maketou_error=checkout_response");
 let checkoutUrl:URL;try{checkoutUrl=new URL(redirectUrl);if(checkoutUrl.protocol!=="https:")throw new Error();}catch{redirect("/dashboard/produits-numeriques?maketou_error=checkout_response");}
 const {error}=await supabase.from("commerce_sales").upsert({
  workspace_id:membership.workspace_id,connection_id:connection.id,external_sale_id:cartId,
  sale_status:String(cart.status||"waiting_payment"),payment_status:"pending",amount:null,currency:null,
  channel:"Maketou API",product_id:productDocumentId,product_name:product?.name||null,product_type:"digital",
  external_created_at:cart.createdAt||new Date().toISOString(),created_by:user.id,
  payload:{source:"zenit_checkout",payment_id:cart.paymentId||null,product_document_id:productDocumentId}
 },{onConflict:"connection_id,external_sale_id"});
 if(error){console.error("[ZENIT Maketou cart save]",error);redirect("/dashboard/produits-numeriques?maketou_error=cart_save");}
 redirect(checkoutUrl.toString());
}

export async function syncMaketouCart(formData:FormData){
 const cartId=String(formData.get("cart_id")||"").trim();
 const productDocumentId=String(formData.get("product_document_id")||"").trim();
 if(cartId.length<8||cartId.length>200)redirect("/dashboard/boutiques?maketou_error=cart_id");
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);
 const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 if(!["owner","admin"].includes(membership.role))redirect("/dashboard/boutiques?maketou_error=permission");
 let connection:any;let credential="";
 try{connection=await getMaketouConnection(supabase,membership.workspace_id);credential=await getMaketouCredential(supabase,connection.id);}
 catch{redirect("/dashboard/boutiques?maketou_error=not_connected");}
 let response:Response;
 try{response=await fetch(MAKETOU_API+"/stores/cart/"+encodeURIComponent(cartId),{headers:{Authorization:"Bearer "+credential,Accept:"application/json"},cache:"no-store"});}
 catch{redirect("/dashboard/boutiques?maketou_error=network");}
 if(response.status===401)redirect("/dashboard/boutiques?maketou_error=invalid_key");
 if(response.status===404)redirect("/dashboard/boutiques?maketou_error=cart_not_found");
 if(response.status===429)redirect("/dashboard/boutiques?maketou_error=rate_limit");
 if(!response.ok)redirect("/dashboard/boutiques?maketou_error=api");
 const body:any=await response.json().catch(()=>({}));
 const cart=body?.cart??body?.data?.cart??body?.data??body;
 const externalId=String(cart?.id||"");
 const status=String(cart?.status||"unknown");
 if(!externalId)redirect("/dashboard/boutiques?maketou_error=cart_response");
 const normalized=status==="completed"?"paid":status==="payment_failed"?"failed":status==="abandoned"?"abandoned":status==="waiting_payment"?"pending":status;
 let productName:string|null=null;
 if(productDocumentId){
  const {data}=await supabase.from("commerce_products").select("name").eq("workspace_id",membership.workspace_id).eq("connection_id",connection.id).eq("external_product_id",productDocumentId).maybeSingle();
  productName=data?.name||null;
 }
 const {error}=await supabase.from("commerce_sales").upsert({
  workspace_id:membership.workspace_id,connection_id:connection.id,external_sale_id:externalId,
  sale_status:status,payment_status:normalized,amount:null,currency:null,channel:"Maketou API",
  product_id:productDocumentId||cart?.meta?.productDocumentId||null,product_name:productName,
  product_type:"digital",external_created_at:cart.createdAt||null,external_completed_at:normalized==="paid"?(cart.updatedAt||new Date().toISOString()):null,
  created_by:user.id,payload:{source:"maketou_cart_status",payment_id:cart.paymentId||null,updated_at:cart.updatedAt||null}
 },{onConflict:"connection_id,external_sale_id"});
 if(error){console.error("[ZENIT Maketou cart sync]",error);redirect("/dashboard/boutiques?maketou_error=cart_save");}
 await supabase.from("integration_connections").update({last_synced_at:new Date().toISOString(),sync_status:"success"}).eq("id",connection.id);
 redirect("/dashboard/boutiques?maketou_synced=1");
}
