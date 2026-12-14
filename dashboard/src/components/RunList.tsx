import { useEffect, useState } from "react";
import { listRuns } from "../api";
import type { RunSummary } from "../types";
import { StatusBadge } from "./StatusBadge";

export function RunList() {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listRuns()
      .then((data) => live && setRuns(data.runs))
      .catch((err: Error) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, []);

  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title" className="section-title mb-3">Run history</h2>
      <div className="workspace-panel">
        {error ? (
          <p role="alert" className="p-5 text-sm text-error">Could not load runs: {error}</p>
        ) : runs === null ? (
          <p role="status" className="p-5 text-sm text-muted">Loading runs…</p>
        ) : runs.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">No runs yet.</p>
        ) : (
          <table aria-labelledby="history-title" className="run-table w-full text-left text-sm">
            <thead className="border-b border-border text-muted">
              <tr>
                <th scope="col" className="font-medium">Run</th>
                <th scope="col" className="font-medium">Issue</th>
                <th scope="col" className="font-medium">Status</th>
                <th scope="col" className="hidden font-medium md:table-cell">Model</th>
                <th scope="col" className="hidden text-right font-medium md:table-cell">Tokens</th>
                <th scope="col" className="hidden text-right font-medium md:table-cell">Cost</th>
                <th scope="col" className="text-right font-medium">PR</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="hover:bg-elevated">
                  <td>
                    <a href={`/ui/runs/${r.id}`} className="inline-flex min-h-11 items-center font-medium whitespace-nowrap text-link underline-offset-2 hover:underline sm:min-h-8">
                      #{r.id}
                    </a>
                    <time dateTime={r.started_at} className="hidden whitespace-nowrap text-xs text-muted sm:block">{r.started_at.slice(0, 10)}</time>
                  </td>
                  <td>
                    <span className="block font-medium">{r.issue_title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{r.repo}#{r.issue_number}</span>
                  </td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="hidden text-muted md:table-cell">{r.model.split("/").pop()}</td>
                  <td className="hidden text-right tabular-nums md:table-cell">{r.input_tokens + r.output_tokens}</td>
                  <td className="hidden text-right tabular-nums md:table-cell">{r.cost === null ? "unknown" : r.cost + (r.cost_estimated ? " (est.)" : "")}</td>
                  <td className="text-right">
                    {r.pr_url ? (
                      <a href={r.pr_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link hover:underline sm:min-h-8">
                        draft PR
                      </a>
                    ) : (
                      <span className="text-muted" aria-label="No draft PR">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
