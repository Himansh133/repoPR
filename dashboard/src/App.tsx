import { useEffect, useState } from "react";
import { GitHubSettings, SignIn, type Mode } from "./components/Account";
import { IssuePicker } from "./components/IssuePicker";
import { getKey, request, setUnauthorizedHandler } from "./api";
import { KeyGate } from "./components/KeyGate";
import { RunDetail } from "./components/RunDetail";
import { RunForm } from "./components/RunForm";
import { RunList } from "./components/RunList";

export function App({ mode = { hosted: false } }: { mode?: Mode }) {
  const [user, setUser] = useState(mode.hosted ? mode.user : null);
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [logoutError, setLogoutError] = useState(false);
  async function logout() {
    try {
      await request("/account/logout", { method: "POST" });
      location.replace("/ui/");
    } catch {
      setLogoutError(true);
    }
  }
  const [hasKey, setHasKey] = useState(() => getKey() !== null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setHasKey(false);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const runId = /^\/ui\/runs\/(\d+)$/.exec(window.location.pathname)?.[1];
  return (
    <>
      <button type="button" className="skip-link" onClick={() => {
        document.getElementById("dashboard-content")?.focus();
      }}>Skip to content</button>
      <header className="border-b border-border">
        <div className="workspace-width flex min-h-16 items-center justify-between gap-3">
          <a className="wordmark" href={user || hasKey ? "/ui/" : "/"}>
            RepoPilot
          </a>
          {user ? <div className="flex items-center gap-4">
            <span className="hidden max-w-48 truncate text-sm text-muted sm:block">{user.username}</span>
            <button className="action action-secondary" onClick={logout}>Sign out</button>
          </div> : <a href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-fg">
            Product home
          </a>}
        </div>
      </header>
      <main id="dashboard-content" className="workspace-width py-8 sm:py-12" tabIndex={-1}>
        {logoutError && <p className="mb-4 text-error" role="alert">Sign out failed. Try again.</p>}
        {mode.hosted && !user ? (
          <SignIn onDone={setUser} />
        ) : !mode.hosted && !hasKey ? (
          <KeyGate onDone={() => setHasKey(true)} />
        ) : runId ? (
          <RunDetail key={runId} runId={Number(runId)} />
        ) : (
          <div className="grid gap-8 sm:gap-10">
            <h1 className="page-title">{user ? "Your workspace" : "Runs"}</h1>
            {user ? <>
              <GitHubSettings login={user.github_login} onChange={github_login => {
                setUser({ ...user, github_login });
                setConnectionVersion(v => v + 1);
              }} />
              {user.github_login && <IssuePicker key={connectionVersion} />}
            </> : <RunForm />}
            <RunList />
          </div>
        )}
      </main>
    </>
  );
}
