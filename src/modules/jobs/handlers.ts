import "server-only";
import { db } from "@/lib/db";
import { runGarmentAnalysis } from "@/modules/garments/analysis";
import { MAX_ATTEMPTS, type JobHandlers } from "./service";

export const handlers: JobHandlers = {
  garment_analysis: (job) => runGarmentAnalysis(db(), job.payload as { garmentId: string; imageId: string }, { finalAttempt: job.attempts >= MAX_ATTEMPTS }),
};
