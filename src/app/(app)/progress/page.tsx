import { Suspense } from "react";
import type { Metadata } from "next";
import { ProgressView } from "@/components/progress/progress-view";
import { FullPageSpinner } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ProgressView />
    </Suspense>
  );
}
