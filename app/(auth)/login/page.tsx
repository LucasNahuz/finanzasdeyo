import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-6 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <h1>
          <Logo height={52} priority />
        </h1>
        <p className="text-sm text-muted-foreground">Entrá con tu email y contraseña.</p>
      </div>
      <LoginForm />
    </main>
  );
}
