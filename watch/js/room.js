
(() => {
  "use strict";

  const ROOM_STORAGE_KEY = "nemorisWatchCurrentRoom";

  function generateRoomId() {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let id = "NM-";

    for (let i = 0; i < 6; i++) {
      id += chars[Math.floor(Math.random() * chars.length)];
    }

    return id;
  }

  function createRoom(roomName = "Untitled Room") {
    const room = {
      id: generateRoomId(),
      name: roomName.trim() || "Untitled Room",
      createdAt: Date.now(),
      host: true
    };

    localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(room));

    return room;
  }

  function getCurrentRoom() {
    try {
      return JSON.parse(localStorage.getItem(ROOM_STORAGE_KEY));
    } catch {
      return null;
    }
  }

  function openRoom(room) {
    const params = new URLSearchParams({
      id: room.id,
      name: room.name
    });

    window.location.href = `room.html?${params.toString()}`;
  }

  function initializeRoom() {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get("id");
    const roomName = params.get("name");

    if (!roomId) {
      alert("No room ID provided.");
      window.location.replace("index.html");
      return;
    }

    const storedRoom = getCurrentRoom();

    const room = storedRoom?.id === roomId
      ? storedRoom
      : {
          id: roomId,
          name: roomName || "Watch Party",
          host: false
        };

    document.getElementById("roomTitle").textContent = room.name;
    document.getElementById("roomId").textContent = room.id;

    return room;
  }

  function leaveRoom() {
    if (!confirm("Are you sure you want to leave this room?")) {
      return;
    }

    const currentRoom = getCurrentRoom();
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get("id");

    if (currentRoom?.id === roomId) {
      localStorage.removeItem(ROOM_STORAGE_KEY);
    }

    window.location.replace("index.html");
  }

  window.NemorisRoom = {
    createRoom,
    getCurrentRoom,
    openRoom,
    generateRoomId,
    initializeRoom,
    leaveRoom
  };

})();
