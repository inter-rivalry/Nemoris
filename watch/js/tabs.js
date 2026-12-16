
(() => {
  "use strict";

  const tabs = document.querySelectorAll(".sidebar-tabs .tab");
  const panels = document.querySelectorAll(".sidebar-content .tab-panel");

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;

      tabs.forEach(item => {
        item.classList.toggle("active", item === tab);
      });

      panels.forEach(panel => {
        panel.classList.toggle(
          "active",
          panel.id === `${target}Panel`
        );
      });
    });
  });

})();
