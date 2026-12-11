import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowUpRight,BookOpen,Download,Package,ShoppingBag,CheckCircle2,PlugZap,KeyRound,RefreshCw,Store,ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {addDigitalProduct,connectChariow,addMaketouProduct,connectMaketou,createMaketouCheckout,syncMaketouCart} from "./actions";
export const dynamic="force-dynamic";
const money=(value:number,currency:string)=>{try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:currency||"XOF",maximumFractionDigits:0}).format(value);}catch{return value.toLocaleString("fr-FR")+" "+currency;}};
export default async function DigitalProductsPage({searchParams}:{searchParams:Promise<{added?:string;error?:string;chariow_connected?:string;chariow_error?:string;maketou_connected?:string;maketou_error?:string;maketou_product_added?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).limit(1);const membership=memberships?.[0];if(!membership)redirect("/dashboard");
 const [productSourcesResult,connectionResult,params]=await Promise.all([
  supabase.from("data_sources").select("project_id,name,config").eq("workspace_id",membership.workspace_id).eq("source","other").contains("config",{provider:"digital_product"}),
  supabase.from("integration_connections").select("id,provider,display_name,status,last_synced_at").eq("workspace_id",membership.workspace_id).in("provider",["chariow","maketou"]).order("created_at",{ascending:false}),
  searchParams
 ]);
 const paramsValue=await params;const productProjectIds=(productSourcesResult.data||[]).map(source=>source.project_id).filter(Boolean) as string[];
 const {data:manualProductsData}=productProjectIds.length?await supabase.from("tracked_projects").select("id,name,website_url,created_at,is_active").eq("workspace_id",membership.workspace_id).in("id",productProjectIds).order("created_at",{ascending:false}):{data:[]};
 const products=manualProductsData||[];
 const connections=connectionResult.data||[];
 const chariow=connections.find(connection=>connection.provider==="chariow"&&connection.status==="connected");
 const maketou=connections.find(connection=>connection.provider==="maketou"&&connection.status==="connected");
 const [{data:catalogRows},{data:saleRows}]=chariow?await Promise.all([
  supabase.from("commerce_products").select("id,external_product_id,name,product_type,product_status,price,currency,public_url,image_url,synced_at").eq("workspace_id",membership.workspace_id).eq("connection_id",chariow.id).order("name",{ascending:true}).limit(200),
  supabase.from("commerce_sales").select("id,amount,currency,sale_status,payment_status").eq("workspace_id",membership.workspace_id).eq("connection_id",chariow.id).limit(1000)
 ]):[{data:[]},{data:[]}];
 const [{data:maketouCatalogRows},{data:maketouSaleRows}]=maketou?await Promise.all([
  supabase.from("commerce_products").select("id,external_product_id,name,product_type,product_status,price,currency,public_url,image_url,synced_at").eq("workspace_id",membership.workspace_id).eq("connection_id",maketou.id).order("name").limit(200),
  supabase.from("commerce_sales").select("id,external_sale_id,sale_status,payment_status,amount,currency,product_name,external_created_at,product_id,payload").eq("workspace_id",membership.workspace_id).eq("connection_id",maketou.id).order("external_created_at",{ascending:false}).limit(200)
 ]):[{data:[]},{data:[]}];
 const catalog=catalogRows||[];const sales=saleRows||[];
 const maketouCatalog=maketouCatalogRows||[];const maketouSales=maketouSaleRows||[];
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
  {paramsValue.maketou_connected&&<div className="success-banner"><CheckCircle2 size={16}/> La clé Maketou a été vérifiée et stockée de façon sécurisée.</div>}
  {paramsValue.maketou_product_added&&<div className="success-banner"><CheckCircle2 size={16}/> La référence produit Maketou a été enregistrée dans Zenit.</div>}
  {paramsValue.maketou_error&&<div className="form-message">Action Maketou impossible ({paramsValue.maketou_error}). Vérifiez l’identifiant du produit, la clé API ou l’état du panier.</div>}

  <section className="digital-platform-grid">
   <article className="digital-platform-card">
    <div className="digital-platform-head"><span className="digital-platform-logo chariow">C</span><span className={chariow?"workspace-ready":"integration-pending"}>{chariow?"Connectée":"À connecter"}</span></div>
    <h3>Chariow</h3><p>Importez le catalogue de produits numériques, les ventes et les montants encaissés depuis votre boutique.</p>
    {chariow?<><small><CheckCircle2 size={14}/> {catalog.length} produit(s) · {sales.length} vente(s) importée(s)</small><Link className="button small" href="/dashboard/boutiques#chariow-details">Voir les ventes et synchroniser <ArrowUpRight size={14}/></Link></>:<><small>Mode API manuel : une clé propre à cette boutique est requise actuellement.</small>{isAdmin&&<Link className="integration-add" href="#chariow-connect">Configurer l’API <ArrowUpRight size={14}/></Link>}</>}
   </article>
   <article className="digital-platform-card">
    <div className="digital-platform-head"><span className="digital-platform-logo maketou">M</span><span className={maketou?"workspace-ready":"integration-pending"}>{maketou?"Connectée":"À connecter"}</span></div>
    <h3>Maketou</h3><p>Connectez votre boutique, référencez vos produits avec leur identifiant public, créez des liens de paiement et vérifiez les statuts des paniers.</p>
    <small>{maketou?maketouCatalog.length+" produit(s) référencé(s) · "+maketouSales.length+" panier(s) suivi(s)":"Connexion par clé API Maketou, validée auprès de leur API et conservée dans Supabase Vault."}</small>
    {maketou?<Link className="button small" href="#maketou-details">Ouvrir le suivi Maketou <ArrowUpRight size={14}/></Link>:<Link className="integration-add" href="#maketou-connect">Configurer l’API <ArrowUpRight size={14}/></Link>}
    <a className="digital-platform-link" href="https://docs-api.maketou.com/" target="_blank" rel="noreferrer">Documentation API <ArrowUpRight size={14}/></a>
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
   <div className="eyebrow">MODE API DE LA BOUTIQUE</div><h2>Configurer la connexion Chariow</h2>
   <p className="module-description">La documentation publique de Chariow prévoit actuellement une clé API propre à la boutique, et non un écran d’autorisation OAuth marchand. En attendant une éventuelle connexion partenaire automatique, cette méthode sert de solution technique de secours.</p>
   <form action={connectChariow} className="module-form">
    <label>Clé API Chariow<input name="api_key" type="password" required minLength={16} autoComplete="off" placeholder="Collez votre clé API Chariow"/></label>
    <button className="button"><KeyRound size={16}/> Vérifier la clé API Chariow</button>
   </form>
   <div className="integration-note"><ShieldCheck size={18}/><div><b>Accès protégé</b><p>La clé est validée auprès de Chariow et stockée dans Supabase Vault. Seuls les propriétaires et administrateurs de l’espace peuvent lancer une synchronisation.</p></div></div>
  </section>}

  {!maketou&&isAdmin&&<section id="maketou-connect" className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">MODE API DE LA BOUTIQUE</div><h2>Configurer la connexion Maketou</h2><p className="module-description">Maketou rattache sa clé API à une boutique et sa documentation publique ne décrit pas de parcours OAuth marchand. Cette configuration reste donc une méthode API technique tant que le fournisseur ne propose pas d’autorisation automatique.</p></div><span className="digital-platform-logo maketou">M</span></div>
   <form action={connectMaketou} className="module-form">
    <label>Nom de votre boutique<input name="store_name" required minLength={2} placeholder="Ex. Ma boutique de formations"/></label>
    <label>URL publique de la boutique (facultative)<input name="store_url" type="url" placeholder="https://ma-boutique.maketou.com"/></label>
    <label>Clé API Maketou<input name="api_key" type="password" required minLength={16} autoComplete="off" placeholder="Collez votre clé API Maketou"/></label>
    <button className="button"><KeyRound size={16}/> Vérifier la clé API Maketou</button>
   </form>
   <div className="integration-note"><ShieldCheck size={18}/><div><b>Clé protégée</b><p>La clé n’est jamais renvoyée au navigateur ni stockée en clair dans les tables métier. Elle est enregistrée dans le coffre-fort Supabase.</p></div></div>
  </section>}
  {maketou&&<section id="maketou-details" className="module-form-card">
   <div className="chariow-connect-head"><div><div className="eyebrow">MAKETOU / BOUTIQUE CONNECTÉE</div><h2>{maketou.display_name}</h2><p className="module-description">Suivez les produits référencés et les paniers que votre intégration Zenit peut interroger. Les anciennes ventes non accessibles par API ne sont pas importées.</p></div><span className="digital-platform-logo maketou">M</span></div>
   <div className="project-analytics-kpis">
    <article><span><Package size={16}/> Produits référencés</span><b>{maketouCatalog.length}</b><small>Identifiants publics enregistrés</small></article>
    <article><span><ShoppingBag size={16}/> Paniers suivis</span><b>{maketouSales.length}</b><small>Paniers vérifiés par API</small></article>
    <article><span><CheckCircle2 size={16}/> Paiements confirmés</span><b>{maketouSales.filter(sale=>sale.payment_status==="paid").length}</b><small>Statut completed</small></article>
   </div>
   <div className="module-form-card">
    <h2>Référencer un produit Maketou</h2><p className="module-description">Copiez l’« Identifiant public du produit » depuis le détail de votre produit dans Maketou. L’API ne fournit pas d’endpoint documenté pour importer tout le catalogue automatiquement.</p>
    <form action={addMaketouProduct} className="module-form">
     <label>Nom du produit<input name="name" required placeholder="Ex. Formation complète"/></label>
     <label>Identifiant public (productDocumentId)<input name="product_document_id" required minLength={8} placeholder="Identifiant public Maketou"/></label>
     <label>Lien de la page produit (facultatif)<input name="public_url" type="url" placeholder="https://maketou.com/produit/..."/></label>
     <label>Prix (facultatif)<input name="price" type="number" min="0" step="0.01" placeholder="Ex. 15000"/></label>
     <label>Devise<select name="currency" defaultValue="XOF"><option value="XOF">FCFA (XOF)</option><option value="GHS">Cedi (GHS)</option><option value="NGN">Naira (NGN)</option><option value="USD">Dollar (USD)</option><option value="EUR">Euro (EUR)</option></select></label>
     <button className="button">Enregistrer le produit <ArrowUpRight size={15}/></button>
    </form>
   </div>
   <div className="module-form-card">
    <h2>Créer un lien de paiement Maketou</h2><p className="module-description">Zenit transmet les informations nécessaires à Maketou pour créer un panier, puis ouvre la page de paiement retournée par leur API. Les coordonnées client servent à lancer le paiement et ne sont pas conservées dans Zenit.</p>
    <form action={createMaketouCheckout} className="module-form">
     <label>Identifiant public du produit<input name="product_document_id" required minLength={8} placeholder="productDocumentId"/></label>
     <label>Prénom du client<input name="first_name" required placeholder="Prénom"/></label>
     <label>Nom du client<input name="last_name" required placeholder="Nom"/></label>
     <label>Email du client<input name="email" type="email" required placeholder="client@exemple.com"/></label>
     <label>Téléphone (facultatif)<input name="phone" type="tel" placeholder="+228 ..."/></label>
     <button className="button"><ShoppingBag size={16}/> Créer le panier et ouvrir le paiement</button>
    </form>
   </div>
   <div className="workspace-list-head"><div><h2>Produits Maketou référencés</h2><p>{maketouCatalog.length} référence(s) enregistrée(s) manuellement.</p></div></div>
   {maketouCatalog.map(product=><article className="workspace-row" key={product.id}><div className="workspace-symbol"><Package size={21}/></div><div><b>{product.name}</b><small>productDocumentId : {product.external_product_id}</small></div><span className="integration-pending">Référencé</span><strong>{product.price===null?"Prix non renseigné":money(Number(product.price),product.currency||"XOF")}</strong></article>)}
   {!maketouCatalog.length&&<div className="module-empty"><Package size={24}/><b>Aucun produit enregistré</b><span>Ajoutez un identifiant public Maketou pour pouvoir créer un lien de paiement.</span></div>}
   <div className="workspace-list-head"><div><h2>Paniers et paiements suivis</h2><p>Les paniers créés depuis Zenit ou vérifiés manuellement apparaissent ici.</p></div></div>
   {maketouSales.map(sale=><article className="workspace-row" key={sale.id}><div className="workspace-symbol"><ShoppingBag size={21}/></div><div><b>{sale.product_name||"Panier Maketou"}</b><small>ID panier : {sale.external_sale_id} · {sale.external_created_at?new Date(sale.external_created_at).toLocaleString("fr-FR"):"Date inconnue"}</small></div><span className={sale.payment_status==="paid"?"workspace-ready":"integration-pending"}>{sale.sale_status}</span><form action={syncMaketouCart}><input type="hidden" name="cart_id" value={sale.external_sale_id}/><input type="hidden" name="product_document_id" value={sale.product_id||""}/><button className="button small"><RefreshCw size={14}/> Vérifier</button></form></article>)}
   <div className="module-form-card">
    <h2>Vérifier un autre panier</h2><p className="module-description">Pour un paiement initié depuis votre propre site, collez son identifiant de panier. Zenit interroge Maketou et met à jour uniquement le statut disponible.</p>
    <form action={syncMaketouCart} className="module-form">
     <label>Identifiant du panier Maketou<input name="cart_id" required minLength={8} placeholder="UUID du panier"/></label>
     <label>Identifiant produit (facultatif)<input name="product_document_id" placeholder="productDocumentId"/></label>
     <button className="button"><RefreshCw size={15}/> Vérifier le statut du panier</button>
    </form>
   </div>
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
