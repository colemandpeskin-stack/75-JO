import type { Metadata } from "next";
import { ChirpView } from "@/components/chirps/chirp-view";

export const metadata: Metadata = {
  title: "Chirp the squad",
  description: "They're doing 75 days, no days off. Make sure they don't quit.",
};

export default async function ChirpPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ChirpView code={code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)} />;
}
