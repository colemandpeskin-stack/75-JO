import type { Metadata } from "next";
import { RecapView } from "@/components/app/recap-view";

export const metadata: Metadata = { title: "Recap" };

export default function RecapPage() {
  return <RecapView />;
}
