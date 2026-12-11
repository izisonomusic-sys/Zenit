import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity, ArrowRight, CalendarDays, ChartNoAxesCombined, CirclePlus,
  Clock3, FileText, Globe2, Package, PlugZap,
  ShoppingBag, Store, Users, Instagram, Youtube
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const number = (value: number) => new Intl.NumberFormat("fr-FR").format(value);
const chariowOAuthErrors: Record<string, string> = { permission: "Seuls les administrateurs de l’espace peuvent connecter une boutique.", setup: "La connexion Chariow n’a pas pu être préparée. Réessayez ou contactez le support.", denied: "Vous avez refusé ou annulé l’autorisation Chariow.", state: "La demande de connexion a expiré ou n’est plus valide. Relancez la connexion.", configuration: "La configuration OAuth Chariow est incomplète. Contactez le support Zenit.", issuer: "La réponse de connexion ne provient pas du serveur Chariow attendu.", exchange: "Chariow n’a pas pu terminer l’échange sécurisé du jeton. Réessayez.", save: "L’autorisation Chariow a été reçue, mais Zenit n’a pas pu l’enregistrer. Contactez le support." };
const platformNames: Record<string, string> = {
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok",
  youtube: "YouTube", linkedin: "LinkedIn", x: "X",
  meta_ads: "Meta Ads", ga4: "Google Analytics 4", shopify: "Shopify",
  chariow: "Chariow", maketou: "Maketou"
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ oauth?: string; provider?: string; chariow_oauth_error?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("workspace_members")
    .select("workspace_id,workspaces(name)")
    .eq("user_id", user.id)
    .limit(1);

  if (!memberships?.length) {
    const full = String(user.user_metadata?.full_name || "").trim();
    const base = (full || String(user.email || "Mon espace").split("@")[0]).slice(0, 60);
    const slug = base.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42)
      + "-" + crypto.randomUUID().slice(0, 6);
    const { error } = await supabase.from("workspaces").insert({
      name: base || "Mon espace", slug, created_by: user.id
    });
    if (error) {
      return <main className="dashboard-main"><div className="form-message">Impossible d'initialiser votre espace. Rechargez la page ou contactez le support.</div></main>;
    }
    redirect("/dashboard");
  }

  const workspaceId = memberships[0].workspace_id;
  const workspace = Array.isArray(memberships[0].workspaces)
    ? memberships[0].workspaces[0]
    : memberships[0].workspaces;

  const [connectionsResult, postsResult, projectsResult, salesResult, productsResult] = await Promise.all([
    supabase.from("integration_connections")
      .select("id,provider,display_name,status,last_synced_at,sync_status")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("social_posts")
      .select("id,title,caption,platforms,status,scheduled_at,timezone,created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("tracked_projects")
      .select("id,platform,is_active")
      .eq("workspace_id", workspaceId),
    supabase.from("commerce_sales")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId),
    supabase.from("commerce_products")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
  ]);

  const connections = connectionsResult.data || [];
  const posts = postsResult.data || [];
  const projects = projectsResult.data || [];
  const activeProjects = projects.filter((project) => project.is_active);
  const trackedStores = activeProjects.filter((project) => project.platform === "ecommerce").length;
  const trackedApps = activeProjects.filter((project) => project.platform !== "ecommerce").length;
  const importedSales = salesResult.count || 0;
  const importedProducts = productsResult.count || 0;
  const connected = connections.filter((item) => item.status === "connected");
  const scheduled = posts.filter((item) => item.status === "scheduled" && item.scheduled_at && new Date(item.scheduled_at).getTime() >= Date.now());
  const drafts = posts.filter((item) => item.status === "draft");
  const published = posts.filter((item) => item.status === "published");
  const upcoming = scheduled.slice().sort((a, b) =>
    String(a.scheduled_at || "").localeCompare(String(b.scheduled_at || ""))
  ).slice(0, 5);
  const welcomeName = user.user_metadata?.full_name
    ? String(user.user_metadata.full_name).trim().split(" ")[0]
    : "Bienvenue";
  const connectedSocial = connected.filter(item =>
    ["instagram", "facebook", "tiktok", "youtube", "linkedin", "x"].includes(String(item.provider))
  ).length;

  return (
    <main className="dashboard-main zenit-overview">
      <header className="dashboard-header overview-page-header">
        <div>
          <div className="eyebrow">ZENIT / VOTRE ESPACE DE PILOTAGE</div>
          <h1>{welcomeName === "Bienvenue" ? "Votre tableau de bord" : "Bonjour " + welcomeName + " !"}</h1>
          <p>{workspace?.name || "Votre espace de travail"} · Retrouvez ici l’essentiel de votre activité.</p>
        </div>
        <div className="overview-header-actions">
          <Link href="/dashboard/analyses" className="overview-text-link">Vue détaillée <ArrowRight size={15} /></Link>
          <Link href="/dashboard/integrations" className="button"><PlugZap size={16} /> Connecter un outil</Link>
        </div>
      </header>

      {params.chariow_oauth_error && <div className="overview-oauth-error"><b>Connexion Chariow non terminée</b><span>{chariowOAuthErrors[params.chariow_oauth_error] || "Une erreur est survenue pendant la connexion à Chariow."}</span><Link href="/api/integrations/chariow/start">Réessayer <ArrowRight size={13}/></Link></div>}
      {params.oauth === "success" && <div className="overview-oauth-success"><span>✓</span><div><b>{platformNames[params.provider || ""] || "Votre compte"} est connecté à Zenit.</b><small>Autorisation enregistrée. Les indicateurs apparaîtront au fur et à mesure que la première synchronisation sera effectuée.</small></div><Link href={params.provider === "chariow" ? "/dashboard/boutiques" : "/dashboard/integrations"}>{params.provider === "chariow" ? "Importer mes données" : "Voir la connexion"} <ArrowRight size={13}/></Link></div>}

      <section className="overview-hero">
        <div className="overview-hero-copy">
          <span className="overview-hero-kicker">TOUT VOTRE BUSINESS, UN SEUL ESPACE</span>
          <h2>Une vision claire.<br /><em>De meilleures décisions.</em></h2>
          <p>Centralisez vos réseaux sociaux, vos boutiques en ligne et vos applications. Zenit rassemble les données autorisées pour vous aider à suivre votre croissance.</p>
          <div className="overview-hero-actions">
            <Link href="/dashboard/planification" className="overview-hero-primary"><CirclePlus size={16} /> Planifier un contenu</Link>
            <Link href="/dashboard/analyses" className="overview-hero-secondary">Consulter mes analyses <ArrowRight size={15} /></Link>
          </div>
        </div>
        <div className="overview-hero-panel">
          <div className="overview-hero-panel-head"><span>VOTRE ESPACE</span><span><i /> EN DIRECT</span></div>
          <div className="overview-hero-panel-number">{number(connected.length)}</div>
          <b>outils connectés</b>
          <p>Les données apparaissent ici après l’autorisation et la première synchronisation du fournisseur.</p>
          <div className="overview-provider-dots">
            <span><Instagram size={14}/></span><span><Youtube size={14}/></span><span><Store size={14}/></span><span><Globe2 size={14}/></span>
          </div>
        </div>
      </section>

      <section className="overview-section">
        <div className="overview-section-heading">
          <div><span className="eyebrow">VUE RAPIDE</span><h2>Les chiffres clés</h2></div>
          <span className="overview-period"><Activity size={14} /> Données actuellement enregistrées</span>
        </div>
        <div className="overview-metrics-grid">
          <article className="overview-metric-card">
            <span className="overview-metric-icon blue"><Users size={19}/></span>
            <div><small>Réseaux connectés</small><b>{number(connectedSocial)}</b><em>Comptes sociaux autorisés</em></div>
            <Link href="/dashboard/reseaux-sociaux" aria-label="Gérer les réseaux sociaux"><ArrowRight size={16}/></Link>
          </article>
          <article className="overview-metric-card">
            <span className="overview-metric-icon violet"><CalendarDays size={19}/></span>
            <div><small>Contenus programmés</small><b>{number(scheduled.length)}</b><em>À publier prochainement</em></div>
            <Link href="/dashboard/planification" aria-label="Ouvrir le planning"><ArrowRight size={16}/></Link>
          </article>
          <article className="overview-metric-card">
            <span className="overview-metric-icon green"><ShoppingBag size={19}/></span>
            <div><small>Ventes importées</small><b>{number(importedSales)}</b><em>Transactions reçues par Zenit</em></div>
            <Link href="/dashboard/boutiques" aria-label="Voir les ventes"><ArrowRight size={16}/></Link>
          </article>
          <article className="overview-metric-card">
            <span className="overview-metric-icon orange"><Package size={19}/></span>
            <div><small>Produits synchronisés</small><b>{number(importedProducts)}</b><em>Catalogue importé</em></div>
            <Link href="/dashboard/produits-numeriques" aria-label="Voir les produits"><ArrowRight size={16}/></Link>
          </article>
        </div>
      </section>

      <section className="overview-secondary-stats">
        <div><span>Brouillons</span><b>{number(drafts.length)}</b></div>
        <div><span>Publications déjà marquées publiées</span><b>{number(published.length)}</b></div>
        <div><span>Boutiques suivies</span><b>{number(trackedStores)}</b></div>
        <div><span>Sites et SaaS suivis</span><b>{number(trackedApps)}</b></div>
      </section>

      <section className="overview-content-grid">
        <article className="overview-panel">
          <div className="overview-panel-heading">
            <div><span className="eyebrow">PLANIFICATION</span><h2>Prochaines publications</h2></div>
            <Link href="/dashboard/planification">Ouvrir le calendrier <ArrowRight size={14}/></Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="overview-empty">
              <span><CalendarDays size={22}/></span>
              <b>Votre calendrier est prêt</b>
              <p>Programmez votre premier contenu pour organiser vos prochaines publications.</p>
              <Link href="/dashboard/planification" className="overview-empty-action">Créer une publication <ArrowRight size={14}/></Link>
            </div>
          ) : (
            <div className="overview-upcoming-list">
              {upcoming.map(post => (
                <div className="overview-upcoming-item" key={post.id}>
                  <div className="overview-date-tile">
                    <b>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : "—"}</b>
                    <small>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : ""}</small>
                  </div>
                  <div className="overview-upcoming-copy"><b>{post.title || "Publication sans titre"}</b><small>{(post.platforms || []).map((id: string) => platformNames[id] || id).join(" · ")}</small></div>
                  <span className="overview-time"><Clock3 size={13}/>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : ""}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="overview-panel">
          <div className="overview-panel-heading">
            <div><span className="eyebrow">VOS COMPTES</span><h2>Connexions actives</h2></div>
            <Link href="/dashboard/integrations">Gérer <ArrowRight size={14}/></Link>
          </div>
          {connected.length === 0 ? (
            <div className="overview-empty overview-empty-compact">
              <span><PlugZap size={22}/></span>
              <b>Aucune plateforme connectée</b>
              <p>Choisissez un réseau ou une boutique. Vous serez redirigé vers son site officiel pour autoriser Zenit.</p>
              <Link href="/dashboard/integrations" className="overview-empty-action">Voir les connexions <ArrowRight size={14}/></Link>
            </div>
          ) : (
            <div className="overview-connected-list">
              {connected.slice(0, 6).map(item => (
                <div className="overview-connected-item" key={item.id}>
                  <span className="overview-connected-icon">{String(item.provider).slice(0, 1).toUpperCase()}</span>
                  <div><b>{item.display_name || platformNames[item.provider] || item.provider}</b><small>{platformNames[item.provider] || item.provider}</small></div>
                  <i>Connecté</i>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <section className="overview-workspaces">
        <div className="overview-section-heading">
          <div><span className="eyebrow">ACCÈS RAPIDE</span><h2>Vos espaces Zenit</h2><p>Retrouvez les outils essentiels pour gérer votre activité.</p></div>
        </div>
        <div className="overview-tool-grid">
          <Link href="/dashboard/analyses" className="overview-tool-card">
            <span className="overview-tool-icon blue"><ChartNoAxesCombined size={21}/></span><div><b>Analyses & performances</b><small>Mesurer l’évolution de mes indicateurs</small></div><ArrowRight size={16}/>
          </Link>
          <Link href="/dashboard/planification" className="overview-tool-card">
            <span className="overview-tool-icon violet"><CalendarDays size={21}/></span><div><b>Planification</b><small>Organiser mes contenus et campagnes</small></div><ArrowRight size={16}/>
          </Link>
          <Link href="/dashboard/reseaux-sociaux" className="overview-tool-card">
            <span className="overview-tool-icon coral"><Users size={21}/></span><div><b>Réseaux sociaux</b><small>Relier mes comptes professionnels</small></div><ArrowRight size={16}/>
          </Link>
          <Link href="/dashboard/boutiques" className="overview-tool-card">
            <span className="overview-tool-icon green"><Store size={21}/></span><div><b>Boutiques & ventes</b><small>Suivre mes commandes et mes revenus</small></div><ArrowRight size={16}/>
          </Link>
          <Link href="/dashboard/produits-numeriques" className="overview-tool-card">
            <span className="overview-tool-icon orange"><Package size={21}/></span><div><b>Produits numériques</b><small>Gérer mon catalogue digital</small></div><ArrowRight size={16}/>
          </Link>
          <Link href="/dashboard/saas" className="overview-tool-card">
            <span className="overview-tool-icon slate"><Globe2 size={21}/></span><div><b>Sites & applications SaaS</b><small>Suivre le trafic et les événements métier</small></div><ArrowRight size={16}/>
          </Link>
        </div>
      </section>
    </main>
  );
}
