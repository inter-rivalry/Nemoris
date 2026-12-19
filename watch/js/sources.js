
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  function openYouTubeInput() {
    const modal = document.createElement("div");
    modal.className = "watch-modal";

    modal.innerHTML = `
      <div class="modal-overlay"></div>

      <div class="modal-box">
        <button class="modal-close" aria-label="Close">×</button>

        <div class="modal-label">NEMORIS WATCH</div>
        <h2>Load YouTube video</h2>

        <div class="modal-content">
          <p>Paste a YouTube video link to watch.</p>

          <div class="modal-field">
            <label>YOUTUBE URL</label>
            <input
              id="youtubeUrlInput"
              type="url"
              placeholder="https://www.youtube.com/watch?v=..."
            >
          </div>

          <button class="modal-primary" id="loadYouTubeBtn">
            LOAD VIDEO →
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.remove();

    modal.querySelector(".modal-close").onclick = close;
    modal.querySelector(".modal-overlay").onclick = close;

    modal.querySelector("#loadYouTubeBtn").onclick = async () => {
      const url = modal.querySelector("#youtubeUrlInput").value.trim();

      if (!url) {
        alert("Paste a YouTube URL first.");
        return;
      }

      if (!window.NemorisPlayer) {
        alert("Player module not loaded.");
        return;
      }

      const loaded = await window.NemorisPlayer.loadYouTube(url);

      if (loaded) {
        window.NemorisSync?.shareSource({
          type: "youtube",
          url
        });

        close();
      }
    };
  }

  function openWebsiteInput() {
    const modal = document.createElement("div");
    modal.className = "watch-modal";

    modal.innerHTML = `
      <div class="modal-overlay"></div>

      <div class="modal-box">
        <button class="modal-close" aria-label="Close">×</button>

        <div class="modal-label">NEMORIS WATCH</div>
        <h2>Load website video</h2>

        <div class="modal-content">
          <p>Paste a compatible video or embed URL.</p>

          <div class="modal-field">
            <label>WEBSITE URL</label>
            <input
              id="websiteUrlInput"
              type="url"
              placeholder="https://example.com/embed/video"
            >
          </div>

          <button class="modal-primary" id="loadWebsiteBtn">
            LOAD VIDEO →
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.remove();

    modal.querySelector(".modal-close").onclick = close;
    modal.querySelector(".modal-overlay").onclick = close;

    modal.querySelector("#loadWebsiteBtn").onclick = () => {
      const url = modal.querySelector("#websiteUrlInput").value.trim();

      if (!url) {
        alert("Please enter a website URL.");
        return;
      }

      if (!window.NemorisPlayer) {
        alert("Player module not loaded.");
        return;
      }

      const loaded = window.NemorisPlayer.loadWebsite(url);

      if (loaded) {
        window.NemorisSync?.shareSource({
          type: "website",
          url
        });

        close();
      }
    };
  }

  function initializeSources() {
    document.querySelectorAll('[data-source="youtube"]')
      .forEach(button => {
        button.addEventListener("click", openYouTubeInput);
      });

    document.querySelectorAll('[data-source="website"]')
      .forEach(button => {
        button.addEventListener("click", openWebsiteInput);
      });

    $("addSourceBtn")?.addEventListener("click", openYouTubeInput);
    $("changeSourceBtn")?.addEventListener("click", openYouTubeInput);
  }

  document.addEventListener("DOMContentLoaded", initializeSources);

})();
