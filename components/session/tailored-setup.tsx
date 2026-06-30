"use client";

import { motion } from "framer-motion";
import { CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { saveCvSkills, saveJdFields } from "@/lib/extraction/actions";
import { startSession } from "@/lib/sessions/actions";
import { cn } from "@/lib/utils";

const PRESETS = [
  { label: "Quick", count: 5 },
  { label: "Standard", count: 10 },
  { label: "Deep", count: 20 },
] as const;

interface CvState {
  id: string;
  filename: string;
  name: string | null;
  skills: string[];
  projects: { name: string; technologies: string[] }[];
}
interface JdState {
  id: string;
  title: string | null;
  seniority: string;
  stack: string[];
  requiredSkills: string[];
}

function toList(s: string): string[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function TailoredSetup() {
  const [cv, setCv] = React.useState<CvState | null>(null);
  const [jd, setJd] = React.useState<JdState | null>(null);
  const [cvBusy, setCvBusy] = React.useState(false);
  const [jdBusy, setJdBusy] = React.useState(false);
  const [cvError, setCvError] = React.useState<string | null>(null);
  const [jdError, setJdError] = React.useState<string | null>(null);

  // editable fields
  const [skillsText, setSkillsText] = React.useState("");
  const [stackText, setStackText] = React.useState("");
  const [reqText, setReqText] = React.useState("");
  const [seniority, setSeniority] = React.useState("unknown");

  const [jdMode, setJdMode] = React.useState<"paste" | "url">("paste");
  const [jdText, setJdText] = React.useState("");
  const [jdUrl, setJdUrl] = React.useState("");

  const [topic, setTopic] = React.useState("");
  const [count, setCount] = React.useState(10);
  const [startError, setStartError] = React.useState<string | null>(null);
  const [starting, startTransition] = React.useTransition();

  async function onCvFile(file: File) {
    setCvError(null);
    setCvBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/cv", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setCvError(data.error ?? "Upload failed.");
        return;
      }
      const s = data.cv.structuredJson ?? {};
      setCv({
        id: data.cv.id,
        filename: data.cv.filename,
        name: s.name ?? null,
        skills: s.skills ?? [],
        projects: s.projects ?? [],
      });
      setSkillsText((s.skills ?? []).join(", "));
    } catch {
      setCvError("Upload failed. Try again.");
    } finally {
      setCvBusy(false);
    }
  }

  async function onJdSubmit() {
    setJdError(null);
    setJdBusy(true);
    try {
      const body = jdMode === "url" ? { url: jdUrl } : { rawText: jdText };
      const res = await fetch("/api/jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setJdError(data.error ?? "Couldn't analyse that.");
        return;
      }
      const s = data.jd.structuredJson ?? {};
      setJd({
        id: data.jd.id,
        title: s.title ?? null,
        seniority: s.seniority ?? "unknown",
        stack: s.stack ?? [],
        requiredSkills: s.requiredSkills ?? [],
      });
      setStackText((s.stack ?? []).join(", "));
      setReqText((s.requiredSkills ?? []).join(", "));
      setSeniority(s.seniority ?? "unknown");
    } catch {
      setJdError("Something went wrong. Try again.");
    } finally {
      setJdBusy(false);
    }
  }

  async function persistEdits() {
    if (cv) await saveCvSkills(cv.id, toList(skillsText));
    if (jd) {
      await saveJdFields(jd.id, {
        stack: toList(stackText),
        requiredSkills: toList(reqText),
        seniority: seniority as "junior" | "mid" | "senior" | "unknown",
      });
    }
  }

  function onStart() {
    setStartError(null);
    startTransition(async () => {
      await persistEdits();
      const result = await startSession({
        topicString: topic.trim() || jd?.title || "Tailored interview",
        targetQuestionCount: count,
        cvId: cv?.id,
        jdId: jd?.id,
      });
      if (result?.error) setStartError(result.error);
    });
  }

  const canStart = Boolean(cv || jd);

  return (
    <div className="flex flex-col gap-6">
      {/* CV */}
      <Card>
        <CardHeader>
          <CardTitle>Your CV</CardTitle>
          <CardDescription>
            Upload a PDF or DOCX. We extract your skills and projects to tailor
            the questions.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!cv ? (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-md border border-dashed border-[var(--border)] p-6 text-center hover:bg-[var(--muted)]">
              {cvBusy ? (
                <Loader2 className="size-6 animate-spin text-[var(--primary)]" />
              ) : (
                <Upload className="size-6 text-[var(--muted-foreground)]" />
              )}
              <span className="text-sm font-medium">
                {cvBusy ? "Reading & extracting…" : "Upload CV"}
              </span>
              <span className="text-xs text-[var(--muted-foreground)]">
                PDF, DOCX, or TXT · max 8 MB
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                disabled={cvBusy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onCvFile(f);
                }}
              />
            </label>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-3"
            >
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="size-4 text-emerald-500" />
                <FileText className="size-4" />
                <span className="font-medium">{cv.filename}</span>
                {cv.name ? (
                  <span className="text-[var(--muted-foreground)]">
                    · {cv.name}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="skills">Skills (edit to correct)</Label>
                <Input
                  id="skills"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="React, TypeScript, Node.js, …"
                />
              </div>
              {cv.projects.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <Label>Projects detected</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {cv.projects.map((p) => (
                      <Badge key={p.name} variant="outline">
                        {p.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
            </motion.div>
          )}
          {cvError ? (
            <p className="text-sm text-[var(--destructive)]">{cvError}</p>
          ) : null}
        </CardContent>
      </Card>

      {/* JD */}
      <Card>
        <CardHeader>
          <CardTitle>Target job description</CardTitle>
          <CardDescription>
            Paste the JD or give a URL. We extract the stack and seniority to
            weight the session.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!jd ? (
            <>
              <div className="flex gap-1 self-start rounded-md border border-[var(--border)] bg-[var(--muted)] p-1 text-sm">
                {(["paste", "url"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setJdMode(m)}
                    className={cn(
                      "rounded px-3 py-1 capitalize",
                      jdMode === m
                        ? "bg-[var(--card)] shadow-sm"
                        : "text-[var(--muted-foreground)]",
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
              {jdMode === "paste" ? (
                <Textarea
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste the job description…"
                  className="min-h-32"
                />
              ) : (
                <Input
                  value={jdUrl}
                  onChange={(e) => setJdUrl(e.target.value)}
                  placeholder="https://company.com/careers/role"
                />
              )}
              <Button
                onClick={onJdSubmit}
                disabled={
                  jdBusy ||
                  (jdMode === "paste" ? jdText.trim().length < 40 : !jdUrl)
                }
                variant="outline"
                className="self-start"
              >
                {jdBusy ? <Loader2 className="animate-spin" /> : null}
                {jdBusy ? "Analysing…" : "Analyse job description"}
              </Button>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-3"
            >
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="size-4 text-emerald-500" />
                <span className="font-medium">{jd.title ?? "Job description"}</span>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="seniority">Seniority</Label>
                <select
                  id="seniority"
                  value={seniority}
                  onChange={(e) => setSeniority(e.target.value)}
                  className="h-10 rounded-md border border-[var(--input)] bg-transparent px-3 text-sm"
                >
                  {["junior", "mid", "senior", "unknown"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="stack">Stack (edit to reweight)</Label>
                <Input
                  id="stack"
                  value={stackText}
                  onChange={(e) => setStackText(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="req">Required skills</Label>
                <Input
                  id="req"
                  value={reqText}
                  onChange={(e) => setReqText(e.target.value)}
                />
              </div>
            </motion.div>
          )}
          {jdError ? (
            <p className="text-sm text-[var(--destructive)]">{jdError}</p>
          ) : null}
        </CardContent>
      </Card>

      {/* Launch */}
      <Card>
        <CardHeader>
          <CardTitle>Run the session</CardTitle>
          <CardDescription>
            {canStart
              ? "Questions will be tailored to your CV and the role."
              : "Add a CV or a job description above to tailor your session."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="topic">Focus (optional)</Label>
            <Input
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={jd?.title ?? "e.g. Senior Frontend"}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setCount(p.count)}
                className={cn(
                  "rounded-md border px-3 py-2 text-left text-sm transition-colors",
                  count === p.count
                    ? "border-[var(--primary)] bg-[var(--primary)]/8"
                    : "border-[var(--border)] hover:bg-[var(--muted)]",
                )}
              >
                <span className="font-medium">{p.label}</span>
                <span className="block text-xs text-[var(--muted-foreground)]">
                  {p.count} questions
                </span>
              </button>
            ))}
          </div>
          {startError ? (
            <p className="text-sm text-[var(--destructive)]">{startError}</p>
          ) : null}
          <Button onClick={onStart} disabled={!canStart || starting} className="self-start">
            {starting ? <Loader2 className="animate-spin" /> : null}
            {starting ? "Building your session…" : "Start tailored session"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
