/**
 * Yu-Gi-Oh! 單人演牌場引擎 (Solo Combo Simulator)
 * 模組化獨立實作，透過 window.ygoApp 與主卡庫/牌組系統無縫銜接
 * 盤面規範：標準 OCG 7x3 佈局，除外區位於墓地正上方，墓地位於牌組正上方
 */

(function () {
  'use strict';

  const MAX_HISTORY = 120;

  // 連結箭頭位元遮罩對應座標偏移 (col, row)
  const LINK_OFFSETS = [
    { mask: 0x001, dc: -1, dr: 1 },  // 左下
    { mask: 0x002, dc: 0, dr: 1 },   // 下
    { mask: 0x004, dc: 1, dr: 1 },   // 右下
    { mask: 0x008, dc: -1, dr: 0 },  // 左
    { mask: 0x020, dc: 1, dr: 0 },   // 右
    { mask: 0x040, dc: -1, dr: -1 }, // 左上
    { mask: 0x080, dc: 0, dr: -1 },  // 上
    { mask: 0x100, dc: 1, dr: -1 }   // 右上
  ];

  // 7x3 盤面精準座標表 (Row 1 Col 7 = 除外, Row 2 Col 7 = 墓地, Row 3 Col 7 = 牌組)
  const BOARD_CELLS = [
    // Row 1
    { type: 'spacer' },
    { type: 'spacer' },
    { zone: 'emz', slot: 0, label: 'EMZ 1', labelCn: 'EMZ 1', sub: '額外怪獸區', subCn: '额外怪兽区', col: 2, row: 0 },
    { type: 'spacer' },
    { zone: 'emz', slot: 1, label: 'EMZ 2', labelCn: 'EMZ 2', sub: '額外怪獸區', subCn: '额外怪兽区', col: 4, row: 0 },
    { type: 'spacer' },
    { zone: 'banished', label: '除外', labelCn: '除外', sub: 'Banished', subCn: 'Banished', col: 6, row: 0 },
    // Row 2
    { zone: 'field', label: '場地', labelCn: '场地', sub: 'Field', subCn: 'Field', col: 0, row: 1 },
    { zone: 'mmz', slot: 0, label: 'M1', labelCn: 'M1', sub: '怪獸區', subCn: '怪兽区', col: 1, row: 1 },
    { zone: 'mmz', slot: 1, label: 'M2', labelCn: 'M2', sub: '怪獸區', subCn: '怪兽区', col: 2, row: 1 },
    { zone: 'mmz', slot: 2, label: 'M3', labelCn: 'M3', sub: '怪獸區', subCn: '怪兽区', col: 3, row: 1 },
    { zone: 'mmz', slot: 3, label: 'M4', labelCn: 'M4', sub: '怪獸區', subCn: '怪兽区', col: 4, row: 1 },
    { zone: 'mmz', slot: 4, label: 'M5', labelCn: 'M5', sub: '怪獸區', subCn: '怪兽区', col: 5, row: 1 },
    { zone: 'gy', label: '墓地', labelCn: '墓地', sub: 'GY', subCn: 'GY', col: 6, row: 1 },
    // Row 3
    { zone: 'extra', label: '額外', labelCn: '额外', sub: 'Extra', subCn: 'Extra', col: 0, row: 2 },
    { zone: 'stz', slot: 0, label: 'S1', labelCn: 'S1', sub: '魔陷區', subCn: '魔陷区', pendulum: 'left', col: 1, row: 2 },
    { zone: 'stz', slot: 1, label: 'S2', labelCn: 'S2', sub: '魔陷區', subCn: '魔陷区', col: 2, row: 2 },
    { zone: 'stz', slot: 2, label: 'S3', labelCn: 'S3', sub: '魔陷區', subCn: '魔陷区', col: 3, row: 2 },
    { zone: 'stz', slot: 3, label: 'S4', labelCn: 'S4', sub: '魔陷區', subCn: '魔陷区', col: 4, row: 2 },
    { zone: 'stz', slot: 4, label: 'S5', labelCn: 'S5', sub: '魔陷區', subCn: '魔陷区', pendulum: 'right', col: 5, row: 2 },
    { zone: 'deck', label: '牌組', labelCn: '卡组', sub: 'Deck', subCn: 'Deck', col: 6, row: 2 }
  ];

  // 座標反查怪獸格子 (供連結箭頭指向高亮計算)
  const COORD_TO_MONSTER_SLOT = {
    '2,0': { zone: 'emz', slot: 0 },
    '4,0': { zone: 'emz', slot: 1 },
    '1,1': { zone: 'mmz', slot: 0 },
    '2,1': { zone: 'mmz', slot: 1 },
    '3,1': { zone: 'mmz', slot: 2 },
    '4,1': { zone: 'mmz', slot: 3 },
    '5,1': { zone: 'mmz', slot: 4 }
  };

  // 常用衍生 Token 預設
  const PRESET_TOKENS = [
    { name: '相劍衍生物', atk: 0, def: 0, level: 4, attr: '水', race: '幻龍 / 協調' },
    { name: '勇者衍生物', atk: 2000, def: 2000, level: 4, attr: '地', race: '天使' },
    { name: '連結衍生物', atk: 0, def: 0, level: 1, attr: '暗', race: '電子界' },
    { name: '原始生命態衍生物', atk: 3000, def: 3000, level: 11, attr: '光', race: '岩石' }
  ];

  // 常見對手手坑干擾清單
  const HANDTRAP_LIST = [
    { name: '灰流麗', nameCn: '灰流丽', desc: '無效一次從牌組加入手牌、特召或送墓的效果', descCn: '无效一次从卡组加入手牌、特召或送墓的效果' },
    { name: '無限泡影', nameCn: '无限泡影', desc: '無效場上 1 隻表側怪獸效果至回合結束', descCn: '无效场上 1 只表侧怪兽效果至回合结束', isFieldNegator: true },
    { name: '增殖的G', nameCn: '增殖的G', desc: '每次特殊召喚對手抽 1 張牌', descCn: '每次特殊召唤对手抽 1 张卡' },
    { name: '效果分隔士', nameCn: '效果遮蒙者', desc: '主要階段無效場上 1 隻怪獸效果', descCn: '主要阶段无效场上 1 只怪兽效果', isFieldNegator: true },
    { name: '小丑與鎖鳥', nameCn: '小丑与锁鸟', desc: '本回合雙方無法從牌組檢索加入手牌', descCn: '本回合双方无法从卡组检索加入手牌' },
    { name: '屋敷童', nameCn: '屋敷童', desc: '無效涉及墓地移動或蘇生的效果', descCn: '无效涉及墓地移动或苏生的效果' }
  ];

  // 模組內部執行期狀態
  let isOpen = false;
  let simKeydownBound = false;
  let simState = null;
  let historyStack = [];
  let redoStack = [];
  let selectedInstId = null;
  let multiSelectMode = false;
  let multiSelectedIds = [];
  let pendingAction = null; // { type: 'place'|'overlay'|'move', instId, targetZones, position, modeLabel, isNormalSummon, countSummon, tokenPayload }
  let activeSidebarTab = 'detail'; // 'detail' | 'log' | 'interrupt'
  let autoPlaceMode = (function () {
    try {
      return localStorage.getItem('ygo_sim_auto_place') === '1';
    } catch (_) {
      return false;
    }
  })(); // 自動選格模式：預設關閉（手動點選指定格子），可於頂部一鍵開啟
  let smartGuideMode = (function () {
    try {
      return localStorage.getItem('ygo_sim_smart_guide') !== '0';
    } catch (_) {
      return true;
    }
  })(); // MD 風格效果引導模式：召喚或發動時自動依卡片效果跳出引導視窗
  let mobileSidebarOpen = false;
  let activeModal = null; // { type: 'zone'|'customHand'|'excavate'|'overlays'|'token'|'lp'|'stats'|'summonMat'|'effectGuide'|'pickPos', ... }
  let customHandPicked = [];
  let zoneSearchQuery = '';
  let zoneTypeFilter = 'all';
  let zoneBatchPicked = new Set();
  let excavateCards = [];
  let excavateCustomCount = 3;
  let lpCustomAmount = 1000;
  let draggingInstId = null;
  let triggerQueue = [];
  let summonMatState = null;
  let effectGuideState = null;
  let pickPosState = null;
  let nextSeq = 1;

  // ================= 工具輔助 =================
  function getApp() {
    return window.ygoApp || null;
  }

  function isTw() {
    const app = getApp();
    return !app || app.state.currentLang !== 'zh_cn';
  }

  function t(tw, cn) {
    return isTw() ? tw : (cn || tw);
  }

  function esc(str) {
    const app = getApp();
    if (app && typeof app.escapeHtml === 'function') return app.escapeHtml(String(str ?? ''));
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const app = getApp();
    if (app && typeof app.showToast === 'function') {
      app.showToast(msg);
    }
  }

  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function getCardMeta(cardId) {
    const app = getApp();
    if (!app || !cardId) return null;
    return app.state.allCards.get(Number(cardId)) || null;
  }

  function getInstCardName(inst) {
    if (!inst) return '';
    if (inst.isToken && inst.tokenData) return inst.tokenData.name || t('衍生物', '衍生物');
    const card = getCardMeta(inst.cardId);
    if (!card) return `#${inst.cardId}`;
    return isTw() ? card.zh_tw.name : card.zh_cn.name;
  }

  function resolveSimArtId(cardId) {
    const app = getApp();
    return (app && typeof app.getDeckArtId === 'function')
      ? app.getDeckArtId(cardId, app.state && app.state.deck)
      : Number(cardId || 0);
  }

  function getCardPrimaryImg(cardId, tier = 'thumb') {
    const app = getApp();
    const resolvedId = resolveSimArtId(cardId);
    if (app && typeof app.getCardImageUrls === 'function') {
      return app.getCardImageUrls(resolvedId, tier)[0];
    }
    return tier === 'full'
      ? `https://cdn.233.momobako.com/ygoimg/jp/${resolvedId}.webp`
      : `https://cdn.233.momobako.com/ygoimg/jp/${resolvedId}.webp!half`;
  }

  function getCardTypeFlags(inst) {
    const app = getApp();
    const T = app && app.TYPES ? app.TYPES : {};
    if (!inst || inst.isToken) {
      const tokRace = (inst && inst.tokenData && inst.tokenData.race) || '';
      return {
        isMonster: true,
        isSpell: false,
        isTrap: false,
        isNormal: true,
        isEffect: false,
        isFusion: false,
        isRitual: false,
        isTuner: /協調|调整/.test(tokRace),
        isSynchro: false,
        isQuickPlay: false,
        isContinuous: false,
        isEquip: false,
        isField: false,
        isCounter: false,
        isExtra: false,
        isXyz: false,
        isLink: false,
        isPendulum: false,
        staysOnFieldST: false
      };
    }
    const card = getCardMeta(inst.cardId);
    const type = card && card.data ? card.data.type : 0;
    const isMonster = (type & (T.TYPE_MONSTER || 0x1)) !== 0;
    const isSpell = (type & (T.TYPE_SPELL || 0x2)) !== 0;
    const isTrap = (type & (T.TYPE_TRAP || 0x4)) !== 0;
    const isNormal = (type & (T.TYPE_NORMAL || 0x10)) !== 0;
    const isEffect = (type & (T.TYPE_EFFECT || 0x20)) !== 0;
    const isFusion = (type & (T.TYPE_FUSION || 0x40)) !== 0;
    const isRitual = (type & (T.TYPE_RITUAL || 0x80)) !== 0;
    const isTuner = (type & (T.TYPE_TUNER || 0x1000)) !== 0;
    const isSynchro = (type & (T.TYPE_SYNCHRO || 0x2000)) !== 0;
    const isQuickPlay = (type & (T.TYPE_QUICKPLAY || 0x10000)) !== 0;
    const isContinuous = (type & (T.TYPE_CONTINUOUS || 0x20000)) !== 0;
    const isEquip = (type & (T.TYPE_EQUIP || 0x40000)) !== 0;
    const isField = (type & (T.TYPE_FIELD || 0x80000)) !== 0;
    const isCounter = (type & (T.TYPE_COUNTER || 0x100000)) !== 0;
    const isExtra = card && card.data ? Boolean(card.data.isExtra) : false;
    const isXyz = (type & (T.TYPE_XYZ || 0x800000)) !== 0;
    const isLink = (type & (T.TYPE_LINK || 0x4000000)) !== 0;
    const isPendulum = (type & (T.TYPE_PENDULUM || 0x1000000)) !== 0;
    const cnDesc = (card && card.zh_cn && card.zh_cn.desc) || '';
    const becomesEquipOrMon = (isSpell || isTrap) && /发动后[^。]*(变成|作为|当作|特殊召唤|留在场上)/.test(cnDesc);
    const staysOnFieldST = Boolean(isField || isContinuous || isEquip || isPendulum || becomesEquipOrMon);
    return {
      isMonster,
      isSpell,
      isTrap,
      isNormal,
      isEffect,
      isFusion,
      isRitual,
      isTuner,
      isSynchro,
      isQuickPlay,
      isContinuous,
      isEquip,
      isField,
      isCounter,
      isExtra,
      isXyz,
      isLink,
      isPendulum,
      staysOnFieldST
    };
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function zoneDisplayName(zone, slot) {
    switch (zone) {
      case 'emz': return `EMZ ${Number(slot) + 1}`;
      case 'mmz': return `M${Number(slot) + 1}`;
      case 'stz': return `S${Number(slot) + 1}`;
      case 'field': return t('場地', '场地');
      case 'hand': return t('手牌', '手牌');
      case 'deck': return t('牌組', '卡组');
      case 'extra': return t('額外牌組', '额外卡组');
      case 'gy': return t('墓地', '墓地');
      case 'banished': return t('除外區', '除外区');
      default: return zone;
    }
  }

  // ================= 狀態初始化與歷史管理 =================
  function buildFreshStateFromDeck(deckObj) {
    nextSeq = 1;
    const cards = {};
    const deckIds = [];
    const extraIds = [];

    const expandPool = (pool, zoneName, targetList) => {
      if (!Array.isArray(pool)) return;
      pool.forEach(entry => {
        const count = Number(entry.count || 1);
        const cardId = Number(entry.id);
        for (let i = 0; i < count; i++) {
          const instId = `inst_${nextSeq++}`;
          cards[instId] = {
            instanceId: instId,
            cardId,
            isToken: false,
            tokenData: null,
            originPool: zoneName, // 'deck' | 'extra'
            zone: zoneName,
            slotIndex: null,
            position: 'atk',
            overlays: [],
            counters: 0,
            usedEffect: false,
            usedClauses: [],
            faceUpUsedClauses: [],
            negated: false,
            extraFaceUp: false,
            customStats: null
          };
          targetList.push(instId);
        }
      });
    };

    expandPool(deckObj.main, 'deck', deckIds);
    expandPool(deckObj.extra, 'extra', extraIds);

    return {
      deckName: deckObj.name || t('預設牌組', '默认卡组'),
      cards,
      zones: {
        deck: shuffleArray(deckIds),
        extra: extraIds,
        hand: [],
        emz: [null, null],
        mmz: [null, null, null, null, null],
        stz: [null, null, null, null, null],
        field: null,
        gy: [],
        banished: []
      },
      lp: 8000,
      phase: 'MP1',
      lastCoin: null,
      lastDice: null,
      normalSummonUsed: false,
      summonCount: 0,
      turnUsedHopt: {},
      duelUsedDopt: {},
      logs: []
    };
  }

  function pushLog(stateObj, text, kind = 'action') {
    const step = stateObj.logs.length + 1;
    stateObj.logs.push({
      step,
      kind,
      text
    });
  }

  function commitMutation(mutatorFn, triggerOpts = {}) {
    if (!simState) return;
    const prevSnapshot = cloneState(simState);
    const nextState = cloneState(simState);
    const changed = mutatorFn(nextState);
    if (changed === false) return;

    historyStack.push(prevSnapshot);
    if (historyStack.length > MAX_HISTORY) historyStack.shift();
    redoStack = [];
    simState = nextState;
    pendingAction = null;
    handlePostMutationTriggers(prevSnapshot, simState, triggerOpts);
    renderAll();
  }

  function undo() {
    if (historyStack.length === 0) return;
    redoStack.push(cloneState(simState));
    simState = historyStack.pop();
    pendingAction = null;
    triggerQueue = [];
    if (activeModal && (activeModal.type === 'effectGuide' || activeModal.type === 'summonMat')) {
      closeModal();
    }
    if (selectedInstId && !simState.cards[selectedInstId]) {
      selectedInstId = null;
    }
    renderAll();
  }

  function redo() {
    if (redoStack.length === 0) return;
    historyStack.push(cloneState(simState));
    simState = redoStack.pop();
    pendingAction = null;
    triggerQueue = [];
    if (activeModal && (activeModal.type === 'effectGuide' || activeModal.type === 'summonMat')) {
      closeModal();
    }
    if (selectedInstId && !simState.cards[selectedInstId]) {
      selectedInstId = null;
    }
    renderAll();
  }

  // 從目前所在區域安全移除卡牌實例
  function detachFromCurrentZone(stateObj, instId) {
    const inst = stateObj.cards[instId];
    if (!inst) return;
    const z = inst.zone;

    if (z === 'emz' || z === 'mmz' || z === 'stz') {
      const arr = stateObj.zones[z];
      const idx = arr.indexOf(instId);
      if (idx !== -1) arr[idx] = null;
    } else if (z === 'field') {
      if (stateObj.zones.field === instId) stateObj.zones.field = null;
    } else if (z === 'overlay') {
      // 從父怪獸的 overlays 移除
      Object.values(stateObj.cards).forEach(parent => {
        if (parent.overlays && parent.overlays.length > 0) {
          const i = parent.overlays.indexOf(instId);
          if (i !== -1) parent.overlays.splice(i, 1);
        }
      });
    } else if (Array.isArray(stateObj.zones[z])) {
      const idx = stateObj.zones[z].indexOf(instId);
      if (idx !== -1) stateObj.zones[z].splice(idx, 1);
    }

    inst.slotIndex = null;
  }

  // 怪獸離場時，若有超量素材則依 OCG 規則自動全部送往墓地
  function releaseOverlaysToGyIfLeavingField(stateObj, inst, destZone) {
    if (!inst || !inst.overlays || inst.overlays.length === 0) return;
    const fieldZones = ['emz', 'mmz'];
    if (fieldZones.includes(destZone)) return; // 場上移格保留素材

    const mats = inst.overlays.slice();
    inst.overlays = [];
    mats.forEach(matId => {
      const mat = stateObj.cards[matId];
      if (!mat) return;
      if (mat.isToken) {
        delete stateObj.cards[matId];
        return;
      }
      mat.zone = 'gy';
      mat.slotIndex = null;
      mat.position = 'atk';
      mat.usedEffect = false;
      mat.usedClauses = [];
      mat.faceUpUsedClauses = [];
      mat.counters = 0;
      stateObj.zones.gy.push(matId);
    });
  }

  // 執行卡牌移動 (支援所有區域、姿態、召喚計數、通召標記、牌組頂/底/洗回)
  function moveCardInState(stateObj, instId, destZone, opts = {}) {
    const inst = stateObj.cards[instId];
    if (!inst) return false;

    const cardName = getInstCardName(inst);
    const prevZone = inst.zone;

    // 額外牌組怪獸若要回手牌/主牌組，自動改回額外牌組
    let finalDest = destZone;
    const flags = getCardTypeFlags(inst);
    if ((finalDest === 'hand' || finalDest === 'deck') && flags.isExtra) {
      finalDest = 'extra';
    }

    // Token 離場直接消滅
    if (inst.isToken && !['emz', 'mmz', 'stz', 'field'].includes(finalDest)) {
      detachFromCurrentZone(stateObj, instId);
      releaseOverlaysToGyIfLeavingField(stateObj, inst, finalDest);
      delete stateObj.cards[instId];
      pushLog(stateObj, t(`[離場消滅] ${cardName} (衍生 Token)`, `[离场消灭] ${cardName} (衍生 Token)`));
      return true;
    }

    // 確認目標格子是否已被佔用
    if (['emz', 'mmz', 'stz'].includes(finalDest)) {
      let targetSlot = opts.slotIndex;
      if (targetSlot === undefined || targetSlot === null) {
        targetSlot = stateObj.zones[finalDest].findIndex(x => x === null);
      }
      if (targetSlot < 0 || targetSlot >= stateObj.zones[finalDest].length) {
        toast(t('目標區域沒有空格', '目标区域没有空格'));
        return false;
      }
      if (stateObj.zones[finalDest][targetSlot] !== null && stateObj.zones[finalDest][targetSlot] !== instId) {
        toast(t('該格子已有卡片佔用', '该格子已有卡片占用'));
        return false;
      }
      detachFromCurrentZone(stateObj, instId);
      releaseOverlaysToGyIfLeavingField(stateObj, inst, finalDest);
      stateObj.zones[finalDest][targetSlot] = instId;
      inst.zone = finalDest;
      inst.slotIndex = targetSlot;
      inst.position = opts.position || 'atk';
      if (!['emz', 'mmz', 'stz', 'field'].includes(prevZone)) {
        inst.usedEffect = false;
        inst.usedClauses = [];
        inst.faceUpUsedClauses = [];
        inst.counters = 0;
        inst.negated = false;
        inst.extraFaceUp = false;
        inst.customStats = null;
      } else if (inst.zone !== prevZone && !(['emz', 'mmz'].includes(prevZone) && ['emz', 'mmz'].includes(inst.zone))) {
        // 跨區移動（例如怪獸貼後場、或後場怪獸跳回怪獸區）重置無效、計數、單卡已用與臨時數值
        inst.usedEffect = false;
        inst.usedClauses = [];
        inst.faceUpUsedClauses = [];
        inst.negated = false;
        inst.counters = 0;
        inst.customStats = null;
      }

      if (opts.isNormalSummon) {
        stateObj.normalSummonUsed = true;
      }
      if (opts.countSummon) {
        stateObj.summonCount += 1;
      }
      if (opts.isCardActivation) {
        markCardActivationOptInState(stateObj, instId);
      }

      const label = opts.actionLabel || t('放置', '放置');
      const extraInfo = opts.countSummon ? ` (${t('召喚數', '召唤数')}: ${stateObj.summonCount})` : '';
      pushLog(stateObj, `[${label}] ${cardName} -> ${zoneDisplayName(finalDest, targetSlot)}${extraInfo}`);
      return true;
    }

    if (finalDest === 'field') {
      // 若場地已有舊場地魔法，自動把舊場地送墓
      const oldFieldId = stateObj.zones.field;
      if (oldFieldId && oldFieldId !== instId) {
        moveCardInState(stateObj, oldFieldId, 'gy', { actionLabel: t('場地替換送墓', '场地替换送墓') });
      }
      detachFromCurrentZone(stateObj, instId);
      releaseOverlaysToGyIfLeavingField(stateObj, inst, 'field');
      stateObj.zones.field = instId;
      inst.zone = 'field';
      inst.slotIndex = 0;
      inst.position = opts.position || 'atk';
      inst.usedEffect = false;
      inst.usedClauses = [];
      inst.faceUpUsedClauses = [];
      inst.counters = 0;
      inst.negated = false;
      inst.extraFaceUp = false;
      inst.customStats = null;
      const label = opts.actionLabel || (inst.position === 'facedown_st' ? t('覆蓋場地', '覆盖场地') : t('發動場地', '发动场地'));
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    // 牌堆類區域：hand / gy / banished / deck / extra
    if (finalDest === 'extra' && !flags.isExtra && !flags.isPendulum) {
      toast(t('主牌組非靈擺卡片無法放入額外牌組', '主卡组非灵摆卡片无法放入额外卡组'));
      return false;
    }

    detachFromCurrentZone(stateObj, instId);
    releaseOverlaysToGyIfLeavingField(stateObj, inst, finalDest);
    inst.zone = finalDest;
    inst.slotIndex = null;
    inst.usedEffect = false;
    inst.usedClauses = [];
    inst.faceUpUsedClauses = [];
    inst.counters = 0;
    inst.negated = false;
    inst.customStats = null;
    inst.extraFaceUp = finalDest === 'extra' ? Boolean(opts.extraFaceUp) : false;
    inst.position = opts.position || 'atk';

    if (finalDest === 'deck') {
      if (opts.deckPos === 'bottom') {
        stateObj.zones.deck.unshift(instId);
        pushLog(stateObj, `[${t('回牌組底', '回卡组底')}] ${cardName}`);
      } else if (opts.deckPos === 'shuffle') {
        stateObj.zones.deck.push(instId);
        stateObj.zones.deck = shuffleArray(stateObj.zones.deck);
        pushLog(stateObj, `[${t('洗回牌組', '洗回卡组')}] ${cardName}`);
      } else {
        stateObj.zones.deck.push(instId);
        pushLog(stateObj, `[${t('回牌組頂', '回卡组顶')}] ${cardName}`);
      }
      return true;
    }

    if (finalDest === 'extra') {
      if (!flags.isExtra && flags.isPendulum && opts.extraFaceUp === undefined) {
        inst.extraFaceUp = true;
      }
      stateObj.zones.extra.push(instId);
      const label = inst.extraFaceUp ? t('表側進額外', '表侧进额外') : t('回額外牌組', '回额外卡组');
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    if (finalDest === 'hand') {
      stateObj.zones.hand.push(instId);
      const label = opts.actionLabel || (prevZone === 'deck' ? t('檢索加入手牌', '检索加入手牌') : t('回手牌', '回手牌'));
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    if (finalDest === 'gy') {
      stateObj.zones.gy.push(instId);
      const label = opts.actionLabel || t('送墓', '送墓');
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    if (finalDest === 'banished') {
      stateObj.zones.banished.push(instId);
      const isFd = inst.position === 'facedown_banished';
      const label = opts.actionLabel || (isFd ? t('裡側除外', '里侧除外') : t('除外', '除外'));
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    return false;
  }

  // 疊放為超量素材
  function attachAsOverlayInState(stateObj, materialId, hostId) {
    if (materialId === hostId) return false;
    const mat = stateObj.cards[materialId];
    const host = stateObj.cards[hostId];
    if (!mat || !host) return false;
    if (mat.isToken || host.isToken) {
      toast(t('衍生 Token 無法作為超量素材或持有超量素材', '衍生 Token 无法作为超量素材或持有超量素材'));
      return false;
    }
    if (!['emz', 'mmz'].includes(host.zone)) return false;

    detachFromCurrentZone(stateObj, materialId);
    // 若素材自己本身也有超量素材，先將子素材送墓
    releaseOverlaysToGyIfLeavingField(stateObj, mat, 'overlay');
    mat.zone = 'overlay';
    mat.slotIndex = null;
    mat.position = 'atk';
    mat.usedEffect = false;
    mat.usedClauses = [];
    mat.faceUpUsedClauses = [];
    mat.counters = 0;
    mat.negated = false;
    mat.extraFaceUp = false;
    mat.customStats = null;

    if (!Array.isArray(host.overlays)) host.overlays = [];
    host.overlays.push(materialId);

    pushLog(
      stateObj,
      `[${t('疊放素材', '叠放素材')}] ${getInstCardName(mat)} -> ${getInstCardName(host)} (${t('素材', '素材')}: ${host.overlays.length})`
    );
    return true;
  }

  // ================= MD 風格效果條文解析與語意動作引擎 =================
  const ATTR_TEXT_PATTERNS = [
    { mask: 0x01, re: /地属性|地屬性/, tw: '地屬性', cn: '地属性' },
    { mask: 0x02, re: /水属性|水屬性/, tw: '水屬性', cn: '水属性' },
    { mask: 0x04, re: /炎属性|炎屬性/, tw: '炎屬性', cn: '炎属性' },
    { mask: 0x08, re: /风属性|風屬性/, tw: '風屬性', cn: '风属性' },
    { mask: 0x10, re: /光属性|光屬性/, tw: '光屬性', cn: '光属性' },
    { mask: 0x20, re: /暗属性|暗屬性|闇屬性/, tw: '暗屬性', cn: '暗属性' },
    { mask: 0x40, re: /神属性|神屬性/, tw: '神屬性', cn: '神属性' }
  ];

  const RACE_TEXT_PATTERNS = [
    { mask: 0x8000, re: /兽战士族|獸戰士族/g, tw: '獸戰士族', cn: '兽战士族' },
    { mask: 0x2, re: /魔法师族|魔法使族/g, tw: '魔法使族', cn: '魔法师族' },
    { mask: 0x1000000, re: /电子界族|電子界族/g, tw: '電子界族', cn: '电子界族' },
    { mask: 0x100000, re: /念动力族|念動力族/g, tw: '念動力族', cn: '念动力族' },
    { mask: 0x80000, re: /爬虫类族|爬蟲類族/g, tw: '爬蟲類族', cn: '爬虫类族' },
    { mask: 0x200000, re: /幻神兽族|幻神獸族/g, tw: '幻神獸族', cn: '幻神兽族' },
    { mask: 0x400000, re: /创造神族|創造神族/g, tw: '創造神族', cn: '创造神族' },
    { mask: 0x2000000, re: /幻想魔族/g, tw: '幻想魔族', cn: '幻想魔族' },
    { mask: 0x200, re: /鸟兽族|鳥獸族/g, tw: '鳥獸族', cn: '鸟兽族' },
    { mask: 0x40000, re: /海龙族|海龍族/g, tw: '海龍族', cn: '海龙族' },
    { mask: 0x800000, re: /幻龙族|幻龍族/g, tw: '幻龍族', cn: '幻龙族' },
    { mask: 0x10000, re: /恐龙族|恐龍族/g, tw: '恐龍族', cn: '恐龙族' },
    { mask: 0x1, re: /战士族|戰士族/g, tw: '戰士族', cn: '战士族' },
    { mask: 0x4, re: /天使族/g, tw: '天使族', cn: '天使族' },
    { mask: 0x8, re: /恶魔族|惡魔族/g, tw: '惡魔族', cn: '恶魔族' },
    { mask: 0x10, re: /不死族/g, tw: '不死族', cn: '不死族' },
    { mask: 0x20, re: /机械族|機械族/g, tw: '機械族', cn: '机械族' },
    { mask: 0x100, re: /岩石族/g, tw: '岩石族', cn: '岩石族' },
    { mask: 0x400, re: /植物族/g, tw: '植物族', cn: '植物族' },
    { mask: 0x800, re: /昆虫族|昆蟲族/g, tw: '昆蟲族', cn: '昆虫族' },
    { mask: 0x40, re: /水族/g, tw: '水族', cn: '水族' },
    { mask: 0x80, re: /炎族/g, tw: '炎族', cn: '炎族' },
    { mask: 0x1000, re: /雷族/g, tw: '雷族', cn: '雷族' },
    { mask: 0x2000, re: /龙族|龍族/g, tw: '龍族', cn: '龙族' },
    { mask: 0x4000, re: /兽族|獸族/g, tw: '獸族', cn: '兽族' },
    { mask: 0x20000, re: /鱼族|魚族/g, tw: '魚族', cn: '鱼族' }
  ];

  function unpackSetcodes(cardMeta) {
    const rawSc = cardMeta && cardMeta.raw && cardMeta.raw.data ? cardMeta.raw.data.setcode : 0;
    if (!rawSc) return [];
    const out = [];
    try {
      let v = BigInt(rawSc);
      for (let i = 0; i < 4 && v > 0n; i++) {
        const chunk = Number(v & 0xffffn);
        if (chunk > 0) out.push(chunk);
        v >>= 16n;
      }
    } catch (_) {
      const n = Number(rawSc) || 0;
      if (n & 0xffff) out.push(n & 0xffff);
      if ((n >>> 16) & 0xffff) out.push((n >>> 16) & 0xffff);
    }
    return out;
  }

  function cardMatchesTerm(cardMeta, term) {
    if (!cardMeta || !term) return false;
    const q = term.trim().toLowerCase();
    if (!q) return false;
    const names = [
      cardMeta.zh_cn && cardMeta.zh_cn.name,
      cardMeta.zh_tw && cardMeta.zh_tw.name,
      ...(cardMeta.aliases || [])
    ].filter(Boolean);
    if (names.some(n => String(n).toLowerCase().includes(q))) return true;
    const cnDesc = (cardMeta.zh_cn && cardMeta.zh_cn.desc) || '';
    const twDesc = (cardMeta.zh_tw && cardMeta.zh_tw.desc) || '';
    if (cnDesc.includes(`当作「${term}」`) || twDesc.includes(`當作「${term}」`)) return true;
    return false;
  }

  function cardMatchesArchetypeTerm(targetMeta, term, sourceMeta) {
    if (cardMatchesTerm(targetMeta, term)) return true;
    if (sourceMeta && cardMatchesTerm(sourceMeta, term)) {
      const srcCodes = unpackSetcodes(sourceMeta);
      const tgtCodes = unpackSetcodes(targetMeta);
      if (srcCodes.length === 1 && tgtCodes.length > 0) {
        const sc = srcCodes[0];
        const base = sc & 0x0fff;
        const sub = sc & 0xf000;
        return tgtCodes.some(tc => tc === sc || (sub === 0 && (tc & 0x0fff) === base));
      }
    }
    return false;
  }

  function cardHasActivatableEffect(inst) {
    if (!inst || inst.isToken) return false;
    const flags = getCardTypeFlags(inst);
    if (flags.isMonster && flags.isNormal && !flags.isPendulum) return false;
    const parsed = parseCardClauses(inst, 'auto');
    return parsed.clauses.length > 0;
  }

  function splitClauseActivationBoundary(text) {
    if (!text) return { condCost: '', effect: '' };
    const clean = text.trim();
    const flipMatch = clean.match(/^(?:反转|反轉)[：:]\s*([\s\S]*)$/);
    if (flipMatch) {
      return { condCost: clean.slice(0, clean.indexOf(flipMatch[1])).trim(), effect: flipMatch[1].trim() };
    }
    const boundaryRe = /^([^。]*?(?:才能发动|才能發動|可以发动|可以發動|场合发动|場合發動|时发动|時發動|阶段发动|階段發動|宣言时发动|宣言時發動|选择[^。]*?发动|選擇[^。]*?發動|除外发动|除外發動|解放发动|解放發動)(?:（[^）]*）|\([^)]*\))?[。])\s*([\s\S]*)$/;
    const m = clean.match(boundaryRe);
    if (m) {
      return { condCost: m[1].trim(), effect: (m[2] || '').trim() };
    }
    return { condCost: '', effect: clean };
  }

  function detectInlineClauseOptKind(cnStr) {
    if (!cnStr) return 'none';
    if (/(?:这个卡名|此卡名|「[^」]+」)的这个效果(?:在)?决斗中只能(?:使用|发动|适用)[1１一]次|这个效果(?:在)?决斗中只能(?:使用|发动|适用)[1１一]次/.test(cnStr)) {
      return 'dopt';
    }
    if (/(?:这个卡名|此卡名|「[^」]+」)的这个效果[1１一]回合只能(?:使用|发动|适用)[1１一]次/.test(cnStr)) {
      return 'hopt';
    }
    if (/只在这张卡在场上表侧表示存在能(?:使用|发动|适用)[1１一]次|只要这张卡在场上表侧表示存在只能有[1１一]次/.test(cnStr)) {
      return 'faceup_once';
    }
    const cleanSopt = cnStr
      .replace(/（[^）]*以下效果[1１一]回合各能[^）]*）/g, '')
      .replace(/（这个回合[，]?这个卡名的这个效果不能选同名卡）/g, '')
      .replace(/[1１一]回合(?:各)?(?:只)?有[1１一]次不会被(?:战斗|效果|战斗[·・]效果)破坏/g, '')
      .replace(/同一连锁上最多[1１一]次/g, '')
      .replace(/在同[1１一]次的战斗阶段/g, '')
      .replace(/进行第[1１一]次/g, '')
      .replace(/受到的战斗伤害只有[1１一]次/g, '')
      .replace(/通常召唤外加上只有[1１一]次/g, '')
      .replace(/[1１一]回合魔法[·・]陷阱卡只能发动[1１一]次|[1１一]回合只能有[1１一]次把魔法[·・]陷阱卡发动/g, '');
    if (/(?:[1１一]回合[1１一]次|(?:自己[·・]对方|对方|自己)的?回合(?:的?(?:主要|准备|结束|战斗)阶段)?(?:才能发动|可以发动|发动)?[1１一]次|(?:主要|准备|结束|战斗)阶段[1１一]次|回合(?:的(?:自己|对方)?(?:主要|准备|结束|战斗)阶段)?(?:时)?(?:才能发动|只有|可以发动)?[1１一]次|[1１一]回合(?:只能|只有|可以)(?:使用|发动|改变|适用|有)[1１一]次)/.test(cleanSopt)) {
      return 'sopt';
    }
    return 'none';
  }

  function parseCardClauses(inst, sectionMode = 'auto') {
    const empty = {
      hasEffect: false,
      section: 'monster',
      hasPendulum: false,
      hasMonsterEffect: false,
      summonReq: '',
      headerNotes: [],
      cardActivationHopt: false,
      cardActivationDopt: false,
      clauses: []
    };
    if (!inst || inst.isToken) return empty;
    const meta = getCardMeta(inst.cardId);
    if (!meta) return empty;
    const flags = getCardTypeFlags(inst);
    const hasPendulum = Boolean(meta.zh_cn && meta.zh_cn.pdesc && meta.zh_cn.pdesc.trim());
    const hasMonsterEffect = !(flags.isMonster && flags.isNormal);

    let section = 'monster';
    if (sectionMode === 'pendulum' && hasPendulum) {
      section = 'pendulum';
    } else if (sectionMode === 'monster') {
      section = 'monster';
    } else if (hasPendulum && inst.zone === 'stz') {
      section = 'pendulum';
    } else if (!hasMonsterEffect && hasPendulum) {
      section = 'pendulum';
    }

    if (section === 'monster' && !hasMonsterEffect) {
      return { ...empty, hasPendulum, hasMonsterEffect };
    }

    const cnRaw = section === 'pendulum' ? (meta.zh_cn.pdesc || '') : (meta.zh_cn.desc || '');
    const dispRaw = section === 'pendulum'
      ? ((isTw() ? meta.zh_tw.pdesc : meta.zh_cn.pdesc) || '')
      : ((isTw() ? meta.zh_tw.desc : meta.zh_cn.desc) || '');

    const cnLines = cnRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const dispLines = dispRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (cnLines.length === 0) {
      return { ...empty, section, hasPendulum, hasMonsterEffect };
    }

    const cardActivationDopt = section === 'monster' && /(?:这个卡名|此卡名)的卡(?:在)?决斗中只能发动[1１一]张|「[^」]+」(?:在)?决斗中只能发动[1１一]张/.test(cnRaw);
    const cardActivationHopt = section === 'monster' && !cardActivationDopt && /(?:这个卡名|此卡名)的卡在[1１一]回合只能发动[1１一]张|「[^」]+」在[1１一]回合只能发动[1１一]张/.test(cnRaw);

    const doptSet = new Set();
    let doptAll = false;
    const hoptSet = new Set();
    let hoptAll = false;
    let bulletHoptAll = false;
    const sharedHoptGroups = [];

    cnRaw.split(/[\r\n。]+/).map(s => s.trim()).filter(Boolean).forEach(sent => {
      if (/^([①-⑩]|\(\d+\)|●|•)/.test(sent)) return;
      if (!/(?:这个卡名|此卡名|「[^」]+」|自己对「[^」]+」)/.test(sent)) return;

      // 以逗號與分號切分子句，防止「①的效果在同一連鎖上只能發動1次，②的效果1回合只能使用1次」或「②的效果1回合只能使用1次，①②的效果發動的決鬥中...」跨子句誤判！
      const segs = sent.split(/[，,；;]/).map(x => x.trim()).filter(Boolean);
      for (const seg of segs) {
        const sharedM = seg.match(/([①②③④⑤⑥⑦⑧⑨⑩]+)?(?:的)?(?:怪兽|灵摆)?效果[1１一]回合只能有[1１一]次使用其中任意[1１一]个/);
        if (sharedM) {
          const syms = sharedM[1] ? Array.from(sharedM[1]) : null;
          sharedHoptGroups.push({
            symbols: syms,
            groupId: syms ? syms.join('') : 'ALL'
          });
          continue;
        }

        if (/同一连锁上/.test(seg)) {
          continue;
        }

        if (/决斗中/.test(seg) && /[1１一]次/.test(seg) && !/发动的决斗/.test(seg)) {
          const dNumRe = /([①②③④⑤⑥⑦⑧⑨⑩]+)(?:的(?:怪兽|灵摆)?效果|的方法的特殊召唤)[^①-⑩]*?决斗中(?:各能|只能)(?:使用|发动|有|适用)[1１一]次/g;
          let dm;
          let hitD = false;
          while ((dm = dNumRe.exec(seg)) !== null) {
            hitD = true;
            Array.from(dm[1]).forEach(ch => doptSet.add(ch));
          }
          if (!hitD && /(?:这个卡名|此卡名|「[^」]+」)的(?:每个|怪兽|灵摆)?效果(?:在)?决斗中(?:只能|各能)(?:使用|发动|适用)[1１一]次/.test(seg)) {
            doptAll = true;
          }
          continue;
        }

        if (/[1１一]回合/.test(seg) && !/发动的回合|发动的决斗/.test(seg)) {
          if (/(?:这个卡名|此卡名|「[^」]+」)的以下效果[1１一]回合各能(?:选择|使用|发动|适用)[1１一]次/.test(seg)) {
            bulletHoptAll = true;
          }
          const hNumRe = /([①②③④⑤⑥⑦⑧⑨⑩]+)(?:的(?:怪兽|灵摆)?效果|的方法的特殊召唤)[^①-⑩]*?[1１一]回合(?:各能|只能)(?:使用|发动|有|适用)[1１一]次/g;
          let hm;
          let hitH = false;
          while ((hm = hNumRe.exec(seg)) !== null) {
            hitH = true;
            Array.from(hm[1]).forEach(ch => hoptSet.add(ch));
          }
          if (!hitH && (
            /(?:这个卡名|此卡名|「[^」]+」)的(?:每个|怪兽|灵摆)?效果[1１一]回合(?:只能|各能)(?:使用|发动|适用)[1１一]次/.test(seg) ||
            /自己对「[^」]+」[1１一]回合只能有[1１一]次特殊召唤[^。]*那个效果[1１一]回合只能(?:使用|发动)[1１一]次/.test(seg)
          )) {
            hoptAll = true;
          }
        }
      }
    });

    let summonReq = '';
    const headerNotes = [];
    const clauses = [];
    const optOnlyRe = /^(?:(?:这个卡名|此卡名|「[^」]+」|自己对「[^」]+」)[^。]*(?:[1１一]回合[^。]*(?:使用|发动|發動|特殊召唤|特殊召喚)|决斗中[^。]*(?:使用|发动)|规则上|規則上)[^。]*[。]?)+$/;

    for (let i = 0; i < cnLines.length; i++) {
      const cnLine = cnLines[i];
      const dispLine = dispLines[i] || cnLine;

      // 額外/儀式怪獸首行素材條件
      if (i === 0 && section === 'monster' && (flags.isExtra || flags.isRitual)) {
        if (!/^([①-⑩]|\(\d+\)|●|•)/.test(cnLine) && !/^(?:这个卡名|此卡名|这张卡|此卡|自己对)/.test(cnLine)) {
          summonReq = dispLine;
          continue;
        }
      }

      // 編號條款 ①②③...
      const numMatchCn = cnLine.match(/^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\))\s*[：:]?\s*([\s\S]*)$/);
      const numMatchDisp = dispLine.match(/^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\))\s*[：:]?\s*([\s\S]*)$/);
      if (numMatchCn) {
        const symbol = numMatchCn[1].replace(/[()]/g, '');
        const bodyCn = numMatchCn[2].trim();
        const bodyDisp = numMatchDisp ? numMatchDisp[2].trim() : dispLine;
        const splitCn = splitClauseActivationBoundary(bodyCn);
        const splitDisp = splitClauseActivationBoundary(bodyDisp);
        clauses.push({
          symbol,
          cnText: bodyCn,
          dispText: bodyDisp,
          condCostCn: splitCn.condCost,
          effectCn: splitCn.effect,
          condCostDisp: splitDisp.condCost,
          effectDisp: splitDisp.effect,
          bullets: []
        });
        continue;
      }

      // 子項目 ●（若位於第一個編號條款 ① 之前，屬前置召喚手續而非獨立 ① 條款，避免產生重複 ①）
      if (cnLine.startsWith('●') || cnLine.startsWith('•')) {
        if (clauses.length === 0 && cnLines.slice(i + 1).some(l => /^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\))/.test(l))) {
          headerNotes.push(dispLine);
          continue;
        }
        const bCn = cnLine.slice(1).trim();
        const bDisp = dispLine.replace(/^[●•]\s*/, '').trim();
        if (clauses.length === 0) {
          clauses.push({
            symbol: '①',
            cnText: '',
            dispText: '',
            condCostCn: '',
            effectCn: '',
            condCostDisp: '',
            effectDisp: '',
            bullets: []
          });
        }
        const last = clauses[clauses.length - 1];
        last.bullets.push({ cn: bCn, disp: bDisp });
        continue;
      }

      // 尚未進入編號條款前的一回合一次自肅或固有特召手續
      if (clauses.length === 0) {
        if (optOnlyRe.test(cnLine)) {
          headerNotes.push(dispLine);
          continue;
        }
        if (/不能通常召唤/.test(cnLine) && /(?:才能|可以)特殊召唤/.test(cnLine)) {
          const spSplitCn = cnLine.replace(/^这张卡不能通常召唤[。]\s*/, '');
          const spSplitDisp = dispLine.replace(/^(?:這張卡|这张卡|此卡)不能通常(?:召喚|召唤)[。]\s*/, '');
          clauses.push({
            symbol: t('特召', '特召'),
            isSummonProc: true,
            cnText: cnLine,
            dispText: dispLine,
            condCostCn: spSplitCn,
            effectCn: '这张卡特殊召唤。',
            condCostDisp: spSplitDisp,
            effectDisp: t('將此卡特殊召喚。', '将此卡特殊召唤。'),
            bullets: []
          });
          continue;
        }
        if (/不能通常召唤/.test(cnLine) && cnLines.length > i + 1) {
          headerNotes.push(dispLine);
          continue;
        }
        if (cnLines.slice(i + 1).some(l => /^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\))/.test(l))) {
          headerNotes.push(dispLine);
          continue;
        }
      }

      // 舊版無編號卡片效果段落
      const splitCn = splitClauseActivationBoundary(cnLine);
      const splitDisp = splitClauseActivationBoundary(dispLine);
      clauses.push({
        symbol: clauses.length === 0 ? '①' : String(clauses.length + 1),
        cnText: cnLine,
        dispText: dispLine,
        condCostCn: splitCn.condCost,
        effectCn: splitCn.effect,
        condCostDisp: splitDisp.condCost,
        effectDisp: splitDisp.effect,
        bullets: []
      });
    }

    // 為每個條款與 ● 子效果套用四級 OPT 分類與發動區域提示
    const allClauseSyms = clauses.map(c => c.symbol);
    clauses.forEach((cl, cIdx) => {
      const bulletEachHopt = bulletHoptAll || /(?:这个卡名|此卡名|「[^」]+」)[^。]*以下效果[1１一]回合各能(?:选择|使用|发动|适用)[1１一]次/.test(cl.cnText);
      const bulletEachSopt = !bulletEachHopt && /以下效果(?:[1１一]回合)?各能(?:选择|使用|发动|适用)[1１一]次/.test(cl.cnText);
      if (Array.isArray(cl.bullets)) {
        cl.bullets.forEach(b => {
          if (bulletEachHopt) {
            b.optKind = 'hopt';
          } else if (bulletEachSopt) {
            b.optKind = 'sopt';
          } else {
            b.optKind = detectInlineClauseOptKind(b.cn);
          }
        });
      }

      const mentionsGyOrBanSelf = /(?:墓地|除外)[^。]*这张卡|这张卡[^。]*(?:在墓地|从墓地|送去墓地|被除外|除外的场合)/.test(cl.cnText);
      cl.isCardActClause = Boolean(
        section === 'monster' &&
        (flags.isSpell || flags.isTrap) &&
        ((!flags.staysOnFieldST && cIdx === 0 && !mentionsGyOrBanSelf) || /作为这张卡的?发动时的效果处理/.test(cl.cnText))
      );

      const sharedGrp = sharedHoptGroups.find(g => !g.symbols || g.symbols.includes(cl.symbol));
      if (doptAll || doptSet.has(cl.symbol) || (cl.isCardActClause && cardActivationDopt)) {
        cl.optKind = 'dopt';
      } else if (sharedGrp) {
        cl.optKind = 'hopt_shared';
        cl.sharedGroupId = sharedGrp.groupId;
        cl.sharedSymbols = sharedGrp.symbols || allClauseSyms;
      } else if (hoptAll || hoptSet.has(cl.symbol) || (cl.isCardActClause && cardActivationHopt)) {
        cl.optKind = 'hopt';
      } else {
        cl.optKind = detectInlineClauseOptKind(cl.cnText);
      }

      const hasActionOrActWord = Boolean(
        cl.isSummonProc ||
        cl.isCardActClause ||
        /发动|發動|特殊召唤|加入手卡|抽\d+张|送去墓地|除外|放置|盖放/.test(cl.cnText) ||
        (cl.bullets && cl.bullets.some(b => /发动|發動|特殊召唤|加入手卡|抽\d+张|送去墓地|除外/.test(b.cn)))
      );
      cl.isPassive = !hasActionOrActWord && cl.optKind === 'none';

      // 推斷條款主要適用區域（僅供外部快捷按鈕與預設分頁判斷，不隱藏分頁）
      if (section === 'pendulum') {
        cl.zoneHint = 'stz';
      } else if (/^(?:把这张卡抽到时|这张卡抽到时|这张卡在手卡存在的场合)|^把(?:手卡的)?这张卡从手卡(?:丢弃|送去墓地|解放)|这张卡可以从手卡特殊召唤/.test(cl.cnText) && !/手卡[·・](?:场上|墓地)/.test(cl.cnText.slice(0, 18))) {
        cl.zoneHint = 'hand';
      } else if (/^(?:这张卡在墓地存在的场合)|^把墓地的这张卡(?:除外|回到|送去)|^这张卡从墓地特殊召唤/.test(cl.cnText)) {
        cl.zoneHint = 'gy';
      } else if ((flags.isSpell || flags.isTrap) && !mentionsGyOrBanSelf) {
        cl.zoneHint = 'field_or_hand_act';
      } else {
        cl.zoneHint = 'any';
      }
    });

    return {
      hasEffect: clauses.length > 0,
      section,
      hasPendulum,
      hasMonsterEffect,
      summonReq,
      headerNotes,
      cardActivationHopt,
      cardActivationDopt,
      clauses
    };
  }

  // ================= 四級 OPT 狀態查詢、嚴格鎖定 (方案 B) 與重置輔助 =================
  function getOptBadgeMeta(optKind, sharedSymbols = null) {
    switch (optKind) {
      case 'dopt':
        return { short: t('決鬥1次', '决斗1次'), full: t('決鬥中只能使用一次', '决斗中只能使用一次'), cls: 'opt-dopt' };
      case 'hopt_shared': {
        const symTxt = Array.isArray(sharedSymbols) && sharedSymbols.length > 0 ? ` (${sharedSymbols.join('/')})` : '';
        return { short: t('卡名擇一', '卡名择一'), full: `${t('卡名一回合只能擇一使用', '卡名一回合只能择一使用')}${symTxt}`, cls: 'opt-shared' };
      }
      case 'hopt':
        return { short: t('卡名1次', '卡名1次'), full: t('卡名一回合一次', '卡名一回合一次'), cls: 'opt-hopt' };
      case 'faceup_once':
        return { short: t('表側1次', '表侧1次'), full: t('表側存在期間只能使用一次', '表侧存在期间只能使用一次'), cls: 'opt-sopt' };
      case 'sopt':
        return { short: t('單卡1次', '单卡1次'), full: t('單卡一回合一次', '单卡一回合一次'), cls: 'opt-sopt' };
      case 'passive':
        return { short: t('永續/規則', '永续/规则'), full: t('永續適用 / 規則效果', '永续适用 / 规则效果'), cls: 'opt-passive' };
      default:
        return { short: t('無限制', '无限制'), full: t('無一回合一次限制', '无一回合一次限制'), cls: 'opt-none' };
    }
  }

  function isClauseApplicableInZone(cl, inst, section) {
    if (!cl || !inst) return true;
    const z = inst.zone;
    if (section === 'pendulum') return z === 'stz';
    if (cl.zoneHint === 'hand') return z === 'hand';
    if (cl.zoneHint === 'gy') return z === 'gy';
    if (cl.zoneHint === 'field_or_hand_act') return ['hand', 'stz', 'field'].includes(z);
    if (['emz', 'mmz', 'stz', 'field'].includes(z)) {
      return cl.zoneHint !== 'hand' && cl.zoneHint !== 'gy';
    }
    return true;
  }

  function getClauseOptStatus(stateObj, inst, parsed, clauseIdx, bulletIdx = -1) {
    const cl = parsed && parsed.clauses ? parsed.clauses[clauseIdx] : null;
    if (!stateObj || !inst || !cl) {
      return { optKind: 'none', badge: getOptBadgeMeta('none'), isLocked: false, lockScope: null, lockReason: '' };
    }
    if (cl.isPassive) {
      return { optKind: 'passive', badge: getOptBadgeMeta('passive'), isLocked: false, lockScope: null, lockReason: '' };
    }

    const hoptMap = stateObj.turnUsedHopt || {};
    const doptMap = stateObj.duelUsedDopt || {};
    const usedArr = Array.isArray(inst.usedClauses) ? inst.usedClauses : [];
    const fuArr = Array.isArray(inst.faceUpUsedClauses) ? inst.faceUpUsedClauses : [];
    const sec = parsed.section || 'monster';
    const cid = inst.cardId;

    let parentLocked = false;
    let parentScope = null;
    let parentReason = '';

    if (cl.optKind === 'dopt') {
      const k1 = `${cid}:${sec}:${cl.symbol}`;
      const kAct = cl.isCardActClause ? `${cid}:card_act` : null;
      if (doptMap[k1] || (kAct && doptMap[kAct])) {
        parentLocked = true;
        parentScope = 'dopt';
        parentReason = t('本場決鬥已發動過同名卡此效果（決鬥中只能使用一次；需重抽新局或手動重置解鎖）。', '本场决斗已发动过同名卡此效果（决斗中只能使用一次；需重抽新局或手动重置解锁）。');
      }
    } else if (cl.optKind === 'hopt_shared') {
      const kShared = `${cid}:${sec}:shared:${cl.sharedGroupId || 'ALL'}`;
      if (hoptMap[kShared]) {
        parentLocked = true;
        parentScope = 'hopt';
        parentReason = t('本回合已發動過此卡名的共用擇一效果（同名卡本回合不可再發動其他選項；按「下一回合」或手動重置解鎖）。', '本回合已发动过此卡名的共用择一效果（同名卡本回合不可再发动其他选项；按「下一回合」或手动重置解锁）。');
      }
    } else if (cl.optKind === 'hopt') {
      const k1 = `${cid}:${sec}:${cl.symbol}`;
      const kAct = cl.isCardActClause ? `${cid}:card_act` : null;
      if (hoptMap[k1] || (kAct && hoptMap[kAct])) {
        parentLocked = true;
        parentScope = 'hopt';
        parentReason = t('本回合已發動過同名卡的此效果（綁定卡名一回合一次，離場重跳或第 2 張同名卡亦不可再發動；按「下一回合」或手動重置解鎖）。', '本回合已发动过同名卡的此效果（绑定卡名一回合一次，离场重跳或第 2 张同名卡亦不可再发动；按「下一回合」或手动重置解锁）。');
      }
    } else if (cl.optKind === 'faceup_once') {
      const kFu = `${sec}:${cl.symbol}`;
      if (fuArr.includes(kFu)) {
        parentLocked = true;
        parentScope = 'sopt';
        parentReason = t('此卡在場上表側表示存在期間已發動過此效果（需離場重跳、蓋回裡側或手動重置才會解鎖）。', '此卡在场上表侧表示存在期间已发动过此效果（需离场重跳、盖回里侧或手动重置才会解锁）。');
      }
    } else if (cl.optKind === 'sopt') {
      const kSopt = `${sec}:${cl.symbol}`;
      if (usedArr.includes(kSopt) || usedArr.includes(cl.symbol)) {
        parentLocked = true;
        parentScope = 'sopt';
        parentReason = t('場上這張實體卡本回合已發動過此效果（單卡一回合一次；離場重跳、蓋回裡側、換第 2 張同名卡、按「下一回合」或手動重置皆可解鎖）。', '场上这张实体卡本回合已发动过此效果（单卡一回合一次；离场重跳、盖回里侧、换第 2 张同名卡、按「下一回合」或手动重置皆可解锁）。');
      }
    }

    // 檢查 ● 子效果鎖定狀態
    if (Array.isArray(cl.bullets) && cl.bullets.length > 0) {
      const checkSingleBullet = (bIdx) => {
        const b = cl.bullets[bIdx];
        if (!b || !b.optKind || b.optKind === 'none') return { locked: false, kind: 'none', scope: null, reason: '' };
        if (b.optKind === 'dopt' && doptMap[`${cid}:${sec}:${cl.symbol}:b${bIdx}`]) {
          return { locked: true, kind: 'dopt', scope: 'dopt', reason: t('此 ● 子效果於本場決鬥已使用過。', '此 ● 子效果于本场决斗已使用过。') };
        }
        if (b.optKind === 'hopt' && hoptMap[`${cid}:${sec}:${cl.symbol}:b${bIdx}`]) {
          return {
            locked: true,
            kind: 'hopt',
            scope: 'hopt',
            reason: t('本回合已選擇過同名卡的此 ● 子效果（卡名一回合各能選擇一次；請改選其他未鎖定的 ● 子效果，或按「下一回合」解鎖）。', '本回合已选择过同名卡的此 ● 子效果（卡名一回合各能选择一次；请改选其他未锁定的 ● 子效果，或按「下一回合」解锁）。')
          };
        }
        if (b.optKind === 'faceup_once' && fuArr.includes(`${sec}:${cl.symbol}:b${bIdx}`)) {
          return { locked: true, kind: 'faceup_once', scope: 'sopt', reason: t('此卡表側存在期間已發動過此 ● 子效果。', '此卡表侧存在期间已发动过此 ● 子效果。') };
        }
        if (b.optKind === 'sopt' && usedArr.includes(`${sec}:${cl.symbol}:b${bIdx}`)) {
          return {
            locked: true,
            kind: 'sopt',
            scope: 'sopt',
            reason: t('場上這張實體卡本回合已發動過此 ● 子效果（單卡一回合一次；離場重跳、換第 2 張同名卡或按「下一回合」解鎖）。', '场上这张实体卡本回合已发动过此 ● 子效果（单卡一回合一次；离场重跳、换第 2 张同名卡或按「下一回合」解锁）。')
          };
        }
        return { locked: false, kind: b.optKind, scope: null, reason: '' };
      };

      if (bulletIdx >= 0 && cl.bullets[bulletIdx]) {
        const bRes = checkSingleBullet(bulletIdx);
        const effKind = cl.optKind !== 'none' ? cl.optKind : bRes.kind;
        if (parentLocked) {
          return { optKind: effKind, badge: getOptBadgeMeta(effKind, cl.sharedSymbols), isLocked: true, lockScope: parentScope, lockReason: parentReason };
        }
        if (bRes.locked) {
          return { optKind: bRes.kind, badge: getOptBadgeMeta(bRes.kind), isLocked: true, lockScope: bRes.scope, lockReason: bRes.reason };
        }
        return { optKind: effKind, badge: getOptBadgeMeta(effKind, cl.sharedSymbols), isLocked: false, lockScope: null, lockReason: '' };
      }

      // 未指定單一 bullet 時（例如分頁籤總覽）：若所有可發動的子項目皆已鎖定，視為整條鎖定
      if (!parentLocked) {
        const actBulletIndices = cl.bullets
          .map((b, idx) => ({ b, idx }))
          .filter(x => /发动|發動|特殊召唤|加入手卡|抽\d+张|送去墓地|除外/.test(x.b.cn) || x.b.optKind !== 'none');
        if (actBulletIndices.length > 0 && actBulletIndices.every(x => checkSingleBullet(x.idx).locked)) {
          const firstB = checkSingleBullet(actBulletIndices[0].idx);
          return {
            optKind: firstB.kind,
            badge: getOptBadgeMeta(firstB.kind),
            isLocked: true,
            lockScope: firstB.scope,
            lockReason: firstB.reason
          };
        }
        if (cl.optKind === 'none' && actBulletIndices.length > 0 && actBulletIndices.every(x => x.b.optKind === actBulletIndices[0].b.optKind && x.b.optKind !== 'none')) {
          const bKind = actBulletIndices[0].b.optKind;
          return { optKind: bKind, badge: getOptBadgeMeta(bKind), isLocked: false, lockScope: null, lockReason: '' };
        }
      }
    }

    return {
      optKind: cl.optKind,
      badge: getOptBadgeMeta(cl.optKind, cl.sharedSymbols),
      isLocked: parentLocked,
      lockScope: parentScope,
      lockReason: parentReason
    };
  }

  function isCardActivationLocked(stateObj, inst) {
    if (!stateObj || !inst || inst.isToken) return { locked: false, reason: '' };
    const flags = getCardTypeFlags(inst);
    if (!flags.isSpell && !flags.isTrap) return { locked: false, reason: '' };
    const parsed = parseCardClauses(inst, 'monster');
    const hoptMap = stateObj.turnUsedHopt || {};
    const doptMap = stateObj.duelUsedDopt || {};
    if (parsed.cardActivationDopt && doptMap[`${inst.cardId}:card_act`]) {
      return { locked: true, scope: 'dopt', reason: t('此卡名在決鬥中只能發動 1 張，目前已鎖定。', '此卡名在决斗中只能发动 1 张，目前已锁定。') };
    }
    if (parsed.cardActivationHopt && hoptMap[`${inst.cardId}:card_act`]) {
      return { locked: true, scope: 'hopt', reason: t('此卡名的卡在 1 回合只能發動 1 張，本回合已發動過同名卡。', '此卡名的卡在 1 回合只能发动 1 张，本回合已发动过同名卡。') };
    }
    if (!flags.staysOnFieldST && parsed.clauses.length > 0) {
      const c0 = parsed.clauses[0];
      if (c0.isCardActClause) {
        const st0 = getClauseOptStatus(stateObj, inst, parsed, 0);
        if (st0.isLocked) {
          return { locked: true, scope: st0.lockScope || 'hopt', reason: st0.lockReason };
        }
      }
    }
    return { locked: false, reason: '' };
  }

  function getZoneEffectLockSummary(stateObj, inst) {
    if (!stateObj || !inst || inst.isToken) {
      return { allZoneLocked: false, hasAnyLock: false, hasHoptLock: false, hasSoptLock: false, primaryScope: null, reason: '' };
    }
    const parsed = parseCardClauses(inst, 'auto');
    const actActLock = isCardActivationLocked(stateObj, inst);

    let hasHoptLock = actActLock.locked;
    let hasSoptLock = false;

    const nonPassive = parsed.clauses
      .map((cl, idx) => ({ cl, idx, st: getClauseOptStatus(stateObj, inst, parsed, idx) }))
      .filter(x => !x.cl.isPassive);

    nonPassive.forEach(x => {
      if (x.st.isLocked) {
        if (x.st.lockScope === 'hopt' || x.st.lockScope === 'dopt') hasHoptLock = true;
        else hasSoptLock = true;
      }
    });

    const zoneMatches = nonPassive.filter(x => isClauseApplicableInZone(x.cl, inst, parsed.section));
    const pool = zoneMatches.length > 0 ? zoneMatches : nonPassive;
    const allZoneLocked = pool.length > 0 && pool.every(x => x.st.isLocked);
    const firstLocked = pool.find(x => x.st.isLocked) || nonPassive.find(x => x.st.isLocked);
    const hasAnyLock = Boolean(hasHoptLock || hasSoptLock || inst.usedEffect);
    const primaryScope = hasHoptLock ? 'hopt' : (hasSoptLock ? 'sopt' : null);

    return {
      allZoneLocked,
      hasAnyLock,
      hasHoptLock,
      hasSoptLock,
      primaryScope,
      reason: firstLocked ? firstLocked.st.lockReason : (actActLock.reason || '')
    };
  }

  function markCardActivationOptInState(stateObj, instId) {
    const c = stateObj && stateObj.cards[instId];
    if (!c || c.isToken) return;
    const parsed = parseCardClauses(c, 'monster');
    if (parsed.cardActivationDopt) {
      if (!stateObj.duelUsedDopt) stateObj.duelUsedDopt = {};
      stateObj.duelUsedDopt[`${c.cardId}:card_act`] = true;
    } else if (parsed.cardActivationHopt) {
      if (!stateObj.turnUsedHopt) stateObj.turnUsedHopt = {};
      stateObj.turnUsedHopt[`${c.cardId}:card_act`] = true;
    }
  }

  function resetCardOptInState(stateObj, instId) {
    const c = stateObj && stateObj.cards[instId];
    if (!c) return false;
    c.usedEffect = false;
    c.usedClauses = [];
    c.faceUpUsedClauses = [];
    const prefix = `${c.cardId}:`;
    if (stateObj.turnUsedHopt) {
      Object.keys(stateObj.turnUsedHopt).forEach(k => {
        if (k.startsWith(prefix)) delete stateObj.turnUsedHopt[k];
      });
    }
    if (stateObj.duelUsedDopt) {
      Object.keys(stateObj.duelUsedDopt).forEach(k => {
        if (k.startsWith(prefix)) delete stateObj.duelUsedDopt[k];
      });
    }
    // 同步將場上其他同名卡被自動設定的 usedEffect 重新校正
    Object.values(stateObj.cards).forEach(other => {
      if (other.cardId === c.cardId && other.instanceId !== instId) {
        if ((!other.usedClauses || other.usedClauses.length === 0) && (!other.faceUpUsedClauses || other.faceUpUsedClauses.length === 0)) {
          other.usedEffect = false;
        }
      }
    });
    pushLog(stateObj, `[${t('重置效果次數', '重置效果次数')}] ${getInstCardName(c)}`, 'system');
    return true;
  }

  function extractCountHint(phraseCn) {
    if (!phraseCn) return 1;
    const upTo = phraseCn.match(/最多(\d+)(?:张|張|只|隻)/);
    if (upTo) return Math.max(1, Math.min(6, Number(upTo[1]) || 1));
    if (/各(?:最多)?1(?:张|張|只|隻)/.test(phraseCn)) return 2;
    const exact = phraseCn.match(/(\d+)(?:张|張|只|隻)/);
    if (exact) return Math.max(1, Math.min(6, Number(exact[1]) || 1));
    return 1;
  }

  function extractFilterHints(phraseCn, sourceMeta) {
    const filter = {
      includeTerms: [],
      mentionTerms: [],
      excludeNames: [],
      cardKind: 'any', // 'any' | 'monster' | 'spell' | 'trap' | 'st'
      spellSubMask: 0,
      trapSubMask: 0,
      attrMask: 0,
      raceMask: 0,
      levelOp: null, // 'eq' | 'lte' | 'gte'
      levelVal: null,
      requireTuner: false,
      requireNormal: false,
      extraSubMask: 0,
      maxAtk: null,
      maxDef: null,
      excludeSelf: false,
      requireFaceUpOnField: false,
      summaryParts: []
    };
    if (!phraseCn) return filter;

    if (/这张卡以外|這張卡以外/.test(phraseCn)) {
      filter.excludeSelf = true;
    }
    const srcFaceUpCheck = phraseCn.replace(/(?:以)?表[侧側](?:攻[击擊]|守[备備])?表示(?:特殊召[唤喚]|放置)/g, '');
    if (/表[侧側]表示/.test(srcFaceUpCheck)) {
      filter.requireFaceUpOnField = true;
    }

    // 去除「除了……以外」與引號擷取
    const quoteRegex = /「([^」]+)」(以外|的卡名记述|的卡名記述)?/g;
    let qm;
    while ((qm = quoteRegex.exec(phraseCn)) !== null) {
      const term = qm[1].trim();
      const suffix = qm[2] || '';
      if (!term || /衍生物/.test(term)) continue;
      if (suffix === '以外') {
        if (!filter.excludeNames.includes(term)) filter.excludeNames.push(term);
      } else if (suffix.includes('卡名')) {
        if (!filter.mentionTerms.includes(term)) filter.mentionTerms.push(term);
      } else {
        if (!filter.includeTerms.includes(term)) filter.includeTerms.push(term);
      }
    }

    const dispQuote = (s) => {
      if (!isTw() || !sourceMeta || !sourceMeta.zh_tw) return s;
      // 嘗試從繁中效果文找對應詞彙顯示
      return s;
    };
    filter.includeTerms.forEach(term => filter.summaryParts.push(`「${dispQuote(term)}」`));
    filter.mentionTerms.forEach(term => filter.summaryParts.push(`${t('記述', '记述')}「${dispQuote(term)}」`));

    // 屬性偵測
    const attrLabels = [];
    ATTR_TEXT_PATTERNS.forEach(p => {
      if (p.re.test(phraseCn)) {
        filter.attrMask |= p.mask;
        attrLabels.push(isTw() ? p.tw : p.cn);
      }
    });
    if (attrLabels.length > 0) filter.summaryParts.push(attrLabels.join('/'));

    // 種族偵測（由長至短消除避免誤判）
    let remRace = phraseCn;
    const raceLabels = [];
    RACE_TEXT_PATTERNS.forEach(p => {
      if (p.re.test(remRace)) {
        filter.raceMask |= p.mask;
        raceLabels.push(isTw() ? p.tw : p.cn);
        remRace = remRace.replace(p.re, '');
      }
    });
    if (raceLabels.length > 0) filter.summaryParts.push(raceLabels.join('/'));

    // 等級 / 階級條件
    const lvLte = phraseCn.match(/(\d+)(?:星|阶|階)以下/);
    const lvGte = phraseCn.match(/(\d+)(?:星|阶|階)以上/);
    const lvEq = !lvLte && !lvGte ? phraseCn.match(/(?:等级|等級|阶级|階級)?(\d+)(?:星|阶|階)(?![以×])/) : null;
    if (lvLte) {
      filter.levelOp = 'lte';
      filter.levelVal = Number(lvLte[1]);
      filter.summaryParts.push(`LV<=${filter.levelVal}`);
    } else if (lvGte) {
      filter.levelOp = 'gte';
      filter.levelVal = Number(lvGte[1]);
      filter.summaryParts.push(`LV>=${filter.levelVal}`);
    } else if (lvEq) {
      filter.levelOp = 'eq';
      filter.levelVal = Number(lvEq[1]);
      filter.summaryParts.push(`LV${filter.levelVal}`);
    }

    // 攻守上限
    const atkLte = phraseCn.match(/(?:攻击力|攻擊力)(\d+)以下/);
    if (atkLte) {
      filter.maxAtk = Number(atkLte[1]);
      filter.summaryParts.push(`ATK<=${filter.maxAtk}`);
    }
    const defLte = phraseCn.match(/(?:守备力|守備力)(\d+)以下/);
    if (defLte) {
      filter.maxDef = Number(defLte[1]);
      filter.summaryParts.push(`DEF<=${filter.maxDef}`);
    }

    // 卡種分類（移除魔法師族避免誤判「魔法」）
    const cleanForKind = phraseCn.replace(/魔法师族|魔法使族|当作装备魔法卡/g, '');
    if (/魔法[·・]陷阱|魔陷/.test(cleanForKind)) {
      filter.cardKind = 'st';
      filter.summaryParts.push(t('魔法/陷阱', '魔法/陷阱'));
    } else if (/魔法/.test(cleanForKind) && !/陷阱/.test(cleanForKind) && !/怪兽[·・]魔法/.test(cleanForKind)) {
      filter.cardKind = 'spell';
      if (/场地魔法|場地魔法/.test(cleanForKind)) { filter.spellSubMask |= 0x80000; filter.summaryParts.push(t('場地魔法', '场地魔法')); }
      else if (/速攻魔法/.test(cleanForKind)) { filter.spellSubMask |= 0x10000; filter.summaryParts.push(t('速攻魔法', '速攻魔法')); }
      else if (/永续魔法|永續魔法/.test(cleanForKind)) { filter.spellSubMask |= 0x20000; filter.summaryParts.push(t('永續魔法', '永续魔法')); }
      else if (/装备魔法|裝備魔法/.test(cleanForKind)) { filter.spellSubMask |= 0x40000; filter.summaryParts.push(t('裝備魔法', '装备魔法')); }
      else if (/仪式魔法|儀式魔法/.test(cleanForKind)) { filter.spellSubMask |= 0x80; filter.summaryParts.push(t('儀式魔法', '仪式魔法')); }
      else filter.summaryParts.push(t('魔法', '魔法'));
    } else if (/陷阱/.test(cleanForKind) && !/魔法/.test(cleanForKind)) {
      filter.cardKind = 'trap';
      if (/通常陷阱/.test(cleanForKind)) { filter.trapSubMask = -1; filter.summaryParts.push(t('通常陷阱', '通常陷阱')); }
      else if (/永续陷阱|永續陷阱/.test(cleanForKind)) { filter.trapSubMask |= 0x20000; filter.summaryParts.push(t('永續陷阱', '永续陷阱')); }
      else if (/反击陷阱|反擊陷阱/.test(cleanForKind)) { filter.trapSubMask |= 0x100000; filter.summaryParts.push(t('反擊陷阱', '反击陷阱')); }
      else filter.summaryParts.push(t('陷阱', '陷阱'));
    } else if (/怪兽|怪獸|调整|協調/.test(cleanForKind) || filter.attrMask || filter.raceMask || filter.levelOp) {
      filter.cardKind = 'monster';
      if (/(?:调整|協調)(?!以外)/.test(cleanForKind)) {
        filter.requireTuner = true;
        filter.summaryParts.push(t('協調', '调整'));
      }
      if (/通常怪兽|通常怪獸/.test(cleanForKind)) {
        filter.requireNormal = true;
        filter.summaryParts.push(t('通常怪獸', '通常怪兽'));
      }
      if (/融合怪兽|融合怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x40;
      if (/同调怪兽|同步怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x2000;
      if (/超量怪兽|超量怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x800000;
      if (/连接怪兽|連結怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x4000000;
      if (/灵摆怪兽|靈擺怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x1000000;
      if (/仪式怪兽|儀式怪獸/.test(cleanForKind)) filter.extraSubMask |= 0x80;
      if (!filter.requireTuner && !filter.requireNormal) {
        filter.summaryParts.push(t('怪獸', '怪兽'));
      }
    }

    filter.hasConstraints = Boolean(
      filter.includeTerms.length ||
      filter.mentionTerms.length ||
      filter.excludeNames.length ||
      filter.cardKind !== 'any' ||
      filter.attrMask ||
      filter.raceMask ||
      filter.levelOp ||
      filter.maxAtk !== null ||
      filter.maxDef !== null ||
      filter.excludeSelf ||
      filter.requireFaceUpOnField
    );
    return filter;
  }

  function doesInstMatchFilter(inst, filter, sourceInst) {
    if (!inst) return false;
    if (sourceInst && filter && filter.excludeSelf && inst.instanceId === sourceInst.instanceId) return false;
    if (filter && filter.requireFaceUpOnField && ['emz', 'mmz', 'stz', 'field'].includes(inst.zone)) {
      if (inst.position === 'facedown_def' || inst.position === 'facedown_st') return false;
    }
    if (!filter || !filter.hasConstraints) return true;

    const flags = getCardTypeFlags(inst);
    if (filter.cardKind === 'monster' && !flags.isMonster) return false;
    if (filter.cardKind === 'spell' && !flags.isSpell) return false;
    if (filter.cardKind === 'trap' && !flags.isTrap) return false;
    if (filter.cardKind === 'st' && !flags.isSpell && !flags.isTrap) return false;

    if (inst.isToken) {
      return filter.cardKind === 'any' || filter.cardKind === 'monster';
    }

    const meta = getCardMeta(inst.cardId);
    if (!meta || !meta.data) return false;
    const d = meta.data;
    const sourceMeta = sourceInst && sourceInst.cardId ? getCardMeta(sourceInst.cardId) : null;

    if (filter.excludeNames && filter.excludeNames.length > 0) {
      const exactNames = [meta.zh_cn && meta.zh_cn.name, meta.zh_tw && meta.zh_tw.name, ...(meta.aliases || [])].filter(Boolean);
      if (filter.excludeNames.some(ex => exactNames.some(n => n === ex))) return false;
    }

    if (filter.includeTerms && filter.includeTerms.length > 0) {
      const ok = filter.includeTerms.some(term => cardMatchesArchetypeTerm(meta, term, sourceMeta));
      if (!ok) return false;
    }

    if (filter.mentionTerms && filter.mentionTerms.length > 0) {
      const cnDesc = (meta.zh_cn && meta.zh_cn.desc) || '';
      const twDesc = (meta.zh_tw && meta.zh_tw.desc) || '';
      const ok = filter.mentionTerms.some(term =>
        cnDesc.includes(`「${term}」`) || twDesc.includes(`「${term}」`) || cardMatchesTerm(meta, term)
      );
      if (!ok) return false;
    }

    if (filter.spellSubMask && flags.isSpell) {
      if ((d.type & filter.spellSubMask) === 0) return false;
    }
    if (filter.trapSubMask && flags.isTrap) {
      if (filter.trapSubMask === -1) {
        if ((d.type & (0x20000 | 0x100000)) !== 0) return false;
      } else if ((d.type & filter.trapSubMask) === 0) {
        return false;
      }
    }

    if (flags.isMonster) {
      if (filter.attrMask && (d.attribute & filter.attrMask) === 0) return false;
      if (filter.raceMask && (d.race & filter.raceMask) === 0) return false;
      if (filter.requireTuner && !flags.isTuner) return false;
      if (filter.requireNormal && !flags.isNormal) return false;
      if (filter.extraSubMask && (d.type & filter.extraSubMask) === 0) return false;

      if (filter.levelOp) {
        // 等級篩選通常不包含 Link 怪獸
        if (flags.isLink) return false;
        const eff = getEffectiveMonsterStats(inst);
        const lv = ['emz', 'mmz'].includes(inst.zone) ? eff.level : (Number(d.level) || 0);
        if (filter.levelOp === 'eq' && lv !== filter.levelVal) return false;
        if (filter.levelOp === 'lte' && lv > filter.levelVal) return false;
        if (filter.levelOp === 'gte' && lv < filter.levelVal) return false;
      }

      if (filter.maxAtk !== null) {
        if (d.atk < 0 || d.atk > filter.maxAtk) return false;
      }
      if (filter.maxDef !== null) {
        if (flags.isLink || d.def < 0 || d.def > filter.maxDef) return false;
      }
    }

    return true;
  }

  function extractSourceZonesFromPhrase(phraseCn, fallbackZones = []) {
    const zones = [];
    if (!phraseCn) return fallbackZones.slice();
    // 先剔除「目的地」片語（如「加入手卡」、「送去墓地」、「回到卡組」、「在自己場上蓋放」），避免目的地被誤判為來源區域
    const srcOnly = phraseCn
      .replace(/(?:加入|回到)(?:持有者|自己)?(?:手卡|手牌)/g, '')
      .replace(/回到(?:持有者|自己)?(?:卡组|牌組|额外卡组|額外牌組)(?:最上面|最下面)?/g, '')
      .replace(/(?:送去|送入)墓地/g, '')
      .replace(/在(?:自己)?(?:场上|場上)(?:盖放|覆蓋)|(?:盖放|覆蓋)在(?:自己)?(?:场上|場上)/g, '')
      .replace(/在(?:自己的)?(?:魔法与陷阱区域|魔法與陷阱區域|灵摆区域|靈擺區域|场地区域|場地區域)[^，。]*放置/g, '');

    if (/手卡|手牌/.test(srcOnly)) zones.push('hand');
    if (/(?:自己场上|自己的怪兽区域|自己的灵摆区域|自己的魔法与陷阱区域|场上)/.test(srcOnly) && !/对方场上(?!·自己)/.test(srcOnly)) {
      zones.push('field_all');
    }
    const noExtra = srcOnly.replace(/额外卡组|額外牌組/g, '');
    if (/卡组|牌組/.test(noExtra)) zones.push('deck');
    if (/额外卡组|額外牌組/.test(srcOnly)) zones.push('extra');
    if (/墓地/.test(srcOnly)) zones.push('gy');
    if (/除外/.test(srcOnly)) zones.push('banished');
    return zones.length > 0 ? zones : fallbackZones.slice();
  }

  function parseTokenPayloadFromSentence(sentCn, sentDisp) {
    const m = sentCn.match(/「([^」]*衍生物[^」]*)」（([^）]+)）/) || sentDisp.match(/「([^」]*衍生物[^」]*)」（([^）]+)）/);
    if (!m) {
      return {
        name: t('衍生物', '衍生物'),
        atk: 0,
        def: 0,
        level: 1,
        attr: t('光', '光'),
        race: t('衍生', '衍生'),
        position: /守备表示/.test(sentCn) ? 'def' : 'atk'
      };
    }
    const rawName = m[1];
    const spec = m[2];
    const lvM = spec.match(/(\d+)星/);
    const bothM = spec.match(/攻\/守(\d+)/);
    const atkM = spec.match(/攻(\d+)/);
    const defM = spec.match(/守(\d+)/);
    let attr = t('光', '光');
    ATTR_TEXT_PATTERNS.forEach(p => {
      if (spec.includes(p.cn.replace('属性', '')) || spec.includes(p.tw.replace('屬性', ''))) {
        attr = isTw() ? p.tw.replace('屬性', '') : p.cn.replace('属性', '');
      }
    });
    let race = t('衍生', '衍生');
    for (const p of RACE_TEXT_PATTERNS) {
      p.re.lastIndex = 0;
      if (p.re.test(spec)) {
        race = (isTw() ? p.tw : p.cn).replace(/族$/, '');
        break;
      }
    }
    if (/调整|協調/.test(spec)) {
      race = `${race} / ${t('協調', '调整')}`;
    }
    return {
      name: rawName,
      level: lvM ? Number(lvM[1]) : 1,
      atk: bothM ? Number(bothM[1]) : (atkM ? Number(atkM[1]) : 0),
      def: bothM ? Number(bothM[1]) : (defM ? Number(defM[1]) : 0),
      attr,
      race,
      position: /守备表示/.test(sentCn) ? 'def' : 'atk'
    };
  }

  function zoneListLabel(zones) {
    const map = {
      deck: t('牌組', '卡组'),
      extra: t('額外', '额外'),
      hand: t('手牌', '手牌'),
      gy: t('墓地', '墓地'),
      banished: t('除外區', '除外区'),
      field_all: t('場上', '场上'),
      overlays: t('超量素材', '超量素材')
    };
    return zones.map(z => map[z] || z).join(' / ');
  }

  function buildClauseSmartSteps(inst, clause, activeBulletIdx = -1) {
    const steps = [];
    if (!inst || !clause) return steps;
    const sourceMeta = inst.cardId ? getCardMeta(inst.cardId) : null;
    let stepSeq = 0;
    const pushStep = (step) => {
      steps.push({ stepId: `step_${stepSeq++}`, ...step });
    };

    let condCn = clause.condCostCn || '';
    let effCn = clause.effectCn || '';
    let effDisp = clause.effectDisp || '';
    if (clause.bullets && clause.bullets.length > 0) {
      if (activeBulletIdx >= 0 && clause.bullets[activeBulletIdx]) {
        const b = clause.bullets[activeBulletIdx];
        const bSplit = splitClauseActivationBoundary(b.cn);
        if (bSplit.condCost) condCn = `${condCn} ${bSplit.condCost}`.trim();
        effCn = `${effCn} ${bSplit.effect || b.cn}`.trim();
        effDisp = `${effDisp} ${b.disp}`.trim();
      } else {
        effCn = `${effCn} ${clause.bullets.map(b => b.cn).join('。')}`.trim();
        effDisp = `${effDisp} ${clause.bullets.map(b => b.disp).join('。')}`.trim();
      }
    }

    // 擷取「以……為對象 / 選擇……發動」的目標參照，供後續「那隻怪獸 / 那張卡」繼承區域與條件
    let targetRef = null;
    const targetMatch = condCn.match(/以([^。；]+?)为对象/) || condCn.match(/选择([^。；]+?)(?:才能)?发动/);
    if (targetMatch) {
      const tPhrase = targetMatch[1];
      const tZones = extractSourceZonesFromPhrase(tPhrase, []);
      const tFilter = extractFilterHints(tPhrase, sourceMeta);
      if (/这张卡以外/.test(tPhrase)) tFilter.excludeSelf = true;
      targetRef = {
        phrase: tPhrase,
        zones: tZones,
        filter: tFilter,
        maxPicks: extractCountHint(tPhrase)
      };
    }

    // ---------------- A. 代價 (Cost) 解析 ----------------
    if (condCn) {
      // 1. 支付 LP
      const payFixed = condCn.match(/支付(\d+)基本分/);
      if (payFixed) {
        const amt = Number(payFixed[1]);
        pushStep({
          phase: 'cost',
          kind: 'pay_lp',
          amount: amt,
          label: `${t('支付', '支付')} ${amt} LP`
        });
      } else if (/基本分支付一半/.test(condCn)) {
        pushStep({
          phase: 'cost',
          kind: 'half_lp',
          label: t('支付一半 LP', '支付一半 LP')
        });
      }

      // 2. 拔除超量素材
      if (/超量素材.*取除|取除.*超量素材/.test(condCn)) {
        const cntM = condCn.match(/(\d+)个超量素材/);
        pushStep({
          phase: 'cost',
          kind: 'picker',
          sourceZones: ['overlays'],
          destAction: 'detach_gy',
          maxPicks: cntM ? Number(cntM[1]) : 1,
          filter: { hasConstraints: false, summaryParts: [] },
          label: t('拔除超量素材送墓', '拔除超量素材送墓')
        });
      }

      // 3. 移除指示物
      const cntRemove = condCn.match(/(\d+)个[^，。]*指示物取除/);
      if (cntRemove) {
        pushStep({
          phase: 'cost',
          kind: 'counter_delta',
          delta: -Number(cntRemove[1]),
          label: `${t('取除', '取除')} ${cntRemove[1]} ${t('個計數器', '个计数器')}`
        });
      }

      // 4. 自身作為代價（手牌丟棄 / 場上解放 / 墓地除外 / 回手 / 回牌組）
      const hasOtherSelfRef = /这张卡以外/.test(condCn);
      const selfDiscard = !hasOtherSelfRef && inst.zone === 'hand' && /把(?:手卡的)?这张卡(?:从手卡)?(?:丢弃|送去墓地|解放)/.test(condCn);
      const selfFieldTrib = !hasOtherSelfRef && ['emz', 'mmz', 'stz', 'field'].includes(inst.zone) && /把(?:场上的)?这张卡(?:解放|送去墓地)/.test(condCn);
      const selfBanish = !hasOtherSelfRef && /把(?:手卡·|场上的|墓地的)?这张卡除外/.test(condCn);
      const selfToDeck = !hasOtherSelfRef && /让(?:手卡·|墓地的)?这张卡回到卡组/.test(condCn);
      const selfToHand = !hasOtherSelfRef && ['emz', 'mmz', 'stz', 'field'].includes(inst.zone) && /让(?:场上的)?这张卡回到(?:持有者)?手卡/.test(condCn);

      if (selfDiscard) {
        pushStep({ phase: 'cost', kind: 'self_move', destAction: 'to_gy', isCost: true, label: t('將手牌此卡送入墓地', '将手牌此卡送入墓地') });
      } else if (selfFieldTrib) {
        pushStep({ phase: 'cost', kind: 'self_move', destAction: 'to_gy', isCost: true, label: t('將場上此卡解放 / 送墓', '将场上此卡解放 / 送墓') });
      } else if (selfBanish) {
        pushStep({ phase: 'cost', kind: 'self_move', destAction: 'to_ban', isCost: true, label: t('將此卡除外', '将此卡除外') });
      } else if (selfToDeck) {
        pushStep({ phase: 'cost', kind: 'self_move', destAction: 'to_deck_shuf', isCost: true, label: t('將此卡洗回牌組', '将此卡洗回卡组') });
      } else if (selfToHand) {
        pushStep({ phase: 'cost', kind: 'self_move', destAction: 'to_hand', isCost: true, label: t('將此卡返回手牌', '将此卡返回手牌') });
      }

      // 5. 其他卡片作為代價（排除以……為對象的句段、括號內自肅、誘發條件「……的場合/時」與自身句段）
      const costWithoutTarget = condCn
        .replace(/（[^）]*）|\([^)]*\)/g, m => (/不能|不可|不作/.test(m) ? '' : m))
        .replace(/以[^，。；]+?为对象/g, '')
        .replace(/这张卡在[^，。；]*存在的(?:场合|状态)[，]?/g, '')
        .replace(/[^，。；]*?(?:送去墓地|除外|破坏|回到(?:持有者)?手卡|召唤)(?:的场合|时|的状态)[，]?/g, '')
        .replace(/把(?:手卡的|场上的|墓地的)?这张卡(?:从手卡)?(?:丢弃|送去墓地|解放|除外|给对方观看)/g, '');

      // 額外隨機裡側除外（強金壺 / 金謙壺）
      const potExMatch = costWithoutTarget.match(/额外卡组[^。]*?(\d+)张[^。]*里侧[^。]*除外/);
      if (potExMatch) {
        const cnt = Number(potExMatch[1]);
        if (/随机/.test(costWithoutTarget)) {
          pushStep({ phase: 'cost', kind: 'extra_rand_ban_fd', count: cnt, label: `${t('隨機裡側除外額外', '随机里侧除外额外')} ${cnt} ${t('張', '张')}` });
        } else {
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: ['extra'],
            destAction: 'to_ban_fd',
            maxPicks: cnt,
            filter: { hasConstraints: false, summaryParts: [] },
            label: `${t('從額外選擇', '从额外选择')} ${cnt} ${t('張裡側除外', '张里侧除外')}`
          });
        }
      } else {
        // 牌組頂盲堆代價
        const topMillCost = costWithoutTarget.match(/卡组上面(?:把)?(\d+)张[^。]*送去墓地/);
        if (topMillCost) {
          pushStep({ phase: 'cost', kind: 'mill_top', count: Number(topMillCost[1]), label: `${t('牌組頂', '卡组顶')} ${topMillCost[1]} ${t('張送墓', '张送墓')}` });
        } else if (/(?:把|让|丢弃|解放)[^。]*(?:丢弃|送去墓地|解放)/.test(costWithoutTarget)) {
          const z = extractSourceZonesFromPhrase(costWithoutTarget, ['hand', 'field_all']);
          const f = extractFilterHints(costWithoutTarget, sourceMeta);
          if (/这张卡以外|其他/.test(costWithoutTarget)) { f.excludeSelf = true; f.hasConstraints = true; }
          if (/表侧表示/.test(costWithoutTarget)) { f.requireFaceUpOnField = true; f.hasConstraints = true; }
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: z,
            destAction: 'to_gy',
            maxPicks: extractCountHint(costWithoutTarget),
            filter: f,
            isCost: true,
            label: `${t('選擇代價送墓 / 解放', '选择代价送墓 / 解放')}（${zoneListLabel(z)}）`
          });
        }

        if (/(?:把|从|除外)[^。]*除外/.test(costWithoutTarget)) {
          const z = extractSourceZonesFromPhrase(costWithoutTarget, ['gy', 'hand']);
          const f = extractFilterHints(costWithoutTarget, sourceMeta);
          if (/这张卡以外|其他/.test(costWithoutTarget)) { f.excludeSelf = true; f.hasConstraints = true; }
          if (/表侧表示/.test(costWithoutTarget)) { f.requireFaceUpOnField = true; f.hasConstraints = true; }
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: z,
            destAction: 'to_ban',
            maxPicks: extractCountHint(costWithoutTarget),
            filter: f,
            isCost: true,
            label: `${t('選擇代價除外', '选择代价除外')}（${zoneListLabel(z)}）`
          });
        }

        if (/(?:让|把)[^。]*回到(?:持有者|自己)?手卡/.test(costWithoutTarget)) {
          const z = extractSourceZonesFromPhrase(costWithoutTarget, ['field_all']);
          const f = extractFilterHints(costWithoutTarget, sourceMeta);
          if (/这张卡以外|其他/.test(costWithoutTarget)) { f.excludeSelf = true; f.hasConstraints = true; }
          if (/表侧表示/.test(costWithoutTarget)) { f.requireFaceUpOnField = true; f.hasConstraints = true; }
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: z,
            destAction: 'to_hand',
            maxPicks: extractCountHint(costWithoutTarget),
            filter: f,
            isCost: true,
            label: `${t('選擇代價返回手牌', '选择代价返回手牌')}（${zoneListLabel(z)}）`
          });
        }

        if (/(?:让|把|从|选)[^。]*回到(?:持有者)?(?:卡组|额外卡组)/.test(costWithoutTarget)) {
          const srcPart = costWithoutTarget.replace(/回到(?:持有者)?(?:卡组|额外卡组).*$/, '');
          const z = extractSourceZonesFromPhrase(srcPart, ['hand', 'field_all']);
          const f = extractFilterHints(costWithoutTarget, sourceMeta);
          if (/这张卡以外|其他/.test(costWithoutTarget)) { f.excludeSelf = true; f.hasConstraints = true; }
          if (/表侧表示/.test(costWithoutTarget)) { f.requireFaceUpOnField = true; f.hasConstraints = true; }
          const bothTopBot = /最上面.*最下面|最下面.*最上面/.test(costWithoutTarget);
          const destAct = bothTopBot
            ? 'to_deck_top_or_bottom'
            : (/最下面/.test(costWithoutTarget)
              ? 'to_deck_bottom'
              : (/最上面/.test(costWithoutTarget) ? 'to_deck_top' : 'to_deck_shuf'));
          const destLbl = bothTopBot
            ? t('放回牌組頂或底', '放回卡组顶或底')
            : (destAct === 'to_deck_bottom'
              ? t('放回牌組最下面', '放回卡组最下面')
              : (destAct === 'to_deck_top' ? t('放回牌組最上面', '放回卡组最上面') : t('洗回牌組', '洗回卡组')));
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: z,
            destAction: destAct,
            maxPicks: extractCountHint(costWithoutTarget),
            filter: f,
            isCost: true,
            label: `${t('選擇代價', '选择代价')}${destLbl}（${zoneListLabel(z)}）`
          });
        }

        if (/给对方观看/.test(costWithoutTarget)) {
          const z = extractSourceZonesFromPhrase(costWithoutTarget, ['hand', 'extra']);
          const f = extractFilterHints(costWithoutTarget, sourceMeta);
          if (/这张卡以外|其他/.test(costWithoutTarget)) { f.excludeSelf = true; f.hasConstraints = true; }
          pushStep({
            phase: 'cost',
            kind: 'picker',
            sourceZones: z,
            destAction: 'reveal',
            maxPicks: extractCountHint(costWithoutTarget),
            filter: f,
            isCost: true,
            label: `${t('選擇卡片公開展示', '选择卡片公开展示')}（${zoneListLabel(z)}）`
          });
        }
      }
    }

    // ---------------- B. 效果處理 (Effect) 逐句解析 ----------------
    const sentencesCn = effCn.split(/[。]/).map(s => s.trim()).filter(Boolean);
    const sentencesDisp = effDisp.split(/[。]/).map(s => s.trim()).filter(Boolean);

    sentencesCn.forEach((sCn, idx) => {
      const sDisp = sentencesDisp[idx] || sCn;
      // 跳過純自肅與持續規則敘述句
      if (/^(?:这个效果(?:的)?发动(?:后|的回合|过的回合)|这张卡(?:的)?发动(?:后|的回合)|直到(?:下个)?回合(?:的)?结束时[，]?(?:自己|对方|双方)?(?:不是|不能)|这个回合[，]?(?:自己|对方|双方)(?:不是|不能))/.test(sCn)) {
        return;
      }

      const refersToTarget = /(?:那只|那张|那些|那\d+张|那\d+只|选择的|作为对象的)/.test(sCn);
      const sActionOnly = sCn.replace(/^[^，。]*?(?:存在的场合|的场合|时)[，]/, '');
      const isOpponentOnlyTarget = Boolean(
        (refersToTarget && targetRef && targetRef.zones.length === 0 && /对方/.test(targetRef.phrase) && !/自己/.test(targetRef.phrase)) ||
        (/对方(?:场上|墓地|手卡|卡组|除外)/.test(sActionOnly) && !/(?:自己|从卡组|从手卡|从额外卡组|从墓地)/.test(sActionOnly))
      );

      // 1. 翻開牌組頂 N 張
      const excM = sCn.match(/卡组上面(?:把)?(\d+)张翻开/);
      if (excM) {
        pushStep({
          phase: 'effect',
          kind: 'excavate_top',
          count: Number(excM[1]),
          label: `${t('翻開牌組頂', '翻开卡组顶')} ${excM[1]} ${t('張挑選', '张挑选')}`
        });
      }

      // 2. 抽 N 張
      const drawM = !/不能[^。]*抽/.test(sCn) ? sCn.match(/自己(?:从卡组)?抽(\d+)张|抽(\d+)张/) : null;
      if (drawM) {
        const cnt = Number(drawM[1] || drawM[2] || 1);
        pushStep({
          phase: 'effect',
          kind: 'draw',
          count: cnt,
          label: `${t('抽', '抽')} ${cnt} ${t('張牌', '张卡')}`
        });
      }

      // 3. 生成衍生物 Token
      if (/衍生物[^。]*特殊召唤/.test(sCn)) {
        const tok = parseTokenPayloadFromSentence(sCn, sDisp);
        pushStep({
          phase: 'effect',
          kind: 'spawn_token',
          tokenPayload: tok,
          label: `${t('生成', '生成')}「${tok.name}」(LV${tok.level} ${tok.atk}/${tok.def})`
        });
        return;
      }

      // 4. 進行融合 / 同步 / 超量 / 連結召喚
      if (/进行[^。]*(?:融合召唤|同调召唤|超量召唤|连接召唤)|把1只[^。]*(?:融合召唤|同调召唤|超量召唤|连接召唤)/.test(sCn)) {
        const mech = /融合召唤/.test(sCn) ? 'fusion' : (/同调召唤/.test(sCn) ? 'synchro' : (/超量召唤/.test(sCn) ? 'xyz' : 'link'));
        const mechLabel = mech === 'fusion' ? t('融合召喚', '融合召唤') : (mech === 'synchro' ? t('同步召喚', '同调召唤') : (mech === 'xyz' ? t('超量召喚', '超量召唤') : t('連結召喚', '连接召唤')));
        pushStep({
          phase: 'effect',
          kind: 'open_extra_summon',
          mechanicHint: mech,
          label: `${t('開啟額外牌組進行', '开启额外卡组进行')}${mechLabel}`
        });
      }

      // 5. 自身移動（特召 / 回手 / 覆蓋 / 貼靈擺）
      const isSelfMove = /这张卡(?:从手卡|从墓地)?(?:加入手卡|或特殊召唤|攻击表示特殊召唤|守备表示特殊召唤|里侧守备表示特殊召唤|特殊召唤|在自己场上盖放|在自己的灵摆区域放置)/.test(sCn);
      if (isSelfMove) {
        if (/加入手卡/.test(sCn) && inst.zone !== 'hand') {
          pushStep({ phase: 'effect', kind: 'self_move', destAction: 'to_hand', label: t('將此卡加入手牌', '将此卡加入手牌') });
        }
        if (/特殊召唤/.test(sCn) && !['emz', 'mmz'].includes(inst.zone)) {
          const atkOnly = /攻击表示特殊召唤/.test(sCn) && !/守备表示/.test(sCn);
          const defOnly = /守备表示特殊召唤/.test(sCn) && !/攻击表示/.test(sCn) && !/里侧/.test(sCn);
          const fdDefOnly = /里侧守备表示特殊召唤/.test(sCn) && !/表侧/.test(sCn);
          const da = atkOnly ? 'ss_atk' : (defOnly ? 'ss_def' : (fdDefOnly ? 'ss_fd_def' : 'ss_choice'));
          const lbl = atkOnly
            ? t('將此卡特召上場 (攻擊表示)', '将此卡特召上场 (攻击表示)')
            : (defOnly
              ? t('將此卡特召上場 (守備表示)', '将此卡特召上场 (守备表示)')
              : t('將此卡特殊召喚上場（自選格子與攻守）', '将此卡特殊召唤上场（自选格子与攻守）'));
          pushStep({
            phase: 'effect',
            kind: 'self_move',
            destAction: da,
            label: lbl
          });
        }
        if (/在自己场上盖放/.test(sCn)) {
          pushStep({ phase: 'effect', kind: 'self_move', destAction: 'set_st', label: t('將此卡覆蓋到場上', '将此卡覆盖到场上') });
        } else if (/灵摆区域放置/.test(sCn)) {
          pushStep({ phase: 'effect', kind: 'self_move', destAction: 'place_st', label: t('將此卡貼入靈擺區', '将此卡贴入灵摆区') });
        }
      }

      // 6. 他卡特殊召喚（非自身、非「不能特殊召喚」、非僅對方）
      if (!isOpponentOnlyTarget && /特殊召唤/.test(sCn) && !/不能[^。]*特殊召唤/.test(sCn.replace(/不能通常召唤的/g, '').replace(/这个效果(?:的)?发动.*$/, '')) && !/^这张卡(?:从手卡|从墓地)?[^，]*特殊召唤$/.test(sCn)) {
        const spSub = sCn.replace(/这张卡(?:加入手卡或)?特殊召唤[，、]?/, '');
        if (/特殊召唤/.test(spSub)) {
          let z = extractSourceZonesFromPhrase(spSub, []);
          let f = extractFilterHints(spSub, sourceMeta);
          let maxP = extractCountHint(spSub);
          if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
            z = targetRef.zones.slice();
            if (!f.hasConstraints) f = targetRef.filter;
            maxP = targetRef.maxPicks;
          }
          if (z.length === 0) z = ['deck', 'gy', 'hand'];
          if (!f.hasConstraints) {
            f.cardKind = 'monster';
            f.hasConstraints = true;
            f.summaryParts = [t('怪獸', '怪兽')];
          }
          const atkOnly = /攻击表示特殊召唤/.test(spSub) && !/守备表示/.test(spSub);
          const defOnly = /守备表示特殊召唤/.test(spSub) && !/攻击表示/.test(spSub) && !/里侧/.test(spSub);
          pushStep({
            phase: 'effect',
            kind: 'picker',
            sourceZones: z,
            destAction: atkOnly ? 'ss_atk' : (defOnly ? 'ss_def' : 'ss_choice'),
            maxPicks: maxP,
            filter: f,
            shuffleDeckAfter: z.includes('deck'),
            label: `${t('從', '从')}${zoneListLabel(z)}${t('特殊召喚', '特殊召唤')}`
          });
        }
      }

      // 6b. 將此卡疊放為超量素材（如盈彩月夜之輝煌）
      if (/把这张卡作为(?:那|那个)?超量素材/.test(sCn)) {
        pushStep({
          phase: 'effect',
          kind: 'self_overlay',
          label: t('將此卡疊放為場上怪獸的超量素材', '将此卡叠放为场上怪兽的超量素材')
        });
      }

      // 7. 檢索 / 回收加入手牌
      if (!isOpponentOnlyTarget && /(?:加入|回到)(?:持有者|自己)?手卡/.test(sCn) && !/不能[^。]*(?:加入|回到)(?:持有者|自己)?手卡/.test(sCn) && !/^这张卡加入手卡/.test(sCn)) {
        let z = extractSourceZonesFromPhrase(sCn, []);
        let f = extractFilterHints(sCn, sourceMeta);
        let maxP = extractCountHint(sCn);
        if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
          z = targetRef.zones.slice();
          if (!f.hasConstraints) f = targetRef.filter;
          maxP = targetRef.maxPicks;
        }
        if (z.length === 0) {
          z = /回到(?:持有者)?手卡/.test(sCn) ? ['field_all'] : ['deck'];
        }
        pushStep({
          phase: 'effect',
          kind: 'picker',
          sourceZones: z,
          destAction: 'to_hand',
          maxPicks: maxP,
          filter: f,
          shuffleDeckAfter: z.includes('deck'),
          label: z.includes('deck')
            ? `${t('從', '从')}${zoneListLabel(z)}${t('檢索加入手牌', '检索加入手牌')}`
            : `${t('從', '从')}${zoneListLabel(z)}${t('回收回手牌', '回收回手牌')}`
        });
      }

      // 8. 覆蓋 / 表側放置魔陷或放牌組最上面
      if (!isOpponentOnlyTarget && /(?:在自己场上盖放|盖放在自己场上|魔法与陷阱区域[^。]*放置|灵摆区域[^。]*放置|场地区域[^。]*放置)/.test(sCn) && !/不能[^。]*(?:盖放|放置)/.test(sCn) && !/^这张卡/.test(sCn)) {
        let z = extractSourceZonesFromPhrase(sCn, []);
        let f = extractFilterHints(sCn, sourceMeta);
        if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
          z = targetRef.zones.slice();
          if (!f.hasConstraints) f = targetRef.filter;
        }
        if (z.length === 0) z = ['deck', 'gy'];
        const isFaceDown = /盖放/.test(sCn) && !/表侧/.test(sCn);
        pushStep({
          phase: 'effect',
          kind: 'picker',
          sourceZones: z,
          destAction: isFaceDown ? 'set_st' : 'place_st',
          maxPicks: extractCountHint(sCn),
          filter: f,
          shuffleDeckAfter: z.includes('deck'),
          label: `${t('從', '从')}${zoneListLabel(z)}${isFaceDown ? t('覆蓋上場', '覆盖上场') : t('表側放置上場', '表侧放置上场')}`
        });
      } else if (/卡组最上面放置/.test(sCn)) {
        const z = extractSourceZonesFromPhrase(sCn.replace(/在卡组最上面放置/, ''), ['deck', 'hand']);
        const f = extractFilterHints(sCn, sourceMeta);
        pushStep({
          phase: 'effect',
          kind: 'picker',
          sourceZones: z,
          destAction: 'to_deck_top',
          maxPicks: extractCountHint(sCn),
          filter: f,
          label: `${t('從', '从')}${zoneListLabel(z)}${t('置於牌組最上方', '置于卡组最上方')}`
        });
      }

      // 9. 送去墓地 / 破壞 / 牌頂盲堆（排除「不從卡組送去墓地」等否定替代敘述）
      const sForMill = sCn.replace(/不[^，。]*?送去墓地/g, '');
      const topMillEff = sForMill.match(/自己卡组上面(?:把)?(\d+)张[^。]*送去墓地|从卡组上面把(\d+)张[^。]*送去墓地/);
      if (topMillEff) {
        const cnt = Number(topMillEff[1] || topMillEff[2]);
        pushStep({
          phase: 'effect',
          kind: 'mill_top',
          count: cnt,
          label: `${t('牌組頂', '卡组顶')} ${cnt} ${t('張送入墓地', '张送入墓地')}`
        });
      } else if (!isOpponentOnlyTarget && /(?:送去墓地|丢弃|破坏)/.test(sForMill) && !/不能[^。]*(?:送去墓地|丢弃|破坏)/.test(sForMill) && !/对方卡组/.test(sForMill) && !/结束阶段(?:时)?(?:送去墓地|破坏)/.test(sForMill) && !/从场上离开时[^。]*破坏/.test(sForMill)) {
        if (!/对方场上[^。]*(?:破坏|送去墓地)/.test(sForMill) || /自己场上|手卡|卡组|额外卡组/.test(sForMill)) {
          let z = extractSourceZonesFromPhrase(sForMill, []);
          let f = extractFilterHints(sForMill, sourceMeta);
          let maxP = extractCountHint(sForMill);
          if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
            z = targetRef.zones.slice();
            if (!f.hasConstraints) f = targetRef.filter;
            maxP = targetRef.maxPicks;
          }
          if (z.length === 0 && /破坏/.test(sCn)) z = ['field_all'];
          if (z.length > 0) {
            pushStep({
              phase: 'effect',
              kind: 'picker',
              sourceZones: z,
              destAction: 'to_gy',
              maxPicks: maxP,
              filter: f,
              shuffleDeckAfter: z.includes('deck'),
              label: /破坏/.test(sCn)
                ? `${t('選擇卡片破壞送墓', '选择卡片破坏送墓')}（${zoneListLabel(z)}）`
                : `${t('從', '从')}${zoneListLabel(z)}${t('送入墓地', '送入墓地')}`
            });
          }
        }
      }

      // 10. 除外卡片
      if (!isOpponentOnlyTarget && /除外/.test(sCn) && !/不能[^。]*除外/.test(sCn) && !/从场上离开的场合(?:从游戏中)?除外/.test(sCn) && !/对方场上[^。]*除外/.test(sCn)) {
        let z = extractSourceZonesFromPhrase(sCn, []);
        let f = extractFilterHints(sCn, sourceMeta);
        let maxP = extractCountHint(sCn);
        if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
          z = targetRef.zones.slice();
          if (!f.hasConstraints) f = targetRef.filter;
          maxP = targetRef.maxPicks;
        }
        if (z.length === 0) z = ['field_all', 'gy', 'hand'];
        pushStep({
          phase: 'effect',
          kind: 'picker',
          sourceZones: z,
          destAction: /里侧/.test(sCn) ? 'to_ban_fd' : 'to_ban',
          maxPicks: maxP,
          filter: f,
          shuffleDeckAfter: z.includes('deck'),
          label: `${t('從', '从')}${zoneListLabel(z)}${t('選擇卡片除外', '选择卡片除外')}`
        });
      }

      // 11. 回到牌組 (洗回 / 最上面 / 最下面 / 最上面或最下面 / 全部回牌組)
      if (!isOpponentOnlyTarget && /回到(?:持有者)?(?:卡组|额外卡组)/.test(sCn) && !/不能[^。]*回到(?:持有者)?(?:卡组|额外卡组)/.test(sCn)) {
        let z = extractSourceZonesFromPhrase(sCn.replace(/回到(?:持有者)?(?:卡组|额外卡组).*$/, ''), []);
        let f = extractFilterHints(sCn, sourceMeta);
        const isAll = /全部回到(?:持有者)?(?:卡组|额外卡组)/.test(sCn);
        let maxP = isAll ? 30 : extractCountHint(sCn);
        if (z.length === 0 && refersToTarget && targetRef && targetRef.zones.length > 0) {
          z = targetRef.zones.slice();
          if (!f.hasConstraints) f = targetRef.filter;
          if (!isAll) maxP = targetRef.maxPicks;
        }
        if (z.length === 0) z = ['gy', 'hand', 'banished'];
        const bothTopBot = /最上面.*最下面|最下面.*最上面/.test(sCn);
        const destAct = bothTopBot
          ? 'to_deck_top_or_bottom'
          : (/最下面/.test(sCn) ? 'to_deck_bottom' : (/最上面/.test(sCn) ? 'to_deck_top' : 'to_deck_shuf'));
        const destLbl = bothTopBot
          ? t('放回牌組頂或底', '放回卡组顶或底')
          : (destAct === 'to_deck_bottom'
            ? t('放回牌組底', '放回卡组底')
            : (destAct === 'to_deck_top' ? t('放回牌組頂', '放回卡组顶') : t('洗回牌組 / 額外', '洗回卡组 / 额外')));
        pushStep({
          phase: 'effect',
          kind: 'picker',
          sourceZones: z,
          destAction: destAct,
          maxPicks: maxP,
          allowBatchAll: isAll,
          filter: f,
          label: `${t('從', '从')}${zoneListLabel(z)}${destLbl}`
        });
      }

      // 12. 放置指示物 / 調整等級攻守 / LP 增減 / 硬幣骰子
      const putCnt = sCn.match(/放置(\d+)个[^，。]*指示物/);
      if (putCnt) {
        pushStep({
          phase: 'effect',
          kind: 'counter_delta',
          delta: Number(putCnt[1]),
          label: `${t('放置', '放置')} ${putCnt[1]} ${t('個計數器', '个计数器')}`
        });
      }

      if (/(?:等级|星|阶级|攻击力|守备力)[^。]*(?:上升|下降|变成)/.test(sCn) && ['emz', 'mmz'].includes(inst.zone)) {
        pushStep({
          phase: 'effect',
          kind: 'open_stats',
          label: t('調整場上怪獸等級 / 攻守', '调整场上怪兽等级 / 攻守')
        });
      }

      const gainLpM = sCn.match(/回复(\d+)基本分/);
      if (gainLpM) {
        pushStep({ phase: 'effect', kind: 'gain_lp', amount: Number(gainLpM[1]), label: `${t('回復', '回复')} ${gainLpM[1]} LP` });
      }
      const loseLpM = sCn.match(/(?:自己受到|失去)(\d+)(?:伤害|基本分)/);
      if (loseLpM) {
        pushStep({ phase: 'effect', kind: 'pay_lp', amount: Number(loseLpM[1]), label: `${t('扣除', '扣除')} ${loseLpM[1]} LP` });
      } else if (/失去[^。]*基本分/.test(sCn)) {
        pushStep({ phase: 'effect', kind: 'open_lp', label: t('調整 / 扣除 LP', '调整 / 扣除 LP') });
      }

      if (/掷[^。]*骰子/.test(sCn)) {
        pushStep({ phase: 'effect', kind: 'roll_dice', label: t('擲骰子判定', '掷骰子判定') });
      }
      if (/(?:掷|抛)[^。]*硬币/.test(sCn)) {
        pushStep({ phase: 'effect', kind: 'flip_coin', label: t('擲硬幣判定', '掷硬币判定') });
      }
    });

    return steps;
  }

  // 偵測單一條款是否符合特定自動時點事件
  function clauseMatchesTriggerEvent(clause, inst, eventObj) {
    if (!clause || clause.isSummonProc) return false;
    const checkText = (clause.condCostCn || clause.cnText.split('。')[0] || '').trim();
    if (!checkText) return false;
    const flags = getCardTypeFlags(inst);

    // 排除把自身作為代價丟棄/送墓/除外的起動效果
    const isSelfCostToGy = /把[^。，；]*(?:这张卡|此卡)[^。，；]*(?:送去墓地|送入墓地|丢弃|解放)/.test(checkText);
    const isSelfCostBanish = /把[^。，；]*(?:这张卡|此卡)[^。，；]*除外/.test(checkText);

    if (eventObj.kind === 'summon') {
      if (/对方[^。]*召唤/.test(checkText) && !/这张卡/.test(checkText)) return false;
      const sk = eventObj.summonKind || 'ss';
      if (sk === 'ns') {
        // 通常召喚（排除前面緊接特殊/反轉/同調/超量/連接/融合/儀式的情況）
        return /这张卡[^。]*(?<!特殊|反转|同调|超量|连接|融合|仪式)召唤(?:成功|时|的场合|·)/.test(checkText);
      }
      if (sk === 'flip') {
        return /^反转[：:]|这张卡[^。]*反转(?:召唤|时|的场合)/.test(checkText);
      }
      // 特殊召喚 (含連結/同步/超量/融合/儀式)
      if (/这张卡[^。]*特殊召唤(?:成功|时|的场合)/.test(checkText)) return true;
      if ((sk === 'link' || flags.isLink) && /这张卡[^。]*连接召唤(?:成功|时|的场合)/.test(checkText)) return true;
      if ((sk === 'synchro' || flags.isSynchro) && /这张卡[^。]*同调召唤(?:成功|时|的场合)/.test(checkText)) return true;
      if ((sk === 'xyz' || flags.isXyz) && /这张卡[^。]*超量召唤(?:成功|时|的场合)/.test(checkText)) return true;
      if ((sk === 'fusion' || flags.isFusion) && /这张卡[^。]*融合召唤(?:成功|时|的场合)/.test(checkText)) return true;
      if ((sk === 'ritual' || flags.isRitual) && /这张卡[^。]*仪式召唤(?:成功|时|的场合)/.test(checkText)) return true;
      return false;
    }

    if (eventObj.kind === 'to_gy') {
      if (isSelfCostToGy) return false;
      if (/战斗破坏送去墓地/.test(checkText) && !/效果/.test(checkText)) return false;
      if (!/这张卡[^。]*送去墓地(?:时|的场合)/.test(checkText)) return false;
      const fromFieldOnly = /场上的这张卡[^。]*送去墓地|这张卡从场上送去墓地/.test(checkText);
      if (fromFieldOnly && !['emz', 'mmz', 'stz', 'field'].includes(eventObj.fromZone)) return false;
      return true;
    }

    if (eventObj.kind === 'banished') {
      if (isSelfCostBanish) return false;
      return /这张卡[^。]*除外(?:时|的场合)/.test(checkText);
    }

    if (eventObj.kind === 'added_to_hand') {
      return /这张卡[^。]*抽卡以外的方法加入手卡/.test(checkText);
    }

    if (eventObj.kind === 'on_drawn') {
      return /把这张卡抽到时|这张卡抽到时/.test(checkText);
    }

    return false;
  }

  function pruneTriggerQueue(stateObj) {
    if (!stateObj) {
      triggerQueue = [];
      return;
    }
    triggerQueue = triggerQueue.filter(item => {
      const c = stateObj.cards[item.instId];
      if (!c || c.zone !== item.expectedZone) return false;
      if (!item.isCardActivation) {
        const p = parseCardClauses(c, 'monster');
        if (getClauseOptStatus(stateObj, c, p, item.clauseIdx || 0).isLocked) return false;
      }
      return true;
    });
  }

  function handlePostMutationTriggers(prevState, nextState, triggerOpts = {}) {
    pruneTriggerQueue(nextState);
    if (!smartGuideMode || triggerOpts.silentTriggers || !prevState || !nextState) return;

    const detected = [];
    const addDetected = (item) => {
      const key = `${item.instId}:${item.clauseSymbol || 'main'}:${item.expectedZone}`;
      const existsInQ = triggerQueue.some(q => `${q.instId}:${q.clauseSymbol || 'main'}:${q.expectedZone}` === key);
      const existsInD = detected.some(d => `${d.instId}:${d.clauseSymbol || 'main'}:${d.expectedZone}` === key);
      if (!existsInQ && !existsInD) detected.push(item);
    };

    // 1. 明確發動魔法/陷阱卡 (從手牌發動或場上蓋牌翻開發動)
    if (triggerOpts.activatedStInstId && nextState.cards[triggerOpts.activatedStInstId]) {
      const stInst = nextState.cards[triggerOpts.activatedStInstId];
      const stFlags = getCardTypeFlags(stInst);
      const stMeta = getCardMeta(stInst.cardId);
      const becomesOv = Boolean(stMeta && stMeta.zh_cn && /把这张卡作为(?:那|那个)?超量素材/.test(stMeta.zh_cn.desc || ''));
      const parsed = parseCardClauses(stInst, 'auto');
      if (parsed.clauses.length > 0) {
        addDetected({
          instId: stInst.instanceId,
          expectedZone: stInst.zone,
          clauseIdx: 0,
          clauseSymbol: parsed.clauses[0].symbol,
          reasonLabel: t('魔陷發動處理', '魔陷发动处理'),
          autoSendGy: !stFlags.staysOnFieldST && !becomesOv,
          isCardActivation: true
        });
      }
    }

    // 2. 比對卡牌區域與姿態變化，自動捕捉召喚成功 / 送墓 / 除外 / 檢索加手誘發（自動跳過已達次數上限的效果）
    Object.keys(nextState.cards).forEach(id => {
      const cur = nextState.cards[id];
      const prev = prevState.cards[id];
      if (!cur || cur.isToken || !prev) return;
      if (triggerOpts.excludeCostSelfId === id) return;

      const parsed = parseCardClauses(cur, 'monster');
      if (!parsed.clauses.length) return;

      // 召喚 / 特召登場
      const enteredMonsterZone = ['emz', 'mmz'].includes(cur.zone) && !['emz', 'mmz'].includes(prev.zone) && cur.position !== 'facedown_def';
      const flippedFaceUp = ['emz', 'mmz'].includes(cur.zone) && prev.zone === cur.zone && prev.position === 'facedown_def' && cur.position !== 'facedown_def';

      if (enteredMonsterZone || flippedFaceUp) {
        let sk = triggerOpts.summonKind || 'ss';
        if (flippedFaceUp) sk = 'flip';
        else if (nextState.normalSummonUsed && !prevState.normalSummonUsed) sk = 'ns';
        parsed.clauses.forEach((cl, idx) => {
          if (getClauseOptStatus(nextState, cur, parsed, idx).isLocked) return;
          if (clauseMatchesTriggerEvent(cl, cur, { kind: 'summon', summonKind: sk })) {
            const reasonMap = {
              ns: t('通召誘發', '通召诱发'),
              flip: t('反轉誘發', '反转诱发'),
              link: t('連結召喚誘發', '连接召唤诱发'),
              synchro: t('同步召喚誘發', '同调召唤诱发'),
              xyz: t('超量召喚誘發', '超量召唤诱发'),
              fusion: t('融合召喚誘發', '融合召唤诱发'),
              ritual: t('儀式召喚誘發', '仪式召唤诱发'),
              ss: t('特召誘發', '特召诱发')
            };
            addDetected({
              instId: id,
              expectedZone: cur.zone,
              clauseIdx: idx,
              clauseSymbol: cl.symbol,
              reasonLabel: reasonMap[sk] || t('召喚誘發', '召唤诱发'),
              autoSendGy: false
            });
          }
        });
      }

      // 送去墓地誘發
      if (cur.zone === 'gy' && prev.zone !== 'gy') {
        parsed.clauses.forEach((cl, idx) => {
          if (getClauseOptStatus(nextState, cur, parsed, idx).isLocked) return;
          if (clauseMatchesTriggerEvent(cl, cur, { kind: 'to_gy', fromZone: prev.zone })) {
            addDetected({
              instId: id,
              expectedZone: 'gy',
              clauseIdx: idx,
              clauseSymbol: cl.symbol,
              reasonLabel: t('送墓誘發', '送墓诱发'),
              autoSendGy: false
            });
          }
        });
      }

      // 表側除外誘發
      if (cur.zone === 'banished' && prev.zone !== 'banished' && cur.position !== 'facedown_banished') {
        parsed.clauses.forEach((cl, idx) => {
          if (getClauseOptStatus(nextState, cur, parsed, idx).isLocked) return;
          if (clauseMatchesTriggerEvent(cl, cur, { kind: 'banished', fromZone: prev.zone })) {
            addDetected({
              instId: id,
              expectedZone: 'banished',
              clauseIdx: idx,
              clauseSymbol: cl.symbol,
              reasonLabel: t('除外誘發', '除外诱发'),
              autoSendGy: false
            });
          }
        });
      }

      // 抽牌誘發 (如盈彩月夜「把這張卡抽到時」) vs 抽牌以外從牌組加入手牌誘發 (如蛇眼炎燐)
      if (cur.zone === 'hand' && prev.zone === 'deck') {
        if (triggerOpts.isDraw) {
          parsed.clauses.forEach((cl, idx) => {
            if (getClauseOptStatus(nextState, cur, parsed, idx).isLocked) return;
            if (clauseMatchesTriggerEvent(cl, cur, { kind: 'on_drawn' })) {
              addDetected({
                instId: id,
                expectedZone: 'hand',
                clauseIdx: idx,
                clauseSymbol: cl.symbol,
                reasonLabel: t('抽牌誘發', '抽牌诱发'),
                autoSendGy: false
              });
            }
          });
        } else {
          parsed.clauses.forEach((cl, idx) => {
            if (getClauseOptStatus(nextState, cur, parsed, idx).isLocked) return;
            if (clauseMatchesTriggerEvent(cl, cur, { kind: 'added_to_hand' })) {
              addDetected({
                instId: id,
                expectedZone: 'hand',
                clauseIdx: idx,
                clauseSymbol: cl.symbol,
                reasonLabel: t('加手誘發', '加手诱发'),
                autoSendGy: false
              });
            }
          });
        }
      }
    });

    if (detected.length === 0) return;
    triggerQueue.push(...detected);

    // 若目前無開啟其他彈窗，立即像 Master Duel 一樣彈出首個待處理效果引導
    if (!activeModal && triggerQueue.length > 0) {
      openEffectGuideFromTrigger(triggerQueue[0]);
    }
  }

  // 計算已選素材是否可湊出目標 Link 值 (Link-K 怪獸可當 1 或 K)
  function evaluateLinkRatingProgress(selectedInsts, targetLink) {
    let possibleSums = new Set([0]);
    selectedInsts.forEach(inst => {
      const meta = inst && !inst.isToken ? getCardMeta(inst.cardId) : null;
      const isLink = Boolean(meta && meta.data && meta.data.isLink);
      const rating = isLink ? (Number(meta.data.level) || 1) : 1;
      const nextSums = new Set();
      possibleSums.forEach(s => {
        nextSums.add(s + 1);
        if (isLink && rating > 1) nextSums.add(s + rating);
      });
      possibleSums = nextSums;
    });
    const arr = Array.from(possibleSums).sort((a, b) => a - b);
    const exactMatch = possibleSums.has(targetLink);
    const minSum = arr[0] || 0;
    const maxSum = arr[arr.length - 1] || 0;
    const displaySum = exactMatch ? String(targetLink) : (minSum === maxSum ? String(minSum) : `${minSum}~${maxSum}`);
    return { exactMatch, minSum, maxSum, displaySum };
  }

  // 輕量評估額外牌組怪獸是否具備場上/手牌可正規召喚條件（供額外清單高亮提示）
  function isExtraMonsterPotentiallySummonable(extraInst) {
    if (!simState || !extraInst || extraInst.extraFaceUp) return false;
    const flags = getCardTypeFlags(extraInst);
    const meta = getCardMeta(extraInst.cardId);
    if (!meta || !meta.data) return false;
    const targetLv = Number(meta.data.level) || 1;

    const fieldMons = [...simState.zones.emz, ...simState.zones.mmz]
      .filter(Boolean)
      .map(id => simState.cards[id])
      .filter(c => c && c.position !== 'facedown_def');

    if (flags.isLink) {
      if (fieldMons.length === 0) return false;
      const maxLinkSum = fieldMons.reduce((acc, c) => {
        const m = !c.isToken ? getCardMeta(c.cardId) : null;
        return acc + (m && m.data && m.data.isLink ? (Number(m.data.level) || 1) : 1);
      }, 0);
      return maxLinkSum >= targetLv;
    }

    if (flags.isXyz) {
      const sameLvCount = fieldMons.filter(c => {
        const eff = getEffectiveMonsterStats(c);
        return !eff.isLink && !eff.isXyz && eff.level === targetLv;
      }).length;
      const reqCount = /×3/.test((meta.zh_cn && meta.zh_cn.desc.split(/\r?\n/)[0]) || '') ? 3 : 2;
      return sameLvCount >= reqCount;
    }

    if (flags.isSynchro) {
      const tuners = fieldMons.filter(c => {
        const f = getCardTypeFlags(c);
        const eff = getEffectiveMonsterStats(c);
        return f.isTuner && !eff.isLink && !eff.isXyz && eff.level > 0;
      });
      const nonTuners = fieldMons.filter(c => {
        const eff = getEffectiveMonsterStats(c);
        return !eff.isLink && !eff.isXyz && eff.level > 0;
      });
      if (tuners.length === 0 || fieldMons.length < 2) return false;
      for (const tu of tuners) {
        const tLv = getEffectiveMonsterStats(tu).level;
        const others = nonTuners.filter(nt => nt.instanceId !== tu.instanceId && !getCardTypeFlags(nt).isTuner);
        const sums = new Set([0]);
        for (const nt of others) {
          const lv = getEffectiveMonsterStats(nt).level;
          Array.from(sums).forEach(s => { if (s + lv <= targetLv) sums.add(s + lv); });
        }
        if (sums.has(targetLv - tLv) && targetLv - tLv > 0) return true;
      }
      return false;
    }

    if (flags.isFusion) {
      const handMons = simState.zones.hand
        .map(id => simState.cards[id])
        .filter(c => c && getCardTypeFlags(c).isMonster);
      return (fieldMons.length + handMons.length) >= 2;
    }

    return false;
  }

  // ================= 公開生命週期控制 =================
  function startNewDeal(handSize = 5) {
    const app = getApp();
    if (!app) return;
    const deck = app.state.deck;
    const fresh = buildFreshStateFromDeck(deck);

    const drawCount = Math.min(handSize, fresh.zones.deck.length);
    for (let i = 0; i < drawCount; i++) {
      const id = fresh.zones.deck.pop();
      fresh.zones.hand.push(id);
      fresh.cards[id].zone = 'hand';
    }
    pushLog(
      fresh,
      t(`洗牌並起手抽取 ${drawCount} 張 (${handSize === 5 ? '先攻' : '後攻'})`, `洗牌并起手抽取 ${drawCount} 张 (${handSize === 5 ? '先攻' : '后攻'})`),
      'system'
    );

    simState = fresh;
    historyStack = [];
    redoStack = [];
    selectedInstId = null;
    multiSelectMode = false;
    multiSelectedIds = [];
    excavateCards = [];
    zoneBatchPicked.clear();
    triggerQueue = [];
    summonMatState = null;
    effectGuideState = null;
    pendingAction = null;
    activeModal = null;
    preloadDeckImages(deck);
    renderAll();
  }

  function preloadDeckImages(deck) {
    const ids = new Set();
    (deck.main || []).forEach(x => ids.add(x.id));
    (deck.extra || []).forEach(x => ids.add(x.id));
    ids.forEach(id => {
      const img = new Image();
      img.src = getCardPrimaryImg(id);
    });
  }

  function closeDeckLimitAlertModal() {
    const modal = document.getElementById('deckLimitAlertModal');
    if (modal) modal.classList.remove('open');
  }

  function showDeckLimitAlertModal(overItems) {
    const modal = document.getElementById('deckLimitAlertModal');
    const titleEl = document.getElementById('deckLimitAlertTitle');
    const bodyEl = document.getElementById('deckLimitAlertBody');
    const confirmBtn = document.getElementById('btnConfirmDeckLimitAlert');
    const closeBtn = document.getElementById('btnCloseDeckLimitAlert');
    if (!modal || !bodyEl) {
      toast(t('牌組張數超出上限，請先調整後再開始演牌', '卡组张数超出上限，请先调整后再开始演牌'));
      return;
    }

    if (titleEl) titleEl.textContent = t('超出牌組上限', '超出卡组上限');
    if (confirmBtn) confirmBtn.textContent = t('返回調整', '返回调整');

    const rowsHtml = overItems.map(item => `
      <div class="deck-limit-row">
        <span>${esc(item.label)}</span>
        <span><strong class="deck-count-over">${item.count}</strong> / ${item.limit}</span>
      </div>
    `).join('');

    bodyEl.innerHTML = `
      <div class="deck-limit-desc">${t('目前牌組張數已超出規定上限，無法開始演牌。請先將下列區域調整至上限以內：', '当前卡组张数已超出规定上限，无法开始演牌。请先将下列区域调整至上限以内：')}</div>
      <div class="deck-limit-list">${rowsHtml}</div>
    `;

    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      if (closeBtn) closeBtn.addEventListener('click', closeDeckLimitAlertModal);
      if (confirmBtn) confirmBtn.addEventListener('click', closeDeckLimitAlertModal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeDeckLimitAlertModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) {
          closeDeckLimitAlertModal();
        }
      });
    }

    modal.classList.add('open');
  }

  function openSimulator() {
    const app = getApp();
    if (!app) return;
    const deck = app.state.deck;
    const mainCount = (deck.main || []).reduce((acc, cur) => acc + Number(cur.count || 0), 0);
    const extraCount = (deck.extra || []).reduce((acc, cur) => acc + Number(cur.count || 0), 0);
    const sideCount = (deck.side || []).reduce((acc, cur) => acc + Number(cur.count || 0), 0);
    if (mainCount === 0) {
      toast(t('目前主牌組為空，請先加入卡片後再開始演牌', '当前主卡组为空，请先加入卡片后再开始演牌'));
      return;
    }

    const overItems = [];
    if (mainCount > 60) overItems.push({ label: t('主牌組 (Main Deck)', '主卡组 (Main Deck)'), count: mainCount, limit: 60 });
    if (extraCount > 15) overItems.push({ label: t('額外牌組 (Extra Deck)', '额外卡组 (Extra Deck)'), count: extraCount, limit: 15 });
    if (sideCount > 15) overItems.push({ label: t('副牌組 (Side Deck)', '副卡组 (Side Deck)'), count: sideCount, limit: 15 });
    if (overItems.length > 0) {
      showDeckLimitAlertModal(overItems);
      return;
    }

    if (typeof app.closeDeckDrawer === 'function') {
      app.closeDeckDrawer();
    }

    const root = document.getElementById('comboSimulatorRoot');
    if (!root) return;

    isOpen = true;
    root.classList.add('active');
    root.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    ensureShellMounted();
    startNewDeal(5);
  }

  function closeSimulator() {
    const root = document.getElementById('comboSimulatorRoot');
    if (!root) return;
    isOpen = false;
    pendingAction = null;
    activeModal = null;
    triggerQueue = [];
    summonMatState = null;
    effectGuideState = null;
    pickPosState = null;
    zoneBatchPicked.clear();
    mobileSidebarOpen = false;
    const modalBackdrop = document.getElementById('simModalBackdrop');
    if (modalBackdrop) {
      modalBackdrop.classList.remove('active');
      modalBackdrop.innerHTML = '';
    }
    root.classList.remove('active');
    root.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // ================= 骨架 DOM 建立 =================
  function ensureShellMounted() {
    const root = document.getElementById('comboSimulatorRoot');
    const curLang = isTw() ? 'zh_tw' : 'zh_cn';
    if (!root || root.dataset.mounted === curLang) return;

    root.innerHTML = `
      <div class="sim-topbar">
        <div class="sim-topbar-left">
          <button class="sim-btn" id="simBtnExit">${t('返回組牌', '返回组牌')}</button>
          <button class="sim-btn sim-btn-accent" id="simBtnSwitchToVsAi">${t('切換對戰：電腦(自己)', '切换对战：电脑(自己)')}</button>
          <span class="sim-deck-title" id="simDeckTitle"></span>
        </div>
        <div class="sim-topbar-center">
          <button class="sim-btn sim-btn-primary" id="simBtnDeal5">${t('重抽 5 張', '重抽 5 张')}</button>
          <button class="sim-btn" id="simBtnDeal6">${t('後攻 6 張', '后攻 6 张')}</button>
          <button class="sim-btn sim-btn-accent" id="simBtnCustomHand">${t('自訂起手', '自订起手')}</button>
        </div>
        <div class="sim-topbar-right">
          <button class="sim-btn sim-btn-toggle ${smartGuideMode ? 'is-active' : ''}" id="simBtnSmartGuide" title="${t('開啟時召喚怪獸或發動魔陷會自動依卡片效果跳出動作引導視窗', '开启时召唤怪兽或发动魔陷会自动依卡片效果跳出动作引导视窗')}">${t('效果引導', '效果引导')}</button>
          <button class="sim-btn sim-btn-toggle ${autoPlaceMode ? 'is-active' : ''}" id="simBtnAutoPlace" title="${t('開啟時召喚/發動自動放入空格，關閉時可手動點選指定格子', '开启时召唤/发动自动放入空格，关闭时可手动点选指定格子')}">${t('自動選格', '自动选格')}</button>
          <span class="sim-divider"></span>
          <button class="sim-btn" id="simBtnUndo" title="Ctrl+Z">${t('撤回', '撤回')}</button>
          <button class="sim-btn" id="simBtnRedo" title="Ctrl+Y">${t('重做', '重做')}</button>
          <button class="sim-btn sim-mobile-sidebar-btn" id="simBtnToggleSidebar">${t('詳情/紀錄', '详情/纪录')}</button>
        </div>
      </div>

      <div class="sim-workspace">
        <div class="sim-stage">
          <div class="sim-status-strip">
            <div class="sim-status-group">
              <button class="sim-pill sim-pill-lp" id="simPillLP" title="${t('點擊調整 LP 生命值（減半 / 支付 / 回復 / 自訂）', '点击调整 LP 生命值（减半 / 支付 / 回复 / 自订）')}">
                <span class="sim-pill-dot"></span>
                <span id="simPillLPText">LP：8000</span>
              </button>
              <button class="sim-pill" id="simPillNS" title="${t('點擊可手動切換通召權狀態', '点击可手动切换通召权状态')}">
                <span class="sim-pill-dot"></span>
                <span id="simPillNSText">${t('通召權：可用', '通召权：可用')}</span>
              </button>
              <button class="sim-pill" id="simPillSummon" title="${t('點擊可調整召喚計數 (防尼比魯計數)', '点击可调整召唤计数 (防尼比鲁计数)')}">
                <span class="sim-pill-dot"></span>
                <span id="simPillSummonText">${t('召喚次數：0', '召唤次数：0')}</span>
              </button>
              <button class="sim-btn sim-btn-sm" id="simBtnSummonReset">${t('歸零', '归零')}</button>
              <div class="sim-phase-bar" id="simPhaseBar" role="group" aria-label="${t('回合階段', '回合阶段')}">
                <button class="sim-phase-btn" data-phase="DP" title="${t('抽牌階段 (Draw Phase)', '抽卡阶段 (Draw Phase)')}">DP</button>
                <button class="sim-phase-btn" data-phase="SP" title="${t('準備階段 (Standby Phase)', '准备阶段 (Standby Phase)')}">SP</button>
                <button class="sim-phase-btn" data-phase="MP1" title="${t('主要階段 1 (Main Phase 1)', '主要阶段 1 (Main Phase 1)')}">MP1</button>
                <button class="sim-phase-btn" data-phase="BP" title="${t('戰鬥階段 (Battle Phase)', '战斗阶段 (Battle Phase)')}">BP</button>
                <button class="sim-phase-btn" data-phase="MP2" title="${t('主要階段 2 (Main Phase 2)', '主要阶段 2 (Main Phase 2)')}">MP2</button>
                <button class="sim-phase-btn" data-phase="EP" title="${t('結束階段 (End Phase)', '结束阶段 (End Phase)')}">EP</button>
              </div>
            </div>
            <div class="sim-status-group">
              <button class="sim-btn sim-btn-sm sim-btn-rng" id="simBtnCoin" title="${t('進行擲硬幣判定（正 / 反）', '进行掷硬币判定（正 / 反）')}">${t('擲硬幣', '掷硬币')}</button>
              <button class="sim-btn sim-btn-sm sim-btn-rng" id="simBtnDice" title="${t('進行 6 面骰子判定（1 - 6）', '进行 6 面骰子判定（1 - 6）')}">${t('擲骰子', '掷骰子')}</button>
              <button class="sim-btn sim-btn-sm sim-btn-toggle" id="simBtnMultiSelect" title="${t('點選場上多張卡片一次批次送墓、除外或疊放為超量素材', '点选场上多张卡片一次批次送墓、除外或叠放为超量素材')}">${t('批次選卡', '批次选卡')}</button>
              <button class="sim-btn sim-btn-sm sim-btn-accent" id="simBtnAddToken">${t('+ 衍生 Token', '+ 衍生 Token')}</button>
              <button class="sim-btn sim-btn-sm" id="simBtnEndTurn">${t('模擬換回合', '模拟换回合')}</button>
            </div>
          </div>

          <div class="sim-prompt-banner" id="simPromptBanner">
            <span id="simPromptText"></span>
            <button class="sim-btn sim-btn-sm sim-btn-danger" id="simBtnCancelPrompt">${t('取消', '取消')}</button>
          </div>

          <div class="sim-board-wrap">
            <div class="sim-board-grid" id="simBoardGrid"></div>
          </div>

          <div class="sim-action-bar" id="simActionBar"></div>

          <div class="sim-hand-dock">
            <div class="sim-hand-header">
              <div class="sim-hand-title" id="simHandTitle"></div>
              <div class="sim-hand-actions">
                <button class="sim-btn sim-btn-sm" id="simBtnDiscardRand" title="${t('從手牌隨機丟棄 1 張至墓地 (如未界域/手牌破壞)', '从手牌随机丢弃 1 张至墓地 (如未界域/手牌破坏)')}">${t('隨機丟 1', '随机丢 1')}</button>
              </div>
            </div>
            <div class="sim-hand-list" id="simHandList"></div>
          </div>
        </div>

        <aside class="sim-sidebar" id="simSidebar">
          <div class="sim-sidebar-tabs">
            <button class="sim-sidebar-tab active" data-tab="detail">${t('卡片詳情', '卡片详情')}</button>
            <button class="sim-sidebar-tab" data-tab="log">${t('步驟紀錄', '步骤纪录')}</button>
            <button class="sim-sidebar-tab" data-tab="interrupt">${t('干擾模擬', '干扰模拟')}</button>
            <button class="sim-sidebar-close-btn" id="simBtnCloseSidebar" title="${t('收合側欄', '收合侧栏')}">✕</button>
          </div>
          <div class="sim-sidebar-panel active" id="simPanelDetail"></div>
          <div class="sim-sidebar-panel" id="simPanelLog"></div>
          <div class="sim-sidebar-panel" id="simPanelInterrupt"></div>
        </aside>
      </div>

      <div class="sim-modal-backdrop" id="simModalBackdrop">
        <div class="sim-modal" id="simModalBox"></div>
      </div>
    `;

    root.dataset.mounted = curLang;
    bindStaticShellEvents();
  }

  function bindStaticShellEvents() {
    document.getElementById('simBtnExit').addEventListener('click', closeSimulator);
    const switchVsAiBtn = document.getElementById('simBtnSwitchToVsAi');
    if (switchVsAiBtn) {
      switchVsAiBtn.addEventListener('click', () => {
        closeSimulator();
        if (window.ygoDuel && typeof window.ygoDuel.open === 'function') {
          window.ygoDuel.open();
        }
      });
    }
    document.getElementById('simBtnDeal5').addEventListener('click', () => startNewDeal(5));
    document.getElementById('simBtnDeal6').addEventListener('click', () => startNewDeal(6));
    document.getElementById('simBtnCustomHand').addEventListener('click', openCustomHandModal);

    document.getElementById('simBtnSmartGuide').addEventListener('click', () => {
      smartGuideMode = !smartGuideMode;
      try {
        localStorage.setItem('ygo_sim_smart_guide', smartGuideMode ? '1' : '0');
      } catch (_) {}
      if (!smartGuideMode) {
        triggerQueue = [];
      }
      const btn = document.getElementById('simBtnSmartGuide');
      btn.classList.toggle('is-active', smartGuideMode);
      toast(smartGuideMode ? t('效果引導：已開啟（自動跳出時點與效果動作）', '效果引导：已开启（自动跳出时点与效果动作）') : t('效果引導：已關閉（純手動自由沙盒）', '效果引导：已关闭（纯手动自由沙盒）'));
    });

    document.getElementById('simBtnAutoPlace').addEventListener('click', () => {
      autoPlaceMode = !autoPlaceMode;
      try {
        localStorage.setItem('ygo_sim_auto_place', autoPlaceMode ? '1' : '0');
      } catch (_) {}
      const btn = document.getElementById('simBtnAutoPlace');
      btn.classList.toggle('is-active', autoPlaceMode);
      toast(autoPlaceMode ? t('自動選格：已開啟', '自动选格：已开启') : t('自動選格：已關閉（手動指定格子）', '自动选格：已关闭（手动指定格子）'));
    });

    document.getElementById('simBtnUndo').addEventListener('click', undo);
    document.getElementById('simBtnRedo').addEventListener('click', redo);
    document.getElementById('simBtnToggleSidebar').addEventListener('click', () => {
      mobileSidebarOpen = !mobileSidebarOpen;
      document.getElementById('simSidebar').classList.toggle('mobile-open', mobileSidebarOpen);
    });
    document.getElementById('simBtnCloseSidebar').addEventListener('click', () => {
      mobileSidebarOpen = false;
      document.getElementById('simSidebar').classList.remove('mobile-open');
    });

    document.getElementById('simPillLP').addEventListener('click', openLpModal);

    document.getElementById('simPillNS').addEventListener('click', () => {
      commitMutation(s => {
        s.normalSummonUsed = !s.normalSummonUsed;
        pushLog(
          s,
          s.normalSummonUsed ? t('[狀態] 通召權標記為已使用', '[状态] 通召权标记为已使用') : t('[狀態] 重置通常召喚權', '[状态] 重置通常召唤权'),
          'system'
        );
      });
    });

    document.getElementById('simPillSummon').addEventListener('click', () => {
      commitMutation(s => {
        s.summonCount += 1;
        pushLog(s, `[${t('召喚計數', '召唤计数')}] ${s.summonCount}`, 'system');
      });
    });

    document.getElementById('simBtnSummonReset').addEventListener('click', () => {
      commitMutation(s => {
        s.summonCount = 0;
        pushLog(s, t('[召喚計數] 已歸零', '[召唤计数] 已归零'), 'system');
      });
    });

    document.querySelectorAll('#simPhaseBar .sim-phase-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPhase = btn.dataset.phase;
        if (!simState || !nextPhase) return;
        const prevPhase = simState.phase || 'MP1';
        if (prevPhase === nextPhase) return;
        commitMutation(s => {
          s.phase = nextPhase;
          pushLog(s, `[${t('回合階段', '回合阶段')}] ${prevPhase} -> ${nextPhase}`, 'system');
        });
      });
    });

    document.getElementById('simBtnCoin').addEventListener('click', () => {
      const isHeads = Math.random() < 0.5;
      const resultLabel = isHeads ? t('正面', '正面') : t('反面', '反面');
      commitMutation(s => {
        s.lastCoin = resultLabel;
        pushLog(s, `[${t('擲硬幣', '掷硬币')}] ${resultLabel}`, 'system');
      });
      toast(`${t('擲硬幣結果：', '掷硬币结果：')}${resultLabel}`, isHeads ? 'success' : 'info');
    });

    document.getElementById('simBtnDice').addEventListener('click', () => {
      const roll = Math.floor(Math.random() * 6) + 1;
      commitMutation(s => {
        s.lastDice = roll;
        pushLog(s, `[${t('擲骰子', '掷骰子')}] ${roll}`, 'system');
      });
      toast(`${t('擲骰子結果：', '掷骰子结果：')}${roll}`, 'info');
    });

    document.getElementById('simBtnMultiSelect').addEventListener('click', () => {
      multiSelectMode = !multiSelectMode;
      multiSelectedIds = [];
      pendingAction = null;
      if (multiSelectMode) selectedInstId = null;
      renderAll();
    });

    document.getElementById('simBtnAddToken').addEventListener('click', openTokenModal);
    document.getElementById('simBtnEndTurn').addEventListener('click', () => {
      triggerQueue = [];
      commitMutation(s => {
        s.phase = 'DP';
        s.normalSummonUsed = false;
        s.summonCount = 0;
        s.turnUsedHopt = {};
        Object.values(s.cards).forEach(c => {
          c.usedClauses = [];
          c.usedEffect = Boolean(c.faceUpUsedClauses && c.faceUpUsedClauses.length > 0);
          c.negated = false;
        });
        pushLog(s, t('=== 回合結束 / 新回合開始 (切換至 DP，重置通召權、計數、無效與卡名/單卡一回合一次標記) ===', '=== 回合结束 / 新回合开始 (切换至 DP，重置通召权、计数、无效与卡名/单卡一回合一次标记) ==='), 'system');
      }, { silentTriggers: true });
    });

    document.getElementById('simBtnCancelPrompt').addEventListener('click', () => {
      if (pendingAction) {
        pendingAction = null;
      } else if (multiSelectMode) {
        multiSelectMode = false;
        multiSelectedIds = [];
      }
      renderAll();
    });

    document.getElementById('simBtnDiscardRand').addEventListener('click', discardRandomHandCard);

    // 側欄分頁切換
    document.querySelectorAll('.sim-sidebar-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeSidebarTab = tab.dataset.tab;
        renderSidebar();
      });
    });

    // 彈窗背景點擊關閉
    document.getElementById('simModalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'simModalBackdrop') {
        closeModal();
      }
    });

    // 鍵盤快捷鍵（全域單次綁定，避免語系重繪重複註冊）
    if (!simKeydownBound) {
      simKeydownBound = true;
      document.addEventListener('keydown', (e) => {
        if (!isOpen) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          if (activeModal) {
            closeModal();
          } else if (pendingAction) {
            pendingAction = null;
            renderAll();
          } else if (multiSelectMode) {
            multiSelectMode = false;
            multiSelectedIds = [];
            renderAll();
          } else if (selectedInstId) {
            selectedInstId = null;
            renderAll();
          }
        } else if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey) {
          drawOneCard();
        }
      });
    }
  }

  function drawOneCard() {
    if (!simState) return;
    if (simState.zones.deck.length === 0) {
      toast(t('牌組已無剩餘卡片', '卡组已无剩余卡片'));
      return;
    }
    commitMutation(s => {
      const id = s.zones.deck.pop();
      s.zones.hand.push(id);
      s.cards[id].zone = 'hand';
      pushLog(s, `[${t('抽牌', '抽牌')}] ${getInstCardName(s.cards[id])}`);
    }, { isDraw: true });
  }

  function discardRandomHandCard() {
    if (!simState || simState.zones.hand.length === 0) {
      toast(t('手牌已空，無法隨機丟棄', '手牌已空，无法随机丢弃'));
      return;
    }
    const randIdx = Math.floor(Math.random() * simState.zones.hand.length);
    const targetId = simState.zones.hand[randIdx];
    const cardName = getInstCardName(simState.cards[targetId]);
    commitMutation(s => moveCardInState(s, targetId, 'gy', { actionLabel: t('隨機丟棄手牌', '随机丢弃手牌') }));
    if (selectedInstId === targetId) selectedInstId = null;
    toast(`${t('隨機丟棄', '随机丢弃')}：${cardName}`);
  }

  // ================= 連結箭頭高亮計算 =================
  function computeLinkedSlots(stateObj) {
    const linkedKeys = new Set();
    const checkMonster = (instId, col, row) => {
      if (!instId) return;
      const inst = stateObj.cards[instId];
      if (!inst || inst.isToken) return;
      if (inst.position === 'facedown_def') return;
      const meta = getCardMeta(inst.cardId);
      if (!meta || !meta.data || !meta.data.isLink || !meta.data.linkMarkers) return;
      const markers = meta.data.linkMarkers;
      LINK_OFFSETS.forEach(({ mask, dc, dr }) => {
        if (markers & mask) {
          const key = `${col + dc},${row + dr}`;
          const target = COORD_TO_MONSTER_SLOT[key];
          if (target) {
            linkedKeys.add(`${target.zone}:${target.slot}`);
          }
        }
      });
    };

    checkMonster(stateObj.zones.emz[0], 2, 0);
    checkMonster(stateObj.zones.emz[1], 4, 0);
    for (let i = 0; i < 5; i++) {
      checkMonster(stateObj.zones.mmz[i], i + 1, 1);
    }
    return linkedKeys;
  }

  // ================= 畫面完整渲染 =================
  function renderAll() {
    if (!simState) return;
    renderHeaderAndStatus();
    renderBoard();
    renderActionBar();
    renderHand();
    renderSidebar();
    if (activeModal) {
      renderModalContent();
    }
  }

  function renderHeaderAndStatus() {
    const titleEl = document.getElementById('simDeckTitle');
    if (titleEl) titleEl.textContent = simState.deckName;

    document.getElementById('simBtnUndo').disabled = historyStack.length === 0;
    document.getElementById('simBtnRedo').disabled = redoStack.length === 0;

    const currentLp = simState.lp !== undefined ? simState.lp : 8000;
    const pillLP = document.getElementById('simPillLP');
    const pillLPText = document.getElementById('simPillLPText');
    if (pillLP && pillLPText) {
      pillLP.classList.toggle('lp-low', currentLp > 0 && currentLp <= 2000);
      pillLP.classList.toggle('lp-zero', currentLp <= 0);
      pillLPText.textContent = `LP：${currentLp}`;
    }

    const pillNS = document.getElementById('simPillNS');
    const pillNSText = document.getElementById('simPillNSText');
    pillNS.classList.toggle('is-used', simState.normalSummonUsed);
    pillNSText.textContent = simState.normalSummonUsed
      ? t('通召權：已用', '通召权：已用')
      : t('通召權：可用', '通召权：可用');

    const pillSum = document.getElementById('simPillSummon');
    const pillSumText = document.getElementById('simPillSummonText');
    const isNibiruRange = simState.summonCount >= 5;
    pillSum.classList.toggle('summon-danger', isNibiruRange);
    pillSumText.textContent = isNibiruRange
      ? `${t('召喚次數', '召唤次数')}：${simState.summonCount} (${t('隕石射程', '陨石射程')})`
      : `${t('召喚次數', '召唤次数')}：${simState.summonCount}`;

    const currentPhase = simState.phase || 'MP1';
    document.querySelectorAll('#simPhaseBar .sim-phase-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.phase === currentPhase);
    });

    const btnCoin = document.getElementById('simBtnCoin');
    if (btnCoin) {
      btnCoin.textContent = simState.lastCoin
        ? `${t('硬幣', '硬币')}：${simState.lastCoin}`
        : t('擲硬幣', '掷硬币');
      btnCoin.classList.toggle('has-result', Boolean(simState.lastCoin));
    }
    const btnDice = document.getElementById('simBtnDice');
    if (btnDice) {
      btnDice.textContent = simState.lastDice
        ? `${t('骰子', '骰子')}：${simState.lastDice}`
        : t('擲骰子', '掷骰子');
      btnDice.classList.toggle('has-result', Boolean(simState.lastDice));
    }

    // 過濾場上批次選取清單，移除已離場卡片
    if (multiSelectMode) {
      multiSelectedIds = multiSelectedIds.filter(id => {
        const c = simState.cards[id];
        return c && ['emz', 'mmz', 'stz', 'field'].includes(c.zone);
      });
    }
    const btnMulti = document.getElementById('simBtnMultiSelect');
    if (btnMulti) btnMulti.classList.toggle('is-active', multiSelectMode);

    const banner = document.getElementById('simPromptBanner');
    const promptText = document.getElementById('simPromptText');
    if (pendingAction) {
      banner.classList.add('active');
      promptText.textContent = pendingAction.promptMsg;
    } else if (multiSelectMode) {
      banner.classList.add('active');
      promptText.textContent = `${t('場上批次模式：請點選場上卡片（已選', '场上批次模式：请点选场上卡片（已选')} ${multiSelectedIds.length} ${t('張）', '张）')}`;
    } else {
      banner.classList.remove('active');
    }
  }

  function isSlotTargetable(zone, slot) {
    if (!pendingAction) return false;
    if (pendingAction.type === 'overlay') {
      if (zone !== 'emz' && zone !== 'mmz') return false;
      const hostId = simState.zones[zone][slot];
      return Boolean(hostId && hostId !== pendingAction.instId && simState.cards[hostId] && !simState.cards[hostId].isToken);
    }
    if (pendingAction.type === 'batch_overlay') {
      if (zone !== 'emz' && zone !== 'mmz') return false;
      const hostId = simState.zones[zone][slot];
      return Boolean(hostId && !pendingAction.instIds.includes(hostId) && simState.cards[hostId] && !simState.cards[hostId].isToken);
    }
    if (pendingAction.type === 'place' || pendingAction.type === 'token' || pendingAction.type === 'ss_pick_slot') {
      if (!pendingAction.targetZones.includes(zone)) return false;
      if (zone === 'field') return true;
      return simState.zones[zone][slot] === null;
    }
    return false;
  }

  function renderBoard() {
    const grid = document.getElementById('simBoardGrid');
    if (!grid) return;
    const linkedSlots = computeLinkedSlots(simState);

    grid.innerHTML = BOARD_CELLS.map(cell => {
      if (cell.type === 'spacer') {
        return '<div class="sim-slot sim-slot-empty-spacer" aria-hidden="true"></div>';
      }

      const zone = cell.zone;
      const slot = cell.slot !== undefined ? cell.slot : null;
      const isLinked = slot !== null && linkedSlots.has(`${zone}:${slot}`);
      const isTarget = isSlotTargetable(zone, slot);

      const classes = ['sim-slot'];
      if (isLinked) classes.push('sim-slot-linked');
      if (isTarget) classes.push('sim-slot-targetable');

      const attrs = `data-zone="${zone}"${slot !== null ? ` data-slot="${slot}"` : ''}`;

      // 牌堆類區域 (deck / extra / gy / banished)
      const cellLabel = t(cell.label, cell.labelCn);
      const cellSub = t(cell.sub, cell.subCn);
      if (['deck', 'extra', 'gy', 'banished'].includes(zone)) {
        const list = simState.zones[zone];
        const count = list.length;
        let innerHtml = `
          <div class="sim-slot-label">
            <span>${esc(cellLabel)}</span>
            <span class="sim-slot-sublabel">${esc(cellSub)}</span>
          </div>
        `;

        if (count > 0) {
          const topId = list[list.length - 1];
          const topInst = simState.cards[topId];
          if (zone === 'deck' || zone === 'extra') {
            innerHtml = `
              <div class="sim-card" style="pointer-events:none;">
                <div class="sim-card-inner"><div class="sim-card-back"></div></div>
              </div>
            `;
          } else if (topInst) {
            const isFdBanished = zone === 'banished' && topInst.position === 'facedown_banished';
            if (isFdBanished) {
              innerHtml = `
                <div class="sim-card" style="pointer-events:none;">
                  <div class="sim-card-inner">
                    <div class="sim-card-back"></div>
                  </div>
                </div>
              `;
            } else {
              innerHtml = `
                <div class="sim-card" style="pointer-events:none;">
                  <div class="sim-card-inner">
                    <img class="sim-card-img" src="${getCardPrimaryImg(topInst.cardId)}" alt="${esc(getInstCardName(topInst))}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(topInst.cardId)})">
                  </div>
                </div>
              `;
            }
          }
        }

        const pileTitleHtml = count > 0 ? `<span class="sim-pile-title">${esc(cellLabel)}</span>` : '';

        return `
          <div class="${classes.join(' ')}" ${attrs}>
            ${innerHtml}
            <span class="sim-pile-badge">${count}</span>
            ${pileTitleHtml}
          </div>
        `;
      }

      // 場上單卡格子 (emz / mmz / stz / field)
      const instId = zone === 'field' ? simState.zones.field : simState.zones[zone][slot];
      const inst = instId ? simState.cards[instId] : null;

      let cardHtml = '';
      if (inst) {
        cardHtml = renderCardElementHtml(inst, false);
      }

      const pendulumTag = cell.pendulum === 'left'
        ? `<span class="sim-pendulum-tag sim-pendulum-left">${t('左P', '左P')}</span>`
        : (cell.pendulum === 'right' ? `<span class="sim-pendulum-tag sim-pendulum-right">${t('右P', '右P')}</span>` : '');

      return `
        <div class="${classes.join(' ')}" ${attrs}>
          <div class="sim-slot-label">
            <span>${esc(cellLabel)}</span>
            <span class="sim-slot-sublabel">${esc(cellSub)}</span>
          </div>
          ${pendulumTag}
          ${cardHtml}
        </div>
      `;
    }).join('');

    bindBoardInteractions(grid);
  }

  function getEffectiveMonsterStats(inst) {
    if (!inst) return { level: 0, atk: 0, def: 0, isLink: false, isXyz: false, modified: false };
    const cs = inst.customStats || null;
    if (inst.isToken && inst.tokenData) {
      const baseLv = Number(inst.tokenData.level) || 1;
      const baseAtk = Number(inst.tokenData.atk) || 0;
      const baseDef = Number(inst.tokenData.def) || 0;
      const level = cs && cs.level !== null && cs.level !== undefined ? cs.level : baseLv;
      const atk = cs && cs.atk !== null && cs.atk !== undefined ? cs.atk : baseAtk;
      const def = cs && cs.def !== null && cs.def !== undefined ? cs.def : baseDef;
      return {
        level, atk, def,
        baseLevel: baseLv, baseAtk, baseDef,
        isLink: false, isXyz: false,
        modified: Boolean(cs && (cs.level !== null || cs.atk !== null || cs.def !== null))
      };
    }
    const meta = getCardMeta(inst.cardId);
    const d = meta && meta.data ? meta.data : {};
    const isLink = Boolean(d.isLink);
    const isXyz = Boolean(d.type & 0x800000);
    const baseLv = Number(d.level) || 0;
    const baseAtk = typeof d.atk === 'number' && d.atk >= 0 ? d.atk : 0;
    const baseDef = typeof d.def === 'number' && d.def >= 0 ? d.def : 0;
    const level = cs && cs.level !== null && cs.level !== undefined ? cs.level : baseLv;
    const atk = cs && cs.atk !== null && cs.atk !== undefined ? cs.atk : baseAtk;
    const def = cs && cs.def !== null && cs.def !== undefined ? cs.def : baseDef;
    return {
      level, atk, def,
      baseLevel: baseLv, baseAtk, baseDef,
      isLink, isXyz,
      modified: Boolean(cs && (cs.level !== null || cs.atk !== null || cs.def !== null))
    };
  }

  function renderCardElementHtml(inst, isHand) {
    const name = getInstCardName(inst);
    const multiIdx = !isHand && multiSelectMode ? multiSelectedIds.indexOf(inst.instanceId) : -1;
    const isFaceDown = !isHand && (inst.position === 'facedown_def' || inst.position === 'facedown_st');
    const optSum = (!inst.isToken && simState) ? getZoneEffectLockSummary(simState, inst) : { allZoneLocked: false, hasHoptLock: false, hasSoptLock: false };
    const showFieldUsed = !isHand && !isFaceDown && (optSum.allZoneLocked || inst.usedEffect);
    const classes = ['sim-card'];
    if (isHand) classes.push('sim-hand-card');
    if (inst.instanceId === selectedInstId) classes.push('is-selected');
    if (multiIdx !== -1) classes.push('is-multi-selected');
    if (!isHand && inst.position) classes.push(`pos-${inst.position}`);
    if (showFieldUsed) classes.push('is-used');
    if (!isHand && !isFaceDown && inst.negated) classes.push('is-negated');
    if (!isHand && inst.overlays && inst.overlays.length > 0) {
      classes.push('has-overlays');
      if (inst.overlays.length >= 2) classes.push('has-overlays-multi');
    }

    let faceHtml = '';
    if (inst.isToken && inst.tokenData) {
      const eff = getEffectiveMonsterStats(inst);
      faceHtml = `
        <div class="sim-token-face">
          <div class="sim-token-badge">TOKEN</div>
          <div class="sim-token-stats">${esc(eff.atk)}/${esc(eff.def)}</div>
        </div>
      `;
    } else if (!isHand && (inst.position === 'facedown_def' || inst.position === 'facedown_st')) {
      faceHtml = `<div class="sim-card-back"></div>`;
    } else {
      faceHtml = `
        <img class="sim-card-img" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(inst.cardId)})">
      `;
    }

    const tags = [];
    if (multiIdx !== -1) {
      tags.push(`<span class="sim-card-tag sim-tag-multi">${t('選', '选')} ${multiIdx + 1}</span>`);
    } else if (!isHand && !isFaceDown && inst.negated) {
      tags.push(`<span class="sim-card-tag sim-tag-negated">${t('無效', '无效')}</span>`);
    } else if (!isHand && !isFaceDown && optSum.hasHoptLock) {
      tags.push(`<span class="sim-card-tag sim-tag-used sim-tag-hopt-used">${t('卡名已用', '卡名已用')}</span>`);
    } else if (!isHand && !isFaceDown && optSum.hasSoptLock) {
      tags.push(`<span class="sim-card-tag sim-tag-used sim-tag-sopt-used">${t('單卡已用', '单卡已用')}</span>`);
    } else if (!isHand && !isFaceDown && inst.usedEffect) {
      tags.push(`<span class="sim-card-tag sim-tag-used">${t('已用', '已用')}</span>`);
    } else if (isHand && optSum.allZoneLocked) {
      tags.push(`<span class="sim-card-tag sim-tag-used sim-tag-hopt-used">${t('卡名已用', '卡名已用')}</span>`);
    }
    if (!isHand && inst.overlays && inst.overlays.length > 0) {
      tags.push(`<span class="sim-card-tag sim-tag-overlay">${t('素材', '素材')} ${inst.overlays.length}</span>`);
    }
    if (!isHand && !isFaceDown && inst.counters > 0) {
      tags.push(`<span class="sim-card-tag sim-tag-counter">C:${inst.counters}</span>`);
    }
    // 若場上表側怪獸有臨時調整等級或攻守，以不撐大卡片的底緣內嵌浮條顯示
    if (!isHand && ['emz', 'mmz'].includes(inst.zone) && inst.position !== 'facedown_def' && inst.customStats) {
      const eff = getEffectiveMonsterStats(inst);
      if (eff.modified) {
        const parts = [];
        if (!eff.isLink && inst.customStats.level !== null && inst.customStats.level !== undefined) {
          parts.push(`${eff.isXyz ? 'R' : 'LV'}${eff.level}`);
        }
        if ((inst.customStats.atk !== null && inst.customStats.atk !== undefined) || (!eff.isLink && inst.customStats.def !== null && inst.customStats.def !== undefined)) {
          parts.push(eff.isLink ? `${eff.atk}` : `${eff.atk}/${eff.def}`);
        }
        if (parts.length > 0) {
          tags.push(`<span class="sim-card-tag sim-tag-stats">${esc(parts.join(' '))}</span>`);
        }
      }
    }

    return `
      <div class="${classes.join(' ')}" data-inst-id="${inst.instanceId}" draggable="true" title="${esc(name)}">
        <div class="sim-card-inner">${faceHtml}</div>
        ${tags.join('')}
      </div>
    `;
  }

  function bindBoardInteractions(grid) {
    // 格子點擊事件
    grid.querySelectorAll('.sim-slot[data-zone]').forEach(slotEl => {
      const zone = slotEl.dataset.zone;
      const slot = slotEl.dataset.slot !== undefined ? Number(slotEl.dataset.slot) : null;

      slotEl.addEventListener('click', (e) => {
        // 若正在等待選格/選目標怪獸
        if (pendingAction) {
          if (isSlotTargetable(zone, slot)) {
            e.stopPropagation();
            executePendingTarget(zone, slot);
          }
          return;
        }

        // 牌堆點擊處理：點擊主牌組直接跳出非公開「主牌組操作」視窗；額外/墓地/除外開清單彈窗
        if (zone === 'deck') {
          e.stopPropagation();
          openExcavateModal(0);
          return;
        }
        if (['extra', 'gy', 'banished'].includes(zone)) {
          openZoneModal(zone);
          return;
        }

        // 若點擊到場上卡片，依目前是否為批次模式決定勾選或單選
        const cardEl = e.target.closest('.sim-card[data-inst-id]');
        if (cardEl) {
          e.stopPropagation();
          const cid = cardEl.dataset.instId;
          if (multiSelectMode) {
            const idx = multiSelectedIds.indexOf(cid);
            if (idx !== -1) multiSelectedIds.splice(idx, 1);
            else multiSelectedIds.push(cid);
            renderAll();
          } else {
            selectInstance(cid);
          }
          return;
        }

        // 點空白場地取消選取
        selectedInstId = null;
        renderAll();
      });

      // 桌機 Drag & Drop 放置處理
      slotEl.addEventListener('dragover', (e) => {
        if (!draggingInstId) return;
        e.preventDefault();
        slotEl.classList.add('sim-slot-dragover');
      });

      slotEl.addEventListener('dragleave', () => {
        slotEl.classList.remove('sim-slot-dragover');
      });

      slotEl.addEventListener('drop', (e) => {
        e.preventDefault();
        slotEl.classList.remove('sim-slot-dragover');
        const instId = draggingInstId || e.dataTransfer.getData('text/plain');
        draggingInstId = null;
        if (!instId || !simState.cards[instId]) return;
        handleDropOnZone(instId, zone, slot);
      });
    });

    // 場上卡片拖曳開始
    grid.querySelectorAll('.sim-card[data-inst-id]').forEach(cardEl => {
      cardEl.addEventListener('dragstart', (e) => {
        draggingInstId = cardEl.dataset.instId;
        e.dataTransfer.setData('text/plain', draggingInstId);
      });
      cardEl.addEventListener('dragend', () => {
        draggingInstId = null;
      });
    });
  }

  function handleDropOnZone(instId, destZone, slot) {
    const inst = simState.cards[instId];
    if (!inst) return;
    const flags = getCardTypeFlags(inst);

    if (destZone === 'gy') {
      commitMutation(s => moveCardInState(s, instId, 'gy'));
      return;
    }
    if (destZone === 'banished') {
      commitMutation(s => moveCardInState(s, instId, 'banished'));
      return;
    }
    if (destZone === 'deck') {
      commitMutation(s => moveCardInState(s, instId, 'deck', { deckPos: 'shuffle' }));
      return;
    }
    if (destZone === 'extra') {
      if (flags.isExtra) {
        commitMutation(s => moveCardInState(s, instId, 'extra'));
      } else if (flags.isPendulum) {
        commitMutation(s => moveCardInState(s, instId, 'extra', { extraFaceUp: true }));
      } else {
        toast(t('主牌組非靈擺卡片無法放入額外牌組', '主卡组非灵摆卡片无法放入额外卡组'));
      }
      return;
    }
    if (destZone === 'field') {
      if (inst.zone === 'field') return;
      commitMutation(s => moveCardInState(s, instId, 'field', { position: 'atk' }));
      return;
    }

    if (destZone === 'emz' || destZone === 'mmz') {
      if (inst.zone === destZone && inst.slotIndex === slot) return;
      const occupant = simState.zones[destZone][slot];
      if (occupant && occupant !== instId) {
        // 拖放到已有怪獸上 -> 疊放為超量素材
        commitMutation(s => attachAsOverlayInState(s, instId, occupant));
        return;
      }
      const fromField = ['emz', 'mmz'].includes(inst.zone);
      commitMutation(s => moveCardInState(s, instId, destZone, {
        slotIndex: slot,
        position: fromField ? inst.position : 'atk',
        countSummon: !fromField && flags.isMonster,
        actionLabel: fromField ? t('移格', '移格') : t('特召(攻)', '特召(攻)')
      }));
      return;
    }

    if (destZone === 'stz') {
      if (inst.zone === 'stz' && inst.slotIndex === slot) return;
      if (simState.zones.stz[slot] !== null && simState.zones.stz[slot] !== instId) {
        toast(t('該魔陷格已有卡片', '该魔陷格已有卡片'));
        return;
      }
      const fromStz = inst.zone === 'stz';
      commitMutation(s => moveCardInState(s, instId, 'stz', {
        slotIndex: slot,
        position: fromStz ? inst.position : 'atk',
        actionLabel: fromStz ? t('移格', '移格') : t('發動/放置', '发动/放置')
      }));
    }
  }

  function renderHand() {
    const titleEl = document.getElementById('simHandTitle');
    const listEl = document.getElementById('simHandList');
    if (!titleEl || !listEl) return;

    const handIds = simState.zones.hand;
    titleEl.innerHTML = `${t('手牌區', '手牌区')} <strong>${handIds.length}</strong> ${t('張', '张')}`;

    if (handIds.length === 0) {
      listEl.innerHTML = `<div class="sim-hand-empty">${t('目前沒有手牌，可點擊右下角「牌組」執行抽牌或檢索', '目前没有手牌，可点击右下角「卡组」执行抽牌或检索')}</div>`;
      return;
    }

    listEl.innerHTML = handIds.map(id => renderCardElementHtml(simState.cards[id], true)).join('');

    listEl.querySelectorAll('.sim-card[data-inst-id]').forEach(cardEl => {
      cardEl.addEventListener('click', (e) => {
        e.stopPropagation();
        pendingAction = null;
        selectInstance(cardEl.dataset.instId);
      });
      cardEl.addEventListener('dragstart', (e) => {
        draggingInstId = cardEl.dataset.instId;
        e.dataTransfer.setData('text/plain', draggingInstId);
      });
      cardEl.addEventListener('dragend', () => {
        draggingInstId = null;
      });
    });
  }

  function selectInstance(instId) {
    if (!simState || !simState.cards[instId]) return;
    selectedInstId = instId;
    if (activeSidebarTab !== 'detail' && window.innerWidth > 1080) {
      activeSidebarTab = 'detail';
    }
    renderAll();
  }

  // ================= 情境快捷動作條 =================
  function renderActionBar() {
    const bar = document.getElementById('simActionBar');
    if (!bar) return;

    // 場上批次選卡操作條
    if (multiSelectMode) {
      const cnt = multiSelectedIds.length;
      bar.classList.add('active');
      bar.innerHTML = `
        <span class="sim-action-card-name" style="cursor:default;text-decoration:none;">${t('批次已選', '批次已选')} ${cnt} ${t('張', '张')}</span>
        <button class="sim-btn sim-btn-sm sim-btn-danger" data-mact="gy" ${cnt === 0 ? 'disabled' : ''}>${t('批次送墓', '批次送墓')}</button>
        <button class="sim-btn sim-btn-sm" data-mact="ban" ${cnt === 0 ? 'disabled' : ''}>${t('批次除外', '批次除外')}</button>
        <button class="sim-btn sim-btn-sm" data-mact="ban_fd" ${cnt === 0 ? 'disabled' : ''}>${t('批次裡除', '批次里除')}</button>
        <button class="sim-btn sim-btn-sm sim-btn-accent" data-mact="overlay" ${cnt === 0 ? 'disabled' : ''}>${t('批次疊放到怪獸', '批次叠放到怪兽')}</button>
        <button class="sim-btn sim-btn-sm" data-mact="clear" ${cnt === 0 ? 'disabled' : ''}>${t('清除勾選', '清除勾选')}</button>
        <button class="sim-btn sim-btn-sm" data-mact="exit">${t('結束批次', '结束批次')}</button>
      `;
      bar.querySelectorAll('[data-mact]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const mact = btn.dataset.mact;
          if (mact === 'exit') {
            multiSelectMode = false;
            multiSelectedIds = [];
            pendingAction = null;
            renderAll();
            return;
          }
          if (mact === 'clear') {
            multiSelectedIds = [];
            pendingAction = null;
            renderAll();
            return;
          }
          const ids = multiSelectedIds.slice();
          if (ids.length === 0) return;
          if (mact === 'overlay') {
            const nonTokenIds = ids.filter(id => simState.cards[id] && !simState.cards[id].isToken);
            if (nonTokenIds.length === 0) {
              toast(t('衍生 Token 無法疊放為超量素材', '衍生 Token 无法叠放为超量素材'));
              return;
            }
            const hasHost = [...simState.zones.emz, ...simState.zones.mmz].some(
              id => id && !ids.includes(id) && simState.cards[id] && !simState.cards[id].isToken
            );
            if (!hasHost) {
              toast(t('場上沒有其他未被勾選的目標怪獸可疊放', '场上没有其他未被勾选的目标怪兽可叠放'));
              return;
            }
            pendingAction = {
              type: 'batch_overlay',
              instIds: nonTokenIds,
              promptMsg: `${t('請點擊場上目標怪獸，將已選', '请点击场上目标怪兽，将已选')} ${nonTokenIds.length} ${t('張卡全部疊放為素材', '张卡全部叠放为素材')}`
            };
            renderAll();
            return;
          }
          commitMutation(s => {
            ids.forEach(id => {
              if (!s.cards[id]) return;
              if (mact === 'gy') moveCardInState(s, id, 'gy', { actionLabel: t('批次送墓', '批次送墓') });
              else if (mact === 'ban') moveCardInState(s, id, 'banished', { position: 'atk', actionLabel: t('批次除外', '批次除外') });
              else if (mact === 'ban_fd') moveCardInState(s, id, 'banished', { position: 'facedown_banished', actionLabel: t('批次裡側除外', '批次里侧除外') });
            });
          });
          multiSelectMode = false;
          multiSelectedIds = [];
          renderAll();
        });
      });
      return;
    }

    if (!selectedInstId || !simState.cards[selectedInstId]) {
      bar.classList.remove('active');
      bar.innerHTML = '';
      return;
    }

    const inst = simState.cards[selectedInstId];
    if (!['hand', 'emz', 'mmz', 'stz', 'field'].includes(inst.zone)) {
      bar.classList.remove('active');
      bar.innerHTML = '';
      return;
    }
    const flags = getCardTypeFlags(inst);
    const name = getInstCardName(inst);
    const btns = [];

    const addBtn = (label, actionKey, style = '', disabled = false, titleTxt = '') => {
      btns.push(`<button class="sim-btn sim-btn-sm ${style} ${disabled ? 'sim-btn-opt-locked' : ''}" data-act="${actionKey}" ${disabled ? 'disabled' : ''} ${titleTxt ? `title="${esc(titleTxt)}"` : ''}>${label}</button>`);
    };

    const hasActEffect = cardHasActivatableEffect(inst);
    const optSum = getZoneEffectLockSummary(simState, inst);
    const stActLock = isCardActivationLocked(simState, inst);
    const effLockedSuffix = optSum.primaryScope === 'hopt' ? t(' (卡名已用)', ' (卡名已用)') : t(' (單卡已用)', ' (单卡已用)');

    if (inst.zone === 'hand') {
      if (flags.isMonster) {
        if (hasActEffect) {
          addBtn(
            optSum.allZoneLocked ? `${t('發動效果', '发动效果')}${effLockedSuffix}` : t('發動效果', '发动效果'),
            'act_effect',
            'sim-btn-primary',
            optSum.allZoneLocked,
            optSum.allZoneLocked ? optSum.reason : ''
          );
        }
        if (optSum.hasAnyLock) {
          addBtn(t('重置次數', '重置次数'), 'reset_opt');
        }
        if (flags.isRitual) {
          addBtn(t('儀式召喚', '仪式召唤'), 'summon_mat', 'sim-btn-primary');
        }
        addBtn(t('通常召喚', '通常召唤'), 'ns', hasActEffect ? 'sim-btn-accent' : 'sim-btn-primary');
        addBtn(t('特殊召喚', '特殊召唤'), 'ss_md', 'sim-btn-accent');
        addBtn(t('裡側守備', '里侧守备'), 'set_mon');
        addBtn(flags.isPendulum ? t('貼靈擺/魔陷', '贴灵摆/魔陷') : t('貼魔陷區', '贴魔陷区'), 'place_st', 'sim-btn-accent');
        if (flags.isPendulum) {
          addBtn(t('表側進額外', '表侧进额外'), 'to_extra_fu');
        }
        addBtn(t('疊放素材', '叠放素材'), 'overlay');
      } else if (flags.isField) {
        addBtn(
          stActLock.locked ? t('發動場地 (卡名已用)', '发动场地 (卡名已用)') : t('發動場地', '发动场地'),
          'act_field',
          'sim-btn-primary',
          stActLock.locked,
          stActLock.reason
        );
        if (optSum.hasAnyLock || stActLock.locked) {
          addBtn(t('重置次數', '重置次数'), 'reset_opt');
        }
        addBtn(t('覆蓋場地', '覆盖场地'), 'set_field');
      } else {
        addBtn(
          stActLock.locked ? t('發動 (卡名已用)', '发动 (卡名已用)') : t('發動', '发动'),
          'act_st',
          'sim-btn-primary',
          stActLock.locked,
          stActLock.reason
        );
        if (optSum.hasAnyLock || stActLock.locked) {
          addBtn(t('重置次數', '重置次数'), 'reset_opt');
        }
        addBtn(t('覆蓋', '覆盖'), 'set_st');
        addBtn(t('怪獸特召', '怪兽特召'), 'ss_md', 'sim-btn-accent');
      }
      addBtn(t('送墓', '送墓'), 'to_gy');
      addBtn(t('除外', '除外'), 'to_ban');
      addBtn(t('裡側除外', '里侧除外'), 'to_ban_fd');
      addBtn(t('回牌組頂', '回卡组顶'), 'to_deck_top');
      addBtn(t('回牌組底', '回卡组底'), 'to_deck_bottom');
      addBtn(t('洗回牌組', '洗回卡组'), 'to_deck_shuf');
    } else if (inst.zone === 'emz' || inst.zone === 'mmz') {
      if (inst.position !== 'facedown_def' && hasActEffect) {
        addBtn(
          optSum.allZoneLocked ? `${t('發動效果', '发动效果')}${effLockedSuffix}` : t('發動效果', '发动效果'),
          'act_effect',
          'sim-btn-primary',
          optSum.allZoneLocked,
          optSum.allZoneLocked ? optSum.reason : ''
        );
      }
      if (inst.position !== 'facedown_def' && optSum.hasAnyLock) {
        addBtn(t('重置次數', '重置次数'), 'reset_opt');
      }
      if (inst.position === 'atk') {
        addBtn(t('轉守備', '转守备'), 'pos_def');
        if (!inst.isToken) addBtn(t('覆蓋(裡守)', '覆盖(里守)'), 'pos_fd_def');
      } else if (inst.position === 'def') {
        addBtn(t('轉攻擊', '转攻击'), 'pos_atk');
        if (!inst.isToken) addBtn(t('覆蓋(裡守)', '覆盖(里守)'), 'pos_fd_def');
      } else {
        addBtn(t('翻開(攻)', '翻开(攻)'), 'pos_atk', 'sim-btn-primary');
        addBtn(t('翻開(守)', '翻开(守)'), 'pos_def');
      }
      if (inst.position !== 'facedown_def') {
        addBtn(inst.negated ? t('解除無效', '解除无效') : t('無效化', '无效化'), 'toggle_negated', inst.negated ? 'sim-btn-danger' : '');
        addBtn(t('調星/攻守', '调星/攻守'), 'edit_stats', inst.customStats ? 'sim-btn-accent' : '');
      }
      addBtn(inst.usedEffect ? t('取消已用', '取消已用') : t('標記已用', '标记已用'), 'toggle_used');
      if (!inst.isToken) addBtn(t('貼魔陷區', '贴魔陷区'), 'place_st');
      if (flags.isPendulum) {
        addBtn(t('表側進額外', '表侧进额外'), 'to_extra_fu', 'sim-btn-accent');
      }
      if (inst.overlays && inst.overlays.length > 0) {
        addBtn(`${t('素材管理', '素材管理')} (${inst.overlays.length})`, 'manage_overlays', 'sim-btn-accent');
      }
      if (!inst.isToken) addBtn(t('疊放到他卡', '叠放到他卡'), 'overlay');
      addBtn(t('計數+1', '计数+1'), 'cnt_plus');
      if (inst.counters > 0) addBtn(t('計數-1', '计数-1'), 'cnt_minus');
      addBtn(t('移格', '移格'), 'move_slot');
      addBtn(t('送墓', '送墓'), 'to_gy', 'sim-btn-danger');
      addBtn(t('除外', '除外'), 'to_ban');
      addBtn(t('裡側除外', '里侧除外'), 'to_ban_fd');
      addBtn(t('回手牌', '回手牌'), 'to_hand');
      if (!flags.isExtra && !inst.isToken) {
        addBtn(t('回牌組頂', '回卡组顶'), 'to_deck_top');
        addBtn(t('回牌組底', '回卡组底'), 'to_deck_bottom');
      }
      addBtn(flags.isExtra ? t('回額外', '回额外') : t('洗回牌組', '洗回卡组'), 'to_deck_shuf');
    } else if (inst.zone === 'stz' || inst.zone === 'field') {
      if (inst.position === 'facedown_st') {
        addBtn(
          stActLock.locked ? t('翻開發動 (卡名已用)', '翻开发动 (卡名已用)') : t('翻開發動', '翻开发动'),
          'pos_atk',
          'sim-btn-primary',
          stActLock.locked,
          stActLock.reason
        );
        if (optSum.hasAnyLock || stActLock.locked) {
          addBtn(t('重置次數', '重置次数'), 'reset_opt');
        }
      } else {
        if (hasActEffect) {
          addBtn(
            optSum.allZoneLocked ? `${t('發動效果', '发动效果')}${effLockedSuffix}` : t('發動效果', '发动效果'),
            'act_effect',
            'sim-btn-primary',
            optSum.allZoneLocked,
            optSum.allZoneLocked ? optSum.reason : ''
          );
        }
        if (optSum.hasAnyLock) {
          addBtn(t('重置次數', '重置次数'), 'reset_opt');
        }
        addBtn(t('蓋回裡側', '盖回里侧'), 'pos_fd_st');
        addBtn(inst.negated ? t('解除無效', '解除无效') : t('無效化', '无效化'), 'toggle_negated', inst.negated ? 'sim-btn-danger' : '');
      }
      addBtn(t('特殊召喚', '特殊召唤'), 'ss_md', 'sim-btn-accent');
      if (flags.isPendulum) {
        addBtn(t('表側進額外', '表侧进额外'), 'to_extra_fu', 'sim-btn-accent');
      }
      addBtn(inst.usedEffect ? t('取消已用', '取消已用') : t('標記已用', '标记已用'), 'toggle_used');
      addBtn(t('計數+1', '计数+1'), 'cnt_plus');
      if (inst.counters > 0) addBtn(t('計數-1', '计数-1'), 'cnt_minus');
      if (inst.zone === 'stz') addBtn(t('移格', '移格'), 'move_st_slot');
      addBtn(t('送墓', '送墓'), 'to_gy', 'sim-btn-danger');
      addBtn(t('除外', '除外'), 'to_ban');
      addBtn(t('裡側除外', '里侧除外'), 'to_ban_fd');
      addBtn(t('回手牌', '回手牌'), 'to_hand');
      if (!flags.isExtra && !inst.isToken) {
        addBtn(t('回牌組頂', '回卡组顶'), 'to_deck_top');
        addBtn(t('回牌組底', '回卡组底'), 'to_deck_bottom');
      }
      addBtn(flags.isExtra ? t('回額外', '回额外') : t('洗回牌組', '洗回卡组'), 'to_deck_shuf');
    }

    bar.classList.add('active');
    bar.innerHTML = `<button type="button" class="sim-action-card-name" id="simActionCardInfoBtn" title="${t('點擊查看完整卡片效果', '点击查看完整卡片效果')}">${esc(name)}</button>${btns.join('')}`;

    const infoBtn = document.getElementById('simActionCardInfoBtn');
    if (infoBtn) {
      infoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeSidebarTab = 'detail';
        renderSidebar();
        if (window.innerWidth <= 1080) {
          mobileSidebarOpen = true;
          document.getElementById('simSidebar').classList.add('mobile-open');
        }
      });
    }

    bar.querySelectorAll('button[data-act]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleCardAction(inst.instanceId, btn.dataset.act);
      });
    });
  }

  function requestPlacement(instId, targetZones, opts) {
    const trigOpts = opts && opts.triggerOpts ? opts.triggerOpts : {};
    // 若開啟自動選格模式，嘗試直接放入首個空格
    if (autoPlaceMode && !opts.forceManual) {
      for (const z of targetZones) {
        if (z === 'field') {
          commitMutation(s => moveCardInState(s, instId, 'field', opts), trigOpts);
          return;
        }
        const emptyIdx = simState.zones[z].findIndex(x => x === null);
        if (emptyIdx !== -1) {
          commitMutation(s => moveCardInState(s, instId, z, { ...opts, slotIndex: emptyIdx }), trigOpts);
          return;
        }
      }
      toast(t('目標區域已滿，請先騰出空格', '目标区域已满，请先腾出空格'));
      return;
    }

    // 手動指定格子模式
    pendingAction = {
      type: 'place',
      instId,
      targetZones,
      opts,
      triggerOpts: trigOpts,
      promptMsg: `${t('請點擊盤面高亮空格以放置', '请点击盘面高亮空格以放置')}：${getInstCardName(simState.cards[instId])}`
    };
    renderAll();
  }

  function requestSpecialSummonWithPrompt(instId, targetZones, opts = {}) {
    const inst = simState && simState.cards[instId];
    if (!inst) return;
    const flags = getCardTypeFlags(inst);
    const trigOpts = opts.triggerOpts || { summonKind: 'ss' };

    const proceedAfterSlot = (zone, slot) => {
      if (flags.isLink) {
        commitMutation(
          s => moveCardInState(s, instId, zone, { ...opts, slotIndex: slot, position: 'atk', countSummon: true, actionLabel: opts.actionLabel || t('特殊召喚(攻)', '特殊召唤(攻)') }),
          trigOpts
        );
        return;
      }
      openPickPosModal(instId, zone, slot, opts, trigOpts);
    };

    if (autoPlaceMode && !opts.forceManual) {
      for (const z of targetZones) {
        const emptyIdx = simState.zones[z].findIndex(x => x === null);
        if (emptyIdx !== -1) {
          proceedAfterSlot(z, emptyIdx);
          return;
        }
      }
      toast(t('目標怪獸區已滿，請先騰出空格', '目标怪兽区已满，请先腾出空格'));
      return;
    }

    const hasAnyEmpty = targetZones.some(z => simState.zones[z].some(x => x === null));
    if (!hasAnyEmpty) {
      toast(t('目標怪獸區已滿，請先騰出空格', '目标怪兽区已满，请先腾出空格'));
      return;
    }

    pendingAction = {
      type: 'ss_pick_slot',
      instId,
      targetZones,
      opts,
      triggerOpts: trigOpts,
      promptMsg: `${t('請點擊盤面高亮怪獸格以選擇登場位置', '请点击盘面高亮怪兽格以选择登场位置')}：${getInstCardName(inst)}`
    };
    renderAll();
  }

  function executePendingTarget(zone, slot) {
    if (!pendingAction) return;
    const act = pendingAction;
    if (act.type === 'place') {
      commitMutation(s => moveCardInState(s, act.instId, zone, { ...act.opts, slotIndex: slot }), act.triggerOpts || {});
    } else if (act.type === 'ss_pick_slot') {
      pendingAction = null;
      const inst = simState.cards[act.instId];
      const flags = getCardTypeFlags(inst);
      if (flags.isLink) {
        commitMutation(
          s => moveCardInState(s, act.instId, zone, { ...act.opts, slotIndex: slot, position: 'atk', countSummon: true, actionLabel: (act.opts && act.opts.actionLabel) || t('特殊召喚(攻)', '特殊召唤(攻)') }),
          act.triggerOpts || { summonKind: 'ss' }
        );
      } else {
        openPickPosModal(act.instId, zone, slot, act.opts || {}, act.triggerOpts || { summonKind: 'ss' });
        renderAll();
      }
    } else if (act.type === 'overlay') {
      const hostId = simState.zones[zone][slot];
      if (hostId) {
        commitMutation(s => attachAsOverlayInState(s, act.instId, hostId));
      }
    } else if (act.type === 'batch_overlay') {
      const hostId = simState.zones[zone][slot];
      if (hostId) {
        const ids = act.instIds.filter(id => id !== hostId);
        commitMutation(s => {
          ids.forEach(id => {
            if (s.cards[id]) attachAsOverlayInState(s, id, hostId);
          });
        });
        multiSelectMode = false;
        multiSelectedIds = [];
        renderAll();
      }
    } else if (act.type === 'token') {
      commitMutation(s => spawnTokenInState(s, act.tokenPayload, zone, slot));
    }
  }

  function handleCardAction(instId, act) {
    const inst = simState.cards[instId];
    if (!inst) return;
    const flags = getCardTypeFlags(inst);
    const name = getInstCardName(inst);

    switch (act) {
      case 'act_effect': {
        const lockSum = getZoneEffectLockSummary(simState, inst);
        if (lockSum.allZoneLocked) {
          toast(lockSum.reason || t('此卡目前可發動的效果皆已達次數上限', '此卡目前可发动的效果皆已达次数上限'));
          return;
        }
        openEffectGuideModal(instId);
        break;
      }
      case 'reset_opt':
        commitMutation(s => resetCardOptInState(s, instId), { silentTriggers: true });
        toast(t(`已重置「${name}」的效果次數限制`, `已重置「${name}」的效果次数限制`));
        break;
      case 'summon_mat':
        openSummonMaterialModal(instId);
        break;
      case 'ns':
        requestPlacement(instId, ['mmz'], {
          position: 'atk',
          isNormalSummon: true,
          countSummon: true,
          actionLabel: t('通常召喚', '通常召唤'),
          triggerOpts: { summonKind: 'ns' }
        });
        break;
      case 'ss_md': {
        const zOrder = flags.isExtra ? (flags.isLink ? ['emz', 'mmz'] : ['mmz', 'emz']) : ['mmz'];
        requestSpecialSummonWithPrompt(instId, zOrder, {
          countSummon: true,
          actionLabel: t('特殊召喚', '特殊召唤'),
          triggerOpts: { summonKind: 'ss' }
        });
        break;
      }
      case 'ss_atk':
        requestPlacement(instId, ['mmz', 'emz'], {
          position: 'atk',
          countSummon: true,
          actionLabel: t('特召(攻)', '特召(攻)'),
          triggerOpts: { summonKind: 'ss' }
        });
        break;
      case 'ss_def':
        requestPlacement(instId, ['mmz', 'emz'], {
          position: 'def',
          countSummon: true,
          actionLabel: t('特召(守)', '特召(守)'),
          triggerOpts: { summonKind: 'ss' }
        });
        break;
      case 'set_mon':
        requestPlacement(instId, ['mmz'], {
          position: 'facedown_def',
          isNormalSummon: true,
          actionLabel: t('裡側守備覆蓋', '里侧守备覆盖'),
          triggerOpts: { silentTriggers: true }
        });
        break;
      case 'act_field': {
        const fLock = isCardActivationLocked(simState, inst);
        if (fLock.locked) {
          toast(fLock.reason);
          return;
        }
        commitMutation(
          s => {
            markCardActivationOptInState(s, instId);
            return moveCardInState(s, instId, 'field', { position: 'atk', actionLabel: t('發動場地', '发动场地') });
          },
          { activatedStInstId: instId }
        );
        break;
      }
      case 'set_field':
        commitMutation(
          s => moveCardInState(s, instId, 'field', { position: 'facedown_st', actionLabel: t('覆蓋場地', '覆盖场地') }),
          { silentTriggers: true }
        );
        break;
      case 'act_st': {
        if (inst.zone === 'hand') {
          const stLock = isCardActivationLocked(simState, inst);
          if (stLock.locked) {
            toast(stLock.reason);
            return;
          }
        }
        requestPlacement(instId, ['stz'], {
          position: 'atk',
          isCardActivation: inst.zone === 'hand',
          actionLabel: t('發動', '发动'),
          triggerOpts: { activatedStInstId: instId }
        });
        break;
      }
      case 'place_st':
        requestPlacement(instId, ['stz'], { position: 'atk', actionLabel: t('貼入魔陷區', '贴入魔陷区') });
        break;
      case 'set_st':
        requestPlacement(instId, ['stz'], {
          position: 'facedown_st',
          actionLabel: t('覆蓋', '覆盖'),
          triggerOpts: { silentTriggers: true }
        });
        break;
      case 'move_slot':
        requestPlacement(instId, ['mmz', 'emz'], {
          position: inst.position,
          forceManual: true,
          actionLabel: t('移格', '移格')
        });
        break;
      case 'move_st_slot':
        requestPlacement(instId, ['stz'], {
          position: inst.position,
          forceManual: true,
          actionLabel: t('移格', '移格')
        });
        break;
      case 'overlay': {
        const hasHost = [...simState.zones.emz, ...simState.zones.mmz].some(id => id && id !== instId);
        if (!hasHost) {
          toast(t('場上目前沒有其他可疊放的怪獸', '场上目前没有其他可叠放的怪兽'));
          return;
        }
        pendingAction = {
          type: 'overlay',
          instId,
          promptMsg: `${t('請點擊場上要疊放成為其素材的目標怪獸', '请点击场上要叠放成为其素材的目标怪兽')}（${name}）`
        };
        renderAll();
        break;
      }
      case 'manage_overlays':
        openOverlaysModal(instId);
        break;
      case 'edit_stats':
        openStatsModal(instId);
        break;
      case 'pos_atk': {
        const wasFdSt = (inst.zone === 'stz' || inst.zone === 'field') && inst.position === 'facedown_st';
        if (wasFdSt) {
          const stLock = isCardActivationLocked(simState, inst);
          if (stLock.locked) {
            toast(stLock.reason);
            return;
          }
        }
        commitMutation(s => {
          s.cards[instId].position = 'atk';
          if (wasFdSt) markCardActivationOptInState(s, instId);
          pushLog(s, `[${wasFdSt ? t('翻開發動', '翻开发动') : t('表側攻擊', '表侧攻击')}] ${name}`);
        }, wasFdSt ? { activatedStInstId: instId } : {});
        break;
      }
      case 'pos_def':
        commitMutation(s => {
          s.cards[instId].position = 'def';
          pushLog(s, `[${t('表側守備', '表侧守备')}] ${name}`);
        });
        break;
      case 'pos_fd_def':
        commitMutation(s => {
          const c = s.cards[instId];
          c.position = 'facedown_def';
          c.negated = false;
          c.counters = 0;
          c.customStats = null;
          c.usedEffect = false;
          c.usedClauses = [];
          c.faceUpUsedClauses = [];
          pushLog(s, `[${t('蓋為裡側守備', '盖为里侧守备')}] ${name}`);
        }, { silentTriggers: true });
        break;
      case 'pos_fd_st':
        commitMutation(s => {
          const c = s.cards[instId];
          c.position = 'facedown_st';
          c.negated = false;
          c.counters = 0;
          c.customStats = null;
          c.usedEffect = false;
          c.usedClauses = [];
          c.faceUpUsedClauses = [];
          pushLog(s, `[${t('蓋為裡側', '盖为里侧')}] ${name}`);
        }, { silentTriggers: true });
        break;
      case 'toggle_used':
        commitMutation(s => {
          s.cards[instId].usedEffect = !s.cards[instId].usedEffect;
          if (!s.cards[instId].usedEffect) {
            s.cards[instId].usedClauses = [];
            s.cards[instId].faceUpUsedClauses = [];
          }
          pushLog(s, `[${s.cards[instId].usedEffect ? t('已發動效果', '已发动效果') : t('重置效果標記', '重置效果标记')}] ${name}`);
        }, { silentTriggers: true });
        break;
      case 'toggle_negated':
        commitMutation(s => {
          s.cards[instId].negated = !s.cards[instId].negated;
          pushLog(s, `[${s.cards[instId].negated ? t('效果無效化', '效果无效化') : t('解除無效化', '解除无效化')}] ${name}`, s.cards[instId].negated ? 'interrupt' : 'action');
        });
        break;
      case 'to_extra_fu':
        commitMutation(s => moveCardInState(s, instId, 'extra', { extraFaceUp: true }));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'cnt_plus':
        commitMutation(s => {
          s.cards[instId].counters = (s.cards[instId].counters || 0) + 1;
          pushLog(s, `[${t('計數器', '计数器')} +1] ${name} (${s.cards[instId].counters})`);
        });
        break;
      case 'cnt_minus':
        commitMutation(s => {
          s.cards[instId].counters = Math.max(0, (s.cards[instId].counters || 0) - 1);
          pushLog(s, `[${t('計數器', '计数器')} -1] ${name} (${s.cards[instId].counters})`);
        });
        break;
      case 'to_gy':
        commitMutation(s => moveCardInState(s, instId, 'gy'));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'to_ban':
        commitMutation(s => moveCardInState(s, instId, 'banished', { position: 'atk' }));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'to_ban_fd':
        commitMutation(s => moveCardInState(s, instId, 'banished', { position: 'facedown_banished' }));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'to_hand':
        commitMutation(s => moveCardInState(s, instId, 'hand'));
        break;
      case 'to_deck_top':
        commitMutation(s => moveCardInState(s, instId, 'deck', { deckPos: 'top' }));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'to_deck_bottom':
        commitMutation(s => moveCardInState(s, instId, 'deck', { deckPos: 'bottom' }));
        selectedInstId = null;
        renderActionBar();
        break;
      case 'to_deck_shuf':
        commitMutation(s => moveCardInState(s, instId, 'deck', { deckPos: 'shuffle' }));
        selectedInstId = null;
        renderActionBar();
        break;
    }
  }

  // ================= 右側側欄渲染 (詳情 / 紀錄 / 干擾) =================
  function renderSidebar() {
    document.querySelectorAll('.sim-sidebar-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === activeSidebarTab);
    });
    document.getElementById('simPanelDetail').classList.toggle('active', activeSidebarTab === 'detail');
    document.getElementById('simPanelLog').classList.toggle('active', activeSidebarTab === 'log');
    document.getElementById('simPanelInterrupt').classList.toggle('active', activeSidebarTab === 'interrupt');

    renderDetailPanel();
    renderLogPanel();
    renderInterruptPanel();
  }

  function renderDetailPanel() {
    const panel = document.getElementById('simPanelDetail');
    if (!panel) return;
    const inst = selectedInstId ? simState.cards[selectedInstId] : null;
    if (!inst) {
      panel.innerHTML = `<div class="sim-detail-empty">${t('點擊手牌或場上任一張卡片，即可在此檢視完整中譯效果與數值，並於盤面下方執行快捷操作。', '点击手牌或场上任一张卡片，即可在此检视完整中译效果与数值，并于盘面下方执行快捷操作。')}</div>`;
      return;
    }

    if (inst.isToken && inst.tokenData) {
      const td = inst.tokenData;
      const eff = getEffectiveMonsterStats(inst);
      const lvMod = eff.level !== eff.baseLevel;
      const atkMod = eff.atk !== eff.baseAtk || eff.def !== eff.baseDef;
      panel.innerHTML = `
        <div class="sim-detail-name">${esc(td.name)}</div>
        <div class="sim-detail-stats">
          <span class="sim-stat-chip">TOKEN</span>
          <span class="sim-stat-chip ${lvMod ? 'is-modified' : ''}">LV ${esc(eff.level)}</span>
          <span class="sim-stat-chip">${esc(td.attr)} / ${esc(td.race)}</span>
          <span class="sim-stat-chip ${atkMod ? 'is-modified' : ''}">ATK ${esc(eff.atk)} / DEF ${esc(eff.def)}</span>
        </div>
        <div class="sim-detail-desc-box">${t('由玩家生成的衍生物怪獸，離場時會自動消滅不進入墓地。', '由玩家生成的衍生物怪兽，离场时会自动消灭不进入墓地。')}</div>
      `;
      return;
    }

    const app = getApp();
    const card = getCardMeta(inst.cardId);
    if (!card) {
      panel.innerHTML = `<div class="sim-detail-empty">${t('無法取得此卡片詳細資料', '无法取得此卡片详细资料')}</div>`;
      return;
    }

    const langObj = isTw() ? card.zh_tw : card.zh_cn;
    const attrBadge = app.getAttributeBadge ? app.getAttributeBadge(card.data.attribute, app.state.currentLang) : null;
    const raceName = app.getRaceName ? app.getRaceName(card.data.race, app.state.currentLang) : '';
    const atkStr = app.formatCardAtk ? app.formatCardAtk(card) : card.data.atk;
    const defStr = app.formatCardDef ? app.formatCardDef(card) : card.data.def;

    const chips = [];
    if (attrBadge) chips.push(`<span class="sim-stat-chip">${esc(attrBadge.name)}</span>`);
    if (raceName) chips.push(`<span class="sim-stat-chip">${esc(raceName)}</span>`);
    if (card.data.type & 0x1) {
      const eff = getEffectiveMonsterStats(inst);
      const hasCustomLv = Boolean(inst.customStats && inst.customStats.level !== null && inst.customStats.level !== undefined);
      const hasCustomAtk = Boolean(inst.customStats && inst.customStats.atk !== null && inst.customStats.atk !== undefined);
      const hasCustomDef = Boolean(inst.customStats && inst.customStats.def !== null && inst.customStats.def !== undefined);
      const dispAtk = hasCustomAtk ? String(eff.atk) : atkStr;
      const dispDef = hasCustomDef ? String(eff.def) : defStr;

      if (card.data.isLink) {
        chips.push(`<span class="sim-stat-chip">LINK-${card.data.level}</span>`);
      } else if (card.data.type & 0x800000) {
        chips.push(`<span class="sim-stat-chip ${hasCustomLv ? 'is-modified' : ''}">RANK ${eff.level}</span>`);
      } else {
        chips.push(`<span class="sim-stat-chip ${hasCustomLv ? 'is-modified' : ''}">LV ${eff.level}</span>`);
      }
      if (card.data.type & 0x1000000) {
        chips.push(`<span class="sim-stat-chip">P ${card.data.scale}</span>`);
      }
      chips.push(`<span class="sim-stat-chip ${(hasCustomAtk || hasCustomDef) ? 'is-modified' : ''}">ATK ${esc(dispAtk)}${card.data.isLink ? '' : ` / DEF ${esc(dispDef)}`}</span>`);
    }

    const buildOptOverviewHtml = (sec) => {
      const p = parseCardClauses(inst, sec);
      if (!p.clauses.length && !p.cardActivationHopt && !p.cardActivationDopt) return '';
      const pills = [];
      if (sec === 'monster' && (p.cardActivationHopt || p.cardActivationDopt)) {
        const actLocked = isCardActivationLocked(simState, inst).locked;
        const lbl = p.cardActivationDopt ? t('卡發動：決鬥1張', '卡发动：决斗1张') : t('卡發動：卡名1回1張', '卡发动：卡名1回1张');
        pills.push(`<span class="sim-opt-chip opt-hopt ${actLocked ? 'is-locked' : ''}">${esc(lbl)}${actLocked ? ` · ${t('已鎖定', '已锁定')}` : ''}</span>`);
      }
      p.clauses.forEach((cl, idx) => {
        const st = getClauseOptStatus(simState, inst, p, idx);
        pills.push(`<span class="sim-opt-chip ${st.badge.cls} ${st.isLocked ? 'is-locked' : ''}">${esc(cl.symbol)} ${esc(st.badge.short)}${st.isLocked ? ` · ${t('已鎖定', '已锁定')}` : ''}</span>`);
      });
      return pills.length > 0 ? `<div class="sim-detail-opt-row">${pills.join('')}</div>` : '';
    };

    const pdescBlock = langObj.pdesc
      ? `<div class="sim-detail-desc-box"><div class="sim-detail-section-label">${t('靈擺效果', '灵摆效果')}</div>${buildOptOverviewHtml('pendulum')}<div class="sim-detail-desc-text">${esc(langObj.pdesc.trim())}</div></div>`
      : '';

    panel.innerHTML = `
      <div class="sim-detail-top">
        <img class="sim-detail-thumb" id="simDetailImg" src="${getCardPrimaryImg(card.id, 'full')}" data-img-tier="full" alt="${esc(langObj.name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(card.id)})">
        <div class="sim-detail-meta">
          <div class="sim-detail-name">${esc(langObj.name)}</div>
          <div class="sim-detail-sub">${esc(langObj.typesStr || '')}</div>
          <div class="sim-detail-stats">${chips.join('')}</div>
        </div>
      </div>
      ${pdescBlock}
      <div class="sim-detail-desc-box">
        <div class="sim-detail-section-label">${t('卡片效果', '卡片效果')}</div>
        ${buildOptOverviewHtml('monster')}
        <div class="sim-detail-desc-text">${esc((langObj.desc || t('無效果文字', '无效果文字')).trim())}</div>
      </div>
    `;

    const imgEl = document.getElementById('simDetailImg');
    if (imgEl && window.openCardDetailModal) {
      imgEl.addEventListener('click', () => window.openCardDetailModal(card));
    }
  }

  function renderLogPanel() {
    const panel = document.getElementById('simPanelLog');
    if (!panel) return;

    const logsHtml = simState.logs.length === 0
      ? `<div class="sim-detail-empty">${t('尚無操作步驟紀錄', '尚无操作步骤纪录')}</div>`
      : simState.logs.slice().reverse().map(item => `
          <div class="sim-log-item ${item.kind === 'interrupt' ? 'log-interrupt' : (item.kind === 'system' ? 'log-system' : '')}">
            <span class="sim-log-step">${String(item.step).padStart(2, '0')}.</span>${esc(item.text)}
          </div>
        `).join('');

    panel.innerHTML = `
      <div class="sim-log-toolbar">
        <button class="sim-btn sim-btn-sm sim-btn-accent" id="simBtnCopyLog">${t('複製文字路線', '复制文字路线')}</button>
        <button class="sim-btn sim-btn-sm" id="simBtnExportJson">${t('匯出 JSON', '导出 JSON')}</button>
      </div>
      <div class="sim-detail-section-label">${t('展開步驟紀錄', '展开步骤纪录')} (${simState.logs.length})</div>
      <div class="sim-log-list">${logsHtml}</div>
    `;

    document.getElementById('simBtnCopyLog').addEventListener('click', () => {
      const text = [
        `=== ${simState.deckName} ${t('演牌紀錄', '演牌纪录')} ===`,
        ...simState.logs.map(l => `${String(l.step).padStart(2, '0')}. ${l.text}`)
      ].join('\n');
      const fallbackCopy = () => {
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
          toast(ok ? t('已複製 Combo 步驟文字', '已复制 Combo 步骤文字') : t('瀏覽器不支援自動複製', '浏览器不支持自动复制'));
        } catch (e) {
          toast(t('瀏覽器不支援自動複製', '浏览器不支持自动复制'));
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        navigator.clipboard.writeText(text)
          .then(() => toast(t('已複製 Combo 步驟文字', '已复制 Combo 步骤文字')))
          .catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    });

    document.getElementById('simBtnExportJson').addEventListener('click', () => {
      const payload = JSON.stringify({
        deckName: simState.deckName,
        exportedAt: new Date().toISOString(),
        logs: simState.logs,
        finalState: simState
      }, null, 2);
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeDeckName = String(simState.deckName || 'deck').trim().replace(/[\\/:*?"<>|]/g, '_') || 'deck';
      a.download = `${safeDeckName}_combo_log.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast(t('已下載路線 JSON 檔案', '已下载路线 JSON 文件'));
    });
  }

  function renderInterruptPanel() {
    const panel = document.getElementById('simPanelInterrupt');
    if (!panel) return;

    const btnsHtml = HANDTRAP_LIST.map((ht, idx) => `
      <button class="sim-interrupt-btn" data-ht-idx="${idx}" title="${esc(t(ht.desc, ht.descCn))}">${esc(t(ht.name, ht.nameCn))}</button>
    `).join('');

    panel.innerHTML = `
      <div class="sim-hint-card">
        ${t('在演牌過程中點擊下方手坑，將於步驟紀錄標記「在此時點遭到對手干擾」，搭配上方「撤回 / 重做」可輕鬆練習吃坑後的妥協展開路線。', '在演牌过程中点击下方手坑，将于步骤纪录标记「在此时点遭到对手干扰」，搭配上方「撤回 / 重做」可轻松练习吃坑后的妥协展开路线。')}
      </div>
      <div class="sim-detail-section-label">${t('常見手坑時點標記', '常见手坑时点标记')}</div>
      <div class="sim-interrupt-grid">${btnsHtml}</div>
      <div class="sim-detail-section-label" style="margin-top:0.4rem;">${t('隕石實戰清場模擬', '陨石实战清场模拟')}</div>
      <button class="sim-btn sim-btn-danger" id="simBtnNibiruClear" style="width:100%;height:38px;">
        ${t('原始生命態 尼比魯 (解放全場表側怪獸 + 生成衍生物)', '原始生命态 尼比鲁 (解放全场表侧怪兽 + 生成衍生物)')}
      </button>
    `;

    panel.querySelectorAll('[data-ht-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ht = HANDTRAP_LIST[Number(btn.dataset.htIdx)];
        const htLabel = t(ht.name, ht.nameCn);
        const isFieldNegator = Boolean(ht.isFieldNegator);
        const selInst = selectedInstId && simState.cards[selectedInstId] ? simState.cards[selectedInstId] : null;
        const canNegateTarget = isFieldNegator && selInst &&
          ['emz', 'mmz', 'stz', 'field'].includes(selInst.zone) &&
          selInst.position !== 'facedown_def' && selInst.position !== 'facedown_st';
        const targetName = selInst ? ` -> ${getInstCardName(selInst)}` : '';

        commitMutation(s => {
          if (canNegateTarget && s.cards[selectedInstId]) {
            s.cards[selectedInstId].negated = true;
          }
          const suffix = canNegateTarget ? ` (${t('已無效化', '已无效化')})` : '';
          pushLog(s, `[${t('對手干擾', '对手干扰')}] ${htLabel}${targetName}${suffix}`, 'interrupt');
        });
        toast(`${t('已記錄干擾', '已记录干扰')}：${htLabel}`);
      });
    });

    document.getElementById('simBtnNibiruClear').addEventListener('click', executeNibiruClear);
  }

  function executeNibiruClear() {
    commitMutation(s => {
      let totalAtk = 0;
      let totalDef = 0;
      let tributedCount = 0;

      const clearSlot = (zone, idx) => {
        const id = s.zones[zone][idx];
        if (!id) return;
        const inst = s.cards[id];
        if (!inst || inst.position === 'facedown_def') return;

        const eff = getEffectiveMonsterStats(inst);
        totalAtk += Math.max(0, Number(eff.atk) || 0);
        if (!eff.isLink) totalDef += Math.max(0, Number(eff.def) || 0);
        tributedCount += 1;
        moveCardInState(s, id, 'gy', { actionLabel: t('尼比魯解放', '尼比鲁解放') });
      };

      clearSlot('emz', 0);
      clearSlot('emz', 1);
      for (let i = 0; i < 5; i++) clearSlot('mmz', i);

      if (tributedCount === 0) {
        toast(t('我方場上沒有表側怪獸可被解放', '我方场上没有表侧怪兽可被解放'));
        return false;
      }

      const emptyMmz = s.zones.mmz.findIndex(x => x === null);
      if (emptyMmz !== -1) {
        spawnTokenInState(s, {
          name: t('原始生命態衍生物', '原始生命态衍生物'),
          atk: totalAtk,
          def: totalDef,
          level: 11,
          attr: t('光', '光'),
          race: t('岩石', '岩石'),
          position: 'def'
        }, 'mmz', emptyMmz, false);
      }

      pushLog(
        s,
        `[${t('對手干擾', '对手干扰')}] ${t('原始生命態 尼比魯 解放', '原始生命态 尼比鲁 解放')} ${tributedCount} ${t('隻怪獸，生成衍生物', '只怪兽，生成衍生物')} (ATK ${totalAtk} / DEF ${totalDef})`,
        'interrupt'
      );
      return true;
    });
  }

  // ================= 子彈窗系統 (牌組/額外/墓地/除外、自訂起手、翻牌頂、超量素材、Token) =================
  function bindImeSafeSearchInput(inputEl, onCommit) {
    if (!inputEl) return;
    let composing = false;
    inputEl.addEventListener('compositionstart', () => {
      composing = true;
    });
    inputEl.addEventListener('compositionend', (e) => {
      composing = false;
      onCommit(e.target.value, e.target.selectionStart, e.target.selectionEnd);
    });
    inputEl.addEventListener('input', (e) => {
      if (composing || e.isComposing) return;
      onCommit(e.target.value, e.target.selectionStart, e.target.selectionEnd);
    });
  }

  function restoreSearchInputFocus(inputId, selStart, selEnd) {
    const nextInput = document.getElementById(inputId);
    if (!nextInput) return;
    nextInput.focus();
    const len = nextInput.value.length;
    const s = (typeof selStart === 'number') ? Math.min(selStart, len) : len;
    const e = (typeof selEnd === 'number') ? Math.min(selEnd, len) : s;
    try {
      nextInput.setSelectionRange(s, e);
    } catch (_) {}
  }

  function openModal(modalObj) {
    activeModal = modalObj;
    const backdrop = document.getElementById('simModalBackdrop');
    backdrop.classList.add('active');
    renderModalContent();
  }

  function closeModal() {
    activeModal = null;
    effectGuideState = null;
    summonMatState = null;
    pickPosState = null;
    triggerQueue = [];
    zoneBatchPicked.clear();
    const backdrop = document.getElementById('simModalBackdrop');
    if (backdrop) backdrop.classList.remove('active');
  }

  function openZoneModal(zone) {
    zoneSearchQuery = '';
    zoneTypeFilter = 'all';
    zoneBatchPicked.clear();
    openModal({ type: 'zone', zone });
  }

  function openCustomHandModal() {
    customHandPicked = [];
    zoneSearchQuery = '';
    openModal({ type: 'customHand' });
  }

  function openExcavateModal(initialRevealCount = 0) {
    if (!simState) return;
    const deckLen = simState.zones.deck.length;
    if (initialRevealCount > 0 && deckLen > 0) {
      const count = Math.min(initialRevealCount, deckLen);
      excavateCards = simState.zones.deck.slice(-count).reverse();
    } else {
      excavateCards = [];
    }
    openModal({ type: 'excavate' });
  }

  function openOverlaysModal(hostId) {
    openModal({ type: 'overlays', hostId });
  }

  function openTokenModal() {
    openModal({ type: 'token' });
  }

  function openLpModal() {
    openModal({ type: 'lp' });
  }

  function openStatsModal(instId) {
    if (!simState || !simState.cards[instId]) return;
    openModal({ type: 'stats', instId });
  }

  function renderModalContent() {
    const box = document.getElementById('simModalBox');
    if (!box || !activeModal) return;
    box.className = 'sim-modal';

    if (activeModal.type === 'zone') renderZoneModal(box, activeModal.zone);
    else if (activeModal.type === 'customHand') renderCustomHandModal(box);
    else if (activeModal.type === 'excavate') renderExcavateModal(box);
    else if (activeModal.type === 'overlays') renderOverlaysModal(box, activeModal.hostId);
    else if (activeModal.type === 'token') renderTokenModal(box);
    else if (activeModal.type === 'lp') renderLpModal(box);
    else if (activeModal.type === 'stats') renderStatsModal(box, activeModal.instId);
    else if (activeModal.type === 'summonMat') renderSummonMaterialModal(box);
    else if (activeModal.type === 'effectGuide') renderEffectGuideModal(box);
    else if (activeModal.type === 'pickPos') renderPickPosModal(box);
  }

  // 1. 牌組 / 額外 / 墓地 / 除外檢視彈窗
  function renderZoneModal(box, zone) {
    const rawList = simState.zones[zone] || [];
    const rawSet = new Set(rawList);
    Array.from(zoneBatchPicked).forEach(pid => {
      if (!rawSet.has(pid)) zoneBatchPicked.delete(pid);
    });
    // 墓地與除外以最新進入者優先顯示；主牌組檢索按卡種+卡密排序，避免洩漏真實牌頂順序
    let orderedIds;
    if (zone === 'gy' || zone === 'banished') {
      orderedIds = rawList.slice().reverse();
    } else if (zone === 'deck') {
      orderedIds = rawList.slice().sort((a, b) => {
        const ca = simState.cards[a];
        const cb = simState.cards[b];
        const fa = getCardTypeFlags(ca);
        const fb = getCardTypeFlags(cb);
        const rankA = fa.isMonster ? 0 : (fa.isSpell ? 1 : 2);
        const rankB = fb.isMonster ? 0 : (fb.isSpell ? 1 : 2);
        if (rankA !== rankB) return rankA - rankB;
        return (ca.cardId || 0) - (cb.cardId || 0);
      });
    } else {
      orderedIds = rawList.slice();
    }

    const filtered = orderedIds.filter(id => {
      const inst = simState.cards[id];
      if (!inst) return false;
      const name = getInstCardName(inst).toLowerCase();
      if (zoneSearchQuery && !name.includes(zoneSearchQuery.toLowerCase())) return false;
      if (zone === 'extra') {
        if (zoneTypeFilter === 'extra_fd' && inst.extraFaceUp) return false;
        if (zoneTypeFilter === 'extra_fu' && !inst.extraFaceUp) return false;
      } else if (zoneTypeFilter !== 'all') {
        const flags = getCardTypeFlags(inst);
        if (zoneTypeFilter === 'monster' && !flags.isMonster) return false;
        if (zoneTypeFilter === 'spell' && !flags.isSpell) return false;
        if (zoneTypeFilter === 'trap' && !flags.isTrap) return false;
      }
      return true;
    });

    const titleMap = {
      deck: t('主牌組檢索', '主卡组检索'),
      extra: t('額外牌組', '额外卡组'),
      gy: t('墓地清單', '墓地清单'),
      banished: t('除外區清單', '除外区清单')
    };

    const extraFdCount = zone === 'extra' ? rawList.filter(id => simState.cards[id] && !simState.cards[id].extraFaceUp).length : 0;
    const extraFuCount = zone === 'extra' ? rawList.filter(id => simState.cards[id] && simState.cards[id].extraFaceUp).length : 0;

    const batchBar = (zone === 'deck' || zone === 'gy' || zone === 'extra') ? `
      <div style="display:flex;align-items:center;gap:0.4rem;margin-right:auto;flex-wrap:wrap;">
        <span style="font-size:0.78rem;color:#94a3b8;">${t('已勾選', '已勾选')} ${zoneBatchPicked.size} ${t('張', '张')}</span>
        ${zoneBatchPicked.size > 0 ? `
          ${zone !== 'extra' ? `<button class="sim-btn sim-btn-sm sim-btn-primary" id="simBatchToHand">${t('批次加手', '批次加手')}</button>` : ''}
          ${zone !== 'gy' ? `<button class="sim-btn sim-btn-sm" id="simBatchToGy">${t('批次送墓', '批次送墓')}</button>` : ''}
          <button class="sim-btn sim-btn-sm" id="simBatchToBan">${t('批次除外', '批次除外')}</button>
          <button class="sim-btn sim-btn-sm sim-btn-danger" id="simBatchToBanFd">${t('批次裡除', '批次里除')}</button>
        ` : ''}
      </div>
    ` : '';

    const tilesHtml = filtered.length === 0
      ? `<div class="sim-detail-empty">${t('此區域沒有符合條件的卡片', '此区域没有符合条件的卡片')}</div>`
      : filtered.map(id => {
          const inst = simState.cards[id];
          const name = getInstCardName(inst);
          const flags = getCardTypeFlags(inst);
          const isPicked = zoneBatchPicked.has(id);
          const isSummonable = zone === 'extra' && isExtraMonsterPotentiallySummonable(inst);
          const hasEff = (zone === 'gy' || zone === 'banished') && !(zone === 'banished' && inst.position === 'facedown_banished') && cardHasActivatableEffect(inst);
          const cornerBadge = (zone === 'banished' && inst.position === 'facedown_banished')
            ? `<span class="sim-card-tag sim-tag-used" style="top:4px;left:4px;">${t('裡側', '里侧')}</span>`
            : ((zone === 'extra' && inst.extraFaceUp)
              ? `<span class="sim-card-tag sim-tag-extra-fu" style="top:4px;left:4px;">${t('表側', '表侧')}</span>`
              : (isSummonable
                ? `<span class="sim-card-tag sim-tag-summonable" style="top:4px;left:4px;">${t('可召喚', '可召唤')}</span>`
                : ''));

          let btns = '';
          if (zone === 'deck') {
            btns = `
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('加手', '加手')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('堆墓', '堆墓')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn btn-full sim-mini-btn-accent" data-zact="ss_md" data-id="${id}">${t('特殊召喚', '特殊召唤')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                ${flags.isPendulum ? `<button class="sim-mini-btn" data-zact="to_extra_fu" data-id="${id}">${t('表側額外', '表侧额外')}</button>` : `<button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>`}
              ` : `
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('發動/貼', '发动/贴')}</button>
                <button class="sim-mini-btn" data-zact="set_st" data-id="${id}">${t('直接蓋', '直接盖')}</button>
                <button class="sim-mini-btn" data-zact="ss_md" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
                <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              `}
              ${flags.isPendulum ? `<button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>` : ''}
              <button class="sim-mini-btn ${flags.isPendulum ? '' : 'btn-full'}" data-zact="to_ban_fd" data-id="${id}">${t('裡側除外', '里侧除外')}</button>
            `;
          } else if (zone === 'extra') {
            const sumBtnLabel = flags.isLink
              ? t('連結召喚 (選素材)', '连接召唤 (选素材)')
              : (flags.isSynchro
                ? t('同步召喚 (選素材)', '同调召唤 (选素材)')
                : (flags.isXyz
                  ? t('超量召喚 (選素材)', '超量召唤 (选素材)')
                  : (flags.isFusion
                    ? t('融合召喚 (選素材)', '融合召唤 (选素材)')
                    : t('選素材特召', '选素材特召'))));
            btns = `
              ${!inst.extraFaceUp ? `<button class="sim-mini-btn btn-full sim-mini-btn-primary" data-zact="summon_mat" data-id="${id}">${sumBtnLabel}</button>` : ''}
              <button class="sim-mini-btn btn-full sim-mini-btn-accent" data-zact="ss_md" data-id="${id}">${t('直接特殊召喚', '直接特殊召唤')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('送墓', '送墓')}</button>
              <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              <button class="sim-mini-btn" data-zact="to_ban_fd" data-id="${id}">${t('裡側除外', '里侧除外')}</button>
              <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ${inst.extraFaceUp ? `<button class="sim-mini-btn btn-full" data-zact="to_hand" data-id="${id}">${t('回收手牌', '回收手牌')}</button>` : ''}
            `;
          } else if (zone === 'gy') {
            const gyLock = hasEff ? getZoneEffectLockSummary(simState, inst) : { allZoneLocked: false, hasAnyLock: false };
            btns = `
              ${hasEff ? `<button class="sim-mini-btn btn-full sim-mini-btn-accent ${gyLock.allZoneLocked ? 'sim-btn-opt-locked' : ''}" data-zact="act_effect" data-id="${id}" ${gyLock.allZoneLocked ? `disabled title="${esc(gyLock.reason)}"` : ''}>${gyLock.allZoneLocked ? t('發動效果 (已鎖定)', '发动效果 (已锁定)') : t('發動效果', '发动效果')}</button>` : ''}
              ${gyLock.hasAnyLock ? `<button class="sim-mini-btn btn-full" data-zact="reset_opt" data-id="${id}">${t('重置次數限制', '重置次数限制')}</button>` : ''}
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('回收手牌', '回收手牌')}</button>
              <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn btn-full sim-mini-btn-primary" data-zact="ss_md" data-id="${id}">${t('特殊召喚 (蘇生)', '特殊召唤 (苏生)')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ` : `
                <button class="sim-mini-btn" data-zact="set_st" data-id="${id}">${t('覆蓋場上', '覆盖场上')}</button>
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('表側放置', '表侧放置')}</button>
                <button class="sim-mini-btn" data-zact="ss_md" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
                <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              `}
              ${!flags.isExtra ? `
                <button class="sim-mini-btn" data-zact="to_deck_top" data-id="${id}">${t('回牌組頂', '回卡组顶')}</button>
                <button class="sim-mini-btn" data-zact="to_deck_bottom" data-id="${id}">${t('回牌組底', '回卡组底')}</button>
              ` : ''}
              <button class="sim-mini-btn ${flags.isPendulum ? '' : 'btn-full'}" data-zact="to_deck_shuf" data-id="${id}">${flags.isExtra ? t('回額外', '回额外') : t('洗回牌組', '洗回卡组')}</button>
              ${flags.isPendulum ? `<button class="sim-mini-btn" data-zact="to_extra_fu" data-id="${id}">${t('表側進額外', '表侧进额外')}</button>` : ''}
            `;
          } else {
            const banLock = hasEff ? getZoneEffectLockSummary(simState, inst) : { allZoneLocked: false, hasAnyLock: false };
            btns = `
              ${hasEff ? `<button class="sim-mini-btn btn-full sim-mini-btn-accent ${banLock.allZoneLocked ? 'sim-btn-opt-locked' : ''}" data-zact="act_effect" data-id="${id}" ${banLock.allZoneLocked ? `disabled title="${esc(banLock.reason)}"` : ''}>${banLock.allZoneLocked ? t('發動效果 (已鎖定)', '发动效果 (已锁定)') : t('發動效果', '发动效果')}</button>` : ''}
              ${banLock.hasAnyLock ? `<button class="sim-mini-btn btn-full" data-zact="reset_opt" data-id="${id}">${t('重置次數限制', '重置次数限制')}</button>` : ''}
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('回手牌', '回手牌')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('回墓地', '回墓地')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn btn-full sim-mini-btn-primary" data-zact="ss_md" data-id="${id}">${t('特殊召喚 (歸還)', '特殊召唤 (归还)')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ` : `
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('表側放置', '表侧放置')}</button>
                <button class="sim-mini-btn" data-zact="ss_md" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
                <button class="sim-mini-btn btn-full" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              `}
              ${!flags.isExtra ? `
                <button class="sim-mini-btn" data-zact="to_deck_top" data-id="${id}">${t('回牌組頂', '回卡组顶')}</button>
                <button class="sim-mini-btn" data-zact="to_deck_bottom" data-id="${id}">${t('回牌組底', '回卡组底')}</button>
              ` : ''}
              <button class="sim-mini-btn btn-full" data-zact="to_deck_shuf" data-id="${id}">${flags.isExtra ? t('回額外牌組', '回额外卡组') : t('洗回牌組', '洗回卡组')}</button>
            `;
          }

          return `
            <div class="sim-zone-card-tile ${isPicked ? 'is-picked' : ''} ${isSummonable ? 'is-summonable' : ''}" data-tile-id="${id}">
              <div class="sim-zone-card-thumb-wrap" data-pick-id="${id}" title="${t('點擊卡圖可勾選批次操作並查看效果', '点击卡图可勾选批次操作并查看效果')}">
                <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(inst.cardId)})">
                ${cornerBadge}
              </div>
              <div class="sim-zone-card-name" title="${esc(name)}">${esc(name)}</div>
              <div class="sim-zone-card-btns">${btns}</div>
            </div>
          `;
        }).join('');

    const toolbarFiltersHtml = zone === 'extra'
      ? `
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'all' ? 'sim-btn-accent' : ''}" data-zf="all">${t('全部', '全部')} (${rawList.length})</button>
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'extra_fd' ? 'sim-btn-accent' : ''}" data-zf="extra_fd">${t('裡側額外', '里侧额外')} (${extraFdCount})</button>
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'extra_fu' ? 'sim-btn-accent' : ''}" data-zf="extra_fu">${t('表側靈擺', '表侧灵摆')} (${extraFuCount})</button>
        <button class="sim-btn sim-btn-sm sim-btn-danger" id="simExtraRandBan3" ${extraFdCount === 0 ? 'disabled' : ''} title="${t('無資訊隨機裡側除外 3 張裡側額外 (強金壺)', '无资讯随机里侧除外 3 张里侧额外 (强金壶)')}">${t('隨機裡除 3', '随机里除 3')}</button>
        <button class="sim-btn sim-btn-sm sim-btn-danger" id="simExtraRandBan6" ${extraFdCount === 0 ? 'disabled' : ''} title="${t('無資訊隨機裡側除外 6 張裡側額外 (強金壺)', '无资讯随机里侧除外 6 张里侧额外 (强金壶)')}">${t('隨機裡除 6', '随机里除 6')}</button>
      `
      : `
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'all' ? 'sim-btn-accent' : ''}" data-zf="all">${t('全部', '全部')}</button>
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'monster' ? 'sim-btn-accent' : ''}" data-zf="monster">${t('怪獸', '怪兽')}</button>
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'spell' ? 'sim-btn-accent' : ''}" data-zf="spell">${t('魔法', '魔法')}</button>
        <button class="sim-btn sim-btn-sm ${zoneTypeFilter === 'trap' ? 'sim-btn-accent' : ''}" data-zf="trap">${t('陷阱', '陷阱')}</button>
      `;

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${titleMap[zone]} (${rawList.length})</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-toolbar">
        <input type="text" class="sim-search-input" id="simZoneSearchInput" placeholder="${t('輸入卡名快速過濾...', '输入卡名快速过滤...')}" value="${esc(zoneSearchQuery)}">
        ${toolbarFiltersHtml}
      </div>
      <div class="sim-modal-body">
        <div class="sim-zone-grid">${tilesHtml}</div>
      </div>
      <div class="sim-modal-footer">
        ${batchBar}
        ${zone === 'deck' ? `<button class="sim-btn sim-btn-sm sim-btn-accent" id="simModalBackToDeckBtn">${t('返回牌組操作', '返回卡组操作')}</button>` : ''}
        ${zone === 'deck' ? `<button class="sim-btn sim-btn-sm" id="simModalShuffleBtn">${t('洗牌並關閉', '洗牌并关闭')}</button>` : ''}
        <button class="sim-btn sim-btn-sm" id="simModalDoneBtn">${t('關閉', '关闭')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simModalDoneBtn').addEventListener('click', closeModal);

    const backToDeckBtn = document.getElementById('simModalBackToDeckBtn');
    if (backToDeckBtn) {
      backToDeckBtn.addEventListener('click', () => openExcavateModal(0));
    }

    const searchInput = document.getElementById('simZoneSearchInput');
    bindImeSafeSearchInput(searchInput, (val, selStart, selEnd) => {
      zoneSearchQuery = val;
      renderZoneModal(box, zone);
      restoreSearchInputFocus('simZoneSearchInput', selStart, selEnd);
    });

    box.querySelectorAll('[data-zf]').forEach(b => {
      b.addEventListener('click', () => {
        zoneTypeFilter = b.dataset.zf;
        renderZoneModal(box, zone);
      });
    });

    const shufBtn = document.getElementById('simModalShuffleBtn');
    if (shufBtn) {
      shufBtn.addEventListener('click', () => {
        commitMutation(s => {
          s.zones.deck = shuffleArray(s.zones.deck);
          pushLog(s, t('[洗牌] 檢索後洗切牌組', '[洗牌] 检索后洗切卡组'));
        });
        closeModal();
      });
    }

    // 額外牌組無資訊隨機裡側除外 3 / 6 張 (強欲而金滿之壺)
    const runExtraRandomFdBanish = (count) => {
      const fdPool = simState.zones.extra.filter(id => simState.cards[id] && !simState.cards[id].extraFaceUp);
      if (fdPool.length === 0) {
        toast(t('額外牌組沒有裡側卡片可隨機除外', '额外卡组没有里侧卡片可随机除外'));
        return;
      }
      const actualN = Math.min(count, fdPool.length);
      const picked = shuffleArray(fdPool).slice(0, actualN);
      commitMutation(s => {
        picked.forEach(id => {
          if (!s.cards[id]) return;
          detachFromCurrentZone(s, id);
          const c = s.cards[id];
          c.zone = 'banished';
          c.position = 'facedown_banished';
          c.extraFaceUp = false;
          c.negated = false;
          c.usedEffect = false;
          c.counters = 0;
          s.zones.banished.push(id);
        });
        pushLog(s, `[${t('額外隨機裡側除外', '额外随机里侧除外')} ${actualN} ${t('張', '张')}] (${t('非公開', '非公开')})`);
      });
      zoneBatchPicked.clear();
      toast(t(`已從裡側額外隨機裡側除外 ${actualN} 張`, `已从里侧额外随机里侧除外 ${actualN} 张`));
      renderZoneModal(box, zone);
    };

    const btnExRand3 = document.getElementById('simExtraRandBan3');
    const btnExRand6 = document.getElementById('simExtraRandBan6');
    if (btnExRand3) btnExRand3.addEventListener('click', () => runExtraRandomFdBanish(3));
    if (btnExRand6) btnExRand6.addEventListener('click', () => runExtraRandomFdBanish(6));

    // 勾選批次操作 (主牌組 / 墓地 / 額外牌組)
    if (zone === 'deck' || zone === 'gy' || zone === 'extra') {
      box.querySelectorAll('[data-pick-id]').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.dataset.pickId;
          selectedInstId = id;
          if (zoneBatchPicked.has(id)) zoneBatchPicked.delete(id);
          else zoneBatchPicked.add(id);
          renderDetailPanel();
          renderZoneModal(box, zone);
        });
      });

      const runBatch = (dest, label, extraOpts = {}) => {
        const ids = Array.from(zoneBatchPicked);
        if (ids.length === 0) return;
        commitMutation(s => {
          ids.forEach(id => {
            if (s.cards[id] && s.cards[id].zone === zone) {
              moveCardInState(s, id, dest, { actionLabel: label, ...extraOpts });
            }
          });
        });
        zoneBatchPicked.clear();
        renderZoneModal(box, zone);
      };

      const bHand = document.getElementById('simBatchToHand');
      const bGy = document.getElementById('simBatchToGy');
      const bBan = document.getElementById('simBatchToBan');
      const bBanFd = document.getElementById('simBatchToBanFd');
      if (bHand) bHand.addEventListener('click', () => runBatch('hand', t('批次檢索', '批次检索')));
      if (bGy) bGy.addEventListener('click', () => runBatch('gy', t('批次送墓', '批次送墓')));
      if (bBan) bBan.addEventListener('click', () => runBatch('banished', t('批次除外', '批次除外'), { position: 'atk' }));
      if (bBanFd) bBanFd.addEventListener('click', () => runBatch('banished', t('批次裡側除外', '批次里侧除外'), { position: 'facedown_banished' }));
    }

    // 單卡快捷動作
    box.querySelectorAll('[data-zact]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const zact = btn.dataset.zact;
        zoneBatchPicked.delete(id);
        if (zact === 'summon_mat') {
          openSummonMaterialModal(id);
        } else if (zact === 'act_effect') {
          const zInst = simState.cards[id];
          const zLock = zInst ? getZoneEffectLockSummary(simState, zInst) : { allZoneLocked: false };
          if (zLock.allZoneLocked) {
            toast(zLock.reason || t('此卡效果本回合次數已用完', '此卡效果本回合次数已用完'));
            return;
          }
          openEffectGuideModal(id);
        } else if (zact === 'reset_opt') {
          commitMutation(s => resetCardOptInState(s, id), { silentTriggers: true });
          renderZoneModal(box, zone);
        } else if (zact === 'ss_md') {
          closeModal();
          const f = getCardTypeFlags(simState.cards[id]);
          const sk = zone === 'extra' ? (f.isLink ? 'link' : (f.isSynchro ? 'synchro' : (f.isXyz ? 'xyz' : (f.isFusion ? 'fusion' : 'ss')))) : 'ss';
          const zOrder = zone === 'extra' ? (f.isLink ? ['emz', 'mmz'] : ['mmz', 'emz']) : ['mmz'];
          requestSpecialSummonWithPrompt(id, zOrder, {
            countSummon: true,
            actionLabel: zone === 'extra' ? t('額外特召', '额外特召') : t('特殊召喚', '特殊召唤'),
            triggerOpts: { summonKind: sk }
          });
        } else if (zact === 'ss_emz') {
          closeModal();
          const f = getCardTypeFlags(simState.cards[id]);
          const sk = f.isLink ? 'link' : (f.isSynchro ? 'synchro' : (f.isXyz ? 'xyz' : (f.isFusion ? 'fusion' : 'ss')));
          requestPlacement(id, ['emz', 'mmz'], { position: 'atk', countSummon: true, actionLabel: t('額外特召', '额外特召'), triggerOpts: { summonKind: sk } });
        } else if (zact === 'ss_atk') {
          closeModal();
          const f = getCardTypeFlags(simState.cards[id]);
          const sk = zone === 'extra' ? (f.isLink ? 'link' : (f.isSynchro ? 'synchro' : (f.isXyz ? 'xyz' : (f.isFusion ? 'fusion' : 'ss')))) : 'ss';
          requestPlacement(id, ['mmz', 'emz'], { position: 'atk', countSummon: true, actionLabel: t('特召(攻)', '特召(攻)'), triggerOpts: { summonKind: sk } });
        } else if (zact === 'ss_def') {
          closeModal();
          const f = getCardTypeFlags(simState.cards[id]);
          const sk = zone === 'extra' ? (f.isSynchro ? 'synchro' : (f.isXyz ? 'xyz' : (f.isFusion ? 'fusion' : 'ss'))) : 'ss';
          requestPlacement(id, ['mmz', 'emz'], { position: 'def', countSummon: true, actionLabel: t('特召(守)', '特召(守)'), triggerOpts: { summonKind: sk } });
        } else if (zact === 'place_st') {
          closeModal();
          requestPlacement(id, ['stz'], { position: 'atk', actionLabel: t('貼入魔陷區', '贴入魔陷区') });
        } else if (zact === 'act_st') {
          closeModal();
          const f = getCardTypeFlags(simState.cards[id]);
          if (f.isField) {
            commitMutation(s => moveCardInState(s, id, 'field', { position: 'atk', actionLabel: t('發動場地', '发动场地') }));
          } else {
            requestPlacement(id, ['stz'], { position: 'atk', actionLabel: t('放置魔陷', '放置魔陷') });
          }
        } else if (zact === 'set_st') {
          closeModal();
          requestPlacement(id, ['stz'], { position: 'facedown_st', actionLabel: t('覆蓋魔陷', '覆盖魔陷') });
        } else if (zact === 'overlay') {
          closeModal();
          handleCardAction(id, 'overlay');
        } else if (zact === 'to_extra_fu') {
          commitMutation(s => moveCardInState(s, id, 'extra', { extraFaceUp: true }));
        } else if (zact === 'to_hand') {
          commitMutation(s => moveCardInState(s, id, 'hand'));
        } else if (zact === 'to_gy') {
          commitMutation(s => moveCardInState(s, id, 'gy'));
        } else if (zact === 'to_ban') {
          commitMutation(s => moveCardInState(s, id, 'banished', { position: 'atk' }));
        } else if (zact === 'to_ban_fd') {
          commitMutation(s => moveCardInState(s, id, 'banished', { position: 'facedown_banished' }));
        } else if (zact === 'to_deck_top') {
          commitMutation(s => moveCardInState(s, id, 'deck', { deckPos: 'top' }));
        } else if (zact === 'to_deck_bottom') {
          commitMutation(s => moveCardInState(s, id, 'deck', { deckPos: 'bottom' }));
        } else if (zact === 'to_deck_shuf') {
          commitMutation(s => moveCardInState(s, id, 'deck', { deckPos: 'shuffle' }));
        }
      });
    });
  }

  // 2. 自訂起手彈窗
  function renderCustomHandModal(box) {
    const app = getApp();
    const freshPreview = buildFreshStateFromDeck(app.state.deck);
    const allMainIds = Object.keys(freshPreview.cards).filter(id => freshPreview.cards[id].originPool === 'deck');

    // 以目前牌組內容展開清單（使用 cardId + 序號索引）
    const expanded = [];
    (app.state.deck.main || []).forEach(entry => {
      const cnt = Number(entry.count || 1);
      for (let i = 0; i < cnt; i++) {
        expanded.push({ key: `${entry.id}_${i}`, cardId: Number(entry.id) });
      }
    });

    const filtered = expanded.filter(item => {
      const meta = getCardMeta(item.cardId);
      const name = meta ? (isTw() ? meta.zh_tw.name : meta.zh_cn.name) : String(item.cardId);
      return !zoneSearchQuery || name.toLowerCase().includes(zoneSearchQuery.toLowerCase());
    });

    const tilesHtml = filtered.map(item => {
      const meta = getCardMeta(item.cardId);
      const name = meta ? (isTw() ? meta.zh_tw.name : meta.zh_cn.name) : `#${item.cardId}`;
      const pickedIdx = customHandPicked.indexOf(item.key);
      return `
        <div class="sim-zone-card-tile ${pickedIdx !== -1 ? 'is-picked' : ''}" data-ch-key="${item.key}" style="cursor:pointer;">
          <div class="sim-zone-card-thumb-wrap">
            <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(item.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(item.cardId)})">
            ${pickedIdx !== -1 ? `<span class="sim-card-tag sim-tag-overlay" style="top:4px;right:4px;">#${pickedIdx + 1}</span>` : ''}
          </div>
          <div class="sim-zone-card-name">${esc(name)}</div>
        </div>
      `;
    }).join('');

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${t('自訂測試起手', '自订测试起手')} (${t('已選', '已选')} ${customHandPicked.length} / 6)</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-toolbar">
        <input type="text" class="sim-search-input" id="simCHSearch" placeholder="${t('搜尋想放入起手的動點或卡片...', '搜索想放入起手的动点或卡片...')}" value="${esc(zoneSearchQuery)}">
        <button class="sim-btn sim-btn-sm" id="simCHClear">${t('清空已選', '清空已选')}</button>
      </div>
      <div class="sim-modal-body">
        <div class="sim-zone-grid">${tilesHtml}</div>
      </div>
      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm" id="simCHOnlyPicked" ${customHandPicked.length === 0 ? 'disabled' : ''}>${t('僅用所選起手 (單卡/雙卡測試)', '仅用所选起手 (单卡/双卡测试)')}</button>
        <button class="sim-btn sim-btn-sm sim-btn-primary" id="simCHFill5" ${customHandPicked.length === 0 ? 'disabled' : ''}>${t('所選 + 隨機補滿 5 張', '所选 + 随机补满 5 张')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simCHClear').addEventListener('click', () => {
      customHandPicked = [];
      renderCustomHandModal(box);
    });

    const inp = document.getElementById('simCHSearch');
    bindImeSafeSearchInput(inp, (val, selStart, selEnd) => {
      zoneSearchQuery = val;
      renderCustomHandModal(box);
      restoreSearchInputFocus('simCHSearch', selStart, selEnd);
    });

    box.querySelectorAll('[data-ch-key]').forEach(tile => {
      tile.addEventListener('click', () => {
        const key = tile.dataset.chKey;
        const idx = customHandPicked.indexOf(key);
        if (idx !== -1) {
          customHandPicked.splice(idx, 1);
        } else {
          if (customHandPicked.length >= 6) {
            toast(t('自訂起手最多挑選 6 張', '自订起手最多挑选 6 张'));
            return;
          }
          customHandPicked.push(key);
        }
        renderCustomHandModal(box);
      });
    });

    const applyCustomHand = (fillToFive) => {
      const pickedCardIds = customHandPicked.map(k => Number(k.split('_')[0]));
      const fresh = buildFreshStateFromDeck(app.state.deck);

      pickedCardIds.forEach(cid => {
        const foundIdx = fresh.zones.deck.findIndex(id => fresh.cards[id].cardId === cid);
        if (foundIdx !== -1) {
          const [instId] = fresh.zones.deck.splice(foundIdx, 1);
          fresh.zones.hand.push(instId);
          fresh.cards[instId].zone = 'hand';
        }
      });

      if (fillToFive) {
        while (fresh.zones.hand.length < 5 && fresh.zones.deck.length > 0) {
          const id = fresh.zones.deck.pop();
          fresh.zones.hand.push(id);
          fresh.cards[id].zone = 'hand';
        }
      }

      pushLog(
        fresh,
        t(`自訂起手開始 (${fresh.zones.hand.length} 張手牌)`, `自订起手开始 (${fresh.zones.hand.length} 张手牌)`),
        'system'
      );

      simState = fresh;
      historyStack = [];
      redoStack = [];
      selectedInstId = null;
      multiSelectMode = false;
      multiSelectedIds = [];
      excavateCards = [];
      zoneBatchPicked.clear();
      pendingAction = null;
      closeModal();
      renderAll();
    };

    document.getElementById('simCHOnlyPicked').addEventListener('click', () => applyCustomHand(false));
    document.getElementById('simCHFill5').addEventListener('click', () => applyCustomHand(true));
  }

  // 3. 牌組頂操作：自訂數量送墓 / 除外 / 裡側除外 + 牌頂翻開 (支援名推理 / 怪獸之門 / 壺類)
  function isNormalSummonableMonster(inst) {
    if (!inst || inst.isToken) return false;
    const meta = getCardMeta(inst.cardId);
    if (!meta || !meta.data) return false;
    const type = meta.data.type || 0;
    const isMonster = (type & 0x1) !== 0;
    const isRitual = (type & 0x80) !== 0;
    const isSpSummonOnly = (type & 0x2000000) !== 0;
    return isMonster && !isRitual && !isSpSummonOnly;
  }

  function runDeckTopBulkAction(mode, requestedN) {
    if (!simState) return;
    const deckLen = simState.zones.deck.length;
    if (deckLen === 0) {
      toast(t('主牌組已無剩餘卡片', '主卡组已无剩余卡片'));
      return;
    }
    const n = Math.max(1, Math.min(Number(requestedN) || 1, deckLen));

    if (mode === 'reveal') {
      excavateCards = simState.zones.deck.slice(-n).reverse();
      renderModalContent();
      return;
    }

    const targets = simState.zones.deck.slice(-n).reverse();
    commitMutation(s => {
      const movedNames = [];
      targets.forEach(id => {
        if (!s.cards[id]) return;
        movedNames.push(getInstCardName(s.cards[id]));
        detachFromCurrentZone(s, id);
        const inst = s.cards[id];
        inst.slotIndex = null;
        inst.usedEffect = false;
        inst.counters = 0;

        if (mode === 'gy') {
          inst.zone = 'gy';
          inst.position = 'atk';
          s.zones.gy.push(id);
        } else if (mode === 'ban') {
          inst.zone = 'banished';
          inst.position = 'atk';
          s.zones.banished.push(id);
        } else if (mode === 'ban_fd') {
          inst.zone = 'banished';
          inst.position = 'facedown_banished';
          s.zones.banished.push(id);
        }
      });

      if (mode === 'ban_fd') {
        pushLog(s, `[${t('牌頂裡側除外', '牌顶里侧除外')} ${movedNames.length} ${t('張', '张')}] (${t('非公開', '非公开')})`);
      } else {
        const modeTitle = mode === 'gy' ? t('牌頂送墓', '牌顶送墓') : t('牌頂表側除外', '牌顶表侧除外');
        const preview = movedNames.slice(0, 4).join('、') + (movedNames.length > 4 ? ` ${t('等', '等')}` : '');
        pushLog(s, `[${modeTitle} ${movedNames.length} ${t('張', '张')}] ${preview}`);
      }
    });

    excavateCards = excavateCards.filter(id => simState.zones.deck.includes(id));
    const doneMsg = mode === 'gy'
      ? t(`已將牌組頂 ${n} 張送入墓地`, `已将卡组顶 ${n} 张送入墓地`)
      : (mode === 'ban'
        ? t(`已將牌組頂 ${n} 張表側除外`, `已将卡组顶 ${n} 张表侧除外`)
        : t(`已將牌組頂 ${n} 張裡側除外`, `已将卡组顶 ${n} 张里侧除外`));
    toast(doneMsg);
  }

  function revealNextOneCard() {
    if (!simState) return;
    excavateCards = excavateCards.filter(id => simState.zones.deck.includes(id));
    const remainingTopDown = simState.zones.deck.slice().reverse().filter(id => !excavateCards.includes(id));
    if (remainingTopDown.length === 0) {
      toast(t('主牌組所有卡片皆已翻開', '主卡组所有卡片皆已翻开'));
      return;
    }
    excavateCards.push(remainingTopDown[0]);
    renderModalContent();
  }

  function renderExcavateModal(box) {
    // 過濾還留在牌組中的已翻卡片
    excavateCards = excavateCards.filter(id => simState.zones.deck.includes(id));
    const deckLen = simState.zones.deck.length;
    const unrevealedCount = Math.max(0, deckLen - excavateCards.length);
    const safeCustomVal = Math.max(1, Math.min(excavateCustomCount, Math.max(1, deckLen)));

    const quickNums = [1, 3, 5, 10, 20];
    const quickBtnsHtml = quickNums.map(num => `
      <button class="sim-mini-btn sim-decktop-qnum ${safeCustomVal === num ? 'is-active' : ''}" data-qnum="${num}">${num}</button>
    `).join('') + `<button class="sim-mini-btn sim-decktop-qnum" data-qnum="${Math.max(1, deckLen)}">${t('全部', '全部')}</button>`;

    const bodyHtml = excavateCards.length === 0
      ? `
        <div class="sim-decktop-blind-box">
          <div class="sim-decktop-blind-stack">
            <div class="sim-card-back"></div>
            <span class="sim-pile-badge">${deckLen}</span>
          </div>
          <div class="sim-decktop-blind-info">
            <div class="sim-decktop-blind-title">${t('主牌組：非公開狀態（無資訊）', '主卡组：非公开状态（无资讯）')}</div>
            <div class="sim-decktop-blind-desc">${t('可於上方直接執行「抽 1 張 / 檢索牌組 / 洗牌」，或在不看牌的情況下執行「牌頂送墓 / 牌頂除外 / 牌頂裡除」，亦可先翻開牌頂後再逐張決定去向。', '可于上方直接执行「抽 1 张 / 检索卡组 / 洗牌」，或在不看牌的情况下执行「牌顶送墓 / 牌顶除外 / 牌顶里除」，亦可先翻开牌顶后再逐张决定去向。')}</div>
          </div>
        </div>
      `
      : `<div class="sim-zone-grid">${excavateCards.map((id, idx) => {
          const inst = simState.cards[id];
          const name = getInstCardName(inst);
          const flags = getCardTypeFlags(inst);
          const isNormalMon = isNormalSummonableMonster(inst);

          let typeBadge = '';
          if (flags.isMonster) {
            typeBadge = isNormalMon
              ? `<span class="sim-card-tag sim-tag-mon-hit" style="top:4px;right:4px;left:auto;">${t('怪獸', '怪兽')}</span>`
              : `<span class="sim-card-tag sim-tag-used" style="top:4px;right:4px;left:auto;">${t('特召怪', '特召怪')}</span>`;
          } else if (flags.isSpell) {
            typeBadge = `<span class="sim-card-tag sim-tag-spell" style="top:4px;right:4px;left:auto;">${t('魔法', '魔法')}</span>`;
          } else if (flags.isTrap) {
            typeBadge = `<span class="sim-card-tag sim-tag-trap" style="top:4px;right:4px;left:auto;">${t('陷阱', '陷阱')}</span>`;
          }

          const actionBtns = flags.isMonster
            ? `
                <button class="sim-mini-btn" data-ex="ss_atk" data-id="${id}">${t('特召攻', '特召攻')}</button>
                <button class="sim-mini-btn" data-ex="ss_def" data-id="${id}">${t('特召守', '特召守')}</button>
                <button class="sim-mini-btn" data-ex="hand" data-id="${id}">${t('加手', '加手')}</button>
                <button class="sim-mini-btn" data-ex="gy" data-id="${id}">${t('送墓', '送墓')}</button>
                <button class="sim-mini-btn" data-ex="ban" data-id="${id}">${t('除外', '除外')}</button>
                <button class="sim-mini-btn" data-ex="ban_fd" data-id="${id}">${t('裡除', '里除')}</button>
                <button class="sim-mini-btn btn-full" data-ex="bottom" data-id="${id}">${t('放回牌組底', '放回卡组底')}</button>
              `
            : `
                <button class="sim-mini-btn" data-ex="hand" data-id="${id}">${t('加手', '加手')}</button>
                <button class="sim-mini-btn" data-ex="gy" data-id="${id}">${t('送墓', '送墓')}</button>
                <button class="sim-mini-btn" data-ex="ban" data-id="${id}">${t('除外', '除外')}</button>
                <button class="sim-mini-btn" data-ex="ban_fd" data-id="${id}">${t('裡除', '里除')}</button>
                <button class="sim-mini-btn" data-ex="set_st" data-id="${id}">${t('覆蓋', '覆盖')}</button>
                <button class="sim-mini-btn" data-ex="bottom" data-id="${id}">${t('放牌底', '放牌底')}</button>
              `;

          return `
            <div class="sim-zone-card-tile">
              <div class="sim-zone-card-thumb-wrap" data-ex-inspect="${id}">
                <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(inst.cardId)})">
                <span class="sim-card-tag sim-tag-overlay" style="top:4px;left:4px;">${t('頂', '顶')} ${idx + 1}</span>
                ${typeBadge}
              </div>
              <div class="sim-zone-card-name" title="${esc(name)}">${esc(name)}</div>
              <div class="sim-zone-card-btns">${actionBtns}</div>
            </div>
          `;
        }).join('')}</div>`;

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${t('主牌組操作', '主卡组操作')} · ${t('剩餘', '剩余')} ${deckLen} ${t('張', '张')}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>

      <div class="sim-decktop-panel">
        <div class="sim-decktop-row">
          <div class="sim-decktop-label">${t('牌組基本功能', '卡组基本功能')}</div>
          <div class="sim-decktop-ops">
            <button class="sim-btn sim-btn-sm sim-btn-primary" id="simDeckModalDraw1" ${deckLen === 0 ? 'disabled' : ''}>${t('抽 1 張', '抽 1 张')}</button>
            <button class="sim-btn sim-btn-sm sim-btn-accent" id="simDeckModalSearch" ${deckLen === 0 ? 'disabled' : ''}>${t('檢索牌組', '检索卡组')}</button>
            <button class="sim-btn sim-btn-sm" id="simDeckModalShuffle" ${deckLen === 0 ? 'disabled' : ''}>${t('洗牌', '洗牌')}</button>
          </div>
        </div>

        <div class="sim-decktop-row sim-decktop-row-reasoning">
          <div class="sim-decktop-label">${t('無資訊牌頂操作', '无资讯牌顶操作')}</div>
          <input type="number" class="sim-num-input" id="simDeckTopCount" min="1" max="${Math.max(1, deckLen)}" value="${safeCustomVal}">
          <div class="sim-decktop-quick">${quickBtnsHtml}</div>
          <div class="sim-decktop-ops">
            <button class="sim-btn sim-btn-sm sim-btn-danger" id="simBtnTopToGy" ${deckLen === 0 ? 'disabled' : ''}>${t('牌頂送墓', '牌顶送墓')}</button>
            <button class="sim-btn sim-btn-sm" id="simBtnTopToBan" ${deckLen === 0 ? 'disabled' : ''}>${t('牌頂除外', '牌顶除外')}</button>
            <button class="sim-btn sim-btn-sm" id="simBtnTopToBanFd" ${deckLen === 0 ? 'disabled' : ''}>${t('牌頂裡除', '牌顶里除')}</button>
          </div>
        </div>

        <div class="sim-decktop-row sim-decktop-row-reasoning">
          <div class="sim-decktop-label">${t('先翻開牌頂', '先翻开牌顶')}</div>
          <div class="sim-decktop-ops">
            <button class="sim-btn sim-btn-sm sim-btn-primary" id="simBtnRevealNext1" ${unrevealedCount === 0 ? 'disabled' : ''}>${t('翻開下一張 (+1)', '翻开下一张 (+1)')}</button>
            <button class="sim-btn sim-btn-sm sim-btn-accent" id="simBtnTopRevealN" ${deckLen === 0 ? 'disabled' : ''}>${t('翻開 N 張', '翻开 N 张')}</button>
            ${excavateCards.length > 0 ? `<button class="sim-btn sim-btn-sm" id="simBtnRevealClear">${t('蓋回牌頂', '盖回牌顶')} (${excavateCards.length})</button>` : ''}
          </div>
        </div>
      </div>

      <div class="sim-modal-body">
        ${bodyHtml}
      </div>

      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm sim-btn-danger" id="simExRestGy" ${excavateCards.length === 0 ? 'disabled' : ''}>${t('已翻剩餘送墓', '已翻剩余送墓')}</button>
        <button class="sim-btn sim-btn-sm" id="simExRestBan" ${excavateCards.length === 0 ? 'disabled' : ''}>${t('已翻剩餘除外', '已翻剩余除外')}</button>
        <button class="sim-btn sim-btn-sm" id="simExRestBanFd" ${excavateCards.length === 0 ? 'disabled' : ''}>${t('已翻剩餘裡除', '已翻剩余里除')}</button>
        <button class="sim-btn sim-btn-sm" id="simExRestBottom" ${excavateCards.length === 0 ? 'disabled' : ''}>${t('已翻放牌組底', '已翻放卡组底')}</button>
        <button class="sim-btn sim-btn-sm" id="simExRestShuffle" ${excavateCards.length === 0 ? 'disabled' : ''}>${t('已翻洗回牌組', '已翻洗回卡组')}</button>
        <button class="sim-btn sim-btn-sm" id="simModalDoneBtn">${t('關閉', '关闭')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simModalDoneBtn').addEventListener('click', closeModal);

    document.getElementById('simDeckModalDraw1').addEventListener('click', () => {
      if (simState.zones.deck.length === 0) return;
      const topId = simState.zones.deck[simState.zones.deck.length - 1];
      const drawnName = getInstCardName(simState.cards[topId]);
      closeModal();
      drawOneCard();
      toast(`${t('已抽牌', '已抽牌')}：${drawnName}`);
    });

    document.getElementById('simDeckModalSearch').addEventListener('click', () => {
      openZoneModal('deck');
    });

    document.getElementById('simDeckModalShuffle').addEventListener('click', () => {
      closeModal();
      commitMutation(s => {
        s.zones.deck = shuffleArray(s.zones.deck);
        pushLog(s, t('[洗牌] 重新洗切主牌組', '[洗牌] 重新洗切主卡组'));
      });
      toast(t('已重新洗牌', '已重新洗牌'));
    });

    const countInput = document.getElementById('simDeckTopCount');
    const getInputN = () => {
      const val = Math.max(1, Math.min(Number(countInput.value) || 1, Math.max(1, simState.zones.deck.length)));
      excavateCustomCount = val;
      return val;
    };
    countInput.addEventListener('input', () => {
      const parsed = Number(countInput.value);
      if (parsed > 0) excavateCustomCount = parsed;
    });

    box.querySelectorAll('[data-qnum]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = Math.max(1, Number(btn.dataset.qnum) || 1);
        excavateCustomCount = val;
        countInput.value = val;
        box.querySelectorAll('[data-qnum]').forEach(b => b.classList.toggle('is-active', Number(b.dataset.qnum) === val));
      });
    });

    document.getElementById('simBtnTopToGy').addEventListener('click', () => runDeckTopBulkAction('gy', getInputN()));
    document.getElementById('simBtnTopToBan').addEventListener('click', () => runDeckTopBulkAction('ban', getInputN()));
    document.getElementById('simBtnTopToBanFd').addEventListener('click', () => runDeckTopBulkAction('ban_fd', getInputN()));
    document.getElementById('simBtnTopRevealN').addEventListener('click', () => runDeckTopBulkAction('reveal', getInputN()));

    document.getElementById('simBtnRevealNext1').addEventListener('click', revealNextOneCard);
    const clearBtn = document.getElementById('simBtnRevealClear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        excavateCards = [];
        renderExcavateModal(box);
      });
    }

    box.querySelectorAll('[data-ex-inspect]').forEach(el => {
      el.addEventListener('click', () => {
        selectedInstId = el.dataset.exInspect;
        renderDetailPanel();
      });
    });

    box.querySelectorAll('[data-ex]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const act = btn.dataset.ex;
        if (act === 'ss_atk' || act === 'ss_def') {
          const pos = act === 'ss_atk' ? 'atk' : 'def';
          const label = act === 'ss_atk' ? t('翻牌特召(攻)', '翻牌特召(攻)') : t('翻牌特召(守)', '翻牌特召(守)');
          if (autoPlaceMode) {
            const emptyIdx = simState.zones.mmz.findIndex(x => x === null);
            if (emptyIdx === -1) {
              toast(t('主要怪獸區已滿，無法特召', '主要怪兽区已满，无法特召'));
              return;
            }
            commitMutation(s => moveCardInState(s, id, 'mmz', { slotIndex: emptyIdx, position: pos, countSummon: true, actionLabel: label }));
            excavateCards = excavateCards.filter(x => x !== id);
            renderExcavateModal(box);
          } else {
            closeModal();
            requestPlacement(id, ['mmz', 'emz'], { position: pos, countSummon: true, actionLabel: label });
          }
          return;
        }
        if (act === 'set_st') {
          if (autoPlaceMode) {
            const emptySt = simState.zones.stz.findIndex(x => x === null);
            if (emptySt === -1) {
              toast(t('魔陷區已滿', '魔陷区已满'));
              return;
            }
            commitMutation(s => moveCardInState(s, id, 'stz', { slotIndex: emptySt, position: 'facedown_st', actionLabel: t('翻牌覆蓋', '翻牌覆盖') }));
            excavateCards = excavateCards.filter(x => x !== id);
            renderExcavateModal(box);
          } else {
            closeModal();
            requestPlacement(id, ['stz'], { position: 'facedown_st', actionLabel: t('翻牌覆蓋', '翻牌覆盖') });
          }
          return;
        }
        if (act === 'hand') commitMutation(s => moveCardInState(s, id, 'hand', { actionLabel: t('翻牌加手', '翻牌加手') }));
        else if (act === 'gy') commitMutation(s => moveCardInState(s, id, 'gy', { actionLabel: t('翻牌送墓', '翻牌送墓') }));
        else if (act === 'ban') commitMutation(s => moveCardInState(s, id, 'banished', { position: 'atk', actionLabel: t('翻牌除外', '翻牌除外') }));
        else if (act === 'ban_fd') commitMutation(s => moveCardInState(s, id, 'banished', { position: 'facedown_banished', actionLabel: t('翻牌裡側除外', '翻牌里侧除外') }));
        else if (act === 'bottom') {
          commitMutation(s => moveCardInState(s, id, 'deck', { deckPos: 'bottom' }));
          excavateCards = excavateCards.filter(x => x !== id);
        }
        renderExcavateModal(box);
      });
    });

    const settleRemaining = (actionType) => {
      const rest = excavateCards.slice();
      if (rest.length === 0) return;
      commitMutation(s => {
        if (actionType === 'shuffle') {
          s.zones.deck = shuffleArray(s.zones.deck);
          pushLog(s, `[${t('翻牌結算', '翻牌结算')}] ${t(`將剩餘 ${rest.length} 張洗回牌組`, `将剩余 ${rest.length} 张洗回卡组`)}`);
          return;
        }
        rest.forEach(id => {
          if (!s.cards[id]) return;
          if (actionType === 'gy') moveCardInState(s, id, 'gy', { actionLabel: t('翻牌送墓', '翻牌送墓') });
          else if (actionType === 'ban') moveCardInState(s, id, 'banished', { position: 'atk', actionLabel: t('翻牌除外', '翻牌除外') });
          else if (actionType === 'ban_fd') moveCardInState(s, id, 'banished', { position: 'facedown_banished', actionLabel: t('翻牌裡側除外', '翻牌里侧除外') });
          else if (actionType === 'bottom') moveCardInState(s, id, 'deck', { deckPos: 'bottom' });
        });
      });
      excavateCards = [];
      closeModal();
    };

    document.getElementById('simExRestGy').addEventListener('click', () => settleRemaining('gy'));
    document.getElementById('simExRestBan').addEventListener('click', () => settleRemaining('ban'));
    document.getElementById('simExRestBanFd').addEventListener('click', () => settleRemaining('ban_fd'));
    document.getElementById('simExRestBottom').addEventListener('click', () => settleRemaining('bottom'));
    document.getElementById('simExRestShuffle').addEventListener('click', () => settleRemaining('shuffle'));
  }

  // 4. 超量素材管理彈窗
  function renderOverlaysModal(box, hostId) {
    const host = simState.cards[hostId];
    if (!host) {
      closeModal();
      return;
    }
    const mats = host.overlays || [];
    const tilesHtml = mats.length === 0
      ? `<div class="sim-detail-empty">${t('此怪獸目前沒有超量素材', '此怪兽目前没有超量素材')}</div>`
      : mats.map(matId => {
          const mat = simState.cards[matId];
          if (!mat) return '';
          const name = getInstCardName(mat);
          const thumbHtml = mat.isToken || !mat.cardId
            ? `<div class="sim-token-face" style="height:100%;"><div class="sim-token-badge">TOKEN</div></div>`
            : `<img class="sim-zone-card-thumb" src="${getCardPrimaryImg(mat.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(mat.cardId)})">`;
          return `
            <div class="sim-zone-card-tile">
              <div class="sim-zone-card-thumb-wrap" data-ov-inspect="${matId}" style="cursor:pointer;" title="${t('點擊查看完整卡片效果', '点击查看完整卡片效果')}">
                ${thumbHtml}
              </div>
              <div class="sim-zone-card-name">${esc(name)}</div>
              <div class="sim-zone-card-btns">
                <button class="sim-mini-btn" data-ov="gy" data-id="${matId}">${t('拔除送墓', '拔除送墓')}</button>
                <button class="sim-mini-btn" data-ov="ban" data-id="${matId}">${t('拔除除外', '拔除除外')}</button>
                <button class="sim-mini-btn btn-full" data-ov="hand" data-id="${matId}">${t('拔除回手', '拔除回手')}</button>
              </div>
            </div>
          `;
        }).join('');

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${esc(getInstCardName(host))} - ${t('超量素材', '超量素材')} (${mats.length})</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-body">
        <div class="sim-zone-grid">${tilesHtml}</div>
      </div>
      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm" id="simModalDoneBtn">${t('關閉', '关闭')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simModalDoneBtn').addEventListener('click', closeModal);

    box.querySelectorAll('[data-ov-inspect]').forEach(el => {
      el.addEventListener('click', () => {
        selectedInstId = el.dataset.ovInspect;
        renderDetailPanel();
      });
    });

    box.querySelectorAll('[data-ov]').forEach(btn => {
      btn.addEventListener('click', () => {
        const matId = btn.dataset.id;
        const dest = btn.dataset.ov;
        if (dest === 'gy') commitMutation(s => moveCardInState(s, matId, 'gy', { actionLabel: t('拔除素材送墓', '拔除素材送墓') }));
        else if (dest === 'ban') commitMutation(s => moveCardInState(s, matId, 'banished', { actionLabel: t('拔除素材除外', '拔除素材除外') }));
        else if (dest === 'hand') commitMutation(s => moveCardInState(s, matId, 'hand', { actionLabel: t('拔除素材回手', '拔除素材回手') }));
      });
    });
  }

  // 5. 衍生 Token 生成器
  function spawnTokenInState(stateObj, payload, zone, slot, withLog = true) {
    const instId = `tok_${nextSeq++}`;
    stateObj.cards[instId] = {
      instanceId: instId,
      cardId: null,
      isToken: true,
      tokenData: {
        name: payload.name || t('衍生物', '衍生物'),
        atk: Number(payload.atk) || 0,
        def: Number(payload.def) || 0,
        level: Number(payload.level) || 1,
        attr: payload.attr || t('光', '光'),
        race: payload.race || t('戰士', '战士')
      },
      originPool: 'token',
      zone,
      slotIndex: slot,
      position: payload.position || 'atk',
      overlays: [],
      counters: 0,
      usedEffect: false
    };
    stateObj.zones[zone][slot] = instId;
    stateObj.summonCount += 1;
    if (withLog) {
      pushLog(stateObj, `[${t('生成 Token', '生成 Token')}] ${payload.name} -> ${zoneDisplayName(zone, slot)} (${t('召喚數', '召唤数')}: ${stateObj.summonCount})`);
    }
    return true;
  }

  function renderTokenModal(box) {
    box.classList.add('sim-modal-sm');
    const presetsHtml = PRESET_TOKENS.map((p, idx) => `
      <button class="sim-btn sim-btn-sm" data-tok-pre="${idx}">${esc(p.name)} (${p.atk}/${p.def})</button>
    `).join('');

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${t('生成衍生 Token', '生成衍生 Token')}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-body">
        <div class="sim-detail-section-label">${t('常用快速範本', '常用快速范本')}</div>
        <div class="sim-preset-tokens">${presetsHtml}</div>
        <div class="sim-form-grid">
          <div class="sim-form-field full">
            <label>${t('Token 名稱', 'Token 名称')}</label>
            <input type="text" id="tokName" value="${t('衍生物', '衍生物')}">
          </div>
          <div class="sim-form-field">
            <label>${t('攻擊力 (ATK)', '攻击力 (ATK)')}</label>
            <input type="number" id="tokAtk" value="0" min="0" step="100">
          </div>
          <div class="sim-form-field">
            <label>${t('守備力 (DEF)', '守备力 (DEF)')}</label>
            <input type="number" id="tokDef" value="0" min="0" step="100">
          </div>
          <div class="sim-form-field">
            <label>${t('等級 (Level)', '等级 (Level)')}</label>
            <input type="number" id="tokLv" value="1" min="1" max="12">
          </div>
          <div class="sim-form-field">
            <label>${t('表示形式', '表示形式')}</label>
            <select id="tokPos">
              <option value="atk">${t('表側攻擊', '表侧攻击')}</option>
              <option value="def">${t('表側守備', '表侧守备')}</option>
            </select>
          </div>
        </div>
      </div>
      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm" id="simModalCancelBtn">${t('取消', '取消')}</button>
        <button class="sim-btn sim-btn-sm sim-btn-primary" id="simTokenSpawnBtn">${t('特召上場', '特召上场')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simModalCancelBtn').addEventListener('click', closeModal);

    box.querySelectorAll('[data-tok-pre]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = PRESET_TOKENS[Number(btn.dataset.tokPre)];
        document.getElementById('tokName').value = p.name;
        document.getElementById('tokAtk').value = p.atk;
        document.getElementById('tokDef').value = p.def;
        document.getElementById('tokLv').value = p.level;
      });
    });

    document.getElementById('simTokenSpawnBtn').addEventListener('click', () => {
      const payload = {
        name: document.getElementById('tokName').value.trim() || t('衍生物', '衍生物'),
        atk: Number(document.getElementById('tokAtk').value) || 0,
        def: Number(document.getElementById('tokDef').value) || 0,
        level: Number(document.getElementById('tokLv').value) || 1,
        attr: t('光', '光'),
        race: t('衍生', '衍生'),
        position: document.getElementById('tokPos').value
      };
      closeModal();

      if (autoPlaceMode) {
        const emptyIdx = simState.zones.mmz.findIndex(x => x === null);
        if (emptyIdx === -1) {
          toast(t('主要怪獸區已滿，無法生成 Token', '主要怪兽区已满，无法生成 Token'));
          return;
        }
        commitMutation(s => spawnTokenInState(s, payload, 'mmz', emptyIdx));
      } else {
        pendingAction = {
          type: 'token',
          targetZones: ['mmz'],
          tokenPayload: payload,
          promptMsg: `${t('請點擊主要怪獸區空格以放置', '请点击主要怪兽区空格以放置')}：${payload.name}`
        };
        renderAll();
      }
    });
  }

  // 6. LP 生命值調整彈窗
  function renderLpModal(box) {
    box.classList.add('sim-modal-sm');
    const currentLp = simState.lp !== undefined ? simState.lp : 8000;
    const lpStatusClass = currentLp <= 0 ? 'lp-zero' : (currentLp <= 2000 ? 'lp-low' : '');

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${t('LP 生命值調整', 'LP 生命值调整')}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-body">
        <div class="sim-lp-display-box ${lpStatusClass}">
          <span class="sim-lp-label">${t('目前生命值 (LP)', '目前生命值 (LP)')}</span>
          <strong class="sim-lp-value" id="simModalLpValue">${currentLp}</strong>
        </div>

        <div class="sim-detail-section-label">${t('輸入數值調整', '输入数值调整')}</div>
        <div class="sim-lp-custom-row">
          <input type="number" class="sim-search-input sim-lp-custom-input" id="simLpCustomInput" value="${lpCustomAmount}" min="0" step="100">
          <button class="sim-btn sim-btn-sm sim-btn-danger" id="simLpSubCustomBtn">${t('扣除 (-)', '扣除 (-)')}</button>
          <button class="sim-btn sim-btn-sm sim-btn-accent" id="simLpAddCustomBtn">${t('回復 (+)', '回复 (+)')}</button>
          <button class="sim-btn sim-btn-sm" id="simLpSetCustomBtn">${t('設為 (=)', '设为 (=)')}</button>
        </div>

        <div class="sim-lp-utility-row">
          <button class="sim-btn sim-btn-sm sim-btn-danger" id="simLpHalfBtn">${t('減半 (÷2)', '减半 (÷2)')}</button>
          <button class="sim-btn sim-btn-sm sim-btn-primary" id="simLpReset8000Btn">${t('重置 8000', '重置 8000')}</button>
        </div>
      </div>
      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm" id="simModalDoneBtn">${t('關閉', '关闭')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('simModalDoneBtn').addEventListener('click', closeModal);

    const customInput = document.getElementById('simLpCustomInput');
    const readCustomAmount = () => {
      const val = Math.max(0, Math.round(Number(customInput.value) || 0));
      lpCustomAmount = val;
      return val;
    };
    customInput.addEventListener('input', () => {
      const v = Number(customInput.value);
      if (!Number.isNaN(v) && v >= 0) lpCustomAmount = Math.round(v);
    });

    document.getElementById('simLpHalfBtn').addEventListener('click', () => {
      commitMutation(s => {
        const before = s.lp !== undefined ? s.lp : 8000;
        const after = before <= 0 ? 0 : Math.ceil(before / 2);
        s.lp = after;
        pushLog(s, `[${t('LP 減半', 'LP 减半')}] ${before} -> ${after}`, 'system');
      });
    });

    document.getElementById('simLpReset8000Btn').addEventListener('click', () => {
      commitMutation(s => {
        const before = s.lp !== undefined ? s.lp : 8000;
        if (before === 8000) return false;
        s.lp = 8000;
        pushLog(s, `[${t('LP 重置', 'LP 重置')}] ${before} -> 8000`, 'system');
      });
    });

    document.getElementById('simLpSubCustomBtn').addEventListener('click', () => {
      const amt = readCustomAmount();
      if (amt <= 0) return;
      commitMutation(s => {
        const before = s.lp !== undefined ? s.lp : 8000;
        const after = Math.max(0, before - amt);
        s.lp = after;
        pushLog(s, `[${t('LP 扣除', 'LP 扣除')} ${amt}] ${before} -> ${after}`, 'system');
      });
    });

    document.getElementById('simLpAddCustomBtn').addEventListener('click', () => {
      const amt = readCustomAmount();
      if (amt <= 0) return;
      commitMutation(s => {
        const before = s.lp !== undefined ? s.lp : 8000;
        const after = before + amt;
        s.lp = after;
        pushLog(s, `[${t('LP 回復', 'LP 回复')} ${amt}] ${before} -> ${after}`, 'system');
      });
    });

    document.getElementById('simLpSetCustomBtn').addEventListener('click', () => {
      const amt = readCustomAmount();
      commitMutation(s => {
        const before = s.lp !== undefined ? s.lp : 8000;
        if (before === amt) return false;
        s.lp = amt;
        pushLog(s, `[${t('LP 設定', 'LP 设定')}] ${before} -> ${amt}`, 'system');
      });
    });
  }

  // 7. 場上怪獸等級 / 攻守臨時調整彈窗
  function renderStatsModal(box, instId) {
    const inst = simState.cards[instId];
    if (!inst) {
      closeModal();
      return;
    }
    box.classList.add('sim-modal-sm');
    const name = getInstCardName(inst);
    const eff = getEffectiveMonsterStats(inst);
    const lvLabel = eff.isXyz ? t('階級 (Rank)', '阶级 (Rank)') : t('等級 (Level)', '等级 (Level)');

    const minLv = eff.baseLevel === 0 ? 0 : 1;
    const lvSectionHtml = eff.isLink ? '' : `
      <div class="sim-stats-block">
        <div class="sim-detail-section-label">${lvLabel}（${t('原始', '原始')}：${eff.baseLevel}）</div>
        <div class="sim-lp-custom-row">
          <input type="number" class="sim-search-input sim-lp-custom-input" id="simStatLvInput" value="${eff.level}" min="${minLv}" max="13" step="1">
          <button class="sim-btn sim-btn-sm" data-lv-delta="-2">-2</button>
          <button class="sim-btn sim-btn-sm" data-lv-delta="-1">-1</button>
          <button class="sim-btn sim-btn-sm sim-btn-accent" data-lv-delta="1">+1</button>
          <button class="sim-btn sim-btn-sm sim-btn-accent" data-lv-delta="2">+2</button>
        </div>
        <div class="sim-stats-quick-row">
          <button class="sim-mini-btn" data-lv-set="1">1</button>
          <button class="sim-mini-btn" data-lv-set="2">2</button>
          <button class="sim-mini-btn" data-lv-set="4">4</button>
          <button class="sim-mini-btn" data-lv-set="6">6</button>
          <button class="sim-mini-btn" data-lv-set="8">8</button>
          <button class="sim-mini-btn" data-lv-set="${eff.baseLevel}">${t('原星', '原星')}</button>
        </div>
      </div>
    `;

    const defSectionHtml = eff.isLink ? '' : `
      <div class="sim-stats-block">
        <div class="sim-detail-section-label">${t('守備力 (DEF)', '守备力 (DEF)')}（${t('原始', '原始')}：${eff.baseDef}）</div>
        <div class="sim-lp-custom-row">
          <input type="number" class="sim-search-input sim-lp-custom-input" id="simStatDefInput" value="${eff.def}" min="0" step="100">
          <button class="sim-btn sim-btn-sm" data-def-delta="-500">-500</button>
          <button class="sim-btn sim-btn-sm sim-btn-accent" data-def-delta="500">+500</button>
          <button class="sim-btn sim-btn-sm" data-def-set="0">${t('歸 0', '归 0')}</button>
        </div>
      </div>
    `;

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${esc(name)} - ${t('等級 / 攻守調整', '等级 / 攻守调整')}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-body">
        ${lvSectionHtml}
        <div class="sim-stats-block">
          <div class="sim-detail-section-label">${t('攻擊力 (ATK)', '攻击力 (ATK)')}（${t('原始', '原始')}：${eff.baseAtk}）</div>
          <div class="sim-lp-custom-row">
            <input type="number" class="sim-search-input sim-lp-custom-input" id="simStatAtkInput" value="${eff.atk}" min="0" step="100">
            <button class="sim-btn sim-btn-sm" data-atk-delta="-1000">-1000</button>
            <button class="sim-btn sim-btn-sm" data-atk-delta="-500">-500</button>
            <button class="sim-btn sim-btn-sm sim-btn-accent" data-atk-delta="500">+500</button>
            <button class="sim-btn sim-btn-sm sim-btn-accent" data-atk-delta="1000">+1000</button>
          </div>
          <div class="sim-stats-quick-row">
            <button class="sim-mini-btn" id="simStatAtkDouble">×2</button>
            <button class="sim-mini-btn" id="simStatAtkHalf">÷2</button>
            <button class="sim-mini-btn" data-atk-set="0">${t('歸 0', '归 0')}</button>
            <button class="sim-mini-btn" data-atk-set="${eff.baseAtk}">${t('原攻', '原攻')}</button>
          </div>
        </div>
        ${defSectionHtml}
      </div>
      <div class="sim-modal-footer">
        <button class="sim-btn sim-btn-sm" id="simStatResetBtn">${t('還原原值', '还原原值')}</button>
        <button class="sim-btn sim-btn-sm sim-btn-primary" id="simStatApplyBtn">${t('套用調整', '套用调整')}</button>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);

    const lvInput = document.getElementById('simStatLvInput');
    const atkInput = document.getElementById('simStatAtkInput');
    const defInput = document.getElementById('simStatDefInput');

    if (lvInput) {
      box.querySelectorAll('[data-lv-delta]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cur = Number(lvInput.value) || eff.baseLevel;
          lvInput.value = Math.max(1, Math.min(13, cur + Number(btn.dataset.lvDelta)));
        });
      });
      box.querySelectorAll('[data-lv-set]').forEach(btn => {
        btn.addEventListener('click', () => {
          lvInput.value = Number(btn.dataset.lvSet);
        });
      });
    }

    box.querySelectorAll('[data-atk-delta]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = Number(atkInput.value) || 0;
        atkInput.value = Math.max(0, cur + Number(btn.dataset.atkDelta));
      });
    });
    box.querySelectorAll('[data-atk-set]').forEach(btn => {
      btn.addEventListener('click', () => {
        atkInput.value = Number(btn.dataset.atkSet);
      });
    });
    document.getElementById('simStatAtkDouble').addEventListener('click', () => {
      atkInput.value = Math.max(0, Math.round((Number(atkInput.value) || 0) * 2));
    });
    document.getElementById('simStatAtkHalf').addEventListener('click', () => {
      atkInput.value = Math.max(0, Math.floor((Number(atkInput.value) || 0) / 2));
    });

    if (defInput) {
      box.querySelectorAll('[data-def-delta]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cur = Number(defInput.value) || 0;
          defInput.value = Math.max(0, cur + Number(btn.dataset.defDelta));
        });
      });
      box.querySelectorAll('[data-def-set]').forEach(btn => {
        btn.addEventListener('click', () => {
          defInput.value = Number(btn.dataset.defSet);
        });
      });
    }

    document.getElementById('simStatResetBtn').addEventListener('click', () => {
      commitMutation(s => {
        if (!s.cards[instId]) return false;
        s.cards[instId].customStats = null;
        pushLog(s, `[${t('還原數值', '还原数值')}] ${name}`, 'system');
      });
      closeModal();
    });

    document.getElementById('simStatApplyBtn').addEventListener('click', () => {
      const rawLv = lvInput ? Number(lvInput.value) : null;
      const nextLv = lvInput ? Math.max(minLv, Math.min(13, (rawLv === null || Number.isNaN(rawLv) || lvInput.value === '') ? eff.baseLevel : Math.round(rawLv))) : null;
      const nextAtk = Math.max(0, Math.round(Number(atkInput.value) || 0));
      const nextDef = defInput ? Math.max(0, Math.round(Number(defInput.value) || 0)) : null;

      const lvChanged = !eff.isLink && nextLv !== eff.baseLevel;
      const atkChanged = nextAtk !== eff.baseAtk;
      const defChanged = !eff.isLink && nextDef !== eff.baseDef;

      commitMutation(s => {
        const c = s.cards[instId];
        if (!c) return false;
        if (!lvChanged && !atkChanged && !defChanged) {
          c.customStats = null;
          pushLog(s, `[${t('還原數值', '还原数值')}] ${name}`, 'system');
          return true;
        }
        c.customStats = {
          level: lvChanged ? nextLv : null,
          atk: atkChanged ? nextAtk : null,
          def: defChanged ? nextDef : null
        };
        const summary = [];
        if (lvChanged) summary.push(`${eff.isXyz ? 'RANK' : 'LV'} ${nextLv}`);
        if (atkChanged) summary.push(`ATK ${nextAtk}`);
        if (defChanged) summary.push(`DEF ${nextDef}`);
        pushLog(s, `[${t('數值調整', '数值调整')}] ${name} -> ${summary.join(' / ')}`);
      });
      closeModal();
    });
  }

  // ================= MD 風格「選登場格子 + 選表側攻擊 / 守備表示」共用互動組件 =================
  function getCardAtkDefLabels(inst, tokenPayload = null) {
    if (tokenPayload) {
      return { atk: String(tokenPayload.atk ?? 0), def: String(tokenPayload.def ?? 0) };
    }
    if (!inst) return { atk: '0', def: '0' };
    if (inst.isToken && inst.tokenData) {
      return { atk: String(inst.tokenData.atk ?? 0), def: String(inst.tokenData.def ?? 0) };
    }
    const app = getApp();
    const meta = getCardMeta(inst.cardId);
    if (!meta || !meta.data) return { atk: '0', def: '0' };
    const atk = app && app.formatCardAtk ? app.formatCardAtk(meta) : (meta.data.atk >= 0 ? String(meta.data.atk) : '?');
    const def = app && app.formatCardDef ? app.formatCardDef(meta) : (meta.data.def >= 0 ? String(meta.data.def) : '?');
    return { atk, def };
  }

  function renderMdSlotPosWidgetHtml(cfg) {
    const {
      stage, // 'pick_slot' | 'pick_pos'
      inst,
      tokenPayload,
      cardName,
      allowedZones, // ['mmz'] | ['emz', 'mmz'] | ['stz']
      freeingSet, // Set of instIds vacating slots
      chosenZone,
      chosenSlot,
      allowFaceDownDef,
      showBackBtn,
      backBtnLabel
    } = cfg;

    const freeIds = freeingSet || new Set();
    const linkedSlots = computeLinkedSlots(simState);

    if (stage === 'pick_slot') {
      const isStMode = allowedZones.length === 1 && allowedZones[0] === 'stz';

      const buildCell = (zone, slot, label, extraTag = '') => {
        const occId = simState.zones[zone][slot];
        const isAllowedZone = allowedZones.includes(zone);
        const isFreeing = Boolean(occId && freeIds.has(occId));
        const isSelectable = isAllowedZone && (occId === null || isFreeing);
        const isLinked = !isStMode && linkedSlots.has(`${zone}:${slot}`);
        const occInst = occId ? simState.cards[occId] : null;
        const occName = occInst ? getInstCardName(occInst) : '';

        let inner = '';
        if (occInst) {
          const thumb = occInst.isToken
            ? `<div class="sim-token-face" style="height:100%;"><div class="sim-token-badge">TOKEN</div></div>`
            : ((occInst.position === 'facedown_def' || occInst.position === 'facedown_st')
              ? `<div class="sim-card-back"></div>`
              : `<img class="sim-md-slot-occ-img" src="${getCardPrimaryImg(occInst.cardId)}" alt="${esc(occName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(occInst.cardId)})">`);
          inner = `
            <div class="sim-md-slot-occ ${isFreeing ? 'is-freeing' : ''}">
              ${thumb}
            </div>
          `;
        }

        const badgeList = [];
        if (isFreeing) badgeList.push(`<span class="sim-md-slot-tag tag-free">${t('素材空出', '素材空出')}</span>`);
        else if (isSelectable && isLinked) badgeList.push(`<span class="sim-md-slot-tag tag-link">${t('箭頭指向', '箭头指向')}</span>`);
        else if (extraTag) badgeList.push(`<span class="sim-md-slot-tag">${esc(extraTag)}</span>`);

        const cls = [
          'sim-md-slot-cell',
          isSelectable ? 'is-selectable' : 'is-disabled',
          isLinked ? 'is-linked' : ''
        ].join(' ');

        return `
          <button type="button" class="${cls}" ${isSelectable ? `data-md-pick-slot="${zone}:${slot}"` : 'disabled'} title="${occName ? `${label}：${esc(occName)}` : label}">
            ${inner}
            <span class="sim-md-slot-name">${esc(label)}</span>
            ${badgeList.join('')}
          </button>
        `;
      };

      let gridHtml = '';
      if (isStMode) {
        gridHtml = `
          <div class="sim-md-slot-map">
            <div class="sim-md-slot-row">
              ${[0, 1, 2, 3, 4].map(i => buildCell('stz', i, `S${i + 1}`, i === 0 ? t('左P', '左P') : (i === 4 ? t('右P', '右P') : ''))).join('')}
            </div>
          </div>
        `;
      } else {
        gridHtml = `
          <div class="sim-md-slot-map">
            <div class="sim-md-slot-row">
              <div class="sim-md-slot-spacer"></div>
              ${buildCell('emz', 0, 'EMZ 1')}
              <div class="sim-md-slot-spacer"></div>
              ${buildCell('emz', 1, 'EMZ 2')}
              <div class="sim-md-slot-spacer"></div>
            </div>
            <div class="sim-md-slot-row">
              ${[0, 1, 2, 3, 4].map(i => buildCell('mmz', i, `M${i + 1}`)).join('')}
            </div>
          </div>
        `;
      }

      return `
        <div class="sim-md-placement-box">
          <div class="sim-md-placement-header">
            <span class="sim-md-placement-title">${t('請點選', '请点选')}「<strong>${esc(cardName)}</strong>」${isStMode ? t('要放置的魔陷格', '要放置的魔陷格') : t('要登場的怪獸格', '要登场的怪兽格')}</span>
            ${showBackBtn ? `<button type="button" class="sim-mini-btn" data-md-back="1">${esc(backBtnLabel || t('返回重選', '返回重选'))}</button>` : ''}
          </div>
          ${gridHtml}
        </div>
      `;
    }

    // stage === 'pick_pos'：Master Duel 經典雙大卡直立攻擊 vs 橫置守備選擇介面
    const stats = getCardAtkDefLabels(inst, tokenPayload);
    const faceHtml = tokenPayload || (inst && inst.isToken)
      ? `<div class="sim-token-face" style="width:100%;height:100%;"><div class="sim-token-badge">TOKEN</div><div class="sim-token-stats">${esc(stats.atk)}/${esc(stats.def)}</div></div>`
      : `<img class="sim-md-pos-img" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(cardName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(inst.cardId)})">`;

    const fdCardHtml = allowFaceDownDef ? `
      <button type="button" class="sim-md-pos-card-btn" data-md-pick-pos="facedown_def">
        <div class="sim-md-pos-art-stage">
          <div class="sim-md-pos-card is-horizontal">
            <div class="sim-card-back" style="width:100%;height:100%;border-radius:5px;"></div>
          </div>
        </div>
        <div class="sim-md-pos-label">${t('裡側守備表示', '里侧守备表示')}</div>
        <div class="sim-md-pos-stat">DEF ${esc(stats.def)}</div>
      </button>
    ` : '';

    return `
      <div class="sim-md-placement-box">
        <div class="sim-md-placement-header">
          <span class="sim-md-placement-title">${t('請選擇', '请选择')}「<strong>${esc(cardName)}</strong>」${t('的表示形式', '的表示形式')}（${t('位置', '位置')}：<strong>${esc(zoneDisplayName(chosenZone, chosenSlot))}</strong>）</span>
          <button type="button" class="sim-mini-btn" data-md-repick-slot="1">${t('重選格子', '重选格子')}</button>
        </div>
        <div class="sim-md-pos-cards">
          <button type="button" class="sim-md-pos-card-btn is-atk" data-md-pick-pos="atk">
            <div class="sim-md-pos-art-stage">
              <div class="sim-md-pos-card is-vertical">${faceHtml}</div>
            </div>
            <div class="sim-md-pos-label">${t('表側攻擊表示', '表侧攻击表示')}</div>
            <div class="sim-md-pos-stat">ATK ${esc(stats.atk)}</div>
          </button>
          <button type="button" class="sim-md-pos-card-btn is-def" data-md-pick-pos="def">
            <div class="sim-md-pos-art-stage">
              <div class="sim-md-pos-card is-horizontal">${faceHtml}</div>
            </div>
            <div class="sim-md-pos-label">${t('表側守備表示', '表侧守备表示')}</div>
            <div class="sim-md-pos-stat">DEF ${esc(stats.def)}</div>
          </button>
          ${fdCardHtml}
        </div>
      </div>
    `;
  }

  // 獨立盤面手動特殊召喚選格後的「選擇表側攻擊 / 守備表示」彈窗
  function openPickPosModal(instId, zone, slot, opts = {}, triggerOpts = {}) {
    if (!simState || !simState.cards[instId]) return;
    pickPosState = { instId, zone, slot, opts, triggerOpts };
    openModal({ type: 'pickPos', instId });
  }

  function renderPickPosModal(box) {
    if (!pickPosState || !simState || !simState.cards[pickPosState.instId]) {
      closeModal();
      return;
    }
    box.classList.add('sim-modal-md-pos');
    const st = pickPosState;
    const inst = simState.cards[st.instId];
    const cardName = getInstCardName(inst);

    const widgetHtml = renderMdSlotPosWidgetHtml({
      stage: 'pick_pos',
      inst,
      cardName,
      allowedZones: ['mmz', 'emz'],
      chosenZone: st.zone,
      chosenSlot: st.slot,
      allowFaceDownDef: false
    });

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${t('特殊召喚 - 選擇表示形式', '特殊召唤 - 选择表示形式')}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>
      <div class="sim-modal-body">
        ${widgetHtml}
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);

    const repickBtn = box.querySelector('[data-md-repick-slot]');
    if (repickBtn) {
      repickBtn.addEventListener('click', () => {
        const flags = getCardTypeFlags(inst);
        const zOrder = flags.isExtra ? (flags.isLink ? ['emz', 'mmz'] : ['mmz', 'emz']) : ['mmz'];
        const savedOpts = { ...st.opts, forceManual: true, triggerOpts: st.triggerOpts };
        closeModal();
        requestSpecialSummonWithPrompt(inst.instanceId, zOrder, savedOpts);
      });
    }

    box.querySelectorAll('[data-md-pick-pos]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = btn.dataset.mdPickPos;
        const targetId = st.instId;
        const targetZone = st.zone;
        const targetSlot = st.slot;
        const moveOpts = st.opts || {};
        const trigOpts = st.triggerOpts || { summonKind: 'ss' };
        const posSuffix = pos === 'def' ? t('(守)', '(守)') : t('(攻)', '(攻)');
        closeModal();
        selectedInstId = targetId;
        commitMutation(s => moveCardInState(s, targetId, targetZone, {
          ...moveOpts,
          slotIndex: targetSlot,
          position: pos,
          countSummon: true,
          actionLabel: `${moveOpts.actionLabel || t('特殊召喚', '特殊召唤')}${posSuffix}`
        }), trigOpts);
      });
    });
  }

  // 8. 額外牌組 / 儀式怪獸 MD 風格正規召喚選素材彈窗 (選素材 -> 選登場格子 -> 選攻守表示)
  function getFieldCandidateIds(excludeId) {
    const out = [];
    simState.zones.emz.forEach(id => { if (id && id !== excludeId && simState.cards[id]) out.push(id); });
    simState.zones.mmz.forEach(id => { if (id && id !== excludeId && simState.cards[id]) out.push(id); });
    simState.zones.stz.forEach(id => { if (id && id !== excludeId && simState.cards[id]) out.push(id); });
    if (simState.zones.field && simState.zones.field !== excludeId && simState.cards[simState.zones.field]) {
      out.push(simState.zones.field);
    }
    return out;
  }

  function openSummonMaterialModal(targetInstId, opts = {}) {
    if (!simState || !simState.cards[targetInstId]) return;
    const inst = simState.cards[targetInstId];
    const flags = getCardTypeFlags(inst);
    let mechanic = 'ss';
    if (flags.isLink) mechanic = 'link';
    else if (flags.isSynchro) mechanic = 'synchro';
    else if (flags.isXyz) mechanic = 'xyz';
    else if (flags.isFusion) mechanic = 'fusion';
    else if (flags.isRitual) mechanic = 'ritual';

    const defaultTab = (mechanic === 'fusion' || mechanic === 'ritual') ? 'field_hand' : 'field';
    const defaultDest = mechanic === 'xyz' ? 'overlay' : 'gy';

    summonMatState = {
      targetInstId,
      mechanic,
      stage: 'pick_mat', // 'pick_mat' | 'pick_slot' | 'pick_pos'
      skipMaterials: false,
      chosenZone: null,
      chosenSlot: null,
      sourceTab: defaultTab,
      pickedIds: [],
      matDest: defaultDest,
      inheritOverlays: true,
      searchQuery: '',
      afterResolveStToGyId: opts.afterResolveStToGyId || null
    };
    openModal({ type: 'summonMat', targetInstId });
  }

  function getMaterialCandidateBadge(inst) {
    if (!inst) return '';
    const zLabel = zoneDisplayName(inst.zone, inst.slotIndex);
    const flags = getCardTypeFlags(inst);
    if (!flags.isMonster) return zLabel;
    if (inst.position === 'facedown_def') return `${zLabel} · ${t('裡側', '里侧')}`;
    const eff = getEffectiveMonsterStats(inst);
    if (eff.isLink) {
      const m = !inst.isToken ? getCardMeta(inst.cardId) : null;
      return `${zLabel} · LINK-${(m && m.data && m.data.level) || 1}`;
    }
    if (eff.isXyz) {
      return `${zLabel} · R${eff.level}`;
    }
    return `${zLabel} · LV${eff.level}${flags.isTuner ? ` · ${t('協調', '调整')}` : ''}`;
  }

  function renderSummonMaterialModal(box) {
    if (!summonMatState || !simState) {
      closeModal();
      return;
    }
    const st = summonMatState;
    const targetInst = simState.cards[st.targetInstId];
    if (!targetInst) {
      closeModal();
      return;
    }

    st.pickedIds = st.pickedIds.filter(id => id !== st.targetInstId && Boolean(simState.cards[id]));
    const targetName = getInstCardName(targetInst);
    const targetMeta = getCardMeta(targetInst.cardId);
    const targetLv = (targetMeta && targetMeta.data && Number(targetMeta.data.level)) || 1;
    const parsed = parseCardClauses(targetInst, 'monster');

    const mechMap = {
      link: t('連結召喚', '连接召唤'),
      synchro: t('同步召喚', '同调召唤'),
      xyz: t('超量召喚', '超量召唤'),
      fusion: t('融合召喚', '融合召唤'),
      ritual: t('儀式召喚', '仪式召唤'),
      ss: t('選素材特召', '选素材特召')
    };
    const mechLabel = mechMap[st.mechanic] || mechMap.ss;
    const allowedZones = st.mechanic === 'ritual' ? ['mmz'] : ['emz', 'mmz'];

    const finalizeMaterialSummon = (destZone, destSlot, finalPos) => {
      const matIds = st.skipMaterials ? [] : st.pickedIds.slice();
      const afterStToGy = st.afterResolveStToGyId;
      const usedDeckMat = matIds.some(id => simState.cards[id] && simState.cards[id].zone === 'deck');
      const targetId = st.targetInstId;
      const mechanic = st.mechanic;
      const matDest = st.matDest;
      const inheritOv = st.inheritOverlays;

      closeModal();
      selectedInstId = targetId;

      commitMutation(s => {
        const matNames = [];
        const overlayQueue = [];

        if (matDest === 'overlay' && matIds.length > 0) {
          matIds.forEach(mid => {
            const m = s.cards[mid];
            if (!m) return;
            matNames.push(getInstCardName(m));
            if (m.isToken) {
              detachFromCurrentZone(s, mid);
              delete s.cards[mid];
              return;
            }
            const subOvs = (inheritOv && Array.isArray(m.overlays)) ? m.overlays.slice() : [];
            if (inheritOv && Array.isArray(m.overlays)) {
              m.overlays = [];
            } else {
              releaseOverlaysToGyIfLeavingField(s, m, 'overlay');
            }
            detachFromCurrentZone(s, mid);
            overlayQueue.push(mid, ...subOvs);
          });
        } else {
          matIds.forEach(mid => {
            const m = s.cards[mid];
            if (!m) return;
            matNames.push(getInstCardName(m));
            if (matDest === 'banished') {
              moveCardInState(s, mid, 'banished', { position: 'atk', actionLabel: `${mechLabel}${t('素材除外', '素材除外')}` });
            } else if (matDest === 'deck') {
              moveCardInState(s, mid, 'deck', { deckPos: 'shuffle', actionLabel: `${mechLabel}${t('素材回牌組', '素材回卡组')}` });
            } else {
              moveCardInState(s, mid, 'gy', { actionLabel: `${mechLabel}${t('素材送墓', '素材送墓')}` });
            }
          });
        }

        const sumLabel = matNames.length > 0
          ? `${mechLabel} (${t('素材', '素材')}: ${matNames.join('、')})`
          : mechLabel;

        moveCardInState(s, targetId, destZone, {
          slotIndex: destSlot,
          position: finalPos,
          countSummon: true,
          actionLabel: sumLabel
        });

        if (overlayQueue.length > 0 && s.cards[targetId]) {
          const host = s.cards[targetId];
          if (!Array.isArray(host.overlays)) host.overlays = [];
          overlayQueue.forEach(oid => {
            const oc = s.cards[oid];
            if (!oc || oc.isToken) return;
            oc.zone = 'overlay';
            oc.slotIndex = null;
            oc.position = 'atk';
            oc.usedEffect = false;
            oc.usedClauses = [];
            oc.faceUpUsedClauses = [];
            oc.counters = 0;
            oc.negated = false;
            oc.extraFaceUp = false;
            oc.customStats = null;
            host.overlays.push(oid);
          });
        }

        if (usedDeckMat) {
          s.zones.deck = shuffleArray(s.zones.deck);
        }

        if (afterStToGy && s.cards[afterStToGy] && ['stz', 'field'].includes(s.cards[afterStToGy].zone)) {
          moveCardInState(s, afterStToGy, 'gy', { actionLabel: t('效果結算送墓', '效果结算送墓') });
        }
      }, { summonKind: mechanic });
    };

    // 子階段 2 & 3：選擇登場怪獸格 -> 選擇表側攻擊 / 表側守備表示
    if (st.stage === 'pick_slot' || st.stage === 'pick_pos') {
      const matIds = st.skipMaterials ? [] : st.pickedIds.slice();
      const widgetHtml = renderMdSlotPosWidgetHtml({
        stage: st.stage,
        inst: targetInst,
        cardName: targetName,
        allowedZones,
        freeingSet: new Set(matIds),
        chosenZone: st.chosenZone,
        chosenSlot: st.chosenSlot,
        allowFaceDownDef: false,
        showBackBtn: true,
        backBtnLabel: t('返回重選素材', '返回重选素材')
      });

      box.innerHTML = `
        <div class="sim-modal-header">
          <div class="sim-modal-title">${esc(mechLabel)} - ${esc(targetName)}</div>
          <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
        </div>
        <div class="sim-modal-body">
          ${widgetHtml}
        </div>
      `;

      document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);

      const backMatBtn = box.querySelector('[data-md-back]');
      if (backMatBtn) {
        backMatBtn.addEventListener('click', () => {
          st.stage = 'pick_mat';
          renderSummonMaterialModal(box);
        });
      }

      const repickSlotBtn = box.querySelector('[data-md-repick-slot]');
      if (repickSlotBtn) {
        repickSlotBtn.addEventListener('click', () => {
          st.stage = 'pick_slot';
          renderSummonMaterialModal(box);
        });
      }

      box.querySelectorAll('[data-md-pick-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [z, sl] = btn.dataset.mdPickSlot.split(':');
          const slotNum = Number(sl);
          if (st.mechanic === 'link') {
            finalizeMaterialSummon(z, slotNum, 'atk');
          } else {
            st.chosenZone = z;
            st.chosenSlot = slotNum;
            st.stage = 'pick_pos';
            renderSummonMaterialModal(box);
          }
        });
      });

      box.querySelectorAll('[data-md-pick-pos]').forEach(btn => {
        btn.addEventListener('click', () => {
          finalizeMaterialSummon(st.chosenZone, st.chosenSlot, btn.dataset.mdPickPos);
        });
      });
      return;
    }

    // 子階段 1：選擇素材
    const pickedInsts = st.pickedIds.map(id => simState.cards[id]).filter(Boolean);
    let progressText = '';
    let isReady = false;

    if (st.mechanic === 'link') {
      const ev = evaluateLinkRatingProgress(pickedInsts, targetLv);
      isReady = ev.exactMatch && pickedInsts.length > 0;
      progressText = `${t('連結值合計', '连接值合计')}：${ev.displaySum} / LINK-${targetLv}`;
    } else if (st.mechanic === 'synchro') {
      const sumLv = pickedInsts.reduce((acc, c) => {
        const eff = getEffectiveMonsterStats(c);
        return acc + (eff.isLink || eff.isXyz ? 0 : (Number(eff.level) || 0));
      }, 0);
      const hasTuner = pickedInsts.some(c => getCardTypeFlags(c).isTuner);
      isReady = sumLv === targetLv && hasTuner && pickedInsts.length >= 2;
      progressText = `${t('等級合計', '等级合计')}：${sumLv} / LV ${targetLv}（${hasTuner ? t('含協調', '含调整') : t('未選協調', '未选调整')}）`;
    } else if (st.mechanic === 'xyz') {
      isReady = pickedInsts.length >= 1;
      progressText = `${t('已選疊放素材', '已选叠放素材')}：${pickedInsts.length} ${t('張', '张')}（RANK ${targetLv}）`;
    } else if (st.mechanic === 'ritual') {
      const sumLv = pickedInsts.reduce((acc, c) => acc + (Number(getEffectiveMonsterStats(c).level) || 0), 0);
      isReady = sumLv >= targetLv && pickedInsts.length >= 1;
      progressText = `${t('解放等級合計', '解放等级合计')}：${sumLv} / LV ${targetLv}+`;
    } else {
      isReady = pickedInsts.length >= 2;
      progressText = `${t('已選素材', '已选素材')}：${pickedInsts.length} ${t('張', '张')}`;
    }

    const fieldIds = getFieldCandidateIds(st.targetInstId);
    const handIds = simState.zones.hand.filter(id => id !== st.targetInstId);
    const gyIds = simState.zones.gy.slice().reverse().filter(id => id !== st.targetInstId);
    const banIds = simState.zones.banished.slice().reverse().filter(id => id !== st.targetInstId);
    const deckIds = simState.zones.deck.slice().sort((a, b) => (simState.cards[a].cardId || 0) - (simState.cards[b].cardId || 0));
    const extraIds = simState.zones.extra.filter(id => id !== st.targetInstId);

    const sourceTabs = (st.mechanic === 'fusion' || st.mechanic === 'ritual')
      ? [
          { key: 'field_hand', label: `${t('場上+手牌', '场上+手牌')} (${fieldIds.length + handIds.length})` },
          { key: 'gy', label: `${t('墓地', '墓地')} (${gyIds.length})` },
          { key: 'banished', label: `${t('除外', '除外')} (${banIds.length})` },
          { key: 'deck', label: `${t('牌組', '卡组')} (${deckIds.length})` },
          { key: 'extra', label: `${t('額外', '额外')} (${extraIds.length})` }
        ]
      : [
          { key: 'field', label: `${t('場上', '场上')} (${fieldIds.length})` },
          { key: 'hand', label: `${t('手牌', '手牌')} (${handIds.length})` },
          { key: 'gy', label: `${t('墓地', '墓地')} (${gyIds.length})` },
          { key: 'banished', label: `${t('除外', '除外')} (${banIds.length})` }
        ];

    let currentPool = [];
    if (st.sourceTab === 'field') currentPool = fieldIds;
    else if (st.sourceTab === 'field_hand') currentPool = [...fieldIds, ...handIds];
    else if (st.sourceTab === 'hand') currentPool = handIds;
    else if (st.sourceTab === 'gy') currentPool = gyIds;
    else if (st.sourceTab === 'banished') currentPool = banIds;
    else if (st.sourceTab === 'deck') currentPool = deckIds;
    else if (st.sourceTab === 'extra') currentPool = extraIds;

    if (st.searchQuery.trim()) {
      const q = st.searchQuery.trim().toLowerCase();
      currentPool = currentPool.filter(id => getInstCardName(simState.cards[id]).toLowerCase().includes(q));
    }

    const totalSubOverlays = st.matDest === 'overlay'
      ? pickedInsts.reduce((acc, c) => acc + ((c.overlays && c.overlays.length) || 0), 0)
      : 0;

    const pickedChipsHtml = st.pickedIds.length === 0
      ? `<span class="sim-guide-muted">${t('請從下方點選要作為素材的卡片...', '请从下方点选要作为素材的卡片...')}</span>`
      : st.pickedIds.map((pid, idx) => {
          const pc = simState.cards[pid];
          return `<button type="button" class="sim-picked-mat-chip" data-unpick-mat="${pid}" title="${t('點擊移除此素材', '点击移除此素材')}">#${idx + 1} ${esc(getInstCardName(pc))} ✕</button>`;
        }).join('');

    const tilesHtml = currentPool.length === 0
      ? `<div class="sim-detail-empty">${t('此區域目前沒有可選取的素材卡片', '此区域目前没有可选取的素材卡片')}</div>`
      : currentPool.map(id => {
          const c = simState.cards[id];
          const cName = getInstCardName(c);
          const pickIdx = st.pickedIds.indexOf(id);
          const badge = getMaterialCandidateBadge(c);
          const thumb = c.isToken
            ? `<div class="sim-token-face" style="height:100%;"><div class="sim-token-badge">TOKEN</div><div class="sim-token-stats">${esc(c.tokenData.atk)}/${esc(c.tokenData.def)}</div></div>`
            : `<img class="sim-zone-card-thumb" src="${getCardPrimaryImg(c.cardId)}" alt="${esc(cName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(c.cardId)})">`;
          return `
            <div class="sim-zone-card-tile ${pickIdx !== -1 ? 'is-picked' : ''}" data-mat-pick="${id}" style="cursor:pointer;">
              <div class="sim-zone-card-thumb-wrap">
                ${thumb}
                <span class="sim-card-tag sim-tag-mat-meta" style="bottom:4px;left:4px;">${esc(badge)}</span>
                ${pickIdx !== -1 ? `<span class="sim-card-tag sim-tag-overlay" style="top:4px;right:4px;">#${pickIdx + 1}</span>` : ''}
              </div>
              <div class="sim-zone-card-name" title="${esc(cName)}">${esc(cName)}</div>
            </div>
          `;
        }).join('');

    const destOptionsHtml = st.mechanic === 'xyz'
      ? `
        <button type="button" class="sim-mini-btn ${st.matDest === 'overlay' ? 'is-active' : ''}" data-mat-dest="overlay">${t('疊放為素材', '叠放为素材')}</button>
        <button type="button" class="sim-mini-btn ${st.matDest === 'gy' ? 'is-active' : ''}" data-mat-dest="gy">${t('送去墓地', '送去墓地')}</button>
      `
      : `
        <button type="button" class="sim-mini-btn ${st.matDest === 'gy' ? 'is-active' : ''}" data-mat-dest="gy">${t('送墓', '送墓')}</button>
        <button type="button" class="sim-mini-btn ${st.matDest === 'banished' ? 'is-active' : ''}" data-mat-dest="banished">${t('除外', '除外')}</button>
        <button type="button" class="sim-mini-btn ${st.matDest === 'deck' ? 'is-active' : ''}" data-mat-dest="deck">${t('洗回牌組', '洗回卡组')}</button>
      `;

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title">${esc(mechLabel)} - ${esc(targetName)}</div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>

      <div class="sim-guide-hero">
        <img class="sim-guide-hero-thumb" src="${getCardPrimaryImg(targetInst.cardId)}" alt="${esc(targetName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(targetInst.cardId)})">
        <div class="sim-guide-hero-info">
          <div class="sim-guide-req-line">${esc(parsed.summonReq || t('請選擇召喚所需素材卡片', '请选择召唤所需素材卡片'))}</div>
          <div class="sim-guide-progress-row">
            <span class="sim-guide-progress-pill ${isReady ? 'is-ready' : ''}">${esc(progressText)}</span>
            ${totalSubOverlays > 0 ? `
              <label class="sim-guide-check-label">
                <input type="checkbox" id="simMatInheritOv" ${st.inheritOverlays ? 'checked' : ''}>
                <span>${t('繼承原超量素材', '继承原超量素材')} (${totalSubOverlays})</span>
              </label>
            ` : ''}
          </div>
          <div class="sim-picked-mat-bar">${pickedChipsHtml}</div>
        </div>
      </div>

      <div class="sim-modal-toolbar sim-mat-toolbar">
        <div class="sim-mat-tab-group">
          ${sourceTabs.map(tb => `<button type="button" class="sim-btn sim-btn-sm ${st.sourceTab === tb.key ? 'sim-btn-accent' : ''}" data-mat-tab="${tb.key}">${esc(tb.label)}</button>`).join('')}
        </div>
        ${['deck', 'gy', 'extra'].includes(st.sourceTab) ? `<input type="text" class="sim-search-input" id="simMatSearchInput" style="max-width:190px;height:28px;" placeholder="${t('搜尋素材卡名...', '搜索素材卡名...')}" value="${esc(st.searchQuery)}">` : ''}
      </div>

      <div class="sim-modal-body">
        <div class="sim-zone-grid">${tilesHtml}</div>
      </div>

      <div class="sim-modal-footer sim-mat-footer">
        <div class="sim-mat-options-group">
          <span class="sim-mat-opt-label">${t('素材去向', '素材去向')}：</span>
          ${destOptionsHtml}
        </div>
        <div class="sim-mat-confirm-group">
          <button type="button" class="sim-btn sim-btn-sm" id="simMatDirectBtn" title="${t('不消耗素材，直接選擇登場格子與表示形式', '不消耗素材，直接选择登场格子与表示形式')}">${t('無素材直出', '无素材直出')}</button>
          <button type="button" class="sim-btn sim-btn-sm sim-btn-primary" id="simMatConfirmBtn" ${st.pickedIds.length === 0 ? 'disabled' : ''}>${t('下一步：選格子', '下一步：选格子')} (${st.pickedIds.length})</button>
        </div>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', closeModal);

    const inhCb = document.getElementById('simMatInheritOv');
    if (inhCb) {
      inhCb.addEventListener('change', (e) => {
        st.inheritOverlays = e.target.checked;
      });
    }

    const sInp = document.getElementById('simMatSearchInput');
    bindImeSafeSearchInput(sInp, (val, selStart, selEnd) => {
      st.searchQuery = val;
      renderSummonMaterialModal(box);
      restoreSearchInputFocus('simMatSearchInput', selStart, selEnd);
    });

    box.querySelectorAll('[data-mat-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.sourceTab = btn.dataset.matTab;
        st.searchQuery = '';
        renderSummonMaterialModal(box);
      });
    });

    box.querySelectorAll('[data-mat-dest]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.matDest = btn.dataset.matDest;
        renderSummonMaterialModal(box);
      });
    });

    box.querySelectorAll('[data-unpick-mat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.unpickMat;
        st.pickedIds = st.pickedIds.filter(x => x !== pid);
        renderSummonMaterialModal(box);
      });
    });

    box.querySelectorAll('[data-mat-pick]').forEach(tile => {
      tile.addEventListener('click', () => {
        const pid = tile.dataset.matPick;
        selectedInstId = pid;
        renderDetailPanel();
        const idx = st.pickedIds.indexOf(pid);
        if (idx !== -1) st.pickedIds.splice(idx, 1);
        else st.pickedIds.push(pid);
        renderSummonMaterialModal(box);
      });
    });

    const goPickSlot = (skipMaterials) => {
      const matIds = skipMaterials ? [] : st.pickedIds.slice();
      const freeSet = new Set(matIds);
      const hasAnyAvailableSlot = allowedZones.some(z =>
        simState.zones[z].some(occ => occ === null || freeSet.has(occ))
      );
      if (!hasAnyAvailableSlot) {
        toast(t('目標怪獸區已滿，請包含場上怪獸作為素材或先騰出空格', '目标怪兽区已满，请包含场上怪兽作为素材或先腾出空格'));
        return;
      }
      st.skipMaterials = skipMaterials;
      st.stage = 'pick_slot';
      renderSummonMaterialModal(box);
    };

    document.getElementById('simMatDirectBtn').addEventListener('click', () => goPickSlot(true));
    document.getElementById('simMatConfirmBtn').addEventListener('click', () => goPickSlot(false));
  }

  // 9. MD 風格「發動效果」智慧引導視窗 & 內嵌條件選卡器 & 選格/選攻守 & 多時點佇列
  function initEffectGuideClauseState(st, inst, parsed, clauseIdx, bulletIdx = -99) {
    const safeIdx = Math.max(0, Math.min(clauseIdx, Math.max(0, parsed.clauses.length - 1)));
    const cl = parsed.clauses[safeIdx] || null;
    st.clauseIdx = safeIdx;
    if (bulletIdx === -99) {
      if (cl && cl.bullets && cl.bullets.length > 0) {
        const firstUnlockedB = cl.bullets.findIndex((_, bIdx) => !getClauseOptStatus(simState, inst, parsed, safeIdx, bIdx).isLocked);
        st.bulletIdx = firstUnlockedB !== -1 ? firstUnlockedB : 0;
      } else {
        st.bulletIdx = -1;
      }
    } else {
      st.bulletIdx = bulletIdx;
    }
    st.steps = cl ? buildClauseSmartSteps(inst, cl, st.bulletIdx) : [];
    st.activeStepIdx = 0;
    st.completedSteps = {};
    st.stepPickCounts = {};
    st.pendingPlacement = null;
    st.showAllFallback = false;
    st.searchQuery = '';
    st.pickerZone = null;
    syncPickerDefaultZone(st, inst);
  }

  function getCandidatesForGuideZone(zoneKey, sourceInst) {
    if (!simState) return [];
    if (zoneKey === 'deck') {
      return simState.zones.deck.slice().sort((a, b) => {
        const ca = simState.cards[a];
        const cb = simState.cards[b];
        const fa = getCardTypeFlags(ca);
        const fb = getCardTypeFlags(cb);
        const ra = fa.isMonster ? 0 : (fa.isSpell ? 1 : 2);
        const rb = fb.isMonster ? 0 : (fb.isSpell ? 1 : 2);
        if (ra !== rb) return ra - rb;
        return (ca.cardId || 0) - (cb.cardId || 0);
      });
    }
    if (zoneKey === 'extra') return simState.zones.extra.slice();
    if (zoneKey === 'hand') return simState.zones.hand.slice();
    if (zoneKey === 'gy') return simState.zones.gy.slice().reverse();
    if (zoneKey === 'banished') return simState.zones.banished.slice().reverse();
    if (zoneKey === 'field_all') return getFieldCandidateIds(null);
    if (zoneKey === 'overlays') {
      if (sourceInst && Array.isArray(sourceInst.overlays) && sourceInst.overlays.length > 0) {
        return sourceInst.overlays.slice();
      }
      const allOv = [];
      [...simState.zones.emz, ...simState.zones.mmz].forEach(hid => {
        const hc = hid ? simState.cards[hid] : null;
        if (hc && Array.isArray(hc.overlays)) allOv.push(...hc.overlays);
      });
      return allOv;
    }
    return [];
  }

  function syncPickerDefaultZone(st, sourceInst) {
    const curStep = st.steps[st.activeStepIdx];
    if (!curStep || curStep.kind !== 'picker' || !Array.isArray(curStep.sourceZones)) {
      st.pickerZone = null;
      return;
    }
    if (st.pickerZone && curStep.sourceZones.includes(st.pickerZone)) return;
    for (const z of curStep.sourceZones) {
      const pool = getCandidatesForGuideZone(z, sourceInst);
      if (pool.some(id => doesInstMatchFilter(simState.cards[id], curStep.filter, sourceInst))) {
        st.pickerZone = z;
        return;
      }
    }
    for (const z of curStep.sourceZones) {
      if (getCandidatesForGuideZone(z, sourceInst).length > 0) {
        st.pickerZone = z;
        return;
      }
    }
    st.pickerZone = curStep.sourceZones[0] || 'deck';
  }

  function openEffectGuideModal(instId, opts = {}) {
    if (!simState || !simState.cards[instId]) return;
    const inst = simState.cards[instId];
    const flags = getCardTypeFlags(inst);
    const meta = getCardMeta(inst.cardId);
    const becomesOv = Boolean(meta && meta.zh_cn && /把这张卡作为(?:那|那个)?超量素材/.test(meta.zh_cn.desc || ''));
    const initParsed = parseCardClauses(inst, opts.section || 'auto');
    if (!initParsed.clauses.length && !initParsed.hasPendulum && !initParsed.hasMonsterEffect) {
      toast(t('此卡片無可拆解的效果條文', '此卡片无可拆解的效果条文'));
      return;
    }

    const defaultAutoSendGy = opts.autoSendGy !== undefined
      ? Boolean(opts.autoSendGy)
      : Boolean((flags.isSpell || flags.isTrap) && ['stz', 'field'].includes(inst.zone) && !flags.staysOnFieldST && !becomesOv);

    // 若未明確指定 clauseIdx，優先選取符合目前區域且尚未被 OPT 鎖定的首個主動條款
    let startClauseIdx = opts.clauseIdx !== undefined ? opts.clauseIdx : -1;
    if (startClauseIdx < 0 && initParsed.clauses.length > 0) {
      startClauseIdx = initParsed.clauses.findIndex((cl, idx) =>
        !cl.isPassive &&
        isClauseApplicableInZone(cl, inst, initParsed.section) &&
        !getClauseOptStatus(simState, inst, initParsed, idx).isLocked
      );
      if (startClauseIdx === -1) {
        startClauseIdx = initParsed.clauses.findIndex((cl, idx) =>
          !cl.isPassive && !getClauseOptStatus(simState, inst, initParsed, idx).isLocked
        );
      }
      if (startClauseIdx === -1) startClauseIdx = 0;
    }

    effectGuideState = {
      instId,
      section: initParsed.section,
      clauseIdx: 0,
      bulletIdx: -1,
      steps: [],
      activeStepIdx: 0,
      completedSteps: {},
      stepPickCounts: {},
      pendingPlacement: null,
      lastSummonedInstId: null,
      deckReturnPos: 'top',
      showAllFallback: false,
      searchQuery: '',
      pickerZone: null,
      autoSendGy: defaultAutoSendGy,
      reasonLabel: opts.reasonLabel || '',
      activeTriggerKey: opts.triggerKey || null,
      isCardActivation: Boolean(opts.isCardActivation),
      loggedActivation: false,
      resolvingClauseIdx: null,
      resolvingBulletIdx: null
    };
    initEffectGuideClauseState(effectGuideState, inst, initParsed, Math.max(0, startClauseIdx));
    selectedInstId = instId;
    openModal({ type: 'effectGuide', instId });
  }

  function getTriggerItemKey(item) {
    return `${item.instId}:${item.clauseSymbol || 'main'}:${item.expectedZone}`;
  }

  function openEffectGuideFromTrigger(trigItem) {
    if (!trigItem || !simState || !simState.cards[trigItem.instId]) return;
    openEffectGuideModal(trigItem.instId, {
      section: 'monster',
      clauseIdx: trigItem.clauseIdx || 0,
      autoSendGy: Boolean(trigItem.autoSendGy),
      reasonLabel: trigItem.reasonLabel || '',
      triggerKey: getTriggerItemKey(trigItem),
      isCardActivation: Boolean(trigItem.isCardActivation)
    });
  }

  function markGuideActivationInState(stateObj, st, parsed) {
    if (st.loggedActivation) return;
    const c = stateObj.cards[st.instId];
    if (!c) return;
    const cl = parsed.clauses[st.clauseIdx];
    const sym = cl ? cl.symbol : '';
    const sec = parsed.section || 'monster';
    const cid = c.cardId;

    if (!stateObj.turnUsedHopt) stateObj.turnUsedHopt = {};
    if (!stateObj.duelUsedDopt) stateObj.duelUsedDopt = {};
    if (!Array.isArray(c.usedClauses)) c.usedClauses = [];
    if (!Array.isArray(c.faceUpUsedClauses)) c.faceUpUsedClauses = [];

    if (cl && !cl.isPassive) {
      if (cl.optKind === 'dopt') {
        stateObj.duelUsedDopt[`${cid}:${sec}:${sym}`] = true;
        if (cl.isCardActClause) stateObj.duelUsedDopt[`${cid}:card_act`] = true;
      } else if (cl.optKind === 'hopt_shared') {
        stateObj.turnUsedHopt[`${cid}:${sec}:shared:${cl.sharedGroupId || 'ALL'}`] = true;
      } else if (cl.optKind === 'hopt') {
        stateObj.turnUsedHopt[`${cid}:${sec}:${sym}`] = true;
        if (cl.isCardActClause) stateObj.turnUsedHopt[`${cid}:card_act`] = true;
      } else if (cl.optKind === 'faceup_once') {
        const fuKey = `${sec}:${sym}`;
        if (!c.faceUpUsedClauses.includes(fuKey)) c.faceUpUsedClauses.push(fuKey);
      } else if (cl.optKind === 'sopt') {
        const sKey = `${sec}:${sym}`;
        if (!c.usedClauses.includes(sKey)) c.usedClauses.push(sKey);
      }

      // 若選取了特定 ● 子項目且該子項目自身有次數限制，同步寫入子項目 OPT
      if (st.bulletIdx >= 0 && Array.isArray(cl.bullets) && cl.bullets[st.bulletIdx]) {
        const b = cl.bullets[st.bulletIdx];
        if (b.optKind === 'dopt') {
          stateObj.duelUsedDopt[`${cid}:${sec}:${sym}:b${st.bulletIdx}`] = true;
        } else if (b.optKind === 'hopt') {
          stateObj.turnUsedHopt[`${cid}:${sec}:${sym}:b${st.bulletIdx}`] = true;
        } else if (b.optKind === 'faceup_once') {
          const bFu = `${sec}:${sym}:b${st.bulletIdx}`;
          if (!c.faceUpUsedClauses.includes(bFu)) c.faceUpUsedClauses.push(bFu);
        } else if (b.optKind === 'sopt') {
          const bSk = `${sec}:${sym}:b${st.bulletIdx}`;
          if (!c.usedClauses.includes(bSk)) c.usedClauses.push(bSk);
        }
      }
    }

    const optInfo = cl ? getOptBadgeMeta(cl.isPassive ? 'passive' : cl.optKind, cl.sharedSymbols) : null;
    pushLog(stateObj, `[${t('發動效果', '发动效果')}${sym ? ` ${sym}` : ''}${optInfo ? ` (${optInfo.short})` : ''}] ${getInstCardName(c)}`);
    st.loggedActivation = true;
    st.resolvingClauseIdx = st.clauseIdx;
    st.resolvingBulletIdx = st.bulletIdx;
  }

  function advanceOrCloseTriggerQueue(st) {
    if (st && st.activeTriggerKey) {
      triggerQueue = triggerQueue.filter(item => getTriggerItemKey(item) !== st.activeTriggerKey);
    } else if (st) {
      triggerQueue = triggerQueue.filter(item => item.instId !== st.instId);
    }
    pruneTriggerQueue(simState);
    if (smartGuideMode && triggerQueue.length > 0) {
      openEffectGuideFromTrigger(triggerQueue[0]);
    } else {
      effectGuideState = null;
      closeModal();
      renderAll();
    }
  }

  function finishCurrentEffectResolution() {
    if (!effectGuideState || !simState) {
      closeModal();
      return;
    }
    const st = effectGuideState;
    const inst = simState.cards[st.instId];
    const parsed = inst ? parseCardClauses(inst, st.section) : { clauses: [] };
    const needSendGy = Boolean(st.autoSendGy && inst && ['stz', 'field'].includes(inst.zone));
    const needLogOnly = !st.loggedActivation && Boolean(inst);

    if (needSendGy || needLogOnly) {
      commitMutation(s => {
        markGuideActivationInState(s, st, parsed);
        if (needSendGy && s.cards[st.instId] && ['stz', 'field'].includes(s.cards[st.instId].zone)) {
          moveCardInState(s, st.instId, 'gy', { actionLabel: t('效果結算送墓', '效果结算送墓') });
        }
      }, { silentTriggers: true });
    }

    advanceOrCloseTriggerQueue(st);
  }

  function advanceGuideToNextStep(st, sourceInst, box) {
    st.pendingPlacement = null;
    const nextIdx = st.steps.findIndex((_, idx) => idx > st.activeStepIdx && !st.completedSteps[idx]);
    if (nextIdx !== -1) {
      st.activeStepIdx = nextIdx;
      st.showAllFallback = false;
      st.searchQuery = '';
      st.pickerZone = null;
      syncPickerDefaultZone(st, sourceInst);
      renderEffectGuideModal(box);
      return;
    }
    const anyLeft = st.steps.findIndex((_, idx) => !st.completedSteps[idx]);
    if (anyLeft !== -1) {
      st.activeStepIdx = anyLeft;
      st.showAllFallback = false;
      st.searchQuery = '';
      st.pickerZone = null;
      syncPickerDefaultZone(st, sourceInst);
      renderEffectGuideModal(box);
      return;
    }
    finishCurrentEffectResolution();
  }

  function renderEffectGuideModal(box) {
    if (!effectGuideState || !simState) {
      closeModal();
      return;
    }
    const st = effectGuideState;
    const inst = simState.cards[st.instId];
    if (!inst) {
      advanceOrCloseTriggerQueue(st);
      return;
    }

    pruneTriggerQueue(simState);
    const cardName = getInstCardName(inst);
    const flags = getCardTypeFlags(inst);
    const parsed = parseCardClauses(inst, st.section);
    const activeClause = parsed.clauses[st.clauseIdx] || null;
    syncPickerDefaultZone(st, inst);

    const curStep = st.steps[st.activeStepIdx] || null;

    const activeOptStatus = activeClause
      ? getClauseOptStatus(simState, inst, parsed, st.clauseIdx, st.bulletIdx)
      : { optKind: 'none', badge: getOptBadgeMeta('none'), isLocked: false, lockReason: '' };
    const isInFlightResolving = Boolean(
      (st.loggedActivation && st.resolvingClauseIdx === st.clauseIdx && st.resolvingBulletIdx === st.bulletIdx) ||
      (st.isCardActivation && activeClause && activeClause.isCardActClause && !st.loggedActivation)
    );
    const isStrictlyLocked = Boolean(activeOptStatus.isLocked && !isInFlightResolving);

    if (isStrictlyLocked) {
      st.pendingPlacement = null;
    }

    // 若當前步驟本身就是「自身特殊召喚 / 自身蓋放魔陷 / 生成衍生物」，且尚未完成且未鎖定，自動進入「選格子 -> 選攻守」互動面板
    if (!isStrictlyLocked && curStep && !st.completedSteps[st.activeStepIdx] && !st.pendingPlacement) {
      if (curStep.kind === 'self_move' && ['ss_choice', 'ss_atk', 'ss_def', 'ss_fd_def', 'set_st', 'place_st'].includes(curStep.destAction)) {
        const da = curStep.destAction;
        if (da === 'set_st' || da === 'place_st') {
          st.pendingPlacement = {
            origin: 'direct_step',
            stage: 'pick_slot',
            kind: 'st',
            targetInstId: st.instId,
            allowedZones: ['stz'],
            lockedPos: da === 'set_st' ? 'facedown_st' : 'atk',
            chosenZone: null,
            chosenSlot: null
          };
        } else {
          const lockedPos = flags.isLink ? 'atk' : (da === 'ss_atk' ? 'atk' : (da === 'ss_def' ? 'def' : (da === 'ss_fd_def' ? 'facedown_def' : null)));
          st.pendingPlacement = {
            origin: 'direct_step',
            stage: 'pick_slot',
            kind: 'ss',
            targetInstId: st.instId,
            allowedZones: flags.isExtra ? ['emz', 'mmz'] : ['mmz'],
            lockedPos,
            allowFaceDownDef: da === 'ss_fd_def',
            chosenZone: null,
            chosenSlot: null
          };
        }
      } else if (curStep.kind === 'spawn_token') {
        st.pendingPlacement = {
          origin: 'direct_step',
          stage: 'pick_slot',
          kind: 'token',
          tokenPayload: curStep.tokenPayload,
          allowedZones: ['mmz'],
          lockedPos: null,
          allowFaceDownDef: false,
          chosenZone: null,
          chosenSlot: null
        };
      }
    }

    // 1. 多時點連鎖切換列
    const triggerBarHtml = triggerQueue.length > 0 ? `
      <div class="sim-guide-trigger-bar">
        <span class="sim-guide-trigger-title">${t('待處理時點', '待处理时点')} (${triggerQueue.length})：</span>
        <div class="sim-guide-trigger-pills">
          ${triggerQueue.map((item, qIdx) => {
            const k = getTriggerItemKey(item);
            const qc = simState.cards[item.instId];
            const qName = qc ? getInstCardName(qc) : '';
            const isCur = st.activeTriggerKey ? (st.activeTriggerKey === k) : (item.instId === st.instId && qIdx === 0);
            return `<button type="button" class="sim-trigger-pill ${isCur ? 'is-active' : ''}" data-trig-idx="${qIdx}">[${esc(item.reasonLabel)}] ${esc(qName)} ${esc(item.clauseSymbol || '')}</button>`;
          }).join('')}
        </div>
        ${triggerQueue.length > 1 ? `<button type="button" class="sim-mini-btn" id="simGuideDismissAllBtn">${t('全部略過', '全部略过')}</button>` : ''}
      </div>
    ` : '';

    // 2. 靈擺 / 怪獸效果切換 & ①②③ 條款分頁
    const sectionSwitchHtml = (parsed.hasPendulum && parsed.hasMonsterEffect) ? `
      <div class="sim-guide-sec-switch">
        <button type="button" class="sim-mini-btn ${st.section === 'pendulum' ? 'is-active' : ''}" data-gsec="pendulum">${t('靈擺效果', '灵摆效果')}</button>
        <button type="button" class="sim-mini-btn ${st.section === 'monster' ? 'is-active' : ''}" data-gsec="monster">${t('怪獸效果', '怪兽效果')}</button>
      </div>
    ` : '';

    const clauseTabsHtml = parsed.clauses.length > 0 ? `
      <div class="sim-guide-clause-tabs">
        ${parsed.clauses.map((cl, idx) => {
          const cOpt = getClauseOptStatus(simState, inst, parsed, idx);
          const tabInFlight = Boolean(
            (st.loggedActivation && st.resolvingClauseIdx === idx) ||
            (st.isCardActivation && cl.isCardActClause && !st.loggedActivation)
          );
          const tabLocked = Boolean(cOpt.isLocked && !tabInFlight);
          return `
            <button type="button" class="sim-clause-tab ${st.clauseIdx === idx ? 'is-active' : ''} ${tabLocked ? 'is-locked' : ''}" data-gclause="${idx}">
              <span>${esc(t('效果', '效果'))} ${esc(cl.symbol)}</span>
              <span class="sim-clause-opt-tag ${cOpt.badge.cls}">${esc(cOpt.badge.short)}</span>
              ${tabLocked ? `<span class="sim-clause-used-dot is-locked">${t('已鎖定', '已锁定')}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    // 3. 當前條款文字與 ● 子選項
    const bulletsHtml = (activeClause && activeClause.bullets && activeClause.bullets.length > 0) ? `
      <div class="sim-guide-bullets">
        <div class="sim-detail-section-label" style="margin-bottom:0.25rem;">${t('請點選要適用的 ● 子效果：', '请点选要适用的 ● 子效果：')}</div>
        ${activeClause.bullets.map((b, bIdx) => {
          const bOpt = getClauseOptStatus(simState, inst, parsed, st.clauseIdx, bIdx);
          const bInFlight = Boolean(st.loggedActivation && st.resolvingClauseIdx === st.clauseIdx && st.resolvingBulletIdx === bIdx);
          const bLocked = Boolean(bOpt.isLocked && !bInFlight);
          const showBulletOptBadge = Boolean(b.optKind && b.optKind !== 'none');
          return `
            <button type="button" class="sim-guide-bullet-btn ${st.bulletIdx === bIdx ? 'is-active' : ''} ${bLocked ? 'is-locked' : ''}" data-gbullet="${bIdx}">
              <span class="sim-bullet-mark">●</span>
              <span style="flex:1;">${esc(b.disp)}</span>
              ${showBulletOptBadge ? `<span class="sim-clause-opt-tag ${bOpt.badge.cls}">${esc(bOpt.badge.short)}</span>` : ''}
              ${bLocked ? `<span class="sim-clause-used-dot is-locked">${t('已鎖定', '已锁定')}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    const clauseOptBannerHtml = activeClause ? `
      <div class="sim-guide-opt-banner ${activeOptStatus.badge.cls} ${isStrictlyLocked ? 'is-locked' : ''}">
        <span class="sim-clause-opt-tag ${activeOptStatus.badge.cls}">${esc(activeOptStatus.badge.full)}</span>
        <span class="sim-guide-opt-state">${isStrictlyLocked
          ? t('本回合次數已用完（方案 B 嚴格鎖定中）', '本回合次数已用完（方案 B 严格锁定中）')
          : (activeOptStatus.optKind === 'none'
            ? t('此效果無次數限制，同回合可重複發動', '此效果无次数限制，同回合可重复发动')
            : (activeOptStatus.optKind === 'passive'
              ? t('常駐永續或規則效果', '常驻永续或规则效果')
              : t('目前可發動', '目前可发动')))}</span>
      </div>
    ` : '';

    const clauseTextHtml = activeClause ? `
      <div class="sim-guide-clause-card ${isStrictlyLocked ? 'is-locked' : ''}">
        ${clauseOptBannerHtml}
        ${activeClause.condCostDisp ? `<div class="sim-guide-cond-line"><span class="sim-guide-badge badge-cost">${t('條件 / 代價', '条件 / 代价')}</span>${esc(activeClause.condCostDisp)}</div>` : ''}
        ${activeClause.effectDisp ? `<div class="sim-guide-eff-line"><span class="sim-guide-badge badge-eff">${t('效果處理', '效果处理')}</span>${esc(activeClause.effectDisp)}</div>` : ''}
        ${bulletsHtml}
      </div>
    ` : `<div class="sim-detail-empty">${t('此區塊無可發動效果', '此区块无可发动效果')}</div>`;

    // 4. 智慧拆解步驟列
    const stepsBarHtml = (!isStrictlyLocked && st.steps.length > 0) ? `
      <div class="sim-guide-steps-bar">
        ${st.steps.map((sp, sIdx) => {
          const done = Boolean(st.completedSteps[sIdx]);
          const isCur = sIdx === st.activeStepIdx;
          const phaseTag = sp.phase === 'cost' ? t('代價', '代价') : t('效果', '效果');
          return `
            <button type="button" class="sim-step-pill ${isCur ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-gstep="${sIdx}">
              <span class="sim-step-num">${done ? '✓' : (sIdx + 1)}</span>
              <span>[${esc(phaseTag)}] ${esc(sp.label)}</span>
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    let workspaceHtml = '';
    if (isStrictlyLocked) {
      workspaceHtml = `
        <div class="sim-guide-locked-box">
          <div class="sim-guide-locked-header">${esc(activeOptStatus.badge.full)} — ${t('已達次數上限，禁止發動', '已达次数上限，禁止发动')}</div>
          <div class="sim-guide-locked-reason">${esc(activeOptStatus.lockReason)}</div>
          <div class="sim-guide-locked-actions">
            <button type="button" class="sim-btn sim-btn-sm" id="simGuideUnlockOptBtn">${t('手動重置此卡次數限制', '手动重置此卡次数限制')}</button>
          </div>
        </div>
      `;
    } else if (st.pendingPlacement) {
      const pp = st.pendingPlacement;
      const ppInst = pp.targetInstId ? simState.cards[pp.targetInstId] : null;
      const ppName = pp.kind === 'token' ? (pp.tokenPayload.name || t('衍生物', '衍生物')) : getInstCardName(ppInst);
      workspaceHtml = renderMdSlotPosWidgetHtml({
        stage: pp.stage,
        inst: ppInst,
        tokenPayload: pp.kind === 'token' ? pp.tokenPayload : null,
        cardName: ppName,
        allowedZones: pp.allowedZones,
        chosenZone: pp.chosenZone,
        chosenSlot: pp.chosenSlot,
        allowFaceDownDef: Boolean(pp.allowFaceDownDef),
        showBackBtn: pp.origin === 'picker',
        backBtnLabel: t('返回重選卡片', '返回重选卡片')
      }) + (pp.origin === 'direct_step' ? `<div style="display:flex;justify-content:flex-end;"><button type="button" class="sim-mini-btn" id="simGuideStepSkipBtn">${t('略過此步', '略过此步')}</button></div>` : '');
    } else if (curStep) {
      if (curStep.kind === 'self_overlay') {
        const hostCandidates = [...simState.zones.emz, ...simState.zones.mmz]
          .filter(id => id && id !== st.instId && simState.cards[id] && !simState.cards[id].isToken);
        const hostGrid = hostCandidates.length === 0
          ? `<div class="sim-detail-empty" style="padding:1rem;">${t('目前場上沒有可疊放的目標怪獸', '目前场上没有可叠放的目标怪兽')}</div>`
          : `<div class="sim-zone-grid sim-guide-grid">${hostCandidates.map(hid => {
              const hc = simState.cards[hid];
              const hName = getInstCardName(hc);
              const isRecent = st.lastSummonedInstId === hid;
              return `
                <div class="sim-zone-card-tile sim-guide-pick-tile ${isRecent ? 'is-summonable' : ''}" data-gself-ov="${hid}">
                  <div class="sim-zone-card-thumb-wrap">
                    <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(hc.cardId)}" alt="${esc(hName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(hc.cardId)})">
                    <span class="sim-card-tag sim-tag-mat-meta" style="bottom:4px;left:4px;">${esc(getMaterialCandidateBadge(hc))}</span>
                  </div>
                  <div class="sim-zone-card-name">${esc(hName)}</div>
                </div>
              `;
            }).join('')}</div>`;
        workspaceHtml = `
          <div class="sim-guide-picker-box">
            <div class="sim-guide-filter-hint">
              <span>${t('請點選場上目標怪獸，將「', '请点选场上目标怪兽，将「')}<strong>${esc(cardName)}</strong>${t('」疊放為其超量素材', '」叠放为其超量素材')}</span>
              <button type="button" class="sim-mini-btn" id="simGuideStepSkipBtn">${t('略過此步', '略过此步')}</button>
            </div>
            ${hostGrid}
          </div>
        `;
      } else if (curStep.kind === 'picker') {
        const curZone = st.pickerZone || curStep.sourceZones[0] || 'deck';
        const rawPoolAll = getCandidatesForGuideZone(curZone, inst);
        const rawPool = (curStep.filter && curStep.filter.excludeSelf)
          ? rawPoolAll.filter(id => id !== inst.instanceId)
          : rawPoolAll;
        const matchedPool = rawPool.filter(id => doesInstMatchFilter(simState.cards[id], curStep.filter, inst));
        const hasFilter = Boolean(curStep.filter && curStep.filter.hasConstraints);
        let displayPool = (!hasFilter || st.showAllFallback) ? rawPool : matchedPool;

        if (st.searchQuery.trim()) {
          const q = st.searchQuery.trim().toLowerCase();
          displayPool = displayPool.filter(id => getInstCardName(simState.cards[id]).toLowerCase().includes(q));
        }

        const pickedSoFar = st.stepPickCounts[st.activeStepIdx] || 0;
        const filterParts = [];
        if (curStep.filter && curStep.filter.excludeSelf) filterParts.push(t('不含此卡自身', '不含此卡自身'));
        if (curStep.filter && curStep.filter.requireFaceUpOnField && curZone === 'field_all') filterParts.push(t('表側限定', '表侧限定'));
        if (hasFilter && curStep.filter.summaryParts.length > 0) filterParts.push(...curStep.filter.summaryParts);
        const filterDesc = filterParts.length > 0 ? filterParts.join(' · ') : t('不限條件', '不限条件');

        const zoneTabsHtml = curStep.sourceZones.map(zk => {
          const zPoolRaw = getCandidatesForGuideZone(zk, inst);
          const zPool = (curStep.filter && curStep.filter.excludeSelf)
            ? zPoolRaw.filter(id => id !== inst.instanceId)
            : zPoolRaw;
          const zHit = zPool.filter(id => doesInstMatchFilter(simState.cards[id], curStep.filter, inst)).length;
          return `<button type="button" class="sim-btn sim-btn-sm ${curZone === zk ? 'sim-btn-accent' : ''}" data-gpzone="${zk}">${esc(zoneListLabel([zk]))} (${zHit}/${zPool.length})</button>`;
        }).join('');

        const deckTopBotToggleHtml = curStep.destAction === 'to_deck_top_or_bottom' ? `
          <div class="sim-guide-pos-switch">
            <button type="button" class="sim-mini-btn ${st.deckReturnPos === 'top' ? 'is-active' : ''}" data-gdkpos="top">${t('回牌組最上面', '回卡组最上面')}</button>
            <button type="button" class="sim-mini-btn ${st.deckReturnPos === 'bottom' ? 'is-active' : ''}" data-gdkpos="bottom">${t('回牌組最下面', '回卡组最下面')}</button>
          </div>
        ` : '';

        const gridHtml = displayPool.length === 0
          ? `
            <div class="sim-detail-empty" style="padding:1.2rem 0.5rem;">
              <div>${hasFilter && !st.showAllFallback && rawPool.length > 0
                ? t('此區域沒有符合自動篩選條件的卡片，可點擊下方按鈕展開全部卡片手動挑選。', '此区域没有符合自动筛选条件的卡片，可点击下方按钮展开全部卡片手动挑选。')
                : t('此區域目前沒有可選取的卡片', '此区域目前没有可选取的卡片')}</div>
              ${hasFilter && !st.showAllFallback && rawPool.length > 0 ? `<button type="button" class="sim-btn sim-btn-sm sim-btn-accent" id="simGuideForceShowAll" style="margin-top:0.6rem;">${t('顯示此區域全部卡片', '显示此区域全部卡片')} (${rawPool.length})</button>` : ''}
            </div>
          `
          : `<div class="sim-zone-grid sim-guide-grid">${displayPool.map(cid => {
              const c = simState.cards[cid];
              const cName = getInstCardName(c);
              const badge = curZone === 'field_all' ? getMaterialCandidateBadge(c) : '';
              const thumb = c.isToken
                ? `<div class="sim-token-face" style="height:100%;"><div class="sim-token-badge">TOKEN</div><div class="sim-token-stats">${esc(c.tokenData.atk)}/${esc(c.tokenData.def)}</div></div>`
                : `<img class="sim-zone-card-thumb" src="${getCardPrimaryImg(c.cardId)}" alt="${esc(cName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(c.cardId)})">`;
              return `
                <div class="sim-zone-card-tile sim-guide-pick-tile" data-gpick-id="${cid}" title="${t('點擊選取此卡', '点击选取此卡')}">
                  <div class="sim-zone-card-thumb-wrap">
                    ${thumb}
                    ${badge ? `<span class="sim-card-tag sim-tag-mat-meta" style="bottom:4px;left:4px;">${esc(badge)}</span>` : ''}
                  </div>
                  <div class="sim-zone-card-name">${esc(cName)}</div>
                </div>
              `;
            }).join('')}</div>`;

        workspaceHtml = `
          <div class="sim-guide-picker-box">
            <div class="sim-guide-picker-toolbar">
              <div class="sim-mat-tab-group">${zoneTabsHtml}</div>
              ${deckTopBotToggleHtml}
              <input type="text" class="sim-search-input" id="simGuideSearchInput" style="max-width:170px;height:28px;" placeholder="${t('過濾卡名...', '过滤卡名...')}" value="${esc(st.searchQuery)}">
              ${hasFilter ? `
                <button type="button" class="sim-mini-btn ${st.showAllFallback ? 'is-active' : ''}" id="simGuideToggleAllBtn">
                  ${st.showAllFallback ? `${t('套用智慧篩選', '套用智慧筛选')} (${matchedPool.length})` : `${t('顯示全部', '显示全部')} (${rawPool.length})`}
                </button>
              ` : ''}
            </div>
            <div class="sim-guide-filter-hint">
              <span>${t('條件提示', '条件提示')}：<strong>${esc(filterDesc)}</strong>（${t('已選', '已选')} ${pickedSoFar} / ${curStep.maxPicks}）</span>
              <div style="display:flex;align-items:center;gap:0.4rem;">
                ${curStep.allowBatchAll && displayPool.length > 0 ? `<button type="button" class="sim-btn sim-btn-sm sim-btn-accent" id="simGuideBatchAllBtn">${t('全部洗回牌組', '全部洗回卡组')} (${displayPool.length})</button>` : ''}
                ${pickedSoFar > 0 ? `<button type="button" class="sim-btn sim-btn-sm sim-btn-primary" id="simGuideStepDoneBtn">${t('完成此步驟', '完成此步骤')}</button>` : `<button type="button" class="sim-mini-btn" id="simGuideStepSkipBtn">${t('略過此步', '略过此步')}</button>`}
              </div>
            </div>
            ${gridHtml}
          </div>
        `;
      } else {
        const isDone = Boolean(st.completedSteps[st.activeStepIdx]);
        workspaceHtml = `
          <div class="sim-guide-direct-box">
            <div class="sim-guide-direct-desc">${esc(curStep.label)}</div>
            <div class="sim-guide-direct-actions">
              <button type="button" class="sim-btn sim-btn-primary" id="simGuideExecDirectBtn">${isDone ? t('再次執行此動作', '再次执行此动作') : t('立即執行此步驟', '立即执行此步骤')}</button>
              <button type="button" class="sim-btn" id="simGuideStepSkipBtn">${t('略過此步', '略过此步')}</button>
            </div>
          </div>
        `;
      }
    } else {
      workspaceHtml = `
        <div class="sim-guide-fallback-box">
          <div class="sim-guide-muted">${t('此效果為持續適用、自肅或無需搬移我方卡片的效果，可使用下方快速輔助或直接點選「完成結算（標記發動）」。', '此效果为持续适用、自肃或无需搬移我方卡片的效果，可使用下方快速辅助或直接点选「完成结算（标记发动）」。')}</div>
        </div>
      `;
    }

    const showAutoGyToggle = Boolean((flags.isSpell || flags.isTrap) && ['stz', 'field'].includes(inst.zone));
    const negatedWarn = inst.negated ? `<span class="sim-guide-neg-warn">${t('目前為無效化狀態', '目前为无效化状态')}</span>` : '';
    const reasonBadge = st.reasonLabel ? `<span class="sim-guide-reason-tag">${esc(st.reasonLabel)}</span>` : '';

    box.innerHTML = `
      <div class="sim-modal-header">
        <div class="sim-modal-title sim-guide-header-title">
          <img class="sim-guide-mini-thumb" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(cardName)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${resolveSimArtId(inst.cardId)})">
          <span>${esc(cardName)} - ${t('效果發動引導', '效果发动引导')}</span>
          ${reasonBadge}
          ${negatedWarn}
        </div>
        <button class="sim-modal-close" id="simModalCloseBtn">✕</button>
      </div>

      ${triggerBarHtml}

      <div class="sim-modal-body sim-guide-body">
        <div class="sim-guide-top-controls">
          ${sectionSwitchHtml}
          ${clauseTabsHtml}
        </div>
        ${clauseTextHtml}
        ${stepsBarHtml}
        ${workspaceHtml}
      </div>

      <div class="sim-modal-footer sim-mat-footer">
        <div class="sim-mat-options-group">
          ${showAutoGyToggle ? `
            <label class="sim-guide-check-label">
              <input type="checkbox" id="simGuideAutoGyCb" ${st.autoSendGy ? 'checked' : ''}>
              <span>${t('結算完畢後將此卡送入墓地', '结算完毕后将此卡送入墓地')}</span>
            </label>
          ` : ''}
          <button type="button" class="sim-mini-btn" data-gquick="deck">${t('開牌組', '开卡组')}</button>
          <button type="button" class="sim-mini-btn" data-gquick="gy">${t('開墓地', '开墓地')}</button>
          <button type="button" class="sim-mini-btn" data-gquick="extra">${t('開額外', '开额外')}</button>
          <button type="button" class="sim-mini-btn" data-gquick="banished">${t('開除外', '开除外')}</button>
        </div>
        <div class="sim-mat-confirm-group">
          <button type="button" class="sim-btn sim-btn-sm" id="simGuideSkipCardBtn">${t('不發動 / 關閉', '不发动 / 关闭')}</button>
          <button type="button" class="sim-btn sim-btn-sm sim-btn-primary ${isStrictlyLocked ? 'sim-btn-opt-locked' : ''}" id="simGuideFinishBtn" ${isStrictlyLocked ? 'disabled' : ''}>${isStrictlyLocked ? t('已鎖定不可發動', '已锁定不可发动') : t('完成結算', '完成结算')}</button>
        </div>
      </div>
    `;

    document.getElementById('simModalCloseBtn').addEventListener('click', () => advanceOrCloseTriggerQueue(st));
    document.getElementById('simGuideSkipCardBtn').addEventListener('click', () => advanceOrCloseTriggerQueue(st));
    document.getElementById('simGuideFinishBtn').addEventListener('click', () => {
      if (isStrictlyLocked) return;
      finishCurrentEffectResolution();
    });

    const unlockOptBtn = document.getElementById('simGuideUnlockOptBtn');
    if (unlockOptBtn) {
      unlockOptBtn.addEventListener('click', () => {
        commitMutation(s => resetCardOptInState(s, st.instId), { silentTriggers: true });
        initEffectGuideClauseState(st, simState.cards[st.instId] || inst, parsed, st.clauseIdx, st.bulletIdx);
        renderEffectGuideModal(box);
      });
    }

    const dismissAllBtn = document.getElementById('simGuideDismissAllBtn');
    if (dismissAllBtn) {
      dismissAllBtn.addEventListener('click', () => {
        triggerQueue = [];
        effectGuideState = null;
        closeModal();
        renderAll();
      });
    }

    box.querySelectorAll('[data-trig-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = triggerQueue[Number(btn.dataset.trigIdx)];
        if (item) openEffectGuideFromTrigger(item);
      });
    });

    const autoGyCb = document.getElementById('simGuideAutoGyCb');
    if (autoGyCb) {
      autoGyCb.addEventListener('change', (e) => {
        st.autoSendGy = e.target.checked;
      });
    }

    box.querySelectorAll('[data-gquick]').forEach(btn => {
      btn.addEventListener('click', () => {
        openZoneModal(btn.dataset.gquick);
      });
    });

    box.querySelectorAll('[data-gsec]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.loggedActivation) return;
        st.section = btn.dataset.gsec;
        const nextP = parseCardClauses(inst, st.section);
        initEffectGuideClauseState(st, inst, nextP, 0);
        renderEffectGuideModal(box);
      });
    });

    box.querySelectorAll('[data-gclause]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.loggedActivation) return;
        initEffectGuideClauseState(st, inst, parsed, Number(btn.dataset.gclause));
        renderEffectGuideModal(box);
      });
    });

    box.querySelectorAll('[data-gbullet]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.loggedActivation) return;
        initEffectGuideClauseState(st, inst, parsed, st.clauseIdx, Number(btn.dataset.gbullet));
        renderEffectGuideModal(box);
      });
    });

    box.querySelectorAll('[data-gstep]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.activeStepIdx = Number(btn.dataset.gstep);
        st.pendingPlacement = null;
        st.showAllFallback = false;
        st.searchQuery = '';
        st.pickerZone = null;
        syncPickerDefaultZone(st, inst);
        renderEffectGuideModal(box);
      });
    });

    box.querySelectorAll('[data-gpzone]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.pickerZone = btn.dataset.gpzone;
        renderEffectGuideModal(box);
      });
    });

    box.querySelectorAll('[data-gdkpos]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.deckReturnPos = btn.dataset.gdkpos;
        renderEffectGuideModal(box);
      });
    });

    const gSearch = document.getElementById('simGuideSearchInput');
    bindImeSafeSearchInput(gSearch, (val, selStart, selEnd) => {
      st.searchQuery = val;
      renderEffectGuideModal(box);
      restoreSearchInputFocus('simGuideSearchInput', selStart, selEnd);
    });

    const toggleAllBtn = document.getElementById('simGuideToggleAllBtn');
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', () => {
        st.showAllFallback = !st.showAllFallback;
        renderEffectGuideModal(box);
      });
    }

    const forceAllBtn = document.getElementById('simGuideForceShowAll');
    if (forceAllBtn) {
      forceAllBtn.addEventListener('click', () => {
        st.showAllFallback = true;
        renderEffectGuideModal(box);
      });
    }

    const stepDoneBtn = document.getElementById('simGuideStepDoneBtn');
    if (stepDoneBtn) {
      stepDoneBtn.addEventListener('click', () => {
        st.completedSteps[st.activeStepIdx] = true;
        advanceGuideToNextStep(st, inst, box);
      });
    }

    const stepSkipBtn = document.getElementById('simGuideStepSkipBtn');
    if (stepSkipBtn) {
      stepSkipBtn.addEventListener('click', () => {
        st.completedSteps[st.activeStepIdx] = true;
        advanceGuideToNextStep(st, inst, box);
      });
    }

    // 處理內嵌「選登場格子 -> 選表側攻擊 / 表側守備表示」互動事件
    if (st.pendingPlacement) {
      const pp = st.pendingPlacement;
      const executeGuidePlacement = (zone, slot, pos) => {
        commitMutation(s => {
          markGuideActivationInState(s, st, parsed);
          if (pp.kind === 'token') {
            spawnTokenInState(s, { ...pp.tokenPayload, position: pos }, zone, slot);
          } else if (pp.kind === 'st') {
            moveCardInState(s, pp.targetInstId, zone, {
              slotIndex: slot,
              position: pos,
              actionLabel: pos === 'facedown_st' ? t('效果覆蓋魔陷', '效果覆盖魔陷') : t('效果放置魔陷', '效果放置魔陷')
            });
            if (pp.fromDeck && pp.shuffleDeckAfter) {
              s.zones.deck = shuffleArray(s.zones.deck);
            }
          } else {
            const posLbl = pos === 'def' ? t('(守)', '(守)') : (pos === 'facedown_def' ? t('(裡守)', '(里守)') : t('(攻)', '(攻)'));
            moveCardInState(s, pp.targetInstId, zone, {
              slotIndex: slot,
              position: pos,
              countSummon: true,
              actionLabel: `${pp.targetInstId === st.instId ? t('自身效果特召', '自身效果特召') : t('效果特召', '效果特召')}${posLbl}`
            });
            st.lastSummonedInstId = pp.targetInstId;
            if (pp.fromDeck && pp.shuffleDeckAfter) {
              s.zones.deck = shuffleArray(s.zones.deck);
            }
          }
          return true;
        }, pp.isCost ? { excludeCostSelfId: st.instId } : {});

        st.pendingPlacement = null;
        if (pp.origin === 'picker' && curStep) {
          const nextCnt = (st.stepPickCounts[st.activeStepIdx] || 0) + 1;
          st.stepPickCounts[st.activeStepIdx] = nextCnt;
          if (nextCnt >= (curStep.maxPicks || 1)) {
            st.completedSteps[st.activeStepIdx] = true;
            advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
          } else {
            renderEffectGuideModal(box);
          }
        } else {
          st.completedSteps[st.activeStepIdx] = true;
          advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
        }
      };

      const backBtn = box.querySelector('[data-md-back]');
      if (backBtn) {
        backBtn.addEventListener('click', () => {
          st.pendingPlacement = null;
          renderEffectGuideModal(box);
        });
      }

      const repickBtn = box.querySelector('[data-md-repick-slot]');
      if (repickBtn) {
        repickBtn.addEventListener('click', () => {
          pp.stage = 'pick_slot';
          renderEffectGuideModal(box);
        });
      }

      box.querySelectorAll('[data-md-pick-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [z, sl] = btn.dataset.mdPickSlot.split(':');
          const slotNum = Number(sl);
          if (pp.lockedPos) {
            executeGuidePlacement(z, slotNum, pp.lockedPos);
          } else {
            pp.chosenZone = z;
            pp.chosenSlot = slotNum;
            pp.stage = 'pick_pos';
            renderEffectGuideModal(box);
          }
        });
      });

      box.querySelectorAll('[data-md-pick-pos]').forEach(btn => {
        btn.addEventListener('click', () => {
          executeGuidePlacement(pp.chosenZone, pp.chosenSlot, btn.dataset.mdPickPos);
        });
      });
      return;
    }

    // 將此卡疊放為超量素材 (如盈彩月夜之輝煌)
    box.querySelectorAll('[data-gself-ov]').forEach(tile => {
      tile.addEventListener('click', () => {
        const hostId = tile.dataset.gselfOv;
        commitMutation(s => {
          markGuideActivationInState(s, st, parsed);
          return attachAsOverlayInState(s, st.instId, hostId);
        }, { silentTriggers: true });
        st.completedSteps[st.activeStepIdx] = true;
        advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
      });
    });

    // 全部洗回牌組按鈕 (如盈彩月夜之輝煌 ① / 未眠之城 ③)
    const batchAllBtn = document.getElementById('simGuideBatchAllBtn');
    if (batchAllBtn && curStep && curStep.kind === 'picker') {
      batchAllBtn.addEventListener('click', () => {
        const curZone = st.pickerZone || curStep.sourceZones[0] || 'gy';
        const rawPool = getCandidatesForGuideZone(curZone, inst);
        const targets = (!curStep.filter || !curStep.filter.hasConstraints || st.showAllFallback)
          ? rawPool
          : rawPool.filter(id => doesInstMatchFilter(simState.cards[id], curStep.filter, inst));
        if (targets.length === 0) return;
        commitMutation(s => {
          markGuideActivationInState(s, st, parsed);
          targets.forEach(tid => {
            const pc = s.cards[tid];
            if (!pc) return;
            const pFlags = getCardTypeFlags(pc);
            moveCardInState(s, tid, pFlags.isExtra ? 'extra' : 'deck', { deckPos: 'shuffle' });
          });
          return true;
        }, {});
        st.completedSteps[st.activeStepIdx] = true;
        advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
      });
    }

    // 內嵌選卡點擊執行
    box.querySelectorAll('[data-gpick-id]').forEach(tile => {
      tile.addEventListener('click', () => {
        if (!curStep || curStep.kind !== 'picker') return;
        const pickId = tile.dataset.gpickId;
        const pickedCard = simState.cards[pickId];
        if (!pickedCard) return;
        const fromDeck = pickedCard.zone === 'deck';
        const da = curStep.destAction;
        const pFlags = getCardTypeFlags(pickedCard);

        // 若目標動作是「特殊召喚上場」，轉入 MD 二段式「選格子 -> 選表側攻擊 / 表側守備表示」！
        if (da === 'ss_atk' || da === 'ss_def' || da === 'ss_choice') {
          const allowedZones = pFlags.isExtra ? ['emz', 'mmz'] : ['mmz'];
          const hasSlot = allowedZones.some(zk => simState.zones[zk].some(x => x === null));
          if (!hasSlot) {
            toast(t('怪獸區已滿，無法特殊召喚', '怪兽区已满，无法特殊召唤'));
            return;
          }
          const lockedPos = pFlags.isLink ? 'atk' : (da === 'ss_atk' ? 'atk' : (da === 'ss_def' ? 'def' : null));
          st.pendingPlacement = {
            origin: 'picker',
            stage: 'pick_slot',
            kind: 'ss',
            targetInstId: pickId,
            allowedZones,
            lockedPos,
            allowFaceDownDef: false,
            chosenZone: null,
            chosenSlot: null,
            fromDeck,
            shuffleDeckAfter: Boolean(curStep.shuffleDeckAfter),
            isCost: Boolean(curStep.isCost)
          };
          renderEffectGuideModal(box);
          return;
        }

        // 若目標動作是「覆蓋 / 放置非場地魔陷上場」，轉入選擇魔陷格 S1 ~ S5
        if ((da === 'set_st' || da === 'place_st') && !pFlags.isField) {
          if (!simState.zones.stz.some(x => x === null)) {
            toast(t('魔陷區已滿，無法放置', '魔陷区已满，无法放置'));
            return;
          }
          st.pendingPlacement = {
            origin: 'picker',
            stage: 'pick_slot',
            kind: 'st',
            targetInstId: pickId,
            allowedZones: ['stz'],
            lockedPos: da === 'set_st' ? 'facedown_st' : 'atk',
            chosenZone: null,
            chosenSlot: null,
            fromDeck,
            shuffleDeckAfter: Boolean(curStep.shuffleDeckAfter),
            isCost: Boolean(curStep.isCost)
          };
          renderEffectGuideModal(box);
          return;
        }

        commitMutation(s => {
          markGuideActivationInState(s, st, parsed);
          const pc = s.cards[pickId];
          if (!pc) return false;
          const pf = getCardTypeFlags(pc);
          if (da === 'reveal') {
            pushLog(s, `[${t('公開展示', '公开展示')}] ${getInstCardName(pc)}`);
          } else if (da === 'to_hand') {
            moveCardInState(s, pickId, 'hand', { actionLabel: fromDeck ? t('檢索加入手牌', '检索加入手牌') : t('回收加入手牌', '回收加入手牌') });
          } else if (da === 'to_gy' || da === 'detach_gy') {
            moveCardInState(s, pickId, 'gy', { actionLabel: curStep.phase === 'cost' ? t('代價送墓', '代价送墓') : t('效果送墓', '效果送墓') });
          } else if (da === 'to_ban') {
            moveCardInState(s, pickId, 'banished', { position: 'atk', actionLabel: curStep.phase === 'cost' ? t('代價除外', '代价除外') : t('效果除外', '效果除外') });
          } else if (da === 'to_ban_fd') {
            moveCardInState(s, pickId, 'banished', { position: 'facedown_banished', actionLabel: t('裡側除外', '里侧除外') });
          } else if (da === 'to_deck_top') {
            moveCardInState(s, pickId, pf.isExtra ? 'extra' : 'deck', { deckPos: 'top' });
          } else if (da === 'to_deck_bottom') {
            moveCardInState(s, pickId, pf.isExtra ? 'extra' : 'deck', { deckPos: 'bottom' });
          } else if (da === 'to_deck_top_or_bottom') {
            moveCardInState(s, pickId, pf.isExtra ? 'extra' : 'deck', { deckPos: st.deckReturnPos || 'top' });
          } else if (da === 'to_deck_shuf') {
            moveCardInState(s, pickId, pf.isExtra ? 'extra' : 'deck', { deckPos: 'shuffle' });
          } else if ((da === 'set_st' || da === 'place_st') && pf.isField) {
            const pos = da === 'set_st' ? 'facedown_st' : 'atk';
            moveCardInState(s, pickId, 'field', { position: pos, actionLabel: da === 'set_st' ? t('效果覆蓋場地', '效果覆盖场地') : t('效果放置場地', '效果放置场地') });
          }

          if (fromDeck && curStep.shuffleDeckAfter && !['to_deck_top', 'to_deck_bottom', 'to_deck_top_or_bottom', 'reveal'].includes(da)) {
            s.zones.deck = shuffleArray(s.zones.deck);
          }
          return true;
        }, curStep.isCost ? { excludeCostSelfId: st.instId } : {});

        const nextCnt = (st.stepPickCounts[st.activeStepIdx] || 0) + 1;
        st.stepPickCounts[st.activeStepIdx] = nextCnt;
        if (nextCnt >= (curStep.maxPicks || 1)) {
          st.completedSteps[st.activeStepIdx] = true;
          advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
        } else {
          renderEffectGuideModal(box);
        }
      });
    });

    // 非選卡型單鍵執行步驟
    const execDirectBtn = document.getElementById('simGuideExecDirectBtn');
    if (execDirectBtn && curStep) {
      execDirectBtn.addEventListener('click', () => {
        if (curStep.kind === 'excavate_top') {
          const revCnt = curStep.count || 3;
          const sendGyId = (st.autoSendGy && ['stz', 'field'].includes(inst.zone)) ? st.instId : null;
          commitMutation(s => {
            markGuideActivationInState(s, st, parsed);
            if (sendGyId && s.cards[sendGyId] && ['stz', 'field'].includes(s.cards[sendGyId].zone)) {
              moveCardInState(s, sendGyId, 'gy', { actionLabel: t('效果結算送墓', '效果结算送墓') });
            }
          }, { silentTriggers: true });
          if (st.activeTriggerKey) {
            triggerQueue = triggerQueue.filter(item => getTriggerItemKey(item) !== st.activeTriggerKey);
          }
          effectGuideState = null;
          openExcavateModal(revCnt);
          return;
        }

        if (curStep.kind === 'open_extra_summon') {
          const sendGyId = (st.autoSendGy && ['stz', 'field'].includes(inst.zone)) ? st.instId : null;
          commitMutation(s => {
            markGuideActivationInState(s, st, parsed);
            if (sendGyId && s.cards[sendGyId] && ['stz', 'field'].includes(s.cards[sendGyId].zone)) {
              moveCardInState(s, sendGyId, 'gy', { actionLabel: t('效果結算送墓', '效果结算送墓') });
            }
          }, { silentTriggers: true });
          if (st.activeTriggerKey) {
            triggerQueue = triggerQueue.filter(item => getTriggerItemKey(item) !== st.activeTriggerKey);
          }
          effectGuideState = null;
          openZoneModal('extra');
          return;
        }

        if (curStep.kind === 'open_stats') {
          commitMutation(s => { markGuideActivationInState(s, st, parsed); }, { silentTriggers: true });
          openStatsModal(st.instId);
          return;
        }

        if (curStep.kind === 'open_lp') {
          commitMutation(s => { markGuideActivationInState(s, st, parsed); }, { silentTriggers: true });
          openLpModal();
          return;
        }

        commitMutation(s => {
          markGuideActivationInState(s, st, parsed);
          if (curStep.kind === 'pay_lp') {
            const before = s.lp !== undefined ? s.lp : 8000;
            s.lp = Math.max(0, before - curStep.amount);
            pushLog(s, `[LP -${curStep.amount}] ${before} -> ${s.lp}`, 'system');
          } else if (curStep.kind === 'half_lp') {
            const before = s.lp !== undefined ? s.lp : 8000;
            s.lp = before <= 0 ? 0 : Math.ceil(before / 2);
            pushLog(s, `[${t('LP 減半', 'LP 减半')}] ${before} -> ${s.lp}`, 'system');
          } else if (curStep.kind === 'gain_lp') {
            const before = s.lp !== undefined ? s.lp : 8000;
            s.lp = before + curStep.amount;
            pushLog(s, `[LP +${curStep.amount}] ${before} -> ${s.lp}`, 'system');
          } else if (curStep.kind === 'draw') {
            const n = Math.min(curStep.count || 1, s.zones.deck.length);
            for (let i = 0; i < n; i++) {
              const did = s.zones.deck.pop();
              s.zones.hand.push(did);
              s.cards[did].zone = 'hand';
              pushLog(s, `[${t('效果抽牌', '效果抽牌')}] ${getInstCardName(s.cards[did])}`);
            }
          } else if (curStep.kind === 'mill_top') {
            const n = Math.min(curStep.count || 1, s.zones.deck.length);
            for (let i = 0; i < n; i++) {
              const mid = s.zones.deck.pop();
              moveCardInState(s, mid, 'gy', { actionLabel: t('牌頂送墓', '牌顶送墓') });
            }
          } else if (curStep.kind === 'extra_rand_ban_fd') {
            const fdPool = s.zones.extra.filter(id => s.cards[id] && !s.cards[id].extraFaceUp);
            const picked = shuffleArray(fdPool).slice(0, Math.min(curStep.count || 3, fdPool.length));
            picked.forEach(pid => {
              moveCardInState(s, pid, 'banished', { position: 'facedown_banished', actionLabel: t('額外隨機裡除', '额外随机里除') });
            });
          } else if (curStep.kind === 'counter_delta') {
            const c = s.cards[st.instId];
            if (c) {
              c.counters = Math.max(0, (c.counters || 0) + curStep.delta);
              pushLog(s, `[${t('計數器', '计数器')}] ${cardName} -> ${c.counters}`);
            }
          } else if (curStep.kind === 'roll_dice') {
            const roll = Math.floor(Math.random() * 6) + 1;
            s.lastDice = roll;
            pushLog(s, `[${t('擲骰子', '掷骰子')}] ${roll}`, 'system');
            toast(`${t('擲骰子結果：', '掷骰子结果：')}${roll}`);
          } else if (curStep.kind === 'flip_coin') {
            const res = Math.random() < 0.5 ? t('正面', '正面') : t('反面', '反面');
            s.lastCoin = res;
            pushLog(s, `[${t('擲硬幣', '掷硬币')}] ${res}`, 'system');
            toast(`${t('擲硬幣結果：', '掷硬币结果：')}${res}`);
          } else if (curStep.kind === 'self_move') {
            const da = curStep.destAction;
            if (da === 'to_gy') moveCardInState(s, st.instId, 'gy', { actionLabel: curStep.isCost ? t('代價送墓', '代价送墓') : t('送墓', '送墓') });
            else if (da === 'to_ban') moveCardInState(s, st.instId, 'banished', { position: 'atk', actionLabel: curStep.isCost ? t('代價除外', '代价除外') : t('除外', '除外') });
            else if (da === 'to_hand') moveCardInState(s, st.instId, 'hand');
            else if (da === 'to_deck_shuf') moveCardInState(s, st.instId, 'deck', { deckPos: 'shuffle' });
          }
          return true;
        }, curStep.isCost ? { excludeCostSelfId: st.instId } : (curStep.kind === 'draw' ? { isDraw: true } : {}));

        st.completedSteps[st.activeStepIdx] = true;
        advanceGuideToNextStep(st, simState.cards[st.instId] || inst, box);
      });
    }
  }

  // ================= 啟動綁定與共用語意核心匯出 =================
  window.ygoPsctEngine = {
    getCardMeta,
    getCardTypeFlags,
    getCardPrimaryImg,
    getInstCardName,
    parseCardClauses,
    buildClauseSmartSteps,
    extractFilterHints,
    extractCountHint,
    doesInstMatchFilter,
    cardMatchesTerm,
    cardMatchesArchetypeTerm,
    parseTokenPayloadFromSentence,
    detectInlineClauseOptKind,
    getOptBadgeMeta,
    showDeckLimitAlertModal,
    ATTR_TEXT_PATTERNS,
    RACE_TEXT_PATTERNS,
    LINK_OFFSETS
  };

  function launchDefaultMode() {
    if (window.ygoDuel && typeof window.ygoDuel.open === 'function') {
      window.ygoDuel.open();
    } else {
      openSimulator();
    }
  }

  function initSimulatorBridge() {
    const startBtn = document.getElementById('btnStartSimulator');
    if (startBtn) {
      startBtn.addEventListener('click', launchDefaultMode);
    }

    window.ygoSimulator = {
      open: launchDefaultMode,
      openSolo: openSimulator,
      close: closeSimulator,
      getState: () => simState
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSimulatorBridge);
  } else {
    initSimulatorBridge();
  }
})();
