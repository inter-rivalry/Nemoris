
(() => {
  "use strict";

  let roomChannel = null;

  async function loadRoomIdentity() {
    const auth = window.NemorisAuth;
    if (!auth) return;

    try {
      const session = await auth.getSession();

      if (!session?.user) return;

      const user = session.user;

      // Get this member's NEMORIS profile
      const { data: profile, error } = await auth.client
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw error;

      const name = profile?.full_name || "NEMORIS MEMBER";

      // Update navbar identity
      const profileButton = document.querySelector(".profile-btn");
      if (profileButton) {
        profileButton.textContent = name;
      }

      // Get current room ID
      const params = new URLSearchParams(window.location.search);
      const roomId = params.get("id");

      if (!roomId) return;

      // Determine whether this member created the room
      const currentRoom = window.NemorisRoom?.getCurrentRoom();
      const isHost =
        currentRoom?.id === roomId && currentRoom.host === true;

      // Create a temporary realtime presence channel
      roomChannel = auth.client.channel(
        `nemoris-watch-room-${roomId}`,
        {
          config: {
            presence: {
              key: user.id
            }
          }
        }
      );

      // Render everyone currently in the room
      function renderParticipants(state) {
        const participantsList =
          document.getElementById("participantsList");

        if (!participantsList) return;

        const members = Object.values(state).flat();

        // One entry per account
        const uniqueMembers = new Map();

        members.forEach(member => {
          if (member.user_id) {
            uniqueMembers.set(member.user_id, member);
          }
        });

        participantsList.replaceChildren();

        const people = [...uniqueMembers.values()];

        if (people.length === 0) {
          participantsList.textContent = "Waiting for members...";
        }

        people.forEach(member => {
          const item = document.createElement("div");
          item.className = "participant";

          const avatar = document.createElement("div");
          avatar.className = "participant-avatar";
          avatar.textContent =
            (member.full_name || "N").charAt(0).toUpperCase();

          const details = document.createElement("div");

          const memberName = document.createElement("strong");
          memberName.textContent = member.full_name || "NEMORIS MEMBER";

          const role = document.createElement("span");
          role.textContent = member.is_host
            ? "Room creator"
            : "Participant";

          details.append(memberName, role);
          item.append(avatar, details);
          participantsList.appendChild(item);
        });

        const count = people.length;

        const peopleCount = document.getElementById("peopleCount");
        if (peopleCount) {
          peopleCount.textContent =
            `${count} ${count === 1 ? "MEMBER" : "MEMBERS"}`;
        }

        const viewerCount = document.getElementById("viewerCount");
        if (viewerCount) {
          viewerCount.textContent = count;
        }
      }

      // Update whenever someone joins or leaves
      roomChannel.on("presence", { event: "sync" }, () => {
        renderParticipants(roomChannel.presenceState());
      });

      // Join the room's temporary presence
      roomChannel.subscribe(async status => {
        if (status === "SUBSCRIBED") {
          const { error: trackError } = await roomChannel.track({
            user_id: user.id,
            full_name: name,
            is_host: isHost
          });

          if (trackError) {
            console.error("WATCH presence error:", trackError);
          }
        }

        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("WATCH room presence connection:", status);
        }
      });

    } catch (error) {
      console.error("WATCH identity error:", error);
    }
  }

  document.addEventListener("DOMContentLoaded", loadRoomIdentity);
})();
