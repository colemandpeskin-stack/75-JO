import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import type { FoodScan } from "@/lib/api/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type Media = (typeof MEDIA)[number];
const MAX_B64 = 4_000_000; // ~3 MB image; the client sends ~150 KB
const PER_HOUR = 30;

// Best-effort per-instance throttle so one person can't burn the API budget.
const hits = new Map<string, number[]>();
function throttled(uid: string) {
  const now = Date.now();
  const recent = (hits.get(uid) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= PER_HOUR) return true;
  recent.push(now);
  hits.set(uid, recent);
  return false;
}

const SCHEMA = {
  type: "object",
  properties: {
    is_food: { type: "boolean", description: "False if the photo does not show food or drink." },
    label: { type: "string", description: "Short meal name, max 40 characters, e.g. 'Chicken rice bowl'." },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          portion: { type: "string", description: "Estimated amount, e.g. '6 oz', '1 cup', '2 slices'." },
          calories: { type: "integer" },
          protein_g: { type: "integer" },
          carbs_g: { type: "integer" },
          fat_g: { type: "integer" },
        },
        required: ["name", "portion", "calories", "protein_g", "carbs_g", "fat_g"],
        additionalProperties: false,
      },
    },
    calories: { type: "integer", description: "Total for everything shown." },
    protein_g: { type: "integer" },
    carbs_g: { type: "integer" },
    fat_g: { type: "integer" },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    notes: { type: "string", description: "One short sentence on the biggest assumption, e.g. portion size or hidden oil." },
  },
  required: ["is_food", "label", "items", "calories", "protein_g", "carbs_g", "fat_g", "confidence", "notes"],
  additionalProperties: false,
};

const SYSTEM = `You estimate the nutrition of a meal from a photo for a fitness-challenge app where people track protein.
Identify each food and drink, estimate its portion from visual cues (plate and utensil size, hands, packaging, labels), then estimate calories, protein, carbs and fat per item and in total.
Give your single best estimate, not a range. Count cooking oil, sauces and dressings you can see or would reasonably expect. If a nutrition label or a branded item is visible, use it.
If the person adds a description, trust it for what the food is and how much there is.
If the photo shows no food, set is_food to false and every number to 0.`;

const clamp = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(n) || 0)));

export async function POST(req: Request) {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Food scanning isn't set up yet. The app owner needs to add ANTHROPIC_API_KEY in Vercel." }, { status: 503 });
  }

  let body: { image?: unknown; media_type?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const image = typeof body.image === "string" ? body.image : "";
  const media = (MEDIA as readonly string[]).includes(String(body.media_type)) ? (body.media_type as Media) : null;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
  if (!image || !media || image.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return NextResponse.json({ error: "That photo couldn't be read. Try another one." }, { status: 400 });
  }
  if (throttled(user.id)) {
    return NextResponse.json({ error: "That's a lot of scans. Try again in a bit." }, { status: 429 });
  }

  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: media, data: image } },
            {
              type: "text",
              text: note ? `Estimate the macros for this meal. The person describes it as: "${note}"` : "Estimate the macros for this meal.",
            },
          ],
        },
      ],
    });

    if (res.stop_reason === "refusal") {
      return NextResponse.json({ error: "The AI couldn't estimate that photo. Enter it by hand." }, { status: 422 });
    }
    const text = res.content.find((b) => b.type === "text");
    if (res.stop_reason === "max_tokens" || !text || text.type !== "text") {
      return NextResponse.json({ error: "The estimate came back incomplete. Try again." }, { status: 502 });
    }
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(text.text);
    } catch {
      return NextResponse.json({ error: "The estimate came back garbled. Try again." }, { status: 502 });
    }
    if (raw.is_food === false) {
      return NextResponse.json({ error: "No food spotted in that photo." }, { status: 422 });
    }

    const items = Array.isArray(raw.items) ? (raw.items as Record<string, unknown>[]) : [];
    const scan: FoodScan = {
      label: String(raw.label ?? "Meal").trim().slice(0, 60) || "Meal",
      calories: clamp(raw.calories, 5000),
      protein_g: clamp(raw.protein_g, 300),
      carbs_g: clamp(raw.carbs_g, 1000),
      fat_g: clamp(raw.fat_g, 500),
      confidence: raw.confidence === "high" || raw.confidence === "low" ? raw.confidence : "medium",
      notes: String(raw.notes ?? "").slice(0, 240),
      items: items.slice(0, 12).map((i) => ({
        name: String(i.name ?? "").slice(0, 60),
        portion: String(i.portion ?? "").slice(0, 40),
        calories: clamp(i.calories, 5000),
        protein_g: clamp(i.protein_g, 300),
        carbs_g: clamp(i.carbs_g, 1000),
        fat_g: clamp(i.fat_g, 500),
      })),
    };
    return NextResponse.json(scan);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "The AI key in Vercel is wrong or was revoked." }, { status: 503 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "The AI is busy. Try again in a minute." }, { status: 429 });
    }
    if (e instanceof Anthropic.BadRequestError && /credit/i.test(e.message)) {
      return NextResponse.json({ error: "The AI account is out of credits." }, { status: 503 });
    }
    if (e instanceof Anthropic.APIConnectionError) {
      return NextResponse.json({ error: "Couldn't reach the AI. Try again." }, { status: 502 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error("food-scan", e.status, e.message);
      return NextResponse.json({ error: "The scan failed. Try again." }, { status: 502 });
    }
    throw e;
  }
}
