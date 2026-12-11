import Link from "next/link";
import {
  Activity, ArrowRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, FileBarChart,
  FileText, Inbox, Link2, Megaphone, MessageCircle, ShieldCheck, ShoppingBag, Package, Gauge,
  Sparkles, Users, Workflow
} from "lucide-react";

const features = [
  { icon: CalendarDays, number: "01", title: "Planification", text: "Préparez vos publications, organisez votre calendrier et gardez une vue claire sur les contenus à venir." },
  { icon: ChartNoAxesCombined, number: "02", title: "Analyses", text: "Suivez l'évolution de votre audience, la portée de vos contenus et les interactions qui comptent." },
  { icon: Inbox, number: "03", title: "Boîte de réception", text: "Retrouvez progressivement vos conversations et commentaires dans un espace de travail unique." },
  { icon: FileBarChart, number: "04", title: "Rapports", text: "Transformez vos indicateurs en bilans simples à lire et faciles à partager avec vos clients." },
  { icon: Link2, number: "05", title: "Liens intelligents", text: "Rassemblez vos pages, produits, boutiques et contacts sur une page de liens à votre image." },
  { icon: Megaphone, number: "06", title: "Publicités", text: "Gardez une vue d'ensemble sur vos campagnes, vos dépenses et les résultats obtenus." },
  { icon: ShoppingBag, number: "07", title: "Boutiques et ventes", text: "Rassemblez les ventes et les performances de vos boutiques connectées dans un même espace." },
  { icon: Package, number: "08", title: "Produits numériques", text: "Suivez vos produits digitaux, vos commandes et les revenus de vos plateformes de vente." },
  { icon: Gauge, number: "09", title: "Sites et applications SaaS", text: "Mesurez les visites, l’activité et les événements importants de vos sites et applications." }
];

