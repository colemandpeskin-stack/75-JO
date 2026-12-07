import type { Metadata } from "next";
import { JoinView } from "@/components/public/join-view";

export const metadata: Metadata = { title: "Join a squad" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinView code={code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)} />;
}
