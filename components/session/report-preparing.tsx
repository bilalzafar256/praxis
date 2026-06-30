"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { retryEvaluation } from "@/lib/sessions/actions";

/** Polls the session status while the async evaluation runs, then refreshes. */
export function ReportPreparing({
  sessionId,
  topic,
}: {
  sessionId: string;
  topic: string;
}) {
  const router = useRouter();
  const [slow, setSlow] = React.useState(false);
  const [retrying, startRetry] = React.useTransition();

  React.useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/session/${sessionId}/status`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (active && data.ready) {
          router.refresh();
        }
      } catch {
        // transient — keep polling
      }
    };
    const interval = setInterval(tick, 2500);
    void tick();
    // Surface a retry affordance if evaluation is taking unusually long.
    const slowTimer = setTimeout(() => active && setSlow(true), 90000);
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(slowTimer);
    };
  }, [sessionId, router]);

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
        >
          <Loader2 className="size-8 text-[var(--primary)]" />
        </motion.div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Preparing your report
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Evaluating each answer for &ldquo;{topic}&rdquo; against its rubric.
            This usually takes under a minute.
          </p>
        </div>
        {slow ? (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-[var(--muted-foreground)]">
              This is taking longer than expected.
            </p>
            <Button
              variant="outline"
              disabled={retrying}
              onClick={() =>
                startRetry(async () => {
                  await retryEvaluation(sessionId);
                  router.refresh();
                })
              }
            >
              {retrying ? "Retrying…" : "Retry evaluation"}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
