import type { RunStatus } from "../types";

const TONE: Record<RunStatus, string> = {
  passed: "bg-success/10 text-success",
  running: "bg-warning/10 text-warning",
  inconclusive: "bg-warning/10 text-warning",
  failed: "bg-error/10 text-error",
  aborted: "bg-error/10 text-error",
  error: "bg-error/10 text-error",
};

// The word is always shown, so status never depends on color alone.
export function StatusBadge({ status }: { status: RunStatus }) {
  return <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap capitalize ${TONE[status] ?? "text-muted"}`}>{status}</span>;
}
