import Link from "next/link";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { HugeIcon } from "@/components/ui/huge-icon";

interface ProjectEmptyStateProps {
  icon: React.ComponentProps<typeof HugeIcon>["icon"];
  title: string;
  description: string;
  action?: { href: string; label: string };
}

/** The dark hero a project tab shows while it has nothing to list. */
export function ProjectEmptyState({
  icon,
  title,
  description,
  action,
}: ProjectEmptyStateProps) {
  return (
    <div className="w-full rounded-[14px] bg-[#15095d] text-white py-16 sm:py-20 px-6 sm:px-12 flex flex-col items-center justify-center text-center shadow-xs">
      <div className="mb-6 flex items-center justify-center">
        <HugeIcon icon={icon} size={40} className="text-white" />
      </div>
      <h2 className="text-2xl sm:text-3xl font-heading font-medium tracking-tight text-white">
        {title}
      </h2>
      <p className="text-base text-slate-200 mt-2 max-w-xl mx-auto leading-relaxed">
        {description}
      </p>
      {action && (
        <Button
          asChild
          className="mt-6 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#9ae600] text-[#35530e] hover:bg-[#8ee000] font-medium text-sm transition-all shadow-xs cursor-pointer"
        >
          <Link href={action.href}>
            <HugeIcon icon={Add01Icon} size={16} />
            <span>{action.label}</span>
          </Link>
        </Button>
      )}
    </div>
  );
}
