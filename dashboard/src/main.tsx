import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { clearKey, request } from "./api";
import type { Mode } from "./components/Account";
import "./index.css";

const root = createRoot(document.getElementById("root")!);
root.render(<p className="p-8 text-muted" role="status">Opening workspace…</p>);
request<Mode>("/account", {}, null).then(mode => {
  if (mode.hosted) {
    clearKey();
    document.body.classList.add("hosted");
    window.addEventListener("pageshow", event => {
      if (event.persisted) location.reload();
    });
  }
  root.render(<StrictMode><App mode={mode} /></StrictMode>);
}).catch(() => {
  root.render(<p className="p-8" role="alert">Couldn’t open your workspace.{" "}
    <button className="underline" onClick={() => location.reload()}>Retry</button></p>);
});
