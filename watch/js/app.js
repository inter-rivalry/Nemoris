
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
  const modal = createModal("Create your room", `
    <p>Set up your NEMORIS watch party.</p>

    <div class="modal-field">
      <label>ROOM NAME</label>
      <input id="roomName" placeholder="Movie Night">
    </div>

    <div class="modal-field">
      <label>ROOM VISIBILITY</label>
      <select id="roomVisibility">
        <option value="private">PRIVATE — Invite only</option>
        <option value="public">PUBLIC — Anyone can join</option>
      </select>
    </div>

    <button class="modal-primary" id="confirmCreate">
      CREATE ROOM →
    </button>
  `);

  modal.querySelector("#confirmCreate").onclick = () => {
    const name = modal.querySelector("#roomName").value.trim();
    const visibility = modal.querySelector("#roomVisibility").value;

    if (!name) {
      alert("Please enter a room name.");
      return;
    }

    if (!window.NemorisRoom) {
      alert("Room module hasn't loaded.");
      return;
    }

    const room = window.NemorisRoom.createRoom(name);
    room.visibility = visibility;

    localStorage.setItem(
      "nemorisWatchCurrentRoom",
      JSON.stringify(room)
    );

    window.NemorisRoom.openRoom(room);
  };
}

  // JOIN ROOM
  function joinRoom() {
    const modal = createModal("Join a room", `
      <p>Enter your friend's room ID.</p>

      <div class="modal-field">
        <label>ROOM ID</label>
        <input id="joinRoomId" placeholder="NM-ABC123" maxlength="9">
      </div>

      <button class="modal-primary" id="confirmJoin">
        JOIN ROOM →
      </button>
    `);

    modal.querySelector("#confirmJoin").onclick = () => {
      const id = modal.querySelector("#joinRoomId").value.trim().toUpperCase();

      if (!/^NM-[A-Z0-9]{6}$/.test(id)) {
        alert("Please enter a valid room ID.");
        return;
      }

      window.location.href = `room.html?id=${encodeURIComponent(id)}`;
    };
  }

  // WATCH WEBSITE
  function addWebsite() {
    const modal = createModal("Watch a website", `
      <p>Paste a video URL from a supported website.</p>

      <div class="modal-field">
        <label>VIDEO URL</label>
        <input id="videoUrl" type="url" placeholder="https://www.youtube.com/watch?v=...">
      </div>

      <button class="modal-primary" id="confirmVideo">
        WATCH TOGETHER →
      </button>
    `);

    modal.querySelector("#confirmVideo").onclick = () => {
      const value = modal.querySelector("#videoUrl").value.trim();

      try {
        const url = new URL(value);

        if (!["http:", "https:"].includes(url.protocol)) {
          throw new Error("Invalid URL");
        }

        window.location.href = `room.html?source=${encodeURIComponent(url.href)}`;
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
    alert("Public rooms will appear after backend integration.");
  });

  console.log("NEMORIS WATCH dashboard ready.");

})();
