import Link from "next/link";
import { redirect } from "next/navigation";

import { DeleteAccount } from "@/components/account/delete-account";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { findUserById } from "@/lib/db/repositories/users";

export default async function SettingsPage() {
  const auth = await getSession();
  if (!auth.userId) redirect("/login");
  const user = await findUserById(auth.userId);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between">
            <span className="text-[var(--muted-foreground)]">Username</span>
            <span className="font-medium">{auth.username}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--muted-foreground)]">Role</span>
            <span className="font-medium capitalize">{auth.role}</span>
          </div>
          {user ? (
            <div className="flex justify-between">
              <span className="text-[var(--muted-foreground)]">Member since</span>
              <span className="font-medium">
                {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Privacy</CardTitle>
          <CardDescription>
            How your data is handled and retained.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm">
          <Link href="/privacy" className="text-[var(--primary)] underline">
            Read the privacy notice
          </Link>
        </CardContent>
      </Card>

      <Card className="border-[var(--destructive)]/30">
        <CardHeader>
          <CardTitle className="text-[var(--destructive)]">Danger zone</CardTitle>
        </CardHeader>
        <CardContent>
          <DeleteAccount />
        </CardContent>
      </Card>
    </div>
  );
}
