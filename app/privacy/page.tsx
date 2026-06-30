import Link from "next/link";

export const metadata = { title: "Privacy — Praxis" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Link
        href="/login"
        className="text-sm text-[var(--muted-foreground)] hover:underline"
      >
        ← Back
      </Link>
      <h1 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
        Privacy notice
      </h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        Praxis is a small, invite-only interview-practice tool. This is the
        whole policy.
      </p>

      <div className="mt-8 flex flex-col gap-6 text-sm leading-relaxed">
        <section>
          <h2 className="mb-1 font-semibold">Who can use it</h2>
          <p>
            There is no public sign-up. Accounts are created manually by the
            operator. If you have an account, someone invited you.
          </p>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">What we store</h2>
          <ul className="list-disc pl-5">
            <li>Your username and a bcrypt hash of your password (never the password itself).</li>
            <li>Any CV you upload — its text and a structured extraction of it.</li>
            <li>Any job description you paste or link — its text and extraction.</li>
            <li>Your practice sessions: the questions, your answers, and the feedback.</li>
            <li>Operational logs of model usage (tokens, cost, latency) for running the service.</li>
          </ul>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">How it&apos;s used</h2>
          <p>
            Solely to run your practice sessions and generate feedback. Your CV,
            JD, and answers are sent to Anthropic&apos;s API to generate
            questions and evaluations. We do not use third-party advertising or
            analytics trackers, and we do not sell or share your data.
          </p>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">Where it lives</h2>
          <p>
            Data is stored in a Postgres database hosted in the EU (Frankfurt)
            and served from EU infrastructure.
          </p>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">Retention</h2>
          <ul className="list-disc pl-5">
            <li>CVs and job descriptions are automatically deleted after 90 days without a related session.</li>
            <li>
              Deleting your account anonymises it immediately and removes your
              personal content; remaining rows are hard-deleted within 30 days.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">Your control</h2>
          <p>
            You can delete your account and all associated data at any time from{" "}
            <span className="font-medium">Settings → Danger zone</span>. To
            access or correct your data, or for any question, contact the
            operator who invited you.
          </p>
        </section>
      </div>
    </main>
  );
}
