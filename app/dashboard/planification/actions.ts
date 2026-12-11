"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const allowedPlatforms = new Set(["instagram", "facebook", "tiktok", "youtube", "linkedin", "x"]);
const allowedTimezones = new Set([
  "Africa/Lome", "Africa/Accra", "Africa/Abidjan", "Africa/Dakar",
  "Africa/Lagos", "Africa/Cotonou", "Africa/Conakry", "Africa/Bamako",
  "Africa/Ouagadougou", "Africa/Libreville"
]);

function localDateTimeToIso(value: string, timezone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Date ou heure invalide.");
  const wallClockAsUtc = Date.UTC(
    Number(match[1]), Number(match[2]) - 1, Number(match[3]),
    Number(match[4]), Number(match[5]), 0
  );
  const instant = new Date(wallClockAsUtc);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(instant);
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  const represented = Date.UTC(
    values.year, values.month - 1, values.day,
    values.hour, values.minute, values.second
  );
  const offset = represented - wallClockAsUtc;
  return new Date(wallClockAsUtc - offset).toISOString();
}

export async function saveSocialPost(formData: FormData) {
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

  const caption = String(formData.get("caption") || "").trim();
  const titleInput = String(formData.get("title") || "").trim();
  const returnMonthInput = String(formData.get("return_month") || "");
  const returnMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(returnMonthInput) ? returnMonthInput : "";
  const returnQuery = returnMonth ? "?month=" + returnMonth + "&" : "?";
  const status = String(formData.get("status") || "draft") === "scheduled" ? "scheduled" : "draft";
  const platforms = [...new Set(formData.getAll("platforms").map(String).filter((value) => allowedPlatforms.has(value)))];
  const timezoneInput = String(formData.get("timezone") || "Africa/Lome");
  const timezone = allowedTimezones.has(timezoneInput) ? timezoneInput : "Africa/Lome";
  const dateTime = String(formData.get("scheduled_at") || "").trim();
  const mediaUrl = String(formData.get("media_url") || "").trim();

  if (caption.length < 1 || caption.length > 5000 || platforms.length === 0) {
    redirect("/dashboard/planification" + returnQuery + "error=required");
  }

  let scheduledAt: string | null = null;
  if (status === "scheduled") {
    if (!dateTime) redirect("/dashboard/planification" + returnQuery + "error=date");
    try {
      scheduledAt = localDateTimeToIso(dateTime, timezone);
    } catch {
      redirect("/dashboard/planification" + returnQuery + "error=date");
    }
    if (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now()) {
      redirect("/dashboard/planification" + returnQuery + "error=past");
    }
  }

  let mediaUrls: string[] = [];
  if (mediaUrl) {
    try {
      const parsed = new URL(mediaUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("URL invalide");
      mediaUrls = [parsed.toString()];
    } catch {
      redirect("/dashboard/planification" + returnQuery + "error=media");
    }
  }

  const title = (titleInput || caption.replace(/\s+/g, " ").slice(0, 78)).slice(0, 120);
  const { error } = await supabase.from("social_posts").insert({
    workspace_id: workspaceId,
    created_by: user.id,
    title,
    caption,
    platforms,
    media_urls: mediaUrls,
    status,
    scheduled_at: scheduledAt,
    timezone
  });

  if (error) redirect("/dashboard/planification" + returnQuery + "error=save");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/planification");
  redirect("/dashboard/planification" + returnQuery + "created=1");
}

export async function deleteSocialPost(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", user.id)
    .limit(1);

  const workspaceId = memberships?.[0]?.workspace_id;
  const postId = String(formData.get("post_id") || "");
  const returnMonthInput = String(formData.get("return_month") || "");
  const returnMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(returnMonthInput) ? returnMonthInput : "";
  const returnQuery = returnMonth ? "?month=" + returnMonth + "&" : "?";
  if (!workspaceId || !postId) redirect("/dashboard/planification" + returnQuery + "error=delete");

  const { error } = await supabase
    .from("social_posts")
    .delete()
    .eq("id", postId)
    .eq("workspace_id", workspaceId);

  if (error) redirect("/dashboard/planification?error=delete");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/planification");
  redirect("/dashboard/planification" + returnQuery + "deleted=1");
}