export default function Home() {
  return (
    <main className="landing-page">
      <nav className="site-nav">
        <Link href="/" className="brand">
          <span className="brand-mark"><b>Z</b></span>
          <span>ZENIT</span>
          <small>SOCIAL BUSINESS</small>
        </Link>
        <div className="site-nav-links">
          <a href="#plateforme">Plateforme</a>
          <a href="#fonctionnalites">Fonctionnalités</a>
          <a href="#afrique">Pour l'Afrique de l'Ouest</a>
        </div>
        <div className="site-nav-actions">
          <Link href="/login" className="site-login">Se connecter</Link>
          <Link href="/signup" className="button">Créer mon espace <ArrowUpRight size={15} /></Link>
        </div>
      </nav>

      <section className="landing-hero" id="plateforme">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow"><i /> LE POSTE DE PILOTAGE DE VOTRE PRÉSENCE NUMÉRIQUE</span>
          <h1>Vos réseaux. Vos ventes.<br /><em>Votre activité, réunie.</em></h1>
          <p>Gérez vos réseaux sociaux, connectez vos boutiques, suivez vos ventes et mesurez l’activité de vos sites et applications depuis un seul espace. Zenit accompagne les entrepreneurs, les marques, les créateurs et les agences.</p>
          <div className="landing-hero-actions">
            <Link href="/signup" className="button">Commencer avec Zenit <ArrowUpRight size={17} /></Link>
            <a href="#fonctionnalites" className="landing-text-link">Découvrir les outils <ArrowRight size={15} /></a>
          </div>
          <div className="landing-trust"><span><ShieldCheck size={15} /> Un espace organisé par activité</span><span><Users size={15} /> Solo, équipe ou agence</span></div>
        </div>

        <div className="landing-product-preview">
          <div className="preview-window">
            <div className="preview-topbar"><span className="preview-brand"><i /> ZENIT</span><span>Mon espace <b>⌄</b></span><span className="preview-avatar">A</span></div>
            <div className="preview-content">
              <div className="preview-heading"><span>VUE D'ENSEMBLE</span><b>Votre semaine</b></div>
              <div className="preview-kpis">
                <div><small>Comptes sociaux</small><b>—</b><i>À connecter</i></div>
                <div><small>Contenus prévus</small><b>—</b><i>Votre calendrier</i></div>
                <div><small>Interactions</small><b>—</b><i>Données à collecter</i></div>
              </div>
              <div className="preview-calendar-head"><b>Planning éditorial</b><span>Cette semaine</span></div>
              <div className="preview-calendar">
                <div><small>LUN.</small><i className="preview-post blue"><InstagramMark /> Post Instagram</i></div>
                <div><small>MAR.</small><i className="preview-post teal"><MessageCircle size={11} /> Répondre aux clients</i></div>
                <div><small>MER.</small><i className="preview-post violet"><CalendarDays size={11} /> Préparer une vidéo</i></div>
                <div><small>JEU.</small><i className="preview-post blue"><InstagramMark /> Annonce produit</i></div>
                <div><small>VEN.</small><i className="preview-post teal"><FileText size={11} /> Bilan de la semaine</i></div>
              </div>
            </div>
            <div className="preview-foot"><span><i /> Aperçu illustratif</span><span>CONNECTER · PLANIFIER · COMPRENDRE</span></div>
          </div>
          <div className="landing-float float-top"><Sparkles size={15} /><span>Un espace pour vos idées</span></div>
          <div className="landing-float float-bottom"><Activity size={15} /><span>Des données lisibles, pas inventées</span></div>
        </div>
      </section>

      <section className="landing-strip">
        <span>VOTRE ACTIVITÉ NUMÉRIQUE, AU MÊME ENDROIT</span>
        <b>INSTAGRAM</b><b>FACEBOOK</b><b>TIKTOK</b><b>YOUTUBE</b><b>LINKEDIN</b><b>ET PLUS ENCORE</b>
      </section>

      <section className="landing-features" id="fonctionnalites">
        <div className="landing-section-heading">
          <div><span className="landing-eyebrow">LES OUTILS ESSENTIELS</span><h2>Tout votre écosystème numérique.<br /><em>Dans un seul espace.</em></h2></div>
          <p>Moins d’outils dispersés. Plus de visibilité sur vos contenus, vos ventes, vos clients et vos applications.</p>
        </div>
        <div className="landing-feature-grid">
          {features.map((feature) => {
            const Icon = feature.icon;
            return <article className="landing-feature-card" key={feature.number}>
              <div className="landing-feature-top"><span><Icon size={19} /></span><small>{feature.number}</small></div>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
              <i />
            </article>;
          })}
        </div>
      </section>

      <section className="landing-workflow">
        <div className="landing-workflow-copy">
          <span className="landing-eyebrow">UN PARCOURS SIMPLE</span>
          <h2>De l'idée<br />à l'action.</h2>
          <p>Zenit vous aide à piloter toute votre activité numérique : connectez vos plateformes, organisez vos opérations et suivez les données réellement disponibles.</p>
          <Link href="/signup" className="button">Créer mon espace <ArrowUpRight size={16} /></Link>
        </div>
        <div className="landing-steps">
          <article><b>01</b><div><h3>Connecter</h3><p>Reliez vos profils et vos outils lorsque les accès officiels sont disponibles.</p></div><Users /></article>
          <article><b>02</b><div><h3>Planifier</h3><p>Préparez les textes, les visuels et les dates de vos prochains contenus.</p></div><CalendarDays /></article>
          <article><b>03</b><div><h3>Comprendre</h3><p>Consultez les données reçues et identifiez les contenus à améliorer.</p></div><ChartNoAxesCombined /></article>
        </div>
      </section>

      <section className="landing-africa" id="afrique">
        <div className="landing-africa-copy">
          <span className="landing-eyebrow">PENSÉ POUR LES ACTIVITÉS DE LA RÉGION</span>
          <h2>Des outils globaux.<br /><em>Une approche locale.</em></h2>
          <p>Que vous soyez commerçant à Lomé, créatrice à Abidjan, entrepreneur à Cotonou ou agence à Dakar, votre présence numérique mérite un espace clair et accessible.</p>
        </div>
        <div className="landing-africa-points">
          <div><b>01</b><span>Fuseaux horaires ouest-africains et calendrier adapté à votre organisation.</span></div>
          <div><b>02</b><span>Une expérience conçue pour les indépendants, les équipes et les petites entreprises.</span></div>
          <div><b>03</b><span>Une place pour les boutiques, les produits digitaux et les contacts commerciaux.</span></div>
        </div>
      </section>

      <section className="landing-cta">
        <span className="landing-eyebrow">VOTRE PRÉSENCE NUMÉRIQUE COMMENCE ICI</span>
        <h2>Organisez vos contenus.<br /><em>Gardez le cap.</em></h2>
        <p>Créez votre espace Zenit et commencez à organiser votre communication.</p>
        <Link href="/signup" className="button">Créer mon espace <ArrowUpRight size={16} /></Link>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-main">
          <div><Link href="/" className="brand"><span className="brand-mark"><b>Z</b></span> ZENIT</Link><p>Le poste de pilotage de votre présence numérique.</p></div>
          <div><b>PLATEFORME</b><a href="#fonctionnalites">Fonctionnalités</a><a href="#afrique">Notre approche</a></div>
          <div><b>ACCÈS</b><Link href="/login">Se connecter</Link><Link href="/signup">Créer un espace</Link></div>
          <div><b>ESPACE CLIENT</b><Link href="/dashboard">Ouvrir Zenit <ArrowUpRight size={13} /></Link></div>
        </div>
        <div className="landing-footer-bottom"><span>© {new Date().getFullYear()} ZENIT. Tous droits réservés.</span><span><ShieldCheck size={13} /> Données organisées par espace de travail</span></div>
      </footer>
    </main>
  );
}

function InstagramMark() {
  return <span className="preview-instagram-mark">◎</span>;
}
