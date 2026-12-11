import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ArrowUpRight, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import DashboardSidebar from "./dashboard-sidebar";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(user.user_metadata?.full_name || user.email?.split("@")[0] || "Mon compte");

  return (
    <div className="app-shell zenit-app-shell">
      <DashboardSidebar name={name} email={user.email || ""} />
      <div className="dashboard-content zenit-dashboard-content">
        <div className="zenit-topbar">
          <div className="zenit-topbar-context"><span className="zenit-live-dot" /><span>ESPACE DE TRAVAIL</span><i>/</i><b>Tableau de bord</b></div>
          <div className="zenit-topbar-actions">
            <Link href="/dashboard/integrations"><Activity size={15} /> Mes connexions</Link>
            <Link href="/dashboard/profile" aria-label="Mon profil" className="zenit-topbar-avatar">{name.slice(0, 1).toUpperCase()}</Link>
          </div>
        </div>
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
            <p>Votre présence numérique, vos ventes et vos applications métier réunies dans un seul espace.</p>
            <div className="zenit-footer-links">
              <Link href="/dashboard/planification">Planification</Link>
              <Link href="/dashboard/reseaux-sociaux">Réseaux sociaux</Link>
              <Link href="/dashboard/boutiques">Boutiques</Link>
              <Link href="/dashboard/integrations">Connexions</Link>
              <Link href="/dashboard/profile">Mon profil</Link>
            </div>
          </div>
          <div className="zenit-footer-bottom">
            <span>© {new Date().getFullYear()} ZENIT · Tous droits réservés</span>
            <span><ShieldCheck size={13} /> Données protégées par espace de travail</span>
            <Link href="/dashboard">Centre de pilotage <ArrowUpRight size={13} /></Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
