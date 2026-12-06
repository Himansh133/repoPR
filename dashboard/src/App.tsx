import { useEffect, useState } from "react";
import { getKey, setUnauthorizedHandler } from "./api";
import { KeyGate } from "./components/KeyGate";
import { RunDetail } from "./components/RunDetail";
import { RunForm } from "./components/RunForm";
import { RunList } from "./components/RunList";

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash;
}

export function App() {
  const [hasKey, setHasKey] = useState(() => getKey() !== null);
  const hash = useHash();

  useEffect(() => {
    setUnauthorizedHandler(() => setHasKey(false));
    return () => setUnauthorizedHandler(null);
  }, []);

  const runId = /^#\/runs\/(\d+)$/.exec(hash)?.[1];
  return (
    <>
      <a className="skip-link" href="#dashboard-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("dashboard-content")?.focus();
      }}>Skip to content</a>
      <header className="border-b border-border">
        <div className="workspace-width flex min-h-16 items-center justify-between gap-3">
          <a className="wordmark min-h-11" href={hasKey ? "#/" : "/"}>
            <span className="brand-mark" aria-hidden="true" />
            RepoPilot
          </a>
          <a href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-fg">
            Product home
          </a>
        </div>
      </header>
      <main id="dashboard-content" className="workspace-width py-8 sm:py-12" tabIndex={-1}>
        {!hasKey ? (
          <KeyGate onDone={() => setHasKey(true)} />
        ) : runId ? (
          <RunDetail key={runId} runId={Number(runId)} />
        ) : (
          <div className="grid gap-8 sm:gap-10">
            <h1 className="page-title">Runs</h1>
            <RunForm />
            <RunList />
          </div>
        )}
      </main>
    </>
  );
}
