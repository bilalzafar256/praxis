"use client";

import { Loader2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount } from "@/lib/account/actions";

export function DeleteAccount() {
  const [confirm, setConfirm] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function onDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteAccount(confirm);
      if (result?.error) setError(result.error);
    });
  }

  if (!open) {
    return (
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Delete my account & data
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-[var(--muted-foreground)]">
        This permanently anonymises your account and deletes your CVs, job
        descriptions, sessions, and answers. Data is hard-deleted within 30 days.
        This can&apos;t be undone.
      </p>
      <div className="flex flex-col gap-1">
        <Label htmlFor="confirm">
          Type <span className="font-mono font-semibold">DELETE</span> to confirm
        </Label>
        <Input
          id="confirm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="DELETE"
          autoComplete="off"
        />
      </div>
      {error ? (
        <p className="text-sm text-[var(--destructive)]">{error}</p>
      ) : null}
      <div className="flex gap-2">
        <Button
          variant="destructive"
          onClick={onDelete}
          disabled={pending || confirm !== "DELETE"}
        >
          {pending ? <Loader2 className="animate-spin" /> : null}
          {pending ? "Deleting…" : "Permanently delete"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
