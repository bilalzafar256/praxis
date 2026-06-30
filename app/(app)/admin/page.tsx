import { notFound, redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getAdminStats } from "@/lib/db/repositories/admin";

function usd(n: number): string {
  return `$${n.toFixed(n < 1 ? 4 : 2)}`;
}

export default async function AdminPage() {
  const auth = await getSession();
  if (!auth.userId) redirect("/login");
  // Gated on the role flag — non-admins get a 404, not a hint it exists.
  if (auth.role !== "admin") notFound();

  const stats = await getAdminStats();
  const maxDayCost = Math.max(
    0.0001,
    ...stats.llm.costByDay.map((d) => d.costUsd),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Admin</h1>
        <p className="mt-1 text-[var(--muted-foreground)]">
          Aggregate product and cost metrics.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "LLM spend", value: usd(stats.llm.totalCostUsd) },
          { label: "LLM calls", value: String(stats.llm.totalCalls) },
          { label: "Sessions", value: String(stats.sessions.total) },
          { label: "Completed", value: String(stats.sessions.completed) },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-6">
              <p className="text-sm text-[var(--muted-foreground)]">{s.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>LLM cost — last 14 days</CardTitle>
          <CardDescription>Daily spend across all calls.</CardDescription>
        </CardHeader>
        <CardContent>
          {stats.llm.costByDay.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No data yet.</p>
          ) : (
            <div className="flex h-40 items-end gap-1">
              {stats.llm.costByDay.map((d) => (
                <div
                  key={d.day}
                  className="flex flex-1 flex-col items-center gap-1"
                  title={`${d.day}: ${usd(d.costUsd)}`}
                >
                  <div
                    className="w-full rounded-t bg-[var(--primary)]"
                    style={{ height: `${(d.costUsd / maxDayCost) * 100}%` }}
                  />
                  <span className="text-[10px] text-[var(--muted-foreground)]">
                    {d.day.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cost by purpose</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {stats.llm.byPurpose.map((p) => (
              <div
                key={p.purpose}
                className="flex items-center justify-between text-sm"
              >
                <span className="font-medium">{p.purpose}</span>
                <span className="flex items-center gap-3 tabular-nums text-[var(--muted-foreground)]">
                  <span>{p.calls} calls</span>
                  <span>{p.avgLatencyMs}ms</span>
                  <span className="font-semibold text-[var(--foreground)]">
                    {usd(p.costUsd)}
                  </span>
                </span>
              </div>
            ))}
            {stats.llm.byPurpose.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">No calls yet.</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Domain events</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {stats.eventCounts.map((e) => (
              <div
                key={e.name}
                className="flex items-center justify-between text-sm"
              >
                <span className="font-medium">{e.name}</span>
                <Badge variant="outline">{e.count}</Badge>
              </div>
            ))}
            {stats.eventCounts.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">No events yet.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cost by model</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {stats.llm.byModel.map((m) => (
            <div
              key={m.model}
              className="flex items-center justify-between text-sm"
            >
              <span className="font-mono text-xs">{m.model}</span>
              <span className="tabular-nums">
                {m.calls} · {usd(m.costUsd)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
