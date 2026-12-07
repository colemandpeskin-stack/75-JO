import type { Metadata } from "next";
import { SquadView } from "@/components/app/squad-view";

export const metadata: Metadata = { title: "Squad" };

export default function SquadPage() {
  return <SquadView />;
}
