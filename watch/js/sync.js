
(() => {
  "use strict";

  let channel = null;
  let isHost = false;

  const auth = () => window.NemorisAuth?.client;

  function getCurrentSource() {
    const player = window.NemorisPlayer?.getCurrentPlayer();
    if (!player) return null;

    if (player.type === "youtube") {
      return {
        type: "youtube",
        url: `https://www.youtube.com/watch?v=${player.videoId}`
      };
    }

    if (player.type === "website") {
      return {
        type: "website",
        url: player.url
      };
    }

    return null;
  }

  async function send(event, payload) {
    if (!channel) return;

    return channel.send({
      type: "broadcast",
      event,
      payload
    });
  }

  async function shareSource(source) {
    if (!isHost || !source) return;
    await send("source", source);
  }

  async function initialize() {
    const client = auth();
    if (!client) return;

    const params = new URLSearchParams(location.search);
    const roomId = params.get("id");

    if (!roomId) return;

    const session = await window.NemorisAuth.getSession();
    if (!session?.user) return;

    const currentRoom = window.NemorisRoom?.getCurrentRoom();

    isHost = currentRoom?.id === roomId && currentRoom.host === true;

    channel = client.channel(`nemoris-watch-sync-${roomId}`, {
      config: {
        broadcast: {
          self: false
        }
      }
    });

    channel
      .on("broadcast", { event: "source" }, ({ payload }) => {
        if (isHost || !payload?.url) return;

        if (payload.type === "youtube") {
          window.NemorisPlayer?.loadYouTube(payload.url);
        }

        if (payload.type === "website") {
          window.NemorisPlayer?.loadWebsite(payload.url);
        }
      })
      .on("broadcast", { event: "request-state" }, async () => {
        if (!isHost) return;

        const source = getCurrentSource();
        if (source) await send("source", source);
      })
      .subscribe(async status => {
        if (status === "SUBSCRIBED" && !isHost) {
          await send("request-state", {});
        }

        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("WATCH sync connection:", status);
        }
      });
  }

  window.NemorisSync = {
    initialize,
    shareSource,
    isHost: () => isHost
  };

  document.addEventListener("DOMContentLoaded", initialize);

})();
