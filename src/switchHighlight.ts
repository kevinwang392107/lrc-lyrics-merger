/**
 * Gives a group of switch buttons one coloured highlight that slides to
 * whichever button is pressed, instead of each button turning its own colour.
 */
export function addSlidingHighlight(group: HTMLElement) {
  const highlight = document.createElement("span");
  highlight.className = "switch-highlight";
  highlight.setAttribute("aria-hidden", "true");
  group.prepend(highlight);

  // Whether the highlight already sits on a button. Until it does, it jumps
  // into place, so it does not slide in from the left when the page loads or
  // a hidden switch first appears.
  let placed = false;

  const moveToPressedButton = () => {
    const pressed = group.querySelector<HTMLElement>(
      'button[aria-pressed="true"]',
    );
    if (pressed === null || pressed.offsetWidth === 0) {
      highlight.hidden = true;
      placed = false;
      return;
    }
    highlight.hidden = false;
    highlight.classList.toggle("no-slide", !placed);
    // A switch with the class "vertical" stacks its buttons, so the
    // highlight slides up and down instead of sideways.
    if (group.classList.contains("vertical")) {
      highlight.style.height = `${pressed.offsetHeight}px`;
      highlight.style.transform = `translateY(${pressed.offsetTop}px)`;
    } else {
      highlight.style.width = `${pressed.offsetWidth}px`;
      highlight.style.transform = `translateX(${pressed.offsetLeft}px)`;
    }
    if (!placed) {
      // Reading the layout applies the jump before sliding is turned back on.
      highlight.getBoundingClientRect();
      highlight.classList.remove("no-slide");
      placed = true;
    }
  };

  new MutationObserver(moveToPressedButton).observe(group, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-pressed"],
  });
  // Buttons change width when the interface language changes, and a switch
  // has no size while it is hidden.
  new ResizeObserver(moveToPressedButton).observe(group);
  moveToPressedButton();
}
