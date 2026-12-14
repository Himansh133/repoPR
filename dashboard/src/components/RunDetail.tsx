import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ApiError, getRun } from "../api";
import type { Run } from "../types";
import { ApprovePanel } from "./ApprovePanel";
import { CancelPanel } from "./CancelPanel";
import { DiffView } from "./DiffView";
import { StatusBadge } from "./StatusBadge";
import { TestResults } from "./TestResults";
import { Timeline } from "./Timeline";

const TABS = ["Timeline", "Diff", "Tests", "Report"] as const;
type Tab = (typeof TABS)[number];

export function RunDetail({ runId }: { runId: number }) {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Timeline");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const load = useCallback(() => {
    getRun(runId)
      .then(setRun)
      .catch((e: Error) => setError(e instanceof ApiError && e.status === 404 ? `No run with id ${runId}.` : e.message));
  }, [runId]);
  useEffect(load, [load]);

  // WAI-ARIA tabs: arrow keys move between tabs.
  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + TABS.length) % TABS.length;
    setTab(TABS[next]);
    tabRefs.current[next]?.focus();
  }

  if (error) return <p role="alert" className="text-error">{error}</p>;
  if (!run) return <p className="text-muted">Loading run…</p>;

  return (
    <section aria-labelledby="run-title" className="grid min-w-0 gap-5">
      <a href="/ui/" className="inline-flex min-h-11 items-center justify-self-start text-sm font-medium text-muted hover:text-fg">
        ← All runs
      </a>
      <header>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span className="wrap-anywhere">{run.repo}#{run.issue_number}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={run.started_at}>{run.started_at.slice(0, 10)}</time>
          <StatusBadge status={run.status} />
        </div>
        <h1 id="run-title" className="page-title wrap-anywhere">
          Run #{run.id}: {run.issue_title}
        </h1>
        {run.reason && <p className="mt-2 wrap-anywhere text-sm text-muted">{run.reason}</p>}
      </header>
      <dl className="workspace-panel grid grid-cols-2 gap-4 p-4 text-sm sm:grid-cols-[2fr_repeat(3,1fr)] sm:p-5">
        {[
          ["Model", run.model],
          ["Tokens", run.input_tokens + run.output_tokens],
          ["Cost", run.cost === null ? "unknown" : run.cost + (run.cost_estimated ? " (estimated)" : "")],
          ["Repairs", run.repairs_used],
        ].map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="mb-1 text-muted">{label}</dt>
            <dd className="wrap-anywhere font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <CancelPanel run={run} />
      <ApprovePanel run={run} onChange={load} />
      <div className="workspace-panel">
        <div role="tablist" aria-label="Run details" className="flex gap-2 border-b border-border px-3 sm:gap-3 sm:px-5">
          {TABS.map((t, i) => (
            <button
              key={t}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`panel-${t}`}
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`min-h-12 border-b-2 px-2 text-sm font-semibold focus-visible:outline-offset-[-3px] sm:px-3 ${tab === t ? "border-primary text-primary-text" : "border-transparent text-muted hover:text-fg"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="min-h-26 min-w-0 p-4 focus-visible:outline-offset-[-3px] sm:p-5">
          {tab === "Timeline" && <Timeline runId={run.id} onEnd={(s) => s !== run.status && load()} />}
          {tab === "Diff" && <DiffView runId={run.id} />}
          {tab === "Tests" && <TestResults runId={run.id} />}
          {tab === "Report" && (
            <pre className="wrap-anywhere whitespace-pre-wrap font-mono text-sm leading-6">
              {run.report ?? "No report yet."}
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
