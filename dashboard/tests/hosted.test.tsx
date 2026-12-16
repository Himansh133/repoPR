import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { App } from "../src/App";
import { json, stubFetch } from "./helpers";

it("takes a new account from signup to a confirmed issue without a local API key", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { assign, pathname: "/ui/" });
  const calls = stubFetch((url, init) => {
    expect(new Headers(init.headers).has("X-API-Key")).toBe(false);
    switch (url) {
      case "/account/signup": return json(200, { username: "alex", github_login: null });
      case "/account/github": return json(200, { github_login: "alex" });
      case "/runs?limit=20": return json(200, { runs: [] });
      case "/github/repos?page=1": return json(200, { items: ["alex/app", "alex/other"], more: false });
      case "/github/repos/alex/app/issues?page=1":
        return json(200, { items: [{ number: 42, title: "Fix cart" }], more: false });
      case "/github/repos/alex/other/issues?page=1": return json(200, { items: [], more: false });
      case "/runs": return json(202, { id: 9 });
      default: throw Error(url);
    }
  });
  const user = userEvent.setup();
  render(<App mode={{ hosted: true, user: null }} />);
  await user.click(screen.getByText(/New to RepoPilot/));
  await user.type(screen.getByLabelText(/Username/), "alex");
  await user.type(screen.getByLabelText(/Password/), "long test passphrase");
  await user.click(screen.getByText("Create account"));
  const readLink = await screen.findByRole("link", { name: "Create read token" });
  const writeLink = screen.getByRole("link", { name: "Create write token" });
  expect(readLink.getAttribute("href")).toContain("contents=read&issues=read");
  expect(writeLink.getAttribute("href")).toContain("contents=write&pull_requests=write");
  await user.type(screen.getByLabelText(/Read token/), "reader");
  await user.type(screen.getByLabelText(/Write token/), "writer");
  await user.click(screen.getByText("Verify and connect"));
  await screen.findByText("alex/app");
  const repo = screen.getByLabelText(/Repository/);
  await user.selectOptions(repo, "alex/app");
  await screen.findByText(/Fix cart/);
  await user.selectOptions(screen.getByLabelText(/Open issue/), "42");
  expect(screen.getByText("Yes, solve this issue")).toBeTruthy();
  await user.selectOptions(repo, "alex/other");
  expect(await screen.findByText("No open issues found.")).toBeTruthy();
  expect(screen.queryByText("Yes, solve this issue")).toBeNull();
  await user.selectOptions(repo, "alex/app");
  await screen.findByText(/Fix cart/);
  await user.selectOptions(screen.getByLabelText(/Open issue/), "42");
  expect(calls.mock.calls.some(([url]) => url === "/runs")).toBe(false);
  await user.click(screen.getByText("Yes, solve this issue"));
  expect(assign).toHaveBeenCalledWith("/ui/runs/9");
  expect(JSON.parse(String(calls.mock.calls.at(-1)?.[1].body))).toEqual({ repo: "alex/app", issue: 42 });
  expect(sessionStorage.length + localStorage.length).toBe(0);
});
