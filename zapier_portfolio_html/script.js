const preview = document.querySelector("dialog");
const screenshot = preview.querySelector("img");

if (typeof preview.showModal === "function") {
  document.querySelectorAll("figure a").forEach(link => {
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      screenshot.src = link.href;
      screenshot.alt = link.querySelector("img").alt;
      preview.showModal();
    });
  });

  preview.addEventListener("click", event => {
    if (event.target === preview) preview.close();
  });
}
