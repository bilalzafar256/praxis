"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startSession } from "@/lib/sessions/actions";
import { cn } from "@/lib/utils";

const PRESETS = [
  { label: "Quick", count: 5, hint: "~10 min" },
  { label: "Standard", count: 10, hint: "~20 min" },
  { label: "Deep", count: 20, hint: "~40 min" },
] as const;

export function StartSessionCard() {
  const [topic, setTopic] = React.useState("");
  const [count, setCount] = React.useState<number>(10);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function onStart() {
    setError(null);
    startTransition(async () => {
      const result = await startSession({
        topicString: topic,
        targetQuestionCount: count,
      });
      // On success the action redirects; only a failure returns here.
      if (result?.error) setError(result.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Start a practice session</CardTitle>
        <CardDescription>
          Type a topic — e.g. &ldquo;Senior React&rdquo; or &ldquo;Node.js
          backend, mid-level&rdquo;.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="topic">Topic</Label>
          <Input
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Senior React"
            onKeyDown={(e) => {
              if (e.key === "Enter" && topic.trim().length >= 2) onStart();
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label>Length</Label>
          <div className="grid grid-cols-3 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setCount(p.count)}
                className={cn(
                  "flex flex-col items-start rounded-md border px-3 py-2 text-left transition-colors",
                  count === p.count
                    ? "border-[var(--primary)] bg-[var(--primary)]/8"
                    : "border-[var(--border)] hover:bg-[var(--muted)]",
                )}
              >
                <span className="text-sm font-medium">{p.label}</span>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {p.count} questions · {p.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            role="alert"
            className="text-sm text-[var(--destructive)]"
          >
            {error}
          </motion.p>
        ) : null}

        <Button
          onClick={onStart}
          disabled={pending || topic.trim().length < 2}
          className="self-start"
        >
          {pending ? <Loader2 className="animate-spin" /> : null}
          {pending ? "Building your session…" : "Start session"}
        </Button>
      </CardContent>
    </Card>
  );
}
