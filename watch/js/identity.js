(() => {
  "use strict";

  async function loadRoomIdentity() {
    const auth = window.NemorisAuth;
    if (!auth) return;

    try {
      const session = await auth.getSession();
      if (!session?.user) return;

      const { data: profile, error } = await auth.client
        .from("profiles")
        .select("full_name")
        .eq("id", session.user.id)
        .maybeSingle();

      if (error) throw error;

      const name = profile?.full_name || "NEMORIS MEMBER";

      // Update the top-right profile button
      const profileButton = document.querySelector(".profile-btn");
      if (profileButton) {
        profileButton.textContent = name;
      }

      // Update the current participant in the People panel
      const participantsList =
        document.getElementById("participantsList");

      if (participantsList) {
        const nameElement = participantsList.querySelector("strong");
        if (nameElement && nameElement.textContent.trim() === "You") {
          nameElement.textContent = name;
        }

        const avatar = participantsList.firstElementChild;
        if (avatar) {
          avatar.textContent = name.charAt(0).toUpperCase();
        }
      }

    } catch (error) {
      console.error("WATCH identity error:", error);
    }
  }

  document.addEventListener("DOMContentLoaded", loadRoomIdentity);
})();
