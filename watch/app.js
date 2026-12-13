
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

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
    const roomId = "NM-" +
      Math.random().toString(36).substring(2, 8).toUpperCase();

    const modal = createModal("Create your room", `
      <p>Start a new watch party with your friends.</p>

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
        CREATE ROOM →
      </button>
    `);

    modal.querySelector("#confirmCreate").onclick = () => {
      const name = modal.querySelector("#roomName").value.trim();

      if (!name) {
        alert("Please enter a room name.");
        return;
      }

      const room = {
        id: roomId,
        name,
        createdAt: Date.now(),
        source: null
      };

      localStorage.setItem(
        "nemorisWatchCurrentRoom",
        JSON.stringify(room)
      );

      window.location.href =
        `room.html?id=${encodeURIComponent(roomId)}&name=${encodeURIComponent(name)}`;
    };
  }

  function joinRoom() {
    const modal = createModal("Join a room", `
      <p>Enter your friend's room ID.</p>

      <div class="modal-field">
        <label>ROOM ID</label>
        <input id="joinRoomId"
          placeholder="NM-ABC123"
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
    const modal = createModal("Watch a website", `
      <p>Paste a video URL from a supported website.</p>

      <div class="modal-field">
        <label>VIDEO URL</label>
        <input id="videoUrl" type="url"
          placeholder="https://www.youtube.com/watch?v=...">
      </div>

      <button class="modal-primary" id="confirmVideo">
        WATCH TOGETHER →
      </button>

      <p class="modal-note">
        Some websites don't allow embedded playback.
      </p>
    `);

    modal.querySelector("#confirmVideo").onclick = () => {
      const value = modal.querySelector("#videoUrl").value.trim();

      try {
        const url = new URL(value);

        if (!["http:", "https:"].includes(url.protocol)) {
          throw new Error("Invalid URL");
        }

        window.location.href =
          `room.html?source=${encodeURIComponent(url.href)}`;

      } catch {
        alert("Please enter a valid website URL.");
      }
    };
  }

  // DASHBOARD BUTTONS

  $("createRoomBtn")?.addEventListener("click", createRoom);
  $("openCreate")?.addEventListener("click", createRoom);
  $("emptyCreateBtn")?.addEventListener("click", createRoom);

  $("joinRoomBtn")?.addEventListener("click", joinRoom);
  $("openJoin")?.addEventListener("click", joinRoom);

  $("openWebsite")?.addEventListener("click", addWebsite);

  // NAVIGATION

  $("refreshRooms")?.addEventListener("click", () => {
    alert("Public rooms will appear after backend integration.");
  });

  document.querySelectorAll('.nav-links a[href^="#"]')
    .forEach(link => {
      link.addEventListener("click", () => {
        document.querySelectorAll(".nav-links a")
          .forEach(item => item.classList.remove("active"));

        link.classList.add("active");
      });
    });

  console.log("NEMORIS WATCH dashboard ready.");

})();
