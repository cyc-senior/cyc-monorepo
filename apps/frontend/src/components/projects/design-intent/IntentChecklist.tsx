"use client";

import { Alert02Icon, MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeIcon } from "@/components/ui/huge-icon";

export interface ChecklistItem {
  /** Shown when the item is filled in. */
  done: string | null;
  /** Shown while it is missing. */
  missing: string;
}

/** "What AI knows so far": which parts of the design intent are filled in. */
export function IntentChecklist({ items }: { items: ChecklistItem[] }) {
  return (
    <div className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
      <h3 className="font-heading text-xl font-medium text-foreground">
        What AI knows so far
      </h3>

      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.missing} className="flex items-center gap-2.5 py-2">
            {item.done ? (
              <>
                <HugeIcon icon={Tick02Icon} size={20} className="shrink-0 text-[#497d00]" />
                <span className="text-sm font-medium text-foreground">{item.done}</span>
              </>
            ) : (
              <>
                <HugeIcon icon={MinusSignIcon} size={20} className="shrink-0 text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">{item.missing}</span>
              </>
            )}
          </li>
        ))}
      </ul>

      {items.some((item) => !item.done) && (
        <div className="flex items-start gap-2 rounded-[10px] border border-[#ffedd5] bg-[#ffedd5] p-2.5">
          <HugeIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0 text-[#c2410c]" />
          <div className="space-y-0.5 text-xs text-[#c2410c]">
            <p className="text-sm font-medium">Missing items make A/B less on-brand.</p>
            <p className="font-normal opacity-90">You can add missing details later.</p>
          </div>
        </div>
      )}
    </div>
  );
}
