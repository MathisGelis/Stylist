import "server-only";
import { db } from "@/lib/db";
import { runGarmentAnalysis } from "@/modules/garments/analysis";
import { runInspirationAnalysis } from "@/modules/inspirations/service";
import { MAX_ATTEMPTS, type JobHandlers } from "./service";

export const handlers: JobHandlers = {
  garment_analysis: (job) => runGarmentAnalysis(db(), job.payload as { garmentId: string; imageId: string }, { finalAttempt: job.attempts >= MAX_ATTEMPTS }),
  inspiration_analysis: (job) => runInspirationAnalysis(db(), job.payload as { inspirationId: string }, { finalAttempt: job.attempts >= MAX_ATTEMPTS }),
};
