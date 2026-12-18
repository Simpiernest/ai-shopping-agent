import type { Metadata } from "next";
import { AccountRow, DeleteAccountButton, PlanActions } from "@/components/app/settings-parts";
import { UsageMeter } from "@/components/app/usage-meter";

export const metadata: Metadata = { title: "Settings — Simpi" };

export default function SettingsPage() {
  return (
    <main className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-10 sm:py-14">
        <h1 className="font-display text-3xl font-semibold uppercase tracking-tight">Settings</h1>

        <Section title="Account">
          <AccountRow />
        </Section>

        <Section title="Plan and usage" description="Runs that fail on our side are never counted.">
          <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
            <UsageMeter />
            <PlanActions />
          </div>
        </Section>

        <Section title="Delete account" description="Permanently delete your account and conversations.">
          <DeleteAccountButton />
        </Section>
      </div>
    </main>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/8 bg-surface p-6">
      <h2 className="font-medium">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
