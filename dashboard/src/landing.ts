const stage = document.querySelector<HTMLElement>(".hero-stage");
const motionToggle = stage?.querySelector<HTMLButtonElement>(".motion-toggle");

if (stage && motionToggle) {
  motionToggle.hidden = false;
  motionToggle.addEventListener("click", () => {
    const paused = stage.toggleAttribute("data-motion-paused");
    motionToggle.textContent = paused ? "Resume motion" : "Pause motion";
  });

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
