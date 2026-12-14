"use client";

import { useState, useTransition } from "react";
import { setUsageAdaptationAction } from "@/modules/profile/learning-actions";

export function UsageToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <label className="mt-6 flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="h-5 w-5 accent-[#5f6257]" checked={on} disabled={pending}
        onChange={(e) => { setOn(e.target.checked); start(() => setUsageAdaptationAction(e.target.checked)); }} />
      <span>Adapter mes suggestions à cet usage</span>
    </label>
  );
}
