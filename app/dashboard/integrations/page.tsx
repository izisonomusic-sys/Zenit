import Link from "next/link";
import {redirect} from "next/navigation";
import {ShieldCheck,CircleHelp,Activity,AlertTriangle,CheckCircle2,Clock3} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import IntegrationCatalogue from "./catalogue";
export const dynamic="force-dynamic";
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{provider?:string;setup_required?:string;oauth?:string;oauth_error?:string}>}){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1);const workspaceId=memberships?.[0]?.workspace_id;if(!workspaceId)redirect("/dashboard");
 const[{data:connections},params]=await Promise.all([
  supabase.from("integration_connections").select("id,provider,display_name,status,sync_status,last_synced_at,last_sync_error,created_at").eq("workspace_id",workspaceId).order("created_at",{ascending:false}),
  searchParams]);
 const connected=(connections||[]).filter(s=>s.status==="connected").map(s=>String(s.provider));
 const configuredProviders:string[]=[];
 if(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET)configuredProviders.push("ga4","youtube","google_ads");
 if(process.env.META_APP_ID&&process.env.META_APP_SECRET)configuredProviders.push("instagram","facebook","meta_ads");
 if(process.env.TIKTOK_CLIENT_KEY&&process.env.TIKTOK_CLIENT_SECRET)configuredProviders.push("tiktok");
 
 if(process.env.SHOPIFY_CLIENT_ID&&process.env.SHOPIFY_CLIENT_SECRET)configuredProviders.push("shopify");
 const visibleConnections=params.provider?(connections||[]).filter(s=>s.provider===params.provider):(connections||[]);
 const label=(s:string)=>s==="success"?"Synchronisation réussie":s==="running"?"Synchronisation en cours":s==="error"?"Erreur à corriger":s==="needs_setup"?"Configuration requise":"En attente de synchronisation";
 const cadence=(provider:string)=>provider==="chariow"?"Synchronisation manuelle":provider==="maketou"?"Vérification manuelle des paniers":provider==="shopify"?"Synchronisation périodique requise": "Synchronisation serveur requise";
 return <main className="dashboard-main module-main"><Link href="/dashboard" className="module-back">← Tableau de bord</Link>
 <header className="dashboard-header"><div><div className="eyebrow">ZENIT / APP DIRECTORY</div><h1>Applications.</h1><p>Recherchez vos outils et connectez-les à ZENIT depuis un catalogue unique.</p></div><span className="status-pill">{connected.length} autorisation(s) active(s)</span></header>
 {params.oauth==="success"&&<div className="success-banner">Autorisation {params.provider||""} enregistrée dans Supabase Vault. Le projet de suivi est créé ou rattaché automatiquement ; la fréquence des mises à jour dépend du connecteur et de son service de synchronisation.</div>}
 {params.oauth_error&&<div className="integration-note"><CircleHelp size={19}/><div><b>Connexion non terminée</b><p>{params.oauth_error==="not_configured"?"Les identifiants développeur de ce fournisseur ne sont pas encore configurés sur ZENIT.":params.oauth_error==="provider"?"Ce fournisseur n’est pas encore pris en charge.":params.oauth_error==="provider_not_configured"?"Les identifiants Client ID et Client Secret de ZENIT ne sont pas configurés pour ce fournisseur.":"L’autorisation a échoué. Vérifiez les paramètres de l’application fournisseur et réessayez."}</p></div></div>}
 <section className="integration-intro"><div><span className="eyebrow">UN CATALOGUE. UN CLIC.</span><h2>Tous vos outils.<br/><em>Un seul tableau de bord.</em></h2><p>Choisissez une application, lancez son parcours d’autorisation officiel et revenez dans ZENIT pour analyser les données auxquelles vous avez donné accès.</p></div><div className="integration-intro-badge"><ShieldCheck size={25}/><b>Autorisations sécurisées</b><small>Les jetons OAuth sont conservés dans Supabase Vault, jamais dans le navigateur.</small></div></section>
 {!!visibleConnections.length&&<section className="integration-sync-panel"><div className="integration-sync-heading"><div><span className="eyebrow">CONNEXIONS ACTIVES</span><h2><Activity size={19}/> État des synchronisations</h2></div><span className="integration-sync-frequency"><Clock3 size={14}/> Cadence selon le connecteur</span></div>
 {visibleConnections.map(c=><article className="integration-sync-row" key={c.id}><div><b>{c.display_name}</b><small>{String(c.provider).replaceAll("_"," ").toUpperCase()} · {cadence(c.provider)} · {c.last_synced_at?"Dernière synchronisation : "+new Date(c.last_synced_at).toLocaleString("fr-FR"):"Aucune synchronisation réussie"}</small>{c.last_sync_error&&<small className="integration-sync-error">{c.last_sync_error}</small>}</div><span className={"integration-sync-status "+(c.sync_status==="success"?"ok":c.sync_status==="error"?"error":"pending")}>{c.sync_status==="success"?<CheckCircle2 size={13}/>:c.sync_status==="error"?<AlertTriangle size={13}/>:<Clock3 size={13}/>} {label(c.sync_status||"pending")}</span></article>)}

 </section>}
 <IntegrationCatalogue connectedProviders={connected} configuredProviders={configuredProviders} initialProvider={params.provider||""}/>
 <section className="integration-note"><ShieldCheck size={19}/><div><b>Les connexions officielles sont gérées par Zenit</b><p>Pour les plateformes compatibles OAuth, vous n’avez pas besoin de créer une clé développeur ni de communiquer votre mot de passe à Zenit. Cliquez sur « Connecter », identifiez-vous directement sur le site officiel du fournisseur et autorisez uniquement les accès demandés. Les identifiants de l’application Zenit restent stockés côté serveur.</p><p>Chariow propose désormais un connecteur MCP avec autorisation OAuth : le client choisit ses boutiques et l’accès en lecture seule depuis le site Chariow. Maketou reste une connexion API par boutique, car son parcours OAuth marchand n’est pas documenté publiquement.</p></div></section>
 <section className="integration-note"><CircleHelp size={19}/><div><b>Couverture des connecteurs</b><p>La collecte est préparée pour Shopify (produits et commandes), Chariow MCP (boutiques, produits et ventes), GA4, YouTube, Meta Ads, Facebook Pages, Instagram professionnel, TikTok et Google Ads (Developer Token requis). LinkedIn et X restent en préparation ; leurs connecteurs de statistiques ne sont pas encore activés.</p><p>Meta/TikTok peuvent exiger une validation de l’application et des permissions. Des comptes professionnels éligibles sont nécessaires.</p></div></section>
 </main>;
}
