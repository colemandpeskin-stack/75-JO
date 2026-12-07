import { NextResponse } from "next/server";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const BUCKETS = ["avatars", "progress-photos", "feed-media"];

// Permanently deletes the signed-in user's account, files and data.
export async function DELETE() {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  let admin;
  try {
    admin = getAdminSupabase();
  } catch {
    return NextResponse.json({ error: "Account deletion isn't configured on this server (missing service role key)." }, { status: 500 });
  }

  // Hand off any squads this user administers (runs as the user, RLS-checked)
  const prep = await supabase.rpc("prepare_account_deletion");
  if (prep.error) return NextResponse.json({ error: prep.error.message }, { status: 400 });

  // Remove storage objects under "<user_id>/" in every bucket
  for (const bucket of BUCKETS) {
    for (let page = 0; page < 50; page++) {
      const { data: files, error } = await admin.storage.from(bucket).list(user.id, { limit: 100 });
      if (error || !files?.length) break;
      const { error: rmErr } = await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
      if (rmErr) break;
    }
  }

  // Cascades through every user-owned table
  const del = await admin.auth.admin.deleteUser(user.id);
  if (del.error) return NextResponse.json({ error: del.error.message }, { status: 500 });

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
