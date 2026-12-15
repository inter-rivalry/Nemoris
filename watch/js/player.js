
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let currentPlayer = null;

  function showPlaceholder() {
    const mount = $("videoMount");
    const placeholder = $("playerPlaceholder");

    if (!mount || !placeholder) return;

    mount.innerHTML = "";
    mount.style.display = "none";
    placeholder.style.display = "flex";

    currentPlayer = null;
  }

  function extractYouTubeId(value) {
    try {
      const url = new URL(value);
      let id = "";

      if (url.hostname === "youtu.be") {
        id = url.pathname.slice(1);
      } else if (
        ["youtube.com", "www.youtube.com",
         "m.youtube.com", "youtube-nocookie.com",
         "www.youtube-nocookie.com"].includes(url.hostname)
      ) {
        id = url.searchParams.get("v") || "";

        if (!id && url.pathname.startsWith("/embed/")) {
          id = url.pathname.split("/")[2];
        }

        if (!id && url.pathname.startsWith("/shorts/")) {
          id = url.pathname.split("/")[2];
        }
      }

      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  function loadYouTube(value) {
    const videoId = extractYouTubeId(value);

    if (!videoId) {
      alert("Please enter a valid YouTube video URL.");
      return false;
    }

    const mount = $("videoMount");
    const placeholder = $("playerPlaceholder");

    mount.innerHTML = "";

    const iframe = document.createElement("iframe");

    iframe.src =
      `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;

    iframe.title = "NEMORIS WATCH YouTube Player";
    iframe.allow =
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;

    mount.appendChild(iframe);

    mount.style.display = "block";
    placeholder.style.display = "none";

    currentPlayer = {
      type: "youtube",
      videoId
    };

    $("sourceStatus").textContent = "YOUTUBE VIDEO";

    return true;
  }

  function loadWebsite(value) {
    let url;

    try {
      url = new URL(value);
    } catch {
      alert("Please enter a valid website URL.");
      return false;
    }

    if (!["http:", "https:"].includes(url.protocol)) {
      alert("Only HTTP and HTTPS websites are supported.");
      return false;
    }

    const mount = $("videoMount");
    const placeholder = $("playerPlaceholder");

    mount.innerHTML = "";

    const iframe = document.createElement("iframe");

    iframe.src = url.href;
    iframe.title = "NEMORIS WATCH Website Player";
    iframe.allowFullscreen = true;
    iframe.allow = "autoplay; fullscreen; picture-in-picture";

    mount.appendChild(iframe);

    mount.style.display = "block";
    placeholder.style.display = "none";

    currentPlayer = {
      type: "website",
      url: url.href
    };

    $("sourceStatus").textContent = "WEBSITE SOURCE";

    return true;
  }

  function initializePlayer() {
    showPlaceholder();
    console.log("NEMORIS WATCH player initialized.");
  }

  window.NemorisPlayer = {
    initializePlayer,
    showPlaceholder,
    loadYouTube,
    loadWebsite,
    getCurrentPlayer: () => currentPlayer
  };

})();
