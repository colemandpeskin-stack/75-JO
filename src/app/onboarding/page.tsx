import type { Metadata } from "next";
import { Suspense } from "react";
import { AppProvider } from "@/components/app/app-provider";
import { Onboarding } from "@/components/app/onboarding";

export const metadata: Metadata = { title: "Get set up" };

export default function OnboardingPage() {
  return (
    <AppProvider requireOnboarded={false}>
      <Suspense>
        <Onboarding />
      </Suspense>
    </AppProvider>
  );
}
