const stage = document.querySelector<HTMLElement>(".hero-stage");
const motionToggle = stage?.querySelector<HTMLButtonElement>(".motion-toggle");

if (stage && motionToggle) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const resetCamera = () => {
    stage.style.removeProperty("--stage-x");
    stage.style.removeProperty("--stage-y");
  };

  motionToggle.hidden = false;
  motionToggle.addEventListener("click", () => {
    const paused = stage.toggleAttribute("data-motion-paused");
    const label = paused ? "Resume motion" : "Pause motion";
    motionToggle.setAttribute("aria-label", label);
    motionToggle.title = label;
    if (paused) resetCamera();
  });

  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || reducedMotion.matches || stage.hasAttribute("data-motion-paused")) return;
    const { left, top, width, height } = stage.getBoundingClientRect();
    stage.style.setProperty("--stage-x", `${(event.clientX - left - width / 2) * 0.045}px`);
    stage.style.setProperty("--stage-y", `${(event.clientY - top - height / 2) * 0.045}px`);
  });
  stage.addEventListener("pointerleave", resetCamera);
  reducedMotion.addEventListener("change", resetCamera);

  const visibility = new IntersectionObserver(([entry]) => {
    stage.toggleAttribute("data-offscreen", !entry.isIntersecting);
  });
  visibility.observe(stage);
}

const tabs = [...document.querySelectorAll<HTMLButtonElement>(".run-tabs [role='tab']")];

function selectTab(selected: HTMLButtonElement) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
    if (panel) panel.hidden = !active;
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const adjacentTabs: Record<string, number> = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = tabs[adjacentTabs[event.key]];
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    next.focus();
  });
});
