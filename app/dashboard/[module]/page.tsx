import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft, BarChart3, FileBarChart, Inbox, Link2, Megaphone,
  Package, Settings2, Store, Sparkles, Users
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const modules: Record<string, {
  title: string;
  eyebrow: string;
  description: string;
  icon: any;
  items: string[];
}> = {
  boutiques: {
    title: "Boutiques", eyebrow: "ESPACE COMMERCE",
    description: "Réunissez les données de vos boutiques et suivez les ventes, commandes et revenus au même endroit.",
    icon: Store, items: ["Boutiques connectées", "Commandes et conversions", "Performance des ventes"]
  },
  "produits-numeriques": {
    title: "Produits numériques", eyebrow: "ESPACE PRODUITS",
    description: "Suivez les ventes de vos formations, fichiers, ebooks et autres produits digitaux.",
    icon: Package, items: ["Catalogue de produits", "Téléchargements et accès", "Ventes et engagement"]
  },
  settings: {
    title: "Paramètres", eyebrow: "CONFIGURATION",
    description: "Gérez les préférences de votre compte et les réglages de votre espace de travail.",
    icon: Settings2, items: ["Profil et préférences", "Membres et rôles", "Sécurité du compte"]
  },
  analyses: {
    title: "Analyses", eyebrow: "MESURE ET PERFORMANCE",
    description: "Regroupez les indicateurs de vos profils sociaux, contenus et campagnes pour comprendre ce qui progresse.",
    icon: BarChart3, items: ["Évolution de l'audience", "Portée et interactions", "Meilleurs contenus et tendances"]
  },
  inbox: {
    title: "Boîte de réception", eyebrow: "RELATION AVEC VOTRE AUDIENCE",
    description: "Préparez un espace de travail pour les messages et commentaires issus de vos différents réseaux.",
    icon: Inbox, items: ["Messages des réseaux", "Commentaires et mentions", "Réponses rapides"]
  },
  rapports: {
    title: "Rapports", eyebrow: "RÉSULTATS ET PARTAGE",
    description: "Préparez des bilans lisibles pour votre activité, vos clients ou les marques avec lesquelles vous travaillez.",
    icon: FileBarChart, items: ["Bilan de performance", "Rapport périodique", "Export et partage"]
  },
  liens: {
    title: "Liens intelligents", eyebrow: "VOTRE PAGE DE LIENS",
    description: "Rassemblez vos liens importants sur une page facile à partager depuis vos profils sociaux.",
    icon: Link2, items: ["Page de liens personnalisée", "Boutons WhatsApp et boutique", "Mesure des clics"]
  },
  publicites: {
    title: "Publicités", eyebrow: "CAMPAGNES ET BUDGETS",
    description: "Préparez le suivi de vos investissements publicitaires et des résultats de vos campagnes.",
    icon: Megaphone, items: ["Campagnes publicitaires", "Dépenses et résultats", "Conversions et retour sur investissement"]
  }
};

export default async function WorkspaceModulePage({
  params
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;
  if (module === "formations") redirect("/dashboard/produits-numeriques");
  const item = modules[module];
  if (!item) redirect("/dashboard");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const Icon = item.icon;
  return (
    <main className="dashboard-main module-main">
      <Link href="/dashboard" className="module-back"><ArrowLeft size={15} /> Tableau de bord</Link>
      <header className="dashboard-header">
        <div><div className="eyebrow">ZENIT / {item.eyebrow}</div><h1>{item.title}.</h1><p>{item.description}</p></div>
        <span className="status-pill">En préparation</span>
      </header>
      <section className="module-form-card module-coming">
        <div className="workspace-symbol"><Icon size={22} /></div>
        <h2>Votre espace {item.title.toLowerCase()} se construit.</h2>
        <p>La rubrique est déjà organisée dans votre navigation. Nous activons ses connexions et ses fonctions métier étape par étape, sans afficher de statistiques fictives.</p>
        <div className="module-roadmap">
          {item.items.map((label, index) => (
            <div key={label}><span>0{index + 1}</span><b>{label}</b><small>À construire</small></div>
          ))}
        </div>
        <Link className="button" href="/dashboard/planification">Continuer dans la planification ↗</Link>
      </section>
    </main>
  );
}
