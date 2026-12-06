import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CategoryManager } from "@/components/settings/category-manager";
import { getAppData } from "@/lib/queries/app-data";

export const metadata: Metadata = { title: "Categorías" };

export default function CategoriasPage() {
  return (
    <>
      <PageHeader title="Categorías" backHref="/mas" />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { categories } = await getAppData();
  return <CategoryManager categories={categories} />;
}
