import { Clock, ShieldAlert, ShieldCheck } from "lucide-react";
import type { AuthenticityStatus, StudentCandidate } from "@/services/recruiterTalentService";

export function AuthenticityBadge({
  status,
  size = "sm",
}: {
  status: AuthenticityStatus;
  size?: "sm" | "md";
}) {
  const sizeClass =
    size === "md" ? "px-3.5 py-1.5 text-xs gap-1.5" : "px-2.5 py-1 text-[11px] gap-1";

  if (status === "genuine") {
    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold bg-success/15 text-success border border-success/25 ${sizeClass}`}
      >
        <ShieldCheck className={size === "md" ? "w-4 h-4" : "w-3.5 h-3.5"} />
        Genuine
      </span>
    );
  }

  if (status === "not_genuine") {
    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold bg-destructive/15 text-destructive border border-destructive/25 ${sizeClass}`}
      >
        <ShieldAlert className={size === "md" ? "w-4 h-4" : "w-3.5 h-3.5"} />
        Not Genuine
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold bg-warning/15 text-warning border border-warning/25 ${sizeClass}`}
    >
      <Clock className={size === "md" ? "w-4 h-4" : "w-3.5 h-3.5"} />
      Pending
    </span>
  );
}

export function StudentVerdictBadge({
  verdict,
}: {
  verdict: StudentCandidate["overallVerdict"];
}) {
  if (verdict === "genuine") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-success/15 text-success border border-success/25">
        <ShieldCheck className="w-3.5 h-3.5" />
        All Genuine
      </span>
    );
  }
  if (verdict === "not_genuine") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-destructive/15 text-destructive border border-destructive/25">
        <ShieldAlert className="w-3.5 h-3.5" />
        Not Genuine
      </span>
    );
  }
  if (verdict === "mixed") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-destructive/15 text-destructive border border-destructive/25">
        <ShieldAlert className="w-3.5 h-3.5" />
        Flagged Document
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-warning/15 text-warning border border-warning/25">
      <Clock className="w-3.5 h-3.5" />
      Pending Check
    </span>
  );
}
