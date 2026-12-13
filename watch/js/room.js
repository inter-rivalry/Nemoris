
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

  window.NemorisRoom = {
    createRoom,
    getCurrentRoom,
    openRoom,
    generateRoomId
  };
})();
