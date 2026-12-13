
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function createModal(title, content) {
    document.querySelector(".watch-modal")?.remove();

    const modal = document.createElement("div");
    modal.className = "watch-modal";

    modal.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-box">
        <button class="modal-close" aria-label="Close">×</button>
        <div class="modal-label">NEMORIS WATCH</div>
        <h2>${title}</h2>
        <div class="modal-content">${content}</div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector(".modal-close").onclick = () => modal.remove();
    modal.querySelector(".modal-overlay").onclick = () => modal.remove();

    return modal;
  }

  function createRoom() {
    const roomId = "NM-" + Math.random()
      .toString(36).substring(2, 8).toUpperCase();

    const modal = createModal("Create your room", `
      <p>Your watch party is ready to be configured.</p>

      <div class="modal-field">
        <label>ROOM NAME</label>
        <input id="roomName" maxlength="50"
          placeholder="Enter your room name">
      </div>

      <div class="modal-field">
        <label>ROOM ID</label>
        <div class="room-id-display">${roomId}</div>
      </div>

      <button class="modal-primary" id="confirmCreate">
        CONTINUE →
      </button>
    `);

    modal.querySelector("#confirmCreate").onclick = () => {
      const name = modal.querySelector("#roomName").value.trim();

      if (!name) {
        alert("Please enter a room name.");
        return;
      }

      modal.remove();

      window.location.href =
        `room.html?id=${encodeURIComponent(roomId)}&name=${encodeURIComponent(name)}`;
    };
  }

  function joinRoom() {
    const modal = createModal("Join a room", `
      <p>Enter the room ID shared by your friend.</p>

      <div class="modal-field">
        <label>ROOM ID</label>
        <input id="joinRoomId"
          placeholder="Example: NM-ABC123"
          maxlength="9">
      </div>

      <button class="modal-primary" id="confirmJoin">
        JOIN ROOM →
      </button>
    `);

    modal.querySelector("#confirmJoin").onclick = () => {
      const id = modal.querySelector("#joinRoomId")
        .value.trim().toUpperCase();

      if (!/^NM-[A-Z0-9]{6}$/.test(id)) {
        alert("Please enter a valid room ID.");
        return;
      }

      window.location.href =
        `room.html?id=${encodeURIComponent(id)}`;
    };
  }

  function addWebsite() {
    const modal = createModal("Add a video source", `
      <p>Paste a video URL from a supported website.</p>

      <div class="modal-field">
        <label>VIDEO WEBSITE URL</label>
        <input id="videoUrl" type="url"
          placeholder="https://www.youtube.com/watch?v=...">
      </div>

      <button class="modal-primary" id="confirmVideo">
        CONTINUE →
      </button>

      <p class="modal-note">
        Not every website supports embedded playback.
      </p>
    `);

    modal.querySelector("#confirmVideo").onclick = () => {
      const value = modal.querySelector("#videoUrl").value.trim();

      try {
        const url = new URL(value);

        if (!["http:", "https:"].includes(url.protocol)) {
          throw new Error("Invalid protocol");
        }

        modal.remove();

        window.location.href =
          `room.html?source=${encodeURIComponent(url.href)}`;

      } catch {
        alert("Please enter a valid website URL.");
      }
    };
  }

  // BUTTON EVENTS

  $("createRoomBtn")?.addEventListener("click", createRoom);
  $("openCreate")?.addEventListener("click", createRoom);
  $("emptyCreateBtn")?.addEventListener("click", createRoom);

  $("joinRoomBtn")?.addEventListener("click", joinRoom);
  $("openJoin")?.addEventListener("click", joinRoom);

  $("openWebsite")?.addEventListener("click", addWebsite);

  $("refreshRooms")?.addEventListener("click", () => {
    alert("Public room discovery will be available after backend integration.");
  });

  console.log("NEMORIS WATCH initialized.");

})();
