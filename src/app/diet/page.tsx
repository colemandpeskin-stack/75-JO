import type { Metadata } from "next";
import { PublicPage } from "@/components/public/public-page";
import { DietGuide } from "@/components/public/diet-guide";

export const metadata: Metadata = { title: "Diet guide" };

export default function DietPage() {
  return (
    <PublicPage eyebrow="Modified animal-based" title="Diet guide">
      <p className="mb-4 text-muted">
        Whole foods, high protein, real carbs. Eat from the approved list every day. No fast food, sweets, fried or processed junk, and no cheat meals.
      </p>
      <DietGuide />
      <p className="mt-8 text-xs text-dim">General guidance, not medical or dietary advice. Allergies, conditions or a history of disordered eating? Talk to a professional and adapt.</p>
    </PublicPage>
  );
}
