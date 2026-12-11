import Link from "next/link";
import {redirect} from "next/navigation";
import {Activity,ArrowUpRight,BarChart3,CalendarDays,ChartNoAxesCombined,Globe2,Package,ShoppingBag,Store,Users,Wallet} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
const number=(value:number)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(value)||0);
const money=(value:number,currency:string)=>{try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency:currency||"XOF",maximumFractionDigits:0}).format(value);}catch{return number(value)+" "+currency;}};
const metricLabels:Record<string,string>={
 ga4_active_users:"Utilisateurs actifs",ga4_sessions:"Sessions",ga4_page_views:"Pages vues",ga4_events:"Événements GA4",ga4_revenue:"Revenus GA4",
 youtube_views:"Vues YouTube",youtube_likes:"J'aime YouTube",youtube_comments:"Commentaires YouTube",youtube_subscribers_gained:"Abonnés gagnés",youtube_watch_minutes:"Minutes regardées",
 instagram_reach:"Portée Instagram",instagram_views:"Vues Instagram",instagram_total_interactions:"Interactions Instagram",
 facebook_page_post_engagements:"Interactions Facebook",facebook_page_daily_follows:"Nouveaux abonnés Facebook",
 meta_ads_spend:"Dépenses Meta Ads",meta_ads_impressions:"Impressions Meta Ads",meta_ads_clicks:"Clics Meta Ads",meta_ads_reach:"Portée Meta Ads",meta_ads_conversions:"Conversions Meta Ads",
 google_ads_impressions:"Impressions Google Ads",google_ads_clicks:"Clics Google Ads",google_ads_cost:"Coût Google Ads",google_ads_conversions:"Conversions Google Ads"
};
const providerNames:Record<string,string>={ga4:"Google Analytics 4",youtube:"YouTube",instagram:"Instagram",facebook:"Facebook",meta_ads:"Meta Ads",google_ads:"Google Ads",tiktok:"TikTok",linkedin:"LinkedIn",shopify:"Shopify",chariow:"Chariow"};
export default async function AnalyticsPage(){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:memberships}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1);
 const workspaceId=memberships?.[0]?.workspace_id;if(!workspaceId)redirect("/dashboard");
 const since=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 const [projectsResult,connectionsResult,metricsResult,eventsResult,salesResult,productsResult,postsResult]=await Promise.all([
  supabase.from("tracked_projects").select("id,name,platform,currency_code,is_active").eq("workspace_id",workspaceId),
  supabase.from("integration_connections").select("id,provider,display_name,status,sync_status,last_synced_at,last_sync_error").eq("workspace_id",workspaceId).order("created_at",{ascending:false}),
  supabase.from("daily_metrics").select("id,project_id,metric_key,metric_date,metric_value,dimensions").eq("workspace_id",workspaceId).gte("metric_date",since).order("metric_date",{ascending:false}).limit(5000),
  supabase.from("events").select("id,project_id,event_name,event_time,anonymous_id,session_id").eq("workspace_id",workspaceId).gte("event_time",new Date(Date.now()-30*86400000).toISOString()).order("event_time",{ascending:false}).limit(5000),
  supabase.from("commerce_sales").select("id,connection_id,amount,currency,payment_status,sale_status,external_created_at").eq("workspace_id",workspaceId).gte("external_created_at",new Date(Date.now()-30*86400000).toISOString()).limit(5000),
  supabase.from("commerce_products").select("id,connection_id,name").eq("workspace_id",workspaceId).limit(2000),
  supabase.from("social_posts").select("id,status").eq("workspace_id",workspaceId).limit(1000)
 ]);
 const projects=projectsResult.data||[],connections=connectionsResult.data||[],metrics=metricsResult.data||[],events=eventsResult.data||[],sales=salesResult.data||[],products=productsResult.data||[],posts=postsResult.data||[];
 const activeProjects=projects.filter(x=>x.is_active);
 const socials=connections.filter(x=>x.status==="connected"&&["instagram","facebook","tiktok","youtube","linkedin","x"].includes(String(x.provider)));
 const connectedStores=connections.filter(x=>x.status==="connected"&&["shopify","woocommerce","chariow","maketou"].includes(String(x.provider)));
 const trackedApps=activeProjects.filter(x=>["saas","website","web_app","mobile_app"].includes(String(x.platform)));
 const uniqueVisitors=new Set(events.map(x=>x.anonymous_id).filter(Boolean));
 const uniqueSessions=new Set(events.map(x=>x.session_id).filter(Boolean));
 const confirmedSales=sales.filter(x=>["paid","partially_paid","completed","success","succeeded"].includes(String(x.payment_status||x.sale_status||"").toLowerCase()));
 const revenueByCurrency=new Map<string,number>();
 for(const sale of confirmedSales){const currency=String(sale.currency||"XOF");revenueByCurrency.set(currency,(revenueByCurrency.get(currency)||0)+Number(sale.amount||0));}
 const metricTotals=new Map<string,number>();
 for(const row of metrics){const key=String(row.metric_key);metricTotals.set(key,(metricTotals.get(key)||0)+Number(row.metric_value||0));}
 const highlighted=[...metricTotals.entries()].filter(([key])=>metricLabels[key]).sort((a,b)=>a[0].localeCompare(b[0]));
 const providerMetricGroups=new Map<string,{key:string;value:number}[]>();
 for(const [key,value] of metricTotals.entries()){
  const provider=key.split("_")[0];const group=providerMetricGroups.get(provider)||[];group.push({key,value});providerMetricGroups.set(provider,group);
 }
 const platformSales=new Map<string,number>();
 for(const sale of sales){const provider=connections.find(x=>x.id===sale.connection_id)?.provider||"commerce";platformSales.set(provider,(platformSales.get(provider)||0)+1);}
 return <main className="dashboard-main module-main">
  <Link href="/dashboard" className="module-back">← Tableau de bord</Link>
  <header className="dashboard-header"><div><div className="eyebrow">ZENIT / BUSINESS INTELLIGENCE</div><h1>Vue des performances.</h1><p>Un panorama de votre activité sur les réseaux sociaux, vos boutiques et vos applications. Les périodes et les devises restent séparées pour préserver la fiabilité des chiffres.</p></div><span className="status-pill">30 derniers jours</span></header>
  <section className="project-analytics-kpis">
   <article><span><Users size={17}/> Réseaux connectés</span><b>{number(socials.length)}</b><small>Profils et pages autorisés</small></article>
   <article><span><Store size={17}/> Boutiques connectées</span><b>{number(connectedStores.length)}</b><small>Commerce et ventes en ligne</small></article>
   <article><span><Globe2 size={17}/> Sites et SaaS suivis</span><b>{number(trackedApps.length)}</b><small>Applications actives</small></article>
   <article><span><Activity size={17}/> Événements reçus</span><b>{number(events.length)}</b><small>30 jours · échantillon de 5 000</small></article>
   <article><span><ShoppingBag size={17}/> Ventes importées</span><b>{number(sales.length)}</b><small>{number(confirmedSales.length)} confirmées selon le statut reçu</small></article>
   <article><span><Package size={17}/> Produits suivis</span><b>{number(products.length)}</b><small>Catalogue connecté</small></article>
   <article><span><CalendarDays size={17}/> Publications publiées</span><b>{number(posts.filter(x=>x.status==="published").length)}</b><small>Contenus marqués comme publiés</small></article>
   <article><span><BarChart3 size={17}/> Indicateurs sociaux</span><b>{number(metrics.length)}</b><small>Mesures synchronisées par API</small></article>
  </section>

  <section className="module-list">
   <div className="workspace-list-head"><div><h2>Indicateurs des réseaux et plateformes</h2><p>Somme des valeurs quotidiennes reçues sur les 30 derniers jours. Certaines métriques, comme la portée, ne doivent pas être comparées entre plateformes.</p></div></div>
   {highlighted.length?<div className="analytics-snapshot-grid">{highlighted.map(([key,value])=><article className="analytics-snapshot-card" key={key}><span>{metricLabels[key]||key}</span><b>{number(value)}</b></article>)}</div>:<div className="module-empty"><ChartNoAxesCombined size={26}/><b>Aucune statistique de plateforme synchronisée</b><span>Connectez un compte depuis le catalogue d’applications. Les chiffres apparaîtront après l’autorisation et une première synchronisation réussie.</span><Link className="button small" href="/dashboard/integrations">Connecter mes plateformes <ArrowUpRight size={14}/></Link></div>}
  </section>

  <section className="module-list">
   <div className="workspace-list-head"><div><h2>Ventes et revenus importés</h2><p>Les montants confirmés restent groupés par devise, sans conversion automatique.</p></div></div>
   {revenueByCurrency.size?<div className="analytics-snapshot-grid">{[...revenueByCurrency.entries()].map(([currency,value])=><article className="analytics-snapshot-card" key={currency}><span>Revenus confirmés · {currency}</span><b>{money(value,currency)}</b></article>)}</div>:<div className="module-empty"><Wallet size={25}/><b>Aucun revenu importé pour cette période</b><span>Les chiffres seront affichés après la synchronisation des ventes de vos boutiques.</span><Link className="button small" href="/dashboard/boutiques">Connecter une boutique <ArrowUpRight size={14}/></Link></div>}
   {platformSales.size>0&&<div className="analytics-snapshot-grid">{[...platformSales.entries()].map(([provider,count])=><article className="analytics-snapshot-card" key={provider}><span>Ventes · {providerNames[provider]||provider}</span><b>{number(count)}</b></article>)}</div>}
  </section>

  <section className="module-list">
   <div className="workspace-list-head"><div><h2>Activité de vos applications</h2><p>Événements collectés depuis votre site, votre application mobile ou votre SaaS.</p></div></div>
   <div className="project-analytics-kpis">
    <article><span><Users size={16}/> Visiteurs connus</span><b>{number(uniqueVisitors.size)}</b><small>Identifiants anonymes distincts</small></article>
    <article><span><Globe2 size={16}/> Sessions identifiées</span><b>{number(uniqueSessions.size)}</b><small>Sessions présentes dans les événements</small></article>
    <article><span><Activity size={16}/> Événements métier</span><b>{number(events.filter(x=>!["page_view","pageview","$pageview"].includes(x.event_name)).length)}</b><small>Inscriptions, achats, paiements, etc.</small></article>
   </div>
   {trackedApps.length?trackedApps.map(project=><article className="workspace-row" key={project.id}><div className="workspace-symbol"><Globe2 size={21}/></div><div><b>{project.name}</b><small>{project.platform} · Devise : {project.currency_code||"XOF"}</small></div><span className="workspace-ready">Suivi activé</span><Link className="button small" href={"/dashboard/saas/"+project.id}>Voir le tableau de bord <ArrowUpRight size={14}/></Link></article>):<div className="module-empty"><Globe2 size={25}/><b>Aucun site ou SaaS enregistré</b><span>Ajoutez une application pour créer ses clés API et recevoir ses événements.</span><Link className="button small" href="/dashboard/saas">Ajouter mon SaaS <ArrowUpRight size={14}/></Link></div>}
  </section>

  <section className="module-list">
   <div className="workspace-list-head"><div><h2>Sources de données</h2><p>État des autorisations et dernière synchronisation de vos plateformes.</p></div></div>
   {connections.length?connections.map(connection=><article className="workspace-row" key={connection.id}><div className="workspace-symbol"><PlugZap size={21}/></div><div><b>{connection.display_name||providerNames[connection.provider]||connection.provider}</b><small>{providerNames[connection.provider]||connection.provider} · {connection.last_synced_at?"Dernière synchronisation : "+new Date(connection.last_synced_at).toLocaleString("fr-FR"):"Pas encore synchronisé"}</small>{connection.last_sync_error&&<small className="integration-sync-error">{connection.last_sync_error}</small>}</div><span className={connection.status==="connected"?"workspace-ready":"integration-pending"}>{connection.status==="connected"?(connection.sync_status==="success"?"Connectée · à jour":"Connectée"):connection.status}</span></article>):<div className="module-empty"><PlugZap size={25}/><b>Aucune source connectée</b><span>Connectez vos outils depuis le catalogue.</span></div>}
  </section>
 </main>;
}
