import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowUpRight,BookOpen,Download,Package,ShoppingBag,CheckCircle2,PlugZap,KeyRound,RefreshCw,Store,ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {addDigitalProduct,connectChariow} from "./actions";
export const dynamic="force-dynamic";
const money=(value:number,currency:string)=>{try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:currency||"XOF",maximumFractionDigits:0}).format(value);}catch{return value.toLocaleString("fr-FR")+" "+currency;}};
export default async function DigitalProductsPage({searchParams}:{searchParams:Promise<{added?:string;error?:string;chariow_connected?:string;chariow_error?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 const [productSourcesResult,connectionResult,params]=await Promise.all([
  supabase.from("data_sources").select("project_id,name,config").eq("workspace_id",membership.workspace_id).eq("source","other").contains("config",{provider:"digital_product"}),
  supabase.from("integration_connections").select("id,provider,display_name,status,last_synced_at").eq("workspace_id",membership.workspace_id).in("provider",["chariow","maketou"]).order("created_at",{ascending:false}),
  searchParams
 ]);
 const paramsValue=await params;const productProjectIds=(productSourcesResult.data||[]).map(source=>source.project_id).filter(Boolean) as string[];
 const {data:products}=productProjectIds.length?await supabase.from("tracked_projects").select("id,name,website_url,created_at,is_active").eq("workspace_id",membership.workspace_id).in("id",productProjectIds).order("created_at",{ascending:false}):{data:[]};
 const connections=connectionResult.data||[];
 const chariow=connections.find(connection=>connection.provider==="chariow"&&connection.status==="connected");
 const [{data:catalogRows},{data:saleRows}]=chariow?await Promise.all([
  supabase.from("commerce_products").select("id,external_product_id,name,product_type,product_status,price,currency,public_url,image_url,synced_at").eq("workspace_id",membership.workspace_id).eq("connection_id",chariow.id).order("name",{ascending:true}).limit(200),
  supabase.from("commerce_sales").select("id,amount,currency,sale_status,payment_status").eq("workspace_id",membership.workspace_id).eq("connection_id",chariow.id).limit(1000)
 ]):[{data:[]},{data:[]}];
 const catalog=catalogRows||[];const sales=saleRows||[];
 const revenueByCurrency=new Map<string,number>();
 for(const row of sales.filter(row=>["paid","completed","success","succeeded"].includes(String(row.payment_status||row.sale_status).toLowerCase()))){
  const currency=String(row.currency||"XOF");
  revenueByCurrency.set(currency,(revenueByCurrency.get(currency)||0)+Number(row.amount||0));
 }
 const revenueLabel=revenueByCurrency.size?[...revenueByCurrency.entries()].map(([currency,value])=>money(value,currency)).join(" · "):"—";
 const isAdmin=["owner","admin"].includes(membership.role);
 return <main className="dashboard-main module-main">
  <Link href="/dashboard" className="module-back">← Tableau de bord</Link>
  <header className="dashboard-header"><div><div className="eyebrow">ZENIT / COMMERCE DIGITAL</div><h1>Produits numériques.</h1><p>Regroupez vos ebooks, formations, fichiers, licences et offres vendues en ligne. Suivez les produits importés et leurs ventes dans un même espace.</p></div><span className="status-pill">{catalog.length+products.length} produit(s) visibles</span></header>
  {paramsValue.added&&<div className="success-banner"><CheckCircle2 size={16}/> Produit ajouté à votre espace.</div>}
  {paramsValue.error&&<div className="form-message">Impossible d’ajouter le produit. Vérifiez les informations et vos droits.</div>}
  {paramsValue.chariow_connected&&<div className="success-banner"><CheckCircle2 size={16}/> Votre boutique Chariow est autorisée et sa clé a été stockée de façon sécurisée.</div>}
  {paramsValue.chariow_error&&<div className="form-message">Connexion Chariow non terminée ({paramsValue.chariow_error}). Vérifiez la clé API et les droits administrateur.</div>}

  <section className="digital-platform-grid">
   <article className="digital-platform-card">
    <div className="digital-platform-head"><span className="digital-platform-logo chariow">C</span><span className={chariow?"workspace-ready":"integration-pending"}>{chariow?"Connectée":"À connecter"}</span></div>
    <h3>Chariow</h3><p>Importez le catalogue de produits numériques, les ventes et les montants encaissés depuis votre boutique.</p>
    {chariow?<><small><CheckCircle2 size={14}/> {catalog.length} produit(s) · {sales.length} vente(s) importée(s)</small><Link className="button small" href="/dashboard/boutiques#chariow-details">Voir les ventes et synchroniser <ArrowUpRight size={14}/></Link></>:<small>Connexion par clé API Chariow. La clé est envoyée uniquement au serveur puis conservée dans Supabase Vault.</small>}
   </article>
   <article className="digital-platform-card">
    <div className="digital-platform-head"><span className="digital-platform-logo maketou">M</span><span className="integration-pending">Connexion catalogue limitée</span></div>
    <h3>Maketou</h3><p>Référencez vos liens et identifiants produits Maketou. L’API publique documentée permet de créer un panier et d’en vérifier le paiement.</p>
    <small>La lecture automatique du catalogue complet et de l’historique des ventes n’est pas documentée actuellement. Zenit ne simulera pas ces données.</small>
    <a className="digital-platform-link" href="https://docs-api.maketou.com/" target="_blank" rel="noreferrer">Consulter l’API Maketou <ArrowUpRight size={14}/></a>
   </article>
  </section>

  {chariow&&<section className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">BOUTIQUE AUTORISÉE</div><h2>{chariow.display_name||"Chariow"}</h2><p className="module-description">Dernière synchronisation : {chariow.last_synced_at?new Date(chariow.last_synced_at).toLocaleString("fr-FR"):"aucune synchronisation réussie"}.</p></div><span className="chariow-mark">C</span></div>
   <div className="project-analytics-kpis">
    <article><span><Package size={16}/> Produits importés</span><b>{catalog.length}</b><small>Catalogue synchronisé</small></article>
    <article><span><ShoppingBag size={16}/> Ventes importées</span><b>{sales.length}</b><small>Transactions reçues</small></article>
    <article><span><CheckCircle2 size={16}/> Revenus confirmés</span><b>{revenueLabel}</b><small>Selon les statuts importés</small></article>
   </div>
   <div className="chariow-sync-row"><span>La synchronisation actualise le catalogue et les ventes.</span><Link className="button small" href="/dashboard/boutiques#chariow-details"><RefreshCw size={14}/> Ouvrir le centre de synchronisation</Link></div>
  </section>}
  {!chariow&&isAdmin&&<section id="chariow-connect" className="module-form-card">
   <div className="eyebrow">CONNEXION SÉCURISÉE</div><h2>Connecter votre boutique Chariow</h2>
   <p className="module-description">Dans Chariow, créez une clé API en lecture seule depuis les paramètres développeur de votre boutique, puis collez-la ici. Elle n’est jamais affichée à nouveau ni enregistrée dans le navigateur.</p>
   <form action={connectChariow} className="module-form">
    <label>Clé API Chariow<input name="api_key" type="password" required minLength={16} autoComplete="off" placeholder="Collez votre clé API Chariow"/></label>
    <button className="button"><KeyRound size={16}/> Vérifier et connecter Chariow</button>
   </form>
   <div className="integration-note"><ShieldCheck size={18}/><div><b>Accès protégé</b><p>La clé est validée auprès de Chariow et stockée dans Supabase Vault. Seuls les propriétaires et administrateurs de l’espace peuvent lancer une synchronisation.</p></div></div>
  </section>}

  <section className="digital-types">
   <div><BookOpen/><b>Formations & ebooks</b><small>Cours, guides et livres numériques</small></div>
   <div><Download/><b>Fichiers & licences</b><small>Documents, templates et logiciels</small></div>
   <div><ShoppingBag/><b>Produits vendus en ligne</b><small>Produits importés et liens de vente</small></div>
  </section>
  <section className="module-form-card">
   <div className="eyebrow">CATALOGUE ZENIT</div><h2>Ajouter une référence produit</h2>
   <p className="module-description">Ajoutez un produit vendu sur votre propre site ou une plateforme numérique. Cette référence est personnelle : elle ne sera pas présentée comme une donnée importée de la plateforme.</p>
   <form action={addDigitalProduct} className="module-form">
    <label>Nom du produit<input name="name" required minLength={2} placeholder="Ex. Formation marketing digital"/></label>
    <label>Lien de la page de vente<input name="url" type="url" required placeholder="https://ma-boutique.com/mon-produit"/></label>
    <button className="button">Ajouter au catalogue <ArrowUpRight size={15}/></button>
   </form>
  </section>
  <section className="module-list">
   <div className="workspace-list-head"><div><h2>Catalogue de votre espace</h2><p>{catalog.length} produit(s) synchronisé(s) depuis Chariow et {products.length} référence(s) ajoutée(s) manuellement.</p></div></div>
   {catalog.map(product=><article className="workspace-row" key={"chariow-"+product.id}>
    <div className="workspace-symbol">{product.image_url?<img src={product.image_url} alt="" style={{width:46,height:46,objectFit:"cover",borderRadius:10}}/>:<Package size={21}/>}</div>
    <div><b>{product.name}</b><small>Chariow · {product.product_type||"Produit numérique"} · ID {product.external_product_id}</small></div>
    <span className="workspace-ready">{product.product_status||"Importé"}</span>
    <strong>{product.price===null?"Prix non renseigné":money(Number(product.price),product.currency||"XOF")}</strong>
    {product.public_url&&<a className="digital-platform-link" href={product.public_url} target="_blank" rel="noreferrer">Voir <ArrowUpRight size={14}/></a>}
   </article>)}
   {products.map(product=><article className="workspace-row" key={product.id}>
    <div className="workspace-symbol"><Package size={21}/></div>
    <div><b>{product.name}</b><small>Référence Zenit · {product.website_url||"Lien non renseigné"}</small></div>
    <span className="integration-pending">Ajout manuel</span>
    <Link className="button small" href={"/dashboard/produits-numeriques/"+product.id}>Détails <ArrowUpRight size={14}/></Link>
   </article>)}
   {!catalog.length&&!products.length&&<div className="module-empty"><Package size={28}/><b>Votre catalogue est vide</b><span>Connectez Chariow ou ajoutez votre première référence produit.</span></div>}
  </section>
 </main>;
}
