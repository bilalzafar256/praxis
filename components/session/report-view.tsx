"use client";

import { motion } from "framer-motion";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Markdown } from "@/components/ui/markdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ReportAnswer, SessionReport } from "@/lib/sessions/types";

function scoreColor(score: number): string {
  if (score >= 75) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

function ScoreRing({ score }: { score: number }) {
  return (
    <div className="flex flex-col items-center">
      <motion.span
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className={`font-[family-name:var(--font-display)] text-5xl font-bold ${scoreColor(score)}`}
      >
        {score}
      </motion.span>
      <span className="text-xs text-[var(--muted-foreground)]">out of 100</span>
    </div>
  );
}

function AnswerCard({ answer, index }: { answer: ReportAnswer; index: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline">Q{index + 1}</Badge>
              <Badge variant="brand">{answer.topic}</Badge>
              <Badge>{answer.questionType}</Badge>
            </div>
            <p className="text-sm font-medium">{answer.question}</p>
          </div>
          <span className={`text-2xl font-bold ${scoreColor(answer.score)}`}>
            {answer.score}
          </span>
        </div>

        <div className="rounded-md bg-[var(--muted)] p-3 text-sm">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
            Your answer
          </p>
          <p className="whitespace-pre-wrap leading-relaxed">{answer.answer}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {answer.evaluation.criteria.map((c) => (
            <div key={c.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{c.label}</span>
                <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                  {c.score}/5
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--muted)]">
                <div
                  className="h-full rounded-full bg-[var(--primary)]"
                  style={{ width: `${(c.score / 5) * 100}%` }}
                />
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">{c.comment}</p>
            </div>
          ))}
        </div>

        {answer.evaluation.strengths.length > 0 ? (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              Strengths
            </p>
            <ul className="list-disc pl-5 text-sm">
              {answer.evaluation.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {answer.evaluation.gaps.length > 0 ? (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
              Gaps
            </p>
            <ul className="list-disc pl-5 text-sm">
              {answer.evaluation.gaps.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-[var(--primary)]">
            Model answer
          </summary>
          <div className="mt-2 rounded-md border border-[var(--border)] p-3">
            <Markdown>{answer.evaluation.modelAnswer}</Markdown>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

export function ReportView({
  report,
  topic,
}: {
  report: SessionReport;
  topic: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-6 pt-6">
          <div>
            <p className="text-sm text-[var(--muted-foreground)]">Session report</p>
            <h1 className="text-2xl font-bold tracking-tight">{topic}</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              {report.answers.length} answers evaluated
            </p>
          </div>
          <ScoreRing score={report.overallScore} />
        </CardContent>
      </Card>

      <Tabs defaultValue="answers">
        <TabsList>
          <TabsTrigger value="answers">Per-answer feedback</TabsTrigger>
          <TabsTrigger value="topics">Topic breakdown</TabsTrigger>
          {report.gapAnalysis ? (
            <TabsTrigger value="gaps">Study list</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="answers" className="flex flex-col gap-4">
          {report.answers.map((a, i) => (
            <AnswerCard key={a.answerTurnId} answer={a} index={i} />
          ))}
        </TabsContent>

        <TabsContent value="topics">
          <Card>
            <CardContent className="flex flex-col gap-4 pt-6">
              {report.topicBreakdown.map((t) => (
                <div key={t.topic} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium capitalize">{t.topic}</span>
                    <span className={`tabular-nums ${scoreColor(t.averageScore)}`}>
                      {t.averageScore} · {t.count}{" "}
                      {t.count === 1 ? "answer" : "answers"}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--muted)]">
                    <motion.div
                      className="h-full rounded-full bg-[var(--primary)]"
                      initial={{ width: 0 }}
                      animate={{ width: `${t.averageScore}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {report.gapAnalysis ? (
          <TabsContent value="gaps">
            <Card>
              <CardContent className="flex flex-col gap-4 pt-6">
                <p className="text-sm text-[var(--muted-foreground)]">
                  {report.gapAnalysis.summary}
                </p>
                <ol className="flex flex-col gap-3">
                  {report.gapAnalysis.studyItems.map((item, i) => (
                    <li
                      key={i}
                      className="flex gap-3 rounded-md border border-[var(--border)] p-3"
                    >
                      <span className="font-[family-name:var(--font-display)] text-lg font-bold text-[var(--muted-foreground)]">
                        {i + 1}
                      </span>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{item.title}</span>
                          <Badge
                            variant={
                              item.priority === "high" ? "brand" : "outline"
                            }
                          >
                            {item.priority}
                          </Badge>
                        </div>
                        <p className="text-sm text-[var(--muted-foreground)]">
                          {item.why}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
