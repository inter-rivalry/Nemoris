
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let currentPlayer = null;

  function showPlaceholder(message = "YOUR WATCH PARTY STARTS HERE") {
    const mount = $("videoMount");
    if (!mount) return;

    mount.innerHTML = "";

    const placeholder = document.createElement("div");
    placeholder.className = "player-placeholder";
    placeholder.textContent = message;

    mount.appendChild(placeholder);
    currentPlayer = null;
  }

  function getCurrentPlayer() {
    return currentPlayer;
  }

  function initializePlayer() {
    showPlaceholder();
    console.log("NEMORIS WATCH player initialized.");
  }

  window.NemorisPlayer = {
    initializePlayer,
    showPlaceholder,
    getCurrentPlayer
  };

})();
