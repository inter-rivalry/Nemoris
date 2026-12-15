(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";

  const authClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  const profileButton = document.querySelector(".profile-btn");

  function updateProfile(session) {
    if (!profileButton) return;

    if (session?.user) {
      const email = session.user.email || "MEMBER";
      profileButton.textContent = email.split("@")[0].toUpperCase();
      profileButton.dataset.authenticated = "true";
    } else {
      profileButton.textContent = "GUEST";
      profileButton.dataset.authenticated = "false";
    }
  }

  async function initializeAuth() {
    const { data, error } = await authClient.auth.getSession();

    if (error) {
      console.error("WATCH authentication error:", error.message);
      updateProfile(null);
      return;
    }

    updateProfile(data.session);

    authClient.auth.onAuthStateChange((_event, session) => {
      updateProfile(session);
    });
  }

  window.NemorisAuth = {
    client: authClient,
    initialize: initializeAuth,
    getSession: async () => {
      const { data, error } = await authClient.auth.getSession();
      if (error) throw error;
      return data.session;
    }
  };

  initializeAuth();
})();
