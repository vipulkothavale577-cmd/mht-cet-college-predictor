// Custom cursor: small dot (snaps instantly) + soft glowing follower (lags behind).
// Auto-disables on touch devices so mobile keeps its normal behavior.

(function () {
  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  if (isTouch) return;

  document.documentElement.classList.add("has-custom-cursor");

  const dot = document.createElement("div");
  dot.className = "cursor-dot";
  const follower = document.createElement("div");
  follower.className = "cursor-follower";
  document.body.appendChild(dot);
  document.body.appendChild(follower);

  let mouseX = window.innerWidth / 2, mouseY = window.innerHeight / 2;
  let followerX = mouseX, followerY = mouseY;

  window.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    dot.style.left = mouseX + "px";
    dot.style.top = mouseY + "px";
  });

  // Follower lags behind via linear interpolation (lerp) each frame — gives it inertia.
  function animateFollower() {
    followerX += (mouseX - followerX) * 0.18;
    followerY += (mouseY - followerY) * 0.18;
    follower.style.left = followerX + "px";
    follower.style.top = followerY + "px";
    requestAnimationFrame(animateFollower);
  }
  animateFollower();

  // Hover state: grows + glows over interactive elements.
  const hoverTargets = "a, button, .pill, .stat-card, .feature-card-v2, input, select, .cta-v2, .cta-ghost";
  document.addEventListener("mouseover", (e) => {
    if (e.target.closest(hoverTargets)) follower.classList.add("hover");
  });
  document.addEventListener("mouseout", (e) => {
    if (e.target.closest(hoverTargets)) follower.classList.remove("hover");
  });

  // Magnetic effect: elements with class "magnetic" pull slightly toward the cursor when nearby.
  const magneticEls = document.querySelectorAll(".magnetic");
  magneticEls.forEach((el) => {
    el.style.transition = "transform 0.3s cubic-bezier(.16,.8,.24,1)";
    el.style.transform = "translate(0, 0)"; // ensure clean state on load
    el.addEventListener("mousemove", (e) => {
      const rect = el.getBoundingClientRect();
      const relX = e.clientX - rect.left - rect.width / 2;
      const relY = e.clientY - rect.top - rect.height / 2;
      el.style.transform = `translate(${relX * 0.50}px, ${relY * 0.25}px)`;
    });
    el.addEventListener("mouseleave", () => {
      el.style.transform = "translate(0, 0)";
    });
  });

  // Safety net: if the browser restores this page from cache (bfcache) on
  // back/forward navigation or certain refreshes, any leftover transform
  // from before could persist without a fresh mousemove to reset it.
  window.addEventListener("pageshow", () => {
    magneticEls.forEach((el) => { el.style.transform = "translate(0, 0)"; });
  });
})();