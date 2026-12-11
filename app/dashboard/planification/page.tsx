import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, CircleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import PlannerClient, { type PlannerPost } from "./planner-client";

export const dynamic = "force-dynamic";

export default async function PlanningPage({
  searchParams
}: {
  searchParams: Promise<{ month?: string; created?: string; deleted?: string; error?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", user.id)
    .limit(1);

  const workspaceId = memberships?.[0]?.workspace_id;
  if (!workspaceId) redirect("/dashboard");

  const params = await searchParams;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = params.month && /^\\d{4}-(0[1-9]|1[0-2])$/.test(params.month)
    ? params.month
    : currentMonth;

  const { data, error } = await supabase
    .from("social_posts")
    .select("id,title,caption,platforms,media_urls,status,scheduled_at,timezone,created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(500);

  const posts = (data || []) as PlannerPost[];
  const drafts = posts.filter((post) => post.status === "draft").length;
  const scheduled = posts.filter((post) => post.status === "scheduled").length;
  const published = posts.filter((post) => post.status === "published").length;

  const errorMessages: Record<string, string> = {
    required: "Ajoutez un texte et sélectionnez au moins un réseau.",
    date: "Choisissez une date et une heure valides.",
    past: "La date de programmation doit être dans le futur.",
    media: "Le lien du média doit être une adresse HTTP ou HTTPS valide.",
    save: "La publication n’a pas pu être enregistrée. Vérifiez votre connexion puis réessayez.",
    delete: "La publication n’a pas pu être supprimée."
  };

  return (
    <main className="dashboard-main module-main planning-main">
      <Link href="/dashboard" className="module-back"><ArrowLeft size={15} /> Tableau de bord</Link>
      <header className="dashboard-header">
        <div>
          <div className="eyebrow">ZENIT / STUDIO SOCIAL</div>
          <h1>Planification.</h1>
          <p>Préparez vos contenus, organisez vos publications et gardez votre calendrier à jour.</p>
        </div>
        <span className="status-pill"><CalendarDays size={14} /> {scheduled} programmée(s)</span>
      </header>

      {params.created === "1" && <div className="plan-flash success">Votre contenu a bien été ajouté au calendrier.</div>}
      {params.deleted === "1" && <div className="plan-flash success">Le contenu a été retiré du calendrier.</div>}
      {params.error && <div className="plan-flash error"><CircleAlert size={16} /> {errorMessages[params.error] || "Une erreur est survenue."}</div>}
      {error && <div className="plan-flash error"><CircleAlert size={16} /> Le calendrier est momentanément indisponible. Rechargez la page.</div>}

      <section className="plan-stats">
        <article><span>À publier</span><b>{scheduled}</b><small>Contenus dans votre calendrier</small></article>
        <article><span>Brouillons</span><b>{drafts}</b><small>Contenus à terminer</small></article>
        <article><span>Publiés</span><b>{published}</b><small>Publications marquées comme publiées</small></article>
      </section>

      <PlannerClient month={month} posts={posts} />
      <p className="plan-disclaimer">
        La programmation enregistre vos contenus et leurs horaires dans Zenit. La publication automatique sur les réseaux sera activée au fur et à mesure de la validation des accès officiels de chaque plateforme.
      </p>
    </main>
  );
}
