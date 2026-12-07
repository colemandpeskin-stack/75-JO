import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// GDPR-style export of everything the signed-in user owns.
export async function GET() {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const own = (table: string, col = "user_id") => supabase.from(table).select("*").eq(col, user.id);
  const [profile, settings, challenge, logs, workouts, nutrition, photos, journals, rush, posts, comments, reactions, memberships] = await Promise.all([
    own("profiles", "id").maybeSingle(),
    own("user_settings").maybeSingle(),
    own("challenges").maybeSingle(),
    own("daily_logs").order("log_date"),
    own("workouts").order("started_at"),
    own("nutrition_logs").order("created_at"),
    own("photos").order("created_at"),
    own("journals").order("log_date"),
    own("rush_passes").order("rush_date"),
    own("posts").order("created_at"),
    own("comments").order("created_at"),
    own("reactions"),
    own("group_members"),
  ]);
  const failed = [profile, settings, challenge, logs, workouts, nutrition, photos, journals, rush, posts, comments, reactions, memberships].find((r) => r.error);
  if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 500 });

  const body = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email, created_at: user.created_at },
    profile: profile.data,
    settings: settings.data,
    challenge: challenge.data,
    group_memberships: memberships.data,
    daily_logs: logs.data,
    workouts: workouts.data,
    nutrition_logs: nutrition.data,
    journals: journals.data,
    photos: photos.data,
    rush_passes: rush.data,
    posts: posts.data,
    comments: comments.data,
    reactions: reactions.data,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="80hard-export.json"`,
      "Cache-Control": "no-store",
    },
  });
}
