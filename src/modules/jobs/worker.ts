import "server-only";
import { db } from "@/lib/db";
import { recoverStuckJobs, runNextJob } from "./service";
import { handlers } from "./handlers";

const POLL_MS = 2000;
const g = globalThis as unknown as { __jobWorker?: { timer: NodeJS.Timeout; busy: boolean } };

/** Un seul worker par processus, un job à la fois (mémoire et Ollama ne gagnent rien au parallélisme). */
export function startWorker(): void {
  if (g.__jobWorker) return;
  const state = { timer: undefined as unknown as NodeJS.Timeout, busy: false };
  g.__jobWorker = state;

  void recoverStuckJobs(db()).catch((e) => console.error("[jobs] reprise impossible", e));

  state.timer = setInterval(async () => {
    if (state.busy) return;
    state.busy = true;
    try {
      while (await runNextJob(db(), handlers)) {
        /* vide la file */
      }
    } catch (e) {
      console.error("[jobs] erreur worker", e);
    } finally {
      state.busy = false;
    }
  }, POLL_MS);
  state.timer.unref?.();
}
