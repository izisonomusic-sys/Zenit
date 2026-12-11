"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, BarChart3, CalendarDays, ChartNoAxesCombined, ChevronDown,
  Code2, FileText, Inbox, LayoutDashboard, Link2, LogOut, Megaphone,
  Package, PlugZap, Plus, Settings2, Store, UserRound, Users
} from "lucide-react";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };

const groups: { title: string; items: NavItem[] }[] = [
  {
    title: "PILOTAGE",
    items: [
      { href: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard },
      { href: "/dashboard/analyses", label: "Analyses & performances", icon: ChartNoAxesCombined }
    ]
  },
  {
    title: "GESTION QUOTIDIENNE",
    items: [
      { href: "/dashboard/planification", label: "Planification", icon: CalendarDays },
      { href: "/dashboard/inbox", label: "Boîte de réception", icon: Inbox },
      { href: "/dashboard/rapports", label: "Rapports", icon: FileText },
      { href: "/dashboard/liens", label: "Liens intelligents", icon: Link2 },
      { href: "/dashboard/publicites", label: "Publicités", icon: Megaphone }
    ]
  },
  {
    title: "MES CANAUX",
    items: [
      { href: "/dashboard/reseaux-sociaux", label: "Réseaux sociaux", icon: Users },
      { href: "/dashboard/boutiques", label: "Boutiques & ventes", icon: Store },
      { href: "/dashboard/produits-numeriques", label: "Produits numériques", icon: Package },
      { href: "/dashboard/saas", label: "Sites & applications SaaS", icon: BarChart3 },
      { href: "/dashboard/integrations", label: "Connexions", icon: PlugZap }
    ]
  }
];

function isActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(href + "/");
}

export default function DashboardSidebar({ name, email }: { name: string; email: string }) {
  const pathname = usePathname();
  const initials = (name || email || "Z").trim().slice(0, 1).toUpperCase();

  return (
    <aside className="sidebar zenit-sidebar">
      <Link href="/dashboard" className="brand zenit-brand" aria-label="Zenit — accueil">
        <span className="brand-mark">
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <path d="M9 10h22L11 30h20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="31" cy="10" r="3" fill="currentColor" />
            <circle cx="9" cy="30" r="3" fill="currentColor" />
          </svg>
        </span>
        <span className="zenit-brand-copy"><b>ZENIT</b><small>BUSINESS STUDIO</small></span>
      </Link>

      <div className="zenit-workspace-switch">
        <span className="workspace-avatar">Z</span>
        <span className="workspace-copy"><b>Mon espace</b><small>Espace de travail</small></span>
        <ChevronDown size={15} />
      </div>

      <Link href="/dashboard/planification" className="zenit-create-action" title="Créer une publication">
        <span><Plus size={17} /></span><b>Nouvelle publication</b>
      </Link>

      <div className="zenit-sidebar-scroll">
        {groups.map((group) => (
          <section className="zenit-nav-group" key={group.title}>
            <div className="workspace-label">{group.title}</div>
            <nav className="sidebar-nav" aria-label={group.title}>
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={active ? "side-muted zenit-nav-link side-active" : "side-muted zenit-nav-link"}
                    aria-current={active ? "page" : undefined}
                    title={label}
                  >
                    <Icon size={19} strokeWidth={1.9} />
                    <span className="zenit-nav-label">{label}</span>
                    {active && <i className="zenit-nav-indicator" />}
                  </Link>
                );
              })}
            </nav>
          </section>
        ))}

        <section className="zenit-nav-group zenit-developer-group">
          <div className="workspace-label">POUR LES ÉQUIPES TECHNIQUES</div>
          <details className="dev-nav">
            <summary title="Développement"><Code2 size={19} strokeWidth={1.9} /><span className="zenit-nav-label">Développement</span><ChevronDown size={14} /></summary>
            <div className="dev-subnav">
              <Link href="/dashboard/developpement/documentation"><Code2 size={15} />Documentation</Link>
              <Link href="/dashboard/developpement/api"><Code2 size={15} />API</Link>
              <Link href="/dashboard/developpement/sdk"><Code2 size={15} />SDK</Link>
            </div>
          </details>
        </section>
      </div>

      <div className="zenit-sidebar-footer">
        <Link href="/dashboard/profile" className={pathname.startsWith("/dashboard/profile") ? "zenit-account-link active" : "zenit-account-link"} title="Mon profil">
          <UserRound size={18} /><span className="zenit-nav-label">Mon profil</span>
        </Link>
        <Link href="/dashboard/settings" className={pathname.startsWith("/dashboard/settings") ? "zenit-account-link active" : "zenit-account-link"} title="Paramètres">
          <Settings2 size={18} /><span className="zenit-nav-label">Paramètres</span>
        </Link>
        <div className="sidebar-bottom zenit-user-card">
          <Link href="/dashboard/profile" className="user-avatar">{initials}</Link>
          <div className="user-info"><b>{name || "Mon compte"}</b><span>{email}</span></div>
          <form action="/auth/signout" method="post">
            <button className="icon-button" aria-label="Se déconnecter" title="Se déconnecter"><LogOut size={17} /></button>
          </form>
        </div>
      </div>
    </aside>
  );
}
