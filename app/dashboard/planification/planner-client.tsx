"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, CalendarDays, Clock3, Clock, FileText,
  Filter, Instagram, Facebook, Youtube, Linkedin, Send, Plus,
  X, Trash2, Image as ImageIcon, List
} from "lucide-react";
import { deleteSocialPost, saveSocialPost } from "./actions";

export type PlannerPost = {
  id: string;
  title: string;
  caption: string;
  platforms: string[];
  media_urls: string[] | null;
  status: string;
  scheduled_at: string | null;
  timezone: string;
  created_at: string;
};

const networks = [
  { id: "instagram", label: "Instagram", color: "#D9468B" },
  { id: "facebook", label: "Facebook", color: "#2563EB" },
  { id: "tiktok", label: "TikTok", color: "#111827" },
  { id: "youtube", label: "YouTube", color: "#DC2626" },
  { id: "linkedin", label: "LinkedIn", color: "#0A66C2" },
  { id: "x", label: "X", color: "#475569" }
];

const zones = [
  ["Africa/Lome", "Lomé · UTC+0"],
  ["Africa/Accra", "Accra · UTC+0"],
  ["Africa/Abidjan", "Abidjan · UTC+0"],
  ["Africa/Dakar", "Dakar · UTC+0"],
  ["Africa/Lagos", "Lagos · UTC+1"],
  ["Africa/Cotonou", "Cotonou · UTC+1"],
  ["Africa/Conakry", "Conakry · UTC+0"],
  ["Africa/Bamako", "Bamako · UTC+0"],
  ["Africa/Ouagadougou", "Ouagadougou · UTC+0"],
  ["Africa/Libreville", "Libreville · UTC+1"]
];

function dateKey(timestamp: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone || "Africa/Lome",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date(timestamp));
  const values: Record<string, string> = {};
  for (const part of parts) if (part.type !== "literal") values[part.type] = part.value;
  return values.year + "-" + values.month + "-" + values.day;
}

function localDateString() {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

function formatTime(post: PlannerPost) {
  if (!post.scheduled_at) return "Sans date";
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", timeZone: post.timezone || "Africa/Lome"
  }).format(new Date(post.scheduled_at));
}

function networkIcon(id: string) {
  if (id === "instagram") return <Instagram size={13} />;
  if (id === "facebook") return <Facebook size={13} />;
  if (id === "youtube") return <Youtube size={13} />;
  if (id === "linkedin") return <Linkedin size={13} />;
  if (id === "tiktok") return <span className="plan-tiktok-mark">♪</span>;
  return <span className="plan-x-mark">𝕏</span>;
}

function statusLabel(status: string) {
  if (status === "scheduled") return "Programmé";
  if (status === "published") return "Publié";
  if (status === "failed") return "À vérifier";
  if (status === "cancelled") return "Annulé";
  return "Brouillon";
}

