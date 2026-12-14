import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setKey } from "../src/api";
import { App } from "../src/App";
import { detail, json, run, sseResponse, stubFetch } from "./helpers";

describe("App", () => {
  it("asks for the key first", () => {
    render(<App />);
    expect(screen.getByLabelText(/API key/)).toBeTruthy();
  });

  it("shows runs when a key is stored, and a run page from its path", async () => {
    setKey("k-1234567890abcdef");
    stubFetch((url) => {
      if (url === "/runs/1") return json(200, detail());
      if (url === "/runs/1/events") return sseResponse(['event: end\ndata: {"status":"passed"}\n\n']);
      return json(200, { runs: [run()] });
    });
    const list = render(<App />);
    const link = await screen.findByRole("link", { name: "#1" });
    expect(link.getAttribute("href")).toBe("/ui/runs/1");
    list.unmount();
    history.replaceState(null, "", "/ui/runs/1");
    render(<App />);
    const back = await screen.findByRole("link", { name: "← All runs" });
    expect(back.getAttribute("href")).toBe("/ui/");
  });

  it("returns to the key screen when the key stops working", async () => {
    setKey("k-1234567890abcdef");
    stubFetch(() => json(401, { detail: "Missing or wrong X-API-Key" }));
    render(<App />);
    expect(await screen.findByLabelText(/API key/)).toBeTruthy();
  });
});
