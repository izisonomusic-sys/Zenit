import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowUpRight,Globe2,Layers3,Activity,Code2,KeyRound,ShieldCheck,Store,ChartNoAxesCombined} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {createSaaS} from "./actions";
export const dynamic="force-dynamic";
const labels:Record<string,string>={saas:"SaaS",website:"Site web",web_app:"Application web",mobile_app:"Application mobile"};
const currencyLabel:Record<string,string>={XOF:"FCFA (XOF)",GHS:"Cedi (GHS)",NGN:"Naira (NGN)",USD:"Dollar (USD)",EUR:"Euro (EUR)"};
export default async function SaaSPage({searchParams}:{searchParams:Promise<{created?:string;error?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:m}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1);const workspaceId=m?.[0]?.workspace_id;if(!workspaceId)redirect("/dashboard");
 const [itemsResult,sourcesResult,connectionsResult,keysResult,eventsResult,params]=await Promise.all([
  supabase.from("tracked_projects").select("id,name,platform,website_url,is_active,created_at,currency_code,timezone").eq("workspace_id",workspaceId).in("platform",["saas","website","web_app","mobile_app"]).order("created_at",{ascending:false}),
  supabase.from("data_sources").select("project_id,status,source").eq("workspace_id",workspaceId),
  supabase.from("integration_connections").select("project_id,status,provider").eq("workspace_id",workspaceId),
  supabase.from("api_keys").select("project_id").eq("workspace_id",workspaceId).is("revoked_at",null),
  supabase.from("events").select("id,project_id").eq("workspace_id",workspaceId).limit(5000),
  searchParams
 ]);
 const connectedIds=new Set<string>();
 for(const x of sourcesResult.data||[])if(x.project_id&&x.status==="connected")connectedIds.add(x.project_id);
 for(const x of connectionsResult.data||[])if(x.project_id&&x.status==="connected")connectedIds.add(x.project_id);
 for(const x of keysResult.data||[])if(x.project_id)connectedIds.add(x.project_id);
 for(const x of eventsResult.data||[])if(x.project_id)connectedIds.add(x.project_id);
 const items=itemsResult.data||[];const connected=items.filter(p=>p.is_active&&connectedIds.has(p.id));const paramsValue=await params;
 const eventsTotal=(eventsResult.data||[]).length;
 return <main className="dashboard-main module-main">
  <Link href="/dashboard" className="module-back">← Tableau de bord</Link>
  <header className="dashboard-header"><div><div className="eyebrow">ZENIT / BUSINESS INTELLIGENCE</div><h1>Mes sites et SaaS.</h1><p>Suivez l’utilisation de vos applications, vos clients, vos abonnements et les indicateurs métier que votre logiciel transmet à Zenit.</p></div><span className="status-pill">{connected.length} connecté(s)</span></header>
  {paramsValue.created&&<div className="success-banner">Votre application a été ajoutée à votre portefeuille.</div>}
  {paramsValue.error&&<div className="form-message">Impossible d’enregistrer cette application. Vérifiez le nom, l’URL, la devise et le fuseau horaire.</div>}
  <section className="project-analytics-kpis">
   <article><span><Layers3 size={17}/> Applications enregistrées</span><b>{items.length}</b><small>Sites, applications et SaaS</small></article>
   <article><span><ShieldCheck size={17}/> Applications actives</span><b>{connected.length}</b><small>Avec clé, source ou données reçues</small></article>
   <article><span><Activity size={17}/> Événements récents</span><b>{eventsTotal}</b><small>Échantillon chargé pour ce portefeuille</small></article>
   <article><span><KeyRound size={17}/> Clés actives</span><b>{(keysResult.data||[]).length}</b><small>Clés publiques et secrètes</small></article>
  </section>
  <section className="module-form-card saas-create-card">
   <div className="eyebrow">AJOUTER UN ACTIF NUMÉRIQUE</div><h2>Enregistrer un site ou un SaaS</h2>
   <p className="module-description">Zenit peut recevoir les pages vues, inscriptions, connexions, achats, abonnements et chiffres métier de votre application. Pour commencer, enregistrez le projet ci-dessous.</p>
   <form action={createSaaS} className="module-form">
    <label>Nom du site ou de l’application<input name="name" required minLength={2} placeholder="Ex. Ma plateforme de réservation"/></label>
    <label>Type<select name="kind" defaultValue="saas"><option value="saas">SaaS</option><option value="website">Site web</option><option value="web_app">Application web</option><option value="mobile_app">Application mobile</option></select></label>
    <label>URL publique<input name="website_url" type="url" placeholder="https://mon-app.com"/></label>
    <label>Devise principale<select name="currency_code" defaultValue="XOF"><option value="XOF">FCFA (XOF)</option><option value="GHS">Cedi (GHS)</option><option value="NGN">Naira (NGN)</option><option value="USD">Dollar (USD)</option><option value="EUR">Euro (EUR)</option></select></label>
    <label>Fuseau horaire<select name="timezone" defaultValue="Africa/Lome"><option value="Africa/Lome">Lomé (GMT)</option><option value="Africa/Accra">Accra (GMT)</option><option value="Africa/Abidjan">Abidjan (GMT)</option><option value="Africa/Dakar">Dakar (GMT)</option><option value="Africa/Lagos">Lagos (WAT)</option><option value="Africa/Cotonou">Cotonou (WAT)</option></select></label>
    <button className="button">Ajouter à mon portefeuille <ArrowUpRight size={15}/></button>
   </form>
  </section>
  <section className="project-connect-guide">
   <div className="project-connect-step"><span><KeyRound size={21}/></span><b>1. Générer vos accès</b><small>Créez une clé publique pour le navigateur et une clé secrète pour votre serveur.</small></div>
   <div className="project-connect-step"><span><Code2 size={21}/></span><b>2. Installer le SDK</b><small>Copiez le script dans le layout général de votre site ou SaaS.</small></div>
   <div className="project-connect-step"><span><Activity size={21}/></span><b>3. Envoyer vos événements</b><small>Transmettez les inscriptions, ventes, paiements et abonnements confirmés.</small></div>
   <div className="project-connect-step"><span><ChartNoAxesCombined size={21}/></span><b>4. Analyser l’activité</b><small>Consultez les événements, visiteurs et chiffres métiers synchronisés.</small></div>
  </section>
  <section className="module-list"><div className="workspace-list-head"><div><h2>Applications de votre espace</h2><p>{connected.length} connexion(s) active(s) sur {items.length} application(s) enregistrée(s).</p></div></div>
  {items.length?items.map(p=>{const isConnected=p.is_active&&connectedIds.has(p.id);return <article className="workspace-row" key={p.id}><div className="workspace-symbol"><Globe2 size={22}/></div><div><b>{p.name}</b><small>{labels[p.platform]||p.platform} · {p.website_url||"URL non renseignée"} · {currencyLabel[p.currency_code]||p.currency_code||"XOF"} · {p.timezone||"Africa/Lome"}</small></div><span className={isConnected?"workspace-ready":"integration-pending"}>{isConnected?"Données actives":"À connecter"}</span><Link className="button small" href={"/dashboard/saas/"+p.id}>Ouvrir le tableau de bord <ArrowUpRight size={14}/></Link></article>}):<div className="module-empty"><Layers3 size={28}/><b>Aucune application importée</b><span>Ajoutez votre premier site ou SaaS, puis ouvrez sa fiche pour créer les clés et installer le SDK.</span></div>}
  </section>
  <section className="integration-note"><Store size={19}/><div><b>Zenit regroupe plusieurs sources de business</b><p>Les ventes de Shopify et Chariow sont suivies dans « Boutiques ». Les événements métier de vos propres applications arrivent dans « Mes sites et SaaS ». Les statistiques des réseaux sociaux restent dans « Réseaux sociaux ». Les trois espaces sont indépendants, mais le tableau de bord les rassemble.</p></div></section>
 </main>;
}
