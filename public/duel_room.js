/**
 * 線上多人對戰房間與即時觀戰大廳 (duel_room.js)
 * 架構：
 *   1. WebRTC 點對點直連 (PeerJS 公用信令 + Google STUN)，100% 支援 GitHub Pages 純靜態跨裝置／跨網路連線，零後端伺服器成本
 *   2. 同步內建 BroadcastChannel 同機多視窗高速通道（透過封包 ID 自動去重，本機開多分頁或離線環境亦能 0 延遲連線測試）
 *   3. 支援玩家自訂名稱、自選牌組代表卡圖示即時同步、房主自由指派「誰與誰對戰」及「誰觀戰」、賽後回房換備牌再戰
 */
(function () {
  'use strict';

  const PEERJS_CDNS = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'
  ];
  const P2P_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  const PEER_PREFIX = 'ygo-tools-v1-room-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  const localClientId = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  let pktSeq = 0;
  const seenPktIds = new Set();
  const seenPktQueue = [];

  let peerJsLoadPromise = null;
  let isOverlayOpen = false;
  let joinCodeInputVal = '';
  let netStatusText = '';
  let isConnecting = false;
  let unloadNotified = false;
  let guestLeftCurrentDuel = false;

  // 網路連線實體
  let activeRole = null; // null | 'host' | 'guest'
  let activeRoomCode = '';
  let peerInstance = null;
  let hostConn = null; // guest -> host PeerJS DataConnection
  const guestConns = new Map(); // clientId -> PeerJS DataConnection (on host)
  let bcChannel = null; // BroadcastChannel 同機多分頁備援與加速通道

  // 房主端私密保存每位成員完整牌組（避免在大廳廣播時洩漏對手牌組明細）
  const hostMemberDecks = new Map(); // clientId -> fullDeck

  // 同步房間大廳狀態
  let roomState = null;
  /*
    roomState = {
      roomCode: 'K7M4P9',
      hostId: 'u_...',
      status: 'lobby' | 'dueling',
      duelistAId: 'u_...',
      duelistBId: 'u_...' | null,
      members: [
        {
          clientId,
          name,
          isHost,
          deckSummary: { name, coverCardId, mainCount, extraCount, sideCount }
        }
      ],
      chat: [ { sys: boolean, who?: string, text: string } ]
    }
  */

  function getApp() {
    return window.ygoApp || null;
  }

  function isTw() {
    const app = getApp();
    return !app || app.state.currentLang === 'zh_tw';
  }

  function t(tw, cn) {
    return isTw() ? tw : cn;
  }

  function esc(str) {
    const app = getApp();
    if (app && app.escapeHtml) return app.escapeHtml(String(str ?? ''));
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const app = getApp();
    if (app && app.showToast) app.showToast(msg);
  }

  // 支援 BigInt 的 JSON 序列化 / 反序列化（確保 ygopro-core 的 64-bit description / race / opcodes 跨網路無損傳輸）
  function safeStringify(obj) {
    return JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? { __ygo_bi: v.toString() } : v));
  }

  function safeParse(raw) {
    if (typeof raw !== 'string') return raw;
    return JSON.parse(raw, (_, v) => {
      if (v && typeof v === 'object' && typeof v.__ygo_bi === 'string') {
        return BigInt(v.__ygo_bi);
      }
      return v;
    });
  }

  function nextPktId() {
    pktSeq += 1;
    return `${localClientId}_${pktSeq}_${Date.now().toString(36)}`;
  }

  function markPacketSeen(pktId) {
    if (!pktId) return true;
    if (seenPktIds.has(pktId)) return false;
    seenPktIds.add(pktId);
    seenPktQueue.push(pktId);
    if (seenPktQueue.length > 600) {
      const old = seenPktQueue.shift();
      seenPktIds.delete(old);
    }
    return true;
  }

  function generateRoomCode() {
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  function ensurePeerJsLoaded() {
    if (typeof window.Peer !== 'undefined') return Promise.resolve(true);
    if (!peerJsLoadPromise) {
      peerJsLoadPromise = new Promise((resolve) => {
        let idx = 0;
        const tryNext = () => {
          if (typeof window.Peer !== 'undefined') {
            resolve(true);
            return;
          }
          if (idx >= PEERJS_CDNS.length) {
            console.warn('PeerJS 所有 CDN 均無法連線，將退回本機 BroadcastChannel 模式');
            peerJsLoadPromise = null;
            resolve(false);
            return;
          }
          const url = PEERJS_CDNS[idx++];
          const sc = document.createElement('script');
          sc.src = url;
          sc.async = true;
          sc.onload = () => {
            if (typeof window.Peer !== 'undefined') resolve(true);
            else tryNext();
          };
          sc.onerror = () => {
            try { sc.remove(); } catch (e) {}
            tryNext();
          };
          document.head.appendChild(sc);
        };
        tryNext();
      });
    }
    return peerJsLoadPromise;
  }

  function getLocalSerializedDeck() {
    const app = getApp();
    if (!app || !app.state || !app.state.deck) {
      return {
        name: t('預設牌組', '预设卡组'),
        coverCardId: 0,
        main: [],
        extra: [],
        side: []
      };
    }
    const d = app.state.deck;
    const covId = app.getDeckCoverCardId ? app.getDeckCoverCardId(d) : Number(d.coverCardId || 0);
    const covArtId = (covId > 0 && app.getDeckArtId) ? app.getDeckArtId(covId, d) : covId;
    const altArts = (d.altArts && typeof d.altArts === 'object') ? { ...d.altArts } : {};
    return {
      id: d.id,
      name: d.name || t('我的牌組', '我的卡组'),
      coverCardId: covId,
      coverArtId: covArtId,
      altArts,
      main: (d.main || []).map(i => ({ id: Number(i.id), count: Number(i.count || 1) })),
      extra: (d.extra || []).map(i => ({ id: Number(i.id), count: Number(i.count || 1) })),
      side: (d.side || []).map(i => ({ id: Number(i.id), count: Number(i.count || 1) }))
    };
  }

  function summarizeDeck(fullDeck) {
    const sum = (arr) => (arr || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const covId = Number((fullDeck && fullDeck.coverCardId) || 0);
    const covArtId = Number((fullDeck && fullDeck.coverArtId) || (fullDeck && fullDeck.altArts && fullDeck.altArts[String(covId)]) || covId);
    return {
      name: (fullDeck && fullDeck.name) || t('未命名牌組', '未命名卡组'),
      coverCardId: covArtId,
      mainCount: sum(fullDeck && fullDeck.main),
      extraCount: sum(fullDeck && fullDeck.extra),
      sideCount: sum(fullDeck && fullDeck.side)
    };
  }

  function getLocalPlayerName() {
    const app = getApp();
    return (app && app.getPlayerName) ? app.getPlayerName() : t('決鬥者', '决斗者');
  }

  function getCardThumbHtml(cardId, clsName = '') {
    const app = getApp();
    const numId = Number(cardId || 0);
    if (numId > 0 && app && app.getCardImageUrls) {
      const url = app.getCardImageUrls(numId)[0];
      return `<img class="${clsName}" src="${url}" alt="" onerror="window.handleImageError && window.handleImageError(this, ${numId})">`;
    }
    return `<div class="droom-cover-fallback"></div>`;
  }

  // ================= 封包收發核心 =================
  function setupBroadcastChannel(roomCode) {
    if (bcChannel) {
      try { bcChannel.close(); } catch (e) {}
      bcChannel = null;
    }
    if (typeof BroadcastChannel !== 'undefined' && roomCode) {
      bcChannel = new BroadcastChannel('ygo_room_bc_' + roomCode);
      bcChannel.onmessage = (ev) => {
        try {
          const env = safeParse(ev.data);
          handleIncomingEnvelope(env, null);
        } catch (err) {
          console.warn('[DuelRoom BC parse error]', err);
        }
      };
    }
  }

  function sendViaPeerConn(conn, serialized) {
    if (!conn) return false;
    if (conn.open) {
      try {
        conn.send(serialized);
        return true;
      } catch (e) {
        return false;
      }
    }
    if (!conn._ygoSendQueue) conn._ygoSendQueue = [];
    if (conn._ygoSendQueue.length < 120) {
      conn._ygoSendQueue.push(serialized);
    }
    return false;
  }

  function flushPeerConnQueue(conn) {
    if (!conn || !conn.open || !Array.isArray(conn._ygoSendQueue)) return;
    while (conn._ygoSendQueue.length > 0) {
      const msg = conn._ygoSendQueue.shift();
      try { conn.send(msg); } catch (e) {}
    }
  }

  function sendEnvelopeFromHost(targetClientIdOrNull, type, payload) {
    if (activeRole !== 'host') return;
    const env = {
      pktId: nextPktId(),
      roomCode: activeRoomCode,
      from: localClientId,
      to: targetClientIdOrNull || '*',
      type,
      payload
    };
    markPacketSeen(env.pktId);
    const serialized = safeStringify(env);

    if (targetClientIdOrNull) {
      if (targetClientIdOrNull === localClientId) {
        handleIncomingEnvelope(env, null);
        return;
      }
      const conn = guestConns.get(targetClientIdOrNull);
      const sentP2p = sendViaPeerConn(conn, serialized);
      // 優先透過 WebRTC P2P DataChannel 點對點傳送；僅當 P2P 尚未連通時才透過同機 BroadcastChannel 備援
      if (!sentP2p && bcChannel) {
        try { bcChannel.postMessage(serialized); } catch (e) {}
      }
      return;
    }

    let expectedGuests = roomState ? roomState.members.filter(m => m.clientId !== localClientId).length : 0;
    let p2pSentCount = 0;
    for (const [, conn] of guestConns.entries()) {
      if (sendViaPeerConn(conn, serialized)) {
        p2pSentCount += 1;
      }
    }
    if (bcChannel && p2pSentCount < expectedGuests) {
      try { bcChannel.postMessage(serialized); } catch (e) {}
    }
  }

  function sendEnvelopeToHost(type, payload) {
    if (activeRole !== 'guest' || !activeRoomCode) return;
    const env = {
      pktId: nextPktId(),
      roomCode: activeRoomCode,
      from: localClientId,
      to: (roomState && roomState.hostId) ? roomState.hostId : 'HOST',
      type,
      payload
    };
    markPacketSeen(env.pktId);
    const serialized = safeStringify(env);
    const sentP2p = sendViaPeerConn(hostConn, serialized);
    if (!sentP2p && bcChannel) {
      try { bcChannel.postMessage(serialized); } catch (e) {}
    }
  }

  function handleIncomingEnvelope(env, peerConn) {
    if (!env || env.roomCode !== activeRoomCode) return;
    if (env.from === localClientId) return;
    if (env.to && env.to !== '*' && env.to !== localClientId && !(activeRole === 'host' && env.to === 'HOST')) {
      return;
    }
    if (!markPacketSeen(env.pktId)) return;

    if (activeRole === 'host') {
      if (peerConn && env.from) {
        guestConns.set(env.from, peerConn);
      }
      handleHostReceive(env.from, env.type, env.payload);
    } else if (activeRole === 'guest') {
      handleGuestReceive(env.from, env.type, env.payload);
    }
  }

  // ================= 房主端房間管理邏輯 =================
  function pushRoomSysChat(textTw, textCn) {
    if (!roomState) return;
    roomState.chat.push({ sys: true, text: t(textTw, textCn) });
    if (roomState.chat.length > 60) roomState.chat.shift();
  }

  function broadcastRoomState() {
    if (activeRole !== 'host' || !roomState) return;
    sendEnvelopeFromHost(null, 'ROOM_STATE_SYNC', roomState);
    renderRoomOverlay();
    renderFloatingRoomPill();
  }

  function handleHostReceive(fromId, type, payload) {
    if (!roomState) return;

    if (type === 'JOIN_REQ') {
      const pName = String((payload && payload.name) || '決鬥者').trim().slice(0, 18) || '決鬥者';
      const fullDeck = (payload && payload.deck) || { name: '牌組', coverCardId: 0, main: [], extra: [], side: [] };
      hostMemberDecks.set(fromId, fullDeck);

      const exist = roomState.members.find(m => m.clientId === fromId);
      if (exist) {
        exist.name = pName;
        exist.deckSummary = summarizeDeck(fullDeck);
      } else {
        roomState.members.push({
          clientId: fromId,
          name: pName,
          isHost: false,
          deckSummary: summarizeDeck(fullDeck)
        });
        // 若選手 2 席位尚空且目前在大廳等待中，自動將第一位進房的玩家放入選手 2，其餘自動列為觀戰！
        if (!roomState.duelistBId && roomState.duelistAId !== fromId && roomState.status === 'lobby') {
          roomState.duelistBId = fromId;
          pushRoomSysChat(`「${pName}」加入了房間，已自動排入對戰席（選手 2）`, `「${pName}」加入了房间，已自动排入对战席（选手 2）`);
        } else {
          pushRoomSysChat(`「${pName}」加入了房間（目前為觀戰席）`, `「${pName}」加入了房间（当前为观战席）`);
        }
        toast(t(`玩家「${pName}」已加入房間！`, `玩家「${pName}」已加入房间！`));
      }
      broadcastRoomState();

      // 若房間正在對戰中，僅對「非出戰選手」的新加入觀戰者同步觀戰盤面（避免選手的 WebRTC 二次握手被誤判為觀戰者！）
      const isActiveDuelist = fromId === roomState.duelistAId || fromId === roomState.duelistBId;
      if (!isActiveDuelist && roomState.status === 'dueling' && window.ygoDuel && typeof window.ygoDuel.sendFullSnapshotToSpectator === 'function') {
        window.ygoDuel.sendFullSnapshotToSpectator(fromId);
      }
      return;
    }

    if (type === 'UPDATE_PROFILE') {
      const m = roomState.members.find(x => x.clientId === fromId);
      if (!m) return;
      if (payload && payload.name) {
        m.name = String(payload.name).trim().slice(0, 18) || m.name;
      }
      if (payload && payload.deck) {
        hostMemberDecks.set(fromId, payload.deck);
        m.deckSummary = summarizeDeck(payload.deck);
      }
      broadcastRoomState();
      return;
    }

    if (type === 'CHAT_MSG') {
      const m = roomState.members.find(x => x.clientId === fromId);
      const txt = String((payload && payload.text) || '').trim().slice(0, 140);
      if (m && txt) {
        roomState.chat.push({ sys: false, who: m.name, text: txt });
        if (roomState.chat.length > 60) roomState.chat.shift();
        broadcastRoomState();
      }
      return;
    }

    if (type === 'LEAVE_ROOM') {
      removeGuestMember(fromId);
      return;
    }

    if (type === 'REQUEST_SPECTATE_SYNC') {
      if (roomState.status === 'dueling' && window.ygoDuel && typeof window.ygoDuel.sendFullSnapshotToSpectator === 'function') {
        window.ygoDuel.sendFullSnapshotToSpectator(fromId);
      }
      return;
    }

    if (type === 'DUEL_CLIENT_PACKET') {
      if (window.ygoDuel && typeof window.ygoDuel.receiveRoomClientPacket === 'function') {
        window.ygoDuel.receiveRoomClientPacket(fromId, payload);
      }
    }
  }

  function removeGuestMember(clientId, deferConnCloseMs = 0) {
    if (!roomState || clientId === localClientId) return;
    const idx = roomState.members.findIndex(m => m.clientId === clientId);
    if (idx === -1) return;
    const removed = roomState.members[idx];
    roomState.members.splice(idx, 1);
    hostMemberDecks.delete(clientId);
    const conn = guestConns.get(clientId);
    if (conn) {
      guestConns.delete(clientId);
      if (deferConnCloseMs > 0) {
        setTimeout(() => {
          try { conn.close(); } catch (e) {}
        }, deferConnCloseMs);
      } else {
        try { conn.close(); } catch (e) {}
      }
    }
    const wasDueling = roomState.status === 'dueling';
    if (roomState.duelistAId === clientId) roomState.duelistAId = null;
    if (roomState.duelistBId === clientId) roomState.duelistBId = null;
    pushRoomSysChat(`「${removed.name}」離開了房間`, `「${removed.name}」离开了房间`);
    if (wasDueling && window.ygoDuel && typeof window.ygoDuel.handleRoomMemberDisconnected === 'function') {
      window.ygoDuel.handleRoomMemberDisconnected(clientId);
    }
    broadcastRoomState();
  }

  function assignMemberRole(targetClientId, seat) {
    if (activeRole !== 'host' || !roomState || roomState.status !== 'lobby') return;
    const m = roomState.members.find(x => x.clientId === targetClientId);
    if (!m) return;

    if (seat === 'A') {
      if (roomState.duelistBId === targetClientId) {
        roomState.duelistBId = roomState.duelistAId;
      }
      roomState.duelistAId = targetClientId;
      pushRoomSysChat(`房主將「${m.name}」設為對戰選手 1`, `房主将「${m.name}」设为对战选手 1`);
    } else if (seat === 'B') {
      if (roomState.duelistAId === targetClientId) {
        roomState.duelistAId = roomState.duelistBId;
      }
      roomState.duelistBId = targetClientId;
      pushRoomSysChat(`房主選擇與「${m.name}」對戰（設為選手 2）`, `房主选择与「${m.name}」对战（设为选手 2）`);
    } else if (seat === 'SPEC') {
      if (roomState.duelistAId === targetClientId) roomState.duelistAId = null;
      if (roomState.duelistBId === targetClientId) roomState.duelistBId = null;
      pushRoomSysChat(`房主將「${m.name}」設為觀戰者`, `房主将「${m.name}」设为观战者`);
    }
    broadcastRoomState();
  }

  function kickMember(targetClientId) {
    if (activeRole !== 'host' || !roomState || targetClientId === localClientId) return;
    sendEnvelopeFromHost(targetClientId, 'KICKED', {});
    // 延後 150ms 關閉 WebRTC DataChannel，確保 KICKED 通知先完整送達對方
    removeGuestMember(targetClientId, 150);
  }

  // ================= 房客／觀戰端接收邏輯 =================
  let joinWaitTimer = null;
  let peerUnavailableTimer = null;

  function handleGuestReceive(fromId, type, payload) {
    if (type === 'ROOM_STATE_SYNC') {
      if (joinWaitTimer) {
        clearTimeout(joinWaitTimer);
        joinWaitTimer = null;
      }
      if (peerUnavailableTimer) {
        clearTimeout(peerUnavailableTimer);
        peerUnavailableTimer = null;
      }
      isConnecting = false;
      roomState = payload;
      if (roomState && roomState.status === 'lobby') {
        guestLeftCurrentDuel = false;
      }
      netStatusText = (hostConn && hostConn.open)
        ? t('P2P WebRTC 點對點已直連', 'P2P WebRTC 点对点已直连')
        : t('已連線至房間', '已连接至房间');
      renderRoomOverlay();
      renderFloatingRoomPill();
      return;
    }

    if (type === 'KICKED') {
      toast(t('您已被房主移出房間', '您已被房主移出房间'));
      const hadDuel = Boolean(document.getElementById('mdDuelRoot')?.classList.contains('active'));
      if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
        window.ygoDuel.close(true);
      }
      teardownRoomConnection();
      openRoomOverlay(hadDuel);
      return;
    }

    if (type === 'ROOM_CLOSED') {
      toast(t('房主已解散房間', '房主已解散房间'));
      const hadDuel = Boolean(document.getElementById('mdDuelRoot')?.classList.contains('active'));
      if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
        window.ygoDuel.close(true);
      }
      teardownRoomConnection();
      openRoomOverlay(hadDuel);
      return;
    }

    if (type === 'DUEL_RETURN_LOBBY') {
      guestLeftCurrentDuel = false;
      const hadDuel = Boolean(document.getElementById('mdDuelRoot')?.classList.contains('active'));
      if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
        window.ygoDuel.close(true);
      }
      openRoomOverlay(hadDuel);
      return;
    }

    if (type === 'DUEL_HOST_PACKET') {
      // 房客／觀戰者已主動返回大廳時，忽略本局後續推播，避免被強行拉回決鬥畫面
      if (guestLeftCurrentDuel) {
        return;
      }
      const hadRoom = isOverlayOpen;
      if (hadRoom) {
        closeRoomOverlayKeepConnection(true);
      }
      if (window.ygoDuel && typeof window.ygoDuel.applyRemoteHostPacket === 'function') {
        window.ygoDuel.applyRemoteHostPacket(payload, buildGuestDuelBridge(), hadRoom);
      }
    }
  }

  function buildGuestDuelBridge() {
    return {
      roomCode: activeRoomCode,
      localClientId,
      sendToHost: (duelPayload) => {
        sendEnvelopeToHost('DUEL_CLIENT_PACKET', duelPayload);
      },
      onReturnToRoom: (opts) => {
        guestLeftCurrentDuel = true;
        const fromPopState = Boolean(opts && opts.fromPopState);
        const hadDuel = Boolean((opts && opts.hadDuel) || document.getElementById('mdDuelRoot')?.classList.contains('active'));
        if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
          window.ygoDuel.close(true);
        }
        if (fromPopState) {
          openRoomOverlay(false);
          setTimeout(() => {
            if (isOverlayOpen) {
              const app = getApp();
              if (app && typeof app.pushNavLayer === 'function') app.pushNavLayer('duelRoom', false);
            }
          }, 0);
        } else {
          openRoomOverlay(hadDuel);
        }
      }
    };
  }

  // ================= 建立房間、加入房間、斷線清理 =================
  function teardownRoomConnection() {
    if (joinWaitTimer) {
      clearTimeout(joinWaitTimer);
      joinWaitTimer = null;
    }
    if (peerUnavailableTimer) {
      clearTimeout(peerUnavailableTimer);
      peerUnavailableTimer = null;
    }
    let sentGoodbye = false;
    if (activeRole === 'host' && activeRoomCode) {
      sendEnvelopeFromHost(null, 'ROOM_CLOSED', {});
      sentGoodbye = true;
      if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
        window.ygoDuel.close();
      }
    } else if (activeRole === 'guest' && activeRoomCode) {
      sendEnvelopeToHost('LEAVE_ROOM', {});
      sentGoodbye = true;
      if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
        window.ygoDuel.close();
      }
    }
    const connsToClose = Array.from(guestConns.values());
    guestConns.clear();
    hostMemberDecks.clear();
    const oldHostConn = hostConn;
    hostConn = null;
    const oldPeer = peerInstance;
    peerInstance = null;
    const oldBc = bcChannel;
    bcChannel = null;
    if (oldBc) {
      try { oldBc.onmessage = null; } catch (e) {}
    }

    const finalizeClose = () => {
      for (const conn of connsToClose) {
        try { conn.close(); } catch (e) {}
      }
      if (oldHostConn) {
        try { oldHostConn.close(); } catch (e) {}
      }
      if (oldPeer) {
        try { oldPeer.destroy(); } catch (e) {}
      }
      if (oldBc) {
        try { oldBc.close(); } catch (e) {}
      }
    };
    if (sentGoodbye && (connsToClose.length > 0 || oldHostConn || oldPeer || oldBc)) {
      // 延後 150ms 關閉 WebRTC DataChannel / Peer，確保 ROOM_CLOSED 或 LEAVE_ROOM 封包先完整送達對方
      setTimeout(finalizeClose, 150);
    } else {
      finalizeClose();
    }

    activeRole = null;
    activeRoomCode = '';
    roomState = null;
    isConnecting = false;
    unloadNotified = false;
    guestLeftCurrentDuel = false;
    netStatusText = '';
    renderFloatingRoomPill();
  }

  async function createRoom(retryCount = 0) {
    if (isConnecting) return;
    teardownRoomConnection();
    isConnecting = true;
    netStatusText = t('正在建立線上房間...', '正在建立线上房间...');
    renderRoomOverlay();

    const code = generateRoomCode();
    activeRole = 'host';
    activeRoomCode = code;
    setupBroadcastChannel(code);

    const myName = getLocalPlayerName();
    const myDeck = getLocalSerializedDeck();
    hostMemberDecks.set(localClientId, myDeck);

    roomState = {
      roomCode: code,
      hostId: localClientId,
      status: 'lobby',
      matchFormat: 'BO1',
      duelistAId: localClientId,
      duelistBId: null,
      members: [
        {
          clientId: localClientId,
          name: myName,
          isHost: true,
          deckSummary: summarizeDeck(myDeck)
        }
      ],
      chat: [
        {
          sys: true,
          text: t(
            `房間 [${code}] 已建立！將房號或邀請連結分享給朋友即可加入對戰或觀戰。`,
            `房间 [${code}] 已建立！将房号或邀请链接分享给朋友即可加入对战或观战。`
          )
        }
      ]
    };

    const hasPeerJs = await ensurePeerJsLoaded();
    if (hasPeerJs && activeRole === 'host' && activeRoomCode === code) {
      try {
        const peer = new window.Peer(PEER_PREFIX + code, {
          config: {
            iceServers: P2P_ICE_SERVERS
          }
        });
        peerInstance = peer;

        peer.on('open', () => {
          isConnecting = false;
          netStatusText = t('P2P WebRTC 點對點連線就緒', 'P2P WebRTC 点对点连线就绪');
          renderRoomOverlay();
          renderFloatingRoomPill();
        });

        peer.on('connection', (conn) => {
          conn.on('open', () => {
            flushPeerConnQueue(conn);
            if (roomState) {
              try {
                const syncEnv = {
                  pktId: nextPktId(),
                  roomCode: activeRoomCode,
                  from: localClientId,
                  to: '*',
                  type: 'ROOM_STATE_SYNC',
                  payload: roomState
                };
                markPacketSeen(syncEnv.pktId);
                conn.send(safeStringify(syncEnv));
              } catch (e) {}
            }
          });
          conn.on('data', (raw) => {
            try {
              const env = safeParse(raw);
              handleIncomingEnvelope(env, conn);
            } catch (e) {}
          });
          conn.on('close', () => {
            for (const [cid, c] of guestConns.entries()) {
              if (c === conn) {
                removeGuestMember(cid);
                break;
              }
            }
          });
        });

        peer.on('error', (err) => {
          if (err && err.type === 'unavailable-id' && retryCount < 3) {
            // 房號碰撞，自動換新房號重試（上限 3 次避免無限遞迴）
            isConnecting = false;
            createRoom(retryCount + 1);
            return;
          }
          console.warn('[DuelRoom Peer Host warning]', err);
          isConnecting = false;
          netStatusText = t('區域／同機通道就緒', '局域／同机通道就绪');
          renderRoomOverlay();
        });
      } catch (e) {
        isConnecting = false;
        netStatusText = t('區域／同機通道就緒', '局域／同机通道就绪');
      }
    } else {
      isConnecting = false;
      netStatusText = t('同機多視窗通道就緒', '同机多视窗通道就绪');
    }

    renderRoomOverlay();
    renderFloatingRoomPill();
  }

  async function joinRoomByCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      toast(t('請輸入正確的 6 碼房間代碼', '请输入正确的 6 码房间代码'));
      return;
    }
    if (isConnecting) return;

    teardownRoomConnection();
    isConnecting = true;
    activeRole = 'guest';
    activeRoomCode = code;
    joinCodeInputVal = code;
    netStatusText = t(`正在連線至房間 ${code}...`, `正在连接至房间 ${code}...`);
    setupBroadcastChannel(code);
    renderRoomOverlay();

    const sendJoinHello = () => {
      sendEnvelopeToHost('JOIN_REQ', {
        name: getLocalPlayerName(),
        deck: getLocalSerializedDeck()
      });
    };

    // 先透過同機 BroadcastChannel 立即發送一次（同瀏覽器多分頁 1ms 秒連！）
    sendJoinHello();

    // 同時啟動 WebRTC PeerJS 跨裝置／跨網路直連
    const hasPeerJs = await ensurePeerJsLoaded();
    if (hasPeerJs && activeRole === 'guest' && activeRoomCode === code) {
      try {
        const peer = new window.Peer({
          config: {
            iceServers: P2P_ICE_SERVERS
          }
        });
        peerInstance = peer;

        peer.on('open', () => {
          if (activeRole !== 'guest' || activeRoomCode !== code) return;
          const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
          hostConn = conn;
          conn.on('open', () => {
            netStatusText = t('P2P WebRTC 點對點已直連', 'P2P WebRTC 点对点已直连');
            flushPeerConnQueue(conn);
            sendJoinHello();
            renderRoomOverlay();
          });
          conn.on('data', (raw) => {
            try {
              const env = safeParse(raw);
              handleIncomingEnvelope(env, conn);
            } catch (e) {}
          });
          conn.on('close', () => {
            if (activeRole === 'guest' && roomState) {
              toast(t('與房主的連線已中斷', '与房主的连接已中断'));
              const hadDuel = Boolean(document.getElementById('mdDuelRoot')?.classList.contains('active'));
              if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
                window.ygoDuel.close(true);
              }
              teardownRoomConnection();
              openRoomOverlay(hadDuel);
            }
          });
        });

        peer.on('error', (err) => {
          console.warn('[DuelRoom Peer Guest error]', err);
          if (!roomState) {
            // 若同機 BroadcastChannel 仍在運作，保留其連線機會，改由逾時計時器或手動取消統一收尾
            if (bcChannel && err && err.type !== 'peer-unavailable') {
              netStatusText = t('P2P 伺服器異常，嘗試區域／同機連線...', 'P2P 服务器异常，尝试局域／同机连线...');
              renderRoomOverlay();
              return;
            }
            if (!bcChannel || (err && err.type === 'peer-unavailable')) {
              // 給同機 BroadcastChannel 一個短暫緩衝再回報失敗（並檢查房號是否仍為此次嘗試）
              if (peerUnavailableTimer) {
                clearTimeout(peerUnavailableTimer);
                peerUnavailableTimer = null;
              }
              peerUnavailableTimer = setTimeout(() => {
                peerUnavailableTimer = null;
                if (activeRole === 'guest' && activeRoomCode === code && !roomState) {
                  toast(t(`找不到房間 ${code} 或連線失敗，請確認房號是否正確`, `找不到房间 ${code} 或连接失败，请确认房号是否正确`));
                  teardownRoomConnection();
                  renderRoomOverlay();
                }
              }, bcChannel ? 1200 : 0);
            }
          }
        });
      } catch (e) {
        console.warn('PeerJS guest exception:', e);
      }
    }

    joinWaitTimer = setTimeout(() => {
      if (activeRole === 'guest' && !roomState) {
        toast(t(`連線逾時：找不到房間 ${code}，請確認房主仍在房間內`, `连接超时：找不到房间 ${code}，请确认房主仍在房间内`));
        teardownRoomConnection();
        renderRoomOverlay();
      }
    }, 11000);
  }

  function syncLocalProfile() {
    if (!roomState || !activeRoomCode) return;
    const myName = getLocalPlayerName();
    const myDeck = getLocalSerializedDeck();

    if (activeRole === 'host') {
      hostMemberDecks.set(localClientId, myDeck);
      const me = roomState.members.find(m => m.clientId === localClientId);
      if (me) {
        me.name = myName;
        me.deckSummary = summarizeDeck(myDeck);
      }
      broadcastRoomState();
    } else if (activeRole === 'guest') {
      sendEnvelopeToHost('UPDATE_PROFILE', {
        name: myName,
        deck: myDeck
      });
      renderRoomOverlay();
    }
  }

  function startRoomMatchFromHost() {
    if (activeRole !== 'host' || !roomState || roomState.status !== 'lobby') return;
    if (window.location.protocol === 'file:') {
      toast(t('file:// 本機檔案無法載入對戰核心，請透過「啟動對戰伺服器.bat」或 HTTPS 網頁開啟！', 'file:// 本地文件无法加载对战核心，请通过「启动对战服务器.bat」或 HTTPS 网页开启！'));
      return;
    }
    const idA = roomState.duelistAId;
    const idB = roomState.duelistBId;
    if (!idA || !idB || idA === idB) {
      toast(t('請先指派兩位不同的對戰選手（選手 1 與 選手 2）！', '请先指派两位不同的对战选手（选手 1 与 选手 2）！'));
      return;
    }

    const memA = roomState.members.find(m => m.clientId === idA);
    const memB = roomState.members.find(m => m.clientId === idB);
    const deckA = hostMemberDecks.get(idA);
    const deckB = hostMemberDecks.get(idB);
    if (!memA || !memB || !deckA || !deckB) {
      toast(t('選手牌組資料尚未同步完成，請稍候再試', '选手卡组资料尚未同步完成，请稍候再试'));
      return;
    }

    // 驗證雙方牌組張數合法性（主牌至少 5 張，且不超過 60 / 15 / 15 上限）
    const checkDeckErr = (mem, sum) => {
      if (sum.mainCount < 5) {
        return t(`「${mem.name}」的主牌組不足 5 張（目前 ${sum.mainCount} 張），請先加入卡片！`, `「${mem.name}」的主卡组不足 5 张（当前 ${sum.mainCount} 张），请先加入卡片！`);
      }
      if (sum.mainCount > 60 || sum.extraCount > 15 || sum.sideCount > 15) {
        return t(`「${mem.name}」的牌組超出張數上限（主 ${sum.mainCount}/60 · 額 ${sum.extraCount}/15 · 副 ${sum.sideCount}/15）！`, `「${mem.name}」的卡组超出张数上限（主 ${sum.mainCount}/60 · 额 ${sum.extraCount}/15 · 副 ${sum.sideCount}/15）！`);
      }
      return '';
    };
    const errA = checkDeckErr(memA, memA.deckSummary);
    if (errA) {
      toast(errA);
      pushRoomSysChat(errA, errA);
      broadcastRoomState();
      return;
    }
    const errB = checkDeckErr(memB, memB.deckSummary);
    if (errB) {
      toast(errB);
      pushRoomSysChat(errB, errB);
      broadcastRoomState();
      return;
    }

    if (!window.ygoDuel || typeof window.ygoDuel.startRoomHostDuel !== 'function') {
      toast(t('對戰核心尚未載入完成', '对战核心尚未载入完成'));
      return;
    }

    const spectators = roomState.members
      .filter(m => m.clientId !== idA && m.clientId !== idB)
      .map(m => ({ clientId: m.clientId, name: m.name }));

    roomState.status = 'dueling';
    const matchFormat = roomState.matchFormat === 'BO3' ? 'BO3' : 'BO1';
    pushRoomSysChat(
      `對戰開始 [${matchFormat}]！「${memA.name}」(${memA.deckSummary.name}) VS 「${memB.name}」(${memB.deckSummary.name})` +
        (spectators.length > 0 ? ` · 觀戰：${spectators.map(s => s.name).join('、')}` : ''),
      `对战开始 [${matchFormat}]！「${memA.name}」(${memA.deckSummary.name}) VS 「${memB.name}」(${memB.deckSummary.name})` +
        (spectators.length > 0 ? ` · 观战：${spectators.map(s => s.name).join('、')}` : '')
    );
    broadcastRoomState();

    const hadRoom = isOverlayOpen;
    if (hadRoom) {
      closeRoomOverlayKeepConnection(true);
    }

    window.ygoDuel.startRoomHostDuel({
      roomCode: activeRoomCode,
      localClientId,
      matchFormat,
      replaceHistoryLayer: hadRoom,
      playerA: { clientId: idA, name: memA.name, deck: deckA },
      playerB: { clientId: idB, name: memB.name, deck: deckB },
      spectators,
      sendDuelPacket: (targetIdOrNull, duelPayload) => {
        sendEnvelopeFromHost(targetIdOrNull, 'DUEL_HOST_PACKET', duelPayload);
      },
      onReturnToRoom: (resultSummaryText, opts) => {
        const fromPopState = Boolean(opts && opts.fromPopState);
        const hadDuel = Boolean((opts && opts.hadDuel) || document.getElementById('mdDuelRoot')?.classList.contains('active'));
        if (roomState) {
          roomState.status = 'lobby';
          if (resultSummaryText) {
            pushRoomSysChat(resultSummaryText, resultSummaryText);
          }
          sendEnvelopeFromHost(null, 'DUEL_RETURN_LOBBY', {});
          broadcastRoomState();
        }
        if (window.ygoDuel && typeof window.ygoDuel.close === 'function') {
          window.ygoDuel.close(true);
        }
        if (fromPopState) {
          openRoomOverlay(false);
          setTimeout(() => {
            if (isOverlayOpen) {
              const app = getApp();
              if (app && typeof app.pushNavLayer === 'function') app.pushNavLayer('duelRoom', false);
            }
          }, 0);
        } else {
          openRoomOverlay(hadDuel);
        }
      }
    });
  }

  // ================= 介面渲染 =================
  function ensureFloatingPillMounted() {
    let pill = document.getElementById('droomFloatingPill');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'droomFloatingPill';
      pill.className = 'droom-floating-pill';
      pill.addEventListener('click', () => {
        openRoomOverlay();
      });
      document.body.appendChild(pill);
    }
    return pill;
  }

  function renderFloatingRoomPill() {
    const pill = ensureFloatingPillMounted();
    const duelRoot = document.getElementById('mdDuelRoot');
    const inActiveDuelUi = duelRoot && duelRoot.classList.contains('active');
    if (roomState && activeRoomCode && !isOverlayOpen && !inActiveDuelUi) {
      pill.classList.add('active');
      pill.innerHTML = `
        <span class="droom-live-dot"></span>
        <span>${t('房間連線中', '房间连线中')} [${esc(activeRoomCode)}] (${roomState.members.length}${t('人', '人')}) — ${t('點擊返回房間', '点击返回房间')}</span>
      `;
    } else {
      pill.classList.remove('active');
    }
  }

  function buildProfileCardHtml() {
    const app = getApp();
    const decks = (app && app.state && app.state.decks) ? app.state.decks : [];
    const curDeck = (app && app.state) ? app.state.deck : null;
    const covId = (app && app.getDeckCoverCardId && curDeck) ? app.getDeckCoverCardId(curDeck) : 0;
    const covArtId = (covId > 0 && app && app.getDeckArtId) ? app.getDeckArtId(covId, curDeck) : covId;
    const mainCnt = curDeck ? (curDeck.main || []).reduce((a, b) => a + b.count, 0) : 0;
    const extraCnt = curDeck ? (curDeck.extra || []).reduce((a, b) => a + b.count, 0) : 0;

    return `
      <div class="droom-profile-card">
        <div class="droom-field-group">
          <label class="droom-lbl" for="droomPlayerNameInp">${t('你的玩家名稱（對戰與觀戰皆顯示此名稱）', '你的玩家名称（对战与观战皆显示此名称）')}</label>
          <input type="text" id="droomPlayerNameInp" class="droom-input" maxlength="18" value="${esc(getLocalPlayerName())}" placeholder="${t('輸入你的名稱...', '输入你的名称...')}" autocomplete="off">
        </div>

        <div class="droom-field-group">
          <label class="droom-lbl" for="droomDeckSelect">${t('出戰牌組與自選牌組代表圖示', '出战卡组与自选卡组代表图示')} (${t('主', '主')} ${mainCnt} / ${t('額', '额')} ${extraCnt})</label>
          <div class="droom-deck-picker-row">
            <div class="droom-cover-box" id="droomPickCoverBtn" title="${t('點擊自選此牌組的哪一張卡作為牌組圖示', '点击自选此卡组的哪一张卡作为卡组图示')}">
              ${getCardThumbHtml(covArtId)}
            </div>
            <div class="droom-deck-controls">
              <select id="droomDeckSelect" class="droom-select">
                ${decks.map(d => {
                  const mCnt = (d.main || []).reduce((a, b) => a + b.count, 0);
                  const eCnt = (d.extra || []).reduce((a, b) => a + b.count, 0);
                  const sel = curDeck && d.id === curDeck.id ? 'selected' : '';
                  return `<option value="${esc(d.id)}" ${sel}>${esc(d.name)} (${t('主', '主')}${mCnt}/${t('額', '额')}${eCnt})</option>`;
                }).join('')}
              </select>
              <div class="droom-deck-subbtns">
                <button type="button" class="droom-btn droom-btn-sm" id="droomBtnChangeCover">${t('自選牌組圖示', '自选卡组图示')}</button>
                <button type="button" class="droom-btn droom-btn-sm" id="droomBtnEditDeck">${t('編輯牌組 / 換備牌', '编辑卡组 / 换备牌')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSeatCardHtml(seatKey, memberObj) {
    const isA = seatKey === 'A';
    const roleLbl = isA ? t('對戰選手 1 (PLAYER 1)', '对战选手 1 (PLAYER 1)') : t('對戰選手 2 (PLAYER 2)', '对战选手 2 (PLAYER 2)');
    if (!memberObj) {
      return `
        <div class="droom-seat-card ${isA ? 'seat-a' : 'seat-b'} is-empty-seat">
          <div class="droom-seat-cover"><div class="droom-cover-fallback"></div></div>
          <div class="droom-seat-info">
            <span class="droom-seat-role">${roleLbl}</span>
            <strong class="droom-seat-name">${t('等待房主指派選手...', '等待房主指派选手...')}</strong>
            <span class="droom-seat-deck">${t('房主可從下方成員清單選擇對戰人選', '房主可从下方成员清单选择对战人选')}</span>
          </div>
        </div>
      `;
    }
    const ds = memberObj.deckSummary || {};
    return `
      <div class="droom-seat-card ${isA ? 'seat-a' : 'seat-b'}">
        <div class="droom-seat-cover">${getCardThumbHtml(ds.coverCardId)}</div>
        <div class="droom-seat-info">
          <span class="droom-seat-role">${roleLbl}</span>
          <strong class="droom-seat-name">${esc(memberObj.name)}</strong>
          <span class="droom-seat-deck">${esc(ds.name || '')} (${t('主', '主')} ${ds.mainCount || 0} / ${t('額', '额')} ${ds.extraCount || 0})</span>
        </div>
      </div>
    `;
  }

  function renderRoomOverlay() {
    const root = document.getElementById('duelRoomRoot');
    if (!root) return;
    root.classList.toggle('active', isOverlayOpen);
    root.setAttribute('aria-hidden', isOverlayOpen ? 'false' : 'true');
    if (!isOverlayOpen) return;

    const inRoom = Boolean(roomState && activeRoomCode);
    const isHost = activeRole === 'host';

    let mainContentHtml = '';
    let footerHtml = '';

    if (!inRoom) {
      mainContentHtml = `
        ${buildProfileCardHtml()}
        <div class="droom-entry-grid">
          <div class="droom-entry-box is-host-box">
            <div>
              <h4>${t('建立新房間（成為房主）', '建立新房间（成为房主）')}</h4>
              <p>${t('建立專屬 6 碼房間代碼與邀請連結。房主可即時看到誰加進來，並自由選擇要和誰對戰、誰設為觀戰！', '建立专属 6 码房间代码与邀请链接。房主可即时看到谁加进来，并自由选择要和谁对战、谁设为观战！')}</p>
            </div>
            <button type="button" class="droom-btn droom-btn-gold" id="droomCreateBtn" ${isConnecting ? 'disabled' : ''}>
              ${isConnecting && activeRole === 'host' ? t('正在建立房間...', '正在建立房间...') : t('建立對戰房間', '建立对战房间')}
            </button>
          </div>

          <div class="droom-entry-box">
            <div>
              <h4>${t('輸入房號加入房間（對戰／觀戰）', '输入房号加入房间（对战／观战）')}</h4>
              <p>${t('輸入朋友提供的 6 碼房號加入大廳，由房主指派為對戰對手或即時觀戰者。', '输入朋友提供的 6 码房号加入大厅，由房主指派为对战对手或即时观战者。')}</p>
            </div>
            <div class="droom-join-row">
              <input type="text" id="droomJoinCodeInp" class="droom-input droom-code-input" maxlength="8" value="${esc(joinCodeInputVal)}" placeholder="例如 8K4M2P" autocomplete="off">
              <button type="button" class="droom-btn droom-btn-primary" id="droomJoinBtn" ${isConnecting ? 'disabled' : ''}>
                ${isConnecting && activeRole === 'guest' ? t('連線中...', '连接中...') : t('加入房間', '加入房间')}
              </button>
            </div>
          </div>
        </div>
      `;
      footerHtml = `
        <span class="droom-foot-hint">${t('支援跨電腦／手機瀏覽器直接連線（WebRTC P2P），亦支援同電腦開多分頁測試。', '支持跨电脑／手机浏览器直接连线（WebRTC P2P），亦支持同电脑开多分页测试。')}</span>
        <button type="button" class="droom-btn" id="droomVsAiQuickBtn">${t('改與電腦對戰', '改与电脑对战')}</button>
      `;
    } else {
      const memA = roomState.members.find(m => m.clientId === roomState.duelistAId) || null;
      const memB = roomState.members.find(m => m.clientId === roomState.duelistBId) || null;
      const spectators = roomState.members.filter(m => m.clientId !== roomState.duelistAId && m.clientId !== roomState.duelistBId);
      const canStart = isHost && roomState.status === 'lobby' && Boolean(memA && memB && memA.clientId !== memB.clientId);

      const membersHtml = roomState.members.map(m => {
        const isMe = m.clientId === localClientId;
        const isA = m.clientId === roomState.duelistAId;
        const isB = m.clientId === roomState.duelistBId;
        const roleCls = isA ? 'is-duelist-a' : (isB ? 'is-duelist-b' : '');
        const ds = m.deckSummary || {};

        let roleBadge = `<span class="droom-pill p-spec">${t('觀戰', '观战')}</span>`;
        if (isA) roleBadge = `<span class="droom-pill p-a">${t('選手 1', '选手 1')}</span>`;
        else if (isB) roleBadge = `<span class="droom-pill p-b">${t('選手 2', '选手 2')}</span>`;

        let hostBtns = '';
        if (isHost && roomState.status === 'lobby') {
          const btnSetA = !isA
            ? `<button type="button" class="droom-btn droom-btn-sm" data-droom-assign="${esc(m.clientId)}:A">${t('設選手 1', '设选手 1')}</button>`
            : '';
          const btnSetB = !isB
            ? `<button type="button" class="droom-btn droom-btn-sm droom-btn-primary" data-droom-assign="${esc(m.clientId)}:B">${roomState.duelistAId === localClientId && !isMe ? t('選為對手', '选为对手') : t('設選手 2', '设选手 2')}</button>`
            : '';
          const btnSetSpec = (isA || isB)
            ? `<button type="button" class="droom-btn droom-btn-sm" data-droom-assign="${esc(m.clientId)}:SPEC">${t('設為觀戰', '设为观战')}</button>`
            : '';
          const btnKick = !m.isHost
            ? `<button type="button" class="droom-btn droom-btn-sm droom-btn-danger" data-droom-kick="${esc(m.clientId)}">${t('移出', '移出')}</button>`
            : '';
          hostBtns = `<div class="droom-member-acts">${btnSetA}${btnSetB}${btnSetSpec}${btnKick}</div>`;
        }

        return `
          <div class="droom-member-row ${roleCls}">
            <div class="droom-member-cover">${getCardThumbHtml(ds.coverCardId)}</div>
            <div class="droom-member-meta">
              <div class="droom-member-top">
                <span class="droom-member-name">${esc(m.name)}</span>
                ${m.isHost ? `<span class="droom-pill p-host">${t('房主', '房主')}</span>` : ''}
                ${isMe ? `<span class="droom-pill p-me">${t('你', '你')}</span>` : ''}
                ${roleBadge}
              </div>
              <div class="droom-member-sub">${esc(ds.name || '')} · ${t('主牌', '主卡')} ${ds.mainCount || 0} / ${t('額外', '额外')} ${ds.extraCount || 0}</div>
            </div>
            ${hostBtns}
          </div>
        `;
      }).join('');

      const chatHtml = (roomState.chat || []).map(c => {
        if (c.sys) {
          return `<div class="droom-chat-msg is-sys">${esc(c.text)}</div>`;
        }
        return `<div class="droom-chat-msg"><span class="droom-chat-who">${esc(c.who)}：</span><span>${esc(c.text)}</span></div>`;
      }).join('');

      const curFmt = roomState.matchFormat === 'BO3' ? 'BO3' : 'BO1';
      const fmtBarHtml = isHost && roomState.status === 'lobby'
        ? `
          <div class="droom-format-bar">
            <span class="droom-format-lbl">${t('對戰賽制', '对战赛制')}</span>
            <div class="droom-format-pills">
              <button type="button" class="droom-fmt-btn ${curFmt === 'BO1' ? 'is-active' : ''}" data-droom-fmt="BO1">BO1 · ${t('單局決勝', '单局决胜')}</button>
              <button type="button" class="droom-fmt-btn ${curFmt === 'BO3' ? 'is-active' : ''}" data-droom-fmt="BO3">BO3 · ${t('三戰兩勝＋換備牌', '三战两胜＋换备牌')}</button>
            </div>
          </div>
        `
        : `
          <div class="droom-format-bar">
            <span class="droom-format-lbl">${t('目前賽制', '当前赛制')}</span>
            <span class="droom-fmt-readonly ${curFmt === 'BO3' ? 'is-bo3' : ''}">${curFmt === 'BO3' ? t('BO3 · 三戰兩勝（含局間換備牌）', 'BO3 · 三战两胜（含局间换备牌）') : t('BO1 · 單局決勝', 'BO1 · 单局决胜')}</span>
          </div>
        `;

      mainContentHtml = `
        <div class="droom-room-bar">
          <div class="droom-code-display">
            <span class="droom-code-tag">${t('房間代碼', '房间代码')}</span>
            <strong class="droom-code-num" id="droomActiveCodeText">${esc(roomState.roomCode)}</strong>
            <button type="button" class="droom-btn droom-btn-sm" id="droomCopyCodeBtn">${t('複製房號', '复制房号')}</button>
            <button type="button" class="droom-btn droom-btn-sm" id="droomCopyLinkBtn">${t('複製邀請連結', '复制邀请链接')}</button>
          </div>
          <div class="droom-room-actions">
            <button type="button" class="droom-btn droom-btn-sm droom-btn-danger" id="droomLeaveBtn">${isHost ? t('解散房間', '解散房间') : t('離開房間', '离开房间')}</button>
          </div>
        </div>
        ${fmtBarHtml}

        ${buildProfileCardHtml()}

        <div class="droom-stage-box">
          <div class="droom-stage-header">
            <span>${t('對戰組合舞台（房主可自由指派誰與誰對戰、其餘成員自動即時觀戰）', '对战组合舞台（房主可自由指派谁与谁对战、其余成员自动即时观战）')}</span>
            <span>${roomState.status === 'dueling' ? t('狀態：對戰進行中', '状态：对战进行中') : t('狀態：大廳準備中', '状态：大厅准备中')}</span>
          </div>
          <div class="droom-vs-grid">
            ${renderSeatCardHtml('A', memA)}
            <div class="droom-vs-center">VS</div>
            ${renderSeatCardHtml('B', memB)}
          </div>
          <div class="droom-spectator-strip">
            ${t('觀戰席', '观战席')} (${spectators.length})：
            ${spectators.length > 0
              ? `<strong>${spectators.map(s => esc(s.name)).join('、')}</strong>`
              : `<span>${t('目前無觀戰者（第 3 位以上加入或設為觀戰的玩家將同步觀看即時牌局）', '当前无观战者（第 3 位以上加入或设为观战的玩家将同步观看即时牌局）')}</span>`}
          </div>
        </div>

        <div class="droom-Lists-grid">
          <div class="droom-panel">
            <div class="droom-panel-title">
              <span>${t('房間成員清單', '房间成员清单')} (${roomState.members.length})</span>
              ${isHost ? `<span style="font-size:0.7rem;color:#fbbf24;">${t('房主可點擊右側按鈕選擇對戰或觀戰', '房主可点击右侧按钮选择对战或观战')}</span>` : ''}
            </div>
            <div class="droom-member-list">${membersHtml}</div>
          </div>

          <div class="droom-panel">
            <div class="droom-panel-title">
              <span>${t('房間動態與訊息', '房间动态与讯息')}</span>
            </div>
            <div class="droom-chat-log" id="droomChatLog">${chatHtml}</div>
            <div class="droom-chat-form">
              <input type="text" id="droomChatInp" class="droom-input" style="height:32px;font-size:0.78rem;" maxlength="120" placeholder="${t('輸入訊息...', '输入讯息...')}" autocomplete="off">
              <button type="button" class="droom-btn droom-btn-primary" style="height:32px;" id="droomSendChatBtn">${t('發送', '发送')}</button>
            </div>
          </div>
        </div>
      `;

      if (isHost) {
        footerHtml = `
          <span class="droom-foot-hint">${canStart
            ? t(`已選定「${esc(memA.name)}」VS「${esc(memB.name)}」，點擊右側按鈕即可開戰！`, `已选定「${esc(memA.name)}」VS「${esc(memB.name)}」，点击右侧按钮即可开战！`)
            : t('等待另一位玩家加入房間並指派至「選手 1」與「選手 2」席位...', '等待另一位玩家加入房间并指派至「选手 1」与「选手 2」席位...')}</span>
          <button type="button" class="droom-btn droom-btn-gold" id="droomStartDuelBtn" ${canStart ? '' : 'disabled'}>
            ${t('開始房間對戰', '开始房间对战')}
          </button>
        `;
      } else if (roomState.status === 'dueling') {
        const amActiveDuelist = localClientId === roomState.duelistAId || localClientId === roomState.duelistBId;
        if (amActiveDuelist) {
          footerHtml = `
            <span class="droom-foot-hint">${t('您已返回大廳，請等待房主結束結算畫面並回到房間準備下一局...', '您已返回大厅，请等待房主结束结算画面并回到房间准备下一局...')}</span>
          `;
        } else {
          footerHtml = `
            <span class="droom-foot-hint">${t('房間目前正在進行對戰，點擊右側按鈕可同步進入即時觀戰！', '房间当前正在进行对战，点击右侧按钮可同步进入即时观战！')}</span>
            <button type="button" class="droom-btn droom-btn-primary" id="droomWatchNowBtn">${t('進入即時觀戰', '进入即时观战')}</button>
          `;
        }
      } else {
        const mySeatTxt = roomState.duelistAId === localClientId
          ? t('你目前為「對戰選手 1」，等待房主開始對戰...', '你当前为「对战选手 1」，等待房主开始对战...')
          : (roomState.duelistBId === localClientId
            ? t('你目前為「對戰選手 2」，等待房主開始對戰...', '你当前为「对战选手 2」，等待房主开始对战...')
            : t('你目前位於「觀戰席」，房主開始對戰後將自動進入即時觀戰畫面！', '你当前位于「观战席」，房主开始对战后将自动进入即时观战画面！'));
        footerHtml = `<span class="droom-foot-hint">${mySeatTxt}</span>`;
      }
    }

    const prevChatInp = document.getElementById('droomChatInp');
    const savedChatDraft = prevChatInp ? prevChatInp.value : '';
    const wasChatFocused = Boolean(prevChatInp && document.activeElement === prevChatInp);
    const savedChatSelStart = wasChatFocused ? prevChatInp.selectionStart : null;
    const savedChatSelEnd = wasChatFocused ? prevChatInp.selectionEnd : null;

    root.innerHTML = `
      <div class="droom-dialog" role="dialog" aria-modal="true">
        <div class="droom-head">
          <div class="droom-head-left">
            <h3 class="droom-head-title">${t('線上對戰房間 & 即時觀戰大廳', '线上对战房间 & 即时观战大厅')}</h3>
            ${netStatusText ? `<span class="droom-net-badge ${isConnecting ? 'is-connecting' : ''}">${esc(netStatusText)}</span>` : ''}
          </div>
          <div class="droom-head-right">
            <button type="button" class="droom-close-btn" id="droomCloseOverlayBtn" title="${t('收起視窗（若在房間內將保持背景連線）', '收起视窗（若在房间内将保持背景连线）')}">✕</button>
          </div>
        </div>
        <div class="droom-body">${mainContentHtml}</div>
        <div class="droom-foot">${footerHtml}</div>
      </div>
    `;

    const chatLog = document.getElementById('droomChatLog');
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;

    bindRoomOverlayEvents();

    const nextChatInp = document.getElementById('droomChatInp');
    if (nextChatInp && savedChatDraft) {
      nextChatInp.value = savedChatDraft;
    }
    if (nextChatInp && wasChatFocused) {
      nextChatInp.focus();
      try {
        if (savedChatSelStart !== null && savedChatSelEnd !== null) {
          nextChatInp.setSelectionRange(savedChatSelStart, savedChatSelEnd);
        }
      } catch (e) {}
    }
  }

  function bindRoomOverlayEvents() {
    const root = document.getElementById('duelRoomRoot');
    if (!root) return;
    const app = getApp();

    const closeBtn = document.getElementById('droomCloseOverlayBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeRoomOverlayKeepConnection);
    }
    root.onclick = (e) => {
      if (e.target === root) closeRoomOverlayKeepConnection();
    };
    if (!window.__droomEscapeBound) {
      window.__droomEscapeBound = true;
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !isOverlayOpen) return;
        const coverM = document.getElementById('deckCoverPickerModal');
        if (coverM && coverM.classList.contains('open')) return;
        const limitM = document.getElementById('deckLimitAlertModal');
        if (limitM && limitM.classList.contains('open')) return;
        closeRoomOverlayKeepConnection();
      });
    }

    const nameInp = document.getElementById('droomPlayerNameInp');
    if (nameInp) {
      const commitName = () => {
        if (app && app.setPlayerName) {
          app.setPlayerName(nameInp.value, false);
        }
      };
      nameInp.addEventListener('change', commitName);
      nameInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          nameInp.blur();
        }
      });
    }

    const deckSel = document.getElementById('droomDeckSelect');
    if (deckSel) {
      deckSel.addEventListener('change', () => {
        if (app && app.switchDeck) {
          app.switchDeck(deckSel.value);
          syncLocalProfile();
          renderRoomOverlay();
        }
      });
    }

    const openCover = () => {
      if (app && app.openDeckCoverPickerModal) {
        app.openDeckCoverPickerModal();
      }
    };
    const pickCoverBox = document.getElementById('droomPickCoverBtn');
    const changeCoverBtn = document.getElementById('droomBtnChangeCover');
    if (pickCoverBox) pickCoverBox.addEventListener('click', openCover);
    if (changeCoverBtn) changeCoverBtn.addEventListener('click', openCover);

    const editDeckBtn = document.getElementById('droomBtnEditDeck');
    if (editDeckBtn) {
      editDeckBtn.addEventListener('click', () => {
        closeRoomOverlayKeepConnection(true);
        if (app && typeof app.openDeckDrawer === 'function') {
          app.openDeckDrawer(true);
        } else {
          const btnTray = document.getElementById('btnDeckTray');
          if (btnTray) btnTray.click();
        }
      });
    }

    const createBtn = document.getElementById('droomCreateBtn');
    if (createBtn) {
      createBtn.addEventListener('click', () => createRoom());
    }

    const joinInp = document.getElementById('droomJoinCodeInp');
    const joinBtn = document.getElementById('droomJoinBtn');
    if (joinInp) {
      joinInp.addEventListener('input', () => {
        joinCodeInputVal = joinInp.value.toUpperCase();
      });
      joinInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          joinRoomByCode(joinInp.value);
        }
      });
    }
    if (joinBtn) {
      joinBtn.addEventListener('click', () => {
        joinRoomByCode(joinInp ? joinInp.value : joinCodeInputVal);
      });
    }

    const vsAiBtn = document.getElementById('droomVsAiQuickBtn');
    if (vsAiBtn) {
      vsAiBtn.addEventListener('click', () => {
        if (window.ygoDuel && typeof window.ygoDuel.open === 'function') {
          window.ygoDuel.open();
        }
      });
    }

    const copyTextWithFallback = async (text) => {
      if (!text) return false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (e) {}
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return Boolean(ok);
      } catch (e) {
        return false;
      }
    };

    const copyCodeBtn = document.getElementById('droomCopyCodeBtn');
    if (copyCodeBtn && roomState) {
      copyCodeBtn.addEventListener('click', async () => {
        const ok = await copyTextWithFallback(roomState.roomCode);
        toast(ok
          ? t(`已複製房號：${roomState.roomCode}`, `已复制房号：${roomState.roomCode}`)
          : t(`請手動複製房號：${roomState.roomCode}`, `请手动复制房号：${roomState.roomCode}`));
      });
    }

    const copyLinkBtn = document.getElementById('droomCopyLinkBtn');
    if (copyLinkBtn && roomState) {
      copyLinkBtn.addEventListener('click', async () => {
        const base = window.location.href.split('?')[0].split('#')[0];
        const link = `${base}?room=${encodeURIComponent(roomState.roomCode)}`;
        const ok = await copyTextWithFallback(link);
        toast(ok
          ? t('已複製房間邀請連結！傳給朋友點開即可加入', '已复制房间邀请链接！传给朋友点开即可加入')
          : t(`無法自動存取剪貼簿，請手動分享房號：${roomState.roomCode}`, `无法自动存取剪贴板，请手动分享房号：${roomState.roomCode}`));
      });
    }

    const leaveBtn = document.getElementById('droomLeaveBtn');
    if (leaveBtn) {
      leaveBtn.addEventListener('click', () => {
        teardownRoomConnection();
        renderRoomOverlay();
      });
    }

    root.querySelectorAll('[data-droom-fmt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (activeRole !== 'host' || !roomState || roomState.status !== 'lobby') return;
        const nextFmt = btn.dataset.droomFmt === 'BO3' ? 'BO3' : 'BO1';
        if (roomState.matchFormat === nextFmt) return;
        roomState.matchFormat = nextFmt;
        pushRoomSysChat(
          `房主將賽制切換為 ${nextFmt === 'BO3' ? 'BO3（三戰兩勝＋局間換備牌）' : 'BO1（單局決勝）'}`,
          `房主将赛制切换为 ${nextFmt === 'BO3' ? 'BO3（三战两胜＋局间换备牌）' : 'BO1（单局决胜）'}`
        );
        broadcastRoomState();
      });
    });

    root.querySelectorAll('[data-droom-assign]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [cid, seat] = btn.dataset.droomAssign.split(':');
        assignMemberRole(cid, seat);
      });
    });

    root.querySelectorAll('[data-droom-kick]').forEach(btn => {
      btn.addEventListener('click', () => {
        kickMember(btn.dataset.droomKick);
      });
    });

    const sendChat = () => {
      const inp = document.getElementById('droomChatInp');
      if (!inp || !roomState) return;
      const txt = inp.value.trim().slice(0, 120);
      if (!txt) return;
      inp.value = '';
      if (activeRole === 'host') {
        roomState.chat.push({ sys: false, who: getLocalPlayerName(), text: txt });
        if (roomState.chat.length > 60) roomState.chat.shift();
        broadcastRoomState();
      } else {
        sendEnvelopeToHost('CHAT_MSG', { text: txt });
      }
    };
    const chatBtn = document.getElementById('droomSendChatBtn');
    const chatInp = document.getElementById('droomChatInp');
    if (chatBtn) chatBtn.addEventListener('click', sendChat);
    if (chatInp) {
      chatInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          sendChat();
        }
      });
    }

    const startDuelBtn = document.getElementById('droomStartDuelBtn');
    if (startDuelBtn) {
      startDuelBtn.addEventListener('click', startRoomMatchFromHost);
    }

    const watchNowBtn = document.getElementById('droomWatchNowBtn');
    if (watchNowBtn) {
      watchNowBtn.addEventListener('click', () => {
        guestLeftCurrentDuel = false;
        sendEnvelopeToHost('REQUEST_SPECTATE_SYNC', {});
      });
    }
  }

  function openRoomOverlay(replaceHistoryLayer = false) {
    const wasOpen = isOverlayOpen;
    isOverlayOpen = true;
    renderRoomOverlay();
    renderFloatingRoomPill();
    if (!wasOpen) {
      const app = getApp();
      if (app && typeof app.pushNavLayer === 'function') {
        app.pushNavLayer('duelRoom', replaceHistoryLayer === true);
      }
    }
  }

  function closeRoomOverlayKeepConnection(skipHistoryOrEvent = false) {
    const wasOpen = isOverlayOpen;
    isOverlayOpen = false;
    renderRoomOverlay();
    renderFloatingRoomPill();
    if (wasOpen) {
      const app = getApp();
      if (app && typeof app.popNavLayer === 'function') {
        app.popNavLayer('duelRoom', skipHistoryOrEvent === true);
      }
    }
  }

  function checkUrlRoomInvite() {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = (params.get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length >= 4) {
        joinCodeInputVal = code;
        openRoomOverlay();
      }
    } catch (e) {}
  }

  // 當自選牌組圖示 Modal 關閉時，若房間開啟中自動重繪一次以即時反映最新牌組圖示
  document.addEventListener('click', (e) => {
    if (isOverlayOpen && e.target && e.target.closest && e.target.closest('[data-pick-cover]')) {
      setTimeout(() => {
        if (isOverlayOpen) renderRoomOverlay();
      }, 30);
    }
  });

  // 瀏覽器分頁關閉／重整時主動通知房間成員離線，避免幽靈成員與對戰久等逾時
  if (!window.__droomUnloadBound) {
    window.__droomUnloadBound = true;
    const notifyBeforeLeave = () => {
      if (!activeRoomCode || unloadNotified) return;
      unloadNotified = true;
      try {
        if (activeRole === 'host') {
          sendEnvelopeFromHost(null, 'ROOM_CLOSED', {});
        } else if (activeRole === 'guest') {
          sendEnvelopeToHost('LEAVE_ROOM', {});
        }
      } catch (e) {}
    };
    window.addEventListener('beforeunload', notifyBeforeLeave);
    window.addEventListener('pagehide', notifyBeforeLeave);
  }

  window.ygoDuelRoom = {
    open: openRoomOverlay,
    close: closeRoomOverlayKeepConnection,
    leave: teardownRoomConnection,
    createRoom,
    joinRoomByCode,
    assignMemberRole,
    startRoomMatchFromHost,
    syncLocalProfile,
    checkUrlRoomInvite,
    getLocalClientId: () => localClientId,
    getRoomState: () => roomState
  };
})();
