import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AccountSecurity } from "@/components/AccountSecurity";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <AccountSecurity
      name={session.name}
      twoFactorEnabled={session.twoFactorEnabled}
      backHref={session.role === "SUPER_ADMIN" ? "/admin" : "/dashboard"}
    />
  );
}
