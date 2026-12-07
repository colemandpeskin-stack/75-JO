import type { Metadata } from "next";
import { SquadSettings } from "@/components/app/squad-settings";

export const metadata: Metadata = { title: "Squad settings" };

export default function SquadSettingsPage() {
  return <SquadSettings />;
}