export default function PlannerClient({ month, posts }: { month: string; posts: PlannerPost[] }) {
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [statusFilter, setStatusFilter] = useState("all");
  const [networkFilter, setNetworkFilter] = useState("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(localDateString());
  const [showFilters, setShowFilters] = useState(false);

  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const monthStart = new Date(Date.UTC(year, monthNumber - 1, 1));
  const monthLabel = monthStart.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const firstWeekday = (monthStart.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });

  const filteredPosts = useMemo(() => posts.filter((post) => {
    const statusOk = statusFilter === "all" || post.status === statusFilter;
    const networkOk = networkFilter === "all" || post.platforms.includes(networkFilter);
    return statusOk && networkOk;
  }), [posts, statusFilter, networkFilter]);

  const postsByDate = useMemo(() => {
    const result: Record<string, PlannerPost[]> = {};
    for (const post of filteredPosts) {
      if (!post.scheduled_at) continue;
      const key = dateKey(post.scheduled_at, post.timezone || "Africa/Lome");
      if (!key.startsWith(month)) continue;
      (result[key] ||= []).push(post);
    }
    for (const key of Object.keys(result)) {
      result[key].sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
    }
    return result;
  }, [filteredPosts, month]);

  const monthDate = new Date(Date.UTC(year, monthNumber - 1, 1));
  const prevMonth = new Date(Date.UTC(year, monthNumber - 2, 1));
  const nextMonth = new Date(Date.UTC(year, monthNumber, 1));
  const prevKey = prevMonth.getUTCFullYear() + "-" + String(prevMonth.getUTCMonth() + 1).padStart(2, "0");
  const nextKey = nextMonth.getUTCFullYear() + "-" + String(nextMonth.getUTCMonth() + 1).padStart(2, "0");

  const openComposer = (date?: string) => {
    setSelectedDate(date || localDateString());
    setComposerOpen(true);
  };

  const draftPosts = filteredPosts.filter((post) => post.status === "draft");
  const listPosts = filteredPosts.slice().sort((a, b) => {
    if (!a.scheduled_at && !b.scheduled_at) return b.created_at.localeCompare(a.created_at);
    if (!a.scheduled_at) return 1;
    if (!b.scheduled_at) return -1;
    return a.scheduled_at.localeCompare(b.scheduled_at);
  });

  return (
    <section className="planner-workspace">
      <div className="planner-toolbar">
        <div className="planner-toolbar-left">
          <button type="button" className="planner-primary-btn" onClick={() => openComposer()}>
            <Plus size={16} /> Créer une publication
          </button>
          <div className="planner-view-switch">
            <button type="button" className={view === "calendar" ? "active" : ""} onClick={() => setView("calendar")}>
              <CalendarDays size={15} /> Calendrier
            </button>
            <button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
              <List size={15} /> Liste
            </button>
          </div>
        </div>
        <div className="planner-toolbar-right">
          <button type="button" className="planner-filter-btn" onClick={() => setShowFilters(!showFilters)}>
            <Filter size={15} /> Filtres
          </button>
          <span className="planner-timezone"><Clock3 size={13} /> Africa de l’Ouest</span>
        </div>
      </div>

      {showFilters && (
        <div className="planner-filters">
          <label>État
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Tous les contenus</option>
              <option value="scheduled">Programmés</option>
              <option value="draft">Brouillons</option>
              <option value="published">Publiés</option>
              <option value="failed">À vérifier</option>
              <option value="cancelled">Annulés</option>
            </select>
          </label>
          <label>Réseau
            <select value={networkFilter} onChange={(event) => setNetworkFilter(event.target.value)}>
              <option value="all">Tous les réseaux</option>
              {networks.map((network) => <option value={network.id} key={network.id}>{network.label}</option>)}
            </select>
          </label>
          <button type="button" className="planner-clear-filter" onClick={() => { setStatusFilter("all"); setNetworkFilter("all"); }}>
            Réinitialiser
          </button>
        </div>
      )}

      {view === "calendar" ? (
        <div className="planner-calendar-panel">
          <div className="planner-calendar-head">
            <div>
              <h2>{monthLabel}</h2>
              <span>Vue mensuelle · fuseaux horaires ouest-africains</span>
            </div>
            <div className="planner-date-nav">
              <Link href={"/dashboard/planification?month=" + prevKey} aria-label="Mois précédent"><ArrowLeft size={16} /></Link>
              <Link href={"/dashboard/planification?month=" + new Date().toISOString().slice(0, 7)}>Ce mois-ci</Link>
              <Link href={"/dashboard/planification?month=" + nextKey} aria-label="Mois suivant"><ArrowRight size={16} /></Link>
            </div>
          </div>
          <div className="planner-calendar-grid">
            {["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."].map((day) => <div className="planner-weekday" key={day}>{day}</div>)}
            {cells.map((day, index) => {
              if (!day) return <div className="planner-day empty" key={"empty-" + index} />;
              const key = yearText + "-" + monthText + "-" + String(day).padStart(2, "0");
              const dayPosts = postsByDate[key] || [];
              const today = key === localDateString();
              return (
                <button type="button" className={"planner-day" + (today ? " today" : "")} key={key} onClick={() => openComposer(key)}>
                  <span className="planner-day-number">{day}</span>
                  <span className="planner-day-content">
                    {dayPosts.slice(0, 3).map((post) => (
                      <span className={"planner-post-chip " + post.status} key={post.id}>
                        <span>{formatTime(post)}</span>
                        <b>{post.title}</b>
                        <small>{post.platforms.map((id) => networks.find((network) => network.id === id)?.label || id).join(" · ")}</small>
                      </span>
                    ))}
                    {dayPosts.length > 3 && <small className="planner-more-posts">+ {dayPosts.length - 3} autre(s)</small>}
                  </span>
                  <span className="planner-add-day"><Plus size={13} /> Ajouter</span>
                </button>
              );
            })}
          </div>
          <div className="planner-legend">
            <span><i className="scheduled" /> Programmé</span>
            <span><i className="draft" /> Brouillon</span>
            <span><i className="published" /> Publié</span>
            <span><i className="failed" /> À vérifier</span>
          </div>
        </div>
      ) : (
        <div className="planner-list-panel">
          <div className="planner-calendar-head">
            <div><h2>Vos contenus</h2><span>{listPosts.length} élément(s) affiché(s)</span></div>
            <CalendarDays size={22} />
          </div>
          {listPosts.length === 0 ? (
            <div className="planner-empty"><CalendarDays size={28} /><b>Aucun contenu pour le moment</b><span>Créez votre premier brouillon ou ajoutez une publication au calendrier.</span></div>
          ) : listPosts.map((post) => <PostRow key={post.id} post={post} month={month} />)}
        </div>
      )}

      <div className="planner-drafts">
        <div><b><FileText size={16} /> Brouillons à terminer</b><span>{draftPosts.length}</span></div>
        {draftPosts.length === 0 ? <p>Vos brouillons apparaîtront ici. Enregistrez une idée pour la retrouver plus tard.</p> : draftPosts.slice(0, 4).map((post) => <PostRow key={post.id} post={post} month={month} />)}
      </div>

      {composerOpen && (
        <div className="planner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setComposerOpen(false); }}>
          <section className="planner-composer" role="dialog" aria-modal="true" aria-labelledby="planner-composer-title">
            <header>
              <div><span className="eyebrow">STUDIO SOCIAL / NOUVEAU CONTENU</span><h2 id="planner-composer-title">Créer une publication</h2><p>Préparez votre message et choisissez où et quand le partager.</p></div>
              <button type="button" className="planner-modal-close" onClick={() => setComposerOpen(false)} aria-label="Fermer"><X size={19} /></button>
            </header>
            <form action={saveSocialPost} className="planner-form">
              <input type="hidden" name="return_month" value={month} />
              <label className="planner-field-label">Titre interne <span>Facultatif</span>
                <input name="title" maxLength={120} placeholder="Ex. Lancement de la nouvelle collection" />
              </label>
              <div className="planner-field-group">
                <span className="planner-field-label">Réseaux sociaux <em>Choisissez au moins un réseau</em></span>
                <div className="planner-network-picks">
                  {networks.map((network) => (
                    <label key={network.id}>
                      <input type="checkbox" name="platforms" value={network.id} defaultChecked={network.id === "instagram"} />
                      <span className="network-dot" style={{ background: network.color }} />
                      {network.label}
                    </label>
                  ))}
                </div>
              </div>
              <label className="planner-field-label">Texte de la publication
                <textarea name="caption" rows={5} maxLength={5000} required placeholder="Racontez votre actualité, présentez votre produit ou partagez votre conseil..." />
                <small>Vous pourrez adapter le texte à chaque réseau dans une prochaine version du studio.</small>
              </label>
              <label className="planner-field-label"><span><ImageIcon size={14} /> Lien vers un visuel <em>Facultatif · URL publique</em></span>
                <input name="media_url" type="url" placeholder="https://exemple.com/mon-visuel.jpg" />
              </label>
              <div className="planner-two-fields">
                <label className="planner-field-label">Date et heure
                  <input type="datetime-local" name="scheduled_at" defaultValue={selectedDate + "T09:00"} />
                </label>
                <label className="planner-field-label">Fuseau horaire
                  <select name="timezone" defaultValue="Africa/Lome">
                    {zones.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
              </div>
              <div className="planner-publish-note">
                <Clock3 size={16} />
                <span>La date sera enregistrée dans votre calendrier. La publication automatique sera disponible dès que les autorisations officielles du réseau concerné seront activées.</span>
              </div>
              <footer>
                <button type="button" className="planner-cancel-btn" onClick={() => setComposerOpen(false)}>Annuler</button>
                <button type="submit" name="status" value="draft" className="planner-draft-btn"><FileText size={15} /> Enregistrer le brouillon</button>
                <button type="submit" name="status" value="scheduled" className="planner-primary-btn"><Send size={15} /> Programmer</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function PostRow({ post, month }: { post: PlannerPost; month: string }) {
  return (
    <article className="planner-list-row">
      <div className="planner-list-time">
        <b>{post.scheduled_at ? formatTime(post) : "—"}</b>
        <small>{post.scheduled_at ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", timeZone: post.timezone || "Africa/Lome" }).format(new Date(post.scheduled_at)) : "Brouillon"}</small>
      </div>
      <div className="planner-list-copy">
        <b>{post.title}</b>
        <p>{post.caption}</p>
        <div className="planner-network-labels">{post.platforms.map((id) => <span key={id}>{networks.find((network) => network.id === id)?.label || id}</span>)}</div>
      </div>
      <span className={"planner-status " + post.status}>{statusLabel(post.status)}</span>
      <form action={deleteSocialPost}>
        <input type="hidden" name="return_month" value={month} />
        <input type="hidden" name="post_id" value={post.id} />
        <button type="submit" className="planner-delete-btn" aria-label="Supprimer ce contenu"><Trash2 size={15} /></button>
      </form>
    </article>
  );
}
