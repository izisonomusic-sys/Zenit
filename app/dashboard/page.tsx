import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight, CalendarDays, ChartNoAxesCombined, CirclePlus, Clock3,
  FileText, Instagram, MessageCircle, Send, Users, Youtube
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const number = (value: number) => new Intl.NumberFormat("fr-FR").format(value);
const platformNames: Record<string, string> = {
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok",
  youtube: "YouTube", linkedin: "LinkedIn", x: "X",
  meta_ads: "Meta Ads", ga4: "Google Analytics 4"
};

export default async function DashboardPage() {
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
    const slug = base.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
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

  const [connectionsResult, postsResult] = await Promise.all([
    supabase.from("integration_connections")
      .select("id,provider,display_name,status,last_synced_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("social_posts")
      .select("id,title,caption,platforms,status,scheduled_at,timezone,created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(300)
  ]);

  const connections = connectionsResult.data || [];
  const posts = postsResult.data || [];
  const connected = connections.filter((item) => item.status === "connected" && ["instagram", "facebook", "tiktok", "youtube", "linkedin", "x"].includes(String(item.provider)));
  const scheduled = posts.filter((item) => item.status === "scheduled" && item.scheduled_at && new Date(item.scheduled_at).getTime() >= Date.now());
  const drafts = posts.filter((item) => item.status === "draft");
  const published = posts.filter((item) => item.status === "published");
  const upcoming = scheduled.slice().sort((a, b) =>
    String(a.scheduled_at || "").localeCompare(String(b.scheduled_at || ""))
  ).slice(0, 5);

  const welcomeName = user.user_metadata?.full_name
    ? String(user.user_metadata.full_name).split(" ")[0]
    : "Bienvenue";

  return (
    <main className="dashboard-main zenit-home">
      <header className="dashboard-header">
        <div>
          <div className="eyebrow">ZENIT / ESPACE DE PILOTAGE</div>
          <h1>{welcomeName === "Bienvenue" ? "Votre espace." : "Bonjour " + welcomeName + "."}</h1>
          <p>{workspace?.name || "Votre espace de travail"} · Gérez votre présence numérique depuis un seul endroit.</p>
        </div>
        <span className="status-pill"><i /> Espace actif</span>
      </header>

      <section className="home-welcome">
        <div className="home-welcome-copy">
          <span className="home-kicker">VOTRE STUDIO DE GESTION SOCIAL</span>
          <h2>Vos réseaux.<br /><em>Votre stratégie.</em></h2>
          <p>Préparez vos contenus, organisez vos publications et suivez les signaux importants de votre activité sans passer d'une application à l'autre.</p>
          <div className="home-actions">
            <Link href="/dashboard/planification" className="button">Ouvrir le planning <ArrowRight size={16} /></Link>
            <Link href="/dashboard/reseaux-sociaux" className="home-secondary-link">Connecter mes comptes</Link>
          </div>
        </div>
        <div className="home-welcome-art" aria-label="Aperçu de la planification">
          <div className="home-art-top"><span>VOTRE SEMAINE</span><span>APERÇU</span></div>
          <div className="home-art-days"><span>LUN</span><span>MAR</span><span>MER</span><span>JEU</span><span>VEN</span></div>
          <div className="home-art-lines">
            <i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i />
          </div>
          <div className="home-art-post post-one"><Instagram size={13} /> Idée de publication</div>
          <div className="home-art-post post-two"><Youtube size={13} /> Vidéo de la semaine</div>
          <div className="home-art-post post-three"><MessageCircle size={13} /> Répondre aux clients</div>
        </div>
      </section>

      <section className="home-kpis">
        <article><span><Users size={16} /> Comptes connectés</span><b>{number(connected.length)}</b><small>Autorisations actives dans Zenit</small></article>
        <article><span><CalendarDays size={16} /> Publications programmées</span><b>{number(scheduled.length)}</b><small>Contenus enregistrés dans le planning</small></article>
        <article><span><FileText size={16} /> Brouillons</span><b>{number(drafts.length)}</b><small>Idées et contenus à finaliser</small></article>
        <article><span><ChartNoAxesCombined size={16} /> Publications publiées</span><b>{number(published.length)}</b><small>Contenus marqués comme publiés</small></article>
      </section>

      <section className="home-main-grid">
        <article className="home-panel home-upcoming">
          <div className="home-panel-heading">
            <div><span className="eyebrow">VOTRE CALENDRIER</span><h2>À venir</h2></div>
            <Link href="/dashboard/planification">Tout voir <ArrowRight size={14} /></Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="home-empty">
              <CalendarDays size={24} />
              <b>Votre calendrier est encore vide</b>
              <p>Ajoutez votre première publication pour organiser les prochains jours.</p>
              <Link href="/dashboard/planification" className="button"><CirclePlus size={15} /> Créer un contenu</Link>
            </div>
          ) : (
            <div className="home-upcoming-list">
              {upcoming.map((post) => (
                <div className="home-upcoming-row" key={post.id}>
                  <div className="home-date-mark">
                    <b>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : "—"}</b>
                    <small>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : ""}</small>
                  </div>
                  <div className="home-upcoming-copy"><b>{post.title}</b><small>{(post.platforms || []).map((id: string) => platformNames[id] || id).join(" · ")}</small></div>
                  <span className="home-post-time"><Clock3 size={13} />{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : ""}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="home-panel home-connect-panel">
          <div className="home-panel-heading"><div><span className="eyebrow">VOS RÉSEAUX</span><h2>Comptes et connexions</h2></div><Link href="/dashboard/reseaux-sociaux">Gérer <ArrowRight size={14} /></Link></div>
          {connected.length === 0 ? (
            <div className="home-empty compact">
              <Users size={23} />
              <b>Aucun compte relié pour le moment</b>
              <p>Connectez vos profils professionnels pour préparer la collecte de vos statistiques.</p>
              <Link href="/dashboard/reseaux-sociaux" className="home-outline-button">Voir les réseaux disponibles <ArrowRight size={14} /></Link>
            </div>
          ) : (
            <div className="home-connected-list">
              {connected.map((item) => (
                <div key={item.id}><span className="home-connection-icon">{String(item.provider).slice(0, 1).toUpperCase()}</span><b>{item.display_name}</b><small>{platformNames[item.provider] || item.provider}</small><i>Connecté</i></div>
              ))}
            </div>
          )}
        </article>
      </section>

      <section className="home-tools">
        <div className="home-panel-heading"><div><span className="eyebrow">VOTRE BOÎTE À OUTILS</span><h2>Les espaces Zenit</h2></div></div>
        <div className="home-tool-grid">
          <Link href="/dashboard/planification"><CalendarDays /><b>Planification</b><span>Calendrier, brouillons et contenus programmés</span><ArrowRight /></Link>
          <Link href="/dashboard/analyses"><ChartNoAxesCombined /><b>Analyses</b><span>Comprendre l'évolution de vos performances</span><ArrowRight /></Link>
          <Link href="/dashboard/inbox"><MessageCircle /><b>Boîte de réception</b><span>Centraliser les échanges avec votre audience</span><ArrowRight /></Link>
          <Link href="/dashboard/rapports"><FileText /><b>Rapports</b><span>Préparer des bilans et partager vos résultats</span><ArrowRight /></Link>
          <Link href="/dashboard/liens"><Send /><b>Liens intelligents</b><span>Rassembler vos liens et suivre les clics</span><ArrowRight /></Link>
          <Link href="/dashboard/publicites"><ChartNoAxesCombined /><b>Publicités</b><span>Suivre les campagnes et les budgets</span><ArrowRight /></Link>
        </div>
      </section>
    </main>
  );
}
