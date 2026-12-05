import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/actions/auth";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Más" };

export default function MasPage() {
  return (
    <>
      <PageHeader title="Más" />
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Sesión iniciada como{" "}
          <Suspense fallback="…">
            <UserEmail />
          </Suspense>
        </p>
        <form action={logout}>
          <Button type="submit" variant="outline" className="h-12 w-full text-base">
            <LogOut className="size-4" aria-hidden />
            Cerrar sesión
          </Button>
        </form>
      </div>
    </>
  );
}

async function UserEmail() {
  const user = await requireUser();
  return <span className="font-medium text-foreground">{user.email}</span>;
}
