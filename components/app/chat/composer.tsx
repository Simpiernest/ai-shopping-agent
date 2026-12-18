"use client";

import { useState } from "react";
import { ArrowUp, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { UpgradeDialog } from "@/components/app/upgrade-dialog";
import { useAuthedQuery } from "@/lib/convex";
import { formatDate } from "@/lib/utils";

type Props = {
  running: boolean;
  /** Resolves false if the message wasn't sent, so the text is put back. */
  onSend: (text: string) => Promise<boolean>;
  onStop: () => void;
  placeholder?: string;
};

export function Composer({ running, onSend, onStop, placeholder = "What do you want to buy?" }: Props) {
  const [text, setText] = useState("");
  const usage = useAuthedQuery(api.users.me, {});

  if (usage && usage.used >= usage.limit) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-surface p-5 text-center sm:flex-row sm:text-left">
        <p className="flex-1 text-sm text-muted-foreground">
          You’ve used all {usage.limit} runs this month.{" "}
          {usage.plan === "free" ? `Upgrade to keep shopping, or wait until ${formatDate(usage.resetsAt)}.` : `They reset on ${formatDate(usage.resetsAt)}.`}
        </p>
        {usage.plan === "free" && (
          <UpgradeDialog>
            <Button className="gap-2">
              <Sparkles />
              Upgrade to Pro
            </Button>
          </UpgradeDialog>
        )}
      </div>
    );
  }

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || running) return;
    setText("");
    if (!(await onSend(value))) setText(value);
  }

  return (
    <form
      onSubmit={submit}
      className="flex items-end gap-2 rounded-2xl border border-white/10 bg-surface p-2 pl-4 transition-colors focus-within:border-white/25"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) submit(e);
        }}
        rows={1}
        placeholder={running ? "Searching seller listings…" : placeholder}
        aria-label="Message your agent"
        className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
      />
      {running ? (
        <Button type="button" onClick={onStop} size="icon" variant="secondary" className="size-9 rounded-xl" aria-label="Stop the agent">
          <Square className="fill-current" />
        </Button>
      ) : (
        <Button type="submit" size="icon" className="size-9 rounded-xl" disabled={!text.trim()} aria-label="Send">
          <ArrowUp />
        </Button>
      )}
    </form>
  );
}
