import { Logout } from "@/components/icons/Logout";
import { signOutDais } from "@/lib/dais/actions";
import type { DaisSession } from "@/lib/dais/auth";
import { DAIS_ROLE_LABELS, isDaisRole } from "@/lib/dais/types";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "./styles";

function roleLabel(session: DaisSession): string {
  if (isDaisRole(session.role)) return DAIS_ROLE_LABELS[session.role];
  return session.role === "admin" ? "Admin · demo" : "Executive Board · view only";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

/** Who is signed in to the dais, and the sign-out button. */
export function DaisAccount({ session }: { session: DaisSession }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-2 rounded-full border border-(--dais-outline-variant) bg-(--dais-card) py-1 pr-4 pl-1">
        <span
          aria-hidden="true"
          className={cn(
            daisType.labelSm,
            "grid size-8 place-items-center rounded-full bg-(--dais-primary) text-(--dais-on-primary)",
          )}
        >
          {initials(session.user.fullName)}
        </span>
        <span className="flex flex-col leading-tight">
          <span className={cn(daisType.labelLg, "max-w-40 truncate text-(--dais-on-surface)")}>
            {session.user.fullName}
          </span>
          <span className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}>
            {roleLabel(session)}
          </span>
        </span>
      </div>

      <form action={signOutDais}>
        <button
          type="submit"
          className={cn(
            daisFocus,
            "grid size-10 place-items-center rounded-full border border-(--dais-outline-variant) bg-(--dais-card) text-(--dais-on-surface)",
            "transition-colors duration-150 ease-out hover:bg-(--dais-card-hover)",
          )}
        >
          <span className="sr-only">Sign out</span>
          <Logout className="size-[18px]" />
        </button>
      </form>
    </div>
  );
}
