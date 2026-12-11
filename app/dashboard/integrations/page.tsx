import Link from "next/link";
import {redirect} from "next/navigation";
import {ShieldCheck,CircleHelp,Activity,AlertTriangle,CheckCircle2,Clock3} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import IntegrationCatalogue from "./catalogue";
export const dynamic="force-dynamic";
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{provider?:string;setup_required?:string;oauth?:string;oauth_error?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1);const workspaceId=memberships?.[0]?.workspace_id;if(!workspaceId)redirect("/dashboard");
 const[{data:connections},{data:projects},params]=await Promise.all([
  supabase.from("integration_connections").select("id,provider,display_name,status,sync_status,last_synced_at,last_sync_error,created_at").eq("workspace_id",workspaceId).order("created_at",{ascending:false}),
  supabase.from("tracked_projects").select("id,name").eq("workspace_id",workspaceId).eq("is_active",true),searchParams]);
 const connected=(connections||[]).filter(s=>s.status==="connected").map(s=>String(s.provider));
 const configuredProviders:string[]=[];
 if(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET)configuredProviders.push("ga4","youtube","google_ads");
 if(process.env.META_APP_ID&&process.env.META_APP_SECRET)configuredProviders.push("instagram","facebook","meta_ads");
 if(process.env.TIKTOK_CLIENT_KEY&&process.env.TIKTOK_CLIENT_SECRET)configuredProviders.push("tiktok");
 if(process.env.LINKEDIN_CLIENT_ID&&process.env.LINKEDIN_CLIENT_SECRET)configuredProviders.push("linkedin");
 const visibleConnections=params.provider?(connections||[]).filter(s=>s.provider===params.provider):(connections||[]);
 const label=(s:string)=>s==="success"?"Synchronisation réussie":s==="running"?"Synchronisation en cours":s==="error"?"Erreur à corriger":s==="needs_setup"?"Configuration requise":"En attente de synchronisation";
 return <main className="dashboard-main module-main"><Link href="/dashboard" className="module-back">← Tableau de bord</Link>
 <header className="dashboard-header"><div><div className="eyebrow">ZENIT / APP DIRECTORY</div><h1>Applications.</h1><p>Recherchez vos outils et connectez-les à ZENIT depuis un catalogue unique.</p></div><span className="status-pill">{connected.length} autorisation(s) active(s)</span></header>
 {params.oauth==="success"&&<div className="success-banner">Autorisation {params.provider||""} enregistrée dans Supabase Vault. La synchronisation automatique est programmée toutes les 30 minutes dès qu’un projet de suivi est associé.</div>}
 {params.oauth_error&&<div className="integration-note"><CircleHelp size={19}/><div><b>Connexion non terminée</b><p>{params.oauth_error==="not_configured"?"Les identifiants développeur de ce fournisseur ne sont pas encore configurés sur ZENIT.":params.oauth_error==="provider"?"Ce fournisseur n’est pas encore pris en charge.":params.oauth_error==="provider_not_configured"?"Les identifiants Client ID et Client Secret de ZENIT ne sont pas configurés pour ce fournisseur.":"L’autorisation a échoué. Vérifiez les paramètres de l’application fournisseur et réessayez."}</p></div></div>}
 <section className="integration-intro"><div><span className="eyebrow">UN CATALOGUE. UN CLIC.</span><h2>Tous vos outils.<br/><em>Un seul tableau de bord.</em></h2><p>Choisissez une application, lancez son parcours d’autorisation officiel et revenez dans ZENIT pour analyser les données auxquelles vous avez donné accès.</p></div><div className="integration-intro-badge"><ShieldCheck size={25}/><b>Autorisations sécurisées</b><small>Les jetons OAuth sont conservés dans Supabase Vault, jamais dans le navigateur.</small></div></section>
 {!!visibleConnections.length&&<section className="integration-sync-panel"><div className="integration-sync-heading"><div><span className="eyebrow">CONNEXIONS ACTIVES</span><h2><Activity size={19}/> État des synchronisations</h2></div><span className="integration-sync-frequency"><Clock3 size={14}/> Toutes les 30 min</span></div>
 {visibleConnections.map(c=><article className="integration-sync-row" key={c.id}><div><b>{c.display_name}</b><small>{String(c.provider).replaceAll("_"," ").toUpperCase()} · {c.last_synced_at?"Dernière synchronisation : "+new Date(c.last_synced_at).toLocaleString("fr-FR"):"Aucune synchronisation réussie"}</small>{c.last_sync_error&&<small className="integration-sync-error">{c.last_sync_error}</small>}</div><span className={"integration-sync-status "+(c.sync_status==="success"?"ok":c.sync_status==="error"?"error":"pending")}>{c.sync_status==="success"?<CheckCircle2 size={13}/>:c.sync_status==="error"?<AlertTriangle size={13}/>:<Clock3 size={13}/>} {label(c.sync_status||"pending")}</span></article>)}
 {!projects?.length&&<p className="integration-sync-warning"><AlertTriangle size={15}/> Ajoutez d’abord un projet dans « Mes SaaS ». La synchronisation ne peut pas enregistrer de statistiques sans projet de destination.</p>}
 {projects&&projects.length>1&&<p className="integration-sync-warning"><AlertTriangle size={15}/> Plusieurs projets sont actifs. Les connexions doivent être associées à un projet précis pour éviter de mélanger les données.</p>}</section>}
 <IntegrationCatalogue connectedProviders={connected} configuredProviders={configuredProviders} initialProvider={params.provider||""}/>
 <section className="integration-note"><CircleHelp size={19}/><div><b>Identifiants développeur à configurer dans Render</b><p>Google : <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>. Google Ads nécessite aussi <code>GOOGLE_ADS_DEVELOPER_TOKEN</code>. Meta : <code>META_APP_ID</code>, <code>META_APP_SECRET</code>. TikTok : <code>TIKTOK_CLIENT_KEY</code>, <code>TIKTOK_CLIENT_SECRET</code>. LinkedIn : <code>LINKEDIN_CLIENT_ID</code>, <code>LINKEDIN_CLIENT_SECRET</code>.</p><p>URL de redirection : <code>https://zenit-unv7.onrender.com/api/integrations/oauth/callback</code>.</p></div></section>
 <section className="integration-note"><CircleHelp size={19}/><div><b>Couverture des connecteurs</b><p>La collecte automatique est préparée pour GA4, YouTube, Meta Ads, Facebook Pages, Instagram professionnel, TikTok et Google Ads (Developer Token requis). LinkedIn dispose pour le moment de l’autorisation de profil uniquement : les statistiques de page exigent des permissions partenaires supplémentaires.</p><p>Meta/TikTok peuvent exiger une validation de l’application et des permissions. Des comptes professionnels éligibles sont nécessaires.</p></div></section>
 </main>;
}
