import { cn } from "@/lib/utils";
import { daisType } from "./styles";

/** Shown on portal pages when a CD/ACD account has no committee yet. */
export function NotSeated() {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 py-16">
      <h1 className={cn(daisType.headlineLg, "text-(--dais-primary)")}>
        You are not seated on a committee yet
      </h1>
      <p className={cn(daisType.bodyMd, "max-w-xl text-(--dais-on-surface-variant)")}>
        Your dais account has no committee assigned, so there is no floor to run. Ask the
        Secretariat to seat you on your committee, then refresh this page.
      </p>
    </div>
  );
}
