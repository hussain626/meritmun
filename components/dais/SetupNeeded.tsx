import { cn } from "@/lib/utils";
import { daisType } from "./styles";

/** Shown when the dais tables cannot be read, usually before the SQL is run. */
export function SetupNeeded({ message }: { message?: string }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 py-16">
      <h1 className={cn(daisType.headlineLg, "text-(--dais-primary)")}>
        The dais database is not ready
      </h1>
      <p className={cn(daisType.bodyMd, "max-w-xl text-(--dais-on-surface-variant)")}>
        {message ??
          "The roll call could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh."}
      </p>
    </div>
  );
}
