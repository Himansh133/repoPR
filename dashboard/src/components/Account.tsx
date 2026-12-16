import { useState, type FormEvent } from "react";
import { request } from "../api";

export type User = { username: string; github_login: string | null };
export type Mode = { hosted: false } | { hosted: true; user: User | null };

export function SignIn({ onDone }: { onDone: (user: User) => void }) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      onDone(await request<User>(signup ? "/account/signup" : "/account/login", {
        method: "POST", body: JSON.stringify(Object.fromEntries(fields)),
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-layout">
      <div className="account-sky">
        <h1>From issue to<br />tested patch<span>.</span></h1>
        <p>Connect GitHub, choose an issue, and review the fix before opening a pull request.</p>
      </div>
      <form onSubmit={submit} className="grid gap-5">
        <h2 className="page-title !text-3xl">{signup ? "Create your account" : "Sign in to RepoPilot"}</h2>
        <label>Username
          <input className="field" name="username" autoComplete="username" pattern="[A-Za-z0-9_\-]{3,40}"
            title="Use 3–40 letters, digits, underscores or hyphens" required />
          {signup && <small>3–40 letters, digits, underscores or hyphens</small>}
        </label>
        <label>Password
          <input className="field" name="password" type="password" minLength={12} maxLength={256}
            autoComplete={signup ? "new-password" : "current-password"} required />
          {signup && <small>At least 12 characters</small>}
        </label>
        {error && <p role="alert" className="text-error">{error}</p>}
        <button disabled={busy} className="action action-primary">
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </button>
        <button type="button" disabled={busy} className="min-h-11 text-sm text-link hover:underline"
          onClick={() => { setSignup(!signup); setError(""); }}>
          {signup ? "Already registered? Sign in" : "New to RepoPilot? Create account"}
        </button>
      </form>
    </section>
  );
}

export function GitHubSettings({ login, onChange }: {
  login: string | null; onChange: (login: string | null) => void;
}) {
  const [editing, setEditing] = useState(!login);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event?.currentTarget;
    setError("");
    setBusy(true);
    try {
      const result = await request<Pick<User, "github_login">>("/account/github", form ? {
        method: "PUT", body: JSON.stringify(Object.fromEntries(new FormData(form))),
      } : { method: "DELETE" });
      form?.reset();
      setEditing(!result.github_login);
      onChange(result.github_login);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-panel grid gap-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{login ? `GitHub · @${login}` : "Connect GitHub"}</h2>
        {login && <button className="action action-secondary" disabled={busy}
          onClick={() => { setEditing(!editing); setError(""); }}>{editing ? "Cancel" : "Manage tokens"}</button>}
      </div>
      {editing && <form onSubmit={save} className="grid gap-5">
        <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-muted marker:text-link">
          <li>Sign in to GitHub with the account you use to push code to the project. Open{" "}
            <a className="text-link underline" target="_blank" rel="noopener noreferrer"
              href="https://github.com/settings/personal-access-tokens/new?name=RepoPilot+Read&contents=read&issues=read">Create read token</a>{" "}
            and then{" "}
            <a className="text-link underline" target="_blank" rel="noopener noreferrer"
              href="https://github.com/settings/personal-access-tokens/new?name=RepoPilot+Write&contents=write&pull_requests=write">Create write token</a>.
          </li>
          <li>For both tokens, set <strong className="text-fg">Resource owner</strong> to the user or organization that owns the repo.
            For example, for <code>acme/shop</code>, choose <code>acme</code>.</li>
          <li>Choose <strong className="text-fg">Only select repositories</strong> and pick the same project for both.
            Check the permissions below, then generate and paste each token.</li>
        </ol>
        <div className="grid gap-5 sm:grid-cols-2">
          <label>Read token
            <input type="password" name="read" autoComplete="off" className="field" required maxLength={512} />
            <small>Contents and Issues · read only</small>
          </label>
          <label>Write token
            <input type="password" name="write" autoComplete="off" className="field" required maxLength={512} />
            <small>Contents and Pull requests · read and write</small>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="action action-primary" disabled={busy}>{busy ? "Saving…" : "Verify and connect"}</button>
          {login && <button className="action action-secondary" type="button" disabled={busy}
            onClick={() => save()}>Disconnect GitHub</button>}
          <small>Tokens are encrypted on the server. You can replace or remove them here.</small>
        </div>
      </form>}
      {error && <p role="alert" className="text-error">{error}</p>}
    </section>
  );
}
