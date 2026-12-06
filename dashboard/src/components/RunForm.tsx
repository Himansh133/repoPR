import { useState, type FormEvent } from "react";
import { createRun } from "../api";

/** Starts a run (this calls the real model) and opens its page. */
export function RunForm() {
  const [repo, setRepo] = useState("");
  const [issue, setIssue] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [allowUnpriced, setAllowUnpriced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const number = Number(issue);
    if (!Number.isInteger(number) || number < 1) return setError("Issue number must be 1 or more.");
    if (body.trim() && !title.trim()) return setError("Give a title with the issue body, or leave both empty.");
    setSending(true);
    setError(null);
    try {
      const { id } = await createRun({
        repo: repo.trim(),
        issue: number,
        ...(title.trim() ? { issue_title: title.trim(), issue_body: body } : {}),
        allow_unpriced: allowUnpriced,
      });
      window.location.hash = `#/runs/${id}`;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby="form-title" className="workspace-panel p-4 sm:p-6">
      <h2 id="form-title" className="section-title">New run</h2>
      <p id="run-help" className="mt-1.5 text-sm text-muted">Enter a GitHub URL or a local Git path, and an issue number.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <label className="grid gap-1.5 text-sm font-medium">
          Repository
          <input required aria-describedby="run-help" value={repo} placeholder="https://github.com/owner/repo" onChange={(e) => setRepo(e.target.value)} className="field" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Issue number
          <input required inputMode="numeric" value={issue} placeholder="42" onChange={(e) => setIssue(e.target.value)} className="field" />
        </label>
      </div>
      <details className="mt-2.5 border-b border-border pb-1.5">
        <summary className="option-toggle">Run options</summary>
        <div className="grid gap-4 pb-3 pt-1">
          <p className="text-sm text-muted">Leave the title and body empty to fetch the issue from GitHub.</p>
          <label className="grid gap-1.5 text-sm font-medium">
            Issue title (optional)
            <input value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} className="field" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Issue body (optional)
            <textarea value={body} maxLength={10000} rows={3} onChange={(e) => setBody(e.target.value)} className="field" />
          </label>
          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input type="checkbox" checked={allowUnpriced} onChange={(e) => setAllowUnpriced(e.target.checked)} />
            Allow a run when model prices are not set
          </label>
        </div>
      </details>
      {error && (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Model usage may incur charges.</p>
        <button type="submit" disabled={sending} className="action action-primary">
          {sending ? "Starting…" : "Start run"}
        </button>
      </div>
    </form>
  );
}
