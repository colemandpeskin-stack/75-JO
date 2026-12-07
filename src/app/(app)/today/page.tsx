import { Suspense } from "react";
import type { Metadata } from "next";
import { TodayView } from "@/components/today/today-view";
import { FullPageSpinner } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <TodayView />
    </Suspense>
  );
}
