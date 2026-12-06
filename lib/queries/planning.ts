import "server-only";
import { cache } from "react";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { loadPlanning, type PlanningData } from "@/lib/server/planning";
import { createClient } from "@/lib/supabase/server";

export const getPlanning = cache(async (): Promise<PlanningData> => {
  return loadPlanning(await createClient(), todayInBuenosAires());
});
