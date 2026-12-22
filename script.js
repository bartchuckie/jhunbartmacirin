const workflow = document.querySelector(".workflow");
if (workflow && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      workflow.classList.add("traced");
      observer.disconnect();
    }
  }, { threshold: 0.25 });
  observer.observe(workflow);
}
