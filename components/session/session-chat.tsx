"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Sparkles } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { Textarea } from "@/components/ui/textarea";
import { finishSession, submitAnswer } from "@/lib/sessions/actions";
import { cn } from "@/lib/utils";

export interface ChatMessage {
  id: string;
  role: "question" | "answer";
  content: string;
  isFollowUp?: boolean;
}

export interface CurrentQuestion {
  turnId: string;
  sequence: number;
  prompt: string;
  label: string;
  isFollowUp: boolean;
}

function Bubble({ message }: { message: ChatMessage }) {
  const isQuestion = message.role === "question";
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={cn("flex", isQuestion ? "justify-start" : "justify-end")}
    >
      <div
        className={cn(
          "max-w-[85%] rounded-lg px-4 py-3",
          isQuestion
            ? message.isFollowUp
              ? "rounded-tl-sm border border-[var(--primary)]/40 bg-[var(--primary)]/8"
              : "rounded-tl-sm bg-[var(--card)] border border-[var(--border)]"
            : "rounded-tr-sm bg-[var(--primary)] text-[var(--primary-foreground)]",
        )}
      >
        {isQuestion ? (
          <>
            {message.isFollowUp ? (
              <span className="mb-1 inline-block text-xs font-medium uppercase tracking-wide text-[var(--primary)]">
                ↳ Follow-up
              </span>
            ) : null}
            <Markdown>{message.content}</Markdown>
          </>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {message.content}
          </p>
        )}
      </div>
    </motion.div>
  );
}

export function SessionChat({
  sessionId,
  messages,
  current,
  total,
  answered,
}: {
  sessionId: string;
  messages: ChatMessage[];
  current: CurrentQuestion | null;
  total: number;
  answered: number;
}) {
  const [answer, setAnswer] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, startSubmit] = React.useTransition();
  const [finishing, startFinish] = React.useTransition();
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, current?.turnId]);

  function onSubmit() {
    if (answer.trim().length === 0 || !current) return;
    setError(null);
    const content = answer;
    startSubmit(async () => {
      const result = await submitAnswer({
        sessionId,
        questionTurnId: current.turnId,
        questionSequence: current.sequence,
        content,
      });
      if (result?.error) {
        setError(result.error);
      } else {
        setAnswer(""); // revalidation re-renders with the next question
      }
    });
  }

  function onFinish() {
    setError(null);
    startFinish(async () => {
      const result = await finishSession(sessionId);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--muted)]">
          <motion.div
            className="h-full rounded-full bg-[var(--primary)]"
            initial={false}
            animate={{ width: `${total === 0 ? 0 : (answered / total) * 100}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
        <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
          {answered}/{total}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}
        </AnimatePresence>

        {current ? (
          <Bubble
            key={current.turnId}
            message={{
              id: current.turnId,
              role: "question",
              isFollowUp: current.isFollowUp,
              content: current.isFollowUp
                ? current.prompt
                : `**${current.label}**\n\n${current.prompt}`,
            }}
          />
        ) : null}
        <div ref={endRef} />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[var(--destructive)]">
          {error}
        </p>
      ) : null}

      {current ? (
        <div className="flex flex-col gap-2">
          <Textarea
            key={current.turnId}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Type your answer… (Cmd/Ctrl+Enter to submit)"
            autoFocus
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") onSubmit();
            }}
          />
          <Button
            onClick={onSubmit}
            disabled={submitting || answer.trim().length === 0}
            className="self-end"
          >
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {submitting ? "Checking your answer…" : "Submit answer"}
          </Button>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-[var(--border)] p-6 text-center"
        >
          <Sparkles className="size-6 text-[var(--primary)]" />
          <div>
            <p className="font-medium">All questions answered</p>
            <p className="text-sm text-[var(--muted-foreground)]">
              Generate your per-answer feedback and overall score.
            </p>
          </div>
          <Button onClick={onFinish} disabled={finishing}>
            {finishing ? <Loader2 className="animate-spin" /> : null}
            {finishing ? "Evaluating…" : "Finish & get feedback"}
          </Button>
        </motion.div>
      )}
    </div>
  );
}
