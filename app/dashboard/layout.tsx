import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BarChart3, CalendarDays, ChartNoAxesCombined, Code2, FileText,
  Inbox, LayoutDashboard, Link2, LogOut, Megaphone, Package, PlugZap,
  Settings2, ShieldCheck, Store, UserRound, Users
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const primaryNav = [
  { href: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard },
  { href: "/dashboard/analyses", label: "Vue des performances", icon: ChartNoAxesCombined },
  { href: "/dashboard/planification", label: "Planification", icon: CalendarDays },
  { href: "/dashboard/inbox", label: "Boîte de réception", icon: Inbox },
  { href: "/dashboard/rapports", label: "Rapports", icon: FileText },
  { href: "/dashboard/liens", label: "Liens intelligents", icon: Link2 },
  { href: "/dashboard/publicites", label: "Publicités", icon: Megaphone }
];

const accountNav = [
  { href: "/dashboard/reseaux-sociaux", label: "Réseaux sociaux", icon: Users },
  { href: "/dashboard/boutiques", label: "Boutiques et ventes", icon: Store },
  { href: "/dashboard/produits-numeriques", label: "Produits numériques", icon: Package },
  { href: "/dashboard/saas", label: "Mes sites et SaaS", icon: BarChart3 },
  { href: "/dashboard/integrations", label: "Catalogue de connexions", icon: PlugZap }
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(user.user_metadata?.full_name || user.email || "Compte");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <svg viewBox="0 0 40 40" aria-hidden="true">
              <path d="M9 10h22L11 30h20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="31" cy="10" r="3" fill="currentColor" />
              <circle cx="9" cy="30" r="3" fill="currentColor" />
            </svg>
          </span>
          <span>ZENIT</span>
          <small>SOCIAL BUSINESS</small>
        </Link>

        <div className="workspace-label">PILOTAGE & PERFORMANCES</div>
        <nav className="sidebar-nav" aria-label="Navigation principale">
          {primaryNav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="side-muted">
              <Icon size={21} strokeWidth={1.9} />{label}
            </Link>
          ))}
        </nav>

        <div className="workspace-label sidebar-section-label">VOTRE ÉCOSYSTÈME</div>
        <nav className="sidebar-nav sidebar-secondary" aria-label="Comptes et outils">
          {accountNav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="side-muted">
              <Icon size={21} strokeWidth={1.9} />{label}
            </Link>
          ))}
          <details className="dev-nav">
            <summary><Code2 size={20} strokeWidth={1.9} />Développement <span>⌄</span></summary>
            <div className="dev-subnav">
              <Link href="/dashboard/developpement/documentation"><Code2 size={15} />Documentation</Link>
              <Link href="/dashboard/developpement/api"><Code2 size={15} />API</Link>
              <Link href="/dashboard/developpement/sdk"><Code2 size={15} />SDK</Link>
            </div>
          </details>
          <Link href="/dashboard/profile" className="side-muted"><UserRound size={17} />Mon profil</Link>
          <Link href="/dashboard/settings" className="side-muted"><Settings2 size={17} />Paramètres</Link>
        </nav>

        <div className="sidebar-bottom">
          <Link href="/dashboard/profile" className="user-avatar">{name.slice(0, 1).toUpperCase()}</Link>
          <div className="user-info">
            <b>{name}</b>
            <span>{user.email}</span>
          </div>
          <form action="/auth/signout" method="post">
            <button className="icon-button" aria-label="Se déconnecter"><LogOut size={17} /></button>
          </form>
        </div>
      </aside>

      <div className="dashboard-content">
        {children}
        <footer className="zenit-footer">
          <div className="zenit-footer-main">
            <Link href="/dashboard" className="zenit-footer-brand">
              <span className="brand-mark">
                <svg viewBox="0 0 40 40" aria-hidden="true">
                  <path d="M9 10h22L11 30h20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="31" cy="10" r="3" fill="currentColor" />
                  <circle cx="9" cy="30" r="3" fill="currentColor" />
                </svg>
              </span>
              <b>ZENIT</b>
            </Link>
            <p>Suivez vos réseaux, vos ventes et vos applications métier depuis un seul espace de pilotage.</p>
            <div className="zenit-footer-links">
              <Link href="/dashboard/planification">Planification</Link>
              <Link href="/dashboard/reseaux-sociaux">Comptes sociaux</Link>
              <Link href="/dashboard/integrations">Intégrations</Link>
              <Link href="/dashboard/profile">Mon profil</Link>
              <Link href="/dashboard/settings">Paramètres</Link>
            </div>
          </div>
          <div className="zenit-footer-bottom">
            <span>© {new Date().getFullYear()} ZENIT · Tous droits réservés</span>
            <span><ShieldCheck size={13} /> Données protégées par espace de travail</span>
            <Link href="/dashboard">Centre de pilotage <LayoutDashboard size={13} /></Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
