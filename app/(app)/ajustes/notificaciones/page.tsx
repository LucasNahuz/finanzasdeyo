import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationSettings } from "@/components/notifications/notification-settings";

export const metadata: Metadata = { title: "Notificaciones" };

const REMINDERS = [
  "Vencimientos: 3 días antes y el mismo día (fijos, tarjetas, lo de tu papá y préstamos).",
  "«Mañana cierra tu tarjeta».",
  "Ajuste del alquiler 15 días antes y fin del contrato 60 días antes.",
  "El día de cobro: «¿Cobraste? Mirá tu plan del mes».",
  "Presupuestos que pasaron el 80% o el 100%.",
];

export default function NotificacionesPage() {
  return (
    <>
      <PageHeader title="Notificaciones" backHref="/mas" />
      <div className="flex flex-col gap-6">
        <NotificationSettings />
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Qué te voy a avisar</h2>
          <ul className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
            {REMINDERS.map((text) => (
              <li key={text} className="flex gap-2">
                <span aria-hidden>•</span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1 text-sm text-muted-foreground">
            Llegan una vez por día, cerca de las 9 de la mañana.
          </p>
        </section>
      </div>
    </>
  );
}
