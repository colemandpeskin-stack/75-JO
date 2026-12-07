import type { Metadata } from "next";
import { MeView } from "@/components/app/me-view";

export const metadata: Metadata = { title: "Me" };

export default function MePage() {
  return <MeView />;
}
