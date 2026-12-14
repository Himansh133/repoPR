import { useEffect, useState } from "react";
import { createRun, request } from "../api";

type Issue = { number: number; title: string };

function Picker<T extends string | Issue>({ path, label, value, onChange }: {
  path: string; label: string; value: string; onChange: (value: string) => void;
}) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    request<{ items: T[]; more: boolean }>(`${path}?page=${page}`, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return;
        setItems(prev => [...prev, ...result.items]);
        setMore(result.more);
      })
      .catch((e: Error) => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [path, page, retry]);

  return (
    <div className="min-w-0">
      <label>{label}
        <select className="field" value={value} disabled={!items.length}
          onChange={e => onChange(e.target.value)}>
          <option value="">{items.length ? "Select…" : busy ? "Loading…" : "No results"}</option>
          {items.map(item => typeof item === "string"
            ? <option key={item}>{item}</option>
            : <option key={item.number} value={item.number}>{item.number} · {item.title}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-sm text-error">{error}{" "}
        <button className="min-h-11 underline" onClick={() => setRetry(retry + 1)}>Retry</button></p>}
      {!error && more && <button className="min-h-11 text-sm text-link" disabled={busy}
        onClick={() => setPage(page + 1)}>{busy ? "Loading…" : "Load more"}</button>}
      {!busy && !more && !error && !items.length && <p role="status" className="mt-2 text-sm text-muted">
        {label === "Repository" ? "No repositories found. Check your token access." : "No open issues found."}
      </p>}
    </div>
  );
}

export function IssuePicker() {
  const [repo, setRepo] = useState("");
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    try {
      const { id } = await createRun({ repo, issue: Number(issue) });
      location.assign(`/ui/runs/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <section className="workspace-panel grid gap-5 p-5 sm:p-7">
      <h2 className="section-title">Choose an issue</h2>
      <fieldset disabled={busy} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <Picker<string> label="Repository" path="/github/repos" value={repo}
          onChange={next => { setRepo(next); setIssue(""); setError(""); }} />
        {repo && <Picker<Issue> key={repo} label="Open issue" path={`/github/repos/${repo}/issues`}
          value={issue} onChange={next => { setIssue(next); setError(""); }} />}
      </fieldset>
      {issue && <div className="grid justify-items-start gap-4 border-t border-border pt-5">
        <p className="max-w-2xl text-sm leading-6 text-muted">
          Solve issue {issue} in {repo}? RepoPilot sends relevant code and issue details to the hosted AI model
          and runs tests in Docker. Only you can approve a draft PR.
        </p>
        <button className="action action-primary" disabled={busy} onClick={start}>
          {busy ? "Preparing workspace…" : "Yes, solve this issue"}
        </button>
      </div>}
      {error && <p className="text-error" role="alert">{error}</p>}
    </section>
  );
}
