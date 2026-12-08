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
  let autoPlaceMode = true; // 自動選格模式：點特召/發動直接放進首個空格
  let mobileSidebarOpen = false;
  let activeModal = null; // { type: 'zone'|'customHand'|'excavate'|'overlays'|'token', ... }
  let customHandPicked = [];
  let zoneSearchQuery = '';
  let zoneTypeFilter = 'all';
  let zoneBatchPicked = new Set();
  let excavateCards = [];
  let excavateCustomCount = 3;
  let lpCustomAmount = 1000;
  let draggingInstId = null;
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

  function getCardPrimaryImg(cardId) {
    const app = getApp();
    if (app && typeof app.getCardImageUrls === 'function') {
      return app.getCardImageUrls(cardId)[0];
    }
    return `https://cdn.233.momobako.com/ygopro/pics/${cardId}.jpg`;
  }

  function getCardTypeFlags(inst) {
    const app = getApp();
    const T = app && app.TYPES ? app.TYPES : {};
    if (!inst || inst.isToken) {
      return {
        isMonster: true,
        isSpell: false,
        isTrap: false,
        isField: false,
        isExtra: false,
        isXyz: false,
        isLink: false,
        isPendulum: false
      };
    }
    const card = getCardMeta(inst.cardId);
    const type = card && card.data ? card.data.type : 0;
    return {
      isMonster: (type & (T.TYPE_MONSTER || 0x1)) !== 0,
      isSpell: (type & (T.TYPE_SPELL || 0x2)) !== 0,
      isTrap: (type & (T.TYPE_TRAP || 0x4)) !== 0,
      isField: (type & (T.TYPE_FIELD || 0x80000)) !== 0,
      isExtra: card && card.data ? Boolean(card.data.isExtra) : false,
      isXyz: (type & (T.TYPE_XYZ || 0x800000)) !== 0,
      isLink: (type & (T.TYPE_LINK || 0x4000000)) !== 0,
      isPendulum: (type & (T.TYPE_PENDULUM || 0x1000000)) !== 0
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

  function commitMutation(mutatorFn) {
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
    renderAll();
  }

  function undo() {
    if (historyStack.length === 0) return;
    redoStack.push(cloneState(simState));
    simState = historyStack.pop();
    pendingAction = null;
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
        inst.counters = 0;
        inst.negated = false;
        inst.extraFaceUp = false;
        inst.customStats = null;
      } else if (inst.zone !== prevZone && !(['emz', 'mmz'].includes(prevZone) && ['emz', 'mmz'].includes(inst.zone))) {
        // 跨區移動（例如怪獸貼後場、或後場怪獸跳回怪獸區）重置無效、計數與臨時數值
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
      inst.counters = 0;
      inst.negated = false;
      inst.extraFaceUp = false;
      inst.customStats = null;
      const label = opts.actionLabel || (inst.position === 'facedown_st' ? t('覆蓋場地', '覆盖场地') : t('發動場地', '发动场地'));
      pushLog(stateObj, `[${label}] ${cardName}`);
      return true;
    }

    // 牌堆類區域：hand / gy / banished / deck / extra
    detachFromCurrentZone(stateObj, instId);
    releaseOverlaysToGyIfLeavingField(stateObj, inst, finalDest);
    inst.zone = finalDest;
    inst.slotIndex = null;
    inst.usedEffect = false;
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
      if (!flags.isExtra && !flags.isPendulum) {
        toast(t('主牌組非靈擺卡片無法放入額外牌組', '主卡组非灵摆卡片无法放入额外卡组'));
        return false;
      }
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
    mobileSidebarOpen = false;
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
          <span class="sim-deck-title" id="simDeckTitle"></span>
        </div>
        <div class="sim-topbar-center">
          <button class="sim-btn sim-btn-primary" id="simBtnDeal5">${t('重抽 5 張', '重抽 5 张')}</button>
          <button class="sim-btn" id="simBtnDeal6">${t('後攻 6 張', '后攻 6 张')}</button>
          <button class="sim-btn sim-btn-accent" id="simBtnCustomHand">${t('自訂起手', '自订起手')}</button>
        </div>
        <div class="sim-topbar-right">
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
    document.getElementById('simBtnDeal5').addEventListener('click', () => startNewDeal(5));
    document.getElementById('simBtnDeal6').addEventListener('click', () => startNewDeal(6));
    document.getElementById('simBtnCustomHand').addEventListener('click', openCustomHandModal);

    document.getElementById('simBtnAutoPlace').addEventListener('click', () => {
      autoPlaceMode = !autoPlaceMode;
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
      commitMutation(s => {
        s.phase = 'DP';
        s.normalSummonUsed = false;
        s.summonCount = 0;
        Object.values(s.cards).forEach(c => {
          c.usedEffect = false;
          c.negated = false;
        });
        pushLog(s, t('=== 回合結束 / 新回合開始 (切換至 DP，重置通召權、計數、無效與已用標記) ===', '=== 回合结束 / 新回合开始 (切换至 DP，重置通召权、计数、无效与已用标记) ==='), 'system');
      });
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
    });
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
    if (pendingAction.type === 'place' || pendingAction.type === 'token') {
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
                    <img class="sim-card-img" src="${getCardPrimaryImg(topInst.cardId)}" alt="${esc(getInstCardName(topInst))}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${topInst.cardId})">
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
    const classes = ['sim-card'];
    if (isHand) classes.push('sim-hand-card');
    if (inst.instanceId === selectedInstId) classes.push('is-selected');
    if (multiIdx !== -1) classes.push('is-multi-selected');
    if (!isHand && inst.position) classes.push(`pos-${inst.position}`);
    if (!isFaceDown && inst.usedEffect) classes.push('is-used');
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
        <img class="sim-card-img" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${inst.cardId})">
      `;
    }

    const tags = [];
    if (multiIdx !== -1) {
      tags.push(`<span class="sim-card-tag sim-tag-multi">${t('選', '选')} ${multiIdx + 1}</span>`);
    } else if (!isHand && !isFaceDown && inst.negated) {
      tags.push(`<span class="sim-card-tag sim-tag-negated">${t('無效', '无效')}</span>`);
    } else if (!isHand && !isFaceDown && inst.usedEffect) {
      tags.push(`<span class="sim-card-tag sim-tag-used">${t('已用', '已用')}</span>`);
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

    const addBtn = (label, actionKey, style = '') => {
      btns.push(`<button class="sim-btn sim-btn-sm ${style}" data-act="${actionKey}">${label}</button>`);
    };

    if (inst.zone === 'hand') {
      if (flags.isMonster) {
        addBtn(t('通常召喚', '通常召唤'), 'ns', 'sim-btn-primary');
        addBtn(t('特召(攻)', '特召(攻)'), 'ss_atk', 'sim-btn-accent');
        addBtn(t('特召(守)', '特召(守)'), 'ss_def', 'sim-btn-accent');
        addBtn(t('裡側守備', '里侧守备'), 'set_mon');
        addBtn(flags.isPendulum ? t('貼靈擺/魔陷', '贴灵摆/魔陷') : t('貼魔陷區', '贴魔陷区'), 'place_st', 'sim-btn-accent');
        if (flags.isPendulum) {
          addBtn(t('表側進額外', '表侧进额外'), 'to_extra_fu');
        }
        addBtn(t('疊放素材', '叠放素材'), 'overlay');
      } else if (flags.isField) {
        addBtn(t('發動場地', '发动场地'), 'act_field', 'sim-btn-primary');
        addBtn(t('覆蓋場地', '覆盖场地'), 'set_field');
      } else {
        addBtn(t('發動', '发动'), 'act_st', 'sim-btn-primary');
        addBtn(t('覆蓋', '覆盖'), 'set_st');
        addBtn(t('怪獸特召', '怪兽特召'), 'ss_atk', 'sim-btn-accent');
      }
      addBtn(t('送墓', '送墓'), 'to_gy');
      addBtn(t('除外', '除外'), 'to_ban');
      addBtn(t('裡側除外', '里侧除外'), 'to_ban_fd');
      addBtn(t('回牌組頂', '回卡组顶'), 'to_deck_top');
      addBtn(t('回牌組底', '回卡组底'), 'to_deck_bottom');
      addBtn(t('洗回牌組', '洗回卡组'), 'to_deck_shuf');
    } else if (inst.zone === 'emz' || inst.zone === 'mmz') {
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
        addBtn(t('翻開發動', '翻开发动'), 'pos_atk', 'sim-btn-primary');
      } else {
        addBtn(t('蓋回裡側', '盖回里侧'), 'pos_fd_st');
        addBtn(inst.negated ? t('解除無效', '解除无效') : t('無效化', '无效化'), 'toggle_negated', inst.negated ? 'sim-btn-danger' : '');
      }
      addBtn(t('特召(攻)', '特召(攻)'), 'ss_atk', 'sim-btn-accent');
      addBtn(t('特召(守)', '特召(守)'), 'ss_def');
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
    // 若開啟自動選格模式，嘗試直接放入首個空格
    if (autoPlaceMode && !opts.forceManual) {
      for (const z of targetZones) {
        if (z === 'field') {
          commitMutation(s => moveCardInState(s, instId, 'field', opts));
          return;
        }
        const emptyIdx = simState.zones[z].findIndex(x => x === null);
        if (emptyIdx !== -1) {
          commitMutation(s => moveCardInState(s, instId, z, { ...opts, slotIndex: emptyIdx }));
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
      promptMsg: `${t('請點擊盤面高亮空格以放置', '请点击盘面高亮空格以放置')}：${getInstCardName(simState.cards[instId])}`
    };
    renderAll();
  }

  function executePendingTarget(zone, slot) {
    if (!pendingAction) return;
    const act = pendingAction;
    if (act.type === 'place') {
      commitMutation(s => moveCardInState(s, act.instId, zone, { ...act.opts, slotIndex: slot }));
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
    const name = getInstCardName(inst);

    switch (act) {
      case 'ns':
        requestPlacement(instId, ['mmz'], {
          position: 'atk',
          isNormalSummon: true,
          countSummon: true,
          actionLabel: t('通常召喚', '通常召唤')
        });
        break;
      case 'ss_atk':
        requestPlacement(instId, ['mmz', 'emz'], {
          position: 'atk',
          countSummon: true,
          actionLabel: t('特召(攻)', '特召(攻)')
        });
        break;
      case 'ss_def':
        requestPlacement(instId, ['mmz', 'emz'], {
          position: 'def',
          countSummon: true,
          actionLabel: t('特召(守)', '特召(守)')
        });
        break;
      case 'set_mon':
        requestPlacement(instId, ['mmz'], {
          position: 'facedown_def',
          isNormalSummon: true,
          actionLabel: t('裡側守備覆蓋', '里侧守备覆盖')
        });
        break;
      case 'act_field':
        commitMutation(s => moveCardInState(s, instId, 'field', { position: 'atk', actionLabel: t('發動場地', '发动场地') }));
        break;
      case 'set_field':
        commitMutation(s => moveCardInState(s, instId, 'field', { position: 'facedown_st', actionLabel: t('覆蓋場地', '覆盖场地') }));
        break;
      case 'act_st':
        requestPlacement(instId, ['stz'], { position: 'atk', actionLabel: t('發動', '发动') });
        break;
      case 'place_st':
        requestPlacement(instId, ['stz'], { position: 'atk', actionLabel: t('貼入魔陷區', '贴入魔陷区') });
        break;
      case 'set_st':
        requestPlacement(instId, ['stz'], { position: 'facedown_st', actionLabel: t('覆蓋', '覆盖') });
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
      case 'pos_atk':
        commitMutation(s => {
          s.cards[instId].position = 'atk';
          pushLog(s, `[${t('表側攻擊', '表侧攻击')}] ${name}`);
        });
        break;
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
          pushLog(s, `[${t('蓋為裡側守備', '盖为里侧守备')}] ${name}`);
        });
        break;
      case 'pos_fd_st':
        commitMutation(s => {
          const c = s.cards[instId];
          c.position = 'facedown_st';
          c.negated = false;
          c.counters = 0;
          c.customStats = null;
          c.usedEffect = false;
          pushLog(s, `[${t('蓋為裡側', '盖为里侧')}] ${name}`);
        });
        break;
      case 'toggle_used':
        commitMutation(s => {
          s.cards[instId].usedEffect = !s.cards[instId].usedEffect;
          pushLog(s, `[${s.cards[instId].usedEffect ? t('已發動效果', '已发动效果') : t('重置效果標記', '重置效果标记')}] ${name}`);
        });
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

    const pdescBlock = langObj.pdesc
      ? `<div class="sim-detail-desc-box"><div class="sim-detail-section-label">${t('靈擺效果', '灵摆效果')}</div><div class="sim-detail-desc-text">${esc(langObj.pdesc.trim())}</div></div>`
      : '';

    panel.innerHTML = `
      <div class="sim-detail-top">
        <img class="sim-detail-thumb" id="simDetailImg" src="${getCardPrimaryImg(card.id)}" alt="${esc(langObj.name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${card.id})">
        <div class="sim-detail-meta">
          <div class="sim-detail-name">${esc(langObj.name)}</div>
          <div class="sim-detail-sub">${esc(langObj.typesStr || '')}</div>
          <div class="sim-detail-stats">${chips.join('')}</div>
        </div>
      </div>
      ${pdescBlock}
      <div class="sim-detail-desc-box">
        <div class="sim-detail-section-label">${t('卡片效果', '卡片效果')}</div>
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
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => toast(t('已複製 Combo 步驟文字', '已复制 Combo 步骤文字')));
      } else {
        toast(t('瀏覽器不支援自動複製', '浏览器不支持自动复制'));
      }
    });

    document.getElementById('simBtnExportJson').addEventListener('click', () => {
      const payload = JSON.stringify({
        deckName: simState.deckName,
        exportedAt: new Date().toISOString(),
        logs: simState.logs,
        finalState: simState
      }, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${simState.deckName}_combo_log.json`;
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
  function openModal(modalObj) {
    activeModal = modalObj;
    const backdrop = document.getElementById('simModalBackdrop');
    backdrop.classList.add('active');
    renderModalContent();
  }

  function closeModal() {
    activeModal = null;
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
          const cornerBadge = (zone === 'banished' && inst.position === 'facedown_banished')
            ? `<span class="sim-card-tag sim-tag-used" style="top:4px;left:4px;">${t('裡側', '里侧')}</span>`
            : ((zone === 'extra' && inst.extraFaceUp)
              ? `<span class="sim-card-tag sim-tag-extra-fu" style="top:4px;left:4px;">${t('表側', '表侧')}</span>`
              : '');

          let btns = '';
          if (zone === 'deck') {
            btns = `
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('加手', '加手')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('堆墓', '堆墓')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('特召攻', '特召攻')}</button>
                <button class="sim-mini-btn" data-zact="ss_def" data-id="${id}">${t('特召守', '特召守')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                ${flags.isPendulum ? `<button class="sim-mini-btn" data-zact="to_extra_fu" data-id="${id}">${t('表側額外', '表侧额外')}</button>` : `<button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>`}
              ` : `
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('發動/貼', '发动/贴')}</button>
                <button class="sim-mini-btn" data-zact="set_st" data-id="${id}">${t('直接蓋', '直接盖')}</button>
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
                <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              `}
              ${flags.isPendulum ? `<button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>` : ''}
              <button class="sim-mini-btn ${flags.isPendulum ? '' : 'btn-full'}" data-zact="to_ban_fd" data-id="${id}">${t('裡側除外', '里侧除外')}</button>
            `;
          } else if (zone === 'extra') {
            btns = `
              <button class="sim-mini-btn" data-zact="ss_emz" data-id="${id}">${t('出 EMZ', '出 EMZ')}</button>
              <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('出 MMZ(攻)', '出 MMZ(攻)')}</button>
              <button class="sim-mini-btn" data-zact="ss_def" data-id="${id}">${t('出 MMZ(守)', '出 MMZ(守)')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('送墓', '送墓')}</button>
              <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              <button class="sim-mini-btn" data-zact="to_ban_fd" data-id="${id}">${t('裡側除外', '里侧除外')}</button>
              <button class="sim-mini-btn ${inst.extraFaceUp ? '' : 'btn-full'}" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ${inst.extraFaceUp ? `<button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('回收手牌', '回收手牌')}</button>` : ''}
            `;
          } else if (zone === 'gy') {
            btns = `
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('回收手牌', '回收手牌')}</button>
              <button class="sim-mini-btn" data-zact="to_ban" data-id="${id}">${t('除外', '除外')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('蘇生(攻)', '苏生(攻)')}</button>
                <button class="sim-mini-btn" data-zact="ss_def" data-id="${id}">${t('蘇生(守)', '苏生(守)')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ` : `
                <button class="sim-mini-btn" data-zact="set_st" data-id="${id}">${t('覆蓋場上', '覆盖场上')}</button>
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('表側放置', '表侧放置')}</button>
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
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
            btns = `
              <button class="sim-mini-btn" data-zact="to_hand" data-id="${id}">${t('回手牌', '回手牌')}</button>
              <button class="sim-mini-btn" data-zact="to_gy" data-id="${id}">${t('回墓地', '回墓地')}</button>
              ${flags.isMonster ? `
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('歸還(攻)', '归还(攻)')}</button>
                <button class="sim-mini-btn" data-zact="ss_def" data-id="${id}">${t('歸還(守)', '归还(守)')}</button>
                <button class="sim-mini-btn" data-zact="place_st" data-id="${id}">${t('貼魔陷', '贴魔陷')}</button>
                <button class="sim-mini-btn" data-zact="overlay" data-id="${id}">${t('疊放素材', '叠放素材')}</button>
              ` : `
                <button class="sim-mini-btn" data-zact="act_st" data-id="${id}">${t('表側放置', '表侧放置')}</button>
                <button class="sim-mini-btn" data-zact="ss_atk" data-id="${id}">${t('怪獸特召', '怪兽特召')}</button>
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
            <div class="sim-zone-card-tile ${isPicked ? 'is-picked' : ''}" data-tile-id="${id}">
              <div class="sim-zone-card-thumb-wrap" data-pick-id="${id}" title="${t('點擊卡圖可勾選批次操作並查看效果', '点击卡图可勾选批次操作并查看效果')}">
                <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${inst.cardId})">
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
    searchInput.addEventListener('input', (e) => {
      zoneSearchQuery = e.target.value;
      renderZoneModal(box, zone);
      const nextInput = document.getElementById('simZoneSearchInput');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
      }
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
        if (zact === 'ss_emz') {
          closeModal();
          requestPlacement(id, ['emz', 'mmz'], { position: 'atk', countSummon: true, actionLabel: t('額外特召', '额外特召') });
        } else if (zact === 'ss_atk') {
          closeModal();
          requestPlacement(id, ['mmz', 'emz'], { position: 'atk', countSummon: true, actionLabel: t('特召(攻)', '特召(攻)') });
        } else if (zact === 'ss_def') {
          closeModal();
          requestPlacement(id, ['mmz', 'emz'], { position: 'def', countSummon: true, actionLabel: t('特召(守)', '特召(守)') });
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
            <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(item.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${item.cardId})">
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
    inp.addEventListener('input', (e) => {
      zoneSearchQuery = e.target.value;
      renderCustomHandModal(box);
      const nextInp = document.getElementById('simCHSearch');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
      }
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
                <img class="sim-zone-card-thumb" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${inst.cardId})">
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
            : `<img class="sim-zone-card-thumb" src="${getCardPrimaryImg(mat.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${mat.cardId})">`;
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

  // ================= 啟動綁定 =================
  function initSimulatorBridge() {
    const startBtn = document.getElementById('btnStartSimulator');
    if (startBtn) {
      startBtn.addEventListener('click', openSimulator);
    }

    window.ygoSimulator = {
      open: openSimulator,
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
