import { useState, type FormEvent } from "react";
import { ApiError, request, setKey } from "../api";

export function KeyGate({ onDone }: { onDone: () => void }) {
  const [key, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const demoKeyOnMain = error === "Wrong key."
    && key.trim().startsWith("repopilot-demo-")
    && ["http://127.0.0.1:8000", "http://localhost:8000"].includes(window.location.origin);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    setError(null);
    try {
      await request("/runs?limit=1", {}, key.trim());
      setKey(key.trim());
      onDone();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Wrong key." : String((err as Error).message));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-labelledby="access-title" className="workspace-panel mx-auto mt-8 max-w-md p-6 sm:mt-16 sm:p-8">
      <h1 id="access-title" className="page-title !text-[2rem]">Open dashboard</h1>
      <p id="key-help" className="mt-2 text-sm leading-6 text-muted">
        Enter the <code className="text-fg">REPOPILOT_API_KEY</code> from your local configuration. It’s stored only in this tab.
      </p>
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <label htmlFor="api-key" className="text-sm font-medium">API key</label>
        <input
          id="api-key"
          type="password"
          autoComplete="off"
          aria-describedby="key-help"
          required
          value={key}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          className="field"
        />
        {error && (
          <p role="alert" className="text-sm text-error">
            {demoKeyOnMain ? (
              <>
                This demo key works on port 8001.{" "}
                <a href="http://127.0.0.1:8001/ui/" className="text-link underline underline-offset-2">
                  Open demo dashboard
                </a>
              </>
            ) : error}
          </p>
        )}
        <button
          type="submit"
          disabled={checking || !key.trim()}
          className="action action-primary mt-1"
        >
          {checking ? "Checking…" : "Continue"}
        </button>
      </form>
    </section>
  );
}
