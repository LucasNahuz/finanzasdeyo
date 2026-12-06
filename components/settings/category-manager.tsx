"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { toast } from "sonner";
import { CATEGORY_COLORS, CATEGORY_ICONS, CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveCategory, setCategoryArchived } from "@/lib/actions/settings";
import type { Category, CategoryKind } from "@/lib/types";
import { cn } from "@/lib/utils";

type Draft = { id: string | null; name: string; icon: string; color: string; kind: CategoryKind };

const SWATCHES: Record<string, string> = {
  slate: "bg-slate-500", red: "bg-red-500", orange: "bg-orange-500", amber: "bg-amber-500",
  yellow: "bg-yellow-500", lime: "bg-lime-500", green: "bg-green-500", emerald: "bg-emerald-500",
  teal: "bg-teal-500", cyan: "bg-cyan-500", sky: "bg-sky-500", blue: "bg-blue-500",
  indigo: "bg-indigo-500", violet: "bg-violet-500", purple: "bg-purple-500",
  fuchsia: "bg-fuchsia-500", pink: "bg-pink-500", rose: "bg-rose-500",
};

export function CategoryManager({ categories }: { categories: Category[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function edit(next: Draft) {
    setDraft(next);
    setError(null);
    setOpen(true);
  }

  function save() {
    if (!draft) return;
    startTransition(async () => {
      const result = await saveCategory(draft.id, draft);
      if (result.ok) {
        setOpen(false);
        toast.success(draft.id ? "Categoría actualizada" : "Categoría creada");
      } else {
        setError(result.error);
      }
    });
  }

  function toggleArchived(category: Category) {
    startTransition(async () => {
      const result = await setCategoryArchived(category.id, !category.archived);
      if (result.ok) {
        setOpen(false);
        toast(category.archived ? "Categoría restaurada" : "Categoría archivada");
      } else {
        toast.error(result.error);
      }
    });
  }

  const editingCategory = draft?.id ? categories.find((c) => c.id === draft.id) : undefined;

  return (
    <div className="flex flex-col gap-6">
      {(["expense", "income"] as const).map((kind) => {
        const list = categories.filter((c) => c.kind === kind);
        return (
          <section key={kind}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-medium">{kind === "expense" ? "Gastos" : "Ingresos"}</h2>
              <Button
                variant="outline"
                className="h-9"
                onClick={() =>
                  edit({ id: null, name: "", icon: "circle-ellipsis", color: "slate", kind })
                }
              >
                <Plus aria-hidden />
                Nueva
              </Button>
            </div>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {list.map((category) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => edit({ ...category })}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-muted",
                      category.archived && "opacity-50",
                    )}
                  >
                    <CategoryIcon icon={category.icon} color={category.color} />
                    <span className="flex-1 truncate font-medium">{category.name}</span>
                    {category.archived ? (
                      <span className="text-sm text-muted-foreground">Archivada</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-xl data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-1rem)]">
          {draft ? (
            <form
              className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <DrawerTitle>{draft.id ? "Editar categoría" : "Nueva categoría"}</DrawerTitle>
              <div className="flex items-center gap-3">
                <CategoryIcon icon={draft.icon} color={draft.color} className="size-12" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="category-name">Nombre</Label>
                  <Input
                    id="category-name"
                    value={draft.name}
                    maxLength={40}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    className="h-11 text-base"
                  />
                </div>
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">Color</legend>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(CATEGORY_COLORS).map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={color}
                      aria-pressed={draft.color === color}
                      onClick={() => setDraft({ ...draft, color })}
                      className={cn(
                        "size-8 rounded-full",
                        SWATCHES[color],
                        draft.color === color && "ring-2 ring-primary ring-offset-2 ring-offset-popover",
                      )}
                    />
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">Ícono</legend>
                <div className="grid grid-cols-8 gap-1">
                  {Object.entries(CATEGORY_ICONS).map(([name, Icon]) => (
                    <button
                      key={name}
                      type="button"
                      aria-label={name}
                      aria-pressed={draft.icon === name}
                      onClick={() => setDraft({ ...draft, icon: name })}
                      className={cn(
                        "flex aspect-square items-center justify-center rounded-lg",
                        draft.icon === name ? "bg-primary text-primary-foreground" : "active:bg-muted",
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </button>
                  ))}
                </div>
              </fieldset>

              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <div className="flex gap-2">
                {editingCategory ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12"
                    disabled={pending}
                    onClick={() => toggleArchived(editingCategory)}
                  >
                    {editingCategory.archived ? (
                      <ArchiveRestore aria-hidden />
                    ) : (
                      <Archive aria-hidden />
                    )}
                    {editingCategory.archived ? "Restaurar" : "Archivar"}
                  </Button>
                ) : null}
                <Button type="submit" className="h-12 flex-1 text-base" disabled={pending}>
                  Guardar
                </Button>
              </div>
            </form>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
