import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {Activity,ArrowLeft,ArrowUpRight,Eye,Globe2,Users,Code2,KeyRound,Database,ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import SdkKeyPanel from "./keys-panel";
import {updateSaaSDomain} from "../actions";
export const dynamic="force-dynamic";
const number=(n:number)=>new Intl.NumberFormat("fr-FR").format(n||0);
const amount=(n:unknown,currency:string)=>{try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:currency||"XOF",maximumFractionDigits:0}).format(Number(n)||0);}catch{return number(Number(n)||0)+" "+currency;}};
type EventRow={id:string;event_name:string;event_time:string;page_url:string|null;anonymous_id:string|null;session_id:string|null;properties:Record<string,unknown>|null};
type ApiKey={id:string;label:string;key_prefix:string;key_type:"public"|"secret";last_used_at:string|null;revoked_at:string|null;created_at:string};
export default async function SaaSDetailPage({params,searchParams}:{params:Promise<{projectId:string}>;searchParams:Promise<{domain_updated?:string;domain_error?:string}>}){
 const {projectId}=await params;
 const query=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:project}=await supabase.from("tracked_projects").select("id,name,platform,website_url,is_active,workspace_id,currency_code").eq("id",projectId).maybeSingle();
 if(!project)notFound();
 const {data:membership}=await supabase.from("workspace_members").select("workspace_id,role").eq("workspace_id",project.workspace_id).eq("user_id",user.id).maybeSingle();
 if(!membership)notFound();
 const [{count:eventCount},{count:pageViewsCount},{data:events},{data:snapshotRows},{data:sources},{data:connections},{data:apiKeys}]=await Promise.all([
  supabase.from("events").select("id",{count:"exact",head:true}).eq("project_id",projectId),
  supabase.from("events").select("id",{count:"exact",head:true}).eq("project_id",projectId).in("event_name",["page_view","$pageview","pageview"]),
  supabase.from("events").select("id,event_name,event_time,page_url,anonymous_id,session_id,properties").eq("project_id",projectId).order("event_time",{ascending:false}).limit(100),
  supabase.from("events").select("id,event_name,event_time,properties").eq("project_id",projectId).eq("event_name","app_snapshot").order("event_time",{ascending:false}).limit(1),
  supabase.from("data_sources").select("id,status,last_synced_at").eq("project_id",projectId),
  supabase.from("integration_connections").select("id,status,last_synced_at").eq("project_id",projectId),
  supabase.from("api_keys").select("id,label,key_prefix,key_type,last_used_at,revoked_at,created_at").eq("project_id",projectId).order("created_at",{ascending:false})
 ]);
 const rows=(events||[]) as EventRow[];
 const sessions=new Set(rows.map(e=>e.session_id).filter(Boolean));
 const visitors=new Set(rows.map(e=>e.anonymous_id).filter(Boolean));
 const snapshot=snapshotRows?.[0]||null;
 const snapshotProps=(snapshot?.properties||{}) as Record<string,unknown>;
 const connected=Number(eventCount||0)>0||(sources||[]).some(x=>x.status==="connected"&&Boolean(x.last_synced_at))||(connections||[]).some(x=>x.status==="connected");
 const apiKeyRows=(apiKeys||[]) as ApiKey[];
 const snapshotLabels=[
  ["businesses_count","Entreprises"],["clients_count","Clients"],["projects_count","Chantiers"],
  ["quotes_count","Devis"],["invoices_count","Factures"],["payments_count","Paiements"],
  ["expenses_count","Dépenses"],["products_count","Articles catalogue"],["suppliers_count","Fournisseurs"],
  ["purchases_count","Achats"],["documents_count","Documents"]
 ] as const;
 const endpoint=(process.env.NEXT_PUBLIC_SITE_URL||"https://zenit-unv7.onrender.com").replace(/\/+$/,"");
 const currency=project.currency_code||"XOF";
 return <main className="dashboard-main module-main">
  <Link href="/dashboard/saas" className="module-back"><ArrowLeft size={14}/> Applications & SaaS</Link>
  <header className="dashboard-header"><div><div className="eyebrow">ZENIT / ANALYSE DE L’APPLICATION</div><h1>{project.name}.</h1><p>Connectez votre produit, observez son utilisation et suivez les indicateurs de votre activité depuis la même interface.</p></div><span className="status-pill"><i/>{connected?"Données reçues":"En attente de données"}</span></header>
  {query.domain_updated&&<div className="success-banner">Le domaine de l’application a été mis à jour.</div>}
  {query.domain_error&&<div className="form-message">Le domaine n’a pas pu être modifié ({query.domain_error}). Utilisez une adresse HTTPS valide.</div>}
  <section className="project-analytics-kpis">
   <article><span><Activity size={17}/> Événements reçus</span><b>{number(eventCount||0)}</b><small>Total enregistré pour ce projet</small></article>
   <article><span><Eye size={17}/> Pages vues</span><b>{number(pageViewsCount||0)}</b><small>Total des pages vues enregistrées</small></article>
   <article><span><Users size={17}/> Sessions récentes</span><b>{number(sessions.size)}</b><small>Sur les 100 derniers événements</small></article>
   <article><span><Globe2 size={17}/> Visiteurs récents</span><b>{number(visitors.size)}</b><small>Sur les 100 derniers événements</small></article>
  </section>
  <section className="module-form-card">
   <div className="eyebrow">VOTRE APPLICATION</div>
   <div className="workspace-row"><div className="workspace-symbol"><Globe2 size={22}/></div><div><b>{project.name}</b><small>{project.website_url||"Aucun domaine renseigné"} · {project.platform} · Devise : {currency}</small></div><span className={connected?"workspace-ready":"integration-pending"}>{connected?"Données actives":"À connecter"}</span></div>
   <form action={updateSaaSDomain.bind(null,projectId)} className="module-form domain-update-form">
    <label>Domaine principal de votre application<input name="website_url" type="url" required placeholder="https://mon-saas.com" defaultValue={project.website_url||""}/></label>
    <button className="button small">Enregistrer le domaine <ArrowUpRight size={14}/></button>
   </form>
  </section>
  <section className="project-connect-guide">
   <div className="project-connect-step"><span><KeyRound size={21}/></span><b>1. Créer les clés</b><small>Une clé publique pour les visites et une clé secrète pour les événements métier.</small></div>
   <div className="project-connect-step"><span><Code2 size={21}/></span><b>2. Installer le SDK</b><small>Ajoutez le script dans le layout général de votre site ou application.</small></div>
   <div className="project-connect-step"><span><Database size={21}/></span><b>3. Envoyer les événements</b><small>Inscriptions, achats, abonnements, devis, paiements et indicateurs métier.</small></div>
   <div className="project-connect-step"><span><ShieldCheck size={21}/></span><b>4. Lire les résultats</b><small>Les données réellement reçues deviennent visibles dans votre tableau de bord.</small></div>
  </section>
  <SdkKeyPanel projectId={projectId} keys={apiKeyRows} endpoint={endpoint}/>
  {snapshot&&<section className="project-snapshot"><div className="analytics-panel-title"><b>Données métier synchronisées · {String(snapshotProps.source_app||project.name)}</b><span>Dernière synchronisation : {new Date(snapshot.event_time).toLocaleString("fr-FR")}</span></div><div className="analytics-snapshot-grid">{snapshotLabels.map(([key,label])=><div className="analytics-snapshot-card" key={key}><span>{label}</span><b>{number(Number(snapshotProps[key])||0)}</b></div>)}</div><div className="analytics-snapshot-finance"><div><span>Total devis</span><b>{amount(snapshotProps.quotes_total,currency)}</b></div><div><span>Total facturé</span><b>{amount(snapshotProps.invoices_total,currency)}</b></div><div><span>Montant encaissé</span><b>{amount(snapshotProps.revenue_paid_total,currency)}</b></div><div><span>Dépenses totales</span><b>{amount(snapshotProps.expenses_total,currency)}</b></div><div><span>Paiements enregistrés</span><b>{amount(snapshotProps.payments_total,currency)}</b></div></div></section>}
  {!snapshot&&<section className="project-snapshot project-snapshot-empty"><b>Les statistiques métier ne sont pas encore synchronisées.</b><p>Quand votre SaaS enverra un événement <code>app_snapshot</code>, ses compteurs (clients, projets, devis, factures, paiements, etc.) seront affichés ici.</p></section>}
  <section className="project-events-panel"><div className="workspace-list-head"><div><h2>Dernières données reçues</h2><p>Les événements les plus récents envoyés par l’application.</p></div><Link className="button small" href={"/dashboard/saas/"+project.id+"/events"}>Voir tout <ArrowUpRight size={14}/></Link></div>{rows.length?rows.slice(0,12).map(event=><article className="project-event-row" key={event.id}><div><b>{event.event_name}</b><small>{event.page_url||"URL non fournie"}</small></div><time>{new Date(event.event_time).toLocaleString("fr-FR")}</time></article>):<div className="module-empty"><Activity size={27}/><b>Aucune donnée reçue pour le moment</b><span>Installez le SDK et transmettez vos premiers événements depuis votre application.</span></div>}</section>
 </main>;
}
