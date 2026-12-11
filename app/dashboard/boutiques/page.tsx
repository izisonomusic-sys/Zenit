import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowUpRight,ShoppingBag,Store,PlugZap,CheckCircle2,ExternalLink,RefreshCw,Users,Wallet,KeyRound,ShieldCheck,Package,ArrowRight} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {importStore} from "./actions";
import {syncChariow} from "../produits-numeriques/actions";
export const dynamic="force-dynamic";
type Summary={currency:string;total_sales:number;completed_sales:number;gross_revenue:number;unique_customers:number};
const money=(v:number,c:string)=>{try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:c||"XOF",maximumFractionDigits:0}).format(v);}catch{return v.toLocaleString("fr-FR")+" "+c;}};
const storeTypes=[
 {key:"shopify",letter:"S",label:"Shopify",detail:"Produits, commandes et chiffre d’affaires."},
 {key:"woocommerce",letter:"W",label:"WooCommerce",detail:"Produits, commandes et revenus."},
 {key:"chariow",letter:"C",label:"Chariow",detail:"Produits digitaux, ventes et montants encaissés."},
 {key:"maketou",letter:"M",label:"Maketou",detail:"Liens de vente et suivi des paiements disponibles."}
];
export default async function BoutiquesPage({searchParams}:{searchParams:Promise<{imported?:string;error?:string;synced?:string;products?:string;sync_error?:string;shopify_error?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];const workspaceId=membership?.workspace_id;if(!workspaceId)redirect("/dashboard");
 const isAdmin=["owner","admin"].includes(membership.role);
 const [storesResult,sourcesResult,connectionsResult,params]=await Promise.all([
  supabase.from("tracked_projects").select("id,name,platform,website_url,created_at,is_active").eq("workspace_id",workspaceId).eq("platform","ecommerce").order("created_at",{ascending:false}),
  supabase.from("data_sources").select("id,name,source,status,project_id,last_synced_at").eq("workspace_id",workspaceId),
  supabase.from("integration_connections").select("id,provider,display_name,status,project_id,last_synced_at,sync_status,last_sync_error").eq("workspace_id",workspaceId).in("provider",["shopify","woocommerce","chariow","maketou"]).order("created_at",{ascending:false}),
  searchParams
 ]);
 const sources=sourcesResult.data||[];const connections=connectionsResult.data||[];const stores=storesResult.data||[];const paramsValue=await params;
 const connectedIds=new Set<string>();for(const x of sources)if(x.project_id&&x.status==="connected")connectedIds.add(x.project_id);for(const x of connections)if(x.project_id&&x.status==="connected")connectedIds.add(x.project_id);
 const connectedProviders=new Set([...connections.filter(x=>x.status==="connected").map(x=>x.provider),...sources.filter(x=>x.status==="connected").map(x=>x.source)]);
 const chariow=connections.find(c=>c.provider==="chariow"&&c.status==="connected");
 const shopify=connections.find(c=>c.provider==="shopify"&&c.status==="connected");
 const maketou=connections.find(c=>c.provider==="maketou"&&c.status==="connected");
 let summaries:Summary[]=[];let chariowSales:any[]=[];let shopifySales:any[]=[];let maketouSales:any[]=[];let chariowProducts:any[]=[];let shopifyProducts:any[]=[];let maketouProducts:any[]=[];
 if(chariow){
  const [summaryResult,salesResult,productsResult]=await Promise.all([
   supabase.rpc("zenit_chariow_sales_summary",{p_connection_id:chariow.id}),
   supabase.from("commerce_sales").select("id,external_sale_id,sale_status,payment_status,amount,currency,product_name,external_created_at").eq("workspace_id",workspaceId).eq("connection_id",chariow.id).order("external_created_at",{ascending:false}).limit(12),
   supabase.from("commerce_products").select("id,name,product_type,product_status,price,currency,image_url,public_url").eq("workspace_id",workspaceId).eq("connection_id",chariow.id).order("name").limit(100)
  ]);
  summaries=(summaryResult.data||[]) as Summary[];chariowSales=salesResult.data||[];chariowProducts=productsResult.data||[];
 }
 if(shopify){
  const [salesResult,productsResult]=await Promise.all([
   supabase.from("commerce_sales").select("id,external_sale_id,sale_status,payment_status,amount,currency,product_name,external_created_at").eq("workspace_id",workspaceId).eq("connection_id",shopify.id).order("external_created_at",{ascending:false}).limit(12),
   supabase.from("commerce_products").select("id,name,product_type,product_status,price,currency,image_url,public_url").eq("workspace_id",workspaceId).eq("connection_id",shopify.id).order("name").limit(100)
  ]);
  shopifySales=salesResult.data||[];shopifyProducts=productsResult.data||[];
 }
 if(maketou){
  const [salesResult,productsResult]=await Promise.all([
   supabase.from("commerce_sales").select("id,external_sale_id,sale_status,payment_status,amount,currency,product_name,external_created_at,product_id").eq("workspace_id",workspaceId).eq("connection_id",maketou.id).order("external_created_at",{ascending:false}).limit(12),
   supabase.from("commerce_products").select("id,external_product_id,name,product_type,product_status,price,currency,public_url").eq("workspace_id",workspaceId).eq("connection_id",maketou.id).order("name").limit(100)
  ]);
  maketouSales=salesResult.data||[];maketouProducts=productsResult.data||[];
 }
 const total=(key:keyof Summary)=>summaries.reduce((n,row)=>n+Number(row[key]||0),0);
 const chariowRevenueByCurrency=summaries.map(row=>money(Number(row.gross_revenue||0),row.currency)).join(" · ")||"—";
 const shopifyRevenue=shopifySales.filter(row=>["paid","partially_paid"].includes(String(row.payment_status||"").toLowerCase())).reduce((sum,row)=>sum+Number(row.amount||0),0);
 const shopifyCurrency=shopifySales.find(row=>row.currency)?.currency||"XOF";
 const connectedCount=stores.filter(s=>s.is_active&&connectedIds.has(s.id)).length+connections.filter(c=>c.status==="connected"&&!c.project_id).length;
 const shopifyConfigured=Boolean(process.env.SHOPIFY_CLIENT_ID&&process.env.SHOPIFY_CLIENT_SECRET);
 return <main className="dashboard-main module-main">
  <Link href="/dashboard" className="module-back">← Tableau de bord</Link>
  <header className="dashboard-header"><div><div className="eyebrow">ZENIT / COMMERCE & VENTES</div><h1>Mes boutiques.</h1><p>Regroupez vos boutiques physiques et digitales. Consultez les produits, les ventes et les revenus transmis par les plateformes réellement connectées.</p></div><span className="status-pill">{connectedCount} connectée(s)</span></header>
  {paramsValue.imported&&<div className="success-banner">Boutique ajoutée. Son statut sera actualisé après une autorisation vérifiée.</div>}
  {paramsValue.error&&<div className="form-message">Import impossible : vérifiez le nom, l’URL et réessayez.</div>}
  {paramsValue.synced!==undefined&&<div className="success-banner"><CheckCircle2 size={16}/> Chariow : {paramsValue.products||0} produit(s) et {paramsValue.synced} vente(s) importé(s) ou actualisé(s).</div>}
  {paramsValue.sync_error&&<div className="form-message">La synchronisation Chariow a échoué. Vérifiez les droits de la connexion et le format de réponse de la boutique.</div>}
  {paramsValue.shopify_error==="invalid_shop"&&<div className="form-message">Adresse Shopify invalide. Utilisez le domaine officiel de votre boutique, par exemple ma-boutique.myshopify.com.</div>}

  <section className="store-connect-grid">{storeTypes.map(item=>{
   const connection=connections.find(x=>x.provider===item.key&&x.status==="connected");
   const isConnected=connectedProviders.has(item.key);
   const detailHref=item.key==="chariow"?"#chariow-details":item.key==="maketou"?"#maketou-details":item.key==="shopify"?"#shopify-details":connection?.project_id?"/dashboard/saas/"+connection.project_id:"/dashboard/boutiques#boutiques-list";
   return <article key={item.key}>
    <div className="store-platform-top"><span className={"store-brand "+item.key}>{item.letter}</span><span className={isConnected?"workspace-ready":"integration-pending"}>{isConnected?"Déjà connecté":"À connecter"}</span></div>
    <b>{item.label}</b><small>{item.detail}</small>
    {isConnected?<Link className="button small" href={detailHref}>Voir les données <ArrowUpRight size={13}/></Link>:
      item.key==="shopify"?<Link className="integration-add" href="#shopify-connect">Connecter Shopify <ArrowUpRight size={14}/></Link>:
      item.key==="chariow"?<Link className="integration-add" href="/dashboard/produits-numeriques#chariow-connect">Connecter Chariow <ArrowUpRight size={14}/></Link>:
      item.key==="maketou"?<Link className="integration-add" href="/dashboard/produits-numeriques">Voir les possibilités <ArrowUpRight size={14}/></Link>:
      <button className="integration-add" disabled>Connexion à finaliser</button>}
   </article>;
  })}</section>

  <section id="boutiques-list" className="module-list"><div className="workspace-list-head"><div><h2>Boutiques de votre espace</h2><p>Chaque boutique autorisée ouvre son suivi des produits et des transactions.</p></div></div>
   {connections.filter(c=>c.status==="connected").map(c=><article className="workspace-row" key={"connection-"+c.id}><div className="workspace-symbol"><ShoppingBag size={22}/></div><div><b>{c.display_name||c.provider}</b><small>{c.provider.toUpperCase()} · {c.last_synced_at?"Dernière synchronisation : "+new Date(c.last_synced_at).toLocaleString("fr-FR"):"Autorisation active"}</small></div><span className="workspace-ready">Connectée</span><Link className="button small" href={c.provider==="chariow"?"#chariow-details":c.provider==="maketou"?"#maketou-details":c.provider==="shopify"?"#shopify-details":"/dashboard/boutiques"}>Voir plus <ArrowUpRight size={14}/></Link></article>)}
   {stores.map(store=>{const isConnected=store.is_active&&connectedIds.has(store.id);return <article className="workspace-row" key={store.id}><div className="workspace-symbol"><Store size={21}/></div><div><b>{store.name}</b><small>{store.website_url||"URL non renseignée"}</small></div><span className={isConnected?"workspace-ready":"integration-pending"}>{isConnected?"Déjà connecté":"À connecter"}</span><Link className="button small" href={"/dashboard/boutiques/"+store.id}>Voir plus <ArrowUpRight size={14}/></Link></article>})}
   {!stores.length&&!connections.length&&<div className="module-empty"><Store size={30}/><b>Aucune boutique connectée</b><span>Connectez Shopify ou Chariow pour importer vos premières données commerciales.</span></div>}
  </section>

  <section id="shopify-connect" className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">CONNEXION MARCHANDE OFFICIELLE</div><h2>Connecter une boutique Shopify</h2><p className="module-description">Saisissez le domaine Shopify puis autorisez Zenit à lire les produits et les commandes. La connexion ne demande pas l’accès à vos informations personnelles clients.</p></div><span className="store-brand shopify">S</span></div>
   {shopifyConfigured?<form action="/api/integrations/oauth/start" method="get" className="module-form"><input type="hidden" name="provider" value="shopify"/><label>Domaine de la boutique Shopify<input name="shop" required placeholder="ma-boutique.myshopify.com" pattern="[a-zA-Z0-9][a-zA-Z0-9-]*[.]myshopify[.]com" title="Format attendu : ma-boutique.myshopify.com"/></label><button className="button"><ShieldCheck size={16}/> Autoriser Shopify</button></form>:<div className="integration-note"><KeyRound size={18}/><div><b>Identifiants Shopify à configurer</b><p>Ajoutez <code>SHOPIFY_CLIENT_ID</code> et <code>SHOPIFY_CLIENT_SECRET</code> dans les variables Render, puis déclarez l’URL de redirection <code>https://zenit-unv7.onrender.com/api/integrations/oauth/callback</code> dans votre application Shopify. Les permissions demandées sont <code>read_products</code> et <code>read_orders</code>.</p></div></div>}
   {shopify&&<div className="integration-note"><CheckCircle2 size={18}/><div><b>{shopify.display_name} est connectée.</b><p>Les produits et commandes sont synchronisés automatiquement par le moteur Zenit lorsque le service de synchronisation est activé.</p></div></div>}
  </section>

  {shopify&&<section id="shopify-details" className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">SHOPIFY / DONNÉES IMPORTÉES</div><h2>{shopify.display_name}</h2><p className="module-description">Produits et commandes lus via l’autorisation Shopify.</p></div><span className="store-brand shopify">S</span></div>
   <div className="project-analytics-kpis"><article><span><Package size={15}/>Produits</span><b>{shopifyProducts.length}</b><small>Catalogue importé</small></article><article><span><ShoppingBag size={15}/>Commandes récentes</span><b>{shopifySales.length}</b><small>Fenêtre synchronisée</small></article><article><span><Wallet size={15}/>Revenus confirmés</span><b>{money(shopifyRevenue,shopifyCurrency)}</b><small>Statuts payés / partiellement payés</small></article><article><span><CheckCircle2 size={15}/>Statut de synchro</span><b>{shopify.sync_status==="success"?"À jour":shopify.sync_status==="error"?"À vérifier":"En cours"}</b><small>{shopify.last_synced_at?new Date(shopify.last_synced_at).toLocaleDateString("fr-FR"):"En attente du premier passage"}</small></article></div>
   {shopify.last_sync_error&&<div className="form-message">{shopify.last_sync_error}</div>}
   <div className="workspace-list-head"><div><h2>Produits Shopify</h2><p>{shopifyProducts.length} produit(s) récupéré(s) dans le catalogue.</p></div></div>
   {shopifyProducts.length?shopifyProducts.slice(0,12).map(product=><article className="workspace-row" key={product.id}><div className="workspace-symbol">{product.image_url?<img src={product.image_url} alt="" style={{width:44,height:44,objectFit:"cover",borderRadius:10}}/>:<Package size={21}/>}</div><div><b>{product.name}</b><small>{product.product_type||"Produit"} · {product.product_status||"Statut inconnu"}</small></div><strong>{product.price===null?"Prix non renseigné":money(Number(product.price),product.currency||"XOF")}</strong>{product.public_url&&<a className="digital-platform-link" href={product.public_url} target="_blank" rel="noreferrer">Voir <ArrowUpRight size={14}/></a>}</article>):<div className="module-empty"><Package size={25}/><b>Catalogue en attente</b><span>Les produits apparaîtront après la première synchronisation Shopify.</span></div>}
   <div className="workspace-list-head"><div><h2>Commandes récentes</h2><p>Les commandes des 60 derniers jours accessibles avec la permission accordée.</p></div></div>
   {shopifySales.length?<div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>Commande</th><th>Statut</th><th>Paiement</th><th>Montant</th><th>Date</th></tr></thead><tbody>{shopifySales.map(sale=><tr key={sale.id}><td><b>{sale.product_name||"Commande Shopify"}</b><small>{sale.external_sale_id}</small></td><td>{sale.sale_status}</td><td>{sale.payment_status||"—"}</td><td>{sale.amount===null?"—":money(Number(sale.amount),sale.currency||"XOF")}</td><td>{sale.external_created_at?new Date(sale.external_created_at).toLocaleDateString("fr-FR"):"—"}</td></tr>)}</tbody></table></div>:<div className="module-empty"><ShoppingBag size={25}/><b>Aucune commande importée</b><span>Les commandes apparaîtront après la première synchronisation.</span></div>}
  </section>}

  {chariow&&<section id="chariow-details" className="module-form-card"><div className="chariow-connect-head"><div><div className="eyebrow">CHARIOW / BOUTIQUE AUTORISÉE</div><h2>{chariow.display_name||"Chariow"}</h2><p className="module-description">Statistiques et ventes importées depuis votre boutique Chariow.</p></div><span className="store-brand chariow">C</span></div>
   <div className="project-analytics-kpis"><article><span><ShoppingBag size={15}/>Ventes</span><b>{total("total_sales")}</b><small>Toutes périodes importées</small></article><article><span><CheckCircle2 size={15}/>Ventes terminées</span><b>{total("completed_sales")}</b><small>Statut confirmé</small></article><article><span><Wallet size={15}/>Chiffre d’affaires</span><b>{chariowRevenueByCurrency}</b><small>Montant brut</small></article><article><span><Users size={15}/>Clients distincts</span><b>{total("unique_customers")}</b><small>Selon les ID importés</small></article></div>
   <div className="chariow-sync-row"><span>{chariow.last_synced_at?"Dernière synchronisation : "+new Date(chariow.last_synced_at).toLocaleString("fr-FR"):"Aucune synchronisation"}</span>{isAdmin&&<form action={syncChariow}><input type="hidden" name="connection_id" value={chariow.id}/><button className="button small"><RefreshCw size={14}/> Synchroniser produits et ventes</button></form>}</div>
   <div className="workspace-list-head"><div><h2>Produits Chariow</h2><p>{chariowProducts.length} produit(s) importé(s).</p></div></div>
   {chariowProducts.length?chariowProducts.slice(0,12).map(product=><article className="workspace-row" key={product.id}><div className="workspace-symbol">{product.image_url?<img src={product.image_url} alt="" style={{width:44,height:44,objectFit:"cover",borderRadius:10}}/>:<Package size={21}/>}</div><div><b>{product.name}</b><small>{product.product_type||"Produit numérique"} · {product.product_status||"Statut inconnu"}</small></div><strong>{product.price===null?"Prix non renseigné":money(Number(product.price),product.currency||"XOF")}</strong>{product.public_url&&<a className="digital-platform-link" href={product.public_url} target="_blank" rel="noreferrer">Voir <ArrowUpRight size={14}/></a>}</article>):<div className="module-empty"><Package size={24}/><b>Catalogue non encore synchronisé</b><span>Lancez la synchronisation pour importer les produits publiés de Chariow.</span></div>}
   <div className="workspace-list-head"><div><h2>Dernières ventes importées</h2><p>Transactions effectivement reçues depuis Chariow.</p></div></div>{chariowSales.length?<div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>Produit</th><th>Statut</th><th>Paiement</th><th>Montant</th><th>Date</th></tr></thead><tbody>{chariowSales.map(sale=><tr key={sale.id}><td><b>{sale.product_name||"Produit numérique"}</b><small>{sale.external_sale_id}</small></td><td>{sale.sale_status}</td><td>{sale.payment_status||"—"}</td><td>{sale.amount===null?"—":money(Number(sale.amount),sale.currency||"XOF")}</td><td>{sale.external_created_at?new Date(sale.external_created_at).toLocaleDateString("fr-FR"):"—"}</td></tr>)}</tbody></table></div>:<div className="module-empty"><ShoppingBag size={24}/><b>Aucune vente importée</b><span>Les ventes apparaîtront ici après une synchronisation réussie.</span></div>}
  </section>}

  {maketou&&<section id="maketou-details" className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">MAKETOU / API CONNECTÉE</div><h2>{maketou.display_name||"Maketou"}</h2><p className="module-description">Les références produits et les paniers interrogés via Zenit sont regroupés ici. L’API publique ne donne pas accès à l’historique complet des ventes.</p></div><span className="store-brand maketou">M</span></div>
   <div className="project-analytics-kpis">
    <article><span><Package size={15}/> Produits référencés</span><b>{maketouProducts.length}</b><small>Identifiants publics enregistrés</small></article>
    <article><span><ShoppingBag size={15}/> Paniers suivis</span><b>{maketouSales.length}</b><small>Créés ou vérifiés par Zenit</small></article>
    <article><span><CheckCircle2 size={15}/> Paiements confirmés</span><b>{maketouSales.filter(sale=>sale.payment_status==="paid").length}</b><small>Statut completed</small></article>
    <article><span><RefreshCw size={15}/> Dernière vérification</span><b>{maketou.last_synced_at?new Date(maketou.last_synced_at).toLocaleDateString("fr-FR"):"—"}</b><small>Contrôle manuel par API</small></article>
   </div>
   <div className="chariow-sync-row"><span>Pour ajouter un produit, créer un paiement ou vérifier un panier :</span><Link className="button small" href="/dashboard/produits-numeriques#maketou-details">Ouvrir Maketou dans Produits numériques <ArrowUpRight size={14}/></Link></div>
   <div className="workspace-list-head"><div><h2>Derniers paniers vérifiés</h2><p>Le montant n’est pas fourni par l’endpoint de statut de panier ; Zenit ne l’invente pas.</p></div></div>
   {maketouSales.length?<div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>Panier</th><th>Statut</th><th>Produit</th><th>Montant</th><th>Date</th></tr></thead><tbody>{maketouSales.map(sale=><tr key={sale.id}><td><b>{sale.external_sale_id.slice(0,18)}…</b></td><td>{sale.sale_status}</td><td>{sale.product_name||"—"}</td><td>{sale.amount===null?"Non transmis":money(Number(sale.amount),sale.currency||"XOF")}</td><td>{sale.external_created_at?new Date(sale.external_created_at).toLocaleDateString("fr-FR"):"—"}</td></tr>)}</tbody></table></div>:<div className="module-empty"><ShoppingBag size={24}/><b>Aucun panier vérifié pour le moment</b><span>Créez un lien de paiement Maketou depuis le module Produits numériques ou vérifiez un identifiant de panier existant.</span></div>}
   <a className="digital-platform-link" href="https://docs-api.maketou.com/" target="_blank" rel="noreferrer">Documentation officielle Maketou <ExternalLink size={13}/></a>
  </section>}

  <section className="module-form-card"><div className="eyebrow">AJOUT MANUEL</div><h2>Enregistrer une boutique à suivre</h2><p className="module-description">Vous pouvez enregistrer une boutique pour centraliser son lien. Cet ajout seul ne donne pas accès aux ventes privées : une autorisation officielle reste nécessaire.</p><form action={importStore} className="module-form"><label>Nom de la boutique<input name="name" required minLength={2} placeholder="Ex. Ma boutique"/></label><label>Plateforme<select name="provider" defaultValue="woocommerce"><option value="woocommerce">WooCommerce (à connecter)</option><option value="other">Autre / API personnalisée</option></select></label><label>URL de la boutique<input name="url" type="url" required placeholder="https://ma-boutique.com"/></label><button className="button">Enregistrer la boutique <ArrowUpRight size={15}/></button></form></section>
  <section className="integration-note"><PlugZap size={19}/><div><b>Vos données restent séparées par boutique</b><p>Zenit n’additionne pas les ventes de plateformes différentes sans harmoniser leurs devises et statuts. Les chiffres affichés dans chaque fiche correspondent aux données importées de la plateforme concernée.</p></div></section>
 </main>;
}
