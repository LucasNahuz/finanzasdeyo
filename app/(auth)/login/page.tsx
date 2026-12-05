import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-6 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Wallet className="size-7" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Finanzas de yo</h1>
        <p className="text-sm text-muted-foreground">Entrá con tu email y contraseña.</p>
      </div>
      <LoginForm />
    </main>
  );
}
