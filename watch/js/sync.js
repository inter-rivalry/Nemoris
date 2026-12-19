
(() => {
  "use strict";

  let channel = null;
  let isHost = false;
  let applyingRemote = false;
  let syncTimer = null;
  let lastSource = null;

  const player = () => window.NemorisPlayer;
  const client = () => window.NemorisAuth?.client;

  // Send events through Supabase Realtime
  function send(event, payload) {
    if (!channel) return;

    // Participants can request the current state.
    // Only the host can send playback/source updates.
    if (event !== "request-state" && !isHost) return;

    return channel.send({
      type: "broadcast",
      event,
      payload
    });
  }

  function getSource() {
    const current = player()?.getCurrentPlayer();

    if (!current) return null;

    if (current.type === "youtube") {
      return {
        type: "youtube",
        url: `https://www.youtube.com/watch?v=${current.videoId}`
      };
    }

    if (current.type === "website") {
      return {
        type: "website",
        url: current.url
      };
    }

    return null;
  }

  // Load a source received from the host
  async function loadRemoteSource(payload) {
    if (!payload?.url) return;

    applyingRemote = true;

    try {
      if (payload.type === "youtube") {
        await player().loadYouTube(payload.url, {
          autoplay: false,
          startSeconds: payload.time || 0
        });
      } else if (payload.type === "website") {
        player().loadWebsite(payload.url);
      }

      lastSource = payload.url;
    } catch (error) {
      console.error("Remote source loading failed:", error);
    }

    setTimeout(() => {
      applyingRemote = false;
    }, 2000);
  }

  // Receive playback updates
  function handleRemoteEvent({ payload }) {
    if (!payload || applyingRemote) return;

    const p = player();

    if (payload.action === "play") {
      p.seekTo(payload.time || 0);
      p.play();
    }

    if (payload.action === "pause") {
      p.seekTo(payload.time || 0);
      p.pause();
    }

    if (payload.action === "seek") {
      p.seekTo(payload.time || 0);
    }

    // Website playback cannot be controlled universally.
  }

  // Host sends current state to a late participant
  function sendCurrentState() {
    if (!isHost) return;

    const source = getSource();
    if (!source) return;

    send("source", {
      ...source,
      time: player().getCurrentTime?.() || 0
    });

    if (source.type === "youtube") {
      send("playback", {
        action: player().getPlayerState() === 1 ? "play" : "pause",
        time: player().getCurrentTime()
      });
    }
  }

  async function initialize() {
    const supabase = client();
    if (!supabase || !player()) return;

    const params = new URLSearchParams(location.search);
    const roomId = params.get("id");

    if (!roomId) return;

    const session = await window.NemorisAuth.getSession();
    if (!session?.user) return;

    const currentRoom = window.NemorisRoom?.getCurrentRoom();

    isHost =
      currentRoom?.id === roomId &&
      currentRoom.host === true;

    channel = supabase.channel(
      `nemoris-watch-sync-${roomId}`,
      {
        config: {
          broadcast: {
            self: false
          }
        }
      }
    );

    channel
      .on("broadcast", { event: "source" }, ({ payload }) => {
        if (!isHost) loadRemoteSource(payload);
      })

      .on("broadcast", { event: "playback" }, handleRemoteEvent)

      .on("broadcast", { event: "request-state" }, () => {
        sendCurrentState();
      })

      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          if (!isHost) {
            send("request-state", {});
          }
        }
      });

    // Host playback events
    player().setStateChangeHandler(state => {
      if (!isHost || applyingRemote) return;

      if (state === 1) {
        send("playback", {
          action: "play",
          time: player().getCurrentTime()
        });
      }

      if (state === 2) {
        send("playback", {
          action: "pause",
          time: player().getCurrentTime()
        });
      }
    });

    // Periodically synchronize YouTube playback position
    if (isHost) {
      syncTimer = setInterval(() => {
        const source = getSource();

        if (!source || source.type !== "youtube") return;
        if (!player().isYouTubeReady()) return;

        send("playback", {
          action: "sync",
          time: player().getCurrentTime(),
          playing: player().getPlayerState() === 1
        });
      }, 3000);
    }
  }

  // Host shares a newly selected source
  function shareSource(source) {
    if (!isHost || !source?.url || applyingRemote) return;

    const type = source.type ||
      (source.url.includes("youtube.com") ||
       source.url.includes("youtu.be")
        ? "youtube"
        : "website");

    send("source", {
      type,
      url: source.url,
      time: 0
    });

    lastSource = source.url;
  }

  window.NemorisSync = {
    initialize,
    shareSource,
    isHost: () => isHost
  };

  document.addEventListener("DOMContentLoaded", initialize);
})();
