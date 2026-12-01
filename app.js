
(() => {
  const $ = (id) => document.getElementById(id);
  const cfg = window.NOVA_CONFIG || {};

  const configured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("PASTE_") &&
    !cfg.SUPABASE_ANON_KEY.includes("PASTE_");

  const authPanel = $("authPanel");
  const appPanel = $("appPanel");

  let supabase, user;
  let roomId = null;
  let channel = null;
  let pc = null;
  let dataChannel = null;
  let deviceId = crypto.randomUUID();
  let pendingCandidates = [];
  let incoming = null;

  const rtcConfig = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" }
    ]
  };

  function msg(id, text, error = false) {
    const el = $(id);
    if (el) {
      el.textContent = text;
      el.style.color = error ? "#ff8d98" : "#65d9d0";
    }
  }

  function online(v) {
    $("netDot").classList.toggle("online", v);
    $("netText").textContent = v ? "Online" : "Offline";
  }

  window.addEventListener("online", () => online(true));
  window.addEventListener("offline", () => online(false));
  online(navigator.onLine);

  function showApp() {
    authPanel.classList.add("hidden");
    appPanel.classList.remove("hidden");
    $("userLabel").textContent = user?.email || "Signed in";
  }

  function showAuth() {
    appPanel.classList.add("hidden");
    authPanel.classList.remove("hidden");
  }

  if (!configured || !window.supabase) {
    msg(
      "authMessage",
      "প্রথমে config.js-এ Supabase URL ও Publishable/anon key বসাও।",
      true
    );
    $("signInBtn").disabled = true;
    $("signUpBtn").disabled = true;
    return;
  }

  supabase = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    }
  );

  async function restore() {
    const { data: { session } } = await supabase.auth.getSession();

    if (session) {
      user = session.user;
      showApp();
    }
  }

  restore();

  supabase.auth.onAuthStateChange((_event, session) => {
    user = session?.user || null;

    if (user) {
      showApp();
    } else {
      showAuth();
    }
  });

  // SIGN UP
  $("signUpBtn").onclick = async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || password.length < 8) {
      return msg(
        "authMessage",
        "সঠিক Email এবং অন্তত ৮ অক্ষরের Password দাও।",
        true
      );
    }

    const { error } = await supabase.auth.signUp({
      email,
      password
    });

    msg(
      "authMessage",
      error
        ? error.message
        : "Account তৈরি হয়েছে। Email confirmation চালু থাকলে inbox থেকে verify করো।",
      !!error
    );
  };

  // SIGN IN
  $("signInBtn").onclick = async () => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) {
      return msg("authMessage", error.message, true);
    }

    user = data.user;
    showApp();
    msg("authMessage", "Signed in.");
  };

  // CONNECTION UI
  function setConnected(v) {
    $("connectionState").textContent = v
      ? "Connected — direct data channel"
      : "Not connected";

    $("connectionPill").textContent = v
      ? "Connected"
      : "Waiting";

    $("connectionPill").classList.toggle("green", v);

    $("fileInput").disabled = !v;
    $("quickText").disabled = !v;
    $("sendTextBtn").disabled = !v;
    $("leaveBtn").disabled = !v;
    $("connectBtn").disabled = !roomId || v;
  }

  // CREATE ROOM
  async function makeRoom() {
    if (!user) {
      throw new Error("প্রথমে Login করো।");
    }

    const roomCode = crypto.randomUUID()
      .replace(/-/g, "")
      .slice(0, 8)
      .toUpperCase();

    const { data, error } = await supabase
      .from("device_rooms")
      .insert({
        owner_id: user.id,
        room_code: roomCode
      })
      .select("id, room_code")
      .single();

    if (error) {
      throw error;
    }

    roomId = data.id;

    displayRoom();

    msg(
      "pairMessage",
      `Room তৈরি হয়েছে। Pairing code: ${data.room_code}`
    );
  }

  function displayRoom() {
    $("roomArea").classList.remove("hidden");
    $("roomId").value = roomId;

    $("qr").innerHTML = "";

    const link =
      `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;

    if (window.QRCode) {
      new QRCode($("qr"), {
        text: link,
        width: 180,
        height: 180,
        correctLevel: QRCode.CorrectLevel.M
      });
    }

    $("connectBtn").disabled = false;

    history.replaceState(
      {},
      "",
      `${location.pathname}?room=${encodeURIComponent(roomId)}`
    );
  }

  $("createRoomBtn").onclick = async () => {
    try {
      await makeRoom();
      await subscribeRoom();

      msg(
        "pairMessage",
        "Room তৈরি হয়েছে। অন্য ডিভাইসে একই account দিয়ে sign in করে Pairing link খুলে Join করো।"
      );
    } catch (e) {
      msg("pairMessage", e.message, true);
    }
  };

  // COPY ROOM ID
  $("copyRoomBtn").onclick = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      msg("pairMessage", "Room ID copied.");
    } catch {
      msg("pairMessage", "Copy করা যায়নি। Room ID নিজে কপি করো।", true);
    }
  };

  // SHARE ROOM LINK
  $("shareRoomBtn").onclick = async () => {
    const url =
      `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "NOVA CONNECT Pairing",
          url
        });
      } catch {}
    } else {
      try {
        await navigator.clipboard.writeText(url);
        msg("pairMessage", "Pairing link copied.");
      } catch {
        msg("pairMessage", "Link copy করা যায়নি।", true);
      }
    }
  };

  // JOIN ROOM
  $("joinRoomBtn").onclick = async () => {
    try {
      const id =
        $("joinRoomId").value.trim() ||
        new URLSearchParams(location.search).get("room");

      if (!id) {
        return msg("pairMessage", "Room ID দাও।", true);
      }

      const { data, error } = await supabase
        .from("device_rooms")
        .select("id")
        .eq("id", id)
        .maybeSingle();

      if (error || !data) {
        return msg(
          "pairMessage",
          "Room পাওয়া যায়নি। দুই ডিভাইসে একই account ব্যবহার করো।",
          true
        );
      }

      roomId = data.id;
      displayRoom();

      await subscribeRoom();

      msg(
        "pairMessage",
        "Room joined. এখন Connect devices চাপো।"
      );
    } catch (e) {
      msg("pairMessage", e.message, true);
    }
  };

  const urlRoom =
    new URLSearchParams(location.search).get("room");

  if (urlRoom) {
    $("joinRoomId").value = urlRoom;
  }

  // REALTIME SUBSCRIPTION
  async function subscribeRoom() {
    if (channel) {
      await supabase.removeChannel(channel);
    }

    channel = supabase.channel(
      `nova:${roomId}`,
      {
        config: {
          private: true,
          broadcast: {
            self: false
          }
        }
      }
    );

    channel.on(
      "broadcast",
      { event: "signal" },
      async ({ payload }) => handleSignal(payload)
    );

    const status = await new Promise((resolve) => {
      channel.subscribe((s) => {
        if (s === "SUBSCRIBED") {
          resolve("ok");
        }

        if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          resolve(s);
        }
      });
    });

    if (status !== "ok") {
      throw new Error(
        "Realtime channel connect failed: " + status
      );
    }
  }

  async function sendSignal(payload) {
    if (!channel) {
      throw new Error("Pairing room channel নেই।");
    }

    const { error } = await channel.send({
      type: "broadcast",
      event: "signal",
      payload: {
        ...payload,
        from: deviceId
      }
    });

    if (error) {
      throw error;
    }
  }

  // WEBRTC PEER
  async function createPeer() {
    if (pc) {
      pc.close();
    }

    pc = new RTCPeerConnection(rtcConfig);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendSignal({
          type: "candidate",
          candidate: e.candidate.toJSON()
        }).catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      const connected =
        pc.connectionState === "connected";

      if (connected) {
        msg(
          "pairMessage",
          "দুই ডিভাইস Connected হয়েছে।"
        );
      }

      if (
        ["failed", "disconnected", "closed"]
          .includes(pc.connectionState)
      ) {
        setConnected(false);
      }
    };

    pc.ondatachannel = (e) => {
      setupDataChannel(e.channel);
    };

    return pc;
  }

  function setupDataChannel(dc) {
    dataChannel = dc;
    dc.binaryType = "arraybuffer";

    dc.onopen = () => {
      setConnected(true);
      notify("NOVA CONNECT", "ডিভাইস Connected হয়েছে।");
    };

    dc.onclose = () => {
      setConnected(false);
    };

    dc.onmessage = (e) => {
      receiveData(e.data);
    };
  }

  // CONNECT DEVICES
  $("connectBtn").onclick = async () => {
    try {
      if (!roomId) {
        throw new Error("আগে Room তৈরি বা Join করো।");
      }

      if (!channel) {
        await subscribeRoom();
      }

      await createPeer();

      dataChannel = pc.createDataChannel("nova-files", {
        ordered: true
      });

      setupDataChannel(dataChannel);

      const offer = await pc.createOffer();

      await pc.setLocalDescription(offer);

      await sendSignal({
        type: "offer",
        sdp: offer.sdp
      });

      msg(
        "pairMessage",
        "Connection offer পাঠানো হয়েছে। অন্য ডিভাইসে Room join করে Connect-এর জন্য অপেক্ষা করো।"
      );

    } catch (e) {
      msg("pairMessage", e.message, true);
    }
  };

  // HANDLE SIGNALS
  async function handleSignal(p) {
    if (!p || p.from === deviceId) {
      return;
    }

    try {
      if (p.type === "offer") {
        if (!pc) {
          await createPeer();
        }

        await pc.setRemoteDescription({
          type: "offer",
          sdp: p.sdp
        });

        for (const c of pendingCandidates) {
          await pc.addIceCandidate(c);
        }

        pendingCandidates = [];

        const answer = await pc.createAnswer();

        await pc.setLocalDescription(answer);

        await sendSignal({
          type: "answer",
          sdp: answer.sdp
        });

      } else if (p.type === "answer" && pc) {
        await pc.setRemoteDescription({
          type: "answer",
          sdp: p.sdp
        });

        for (const c of pendingCandidates) {
          await pc.addIceCandidate(c);
        }

        pendingCandidates = [];

      } else if (p.type === "candidate" && pc) {
        const c = new RTCIceCandidate(p.candidate);

        if (pc.remoteDescription) {
          await pc.addIceCandidate(c);
        } else {
          pendingCandidates.push(c);
        }
      }

    } catch (e) {
      msg(
        "pairMessage",
        "Signaling error: " + e.message,
        true
      );
    }
  }

  // DISCONNECT
  async function disconnect() {
    try {
      if (dataChannel) dataChannel.close();
      if (pc) pc.close();

      if (channel) {
        await supabase.removeChannel(channel);
      }
    } catch {}

    pc = null;
    dataChannel = null;
    channel = null;
    pendingCandidates = [];

    setConnected(false);
  }

  $("leaveBtn").onclick = disconnect;

  $("signOutBtn").onclick = async () => {
    await disconnect();
    await supabase.auth.signOut();
  };

  // FILE TRANSFER
  const CHUNK = 8 * 1024;

  function waitBuffer(dc) {
    if (dc.bufferedAmount < 512 * 1024) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      dc.bufferedAmountLowThreshold = 256 * 1024;
      dc.onbufferedamountlow = () => resolve();
    });
  }

  async function sendFile(file) {
    if (!dataChannel || dataChannel.readyState !== "open") {
      throw new Error("ডিভাইস Connected নয়।");
    }

    const id = crypto.randomUUID();
    const total = Math.ceil(file.size / CHUNK);

    dataChannel.send(JSON.stringify({
      kind: "file-start",
      id,
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      total
    }));

    for (let i = 0; i < total; i++) {
      await waitBuffer(dataChannel);

      const chunk = file.slice(
        i * CHUNK,
        Math.min(file.size, (i + 1) * CHUNK)
      );

      dataChannel.send(JSON.stringify({
        kind: "file-chunk",
        id,
        index: i,
        data: Array.from(
          new Uint8Array(await chunk.arrayBuffer())
        )
      }));

      $("progressBar").style.width =
        `${Math.round((i + 1) / total * 100)}%`;
    }

    await waitBuffer(dataChannel);

    dataChannel.send(JSON.stringify({
      kind: "file-end",
      id
    }));
  }

  $("fileInput").onchange = async (e) => {
    const list = [...e.target.files];

    if (!list.length) return;

    $("transferProgress").classList.remove("hidden");

    try {
      for (const f of list) {
        msg("transferMessage", `Sending ${f.name}...`);
        await sendFile(f);
      }

      msg("transferMessage", "সব ফাইল পাঠানো হয়েছে।");

    } catch (err) {
      msg("transferMessage", err.message, true);
    }

    e.target.value = "";
  };

  // TEXT TRANSFER
  $("sendTextBtn").onclick = () => {
    const text = $("quickText").value.trim();

    if (!text) return;

    dataChannel.send(JSON.stringify({
      kind: "text",
      text
    }));

    $("quickText").value = "";

    msg("transferMessage", "Message পাঠানো হয়েছে।");
  };

  // RECEIVE DATA
  function receiveData(raw) {
    if (typeof raw !== "string") return;

    let m;

    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }

    if (m.kind === "text") {
      addReceived("Message", m.text);
      notify("NOVA CONNECT", "নতুন Message এসেছে।");
    }

    if (m.kind === "file-start") {
      incoming = {
        id: m.id,
        name: m.name,
        size: m.size,
        type: m.type,
        total: m.total,
        chunks: []
      };

      msg(
        "transferMessage",
        `Receiving ${m.name}...`
      );
    }

    if (
      m.kind === "file-chunk" &&
      incoming &&
      incoming.id === m.id
    ) {
      incoming.chunks[m.index] =
        new Uint8Array(m.data);
    }

    if (
      m.kind === "file-end" &&
      incoming &&
      incoming.id === m.id
    ) {
      const blob = new Blob(
        incoming.chunks,
        { type: incoming.type }
      );

      const url = URL.createObjectURL(blob);

      addReceived(
        incoming.name,
        `${(incoming.size / 1024 / 1024).toFixed(2)} MB`,
        url
      );

      notify(
        "NOVA CONNECT",
        `${incoming.name} received.`
      );

      incoming = null;

      msg(
        "transferMessage",
        "ফাইল Receive সম্পন্ন।"
      );
    }
  }

  function addReceived(title, detail, url) {
    const item = document.createElement("div");
    item.className = "received-item";

    const left = document.createElement("span");
    left.textContent = `${title} — ${detail}`;

    item.append(left);

    if (url) {
      const a = document.createElement("a");
      a.href = url;
      a.download = title;
      a.textContent = "Download";
      item.append(a);
    }

    $("receivedArea").prepend(item);
  }

  // BROWSER NOTIFICATIONS
  function notify(title, body) {
    if (
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      new Notification(title, { body });
    }
  }

  $("notifyBtn").onclick = async () => {
    if (!("Notification" in window)) {
      return msg(
        "notifyMessage",
        "এই Browser Notification API সমর্থন করে না।",
        true
      );
    }

    const p = await Notification.requestPermission();

    msg(
      "notifyMessage",
      p === "granted"
        ? "Browser notifications enabled."
        : "Notification permission দেওয়া হয়নি।",
      p !== "granted"
    );
  };

  $("joinRoomBtn").disabled = false;

  // SERVICE WORKER
  if (
    "serviceWorker" in navigator &&
    location.protocol.startsWith("http")
  ) {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch(() => {});
  }

})();
