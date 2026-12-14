/**
 * Yu-Gi-Oh! Master Duel 100% 全自動雙人對戰引擎 (玩家 vs 電腦(自己))
 * 核心架構：
 *   1. 內嵌真實 YGOPro 開源 C++ 規則核心 WebAssembly (edo9300/ygopro-core -> ocgcore.wasm)
 *   2. 從線上 ProjectIgnis/CardScripts 動態載入並快取核心庫與牌組卡片的官方 .lua 腳本
 *   3. 即時同步 C++ 決鬥記憶體狀態 (duelQueryField / duelQueryLocation) 驅動 Master Duel 雙人鏡像介面與電腦(自己) AI
 */
(function () {
  'use strict';

  const PHASES = ['DP', 'SP', 'MP1', 'BP', 'MP2', 'EP'];

  // ProjectIgnis/CardScripts 核心引擎必要 Lua 函式庫清單 (支援 JSPI 非同步與 Sync 同步雙模式預載)
  const CORE_LUA_FILES = [
    'constant.lua',
    'utility.lua',
    'archetype_setcode_constants.lua',
    'card_counter_constants.lua',
    'cards_specific_functions.lua',
    'chain.lua',
    'debug_utility.lua',
    'deprecated_functions.lua',
    'proc_equip.lua',
    'proc_fusion.lua',
    'proc_fusion_spell.lua',
    'proc_gemini.lua',
    'proc_link.lua',
    'proc_maximum.lua',
    'proc_normal.lua',
    'proc_pendulum.lua',
    'proc_persistent.lua',
    'proc_ritual.lua',
    'proc_rush.lua',
    'proc_skill.lua',
    'proc_spirit.lua',
    'proc_synchro.lua',
    'proc_union.lua',
    'proc_workaround.lua',
    'proc_xyz.lua'
  ];

  // HINTMSG 選擇提示常數繁簡對照表 (對應 constant.lua 500~580)
  const HINTMSG_MAP = {
    500: ['請選擇要解放的卡片', '请选择要解放的卡片'],
    501: ['請選擇要捨棄的手牌', '请选择要丢弃的手卡'],
    502: ['請選擇要破壞的卡片', '请选择要破坏的卡片'],
    503: ['請選擇要除外的卡片', '请选择要除外的卡片'],
    504: ['請選擇要送去墓地的卡片', '请选择要送去墓地的卡片'],
    505: ['請選擇要返回手牌的卡片', '请选择要返回手卡的卡片'],
    506: ['請選擇要加入手牌的卡片', '请选择要加入手卡的卡片'],
    507: ['請選擇要返回牌組的卡片', '请选择要返回卡组的卡片'],
    508: ['請選擇要通常召喚的怪獸', '请选择要通常召唤的怪兽'],
    509: ['請選擇要特殊召喚的怪獸', '请选择要特殊召唤的怪兽'],
    510: ['請選擇要覆蓋到場上的卡片', '请选择要盖放到场上的卡片'],
    511: ['請選擇融合素材', '请选择融合素材'],
    512: ['請選擇同步素材', '请选择同调素材'],
    513: ['請選擇超量素材', '请选择超量素材'],
    514: ['請選擇表側表示的卡片', '请选择表侧表示的卡片'],
    515: ['請選擇裡側表示的卡片', '请选择里侧表示的卡片'],
    516: ['請選擇攻擊表示的怪獸', '请选择攻击表示的怪兽'],
    517: ['請選擇守備表示的怪獸', '请选择守备表示的怪兽'],
    518: ['請選擇要裝備的對象', '请选择要装备的对象'],
    519: ['請選擇要取除的超量素材', '请选择要取除的超量素材'],
    520: ['請選擇要轉移控制權的怪獸', '请选择要转移控制权的怪兽'],
    521: ['請選擇代替破壞的卡片', '请选择代替破坏的卡片'],
    526: ['請選擇給對方觀看的卡片', '请选择给对方观看的卡片'],
    527: ['請選擇要放置到場上的卡片', '请选择要放置到场上的卡片'],
    528: ['請選擇要變更表示形式的怪獸', '请选择要变更表示形式的怪兽'],
    531: ['請選擇上級召喚要解放的怪獸', '请选择上级召唤要解放的怪兽'],
    532: ['請選擇要取除超量素材的怪獸', '请选择要取除超量素材的怪兽'],
    533: ['請選擇連結素材', '请选择连接素材'],
    549: ['請選擇攻擊對象', '请选择攻击对象'],
    550: ['請選擇要發動的效果', '请选择要发动的效果'],
    551: ['請選擇效果對象', '请选择效果对象'],
    555: ['請選擇要適用的項目', '请选择要适用的项目'],
    556: ['請選擇要適用的效果', '请选择要适用的效果'],
    560: ['請選擇卡片', '请选择卡片'],
    561: ['請選擇表示形式', '请选择表示形式'],
    562: ['請宣言屬性', '请宣言属性'],
    563: ['請宣言種族', '请宣言种族'],
    564: ['請宣言卡名', '请宣言卡名'],
    565: ['請宣言數字', '请宣言数字'],
    569: ['請選擇要放置的區域', '请选择要放置的区域'],
    570: ['請選擇要封鎖的區域', '请选择要封锁的区域'],
    571: ['請選擇移動目標區域', '请选择移动目标区域'],
    572: ['請選擇要取除的指示物', '请选择要取除的指示物'],
    575: ['請選擇要無效的卡片', '请选择要无效的卡片'],
    578: ['請選擇要疊放為超量素材的卡片', '请选择要叠放为超量素材的卡片']
  };

  let isOpen = false;
  let duelSessionId = 0;
  let duelState = null;
  let selectedInstId = null;
  let previewCardCode = 0;
  let lastInspectedCode = 0;
  let lastRenderedDetailKey = '';
  let activeSidebarTab = 'detail'; // 'detail' | 'log'
  let mobileSidebarOpen = false;
  let promptFieldPeekMode = false;
  let speedPreset = 'x1'; // 'x1' (初始連鎖 2s) | 'x2' (兩倍速 1s) | 'custom'
  let chainBeatMs = 2000;
  let aiDelayMs = 1500;
  let eventBeatMs = 1200;
  let pendingUiResolver = null;
  let currentPrompt = null;
  let floatingMenuInstId = null;
  let centerPhaseMenuOpen = false;
  let zoneViewer = null;

  // 線上房間多人連線與即時觀戰上下文
  let activePerspectiveTeam = null; // null | 0 | 1 (房主在產生遠端對手視角資料時暫時切換)
  let roomHostCtx = null; // 房主權威端上下文
  let remoteGuestBridge = null; // 房客／觀戰端通訊橋接
  let pendingRemotePrompt = null; // { promptId, clientId, team, resolve, reject }
  let remotePromptSeq = 0;

  // WASM 核心、BabelCDB 字段相容補丁與線上 Lua 快取單例
  let ocgMod = null;
  let ocgCore = null;
  let ocgHasJspi = false;
  let ocgVersion = [0, 0];
  let activeDuelHandle = null;
  let edbPatch = null; // { overrides: { [id]: [setcode, alias] }, tokens: { [id]: [...] }, setcodeRemap: { [sc]: edbSc } }

  const luaMemoryCache = new Map([
    ['c0.lua', ''],
    ['proc_unofficial.lua', ''],
    ['unofficial_proc.lua', '']
  ]);
  const luaInflightMap = new Map();
  const luaDescCache = new Map(); // code -> Map<idx, { tw, cn, sym?, isTrigger? }>
  const luaCardTriggerInfo = new Map(); // code -> { hasTrigger: boolean, hasQuick: boolean }
  const tokenMetaCache = new Map(); // tokenCode -> { nameTw, nameCn, atk, def, level, race, attribute, setcodes }
  let exactNameCodeMap = null;

  const sysStringsCn = new Map();
  const victoryStringsCn = new Map();
  const counterStringsCn = new Map();
  let stringsLoaded = false;

  let luaIdbPromise = null;

  class DuelAbortedError extends Error {
    constructor() {
      super('DUEL_ABORTED');
      this.name = 'DuelAbortedError';
    }
  }

  // ================= 基礎工具與雙語轉換 =================
  function getApp() {
    return window.ygoApp || null;
  }

  function getPsct() {
    return window.ygoPsctEngine || null;
  }

  function isTw() {
    const app = getApp();
    return !app || app.state.currentLang !== 'zh_cn';
  }

  function t(tw, cn) {
    return isTw() ? tw : (cn || tw);
  }

  function toLang(cnOrTwText) {
    if (!cnOrTwText) return '';
    const app = getApp();
    if (isTw() && app && typeof app.toTraditional === 'function') {
      return app.toTraditional(cnOrTwText);
    }
    return cnOrTwText;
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
    if (app && typeof app.showToast === 'function') app.showToast(msg);
  }

  function getCardMeta(cardId) {
    const code = Number(cardId);
    if (!code) return null;
    const psct = getPsct();
    if (psct) {
      const m = psct.getCardMeta(code);
      if (m) return m;
    }
    const app = getApp();
    return (app && app.state && app.state.allCards.get(code)) || null;
  }

  function getCardPrimaryImg(cardId) {
    const code = Number(cardId);
    const psct = getPsct();
    if (psct) return psct.getCardPrimaryImg(code);
    return `https://cdn.233.momobako.com/ygopro/pics/${code}.jpg`;
  }

  function getCardNameByCode(code) {
    const num = Number(code || 0);
    if (!num) return t('裡側卡片', '里侧卡片');
    const meta = getCardMeta(num);
    if (meta) return isTw() ? meta.zh_tw.name : meta.zh_cn.name;
    const tok = tokenMetaCache.get(num);
    if (tok) return isTw() ? tok.nameTw : tok.nameCn;
    return `${t('衍生物', '衍生物')} #${num}`;
  }

  function getPlayerName(uiSide) {
    if (duelState && duelState.playerNames && duelState.playerNames[uiSide]) {
      return duelState.playerNames[uiSide];
    }
    const app = getApp();
    const myCustomName = (app && typeof app.getPlayerName === 'function') ? app.getPlayerName() : t('玩家', '玩家');
    return uiSide === 0 ? myCustomName : t('電腦(自己)', '电脑(自己)');
  }

  function withPerspective(targetOcgTeam, fn) {
    const prev = activePerspectiveTeam;
    activePerspectiveTeam = Number(targetOcgTeam);
    try {
      return fn();
    } finally {
      activePerspectiveTeam = prev;
    }
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sleep(sessionId, ms) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (sessionId !== duelSessionId || !isOpen) {
          reject(new DuelAbortedError());
          return;
        }
        resolve();
      }, ms);
    });
  }

  function assertSession(sessionId) {
    if (sessionId !== duelSessionId || !isOpen || !duelState) {
      throw new DuelAbortedError();
    }
  }

  function pushLog(text, kind = 'action') {
    if (!duelState || !text) return;
    duelState.logs.push({
      step: duelState.logs.length + 1,
      turn: duelState.turnNumber,
      phase: duelState.phase,
      kind,
      text
    });
  }

  function showBanner(msg) {
    if (!duelState) return;
    duelState.bannerMsg = msg;
    renderAll();
  }

  // ================= Lua IndexedDB 持久快取與多源 CDN 動態載入器 =================
  function openLuaCacheDB() {
    if (luaIdbPromise) return luaIdbPromise;
    luaIdbPromise = new Promise((resolve) => {
      try {
        if (!window.indexedDB) {
          resolve(null);
          return;
        }
        const req = window.indexedDB.open('YGO_OCGCORE_LUA_CACHE_V1', 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('scripts')) {
            db.createObjectStore('scripts', { keyPath: 'name' });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => resolve(null);
      } catch (err) {
        resolve(null);
      }
    });
    return luaIdbPromise;
  }

  async function readLuaFromIdb(name) {
    const db = await openLuaCacheDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('scripts', 'readonly');
        const req = tx.objectStore('scripts').get(name);
        req.onsuccess = () => {
          const val = req.result;
          if (val && typeof val.content === 'string' && val.content.length > 0) {
            resolve(val.content);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function writeLuaToIdb(name, content) {
    if (!content) return;
    const db = await openLuaCacheDB();
    if (!db) return;
    try {
      const tx = db.transaction('scripts', 'readwrite');
      tx.objectStore('scripts').put({ name, content, ts: Date.now() });
    } catch (e) {
      // ignore quota error
    }
  }

  function normalizeScriptName(rawName) {
    return String(rawName || '')
      .trim()
      .replace(/\\/g, '/')
      .replace(/^(\.\/|script\/|scripts\/|official\/|pre-release\/)+/i, '');
  }

  async function fetchTextWithTimeout(url, timeoutMs = 8500) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) return null;
      return await resp.text();
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchLuaScript(rawName) {
    const clean = normalizeScriptName(rawName);
    if (!clean) return '';
    if (luaMemoryCache.has(clean)) return luaMemoryCache.get(clean);

    if (luaInflightMap.has(clean)) {
      return await luaInflightMap.get(clean);
    }

    const job = (async () => {
      const cached = await readLuaFromIdb(clean);
      if (cached !== null) {
        luaMemoryCache.set(clean, cached);
        registerLuaMetadataIfCard(clean, cached);
        return cached;
      }

      const isCardScript = /^c\d+\.lua$/i.test(clean);
      const urls = isCardScript
        ? [
            `https://cdn.jsdelivr.net/gh/ProjectIgnis/CardScripts@master/official/${clean}`,
            `https://cdn.jsdelivr.net/gh/ProjectIgnis/CardScripts@master/pre-release/${clean}`,
            `https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/official/${clean}`,
            `https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/pre-release/${clean}`,
            `https://cdn.jsdelivr.net/gh/Fluorohydride/ygopro-scripts@master/${clean}`
          ]
        : [
            `https://cdn.jsdelivr.net/gh/ProjectIgnis/CardScripts@master/${clean}`,
            `https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/${clean}`
          ];

      for (const u of urls) {
        const txt = await fetchTextWithTimeout(u);
        if (txt !== null && txt.length > 0) {
          luaMemoryCache.set(clean, txt);
          writeLuaToIdb(clean, txt);
          registerLuaMetadataIfCard(clean, txt);
          return txt;
        }
      }

      // 若查無腳本 (例如通常怪獸如青眼白龍 c89631139.lua 本就無效果腳本)，快取空字串避免重複 404
      luaMemoryCache.set(clean, '');
      return '';
    })();

    luaInflightMap.set(clean, job);
    try {
      return await job;
    } finally {
      luaInflightMap.delete(clean);
    }
  }

  // 從載入的 c<id>.lua 自動解析 aux.Stringid(id, idx) 對應的中文效果描述、誘發類型與衍生物數值！
  function registerLuaMetadataIfCard(cleanName, luaText) {
    const m = cleanName.match(/^c(\d+)\.lua$/i);
    if (!m || !luaText) return;
    const code = Number(m[1]);
    if (!luaCardTriggerInfo.has(code)) {
      luaCardTriggerInfo.set(code, {
        hasTrigger: /EFFECT_TYPE_TRIGGER_[OF]|EFFECT_TYPE_FLIP|AddFlipSummon/i.test(luaText),
        hasQuick: /EFFECT_TYPE_QUICK_[OF]/i.test(luaText)
      });
    }
    if (!luaDescCache.has(code)) {
      luaDescCache.set(code, buildCardStringIdMap(code, luaText));
    }

    // 解析衍生物資訊：例如 IsPlayerCanSpecialSummonMonster(tp, TOKEN_ID, setcode, TYPES_TOKEN, atk, def, lv, race, attr)
    const tokRe = /IsPlayerCanSpecialSummonMonster\s*\([^,]+,\s*(id\s*\+\s*1|\d{5,9})\s*,\s*([^,]+),\s*[^,]+,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*([^,]+),\s*([^,)\s]+)/g;
    let tm;
    while ((tm = tokRe.exec(luaText)) !== null) {
      const tokCode = tm[1].includes('id') ? code + 1 : Number(tm[1]);
      if (tokCode && !tokenMetaCache.has(tokCode)) {
        const srcMeta = getCardMeta(code);
        let nameCn = '衍生物';
        if (srcMeta && srcMeta.zh_cn && srcMeta.zh_cn.desc) {
          const nm = srcMeta.zh_cn.desc.match(/「([^」]*衍生物[^」]*)」/);
          if (nm) nameCn = nm[1];
        }
        tokenMetaCache.set(tokCode, {
          nameCn,
          nameTw: toLang(nameCn),
          atk: Math.max(0, Number(tm[3]) || 0),
          def: Math.max(0, Number(tm[4]) || 0),
          level: Number(tm[5]) || 1,
          race: 0,
          attribute: 0,
          setcodes: []
        });
      }
    }
  }

  function translateLuaCommentHint(comment) {
    if (!comment) return null;
    const c = comment.toLowerCase();
    if (c.includes('pendulum')) return ['靈擺效果', '灵摆效果'];
    if (c.includes('xyz summon')) return ['進行超量召喚', '进行超量召唤'];
    if (c.includes('synchro summon')) return ['進行同步召喚', '进行同调召唤'];
    if (c.includes('link summon')) return ['進行連結召喚', '进行连接召唤'];
    if (c.includes('fusion summon')) return ['進行融合召喚', '进行融合召唤'];
    if (c.includes('special summon')) return ['特殊召喚', '特殊召唤'];
    if (c.includes('normal summon')) return ['通常召喚', '通常召唤'];
    if (c.includes('draw')) return ['抽牌效果', '抽卡效果'];
    if (c.includes('add') && c.includes('hand') || c.includes('search')) return ['檢索 / 加入手牌', '检索 / 加入手卡'];
    if (c.includes('destroy')) return ['破壞效果', '破坏效果'];
    if (c.includes('banish')) return ['除外效果', '除外效果'];
    if (c.includes('negate')) return ['無效效果', '无效效果'];
    if (c.includes('attach')) return ['補充超量素材', '补充超量素材'];
    if (c.includes('to the gy') || c.includes('to grave') || c.includes('send')) return ['送去墓地效果', '送去墓地效果'];
    if (c.includes('set')) return ['覆蓋卡片效果', '盖放卡片效果'];
    return null;
  }

  function extractBalancedCallBlocks(luaText, funcPattern) {
    const blocks = [];
    const re = new RegExp(funcPattern + '\\s*\\(', 'g');
    let m;
    while ((m = re.exec(luaText)) !== null) {
      const openIdx = luaText.indexOf('(', m.index);
      if (openIdx === -1) continue;
      let depth = 1;
      let pos = openIdx + 1;
      while (pos < luaText.length && depth > 0) {
        const ch = luaText[pos];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        pos++;
      }
      const callStr = luaText.slice(m.index, pos);
      const afterStr = luaText.slice(pos, Math.min(luaText.length, pos + 450));
      const ids = [];
      const idRe = /Stringid\s*\(\s*id\s*,\s*(\d+)\s*\)/g;
      let im;
      while ((im = idRe.exec(callStr)) !== null) {
        ids.push(Number(im[1]));
      }
      if (ids.length > 0) {
        blocks.push({ ids, callStr, afterStr, startPos: m.index });
      }
    }
    return blocks;
  }

  function inferInlineOptionPairs(idsCount, afterLua, fullCnDesc, fullTwDesc) {
    // 針對卡片效果文中非「●」列點、而是寫在同一句「A或B」的子選項 (例如「回到牌組最上面或最下面」) 精準提取原文字句！
    if (idsCount === 2) {
      if (/SEQ_DECKTOP|SEQ_DECKBOTTOM/i.test(afterLua) || /(最上面或最下面|上面或下面)/.test(fullCnDesc)) {
        const mTw = fullTwDesc.match(/((?:回到|放到|放置[在到於]?)(?:牌組|卡組)(?:的)?最?上面)或(最?下面)/);
        if (mTw) {
          const prefixTw = mTw[1].replace(/最?上面$/, '');
          const mCn = fullCnDesc.match(/((?:回到|放到|放置[在到于]?)(?:卡组|牌组)(?:的)?最?上面)或(最?下面)/);
          const prefixCn = mCn ? mCn[1].replace(/最?上面$/, '') : '回到卡组';
          return [
            { tw: mTw[1], cn: mCn ? mCn[1] : `${prefixCn}最上面` },
            { tw: `${prefixTw}${mTw[2]}`, cn: `${prefixCn}${mCn ? mCn[2] : '最下面'}` }
          ];
        }
        return [
          { tw: '放置／回到牌組最上面', cn: '放置／回到卡组最上面' },
          { tw: '放置／回到牌組最下面', cn: '放置／回到卡组最下面' }
        ];
      }
      if (/UPDATE_LEVEL/i.test(afterLua) || /等級.*(上升|提高)或(下降|降低)|等级.*(上升|提高)或(下降|降低)/.test(fullCnDesc)) {
        return [
          { tw: '等級上升', cn: '等级上升' },
          { tw: '等級下降', cn: '等级下降' }
        ];
      }
      if (/POS_FACEUP_ATTACK/i.test(afterLua) && /POS_FACEDOWN_DEFENSE/i.test(afterLua)) {
        return [
          { tw: '表側攻擊表示', cn: '表侧攻击表示' },
          { tw: '裡側守備表示', cn: '里侧守备表示' }
        ];
      }
      const quotePairTw = fullTwDesc.match(/「([^」]+)」或「([^」]+)」/);
      const quotePairCn = fullCnDesc.match(/「([^」]+)」或「([^」]+)」/);
      if (quotePairTw && quotePairCn) {
        return [
          { tw: `「${quotePairTw[1]}」`, cn: `「${quotePairCn[1]}」` },
          { tw: `「${quotePairTw[2]}」`, cn: `「${quotePairCn[2]}」` }
        ];
      }
    }
    if (idsCount === 3 && (/TYPE_MONSTER/i.test(afterLua) && /TYPE_SPELL/i.test(afterLua) && /TYPE_TRAP/i.test(afterLua))) {
      return [
        { tw: '怪獸卡', cn: '怪兽卡' },
        { tw: '魔法卡', cn: '魔法卡' },
        { tw: '陷阱卡', cn: '陷阱卡' }
      ];
    }
    return null;
  }

  function analyzeSectionClausesFallback(meta, section = 'monster', lang = 'zh_tw') {
    const app = getApp();
    if (app && typeof app.analyzeCardSectionOpt === 'function') {
      return app.analyzeCardSectionOpt(meta, section, lang);
    }
    const raw = meta ? (section === 'pendulum' ? meta[lang].pdesc : meta[lang].desc) : '';
    const clauses = [];
    for (const line of String(raw || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
      const cm = line.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*[：:]?\s*(.*)$/);
      if (cm) {
        clauses.push({
          symbol: cm[1],
          isNumbered: true,
          cnBody: line,
          dispBody: cm[2] || line,
          optKind: 'none',
          optCss: 'is-none',
          optLabel: lang === 'zh_tw' ? '無1回合1次' : '无1回合1次',
          optShort: lang === 'zh_tw' ? '無限制' : '无限制',
          bullets: []
        });
      }
    }
    return { isNormalMonster: false, summonReq: '', optBanners: [], headerNotes: [], clauses };
  }

  function scoreLuaBlockAgainstClause(effectBlock, cnClauseBody, optKind, isPhaseEnd) {
    let score = 0;
    const isHopt = /SetCountLimit\s*\([^)]*id/.test(effectBlock);
    const isSopt = !isHopt && /SetCountLimit\s*\(/.test(effectBlock);
    if (isHopt && (optKind === 'hopt' || optKind === 'dopt' || optKind === 'hopt_shared' || optKind === 'hopt_card_act' || optKind === 'hopt_multi')) score += 6;
    if (isSopt && (optKind === 'sopt' || optKind === 'faceup_once')) score += 5;
    if (!isHopt && !isSopt && (optKind === 'none' || optKind === 'bullet_hopt' || optKind === 'chain_once')) score += 4;
    if (isHopt && optKind === 'none') score -= 4;

    if (/EVENT_DRAW/.test(effectBlock) && /抽到/.test(cnClauseBody)) score += 10;
    if (/EVENT_(?:SP)?SUMMON_SUCCESS/.test(effectBlock) && /(?:召唤|特殊召唤)的场合/.test(cnClauseBody)) score += 9;
    if (/PHASE_END/.test(effectBlock) && /结束阶段/.test(cnClauseBody)) score += 10;
    if (/PHASE_END/.test(effectBlock) && !/结束阶段/.test(cnClauseBody)) score -= 6;
    if (/EFFECT_TYPE_QUICK_[OF]/.test(effectBlock) && /(?:自己[·・]对方|对方).*回合|作为连锁|效果发动时/.test(cnClauseBody)) score += 5;
    if (/EFFECT_TYPE_IGNITION/.test(effectBlock) && !/结束阶段|抽到时/.test(cnClauseBody)) score += 3;
    if (/LOCATION_GRAVE/.test(effectBlock) && /墓地/.test(cnClauseBody)) score += 6;
    if (/LOCATION_HAND/.test(effectBlock) && /手卡/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_DRAW/.test(effectBlock) && /抽\d+张/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_SPECIAL_SUMMON/.test(effectBlock) && /特殊召唤|超量召唤|同调召唤|融合召唤|连接召唤/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_TODECK/.test(effectBlock) && /回到.*卡组|卡组最(?:上|下)面/.test(cnClauseBody)) score += 5;
    if (/CATEGORY_TOHAND|CATEGORY_SEARCH/.test(effectBlock) && /加入手卡/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_DESTROY/.test(effectBlock) && /破坏/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_REMOVE/.test(effectBlock) && /除外/.test(cnClauseBody)) score += 4;
    if (/CATEGORY_NEGATE|CATEGORY_DISABLE/.test(effectBlock) && /无效/.test(cnClauseBody)) score += 4;
    if (/SelectEffect\s*\(/.test(effectBlock) && /以下(?:效果)?选择/.test(cnClauseBody)) score += 8;
    if (isPhaseEnd && /结束阶段/.test(cnClauseBody)) score += 4;
    return score;
  }

  function buildCardStringIdMap(code, luaText) {
    const res = new Map();
    const meta = getCardMeta(code);

    const parsedTw = meta ? analyzeSectionClausesFallback(meta, 'monster', 'zh_tw') : { clauses: [] };
    const parsedCn = meta ? analyzeSectionClausesFallback(meta, 'monster', 'zh_cn') : { clauses: [] };
    const parsedPendTw = meta && meta.zh_tw && meta.zh_tw.pdesc ? analyzeSectionClausesFallback(meta, 'pendulum', 'zh_tw') : { clauses: [] };
    const parsedPendCn = meta && meta.zh_cn && meta.zh_cn.pdesc ? analyzeSectionClausesFallback(meta, 'pendulum', 'zh_cn') : { clauses: [] };

    const clausesCn = [];
    const clausesTw = [];
    const bulletsTw = [];
    const bulletsCn = [];
    const pushSectionClauses = (pTw, pCn, isPend = false) => {
      (pCn.clauses || []).forEach((clCn, idx) => {
        const clTw = (pTw.clauses && pTw.clauses[idx]) || clCn;
        const sym = clCn.symbol || '';
        const prefix = sym ? `${sym}：` : '';
        const fullCn = `${prefix}${clCn.dispBody || clCn.cnBody || ''}`;
        const fullTw = `${prefix}${clTw.dispBody || fullCn}`;
        clausesCn.push({
          sym,
          full: fullCn,
          short: fullCn.length > 44 ? `${fullCn.slice(0, 44)}…` : fullCn,
          cnBody: clCn.cnBody || '',
          optKind: clCn.optKind || 'none',
          optCss: clCn.optCss || 'is-none',
          optLabel: clCn.optLabel || '无1回合1次',
          optShort: clCn.optShort || '无限制',
          isPend
        });
        clausesTw.push({
          sym,
          full: fullTw,
          short: fullTw.length > 44 ? `${fullTw.slice(0, 44)}…` : fullTw,
          optKind: clTw.optKind || 'none',
          optCss: clTw.optCss || 'is-none',
          optLabel: clTw.optLabel || '無1回合1次',
          optShort: clTw.optShort || '無限制',
          isPend
        });
        (clCn.bullets || []).forEach((bCn, bIdx) => {
          const bTw = (clTw.bullets && clTw.bullets[bIdx]) || bCn;
          bulletsCn.push({
            text: bCn.dispBody || bCn.cnBody || '',
            optKind: bCn.optKind,
            optCss: bCn.optCss || '',
            optLabel: bCn.optLabel || ''
          });
          bulletsTw.push({
            text: bTw.dispBody || bCn.dispBody || '',
            optKind: bTw.optKind,
            optCss: bTw.optCss || '',
            optLabel: bTw.optLabel || ''
          });
        });
      });
    };
    pushSectionClauses(parsedTw, parsedCn, false);
    if (parsedPendCn.clauses && parsedPendCn.clauses.length > 0) {
      pushSectionClauses(parsedPendTw, parsedPendCn, true);
    }

    const fullDescCn = meta ? `${meta.zh_cn.pdesc || ''}\n${meta.zh_cn.desc || ''}` : '';
    const fullDescTw = meta ? `${meta.zh_tw.pdesc || ''}\n${meta.zh_tw.desc || ''}` : '';

    // 1. 先跨行精準解析所有 Duel.SelectEffect(...) 與 Duel.SelectOption(...) 呼叫！
    const optionBlocks = extractBalancedCallBlocks(luaText, 'Duel\\.(?:SelectEffect|SelectOption)');
    let bulletCursor = 0;
    for (const blk of optionBlocks) {
      const uniqueIds = [...new Set(blk.ids)];
      if (bulletCursor + uniqueIds.length <= bulletsCn.length) {
        uniqueIds.forEach((idx) => {
          if (!res.has(idx)) {
            const bTw = bulletsTw[bulletCursor];
            const bCn = bulletsCn[bulletCursor];
            res.set(idx, {
              tw: `● ${bTw.text}`,
              cn: `● ${bCn.text}`,
              optKind: bTw.optKind || null,
              optCss: bTw.optCss || '',
              optLabelTw: bTw.optLabel || '',
              optLabelCn: bCn.optLabel || ''
            });
          }
          bulletCursor++;
        });
      } else {
        const inferred = inferInlineOptionPairs(uniqueIds.length, blk.afterStr, fullDescCn, fullDescTw);
        if (inferred && inferred.length === uniqueIds.length) {
          uniqueIds.forEach((idx, k) => {
            if (!res.has(idx)) {
              res.set(idx, { tw: inferred[k].tw, cn: inferred[k].cn });
            }
          });
        } else {
          uniqueIds.forEach((idx) => {
            if (res.has(idx)) return;
            if (bulletCursor < bulletsCn.length) {
              const bTw = bulletsTw[bulletCursor];
              const bCn = bulletsCn[bulletCursor];
              res.set(idx, {
                tw: `● ${bTw.text}`,
                cn: `● ${bCn.text}`,
                optKind: bTw.optKind || null,
                optCss: bTw.optCss || '',
                optLabelTw: bTw.optLabel || '',
                optLabelCn: bCn.optLabel || ''
              });
              bulletCursor++;
            }
          });
        }
      }
    }

    // 2. 解析 Duel.SelectYesNo / SelectEffectYesNo
    const yesNoBlocks = extractBalancedCallBlocks(luaText, 'Duel\\.(?:SelectYesNo|SelectEffectYesNo)');
    const thenCanTw = [];
    const thenCanCn = [];
    const reThenTw = /(?:那之後|此外)，?可以([^。]+)/g;
    const reThenCn = /(?:那之后|此外)，?可以([^。]+)/g;
    let mt;
    while ((mt = reThenTw.exec(fullDescTw)) !== null) thenCanTw.push(mt[1].trim());
    while ((mt = reThenCn.exec(fullDescCn)) !== null) thenCanCn.push(mt[1].trim());
    let yesNoCursor = 0;
    for (const yBlk of yesNoBlocks) {
      for (const idx of yBlk.ids) {
        if (res.has(idx)) continue;
        if (yesNoCursor < thenCanTw.length || yesNoCursor < thenCanCn.length) {
          const phraseCn = thenCanCn[yesNoCursor] || thenCanTw[yesNoCursor];
          const phraseTw = thenCanTw[yesNoCursor] || toLang(phraseCn);
          res.set(idx, {
            tw: `是否${phraseTw}？`,
            cn: `是否${phraseCn}？`
          });
          yesNoCursor++;
        }
      }
    }

    // 3. 收集所有 SetDescription(aux.Stringid(id, idx)) 並以條款語意＋HOPT/SOPT特徵＋順序精準配對（自動跳過無 SetDescription 的永續效果！）
    const lines = luaText.split(/\r?\n/);
    const sliceEffectBlockAround = (lineIdx) => {
      let start = lineIdx;
      for (let k = lineIdx - 1; k >= Math.max(0, lineIdx - 8); k--) {
        const tLine = lines[k].trim();
        if (/RegisterEffect\s*\(/.test(tLine) || /^end\b/.test(tLine)) break;
        start = k;
        if (/Effect\.CreateEffect\s*\(|:Clone\s*\(/.test(tLine)) break;
      }
      let end = lineIdx;
      for (let k = lineIdx + 1; k < Math.min(lines.length, lineIdx + 24); k++) {
        const tLine = lines[k].trim();
        if (/Effect\.CreateEffect\s*\(|:Clone\s*\(/.test(tLine)) break;
        end = k;
        if (/RegisterEffect\s*\(/.test(tLine)) break;
      }
      return lines.slice(start, end + 1).join('\n');
    };
    const setDescCalls = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const regex = /Stringid\s*\(\s*id\s*,\s*(\d+)\s*\)/g;
      let match;
      while ((match = regex.exec(line)) !== null) {
        const idx = Number(match[1]);
        if (res.has(idx)) continue;

        const windowText = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 7)).join('\n');
        const effectBlock = sliceEffectBlockAround(i);
        const isTriggerEff = /EFFECT_TYPE_TRIGGER_[OF]|EFFECT_TYPE_FLIP/i.test(effectBlock) && !/EFFECT_TYPE_QUICK_[OF]|EFFECT_TYPE_IGNITION/i.test(effectBlock);
        let nearestComment = '';
        for (let k = i; k >= Math.max(0, i - 5); k--) {
          const cm = lines[k].trim().match(/^--\s*(.+)/);
          if (cm) {
            nearestComment = cm[1];
            break;
          }
        }

        const isClientHint = /EFFECT_FLAG_CLIENT_HINT/.test(windowText);
        const isHintSelectMsg = /HINT_SELECTMSG/.test(line);

        if (!isClientHint && !isHintSelectMsg && /SetDescription/.test(line)) {
          setDescCalls.push({
            idx,
            effectBlock,
            isTriggerEff,
            isPhaseEnd: /PHASE_END/.test(effectBlock),
            nearestComment
          });
        } else if (isHintSelectMsg) {
          const hintPair = translateLuaCommentHint(nearestComment);
          res.set(idx, {
            tw: hintPair ? `請選擇卡片（${hintPair[0]}）` : '請選擇要操作的卡片',
            cn: hintPair ? `请选择卡片（${hintPair[1]}）` : '请选择要操作的卡片'
          });
        } else if (isClientHint) {
          res.set(idx, {
            tw: '卡片效果／自肅適用中',
            cn: '卡片效果／自肃适用中'
          });
        } else {
          const hintPair = translateLuaCommentHint(nearestComment);
          if (hintPair) {
            res.set(idx, { tw: hintPair[0], cn: hintPair[1], isTrigger: isTriggerEff });
          } else if (clausesTw.length === 1) {
            const c0Tw = clausesTw[0];
            const c0Cn = clausesCn[0];
            res.set(idx, {
              tw: c0Tw.short,
              cn: c0Cn.short,
              fullTw: c0Tw.full,
              fullCn: c0Cn.full,
              sym: c0Tw.sym,
              optKind: c0Tw.optKind,
              optCss: c0Tw.optCss,
              optLabelTw: c0Tw.optLabel,
              optLabelCn: c0Cn.optLabel,
              isTrigger: isTriggerEff
            });
          } else {
            res.set(idx, {
              tw: `適用效果 #${idx + 1}`,
              cn: `适用效果 #${idx + 1}`,
              isTrigger: isTriggerEff
            });
          }
        }
      }
    }

    // 找出所有非純被動效果條款索引，與 SetDescription 進行最高分精準對位
    const candidateIndices = clausesCn
      .map((c, ci) => ({ c, ci }))
      .filter(x => x.c.optKind !== 'passive')
      .map(x => x.ci);
    const activePool = candidateIndices.length >= setDescCalls.length
      ? candidateIndices
      : clausesCn.map((_, ci) => ci);

    const usedClauseIdx = new Set();
    let lastPickedOrder = -1;
    for (const call of setDescCalls) {
      let bestCi = -1;
      let bestScore = -999;
      for (const ci of activePool) {
        if (usedClauseIdx.has(ci)) continue;
        let sc = scoreLuaBlockAgainstClause(call.effectBlock, clausesCn[ci].cnBody, clausesCn[ci].optKind, call.isPhaseEnd);
        if (ci > lastPickedOrder) sc += 1.5; // 同順序微小加分作平手決勝
        if (sc > bestScore) {
          bestScore = sc;
          bestCi = ci;
        }
      }
      if (bestCi >= 0) {
        usedClauseIdx.add(bestCi);
        lastPickedOrder = bestCi;
        const cTw = clausesTw[bestCi];
        const cCn = clausesCn[bestCi];
        res.set(call.idx, {
          tw: cTw.short,
          cn: cCn.short,
          fullTw: cTw.full,
          fullCn: cCn.full,
          sym: cTw.sym,
          optKind: cTw.optKind,
          optCss: cTw.optCss,
          optLabelTw: cTw.optLabel,
          optLabelCn: cCn.optLabel,
          isTrigger: call.isTriggerEff
        });
      } else {
        const hintPair = translateLuaCommentHint(call.nearestComment);
        res.set(call.idx, {
          tw: hintPair ? hintPair[0] : `適用效果 #${call.idx + 1}`,
          cn: hintPair ? hintPair[1] : `适用效果 #${call.idx + 1}`,
          isTrigger: call.isTriggerEff
        });
      }
    }
    return res;
  }

  // 解析 vendor/ocgcore/strings_zh.conf (!system, !victory, !counter)
  async function ensureStringsLoaded() {
    if (stringsLoaded) return;
    try {
      const txt = await fetchTextWithTimeout('./ocgcore/strings_zh.conf', 5000);
      if (txt) {
        for (const rawLine of txt.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#')) continue;
          if (line.startsWith('!system ')) {
            const m = line.match(/^!system\s+(\d+)\s+(.+)$/);
            if (m) sysStringsCn.set(Number(m[1]), m[2].trim());
          } else if (line.startsWith('!victory ')) {
            const m = line.match(/^!victory\s+(0x[0-9a-fA-F]+|\d+)\s+(.+)$/);
            if (m) victoryStringsCn.set(Number(m[1]), m[2].trim());
          } else if (line.startsWith('!counter ')) {
            const m = line.match(/^!counter\s+(0x[0-9a-fA-F]+|\d+)\s+(.+)$/);
            if (m) counterStringsCn.set(Number(m[1]), m[2].trim());
          }
        }
      }
    } catch (e) {
      console.warn('載入 strings_zh.conf 失敗:', e);
    }
    stringsLoaded = true;
  }

  function decodeDescriptionBigInt(descBig, fallbackCardCode = 0) {
    const d = typeof descBig === 'bigint' ? descBig : BigInt(descBig || 0);
    if (d === 0n) return '';
    if (d < 1048576n) {
      const num = Number(d);
      if (HINTMSG_MAP[num]) return t(HINTMSG_MAP[num][0], HINTMSG_MAP[num][1]);
      const sys = sysStringsCn.get(num);
      return sys ? toLang(sys) : '';
    }
    const code = Number(d >> 20n) || Number(fallbackCardCode || 0);
    const idx = Number(d & 0xfffffn);
    const cardMap = luaDescCache.get(code);
    if (cardMap && cardMap.has(idx)) {
      const item = cardMap.get(idx);
      return isTw() ? item.tw : item.cn;
    }
    return t(`效果 #${idx + 1}`, `效果 #${idx + 1}`);
  }

  function decodeClauseInfoFromDesc(descBig, cardCode) {
    const d = typeof descBig === 'bigint' ? descBig : BigInt(descBig || 0);
    const fallbackCode = Number(cardCode || 0);
    if (d >= 1048576n) {
      const code = Number(d >> 20n) || fallbackCode;
      const idx = Number(d & 0xfffffn);
      const cardMap = luaDescCache.get(code);
      if (cardMap && cardMap.has(idx)) {
        const item = cardMap.get(idx);
        return {
          sym: item.sym || '',
          optKind: item.optKind || null,
          optCss: item.optCss || '',
          optLabel: isTw() ? (item.optLabelTw || '') : (item.optLabelCn || ''),
          fullText: isTw() ? (item.fullTw || item.tw || '') : (item.fullCn || item.cn || '')
        };
      }
    }
    // 針對魔法／陷阱或單效果卡未額外呼叫 SetDescription (desc=0) 時，自動對應唯一可發動條款的一回合一次屬性
    if (fallbackCode > 0) {
      const meta = getCardMeta(fallbackCode);
      if (meta) {
        const parsed = analyzeSectionClausesFallback(meta, 'monster', isTw() ? 'zh_tw' : 'zh_cn');
        const active = (parsed.clauses || []).filter(c => c.optKind !== 'passive');
        if (active.length === 1) {
          const c0 = active[0];
          const sym = c0.symbol || '';
          const body = c0.dispBody || '';
          return {
            sym,
            optKind: c0.optKind || null,
            optCss: c0.optCss || '',
            optLabel: c0.optLabel || '',
            fullText: `${sym ? `${sym}：` : ''}${body}`
          };
        }
      }
    }
    return { sym: '', optKind: null, optCss: '', optLabel: '', fullText: '' };
  }

  function decodeClauseSymFromDesc(descBig, cardCode) {
    return decodeClauseInfoFromDesc(descBig, cardCode).sym;
  }

  function decodeFullClauseFromDesc(descBig, cardCode) {
    return decodeClauseInfoFromDesc(descBig, cardCode).fullText;
  }

  function getHintSelectTitle(hintNum, fallbackTw, fallbackCn) {
    const n = Number(hintNum || 0);
    if (HINTMSG_MAP[n]) return t(HINTMSG_MAP[n][0], HINTMSG_MAP[n][1]);
    if (n > 0 && sysStringsCn.has(n)) return toLang(sysStringsCn.get(n));
    return t(fallbackTw, fallbackCn);
  }

  // ================= WASM 核心初始化與卡片 CDB 結構映射 =================
  async function ensureEdbPatchLoaded() {
    if (edbPatch) return;
    try {
      const txt = await fetchTextWithTimeout('./ocgcore/edb_patch.json', 6000);
      if (txt) {
        edbPatch = JSON.parse(txt);
      }
    } catch (e) {
      console.warn('載入 edb_patch.json 失敗:', e);
    }
    if (!edbPatch) {
      edbPatch = { overrides: {}, tokens: {}, setcodeRemap: {} };
    }
  }

  async function ensureOcgCoreReady(onProgress) {
    await Promise.all([ensureStringsLoaded(), ensureEdbPatchLoaded()]);
    if (ocgCore && ocgMod) return;

    if (onProgress) onProgress(t('正在載入 ygopro-core WebAssembly 規則引擎...', '正在加载 ygopro-core WebAssembly 规则引擎...'), 5);
    ocgMod = await import('./ocgcore/index.js');
    ocgHasJspi = typeof WebAssembly !== 'undefined' && 'Suspending' in WebAssembly;
    const wasmFile = ocgHasJspi ? './ocgcore/ocgcore.jspi.wasm' : './ocgcore/ocgcore.sync.wasm';
    const resp = await fetch(wasmFile);
    if (!resp.ok) throw new Error(`無法載入 ${wasmFile} (HTTP ${resp.status})`);
    const wasmBuf = await resp.arrayBuffer();

    ocgCore = await ocgMod.default({
      sync: !ocgHasJspi,
      wasmBinary: new Uint8Array(wasmBuf)
    });
    ocgVersion = ocgCore.getVersion();
  }

  function ensureExactNameMap() {
    if (exactNameCodeMap) return exactNameCodeMap;
    exactNameCodeMap = new Map();
    const app = getApp();
    if (app && app.state && app.state.allCards) {
      for (const c of app.state.allCards.values()) {
        if (c && c.zh_cn && c.zh_cn.name && !exactNameCodeMap.has(c.zh_cn.name)) {
          exactNameCodeMap.set(c.zh_cn.name, Number(c.id));
        }
      }
    }
    return exactNameCodeMap;
  }

  function unpackSetcodes(rawSetcode, applyRemap = false) {
    if (!rawSetcode) return [];
    if (Array.isArray(rawSetcode)) return rawSetcode.map(Number).filter(x => x > 0);
    let v = BigInt(rawSetcode);
    const remap = (applyRemap && edbPatch && edbPatch.setcodeRemap) ? edbPatch.setcodeRemap : null;
    const out = [];
    for (let i = 0; i < 4; i++) {
      let chunk = Number(v & 0xffffn);
      if (chunk > 0) {
        if (remap && remap[String(chunk)] !== undefined) {
          chunk = Number(remap[String(chunk)]);
        }
        out.push(chunk);
      }
      v >>= 16n;
    }
    return out;
  }

  function readOcgCardData(code) {
    const num = Number(code || 0);
    const meta = getCardMeta(num);
    if (!meta) {
      const edbTok = edbPatch && edbPatch.tokens && edbPatch.tokens[String(num)];
      if (edbTok) {
        const rawLv = Number(edbTok[3] || 1);
        return {
          code: num,
          alias: 0,
          setcodes: unpackSetcodes(edbTok[6], false),
          type: Number(edbTok[0] || 0x4011),
          level: rawLv & 0xff,
          attribute: Number(edbTok[5] || 0),
          race: BigInt(edbTok[4] || 0),
          attack: Number(edbTok[1] ?? 0),
          defense: Number(edbTok[2] ?? 0),
          lscale: (rawLv >>> 24) & 0xff,
          rscale: (rawLv >>> 16) & 0xff,
          link_marker: 0
        };
      }
      const tok = tokenMetaCache.get(num);
      return {
        code: num,
        alias: 0,
        setcodes: (tok && tok.setcodes) || [],
        type: 0x4011, // MONSTER | NORMAL | TOKEN
        level: (tok && tok.level) || 1,
        attribute: (tok && tok.attribute) || 0,
        race: BigInt((tok && tok.race) || 0),
        attack: (tok && tok.atk) || 0,
        defense: (tok && tok.def) || 0,
        lscale: 0,
        rscale: 0,
        link_marker: 0
      };
    }

    const rd = (meta.raw && meta.raw.data) || meta.data || {};
    const rawLevel = Number(rd.level || 0);
    const type = Number(rd.type || 0);
    const isLink = (type & 0x4000000) !== 0;

    // 優先套用 ProjectIgnis BabelCDB 對齊補丁，確保官方 Lua 腳本的 IsSetCard(SET_*) 與同名卡規則 100% 精準匹配！
    const ov = edbPatch && edbPatch.overrides && edbPatch.overrides[String(num)];
    let alias = ov ? Number(ov[1] || 0) : Number(rd.alias || 0);
    if (!alias && meta.zh_cn && meta.zh_cn.desc) {
      const am = meta.zh_cn.desc.match(/这[个张]卡名在规则上当作「([^」]+)」使用/);
      if (am) {
        const targetId = ensureExactNameMap().get(am[1]);
        if (targetId && targetId !== num) alias = targetId;
      }
    }

    const setcodes = ov
      ? unpackSetcodes(ov[0], false)
      : unpackSetcodes(rd.setcode, true);

    const lscale = ((rawLevel >>> 24) & 0xff) || Number(meta.data && meta.data.scale) || 0;
    const rscale = ((rawLevel >>> 16) & 0xff) || Number(meta.data && meta.data.scale) || 0;

    return {
      code: num,
      alias,
      setcodes,
      type,
      level: rawLevel & 0xff,
      attribute: Number(rd.attribute || 0),
      race: BigInt(rd.race || 0),
      attack: Number(rd.atk ?? 0),
      defense: isLink ? 0 : Number(rd.def ?? 0),
      lscale,
      rscale,
      link_marker: isLink ? Number((meta.raw && meta.raw.data ? meta.raw.data.def : meta.data.linkMarkers) || 0) : 0
    };
  }

  async function preloadDuelScripts(deckObj, onProgress) {
    const uniqueCodes = new Set();
    const collect = (pool) => {
      if (!Array.isArray(pool)) return;
      for (const item of pool) {
        const id = Number(item.id);
        if (id > 0) {
          uniqueCodes.add(id);
          const cd = readOcgCardData(id);
          if (cd.alias > 0) uniqueCodes.add(cd.alias);
        }
      }
    };
    collect(deckObj.main);
    collect(deckObj.extra);

    const cardFiles = [...uniqueCodes].map(id => `c${id}.lua`);
    const allQueue = [...CORE_LUA_FILES, ...cardFiles];
    let doneCount = 0;
    const total = allQueue.length;

    const runPool = async (items, concurrency = 8) => {
      let cursor = 0;
      const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (cursor < items.length) {
          const target = items[cursor++];
          await fetchLuaScript(target);
          doneCount++;
          if (onProgress) {
            const pct = Math.min(98, 12 + Math.round((doneCount / Math.max(1, total)) * 84));
            onProgress(target, pct, doneCount, total);
          }
        }
      });
      await Promise.all(workers);
    };

    await runPool(allQueue, 8);

    // 掃描已下載的卡片腳本是否有額外引用的關聯卡號或 Duel.LoadScript 子腳本
    const extraRefs = new Set();
    const app = getApp();
    const allCardsMap = app && app.state ? app.state.allCards : null;
    for (const cf of cardFiles) {
      const src = luaMemoryCache.get(cf) || '';
      if (!src) continue;
      const loadRe = /LoadScript\s*\(\s*["']([^"']+)["']\s*\)/g;
      let lm;
      while ((lm = loadRe.exec(src)) !== null) {
        const sub = normalizeScriptName(lm[1]);
        if (sub && !luaMemoryCache.has(sub)) extraRefs.add(sub);
      }
      if (allCardsMap) {
        const numRe = /\b(\d{5,9})\b/g;
        let nm;
        while ((nm = numRe.exec(src)) !== null) {
          const refId = Number(nm[1]);
          const refFile = `c${refId}.lua`;
          if (allCardsMap.has(refId) && !luaMemoryCache.has(refFile)) {
            extraRefs.add(refFile);
          }
        }
      }
    }
    if (extraRefs.size > 0) {
      await runPool([...extraRefs], 6);
    }
  }

  // ================= 座標與狀態同步 (ocgcore C++ 記憶體 -> Master Duel 雙人鏡像介面) =================
  const FALLBACK_OCG_LOC = {
    DECK: 0x01,
    HAND: 0x02,
    MZONE: 0x04,
    SZONE: 0x08,
    GRAVE: 0x10,
    REMOVED: 0x20,
    EXTRA: 0x40,
    OVERLAY: 0x80,
    FZONE: 0x100,
    PZONE: 0x200
  };
  const FALLBACK_LINK_MARKER = {
    BOTTOM_LEFT: 0x001,
    BOTTOM: 0x002,
    BOTTOM_RIGHT: 0x004,
    LEFT: 0x008,
    RIGHT: 0x020,
    TOP_LEFT: 0x040,
    TOP: 0x080,
    TOP_RIGHT: 0x100
  };

  function toUiSide(ocgController) {
    const refTeam = activePerspectiveTeam !== null
      ? activePerspectiveTeam
      : (duelState ? duelState.humanP : 0);
    return Number(ocgController) === Number(refTeam) ? 0 : 1;
  }

  function normalizeOcgLoc(location, sequence) {
    const OcgLocation = ocgMod ? ocgMod.OcgLocation : FALLBACK_OCG_LOC;
    let loc = Number(location) & ~OcgLocation.OVERLAY;
    let seq = Number(sequence);
    if (loc === OcgLocation.FZONE) {
      loc = OcgLocation.SZONE;
      seq = 5;
    } else if (loc === OcgLocation.PZONE) {
      loc = OcgLocation.SZONE;
      seq = seq === 0 ? 0 : 4;
    }
    return { loc, seq };
  }

  function makeLocKey(ocgController, location, sequence, overlaySeq = -1) {
    const { loc, seq } = normalizeOcgLoc(location, sequence);
    return `${Number(ocgController)}:${loc}:${seq}:${overlaySeq}`;
  }

  function mapOcgPosToUi(ocgPos, isSpellTrapZone = false, isBanished = false) {
    const { OcgPosition } = ocgMod;
    const p = Number(ocgPos || 0);
    if (isBanished) {
      return (p & OcgPosition.FACEDOWN) !== 0 ? 'facedown_banished' : 'atk';
    }
    if (isSpellTrapZone) {
      return (p & OcgPosition.FACEDOWN) !== 0 ? 'facedown_st' : 'atk';
    }
    if ((p & OcgPosition.FACEDOWN_DEFENSE) !== 0) return 'facedown_def';
    if ((p & OcgPosition.FACEUP_DEFENSE) !== 0) return 'def';
    if ((p & OcgPosition.FACEDOWN_ATTACK) !== 0) return 'facedown_def';
    return 'atk';
  }

  function syncBoardFromCore() {
    if (!ocgCore || !activeDuelHandle || !duelState) return;
    const { OcgLocation, OcgQueryFlags, OcgPosition } = ocgMod;

    const FLAGS =
      OcgQueryFlags.CODE |
      OcgQueryFlags.POSITION |
      OcgQueryFlags.ALIAS |
      OcgQueryFlags.TYPE |
      OcgQueryFlags.LEVEL |
      OcgQueryFlags.RANK |
      OcgQueryFlags.ATTRIBUTE |
      OcgQueryFlags.RACE |
      OcgQueryFlags.ATTACK |
      OcgQueryFlags.DEFENSE |
      OcgQueryFlags.BASE_ATTACK |
      OcgQueryFlags.BASE_DEFENSE |
      OcgQueryFlags.OVERLAY_CARD |
      OcgQueryFlags.COUNTERS |
      OcgQueryFlags.OWNER |
      OcgQueryFlags.STATUS |
      OcgQueryFlags.IS_PUBLIC |
      OcgQueryFlags.LSCALE |
      OcgQueryFlags.RSCALE |
      OcgQueryFlags.LINK;

    const field = ocgCore.duelQueryField(activeDuelHandle);
    const cards = {};
    const locToInstId = new Map();
    const emz = [null, null];

    const sides = [0, 1].map(() => ({
      lp: 8000,
      deckCount: 0,
      extraFaceUpCount: 0,
      zones: {
        hand: [],
        mmz: [null, null, null, null, null],
        stz: [null, null, null, null, null],
        field: null,
        gy: [],
        banished: [],
        extra: [],
        deck: []
      }
    }));

    const registerCard = (ocgCtrl, loc, seq, q, zoneName, slotIndex = null) => {
      if (!q) return null;
      const uiSide = toUiSide(ocgCtrl);
      const instId = `ocg_${ocgCtrl}_${loc}_${seq}`;
      const code = Number(q.code || 0);
      const meta = code ? getCardMeta(code) : null;
      const type = Number(q.type || (meta && meta.data ? meta.data.type : 0));
      const isToken = (type & 0x4000) !== 0 || (!meta && code > 0);
      const isLink = (type & 0x4000000) !== 0 || Boolean(q.link && q.link.rating > 0);
      const isXyz = (type & 0x800000) !== 0;
      const isStZone = zoneName === 'stz' || zoneName === 'field';
      const isBanished = zoneName === 'banished';
      const posStr = mapOcgPosToUi(q.position, isStZone, isBanished);
      const faceUp = (Number(q.position || 0) & OcgPosition.FACEUP) !== 0;

      // 計數器總和
      let counterTotal = 0;
      if (q.counters) {
        for (const k in q.counters) counterTotal += Number(q.counters[k] || 0);
      }

      const inst = {
        instanceId: instId,
        cardId: code,
        aliasId: Number(q.alias || 0),
        owner: q.owner !== undefined ? toUiSide(q.owner) : uiSide,
        controller: uiSide,
        ocgController: ocgCtrl,
        ocgLocation: loc,
        ocgSequence: seq,
        ocgPosition: Number(q.position || 0),
        zone: zoneName,
        slotIndex,
        position: posStr,
        isFaceUp: faceUp,
        isPublic: Boolean(q.isPublic),
        isToken,
        type,
        isLink,
        isXyz,
        level: isXyz ? Number(q.rank || q.level || 0) : Number(q.level || (meta && meta.data ? meta.data.level : 0)),
        linkRating: (q.link && q.link.rating) || (meta && meta.data ? meta.data.level : 0),
        linkMarker: (q.link && q.link.marker) || (meta && meta.data ? meta.data.linkMarkers : 0),
        leftScale: Number(q.leftScale || 0),
        rightScale: Number(q.rightScale || 0),
        atk: Number(q.attack ?? (meta && meta.data ? meta.data.atk : 0)),
        def: isLink ? 0 : Number(q.defense ?? (meta && meta.data ? meta.data.def : 0)),
        baseAtk: Number(q.baseAttack ?? (meta && meta.data ? Math.max(0, meta.data.atk) : 0)),
        baseDef: isLink ? 0 : Number(q.baseDefense ?? (meta && meta.data ? Math.max(0, meta.data.def) : 0)),
        overlays: Array.isArray(q.overlayCards) ? q.overlayCards.map(Number) : [],
        counters: counterTotal,
        status: Number(q.status || 0),
        negated: (Number(q.status || 0) & 0x1) !== 0, // STATUS_DISABLED = 0x0001
        extraFaceUp: zoneName === 'extra' && faceUp
      };

      cards[instId] = inst;
      locToInstId.set(makeLocKey(ocgCtrl, loc, seq, -1), instId);
      return instId;
    };

    for (const ocgP of [duelState.humanP, duelState.aiP]) {
      const uiSide = toUiSide(ocgP);
      const fp = field.players[ocgP];
      sides[uiSide].lp = Math.max(0, Number(fp.lp | 0));
      sides[uiSide].deckCount = Number(fp.deck_size || 0);
      sides[uiSide].extraFaceUpCount = Number(fp.extra_faceup_count || 0);
      sides[uiSide].zones.deck = Array.from({ length: sides[uiSide].deckCount }, (_, idx) => `deck_${uiSide}_${idx}`);

      // 1. MZONE (0..4 = MMZ, 5..6 = EMZ)
      const mList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.MZONE,
        flags: FLAGS
      });
      for (let seq = 0; seq < mList.length; seq++) {
        const q = mList[seq];
        if (!q) continue;
        if (seq < 5) {
          const id = registerCard(ocgP, OcgLocation.MZONE, seq, q, 'mmz', seq);
          sides[uiSide].zones.mmz[seq] = id;
        } else if (seq === 5 || seq === 6) {
          // humanP 的 seq 5 為畫面左 EMZ 1 (emz[0])、seq 6 為畫面右 EMZ 2 (emz[1])；
          // aiP 坐在對面，其左 EMZ (seq 5) 對應畫面右 EMZ 2 (emz[1])、右 EMZ (seq 6) 對應畫面左 EMZ 1 (emz[0])！
          const uiEmzIdx = uiSide === 0 ? (seq - 5) : (seq === 5 ? 1 : 0);
          const id = registerCard(ocgP, OcgLocation.MZONE, seq, q, 'emz', uiEmzIdx);
          emz[uiEmzIdx] = id;
        }
      }

      // 2. SZONE (0..4 = STZ, 5 = Field, 6..7 = MR3 PZONE fallback)
      const sList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.SZONE,
        flags: FLAGS
      });
      for (let seq = 0; seq < sList.length; seq++) {
        const q = sList[seq];
        if (!q) continue;
        if (seq < 5) {
          const id = registerCard(ocgP, OcgLocation.SZONE, seq, q, 'stz', seq);
          sides[uiSide].zones.stz[seq] = id;
        } else if (seq === 5) {
          const id = registerCard(ocgP, OcgLocation.SZONE, seq, q, 'field', 0);
          sides[uiSide].zones.field = id;
        } else if (seq === 6 || seq === 7) {
          const targetSt = seq === 6 ? 0 : 4;
          const id = registerCard(ocgP, OcgLocation.SZONE, seq, q, 'stz', targetSt);
          if (!sides[uiSide].zones.stz[targetSt]) sides[uiSide].zones.stz[targetSt] = id;
        }
      }

      // 3. HAND
      const hList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.HAND,
        flags: FLAGS
      });
      for (let seq = 0; seq < hList.length; seq++) {
        const id = registerCard(ocgP, OcgLocation.HAND, seq, hList[seq], 'hand', seq);
        if (id) sides[uiSide].zones.hand.push(id);
      }

      // 4. GRAVE
      const gList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.GRAVE,
        flags: FLAGS
      });
      for (let seq = 0; seq < gList.length; seq++) {
        const id = registerCard(ocgP, OcgLocation.GRAVE, seq, gList[seq], 'gy', seq);
        if (id) sides[uiSide].zones.gy.push(id);
      }

      // 5. REMOVED (Banished)
      const rList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.REMOVED,
        flags: FLAGS
      });
      for (let seq = 0; seq < rList.length; seq++) {
        const id = registerCard(ocgP, OcgLocation.REMOVED, seq, rList[seq], 'banished', seq);
        if (id) sides[uiSide].zones.banished.push(id);
      }

      // 6. EXTRA
      const xList = ocgCore.duelQueryLocation(activeDuelHandle, {
        controller: ocgP,
        location: OcgLocation.EXTRA,
        flags: FLAGS
      });
      for (let seq = 0; seq < xList.length; seq++) {
        const id = registerCard(ocgP, OcgLocation.EXTRA, seq, xList[seq], 'extra', seq);
        if (id) sides[uiSide].zones.extra.push(id);
      }
    }

    // 同步當前連鎖堆疊 (field.chain)（包含觸發區域座標供場上發光連鎖環定位）
    duelState.chainStack = (field.chain || []).map((ch, idx) => {
      const ocgCtrl = Number(ch.triggering_controller);
      const { loc, seq } = normalizeOcgLoc(ch.triggering_location, ch.triggering_sequence);
      const instId = locToInstId.get(makeLocKey(ocgCtrl, ch.triggering_location, ch.triggering_sequence, -1)) || null;
      return {
        linkNo: idx + 1,
        cardId: Number(ch.code || 0),
        cardName: getCardNameByCode(ch.code),
        controller: toUiSide(ocgCtrl),
        ocgTriggerController: ocgCtrl,
        ocgTriggerLoc: loc,
        ocgTriggerSeq: seq,
        instId,
        clauseSym: decodeClauseSymFromDesc(ch.description, ch.code),
        descText: decodeDescriptionBigInt(ch.description, ch.code)
      };
    });
    if (duelState.stats && duelState.chainStack.length > duelState.stats.maxChainLength) {
      duelState.stats.maxChainLength = duelState.chainStack.length;
    }

    duelState.cards = cards;
    duelState.locToInstId = locToInstId;
    duelState.players = sides;
    duelState.emz = emz;

    if (selectedInstId && !cards[selectedInstId]) {
      if (lastInspectedCode > 0) {
        previewCardCode = lastInspectedCode;
        selectedInstId = null;
      } else {
        selectedInstId = sides[0].zones.hand[0] || null;
      }
    }
  }

  // 計算場上雙向連結箭頭指向的怪獸格
  function computeBilateralLinkedSlots() {
    const res = [new Set(), new Set()];
    if (!duelState) return res;
    const OcgLinkMarker = ocgMod ? ocgMod.OcgLinkMarker : FALLBACK_LINK_MARKER;

    const addIfValid = (side, col) => {
      if (col >= 0 && col <= 4) res[side].add(col);
    };

    for (const inst of Object.values(duelState.cards)) {
      if (!inst || !inst.isLink || !inst.isFaceUp || !inst.linkMarker) continue;
      if (inst.zone !== 'mmz' && inst.zone !== 'emz') continue;
      const m = inst.linkMarker;
      const side = inst.controller;
      const opp = 1 - side;

      // 從該控制者自身視角的列號 0..4 (左到右)
      let ownCol = -1;
      if (inst.zone === 'mmz') {
        ownCol = inst.slotIndex;
      } else if (inst.zone === 'emz') {
        // UI emz[0] 對 side 0 是 col 1，對 side 1 是其自身的右 EMZ (col 3)
        ownCol = side === 0 ? (inst.slotIndex === 0 ? 1 : 3) : (inst.slotIndex === 0 ? 3 : 1);
      }
      if (ownCol < 0) continue;

      if (inst.zone === 'mmz') {
        if (m & OcgLinkMarker.LEFT) addIfValid(side, ownCol - 1);
        if (m & OcgLinkMarker.RIGHT) addIfValid(side, ownCol + 1);
      } else if (inst.zone === 'emz') {
        if (m & OcgLinkMarker.BOTTOM_LEFT) addIfValid(side, ownCol - 1);
        if (m & OcgLinkMarker.BOTTOM) addIfValid(side, ownCol);
        if (m & OcgLinkMarker.BOTTOM_RIGHT) addIfValid(side, ownCol + 1);
        // 指向對面主怪獸區 (對面列號與自身列號鏡像相加為 4)
        const oppCenter = 4 - ownCol;
        if (m & OcgLinkMarker.TOP_LEFT) addIfValid(opp, oppCenter + 1);
        if (m & OcgLinkMarker.TOP) addIfValid(opp, oppCenter);
        if (m & OcgLinkMarker.TOP_RIGHT) addIfValid(opp, oppCenter - 1);
      }
    }
    return res;
  }

  // ================= 公開資訊保密判定 =================
  function isCardPublicToPlayer(inst) {
    if (!inst) return false;
    if (!inst.cardId) return false;
    if (!duelState || !duelState.isSpectator) {
      if (inst.controller === 0 && inst.zone !== 'deck') return true;
    }
    if (inst.isPublic) return true;
    if (inst.zone === 'hand' || inst.zone === 'deck') return false;
    if (inst.zone === 'extra' && !inst.extraFaceUp) return false;
    if (!inst.isFaceUp && ['mmz', 'emz', 'stz', 'field', 'banished'].includes(inst.zone)) return false;
    return true;
  }

  // ================= 訊息事件處理與對戰紀錄生成 =================
  function formatZoneShort(ocgCtrl, location, sequence) {
    const OcgLocation = ocgMod ? ocgMod.OcgLocation : FALLBACK_OCG_LOC;
    const sideLbl = toUiSide(ocgCtrl) === 0
      ? (duelState && duelState.isSpectator ? getPlayerName(0) : t('我方', '我方'))
      : (duelState && duelState.isSpectator ? getPlayerName(1) : t('對方', '对方'));
    const { loc, seq } = normalizeOcgLoc(location, sequence);
    if (loc === OcgLocation.DECK) return `${sideLbl}·${t('牌組', '卡组')}`;
    if (loc === OcgLocation.HAND) return `${sideLbl}·${t('手牌', '手卡')}`;
    if (loc === OcgLocation.MZONE) return `${sideLbl}·${seq >= 5 ? 'EMZ' : `M${seq + 1}`}`;
    if (loc === OcgLocation.SZONE) return `${sideLbl}·${seq === 5 ? t('場地', '场地') : `S${seq + 1}`}`;
    if (loc === OcgLocation.GRAVE) return `${sideLbl}·${t('墓地', '墓地')}`;
    if (loc === OcgLocation.REMOVED) return `${sideLbl}·${t('除外', '除外')}`;
    if (loc === OcgLocation.EXTRA) return `${sideLbl}·${t('額外', '额外')}`;
    return sideLbl;
  }

  function formatCurrentPhaseBanner() {
    if (!duelState || !ocgMod) return '';
    const { OcgPhase } = ocgMod;
    const ph = duelState.rawPhase;
    const phNames = {
      DP: t('抽牌階段 (Draw Phase)', '抽卡阶段 (Draw Phase)'),
      SP: t('準備階段 (Standby Phase)', '准备阶段 (Standby Phase)'),
      MP1: t('主要階段 1 (Main Phase 1)', '主要阶段 1 (Main Phase 1)'),
      BP: ph === OcgPhase.DAMAGE || ph === OcgPhase.DAMAGE_CAL
        ? t('戰鬥階段 — 傷害步驟 (Damage Step)', '战斗阶段 — 伤害步骤 (Damage Step)')
        : t('戰鬥階段 (Battle Phase)', '战斗阶段 (Battle Phase)'),
      MP2: t('主要階段 2 (Main Phase 2)', '主要阶段 2 (Main Phase 2)'),
      EP: t('結束階段 (End Phase)', '结束阶段 (End Phase)')
    };
    return `${getPlayerName(duelState.turnPlayer)} — ${phNames[duelState.phase] || duelState.phase}`;
  }

  function handleEventMessage(m) {
    const { OcgMessageType, OcgPhase, OcgHintType, OcgLocation } = ocgMod;
    switch (m.type) {
      case OcgMessageType.NEW_TURN: {
        const uiSide = toUiSide(m.player);
        duelState.rawTurnOcgPlayer = Number(m.player);
        duelState.turnCountRaw += 1;
        duelState.turnNumber = duelState.turnCountRaw;
        duelState.turnPlayer = uiSide;
        duelState.normalSummonUsedThisTurn = [false, false];
        duelState.activeAttack = null;
        duelState.lingeringCardCodes = [];
        duelState.turnUsedHoptKeys = [];
        duelState.turnCutInShownCodes = [];
        duelState.resolvingChainNo = 0;
        duelState.aiPhaseActionCount = 0;
        duelState.aiUsedActKeys.clear();
        pushLog(`=== [Turn ${duelState.turnNumber}] ${getPlayerName(uiSide)} ${t('的回合', '的回合')} ===`, 'system');
        return {
          beatMs: duelState.turnNumber === 1 ? Math.round(eventBeatMs * 0.92) : Math.round(eventBeatMs * 1.05),
          vfx: makeVfxEvent({
            kind: 'turn',
            side: uiSide,
            turnNumber: duelState.turnNumber,
            playerName: getPlayerName(uiSide)
          }),
          spotlight: {
            kind: uiSide === 1 ? 'opp' : 'self',
            code: 0,
            badge: `TURN ${duelState.turnNumber}`,
            title: `${getPlayerName(uiSide)} ${t('的回合開始', '的回合开始')}`
          }
        };
      }

      case OcgMessageType.NEW_PHASE: {
        const ph = m.phase;
        duelState.rawPhase = ph;
        duelState.aiPhaseActionCount = 0;
        if (ph === OcgPhase.DRAW) duelState.phase = 'DP';
        else if (ph === OcgPhase.STANDBY) duelState.phase = 'SP';
        else if (ph === OcgPhase.MAIN1) duelState.phase = 'MP1';
        else if (ph === OcgPhase.MAIN2) {
          duelState.phase = 'MP2';
          duelState.activeAttack = null;
        } else if (ph === OcgPhase.END) {
          duelState.phase = 'EP';
          duelState.activeAttack = null;
        } else {
          duelState.phase = 'BP';
        }
        duelState.bannerMsg = formatCurrentPhaseBanner();
        break;
      }

      case OcgMessageType.HINT: {
        if (m.hint_type === OcgHintType.SELECTMSG) {
          duelState.lastSelectHintByPlayer[m.player] = m.hint;
        } else if (m.hint_type === OcgHintType.OPSELECTED) {
          const hintBi = BigInt(m.hint || 0);
          // 盈彩月夜之朔 斯奎茲 (47605577) 僅在選擇第 1 個選項 (subIdx=2: 對方檢索時抽1張) 時才掛上持續效果徽章
          if (hintBi === ((47605577n << 4n) | 2n)) {
            if (!duelState.lingeringCardCodes.includes(47605577)) {
              duelState.lingeringCardCodes.push(47605577);
            }
          }
          const optTxt = decodeDescriptionBigInt(m.hint);
          if (optTxt) {
            pushLog(`[${t('效果選擇', '效果选择')}] ${optTxt}`, 'chain');
          }
        } else if (m.hint_type === OcgHintType.CARD) {
          const hintCode = Number(m.hint || 0);
          if (hintCode > 0) {
            const cName = getCardNameByCode(hintCode);
            if (!duelState.lingeringCardCodes.includes(hintCode)) {
              duelState.lingeringCardCodes.push(hintCode);
            }
            pushLog(`[${t('持續效果觸發', '持续效果触发')}]「${cName}」${t('的持續適用效果觸發！', '的持续适用效果触发！')}`, 'chain');
            return {
              beatMs: Math.round(eventBeatMs * 1.18),
              spotlight: {
                kind: 'chain',
                code: hintCode,
                badge: t('持續效果觸發', '持续效果触发'),
                title: `「${cName}」${t('持續適用效果觸發！', '持续适用效果触发！')}`
              }
            };
          }
        }
        break;
      }

      case OcgMessageType.DRAW: {
        const side = toUiSide(m.player);
        const cnt = (m.drawn || []).length;
        if (duelState.turnCountRaw > 0 && cnt > 0) {
          const rawFirst = m.drawn && m.drawn[0];
          const actualCode = Number((rawFirst && typeof rawFirst === 'object') ? rawFirst.code : (rawFirst || 0));
          const canHostSeeDraw = !duelState.isSpectator && side === 0 && actualCode > 0;
          if (canHostSeeDraw && cnt === 1) {
            pushLog(`[${getPlayerName(side)}] ${t('抽了 1 張牌', '抽了 1 张卡')}`);
          } else {
            pushLog(`[${getPlayerName(side)}] ${t(`抽了 ${cnt} 張牌`, `抽了 ${cnt} 张卡`)}`);
          }
          const isEffectDraw = duelState.rawPhase !== OcgPhase.DRAW || duelState.chainStack.length > 0 || Boolean(duelState.lastChainingInfo);
          if (isEffectDraw) {
            const pubTitle = `${getPlayerName(side)} ${t(`依效果抽了 ${cnt} 張牌`, `依效果抽了 ${cnt} 张卡`)}`;
            const privTitle = actualCode > 0 && cnt === 1
              ? `${getPlayerName(side)} ${t('依效果抽牌', '依效果抽卡')}：「${getCardNameByCode(actualCode)}」`
              : pubTitle;
            return {
              beatMs: Math.round(eventBeatMs * 0.85),
              spotlight: {
                kind: side === 1 ? 'opp' : 'self',
                code: canHostSeeDraw ? actualCode : 0,
                isBack: !canHostSeeDraw,
                privateForOcgTeam: Number(m.player),
                privateCode: actualCode,
                privateTitle: privTitle,
                publicTitle: pubTitle,
                badge: t('效果抽牌', '效果抽卡'),
                title: canHostSeeDraw ? privTitle : pubTitle
              }
            };
          }
        }
        break;
      }

      case OcgMessageType.SUMMONING: {
        const side = toUiSide(m.controller);
        const cName = getCardNameByCode(m.code);
        duelState.normalSummonUsedThisTurn[side] = true;
        if (duelState.stats) duelState.stats.summonCount += 1;
        const vType = detectSummonVfxType(m.code, true);
        const isCutIn = shouldTriggerAceCutIn(m.code, side, vType);
        if (isCutIn && duelState.turnCutInShownCodes) duelState.turnCutInShownCodes.push(Number(m.code));
        pushLog(`[${getPlayerName(side)}] ${t('通常召喚', '通常召唤')}「${cName}」`);
        return {
          beatMs: Math.max(isCutIn ? 960 : 0, side === 1 ? eventBeatMs : Math.round(eventBeatMs * 0.6)),
          vfx: makeVfxEvent({
            kind: 'summon',
            summonType: vType,
            code: Number(m.code),
            side,
            ocgLocation: m.location,
            ocgSequence: m.sequence,
            cutIn: isCutIn
          }),
          spotlight: {
            kind: side === 1 ? 'opp' : 'self',
            code: m.code,
            badge: t('通常召喚', '通常召唤'),
            title: `${getPlayerName(side)} ${t('通常召喚', '通常召唤')}「${cName}」`
          }
        };
      }

      case OcgMessageType.SPSUMMONING: {
        const side = toUiSide(m.controller);
        const cName = getCardNameByCode(m.code);
        if (duelState.stats) duelState.stats.summonCount += 1;
        const vType = detectSummonVfxType(m.code, false);
        const isExtraType = ['xyz', 'link', 'synchro', 'fusion', 'ritual'].includes(vType);
        const isCutIn = shouldTriggerAceCutIn(m.code, side, vType);
        if (isCutIn && duelState.turnCutInShownCodes) duelState.turnCutInShownCodes.push(Number(m.code));
        const badgeLabelMap = {
          xyz: t('超量召喚', '超量召唤'),
          link: t('連結召喚', '连接召唤'),
          synchro: t('同步召喚', '同调召唤'),
          fusion: t('融合召喚', '融合召唤'),
          ritual: t('儀式召喚', '仪式召唤')
        };
        const sumBadge = badgeLabelMap[vType] || t('特殊召喚', '特殊召唤');
        pushLog(`[${getPlayerName(side)}] ${sumBadge}「${cName}」`);
        return {
          beatMs: Math.max(isCutIn ? 1020 : (isExtraType ? 820 : 0), side === 1 ? eventBeatMs : Math.round(eventBeatMs * 0.62)),
          vfx: makeVfxEvent({
            kind: 'summon',
            summonType: vType,
            code: Number(m.code),
            side,
            ocgLocation: m.location,
            ocgSequence: m.sequence,
            cutIn: isCutIn
          }),
          spotlight: {
            kind: side === 1 ? 'opp' : 'self',
            code: m.code,
            badge: sumBadge,
            title: `${getPlayerName(side)} ${sumBadge}「${cName}」`
          }
        };
      }

      case OcgMessageType.FLIPSUMMONING: {
        const side = toUiSide(m.controller);
        const cName = getCardNameByCode(m.code);
        pushLog(`[${getPlayerName(side)}] ${t('反轉召喚', '反转召唤')}「${cName}」`);
        return {
          beatMs: side === 1 ? eventBeatMs : Math.round(eventBeatMs * 0.45),
          spotlight: {
            kind: side === 1 ? 'opp' : 'self',
            code: m.code,
            badge: t('反轉召喚', '反转召唤'),
            title: `${getPlayerName(side)} ${t('反轉召喚', '反转召唤')}「${cName}」`
          }
        };
      }

      case OcgMessageType.SET: {
        const side = toUiSide(m.controller);
        const isMon = m.location === OcgLocation.MZONE;
        duelState.setTurnByLocKey.set(makeLocKey(m.controller, m.location, m.sequence, -1), duelState.turnNumber);
        const actTxt = isMon ? t('裡側守備覆蓋怪獸', '里侧守备盖放怪兽') : t('覆蓋魔法·陷阱卡', '盖放魔法·陷阱卡');
        pushLog(`[${getPlayerName(side)}] ${actTxt}`);
        if (side === 1) {
          return {
            beatMs: Math.round(eventBeatMs * 0.78),
            spotlight: {
              kind: 'opp',
              code: 0,
              isBack: true,
              badge: t('覆蓋卡片', '盖放卡片'),
              title: `${getPlayerName(side)} ${actTxt}`
            }
          };
        }
        break;
      }

      case OcgMessageType.CHAINING: {
        const side = toUiSide(m.triggering_controller);
        const clauseInfo = decodeClauseInfoFromDesc(m.description, m.code);
        const sym = clauseInfo.sym;
        const cardName = getCardNameByCode(m.code);
        if (clauseInfo.optKind === 'dopt') {
          const dKey = `${side}:${Number(m.code)}:${sym || 'ALL'}`;
          if (duelState.duelUsedDoptKeys && !duelState.duelUsedDoptKeys.includes(dKey)) {
            duelState.duelUsedDoptKeys.push(dKey);
          }
        } else if (['hopt', 'hopt_card_act', 'hopt_shared', 'hopt_multi'].includes(clauseInfo.optKind)) {
          const hKey = `${side}:${Number(m.code)}:${clauseInfo.optKind === 'hopt_shared' ? 'SHARED' : (sym || 'ALL')}`;
          if (duelState.turnUsedHoptKeys) {
            if (clauseInfo.optKind === 'hopt_multi' || !duelState.turnUsedHoptKeys.includes(hKey)) {
              duelState.turnUsedHoptKeys.push(hKey);
            }
          }
        }
        duelState.resolvingChainNo = 0;
        if (duelState.stats && Number(m.chain_size || 0) > duelState.stats.maxChainLength) {
          duelState.stats.maxChainLength = Number(m.chain_size || 0);
        }
        duelState.lastChainingInfo = {
          chainSize: m.chain_size,
          code: m.code,
          cardName,
          side,
          ocgController: m.triggering_controller,
          clauseSym: sym,
          desc: decodeDescriptionBigInt(m.description, m.code)
        };
        const verb = m.chain_size > 1 ? t('連鎖發動', '连锁发动') : t('發動', '发动');
        pushLog(`[CL${m.chain_size}] ${getPlayerName(side)} ${verb}「${cardName}」${sym ? ` ${sym}` : ''}`, 'chain');
        duelState.bannerMsg = `CL${m.chain_size}：${getPlayerName(side)} ${verb}「${cardName}」${sym}`;
        // 紀錄已知本回合持續適用型手坑（多多迷寶 / 增殖的G / 鎖鳥 / 次元吸引者），方便在場上狀態列即時顯示適用中！（斯奎茲 47605577 改於 OPSELECTED 選中第 1 選項時才加入）
        if ([42141493, 84192580, 87126721, 23434538, 94145021, 3055018].includes(Number(m.code))) {
          if (!duelState.lingeringCardCodes.includes(Number(m.code))) {
            duelState.lingeringCardCodes.push(Number(m.code));
          }
        }
        return {
          // 初始連鎖速度 X1 = 2000ms (2秒)，切換 X2 兩倍速 = 1000ms (1秒)
          beatMs: chainBeatMs,
          spotlight: {
            kind: 'chain',
            code: m.code,
            badge: `CL${m.chain_size} ${m.chain_size > 1 ? t('連鎖', '连锁') : t('發動', '发动')}`,
            title: `${getPlayerName(side)} ${verb}「${cardName}」${sym ? ` ${sym}` : ''}`
          }
        };
      }

      case OcgMessageType.CHAIN_SOLVING: {
        duelState.resolvingChainNo = Number(m.chain_size || 0);
        const link = duelState.chainStack[m.chain_size - 1];
        const lCode = link ? link.cardId : (duelState.lastChainingInfo ? duelState.lastChainingInfo.code : 0);
        const lName = link ? link.cardName : (lCode ? getCardNameByCode(lCode) : `CL${m.chain_size}`);
        const lSym = link && link.clauseSym ? ` ${link.clauseSym}` : '';
        duelState.bannerMsg = `${t('正在結算連鎖', '正在结算连锁')} CL${m.chain_size}：「${lName}」${lSym}`;
        return {
          beatMs: Math.round(chainBeatMs * 0.9),
          spotlight: {
            kind: 'chain',
            code: lCode,
            badge: `${t('結算', '结算')} CL${m.chain_size}`,
            title: `${t('正在處理效果', '正在处理效果')}：「${lName}」${lSym}`
          }
        };
      }

      case OcgMessageType.CHAIN_NEGATED:
      case OcgMessageType.CHAIN_DISABLED: {
        pushLog(`[CL${m.chain_size}] ${t('連鎖發動或效果被無效！', '连锁发动或效果被无效！')}`, 'interrupt');
        return {
          beatMs: Math.round(chainBeatMs * 0.8),
          spotlight: {
            kind: 'chain',
            code: 0,
            badge: `CL${m.chain_size} ${t('無效', '无效')}`,
            title: `CL${m.chain_size} ${t('的發動或效果已被無效化！', '的发动或效果已被无效化！')}`
          }
        };
      }

      case OcgMessageType.CHAIN_END: {
        duelState.resolvingChainNo = 0;
        duelState.lastChainingInfo = null;
        duelState.bannerMsg = formatCurrentPhaseBanner();
        return { clearSpotlightAfter: true };
      }

      case OcgMessageType.DAMAGE: {
        const side = toUiSide(m.player);
        const dmgAmt = Number(m.amount || 0);
        if (duelState.stats && dmgAmt > duelState.stats.maxSingleDamage) {
          duelState.stats.maxSingleDamage = dmgAmt;
        }
        pushLog(`[${getPlayerName(side)}] ${t('受到傷害', '受到伤害')} -${dmgAmt}`, 'battle');
        return {
          beatMs: Math.round(eventBeatMs * 0.72),
          spotlight: {
            kind: side === 1 ? 'self' : 'opp',
            code: 0,
            badge: `-${dmgAmt} LP`,
            title: `${getPlayerName(side)} ${t('受到傷害', '受到伤害')} -${dmgAmt}`
          }
        };
      }

      case OcgMessageType.RECOVER: {
        const side = toUiSide(m.player);
        pushLog(`[${getPlayerName(side)}] ${t('回復生命值', '回复基本分')} +${m.amount}`);
        break;
      }

      case OcgMessageType.PAY_LPCOST: {
        const side = toUiSide(m.player);
        pushLog(`[${getPlayerName(side)}] ${t('支付基本分代價', '支付基本分代价')} -${m.amount}`);
        return {
          beatMs: Math.round(eventBeatMs * 0.58),
          spotlight: {
            kind: side === 1 ? 'opp' : 'self',
            code: 0,
            badge: `-${m.amount} LP`,
            title: `${getPlayerName(side)} ${t('支付基本分代價', '支付基本分代价')} -${m.amount}`
          }
        };
      }

      case OcgMessageType.ATTACK: {
        const atkSide = toUiSide(m.card.controller);
        const atkKey = makeLocKey(m.card.controller, m.card.location, m.card.sequence, -1);
        const atkInstId = duelState.locToInstId ? duelState.locToInstId.get(atkKey) : null;
        const tgtInstId = m.target && duelState.locToInstId
          ? duelState.locToInstId.get(makeLocKey(m.target.controller, m.target.location, m.target.sequence, -1))
          : null;
        duelState.activeAttack = { attackerId: atkInstId, targetId: tgtInstId };
        const atkCode = atkInstId && duelState.cards[atkInstId] ? duelState.cards[atkInstId].cardId : 0;
        const atkCard = atkCode ? getCardNameByCode(atkCode) : t('怪獸', '怪兽');
        let titleTxt = '';
        if (!m.target) {
          titleTxt = `${getPlayerName(atkSide)}「${atkCard}」${t('宣言直接攻擊！', '宣言直接攻击！')}`;
          pushLog(`[${getPlayerName(atkSide)}] 「${atkCard}」${t('宣言直接攻擊！', '宣言直接攻击！')}`, 'battle');
        } else {
          const tgtObj = tgtInstId && duelState.cards[tgtInstId];
          const tgtName = tgtObj && isCardPublicToPlayer(tgtObj) ? `「${getCardNameByCode(tgtObj.cardId)}」` : t('裡側守備怪獸', '里侧守备怪兽');
          titleTxt = `${getPlayerName(atkSide)}「${atkCard}」${t('攻擊', '攻击')} ${tgtName}`;
          pushLog(`[${getPlayerName(atkSide)}] 「${atkCard}」${t('攻擊', '攻击')} ${tgtName}`, 'battle');
        }
        return {
          beatMs: Math.round(eventBeatMs * 1.1),
          spotlight: {
            kind: atkSide === 1 ? 'opp' : 'self',
            code: atkCode,
            badge: t('攻擊宣言', '攻击宣言'),
            title: titleTxt
          }
        };
      }

      case OcgMessageType.DAMAGE_STEP_END:
      case OcgMessageType.ATTACK_DISABLED: {
        duelState.activeAttack = null;
        break;
      }

      case OcgMessageType.CONFIRM_CARDS:
      case OcgMessageType.CONFIRM_DECKTOP:
      case OcgMessageType.CONFIRM_EXTRATOP: {
        const validCards = (m.cards || []).filter(c => c && Number(c.code) > 0);
        if (validCards.length > 0) {
          const first = validCards[0];
          const ownerSide = first.controller !== undefined ? toUiSide(first.controller) : (1 - toUiSide(m.player));
          const fromLbl = first.location
            ? formatZoneShort(first.controller !== undefined ? first.controller : m.player, first.location, first.sequence || 0)
            : getPlayerName(ownerSide);
          const names = validCards.map(c => `「${getCardNameByCode(c.code)}」`).join('、');
          pushLog(`[${t('公開確認', '公开确认')}] ${fromLbl}：${names}`, 'system');
          return {
            beatMs: Math.round(eventBeatMs * 0.8),
            coalesceKey: `confirm:${ownerSide}`,
            cardName: getCardNameByCode(first.code),
            spotlight: {
              kind: ownerSide === 1 ? 'opp' : 'self',
              code: Number(first.code),
              badge: t('公開確認', '公开确认'),
              title: `${fromLbl} ${t('公開', '公开')} ${names}`
            }
          };
        }
        break;
      }

      case OcgMessageType.MOVE: {
        if (m.from.location === OcgLocation.SZONE || m.from.location === OcgLocation.MZONE) {
          duelState.setTurnByLocKey.delete(makeLocKey(m.from.controller, m.from.location, m.from.sequence, -1));
        }
        if (m.from.location !== m.to.location) {
          const toLoc = m.to.location;
          const fromLoc = m.from.location;
          const ownerSide = toUiSide(m.to.controller);
          const fromZoneTxt = formatZoneShort(m.from.controller, m.from.location, m.from.sequence);

          // 1. 除外（含從額外牌組隨機除外、墓地除外、裡側除外等）
          if (toLoc === OcgLocation.REMOVED) {
            const isFaceUpBanish = (m.to.position & ocgMod.OcgPosition.FACEUP) !== 0;
            const canSeeCode = m.card > 0 && (isFaceUpBanish || ownerSide === 0);
            if (isFaceUpBanish && m.card > 0) {
              const cName = getCardNameByCode(m.card);
              const badgeTxt = fromLoc === OcgLocation.EXTRA ? t('額外除外', '额外除外') : t('卡片除外', '卡片除外');
              pushLog(`${fromZoneTxt} →「${cName}」${t('除外', '除外')}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.95),
                coalesceKey: `banish_fu:${ownerSide}:${fromLoc}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: badgeTxt,
                  title: `${fromZoneTxt} → ${t('將', '将')}「${cName}」${t('除外！', '除外！')}`
                }
              };
            } else {
              const actualCode = Number(m.card || 0);
              const canHostSee = actualCode > 0 && !duelState.isSpectator && ownerSide === 0;
              const cName = actualCode > 0 ? getCardNameByCode(actualCode) : '';
              const pubTitle = `${fromZoneTxt} → ${t('裡側除外卡片', '里侧除外卡片')}`;
              const privTitle = actualCode > 0
                ? `${fromZoneTxt} → ${t('將', '将')}「${cName}」${t('裡側除外！', '里侧除外！')}`
                : pubTitle;
              pushLog(`${fromZoneTxt} → ${t('裡側除外 1 張卡片', '里侧除外 1 张卡片')}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.8),
                coalesceKey: `banish_fd:${ownerSide}:${fromLoc}`,
                cardName: canHostSee ? cName : '',
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: canHostSee ? actualCode : 0,
                  isBack: !canHostSee,
                  privateForOcgTeam: Number(m.to.controller),
                  privateCode: actualCode,
                  privateTitle: privTitle,
                  publicTitle: pubTitle,
                  badge: t('裡側除外', '里侧除外'),
                  title: canHostSee ? privTitle : pubTitle
                }
              };
            }
          }

          // 2. 送去墓地／手牌捨棄／牌組或額外堆墓／場上破壞
          if (toLoc === OcgLocation.GRAVE && m.card > 0) {
            const cName = getCardNameByCode(m.card);
            if (fromLoc === OcgLocation.HAND) {
              pushLog(`${fromZoneTxt} →「${cName}」${t('捨棄／送去墓地', '舍弃／送去墓地')}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.82),
                coalesceKey: `gy_hand:${ownerSide}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: t('手牌送墓', '手卡送墓'),
                  title: `${fromZoneTxt} → ${t('將', '将')}「${cName}」${t('捨棄／送去墓地', '舍弃／送去墓地')}`
                }
              };
            }
            if (fromLoc === OcgLocation.DECK || fromLoc === OcgLocation.EXTRA) {
              pushLog(`${fromZoneTxt} →「${cName}」${t('送去墓地', '送去墓地')}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.78),
                coalesceKey: `gy_deck:${ownerSide}:${fromLoc}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: t('送去墓地', '送去墓地'),
                  title: `${fromZoneTxt} → ${t('將', '将')}「${cName}」${t('送去墓地', '送去墓地')}`
                }
              };
            }
            pushLog(`「${cName}」${t('送去墓地', '送去墓地')}`);
            if ((Number(m.reason || 0) & 0x1) !== 0) {
              return {
                beatMs: Math.round(eventBeatMs * 0.78),
                coalesceKey: `destroy:${ownerSide}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: t('卡片破壞', '卡片破坏'),
                  title: `「${cName}」${t('被破壞送去墓地！', '被破坏送去墓地！')}`
                }
              };
            }
          }

          // 3. 加入手牌／彈回手牌
          if (toLoc === OcgLocation.HAND && m.card > 0) {
            const isPubHandAdd =
              ownerSide === 0 ||
              fromLoc === OcgLocation.GRAVE ||
              fromLoc === OcgLocation.REMOVED ||
              fromLoc === OcgLocation.MZONE ||
              fromLoc === OcgLocation.SZONE ||
              (m.from.position & ocgMod.OcgPosition.FACEUP) !== 0;
            if (isPubHandAdd) {
              const cName = getCardNameByCode(m.card);
              const verb = (fromLoc === OcgLocation.MZONE || fromLoc === OcgLocation.SZONE)
                ? t('返回手牌', '返回手卡')
                : t('加入手牌', '加入手卡');
              pushLog(`[${getPlayerName(ownerSide)}] ${fromZoneTxt} → ${t('將', '将')}「${cName}」${verb}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.82),
                coalesceKey: `to_hand:${ownerSide}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: verb,
                  title: `[${getPlayerName(ownerSide)}] ${fromZoneTxt} →「${cName}」${verb}`
                }
              };
            }
          }

          // 4. 返回牌組／返回額外牌組
          if ((toLoc === OcgLocation.DECK || toLoc === OcgLocation.EXTRA) && fromLoc !== toLoc && m.card > 0) {
            const isPubDeckRet =
              ownerSide === 0 ||
              fromLoc === OcgLocation.GRAVE ||
              fromLoc === OcgLocation.REMOVED ||
              (m.from.position & ocgMod.OcgPosition.FACEUP) !== 0;
            if (isPubDeckRet) {
              const cName = getCardNameByCode(m.card);
              const dstLbl = toLoc === OcgLocation.EXTRA ? t('返回額外', '返回额外') : t('返回牌組', '返回卡组');
              pushLog(`${fromZoneTxt} →「${cName}」${dstLbl}`);
              return {
                beatMs: Math.round(eventBeatMs * 0.72),
                coalesceKey: `to_deck:${ownerSide}:${toLoc}`,
                cardName: cName,
                spotlight: {
                  kind: ownerSide === 1 ? 'opp' : 'self',
                  code: m.card,
                  badge: dstLbl,
                  title: `${fromZoneTxt} →「${cName}」${dstLbl}`
                }
              };
            }
          }
        }
        break;
      }

      case OcgMessageType.WIN: {
        if (m.player === duelState.humanP) duelState.winner = 0;
        else if (m.player === duelState.aiP) duelState.winner = 1;
        else duelState.winner = -1;

        const vCn = victoryStringsCn.get(Number(m.reason)) || '基本分歸零';
        if (duelState.winner === 0 || duelState.winner === 1) {
          const winWho = getPlayerName(duelState.winner);
          const loseWho = getPlayerName(1 - duelState.winner);
          duelState.winReason = `${winWho} ${t('獲勝', '获胜')}！（${loseWho}：${toLang(vCn)}）`;
        } else {
          duelState.winReason = `${t('雙方平手', '双方平局')}（${toLang(vCn)}）`;
        }
        pushLog(`=== ${duelState.winReason} ===`, 'system');
        break;
      }
    }
  }

  // ================= 玩家互動等待機制與 P2P 房間狀態同步 =================
  function buildMaskedCardClone(rawInst, flip, isSpectatorViewer) {
    const flipSide = (s) => (s === 0 || s === 1) ? (flip ? 1 - s : s) : s;
    const viewerCtrl = flipSide(rawInst.controller);
    const viewerOwner = flipSide(rawInst.owner);
    const viewerSlot = rawInst.zone === 'emz'
      ? (flip ? 1 - rawInst.slotIndex : rawInst.slotIndex)
      : rawInst.slotIndex;

    let canSee = false;
    if (!isSpectatorViewer && viewerCtrl === 0 && rawInst.zone !== 'deck') {
      canSee = true;
    } else if (rawInst.isPublic) {
      canSee = true;
    } else if (rawInst.zone === 'hand' || rawInst.zone === 'deck') {
      canSee = false;
    } else if (rawInst.zone === 'extra' && !rawInst.extraFaceUp) {
      canSee = false;
    } else if (!rawInst.isFaceUp && ['mmz', 'emz', 'stz', 'field', 'banished'].includes(rawInst.zone)) {
      canSee = false;
    } else {
      canSee = true;
    }

    if (canSee) {
      return {
        ...rawInst,
        controller: viewerCtrl,
        owner: viewerOwner,
        slotIndex: viewerSlot,
        overlays: Array.isArray(rawInst.overlays) ? rawInst.overlays.slice() : []
      };
    }

    return {
      instanceId: rawInst.instanceId,
      cardId: 0,
      aliasId: 0,
      owner: viewerOwner,
      controller: viewerCtrl,
      ocgController: rawInst.ocgController,
      ocgLocation: rawInst.ocgLocation,
      ocgSequence: rawInst.ocgSequence,
      ocgPosition: rawInst.ocgPosition,
      zone: rawInst.zone,
      slotIndex: viewerSlot,
      position: rawInst.position,
      isFaceUp: rawInst.isFaceUp,
      isPublic: false,
      isToken: false,
      type: 0,
      isLink: false,
      isXyz: false,
      level: 0,
      linkRating: 0,
      linkMarker: 0,
      leftScale: 0,
      rightScale: 0,
      atk: 0,
      def: 0,
      baseAtk: 0,
      baseDef: 0,
      overlays: [],
      counters: 0,
      status: 0,
      negated: false,
      extraFaceUp: Boolean(rawInst.extraFaceUp)
    };
  }

  function buildMaskedSnapshotForViewer(viewerTeam, isSpectatorViewer = false) {
    if (!duelState) return null;
    const flip = Number(viewerTeam) !== Number(duelState.humanP);
    const flipSide = (s) => (s === 0 || s === 1) ? (flip ? 1 - s : s) : s;

    const cards = {};
    for (const [instId, rawInst] of Object.entries(duelState.cards || {})) {
      cards[instId] = buildMaskedCardClone(rawInst, flip, isSpectatorViewer);
    }

    const cloneSide = (p) => ({
      lp: p.lp,
      deckCount: p.deckCount,
      extraFaceUpCount: p.extraFaceUpCount,
      zones: {
        hand: p.zones.hand.slice(),
        mmz: p.zones.mmz.slice(),
        stz: p.zones.stz.slice(),
        field: p.zones.field,
        gy: p.zones.gy.slice(),
        banished: p.zones.banished.slice(),
        extra: p.zones.extra.slice(),
        deck: p.zones.deck.slice()
      }
    });

    const players = flip
      ? [cloneSide(duelState.players[1]), cloneSide(duelState.players[0])]
      : [cloneSide(duelState.players[0]), cloneSide(duelState.players[1])];
    const emz = flip ? [duelState.emz[1], duelState.emz[0]] : [duelState.emz[0], duelState.emz[1]];

    const rawNames = duelState.playerNames || [getPlayerName(0), getPlayerName(1)];
    const playerNames = flip ? [rawNames[1], rawNames[0]] : [rawNames[0], rawNames[1]];
    const rawDeckNames = duelState.playerDeckNames || [duelState.deckName, duelState.deckName];
    const playerDeckNames = flip ? [rawDeckNames[1], rawDeckNames[0]] : [rawDeckNames[0], rawDeckNames[1]];
    const rawCovers = duelState.playerCoverIds || [0, 0];
    const playerCoverIds = flip ? [rawCovers[1], rawCovers[0]] : [rawCovers[0], rawCovers[1]];

    let spotlight = null;
    if (duelState.spotlight) {
      const sp = duelState.spotlight;
      if (sp.privateForOcgTeam !== undefined && sp.privateForOcgTeam !== null) {
        if (!isSpectatorViewer && Number(sp.privateForOcgTeam) === Number(viewerTeam)) {
          spotlight = {
            kind: 'self',
            code: Number(sp.privateCode || sp.code || 0),
            isBack: false,
            badge: sp.badge,
            title: sp.privateTitle || sp.title
          };
        } else {
          spotlight = {
            kind: isSpectatorViewer ? 'chain' : 'opp',
            code: 0,
            isBack: true,
            badge: sp.badge,
            title: sp.publicTitle || sp.title
          };
        }
      } else {
        let spKind = sp.kind;
        if (flip && (spKind === 'self' || spKind === 'opp')) {
          spKind = spKind === 'self' ? 'opp' : 'self';
        }
        spotlight = {
          kind: spKind,
          code: sp.code,
          isBack: Boolean(sp.isBack),
          badge: sp.badge,
          title: sp.title
        };
      }
    }

    let waitingBannerMsg = '';
    if (roomHostCtx && roomHostCtx.waitingOnTeam !== null && roomHostCtx.waitingOnTeam !== undefined && duelState.winner === null) {
      if (isSpectatorViewer || Number(roomHostCtx.waitingOnTeam) !== Number(viewerTeam)) {
        const wName = (roomHostCtx.teamNames && roomHostCtx.teamNames[roomHostCtx.waitingOnTeam]) || t('對手', '对手');
        waitingBannerMsg = `${t('等待', '等待')}「${wName}」${t('思考與操作中...', '思考与操作中...')}`;
      }
    }

    const ns = duelState.normalSummonUsedThisTurn || [false, false];
    const winner = duelState.winner === null
      ? null
      : (duelState.winner === -1 ? -1 : flipSide(duelState.winner));

    return {
      isRoomMode: true,
      isSpectator: Boolean(isSpectatorViewer),
      roomCode: duelState.roomCode || (roomHostCtx ? roomHostCtx.roomCode : ''),
      deckName: playerDeckNames[0] || duelState.deckName,
      playerNames,
      playerDeckNames,
      playerCoverIds,
      humanP: Number(viewerTeam),
      aiP: 1 - Number(viewerTeam),
      rawTurnOcgPlayer: duelState.rawTurnOcgPlayer ?? 0,
      turnCountRaw: duelState.turnCountRaw,
      turnNumber: duelState.turnNumber,
      turnPlayer: flipSide(duelState.turnPlayer),
      phase: duelState.phase,
      rawPhase: duelState.rawPhase,
      winner,
      winReason: duelState.winReason,
      bannerMsg: duelState.bannerMsg,
      waitingBannerMsg,
      chainToggle: (roomHostCtx && roomHostCtx.teamChainToggles)
        ? (roomHostCtx.teamChainToggles[viewerTeam] || 'AUTO')
        : duelState.chainToggle,
      chainStack: (duelState.chainStack || []).map(l => ({
        ...l,
        controller: flipSide(l.controller)
      })),
      resolvingChainNo: Number(duelState.resolvingChainNo || 0),
      vfxEvent: duelState.vfxEvent
        ? {
          ...duelState.vfxEvent,
          side: duelState.vfxEvent.side !== undefined ? flipSide(duelState.vfxEvent.side) : undefined
        }
        : null,
      stats: duelState.stats ? { ...duelState.stats } : { maxSingleDamage: 0, maxChainLength: 0, summonCount: 0 },
      spotlight,
      setTurnEntries: duelState.setTurnByLocKey ? [...duelState.setTurnByLocKey.entries()] : [],
      lingeringCardCodes: (duelState.lingeringCardCodes || []).slice(),
      turnUsedHoptKeys: (duelState.turnUsedHoptKeys || []).map(k => {
        const [sStr, ...rest] = String(k).split(':');
        return `${flipSide(Number(sStr))}:${rest.join(':')}`;
      }),
      duelUsedDoptKeys: (duelState.duelUsedDoptKeys || []).map(k => {
        const [sStr, ...rest] = String(k).split(':');
        return `${flipSide(Number(sStr))}:${rest.join(':')}`;
      }),
      normalSummonUsedThisTurn: flip ? [ns[1], ns[0]] : [ns[0], ns[1]],
      activeAttack: duelState.activeAttack ? { ...duelState.activeAttack } : null,
      cards,
      emz,
      players,
      logs: (duelState.logs || []).slice(-140)
    };
  }

  function broadcastRoomSnapshots() {
    if (!roomHostCtx || !roomHostCtx.readyForBoardSync || !duelState) return;
    const { localClientId, teamClientIds, spectators, sendDuelPacket } = roomHostCtx;
    if (typeof sendDuelPacket !== 'function') return;

    // 同步本機房主的等待提示文字
    if (roomHostCtx.waitingOnTeam !== null && roomHostCtx.waitingOnTeam !== undefined && duelState.winner === null) {
      if (duelState.isSpectator || Number(roomHostCtx.waitingOnTeam) !== Number(duelState.humanP)) {
        const wName = (roomHostCtx.teamNames && roomHostCtx.teamNames[roomHostCtx.waitingOnTeam]) || t('對手', '对手');
        duelState.waitingBannerMsg = `${t('等待', '等待')}「${wName}」${t('思考與操作中...', '思考与操作中...')}`;
      } else {
        duelState.waitingBannerMsg = '';
      }
    } else {
      duelState.waitingBannerMsg = '';
    }

    for (const team of [0, 1]) {
      const cid = teamClientIds ? teamClientIds[team] : null;
      if (cid && cid !== localClientId) {
        const snap = buildMaskedSnapshotForViewer(team, false);
        sendDuelPacket(cid, { kind: 'DUEL_SNAPSHOT', state: snap });
      }
    }

    if (Array.isArray(spectators) && spectators.length > 0) {
      const specSnap = buildMaskedSnapshotForViewer(0, true);
      for (const sp of spectators) {
        if (sp && sp.clientId && sp.clientId !== localClientId) {
          sendDuelPacket(sp.clientId, { kind: 'DUEL_SNAPSHOT', state: specSnap });
        }
      }
    }
  }

  function enrichPromptSpecForRemote(promptSpec, targetTeam) {
    return withPerspective(targetTeam, () => {
      const pr = { ...promptSpec };
      if (pr.kind === 'chain_prompt' && Array.isArray(pr.selects)) {
        const anyLuaTrig = pr.selects.some(s => isSelectEntryTriggerEffect(s));
        const hasTrigOpt = pr.selects.some((s, idx) =>
          isSelectEntryTriggerEffect(s) || (duelState.chainStack.length === 0 && idx < (pr.speCount || 0) && Number(pr.combinedTiming || 0) === 0)
        );
        pr._anyLuaTrigger = anyLuaTrig;
        pr._hasTriggerOption = hasTrigOpt;
        pr._freeTimingDesc = describeFreeChainTiming(Number(pr.combinedTiming || 0), anyLuaTrig || hasTrigOpt);
        pr.selects = pr.selects.map(s => {
          const ci = decodeClauseInfoFromDesc(s.description, s.code);
          return {
            ...s,
            _sym: ci.sym,
            _clause: ci.fullText,
            _optLabel: ci.optLabel,
            _optCss: ci.optCss,
            _zTag: formatZoneShort(s.controller, s.location, s.sequence),
            _isTrig: isSelectEntryTriggerEffect(s)
          };
        });
      } else if ((pr.kind === 'pick_cards' || pr.kind === 'pick_tribute') && Array.isArray(pr.selects)) {
        pr.selects = pr.selects.map(c => ({
          ...c,
          _zTag: c.overlay_sequence !== undefined
            ? `${formatZoneShort(c.controller, c.location, c.sequence)}·${t('素材', '素材')}`
            : formatZoneShort(c.controller, c.location, c.sequence)
        }));
      } else if (pr.kind === 'pick_unselect_cards') {
        pr.selectCards = (pr.selectCards || []).map(c => ({
          ...c,
          _zTag: formatZoneShort(c.controller, c.location, c.sequence)
        }));
        pr.unselectCards = (pr.unselectCards || []).map(c => ({
          ...c,
          _zTag: formatZoneShort(c.controller, c.location, c.sequence)
        }));
      } else if (pr.kind === 'announce_card' && ocgMod) {
        const app = getApp();
        const ids = [];
        if (app && app.state && app.state.allCards) {
          for (const c of app.state.allCards.values()) {
            const od = readOcgCardData(c.id);
            if (ocgMod.cardMatchesOpcode(od, pr.opcodes || [])) {
              ids.push(c.id);
            }
          }
        }
        pr.matchingCardIds = ids;
      }
      return pr;
    });
  }

  function waitForPlayerDecision(sessionId, promptSpec, targetTeam = (duelState ? duelState.humanP : 0)) {
    assertSession(sessionId);

    const isRemoteTeam = Boolean(
      roomHostCtx &&
      roomHostCtx.teamClientIds &&
      roomHostCtx.teamClientIds[targetTeam] &&
      roomHostCtx.teamClientIds[targetTeam] !== roomHostCtx.localClientId
    );

    if (roomHostCtx) {
      roomHostCtx.waitingOnTeam = Number(targetTeam);
    }

    if (isRemoteTeam) {
      const targetClientId = roomHostCtx.teamClientIds[targetTeam];
      currentPrompt = null;
      promptFieldPeekMode = false;
      floatingMenuInstId = null;
      broadcastRoomSnapshots();
      renderAll();

      remotePromptSeq += 1;
      const promptId = `rp_${sessionId}_${remotePromptSeq}`;
      const remotePrompt = enrichPromptSpecForRemote(promptSpec, targetTeam);
      const snap = buildMaskedSnapshotForViewer(targetTeam, false);

      roomHostCtx.sendDuelPacket(targetClientId, {
        kind: 'DUEL_PROMPT',
        promptId,
        state: snap,
        prompt: remotePrompt
      });

      return new Promise((resolve, reject) => {
        pendingRemotePrompt = {
          promptId,
          clientId: targetClientId,
          team: Number(targetTeam),
          resolve: (val) => {
            if (roomHostCtx) roomHostCtx.waitingOnTeam = null;
            resolve(val);
          },
          reject
        };
      });
    }

    currentPrompt = promptSpec;
    promptFieldPeekMode = false;
    floatingMenuInstId = null;
    broadcastRoomSnapshots();
    renderAll();
    return new Promise((resolve, reject) => {
      pendingUiResolver = {
        resolve: (val) => {
          if (roomHostCtx) roomHostCtx.waitingOnTeam = null;
          resolve(val);
        },
        reject
      };
    });
  }

  function resolveActivePrompt(value) {
    if (remoteGuestBridge && currentPrompt && currentPrompt._remotePromptId) {
      const pid = currentPrompt._remotePromptId;
      currentPrompt = null;
      promptFieldPeekMode = false;
      floatingMenuInstId = null;
      if (duelState) {
        duelState.openIdleCmd = null;
        duelState.openBattleCmd = null;
        duelState.playableMap = new Map();
        duelState.phaseResponses = null;
      }
      renderAll();
      remoteGuestBridge.sendToHost({
        type: 'PROMPT_ANSWER',
        promptId: pid,
        value
      });
      return;
    }
    if (!pendingUiResolver) return;
    const r = pendingUiResolver;
    pendingUiResolver = null;
    currentPrompt = null;
    promptFieldPeekMode = false;
    r.resolve(value);
  }

  function surrenderRoomTeam(loserTeam, reasonOverride = null) {
    if (!roomHostCtx || !duelState || duelState.winner !== null) return;
    const lTeam = Number(loserTeam);
    if (lTeam !== 0 && lTeam !== 1) return;
    const wTeam = 1 - lTeam;
    duelState.winner = toUiSide(wTeam);
    const winWho = (roomHostCtx.teamNames && roomHostCtx.teamNames[wTeam]) || getPlayerName(duelState.winner);
    const loseWho = (roomHostCtx.teamNames && roomHostCtx.teamNames[lTeam]) || getPlayerName(1 - duelState.winner);
    const reasonLabel = reasonOverride || t('宣言投降', '宣言投降');
    duelState.winReason = `${winWho} ${t('獲勝', '获胜')}！（${loseWho}：${reasonLabel}）`;
    pushLog(`=== ${duelState.winReason} ===`, 'system');
    roomHostCtx.waitingOnTeam = null;
    currentPrompt = null;
    duelState.openIdleCmd = null;
    duelState.openBattleCmd = null;
    duelState.playableMap = new Map();

    if (pendingUiResolver) {
      const r = pendingUiResolver;
      pendingUiResolver = null;
      r.reject(new DuelAbortedError());
    }
    if (pendingRemotePrompt) {
      const rp = pendingRemotePrompt;
      pendingRemotePrompt = null;
      rp.reject(new DuelAbortedError());
    }
    destroyActiveWasmDuel();
    broadcastRoomSnapshots();
    renderAll();
  }

  let surrenderConfirmTimer = null;
  let surrenderConfirmArmed = false;

  function resetSurrenderArm() {
    surrenderConfirmArmed = false;
    if (surrenderConfirmTimer) {
      clearTimeout(surrenderConfirmTimer);
      surrenderConfirmTimer = null;
    }
  }

  function handleSurrenderClick(forceImmediate = false) {
    if (!duelState || !duelState.isRoomMode || duelState.isSpectator || duelState.winner !== null) return;
    if (!forceImmediate && !surrenderConfirmArmed) {
      surrenderConfirmArmed = true;
      const btn = document.getElementById('mddBtnSurrender');
      if (btn) btn.textContent = t('確認投降？', '确认投降？');
      if (surrenderConfirmTimer) clearTimeout(surrenderConfirmTimer);
      surrenderConfirmTimer = setTimeout(() => {
        surrenderConfirmArmed = false;
        const b = document.getElementById('mddBtnSurrender');
        if (b) b.textContent = t('投降', '投降');
      }, 3600);
      return;
    }
    resetSurrenderArm();
    if (roomHostCtx) {
      surrenderRoomTeam(duelState.humanP);
    } else if (remoteGuestBridge) {
      remoteGuestBridge.sendToHost({ type: 'SURRENDER' });
    }
  }

  function handleExitButtonClick() {
    resetSurrenderArm();
    if (roomHostCtx) {
      const cb = roomHostCtx.onReturnToRoom;
      const summary = duelState && duelState.winReason ? duelState.winReason : '';
      roomHostCtx = null;
      closeDuelMode();
      if (typeof cb === 'function') cb(summary);
      return;
    }
    if (remoteGuestBridge) {
      const bridge = remoteGuestBridge;
      const shouldNotifyLeave = Boolean(duelState && duelState.isRoomMode && !duelState.isSpectator && duelState.winner === null);
      if (shouldNotifyLeave && typeof bridge.sendToHost === 'function') {
        try {
          bridge.sendToHost({ type: 'SURRENDER', reason: 'left' });
        } catch (e) {}
      }
      const cb = bridge.onReturnToRoom;
      remoteGuestBridge = null;
      closeDuelMode();
      if (typeof cb === 'function') cb();
      return;
    }
    closeDuelMode();
  }

  function receiveRoomClientPacket(fromClientId, payload) {
    if (!roomHostCtx || !payload) return;
    if (payload.type === 'PROMPT_ANSWER') {
      if (
        pendingRemotePrompt &&
        pendingRemotePrompt.clientId === fromClientId &&
        pendingRemotePrompt.promptId === payload.promptId
      ) {
        const rp = pendingRemotePrompt;
        pendingRemotePrompt = null;
        rp.resolve(payload.value);
      }
      return;
    }

    if (payload.type === 'SET_CHAIN_TOGGLE') {
      const mode = ['AUTO', 'ON', 'OFF'].includes(payload.mode) ? payload.mode : 'AUTO';
      for (const team of [0, 1]) {
        if (roomHostCtx.teamClientIds && roomHostCtx.teamClientIds[team] === fromClientId) {
          roomHostCtx.teamChainToggles[team] = mode;
        }
      }
      return;
    }

    if (payload.type === 'SURRENDER') {
      if (!roomHostCtx.teamClientIds) return;
      const reasonTxt = payload.reason === 'left'
        ? t('提前離開對戰', '提前离开对战')
        : null;
      if (roomHostCtx.teamClientIds[0] === fromClientId) {
        surrenderRoomTeam(0, reasonTxt);
      } else if (roomHostCtx.teamClientIds[1] === fromClientId) {
        surrenderRoomTeam(1, reasonTxt);
      }
    }
  }

  function handleRoomMemberDisconnected(clientId) {
    if (!roomHostCtx || !clientId) return;
    if (Array.isArray(roomHostCtx.spectators)) {
      roomHostCtx.spectators = roomHostCtx.spectators.filter(s => s.clientId !== clientId);
    }
    if (!duelState || duelState.winner !== null || !roomHostCtx.teamClientIds) return;
    const discReason = t('連線中斷／離開房間', '连线中断／离开房间');
    if (roomHostCtx.teamClientIds[0] === clientId) {
      surrenderRoomTeam(0, discReason);
    } else if (roomHostCtx.teamClientIds[1] === clientId) {
      surrenderRoomTeam(1, discReason);
    }
  }

  function sendFullSnapshotToSpectator(clientId) {
    if (!roomHostCtx || !clientId || typeof roomHostCtx.sendDuelPacket !== 'function') return;
    if (!roomHostCtx.spectators.some(s => s.clientId === clientId)) {
      roomHostCtx.spectators.push({ clientId, name: '' });
    }
    if (roomHostCtx.readyForBoardSync && duelState) {
      const specSnap = buildMaskedSnapshotForViewer(0, true);
      roomHostCtx.sendDuelPacket(clientId, { kind: 'DUEL_SNAPSHOT', state: specSnap });
    } else if (roomHostCtx.lastLoadingPayload) {
      roomHostCtx.sendDuelPacket(clientId, {
        ...roomHostCtx.lastLoadingPayload,
        isSpectator: true
      });
    }
  }

  function mountRemoteDuelWindowIfNeeded() {
    const app = getApp();
    if (app && typeof app.closeDeckDrawer === 'function') app.closeDeckDrawer();
    if (window.ygoSimulator && typeof window.ygoSimulator.close === 'function') {
      window.ygoSimulator.close();
    }
    const root = document.getElementById('mdDuelRoot');
    if (!root) return false;
    if (!isOpen) {
      isOpen = true;
      root.classList.add('active');
      root.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }
    ensureDuelShellMounted();
    return true;
  }

  function hydrateRemoteSnapshotIntoDuelState(snap) {
    if (!snap) return;
    const locToInstId = new Map();
    for (const inst of Object.values(snap.cards || {})) {
      if (inst && inst.ocgController !== undefined) {
        locToInstId.set(makeLocKey(inst.ocgController, inst.ocgLocation, inst.ocgSequence, -1), inst.instanceId);
      }
    }
    const prevChainToggle = duelState && duelState.isRoomMode ? duelState.chainToggle : null;
    duelState = {
      ...snap,
      chainToggle: prevChainToggle || snap.chainToggle || 'AUTO',
      locToInstId,
      setTurnByLocKey: new Map(snap.setTurnEntries || []),
      openIdleCmd: null,
      openBattleCmd: null,
      playableMap: new Map(),
      phaseResponses: null
    };
    if (selectedInstId && !duelState.cards[selectedInstId]) {
      if (lastInspectedCode > 0) {
        previewCardCode = lastInspectedCode;
        selectedInstId = null;
      } else {
        selectedInstId = (duelState.players[0] && duelState.players[0].zones.hand[0]) || null;
      }
    } else if (!selectedInstId && !previewCardCode && !duelState.isSpectator) {
      selectedInstId = (duelState.players[0] && duelState.players[0].zones.hand[0]) || null;
    }
  }

  function applyRemoteHostPacket(payload, guestBridge) {
    if (!payload) return;
    remoteGuestBridge = guestBridge || remoteGuestBridge;
    roomHostCtx = null;
    if (!mountRemoteDuelWindowIfNeeded()) return;

    if (payload.kind === 'DUEL_LOADING') {
      const sInfo = payload.selfInfo || { name: getPlayerName(0), deckName: '', aceCardId: 0, mainTotal: 0, extraTotal: 0 };
      const oInfo = payload.oppInfo || { name: t('對手', '对手'), deckName: '', aceCardId: 0, mainTotal: 0, extraTotal: 0 };
      if (!guestLoadingSessionActive || !duelState || !duelState.isRoomMode) {
        guestLoadingSessionActive = true;
        resetDuelVfxRuntime();
        duelState = createInitialDuelState(sInfo.deckName, 0);
      }
      duelState.isRoomMode = true;
      duelState.isSpectator = Boolean(payload.isSpectator);
      duelState.roomCode = payload.roomCode || '';
      duelState.playerNames = [sInfo.name, oInfo.name];
      duelState.playerDeckNames = [sInfo.deckName, oInfo.deckName];
      duelState.playerCoverIds = [sInfo.aceCardId, oInfo.aceCardId];
      currentPrompt = {
        kind: 'loading_wasm',
        pct: payload.pct || 10,
        isRoomMode: true,
        isSpectator: Boolean(payload.isSpectator),
        selfInfo: sInfo,
        oppInfo: oInfo
      };
      renderAll();
      return;
    }

    if (payload.kind === 'DUEL_COIN_WAIT') {
      if (!duelState) duelState = createInitialDuelState('', 0);
      duelState.isRoomMode = true;
      duelState.isSpectator = Boolean(payload.isSpectator);
      duelState.roomCode = payload.roomCode || duelState.roomCode || '';
      currentPrompt = {
        kind: 'coin_toss_wait',
        winnerName: payload.winnerName || t('對手', '对手')
      };
      renderAll();
      return;
    }

    if (payload.kind === 'DUEL_COIN_PROMPT') {
      if (!duelState) duelState = createInitialDuelState('', 0);
      duelState.isRoomMode = true;
      duelState.isSpectator = false;
      duelState.roomCode = payload.roomCode || duelState.roomCode || '';
      currentPrompt = {
        kind: 'coin_toss',
        isRoomMode: true,
        playerWonCoin: true,
        opponentName: payload.opponentName || t('對手', '对手'),
        _remotePromptId: payload.promptId
      };
      renderAll();
      return;
    }

    if (payload.kind === 'DUEL_SNAPSHOT') {
      guestLoadingSessionActive = false;
      hydrateRemoteSnapshotIntoDuelState(payload.state);
      // 若勝負已分或目前沒有尚未送出的本機決策視窗，清除舊 prompt
      if (duelState.winner !== null || !(currentPrompt && currentPrompt._remotePromptId)) {
        currentPrompt = null;
        promptFieldPeekMode = false;
      }
      renderAll();
      return;
    }

    if (payload.kind === 'DUEL_PROMPT') {
      guestLoadingSessionActive = false;
      if (payload.state) {
        hydrateRemoteSnapshotIntoDuelState(payload.state);
      }
      const pr = { ...payload.prompt, _remotePromptId: payload.promptId };
      promptFieldPeekMode = false;
      floatingMenuInstId = null;
      if (pr.kind === 'board_idle') {
        duelState.openIdleCmd = pr.openIdleCmd || { to_bp: false, to_ep: true };
        duelState.openBattleCmd = null;
        duelState.playableMap = new Map(pr.playableEntries || []);
        duelState.phaseResponses = pr.phaseResponses || null;
      } else if (pr.kind === 'board_battle') {
        duelState.openBattleCmd = pr.openBattleCmd || { to_m2: true, to_ep: true };
        duelState.openIdleCmd = null;
        duelState.playableMap = new Map(pr.playableEntries || []);
        duelState.phaseResponses = pr.phaseResponses || null;
      }
      currentPrompt = pr;
      renderAll();
    }
  }

  // 將 SELECT_IDLECMD 與 SELECT_BATTLECMD 轉換為場上/手牌/墓地/額外每張卡的可點選選單！
  function buildPlayableMapFromIdleCmd(msg) {
    const { OcgResponseType, SelectIdleCMDAction, OcgType } = ocgMod;
    const map = new Map();

    const addAct = (entry, label, actionEnum, index) => {
      const key = makeLocKey(entry.controller, entry.location, entry.sequence, -1);
      const instId = duelState.locToInstId.get(key);
      if (!instId) return;
      if (!map.has(instId)) map.set(instId, []);
      map.get(instId).push({
        label,
        response: {
          type: OcgResponseType.SELECT_IDLECMD,
          action: actionEnum,
          index
        }
      });
    };

    (msg.summons || []).forEach((e, idx) => {
      addAct(e, t('通常召喚', '通常召唤'), SelectIdleCMDAction.SELECT_SUMMON, idx);
    });
    (msg.monster_sets || []).forEach((e, idx) => {
      addAct(e, t('裡側守備覆蓋', '里侧守备盖放'), SelectIdleCMDAction.SELECT_MONSTER_SET, idx);
    });
    (msg.special_summons || []).forEach((e, idx) => {
      const meta = getCardMeta(e.code);
      const tp = meta && meta.data ? meta.data.type : 0;
      let lbl = t('特殊召喚', '特殊召唤');
      if (tp & OcgType.LINK) lbl = t('連結召喚', '连接召唤');
      else if (tp & OcgType.XYZ) lbl = t('超量召喚', '超量召唤');
      else if (tp & OcgType.SYNCHRO) lbl = t('同步召喚', '同调召唤');
      else if (tp & OcgType.FUSION) lbl = t('融合召喚', '融合召唤');
      addAct(e, lbl, SelectIdleCMDAction.SELECT_SPECIAL_SUMMON, idx);
    });
    (msg.pos_changes || []).forEach((e, idx) => {
      addAct(e, t('變更表示形式', '变更表示形式'), SelectIdleCMDAction.SELECT_POS_CHANGE, idx);
    });
    (msg.spell_sets || []).forEach((e, idx) => {
      addAct(e, t('覆蓋卡片', '盖放卡片'), SelectIdleCMDAction.SELECT_SPELL_SET, idx);
    });

    // 同一張卡若有多個可發動效果，顯示各自的中文條款說明！
    const actCountPerCard = new Map();
    (msg.activates || []).forEach(e => {
      const k = makeLocKey(e.controller, e.location, e.sequence, -1);
      actCountPerCard.set(k, (actCountPerCard.get(k) || 0) + 1);
    });

    (msg.activates || []).forEach((e, idx) => {
      const k = makeLocKey(e.controller, e.location, e.sequence, -1);
      const multi = (actCountPerCard.get(k) || 0) > 1;
      const symInfo = decodeClauseInfoFromDesc(e.description, e.code);
      const sym = symInfo.sym;
      const desc = decodeDescriptionBigInt(e.description, e.code);
      const optSuffix = symInfo.optLabel ? ` · ${symInfo.optLabel}` : '';
      let lbl = t('發動效果', '发动效果');
      if (e.description === 1160n) {
        lbl = t('放置在靈擺區域', '放置在灵摆区域');
      } else if (sym) {
        lbl = `${t('發動效果', '发动效果')} ${sym}${optSuffix}${multi && desc ? ` (${desc.slice(0, 14)})` : ''}`;
      } else if (multi && desc) {
        lbl = `${t('發動', '发动')}：${desc.slice(0, 18)}${optSuffix}`;
      } else if (desc && e.description < 1048576n) {
        lbl = desc;
      } else if (optSuffix) {
        lbl = `${t('發動效果', '发动效果')}${optSuffix}`;
      }
      addAct(e, lbl, SelectIdleCMDAction.SELECT_ACTIVATE, idx);
    });

    return map;
  }

  function buildPlayableMapFromBattleCmd(msg) {
    const { OcgResponseType, SelectBattleCMDAction } = ocgMod;
    const map = new Map();

    const addAct = (entry, label, actionEnum, index) => {
      const key = makeLocKey(entry.controller, entry.location, entry.sequence, -1);
      const instId = duelState.locToInstId.get(key);
      if (!instId) return;
      if (!map.has(instId)) map.set(instId, []);
      map.get(instId).push({
        label,
        response: {
          type: OcgResponseType.SELECT_BATTLECMD,
          action: actionEnum,
          index
        }
      });
    };

    (msg.attacks || []).forEach((e, idx) => {
      addAct(e, t('宣言攻擊', '宣言攻击'), SelectBattleCMDAction.SELECT_BATTLE, idx);
    });
    (msg.chains || []).forEach((e, idx) => {
      const symInfo = decodeClauseInfoFromDesc(e.description, e.code);
      const optSuffix = symInfo.optLabel ? ` · ${symInfo.optLabel}` : '';
      addAct(e, `${t('發動效果', '发动效果')}${symInfo.sym ? ` ${symInfo.sym}` : ''}${optSuffix}`, SelectBattleCMDAction.SELECT_CHAIN, idx);
    });

    return map;
  }

  // 解析 SELECT_PLACE / SELECT_DISFIELD 的 32-bit field_mask (0 位元代表可選！)
  function decodeSelectablePlaces(msg) {
    const { OcgLocation } = ocgMod;
    const mask = msg.field_mask >>> 0;
    const places = [];

    for (let half = 0; half < 2; half++) {
      const ocgPlayer = half === 0 ? msg.player : (1 - msg.player);
      const uiSide = toUiSide(ocgPlayer);

      // MZONE 0..6 (0..4 = MMZ, 5..6 = EMZ)
      for (let seq = 0; seq < 7; seq++) {
        const bit = half * 16 + seq;
        if (((mask >>> bit) & 1) === 0) {
          const isEmz = seq >= 5;
          const uiSlot = isEmz
            ? (uiSide === 0 ? seq - 5 : (seq === 5 ? 1 : 0))
            : seq;
          places.push({
            key: `${uiSide}:${isEmz ? 'emz' : 'mmz'}:${uiSlot}`,
            uiSide,
            uiZone: isEmz ? 'emz' : 'mmz',
            uiSlot,
            ocgPlace: { player: ocgPlayer, location: OcgLocation.MZONE, sequence: seq }
          });
        }
      }

      // SZONE 0..7 (0..4 = STZ, 5 = Field, 6..7 = PZONE)
      for (let seq = 0; seq < 8; seq++) {
        const bit = half * 16 + 8 + seq;
        if (((mask >>> bit) & 1) === 0) {
          const uiZone = seq === 5 ? 'field' : 'stz';
          const uiSlot = seq === 5 ? 0 : (seq === 6 ? 0 : (seq === 7 ? 4 : seq));
          places.push({
            key: `${uiSide}:${uiZone}:${uiSlot}:${seq}`,
            uiSide,
            uiZone,
            uiSlot,
            ocgPlace: { player: ocgPlayer, location: OcgLocation.SZONE, sequence: seq }
          });
        }
      }
    }
    return places;
  }

  // 解決 SELECT_SUM 子集和問題 (同步召喚、儀式解放等)
  function solveSelectSumIndicies(msg) {
    const mustLen = (msg.selects_must || []).length;
    const mustIndices = Array.from({ length: mustLen }, (_, i) => i);
    let baseSum = 0;
    for (const m of (msg.selects_must || [])) {
      baseSum += (m.amount & 0xffff);
    }

    const target = Number(msg.amount || 0);
    const minExtra = Math.max(0, Number(msg.min || 1));
    const maxExtra = Math.max(minExtra, Number(msg.max || (msg.selects || []).length || 1));
    const exactOnly = Number(msg.select_max) !== 0; // select_max == 0 代表 >= target (如儀式超額解放)
    const pool = msg.selects || [];

    let found = null;
    const dfs = (idx, chosen, sum) => {
      if (found) return;
      if (chosen.length >= minExtra && chosen.length <= maxExtra) {
        if (exactOnly ? sum === target : sum >= target) {
          found = chosen.slice();
          return;
        }
      }
      if (chosen.length >= maxExtra || idx >= pool.length) return;
      if (exactOnly && sum > target) return;

      const item = pool[idx];
      const v1 = item.amount & 0xffff;
      const v2 = (item.amount >>> 16) & 0xffff;

      chosen.push(mustLen + idx);
      dfs(idx + 1, chosen, sum + v1);
      if (!found && v2 > 0 && v2 !== v1) {
        dfs(idx + 1, chosen, sum + v2);
      }
      chosen.pop();

      if (!found) dfs(idx + 1, chosen, sum);
    };

    dfs(0, [], baseSum);
    return found ? [...mustIndices, ...found] : [...mustIndices, ...Array.from({ length: Math.min(minExtra, pool.length) }, (_, i) => mustLen + i)];
  }

  // ================= 電腦(自己) 全自動智慧應答 AI =================
  async function computeAiResponse(sessionId, msg) {
    const {
      OcgMessageType, OcgResponseType, SelectIdleCMDAction, SelectBattleCMDAction,
      OcgPosition, OcgPhase, OcgHintTiming, OcgLocation, OcgType
    } = ocgMod;

    switch (msg.type) {
      case OcgMessageType.ROCK_PAPER_SCISSORS: {
        return { type: OcgResponseType.ROCK_PAPER_SCISSORS, value: 1 + Math.floor(Math.random() * 3) };
      }

      case OcgMessageType.SELECT_IDLECMD: {
        await sleep(sessionId, aiDelayMs);
        duelState.aiPhaseActionCount += 1;
        const tooManyActions = duelState.aiPhaseActionCount > 22;

        if (!tooManyActions) {
          // 1. 優先發動手牌/場上/墓地可推進展開的效果
          //    對場上卡區分格子 sequence（讓 2 張「單卡1回合1次／無限制」同名卡可各自發動），對非 HOPT 手牌/墓地卡允許最多發動 2 次以利第 2 張推進展開
          if (msg.activates && msg.activates.length > 0) {
            const getActKeyAndCap = (a) => {
              const info = decodeClauseInfoFromDesc(a.description, a.code);
              const isFieldLoc = a.location === OcgLocation.MZONE || a.location === OcgLocation.SZONE;
              const actKey = isFieldLoc
                ? `${a.code}:${a.location}:${a.sequence}:${String(a.description)}`
                : `${a.code}:${a.location}:${String(a.description)}`;
              const isNonHopt = !info.optKind || info.optKind === 'none' || info.optKind === 'sopt' || info.optKind === 'faceup_once';
              const cap = (!isFieldLoc && isNonHopt) ? 2 : 1;
              return { actKey, cap };
            };
            const pickIdx = msg.activates.findIndex(a => {
              const { actKey, cap } = getActKeyAndCap(a);
              return (duelState.aiUsedActKeys.get(actKey) || 0) < cap;
            });
            if (pickIdx >= 0) {
              const chosen = msg.activates[pickIdx];
              const { actKey } = getActKeyAndCap(chosen);
              duelState.aiUsedActKeys.set(actKey, (duelState.aiUsedActKeys.get(actKey) || 0) + 1);
              return {
                type: OcgResponseType.SELECT_IDLECMD,
                action: SelectIdleCMDAction.SELECT_ACTIVATE,
                index: pickIdx
              };
            }
          }

          // 2. 額外牌組或手牌規則特殊召喚 (超量 / 同步 / 連結 / 規則特召)
          if (msg.special_summons && msg.special_summons.length > 0) {
            let bestIdx = 0;
            let bestScore = -1;
            msg.special_summons.forEach((s, idx) => {
              const m = getCardMeta(s.code);
              const atk = m && m.data ? Math.max(0, m.data.atk) : 1500;
              const bonus = s.location === OcgLocation.EXTRA ? 800 : 0;
              if (atk + bonus > bestScore) {
                bestScore = atk + bonus;
                bestIdx = idx;
              }
            });
            return {
              type: OcgResponseType.SELECT_IDLECMD,
              action: SelectIdleCMDAction.SELECT_SPECIAL_SUMMON,
              index: bestIdx
            };
          }

          // 3. 通常召喚 (挑攻擊力最高者；若需解放我方高攻怪獸則避免虧損)
          if (msg.summons && msg.summons.length > 0) {
            const aiFieldMonsters = Object.values(duelState.cards).filter(c => c.controller === 1 && (c.zone === 'mmz' || c.zone === 'emz'));
            let bestIdx = -1;
            let bestAtk = -1;
            msg.summons.forEach((s, idx) => {
              const m = getCardMeta(s.code);
              const lv = m && m.data ? m.data.level : 4;
              const atk = m && m.data ? Math.max(0, m.data.atk) : 0;
              if (lv >= 5 && aiFieldMonsters.some(fm => fm.atk >= atk)) return;
              if (atk > bestAtk) {
                bestAtk = atk;
                bestIdx = idx;
              }
            });
            if (bestIdx >= 0) {
              return {
                type: OcgResponseType.SELECT_IDLECMD,
                action: SelectIdleCMDAction.SELECT_SUMMON,
                index: bestIdx
              };
            }
          }

          // 4. 主要階段 1 將高攻守備怪獸轉為攻擊表示
          if (duelState.phase === 'MP1' && msg.pos_changes && msg.pos_changes.length > 0) {
            const posIdx = msg.pos_changes.findIndex(p => {
              const instId = duelState.locToInstId.get(makeLocKey(p.controller, p.location, p.sequence, -1));
              const inst = instId && duelState.cards[instId];
              return inst && inst.position !== 'atk' && inst.atk >= 1500;
            });
            if (posIdx >= 0) {
              return {
                type: OcgResponseType.SELECT_IDLECMD,
                action: SelectIdleCMDAction.SELECT_POS_CHANGE,
                index: posIdx
              };
            }
          }

          // 5. 覆蓋陷阱卡與速攻魔法 (優先於 MP2 或先攻第 1 回合結束前覆蓋後台)
          if (msg.spell_sets && msg.spell_sets.length > 0 && (!msg.to_bp || duelState.phase === 'MP2')) {
            const trapOrQpIdx = msg.spell_sets.findIndex(s => {
              const m = getCardMeta(s.code);
              const tp = m && m.data ? m.data.type : 0;
              return (tp & OcgType.TRAP) !== 0 || (tp & OcgType.QUICKPLAY) !== 0;
            });
            if (trapOrQpIdx >= 0) {
              return {
                type: OcgResponseType.SELECT_IDLECMD,
                action: SelectIdleCMDAction.SELECT_SPELL_SET,
                index: trapOrQpIdx
              };
            }
          }

          // 6. 若場上完全空場且無法通召高攻怪獸，可裡側守備覆蓋怪獸防禦
          const aiHasMon = Object.values(duelState.cards).some(c => c.controller === 1 && (c.zone === 'mmz' || c.zone === 'emz'));
          if (!aiHasMon && msg.monster_sets && msg.monster_sets.length > 0) {
            return {
              type: OcgResponseType.SELECT_IDLECMD,
              action: SelectIdleCMDAction.SELECT_MONSTER_SET,
              index: 0
            };
          }
        }

        // 7. 若可進戰階且我方場上有攻擊表示怪獸能造成戰果，進入戰鬥階段！
        if (msg.to_bp) {
          const aiAttackers = Object.values(duelState.cards).filter(c => c.controller === 1 && (c.zone === 'mmz' || c.zone === 'emz') && c.position === 'atk' && c.atk > 0);
          const humanMonsters = Object.values(duelState.cards).filter(c => c.controller === 0 && (c.zone === 'mmz' || c.zone === 'emz'));
          const canWinAnyBattle = aiAttackers.length > 0 && (
            humanMonsters.length === 0 ||
            aiAttackers.some(a => humanMonsters.some(hm => !hm.isFaceUp || (hm.position === 'atk' ? a.atk >= hm.atk : a.atk > hm.def)))
          );
          if (canWinAnyBattle) {
            return { type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_BP, index: 0 };
          }
          // 不進戰階前先蓋好陷阱/速攻
          if (msg.spell_sets && msg.spell_sets.length > 0) {
            const idx = msg.spell_sets.findIndex(s => {
              const m = getCardMeta(s.code);
              const tp = m && m.data ? m.data.type : 0;
              return (tp & OcgType.TRAP) !== 0 || (tp & OcgType.QUICKPLAY) !== 0;
            });
            if (idx >= 0 && !tooManyActions) {
              return { type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_SPELL_SET, index: idx };
            }
          }
        }

        return { type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_EP, index: 0 };
      }

      case OcgMessageType.SELECT_BATTLECMD: {
        await sleep(sessionId, Math.round(aiDelayMs * 0.9));
        if (msg.attacks && msg.attacks.length > 0) {
          const humanMonsters = Object.values(duelState.cards).filter(c => c.controller === 0 && (c.zone === 'mmz' || c.zone === 'emz'));
          for (let i = 0; i < msg.attacks.length; i++) {
            const a = msg.attacks[i];
            const instId = duelState.locToInstId.get(makeLocKey(a.controller, a.location, a.sequence, -1));
            const atkInst = instId && duelState.cards[instId];
            const myAtk = atkInst ? atkInst.atk : 0;
            if (a.can_direct || humanMonsters.length === 0) {
              if (myAtk > 0) {
                return { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.SELECT_BATTLE, index: i };
              }
            } else {
              const canBeatSomeone = humanMonsters.some(hm => !hm.isFaceUp || (hm.position === 'atk' ? myAtk >= hm.atk : myAtk > hm.def));
              if (canBeatSomeone) {
                return { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.SELECT_BATTLE, index: i };
              }
            }
          }
        }
        if (msg.to_m2) {
          return { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_M2, index: 0 };
        }
        return { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_EP, index: 0 };
      }

      case OcgMessageType.SELECT_CHAIN: {
        if (!msg.selects || msg.selects.length === 0) {
          return { type: OcgResponseType.SELECT_CHAIN, index: null };
        }
        if (msg.forced) {
          return { type: OcgResponseType.SELECT_CHAIN, index: 0 };
        }
        // 若可發動清單中包含誘發效果 (含同時誘發 SEGOC CL1/CL2)，電腦一律優先發動誘發效果！
        const trigIdx = msg.selects.findIndex(s => isSelectEntryTriggerEffect(s));
        if (trigIdx >= 0) {
          await sleep(sessionId, Math.round(aiDelayMs * 0.55));
          return { type: OcgResponseType.SELECT_CHAIN, index: trigIdx };
        }

        const topLink = duelState.chainStack[duelState.chainStack.length - 1];
        if (topLink) {
          // 電腦不會無故連鎖康自己的效果；當玩家發動效果時立即精準連鎖！
          if (topLink.controller === 0) {
            await sleep(sessionId, Math.round(aiDelayMs * 0.68));
            return { type: OcgResponseType.SELECT_CHAIN, index: 0 };
          }
          return { type: OcgResponseType.SELECT_CHAIN, index: null };
        }

        const combinedTiming = (Number(msg.hint_timing || 0) | Number(msg.hint_timing_other || 0)) >>> 0;
        // 在電腦自己的回合，若有精準匹配事件時點的效果 (spe_count > 0 或 SEGOC combinedTiming === 0)，發動前 spe_count 個匹配項
        if (duelState.turnPlayer === 1 && (msg.spe_count > 0 || combinedTiming === 0)) {
          const limit = msg.spe_count > 0 ? msg.spe_count : msg.selects.length;
          for (let i = 0; i < Math.min(limit, msg.selects.length); i++) {
            const s = msg.selects[i];
            const k = `ch_self:${s.code}:${String(s.description)}`;
            if ((duelState.aiUsedActKeys.get(k) || 0) < 1) {
              duelState.aiUsedActKeys.set(k, 1);
              await sleep(sessionId, Math.round(aiDelayMs * 0.6));
              return { type: OcgResponseType.SELECT_CHAIN, index: i };
            }
          }
        }

        // 自由時點：在玩家的回合遇到關鍵階段結束 / 召喚 / 攻擊時發動蓋牌陷阱或二速效果 (同時檢查 hint_timing 與 hint_timing_other！)
        if (duelState.turnPlayer === 0) {
          const hasSetTrap = msg.selects.some(s => s.location === OcgLocation.SZONE);
          const goodTiming =
            (msg.spe_count > 0 || hasSetTrap) &&
            ((combinedTiming & (OcgHintTiming.MAIN_END | OcgHintTiming.BATTLE_START | OcgHintTiming.ATTACK | OcgHintTiming.SPSUMMON | OcgHintTiming.SUMMON | OcgHintTiming.END_PHASE | OcgHintTiming.CHAIN_END)) !== 0 ||
              duelState.rawPhase === OcgPhase.MAIN1 ||
              duelState.rawPhase === OcgPhase.BATTLE_START ||
              duelState.rawPhase === OcgPhase.END);
          if (goodTiming) {
            const pick = msg.selects.findIndex(s => {
              const k = `ch:${s.code}:${String(s.description)}`;
              return (duelState.aiUsedActKeys.get(k) || 0) < 1;
            });
            if (pick >= 0) {
              const s = msg.selects[pick];
              const k = `ch:${s.code}:${String(s.description)}`;
              duelState.aiUsedActKeys.set(k, 1);
              await sleep(sessionId, Math.round(aiDelayMs * 0.68));
              return { type: OcgResponseType.SELECT_CHAIN, index: pick };
            }
          }
        }
        return { type: OcgResponseType.SELECT_CHAIN, index: null };
      }

      case OcgMessageType.SELECT_EFFECTYN:
        return { type: OcgResponseType.SELECT_EFFECTYN, yes: true };

      case OcgMessageType.SELECT_YESNO:
        return { type: OcgResponseType.SELECT_YESNO, yes: true };

      case OcgMessageType.SELECT_OPTION:
        return { type: OcgResponseType.SELECT_OPTION, index: 0 };

      case OcgMessageType.SELECT_POSITION: {
        const meta = getCardMeta(msg.code);
        const atk = meta && meta.data ? Math.max(0, meta.data.atk) : 0;
        const def = meta && meta.data ? Math.max(0, meta.data.def) : 0;
        const p = msg.positions;
        let chosen = OcgPosition.FACEUP_ATTACK;
        if ((p & OcgPosition.FACEUP_ATTACK) && (p & OcgPosition.FACEUP_DEFENSE)) {
          chosen = atk >= def ? OcgPosition.FACEUP_ATTACK : OcgPosition.FACEUP_DEFENSE;
        } else if (p & OcgPosition.FACEUP_ATTACK) chosen = OcgPosition.FACEUP_ATTACK;
        else if (p & OcgPosition.FACEUP_DEFENSE) chosen = OcgPosition.FACEUP_DEFENSE;
        else if (p & OcgPosition.FACEDOWN_DEFENSE) chosen = OcgPosition.FACEDOWN_DEFENSE;
        else if (p & OcgPosition.FACEDOWN_ATTACK) chosen = OcgPosition.FACEDOWN_ATTACK;
        return { type: OcgResponseType.SELECT_POSITION, position: chosen };
      }

      case OcgMessageType.SELECT_PLACE:
      case OcgMessageType.SELECT_DISFIELD: {
        const places = decodeSelectablePlaces(msg);
        const need = Math.max(1, Number(msg.count || 1));
        // 優先選擇 EMZ (若可選) 或中央 M3/M2/M4、S2/S3/S4 (保留兩側靈擺區 S1/S5)
        const orderScore = (pl) => {
          const s = pl.ocgPlace.sequence;
          if (pl.ocgPlace.location === OcgLocation.MZONE) {
            if (s >= 5) return 0;
            return [3, 2, 1, 2, 3][s] ?? 4;
          }
          if (s === 5) return 0;
          return [4, 1, 0, 1, 4][s] ?? 5;
        };
        const sorted = places.slice().sort((a, b) => orderScore(a) - orderScore(b));
        return {
          type: msg.type === OcgMessageType.SELECT_DISFIELD ? OcgResponseType.SELECT_DISFIELD : OcgResponseType.SELECT_PLACE,
          places: sorted.slice(0, need).map(x => x.ocgPlace)
        };
      }

      case OcgMessageType.SELECT_CARD: {
        const hint = Number(duelState.lastSelectHintByPlayer[msg.player] || 0n);
        const preferOpponent = [502, 503, 505, 520, 549, 575].includes(hint);
        const isAttackTarget = hint === 549;
        const scored = (msg.selects || []).map((c, idx) => {
          const isOpp = c.controller === duelState.humanP;
          const m = getCardMeta(c.code);
          const atk = m && m.data ? Math.max(0, m.data.atk) : 1000;
          let score = 0;
          if (isAttackTarget) {
            // 攻擊時挑能打贏且攻擊力最高的對方怪獸
            const instId = duelState.locToInstId.get(makeLocKey(c.controller, c.location, c.sequence, -1));
            const inst = instId && duelState.cards[instId];
            score = inst ? (inst.isFaceUp ? inst.atk : 900) : atk;
          } else if (preferOpponent) {
            score = (isOpp ? 10000 : 0) + atk;
          } else if ([500, 501, 504, 507, 531].includes(hint)) {
            // 代價/解放優先選低攻擊力或非關鍵卡
            score = (isOpp ? 20000 : 5000) - atk;
          } else {
            score = atk;
          }
          return { idx, isOpp, score };
        }).sort((a, b) => b.score - a.score);

        const wantCount = preferOpponent
          ? Math.min(msg.max, Math.max(msg.min, scored.filter(x => x.isOpp).length))
          : msg.min;
        const indicies = scored.slice(0, Math.max(1, wantCount)).map(x => x.idx);
        return { type: OcgResponseType.SELECT_CARD, indicies };
      }

      case OcgMessageType.SELECT_UNSELECT_CARD: {
        const hint = Number(duelState.lastSelectHintByPlayer[msg.player] || 0n);
        const preferOpponent = [502, 503, 505, 575].includes(hint);
        if (msg.can_finish) {
          if (!preferOpponent) {
            return { type: OcgResponseType.SELECT_UNSELECT_CARD, index: null };
          }
          const oppIdx = (msg.select_cards || []).findIndex(c => c.controller === duelState.humanP);
          if (oppIdx >= 0 && (msg.unselect_cards || []).length < msg.max) {
            return { type: OcgResponseType.SELECT_UNSELECT_CARD, index: oppIdx };
          }
          return { type: OcgResponseType.SELECT_UNSELECT_CARD, index: null };
        }
        let bestIdx = 0;
        if (preferOpponent) {
          const oppIdx = (msg.select_cards || []).findIndex(c => c.controller === duelState.humanP);
          if (oppIdx >= 0) bestIdx = oppIdx;
        }
        return { type: OcgResponseType.SELECT_UNSELECT_CARD, index: bestIdx };
      }

      case OcgMessageType.SELECT_TRIBUTE: {
        const scored = (msg.selects || []).map((c, idx) => {
          const m = getCardMeta(c.code);
          const atk = m && m.data ? Math.max(0, m.data.atk) : 0;
          return { idx, atk, param: Math.max(1, Number(c.release_param || 1)) };
        }).sort((a, b) => a.atk - b.atk);

        const picked = [];
        let sum = 0;
        for (const item of scored) {
          if (sum >= msg.min || picked.length >= msg.max) break;
          picked.push(item.idx);
          sum += item.param;
        }
        return { type: OcgResponseType.SELECT_TRIBUTE, indicies: picked };
      }

      case OcgMessageType.SELECT_SUM: {
        return { type: OcgResponseType.SELECT_SUM, indicies: solveSelectSumIndicies(msg) };
      }

      case OcgMessageType.SELECT_COUNTER: {
        let rem = Number(msg.count || 0);
        const counters = (msg.cards || []).map(c => {
          const take = Math.min(rem, Number(c.count || 0));
          rem -= take;
          return take;
        });
        return { type: OcgResponseType.SELECT_COUNTER, counters };
      }

      case OcgMessageType.SORT_CARD:
      case OcgMessageType.SORT_CHAIN: {
        return { type: OcgResponseType.SORT_CARD, order: null };
      }

      case OcgMessageType.ANNOUNCE_RACE: {
        const races = ocgMod.ocgRaceParse ? [] : [];
        let avail = BigInt(msg.available || 1n);
        const chosen = [];
        for (let b = 0n; b < 32n && chosen.length < msg.count; b++) {
          const bit = 1n << b;
          if ((avail & bit) !== 0n) chosen.push(bit);
        }
        return { type: OcgResponseType.ANNOUNCE_RACE, races: chosen };
      }

      case OcgMessageType.ANNOUNCE_ATTRIB: {
        const chosen = [];
        for (let b = 0; b < 16 && chosen.length < msg.count; b++) {
          const bit = 1 << b;
          if ((msg.available & bit) !== 0) chosen.push(bit);
        }
        return { type: OcgResponseType.ANNOUNCE_ATTRIB, attributes: chosen };
      }

      case OcgMessageType.ANNOUNCE_NUMBER: {
        return { type: OcgResponseType.ANNOUNCE_NUMBER, value: 0 };
      }

      case OcgMessageType.ANNOUNCE_CARD: {
        let pickedCode = 89631139;
        const app = getApp();
        if (app && app.state && app.state.allCards) {
          for (const c of app.state.allCards.values()) {
            const od = readOcgCardData(c.id);
            if (ocgMod.cardMatchesOpcode(od, msg.opcodes || [])) {
              pickedCode = c.id;
              break;
            }
          }
        }
        return { type: OcgResponseType.ANNOUNCE_CARD, card: pickedCode };
      }

      default:
        return null;
    }
  }

  // ================= 玩家互動訊息處理器 (Human UI Prompts) =================
  function isSelectEntryTriggerEffect(s) {
    if (!s) return false;
    const code = Number(s.code || 0);
    const d = typeof s.description === 'bigint' ? s.description : BigInt(s.description || 0);
    if (d >= 1048576n) {
      const descCode = Number(d >> 20n) || code;
      const idx = Number(d & 0xfffffn);
      const cardMap = luaDescCache.get(descCode);
      if (cardMap && cardMap.has(idx) && cardMap.get(idx).isTrigger) {
        return true;
      }
    }
    const info = luaCardTriggerInfo.get(code);
    if (info && info.hasTrigger && !info.hasQuick) return true;
    if (d < 1048576n && info && info.hasTrigger) return true;
    return false;
  }

  function resolveTriggerSubDesc(code, rawDescBig, location = 0) {
    const raw = decodeDescriptionBigInt(rawDescBig, code);
    if (raw && !raw.includes('%ls') && !raw.includes('%d')) {
      return raw;
    }
    const { OcgLocation } = ocgMod;
    const meta = getCardMeta(code);
    if (meta) {
      const txt = isTw() ? meta.zh_tw.desc : meta.zh_cn.desc;
      if (txt) {
        const lines = txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        let locMatch = null;
        if (location === OcgLocation.MZONE) {
          locMatch = lines.find(l => /(召喚|召唤|特殊召喚|特殊召唤|反轉|反转)/.test(l) && /(發動|发动)/.test(l) && !/(把這張卡抽到|把这张卡抽到)/.test(l));
        } else if (location === OcgLocation.HAND) {
          locMatch = lines.find(l => /(抽到|手牌|手卡)/.test(l) && /(發動|发动)/.test(l));
        } else if (location === OcgLocation.GRAVE) {
          locMatch = lines.find(l => /墓地/.test(l) && /(發動|发动)/.test(l));
        } else if (location === OcgLocation.REMOVED) {
          locMatch = lines.find(l => /除外/.test(l) && /(發動|发动)/.test(l));
        }
        if (locMatch) return locMatch;
        const trigLine = lines.find(l => /[時場合].*(發動|发动)/.test(l)) || lines[0] || '';
        if (trigLine) return trigLine;
      }
    }
    return t('滿足誘發條件，可選擇是否發動此誘發效果。', '满足诱发条件，可选择是否发动此诱发效果。');
  }

  function describeFreeChainTiming(combinedTiming, hasTrigger = false) {
    if (!ocgMod) return t('目前處於可發動陷阱／二速效果的時點！', '目前处于可发动陷阱／二速效果的时点！');
    const { OcgHintTiming } = ocgMod;
    if (hasTrigger && combinedTiming === 0) return t('滿足誘發條件（可發動誘發效果／自排同時誘發連鎖）！', '满足诱发条件（可发动诱发效果／自排同时诱发连锁）！');
    if (combinedTiming & (OcgHintTiming.DRAW | OcgHintTiming.TOHAND)) {
      return hasTrigger
        ? t('抽牌／加入手牌誘發時點！', '抽卡／加入手卡诱发时点！')
        : t('抽牌／卡片加入手牌後時點！', '抽卡／卡片加入手卡后时点！');
    }
    if (combinedTiming & OcgHintTiming.ATTACK) return t('怪獸宣言攻擊時！', '怪兽宣言攻击时！');
    if (combinedTiming & (OcgHintTiming.DAMAGE_STEP | OcgHintTiming.DAMAGE_CAL)) return t('戰鬥傷害步驟時點！', '战斗伤害步骤时点！');
    if (combinedTiming & OcgHintTiming.SPSUMMON) return t('怪獸特殊召喚成功時！', '怪兽特殊召唤成功时！');
    if (combinedTiming & OcgHintTiming.SUMMON) return t('怪獸通常召喚成功時！', '怪兽通常召唤成功时！');
    if (combinedTiming & OcgHintTiming.FLIPSUMMON) return t('怪獸反轉召喚成功時！', '怪兽反转召唤成功时！');
    if (combinedTiming & OcgHintTiming.TOGRAVE) return t('卡片送去墓地時點！', '卡片送去墓地时点！');
    if (combinedTiming & OcgHintTiming.REMOVE) return t('卡片除外時點！', '卡片除外时点！');
    if (combinedTiming & OcgHintTiming.DESTROY) return t('卡片被破壞時點！', '卡片被破坏时点！');
    if (combinedTiming & OcgHintTiming.MAIN_END) return t('主要階段結束前！', '主要阶段结束前！');
    if (combinedTiming & OcgHintTiming.BATTLE_START) return t('進入戰鬥階段時！', '进入战斗阶段时！');
    if (combinedTiming & OcgHintTiming.BATTLE_END) return t('戰鬥階段結束前！', '战斗阶段结束前！');
    if (combinedTiming & OcgHintTiming.END_PHASE) return t('結束階段時點！', '结束阶段时点！');
    if (combinedTiming & OcgHintTiming.STANDBY_PHASE) return t('準備階段時點！', '准备阶段时点！');
    if (combinedTiming & OcgHintTiming.CHAIN_END) return t('連鎖效果處理完畢後！', '连锁效果处理完毕后！');
    if (combinedTiming & (OcgHintTiming.MSET | OcgHintTiming.SSET)) return t('卡片覆蓋成功後！', '卡片盖放成功后！');
    if (combinedTiming === 0) return t('誘發效果／事件時點確認！', '诱发效果／事件时点确认！');
    return t('目前處於可發動陷阱／二速效果的時點！', '目前处于可发动陷阱／二速效果的时点！');
  }

  function shouldPromptHumanChain(msg, targetTeam = (duelState ? duelState.humanP : 0)) {
    if (!msg.selects || msg.selects.length === 0) return false;
    if (msg.forced) return true;
    const mode = (roomHostCtx && roomHostCtx.teamChainToggles)
      ? (roomHostCtx.teamChainToggles[targetTeam] || 'AUTO')
      : duelState.chainToggle;
    const hasTriggerEntry = msg.selects.some(s => isSelectEntryTriggerEffect(s));
    // 即使在 OFF 模式下，若玩家有「自身誘發效果」(非二速自由連鎖) 仍應詢問，除非玩家明確不想連鎖；在 AUTO/ON 下誘發效果 100% 必跳出！
    if (mode === 'OFF') return false;
    if (mode === 'ON') return true;

    const { OcgHintTiming, OcgPhase, OcgLocation, OcgPosition } = ocgMod;
    const combinedTiming = (Number(msg.hint_timing || 0) | Number(msg.hint_timing_other || 0)) >>> 0;
    const oppTeam = 1 - Number(targetTeam);
    // 檢查可發動清單中是否包含我方魔陷區覆蓋的陷阱卡或速攻魔法！
    const hasSetSpellTrap = msg.selects.some(
      s => s.location === OcgLocation.SZONE && (Number(s.position || 0) & OcgPosition.FACEDOWN) !== 0
    );

    // 1. 目前正在構成連鎖堆疊中：
    //    - 只要最新一環是對手發動/連鎖，或本串連鎖中有對手參與，一律跳出詢問玩家要不要接連鎖！
    //    - 若包含同時誘發效果 (SEGOC CL2+) 或特定連鎖誘發 (spe_count > 0)，必須跳出讓玩家自排連鎖！
    //    - 若我方場上有可連鎖發動的蓋牌陷阱／蓋牌速攻，也跳出詢問方便玩家自排組合技！
    if (duelState.chainStack.length > 0 || duelState.lastChainingInfo) {
      const top = duelState.chainStack[duelState.chainStack.length - 1];
      if (top && top.ocgTriggerController === oppTeam) return true;
      if (duelState.lastChainingInfo && Number(duelState.lastChainingInfo.ocgController) === oppTeam) return true;
      if (duelState.chainStack.some(l => l.ocgTriggerController === oppTeam)) return true;
      if (hasTriggerEntry) return true;
      if (hasSetSpellTrap) return true;
      return false;
    }

    // 2. 任何回合（包含我方抽牌階段、主要階段、戰鬥階段、對方回合）：
    //    只要包含「誘發效果」(如抽到時特召、召喚/特召成功誘發、送墓/除外誘發、同時誘發 SEGOC) 或特定事件匹配 (spe_count > 0)，100% 立即跳出！
    if (hasTriggerEntry || msg.spe_count > 0 || combinedTiming === 0) {
      return true;
    }

    // 3. 自由連鎖 / 事件處理後時點：若在對手的回合
    //    注意 ygopro-core 中非回合玩家的對手階段/召喚/攻擊時點存放在 hint_timing_other，必須合併位元判斷！
    const isOppTurn = Number(duelState.rawTurnOcgPlayer ?? 0) !== Number(targetTeam);
    if (isOppTurn) {
      if (hasSetSpellTrap && combinedTiming !== OcgHintTiming.DRAW_PHASE) return true;
      const oppTurnMask =
        OcgHintTiming.STANDBY_PHASE |
        OcgHintTiming.MAIN_END |
        OcgHintTiming.BATTLE_START |
        OcgHintTiming.BATTLE_PHASE |
        OcgHintTiming.BATTLE_STEP_END |
        OcgHintTiming.BATTLE_END |
        OcgHintTiming.END_PHASE |
        OcgHintTiming.SUMMON |
        OcgHintTiming.SPSUMMON |
        OcgHintTiming.FLIPSUMMON |
        OcgHintTiming.MSET |
        OcgHintTiming.SSET |
        OcgHintTiming.POS_CHANGE |
        OcgHintTiming.ATTACK |
        OcgHintTiming.DAMAGE_STEP |
        OcgHintTiming.DAMAGE_CAL |
        OcgHintTiming.CHAIN_END |
        OcgHintTiming.DESTROY |
        OcgHintTiming.REMOVE |
        OcgHintTiming.TOHAND |
        OcgHintTiming.TODECK |
        OcgHintTiming.TOGRAVE;
      return (combinedTiming & oppTurnMask) !== 0;
    }

    // 4. 在玩家自己的回合：
    //    - 若場上有滿足時點的蓋牌陷阱／速攻，於召喚、特召、連鎖結束、戰階、主要結束或回合結束時詢問！
    if (hasSetSpellTrap) {
      const selfTrapMask =
        OcgHintTiming.SUMMON |
        OcgHintTiming.SPSUMMON |
        OcgHintTiming.FLIPSUMMON |
        OcgHintTiming.CHAIN_END |
        OcgHintTiming.MAIN_END |
        OcgHintTiming.BATTLE_START |
        OcgHintTiming.ATTACK |
        OcgHintTiming.DAMAGE_STEP |
        OcgHintTiming.BATTLE_END |
        OcgHintTiming.END_PHASE;
      if ((combinedTiming & selfTrapMask) !== 0) return true;
    }

    //    - 手牌/場上怪獸二速效果：主要階段可直接在盤面自由點擊；於戰鬥階段與結束階段自動詢問
    if (
      duelState.rawPhase === OcgPhase.BATTLE_START ||
      duelState.rawPhase === OcgPhase.BATTLE_STEP ||
      duelState.rawPhase === OcgPhase.DAMAGE ||
      duelState.rawPhase === OcgPhase.BATTLE ||
      duelState.rawPhase === OcgPhase.END
    ) {
      return (combinedTiming & (OcgHintTiming.ATTACK | OcgHintTiming.END_PHASE)) !== 0;
    }
    return false;
  }

  async function computeHumanResponse(sessionId, msg, targetTeam = duelState.humanP) {
    const { OcgMessageType, OcgResponseType, OcgPosition, SelectIdleCMDAction, SelectBattleCMDAction } = ocgMod;
    const isLocalHostPlayer = !roomHostCtx || (
      roomHostCtx.teamClientIds &&
      roomHostCtx.teamClientIds[targetTeam] === roomHostCtx.localClientId &&
      !duelState.isSpectator
    );

    switch (msg.type) {
      case OcgMessageType.SELECT_IDLECMD: {
        duelState.spotlight = null;
        duelState.bannerMsg = formatCurrentPhaseBanner();
        const pMap = buildPlayableMapFromIdleCmd(msg);
        const phaseResponses = {
          BP: { type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_BP, index: 0 },
          EP: { type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_EP, index: 0 }
        };
        if (isLocalHostPlayer) {
          duelState.openIdleCmd = msg;
          duelState.openBattleCmd = null;
          duelState.playableMap = pMap;
          duelState.phaseResponses = phaseResponses;
          const resp = await waitForPlayerDecision(sessionId, { kind: 'board_idle' }, targetTeam);
          duelState.openIdleCmd = null;
          duelState.playableMap = new Map();
          duelState.phaseResponses = null;
          return resp;
        }
        duelState.openIdleCmd = null;
        duelState.openBattleCmd = null;
        duelState.playableMap = new Map();
        return await waitForPlayerDecision(sessionId, {
          kind: 'board_idle',
          openIdleCmd: { to_bp: Boolean(msg.to_bp), to_ep: Boolean(msg.to_ep) },
          playableEntries: [...pMap.entries()],
          phaseResponses
        }, targetTeam);
      }

      case OcgMessageType.SELECT_BATTLECMD: {
        duelState.spotlight = null;
        duelState.bannerMsg = formatCurrentPhaseBanner();
        const pMap = buildPlayableMapFromBattleCmd(msg);
        const phaseResponses = {
          MP2: { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_M2, index: 0 },
          EP: { type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_EP, index: 0 }
        };
        if (isLocalHostPlayer) {
          duelState.openBattleCmd = msg;
          duelState.openIdleCmd = null;
          duelState.playableMap = pMap;
          duelState.phaseResponses = phaseResponses;
          const resp = await waitForPlayerDecision(sessionId, { kind: 'board_battle' }, targetTeam);
          duelState.openBattleCmd = null;
          duelState.playableMap = new Map();
          duelState.phaseResponses = null;
          return resp;
        }
        duelState.openIdleCmd = null;
        duelState.openBattleCmd = null;
        duelState.playableMap = new Map();
        return await waitForPlayerDecision(sessionId, {
          kind: 'board_battle',
          openBattleCmd: { to_m2: Boolean(msg.to_m2), to_ep: Boolean(msg.to_ep) },
          playableEntries: [...pMap.entries()],
          phaseResponses
        }, targetTeam);
      }

      case OcgMessageType.SELECT_CHAIN: {
        if (!shouldPromptHumanChain(msg, targetTeam)) {
          return { type: OcgResponseType.SELECT_CHAIN, index: null };
        }
        // 拉長連鎖視窗跳出前的盤面停留時間，讓玩家先看清楚剛發生的動作或對手出的牌再彈出詢問！
        await sleep(sessionId, Math.min(720, Math.round(eventBeatMs * 0.58)));
        const combinedTiming = (Number(msg.hint_timing || 0) | Number(msg.hint_timing_other || 0)) >>> 0;
        const pickedIndex = await waitForPlayerDecision(sessionId, {
          kind: 'chain_prompt',
          forced: msg.forced,
          speCount: Number(msg.spe_count || 0),
          selects: msg.selects,
          combinedTiming
        }, targetTeam);
        return { type: OcgResponseType.SELECT_CHAIN, index: pickedIndex };
      }

      case OcgMessageType.SELECT_EFFECTYN: {
        const cardName = getCardNameByCode(msg.code);
        const desc = resolveTriggerSubDesc(msg.code, msg.description, msg.location);
        const ci = decodeClauseInfoFromDesc(msg.description, msg.code);
        const zoneStr = withPerspective(targetTeam, () => formatZoneShort(msg.controller, msg.location, msg.sequence));
        const yes = await waitForPlayerDecision(sessionId, {
          kind: 'confirm_yes_no',
          code: msg.code,
          optLabel: ci.optLabel || '',
          optCss: ci.optCss || '',
          headTitle: t('誘發 / 選發效果確認', '诱发 / 选发效果确认'),
          title: `${t('是否發動', '是否发动')}【${zoneStr}】「${cardName}」${ci.sym ? ` ${ci.sym}` : ''}${t('的效果？', '的效果？')}`,
          subDesc: desc
        }, targetTeam);
        return { type: OcgResponseType.SELECT_EFFECTYN, yes: Boolean(yes) };
      }

      case OcgMessageType.SELECT_YESNO: {
        const desc = decodeDescriptionBigInt(msg.description);
        const yes = await waitForPlayerDecision(sessionId, {
          kind: 'confirm_yes_no',
          code: (msg.description >= 1048576n) ? Number(msg.description >> 20n) : 0,
          headTitle: t('效果適用確認', '效果适用确认'),
          title: desc || t('是否適用此效果？', '是否适用此效果？'),
          subDesc: ''
        }, targetTeam);
        return { type: OcgResponseType.SELECT_YESNO, yes: Boolean(yes) };
      }

      case OcgMessageType.SELECT_OPTION: {
        let sourceCode = 0;
        const options = (msg.options || []).map((optBig, idx) => {
          const d = typeof optBig === 'bigint' ? optBig : BigInt(optBig || 0);
          if (!sourceCode && d >= 1048576n) sourceCode = Number(d >> 20n);
          return {
            idx,
            label: decodeDescriptionBigInt(d) || `${t('選項', '选项')} ${idx + 1}`
          };
        });
        const chosenIdx = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          code: sourceCode,
          options
        }, targetTeam);
        return { type: OcgResponseType.SELECT_OPTION, index: Number(chosenIdx) };
      }

      case OcgMessageType.SELECT_POSITION: {
        const p = msg.positions;
        const choices = [];
        if (p & OcgPosition.FACEUP_ATTACK) choices.push({ pos: OcgPosition.FACEUP_ATTACK, label: t('表側攻擊表示', '表侧攻击表示'), horiz: false, facedown: false });
        if (p & OcgPosition.FACEUP_DEFENSE) choices.push({ pos: OcgPosition.FACEUP_DEFENSE, label: t('表側守備表示', '表侧守备表示'), horiz: true, facedown: false });
        if (p & OcgPosition.FACEDOWN_DEFENSE) choices.push({ pos: OcgPosition.FACEDOWN_DEFENSE, label: t('裡側守備表示', '里侧守备表示'), horiz: true, facedown: true });
        if (p & OcgPosition.FACEDOWN_ATTACK) choices.push({ pos: OcgPosition.FACEDOWN_ATTACK, label: t('裡側攻擊表示', '里侧攻击表示'), horiz: false, facedown: true });

        if (choices.length === 1) {
          return { type: OcgResponseType.SELECT_POSITION, position: choices[0].pos };
        }
        const pos = await waitForPlayerDecision(sessionId, {
          kind: 'pick_pos',
          code: msg.code,
          cardName: getCardNameByCode(msg.code),
          choices
        }, targetTeam);
        return { type: OcgResponseType.SELECT_POSITION, position: Number(pos) };
      }

      case OcgMessageType.SELECT_PLACE:
      case OcgMessageType.SELECT_DISFIELD: {
        const places = withPerspective(targetTeam, () => decodeSelectablePlaces(msg));
        const need = Math.max(1, Number(msg.count || 1));
        if (places.length <= need) {
          return {
            type: msg.type === OcgMessageType.SELECT_DISFIELD ? OcgResponseType.SELECT_DISFIELD : OcgResponseType.SELECT_PLACE,
            places: places.map(x => x.ocgPlace)
          };
        }
        const rawHint = duelState.lastSelectHintByPlayer[msg.player] || 0n;
        const hintNum = Number(rawHint);
        let title = '';
        if (hintNum > 10000 && getCardMeta(hintNum)) {
          title = `${t('請選擇「', '请选择「')}${getCardNameByCode(hintNum)}${t('」要放置的格子', '」要放置的格子')}`;
        } else {
          title = getHintSelectTitle(
            hintNum,
            msg.type === OcgMessageType.SELECT_DISFIELD ? '請選擇要指定的區域' : '請選擇要放置卡片的區域',
            msg.type === OcgMessageType.SELECT_DISFIELD ? '请选择要指定的区域' : '请选择要放置卡片的区域'
          );
        }

        const pickedPlaces = await waitForPlayerDecision(sessionId, {
          kind: 'pick_slot',
          title,
          count: need,
          places
        }, targetTeam);
        return {
          type: msg.type === OcgMessageType.SELECT_DISFIELD ? OcgResponseType.SELECT_DISFIELD : OcgResponseType.SELECT_PLACE,
          places: pickedPlaces
        };
      }

      case OcgMessageType.SELECT_CARD: {
        const rawHint = duelState.lastSelectHintByPlayer[msg.player] || 0n;
        const baseTitle = getHintSelectTitle(Number(rawHint), '請選擇卡片', '请选择卡片');
        const rangeTxt = msg.min === msg.max ? `${msg.min}` : `${msg.min} ~ ${msg.max}`;
        const pickedIndicies = await waitForPlayerDecision(sessionId, {
          kind: 'pick_cards',
          title: `${baseTitle} (${t('需選', '需选')} ${rangeTxt} ${t('張', '张')})`,
          min: msg.min,
          max: msg.max,
          canCancel: msg.can_cancel,
          selects: msg.selects
        }, targetTeam);
        return { type: OcgResponseType.SELECT_CARD, indicies: pickedIndicies };
      }

      case OcgMessageType.SELECT_UNSELECT_CARD: {
        const rawHint = duelState.lastSelectHintByPlayer[msg.player] || 0n;
        const baseTitle = getHintSelectTitle(Number(rawHint), '請選擇素材或對象卡片', '请选择素材或对象卡片');
        const curSel = (msg.unselect_cards || []).length;
        const progressTxt = msg.max > 1 && msg.max >= curSel ? `${curSel} / ${msg.max}` : `${curSel}`;
        const pickedIndex = await waitForPlayerDecision(sessionId, {
          kind: 'pick_unselect_cards',
          title: `${baseTitle} (${t('已選', '已选')} ${progressTxt})`,
          min: msg.min,
          max: msg.max,
          canFinish: msg.can_finish,
          canCancel: msg.can_cancel,
          selectCards: msg.select_cards || [],
          unselectCards: msg.unselect_cards || []
        }, targetTeam);
        return { type: OcgResponseType.SELECT_UNSELECT_CARD, index: pickedIndex };
      }

      case OcgMessageType.SELECT_TRIBUTE: {
        const baseTitle = getHintSelectTitle(531, '請選擇要解放的怪獸', '请选择要解放的怪兽');
        const pickedIndicies = await waitForPlayerDecision(sessionId, {
          kind: 'pick_tribute',
          title: baseTitle,
          min: msg.min,
          max: msg.max,
          canCancel: msg.can_cancel,
          selects: msg.selects
        }, targetTeam);
        return { type: OcgResponseType.SELECT_TRIBUTE, indicies: pickedIndicies };
      }

      case OcgMessageType.SELECT_SUM: {
        const baseTitle = getHintSelectTitle(Number(duelState.lastSelectHintByPlayer[msg.player] || 512n), '請選擇等級合計符合條件的素材', '请选择等级合计符合条件的素材');
        const pickedIndicies = await waitForPlayerDecision(sessionId, {
          kind: 'pick_sum',
          title: `${baseTitle} (${t('目標等級合計', '目标等级合计')}：${msg.amount})`,
          msg,
          autoSolvedIndicies: solveSelectSumIndicies(msg)
        }, targetTeam);
        return { type: OcgResponseType.SELECT_SUM, indicies: pickedIndicies };
      }

      case OcgMessageType.SELECT_COUNTER: {
        let rem = Number(msg.count || 0);
        const counters = (msg.cards || []).map(c => {
          const take = Math.min(rem, Number(c.count || 0));
          rem -= take;
          return take;
        });
        return { type: OcgResponseType.SELECT_COUNTER, counters };
      }

      case OcgMessageType.SORT_CARD:
      case OcgMessageType.SORT_CHAIN: {
        return { type: OcgResponseType.SORT_CARD, order: null };
      }

      case OcgMessageType.ANNOUNCE_NUMBER: {
        const options = (msg.options || []).map((v, idx) => ({ idx, label: String(v) }));
        const chosenIdx = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          headTitle: t('請宣言數字', '请宣言数字'),
          options
        }, targetTeam);
        return { type: OcgResponseType.ANNOUNCE_NUMBER, value: Number(chosenIdx) };
      }

      case OcgMessageType.ANNOUNCE_ATTRIB: {
        const attrLabels = [
          [1, t('地屬性', '地属性')],
          [2, t('水屬性', '水属性')],
          [4, t('炎屬性', '炎属性')],
          [8, t('風屬性', '风属性')],
          [16, t('光屬性', '光属性')],
          [32, t('暗屬性', '暗属性')],
          [64, t('神屬性', '神属性')]
        ].filter(([bit]) => (msg.available & bit) !== 0);
        const chosenIdx = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          headTitle: t('請宣言屬性', '请宣言属性'),
          options: attrLabels.map((x, idx) => ({ idx, label: x[1], bit: x[0] }))
        }, targetTeam);
        return { type: OcgResponseType.ANNOUNCE_ATTRIB, attributes: [attrLabels[chosenIdx][0]] };
      }

      case OcgMessageType.ANNOUNCE_RACE: {
        const app = getApp();
        const avail = BigInt(msg.available || 0n);
        const opts = [];
        for (let b = 0n; b < 32n; b++) {
          const bit = 1n << b;
          if ((avail & bit) !== 0n) {
            const rName = (app && app.getRaceName && app.getRaceName(Number(bit), isTw() ? 'zh_tw' : 'zh_cn')) || `Race ${bit}`;
            opts.push({ idx: opts.length, label: rName, bit });
          }
        }
        const chosenIdx = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          headTitle: t('請宣言種族', '请宣言种族'),
          options: opts
        }, targetTeam);
        return { type: OcgResponseType.ANNOUNCE_RACE, races: [opts[chosenIdx].bit] };
      }

      case OcgMessageType.ANNOUNCE_CARD: {
        const pickedCode = await waitForPlayerDecision(sessionId, {
          kind: 'announce_card',
          opcodes: msg.opcodes || []
        }, targetTeam);
        return { type: OcgResponseType.ANNOUNCE_CARD, card: Number(pickedCode) };
      }

      case OcgMessageType.ROCK_PAPER_SCISSORS: {
        const chosen = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          headTitle: t('猜拳決定先後攻', '猜拳决定先后攻'),
          options: [
            { idx: 1, label: t('剪刀', '剪刀') },
            { idx: 2, label: t('石頭', '石头') },
            { idx: 3, label: t('布', '布') }
          ]
        }, targetTeam);
        return { type: OcgResponseType.ROCK_PAPER_SCISSORS, value: Number(chosen) };
      }

      default:
        return null;
    }
  }

  // ================= WASM 決鬥主迴圈 =================
  const WAITING_MESSAGE_TYPES = new Set([
    10, // SELECT_BATTLECMD
    11, // SELECT_IDLECMD
    12, // SELECT_EFFECTYN
    13, // SELECT_YESNO
    14, // SELECT_OPTION
    15, // SELECT_CARD
    16, // SELECT_CHAIN
    18, // SELECT_PLACE
    19, // SELECT_POSITION
    20, // SELECT_TRIBUTE
    21, // SORT_CHAIN
    22, // SELECT_COUNTER
    23, // SELECT_SUM
    24, // SELECT_DISFIELD
    25, // SORT_CARD
    26, // SELECT_UNSELECT_CARD
    132, // ROCK_PAPER_SCISSORS
    140, // ANNOUNCE_RACE
    141, // ANNOUNCE_ATTRIB
    142, // ANNOUNCE_CARD
    143 // ANNOUNCE_NUMBER
  ]);

  async function runOcgDuelLoop(sessionId) {
    const { OcgProcessResult, OcgMessageType } = ocgMod;
    let safetySteps = 0;

    while (duelState.winner === null && safetySteps < 20000) {
      assertSession(sessionId);
      safetySteps += 1;

      const status = await ocgCore.duelProcess(activeDuelHandle);
      const messages = ocgCore.duelGetMessage(activeDuelHandle);

      let waitingMsg = null;
      const rawBeats = [];
      let clearSpotlightAfter = false;
      for (const m of messages) {
        if (m.type === OcgMessageType.RETRY) {
          console.warn('[ocgcore.wasm] Received MSG_RETRY! Aborting current response cycle.');
          toast(t('規則引擎收到不合法回應 (RETRY)，請重新選擇', '规则引擎收到不合法回应 (RETRY)，请重新选择'));
          break;
        }
        const beatInfo = handleEventMessage(m);
        if (beatInfo) {
          if (beatInfo.clearSpotlightAfter) clearSpotlightAfter = true;
          if (beatInfo.beatMs > 0) {
            rawBeats.push(beatInfo);
          }
        }
        if (WAITING_MESSAGE_TYPES.has(m.type)) {
          waitingMsg = m;
        }
      }

      // 合併同批次連續相同類型的大量移動（例如強貪壺一次裡側除外 10 張），同時完整保留多段不同步驟（例如連結蘋果：公開→額外除外→捨棄→抽牌）！
      const beats = [];
      for (const b of rawBeats) {
        const prev = beats[beats.length - 1];
        if (b.coalesceKey && prev && prev.coalesceKey === b.coalesceKey && prev.spotlight && b.spotlight) {
          prev._groupCount = (prev._groupCount || 1) + 1;
          if (b.cardName && prev._groupNames && prev._groupNames.length < 3) {
            prev._groupNames.push(b.cardName);
          }
          const cnt = prev._groupCount;
          if (prev._groupNames && prev._groupNames.length > 0) {
            const joined = prev._groupNames.map(n => `「${n}」`).join('、');
            const more = cnt > prev._groupNames.length ? t(` 等 ${cnt} 張`, ` 等 ${cnt} 张`) : ` (${cnt})`;
            prev.spotlight = {
              ...prev.spotlight,
              title: `${prev.spotlight.badge}：${joined}${more}`
            };
          } else {
            prev.spotlight = {
              ...prev.spotlight,
              title: `${prev.spotlight.badge} × ${cnt}`
            };
          }
        } else {
          beats.push({
            ...b,
            _groupCount: 1,
            _groupNames: b.cardName ? [b.cardName] : []
          });
        }
      }

      syncBoardFromCore();

      if (beats.length > 0 && duelState.winner === null) {
        const scale = beats.length >= 4 ? 0.72 : (beats.length === 3 ? 0.78 : (beats.length === 2 ? 0.86 : 1));
        for (const b of beats) {
          assertSession(sessionId);
          if (b.spotlight) duelState.spotlight = b.spotlight;
          if (b.vfx) duelState.vfxEvent = b.vfx;
          broadcastRoomSnapshots();
          renderAll();
          await sleep(sessionId, Math.max(45, Math.round(b.beatMs * scale)));
        }
        if (clearSpotlightAfter) {
          duelState.spotlight = null;
          broadcastRoomSnapshots();
          renderAll();
        }
      } else {
        if (clearSpotlightAfter) duelState.spotlight = null;
        broadcastRoomSnapshots();
        renderAll();
      }

      if (duelState.winner !== null || status === OcgProcessResult.END) {
        if (roomHostCtx) roomHostCtx.waitingOnTeam = null;
        broadcastRoomSnapshots();
        renderAll();
        break;
      }

      if (waitingMsg) {
        assertSession(sessionId);
        let response = null;
        if (duelState.isRoomMode) {
          response = await computeHumanResponse(sessionId, waitingMsg, waitingMsg.player);
        } else if (waitingMsg.player === duelState.humanP) {
          response = await computeHumanResponse(sessionId, waitingMsg, duelState.humanP);
        } else {
          response = await computeAiResponse(sessionId, waitingMsg);
        }

        assertSession(sessionId);
        if (!response) {
          console.warn('No response generated for waiting message:', waitingMsg);
          break;
        }
        ocgCore.duelSetResponse(activeDuelHandle, response);
      } else if (status === OcgProcessResult.WAITING) {
        console.warn('ocgcore WAITING without parsed waiting message:', messages);
        break;
      }
    }
  }

  // ================= 啟動、關閉與新局建立 =================
  function createInitialDuelState(deckName, humanP = 0) {
    return {
      isRoomMode: false,
      isSpectator: false,
      roomCode: '',
      deckName: deckName || t('當前牌組', '当前卡组'),
      playerNames: null,
      playerDeckNames: null,
      playerCoverIds: null,
      humanP,
      aiP: 1 - humanP,
      rawTurnOcgPlayer: 0,
      turnCountRaw: 0,
      turnNumber: 1,
      turnPlayer: humanP === 0 ? 0 : 1,
      phase: 'DP',
      rawPhase: 1,
      winner: null,
      winReason: '',
      bannerMsg: '',
      waitingBannerMsg: '',
      chainToggle: 'AUTO',
      chainStack: [],
      resolvingChainNo: 0,
      lastChainingInfo: null,
      spotlight: null,
      vfxEvent: null,
      turnCutInShownCodes: [],
      stats: { maxSingleDamage: 0, maxChainLength: 0, summonCount: 0 },
      setTurnByLocKey: new Map(),
      lingeringCardCodes: [],
      turnUsedHoptKeys: [],
      duelUsedDoptKeys: [],
      lastSelectHintByPlayer: { 0: 0n, 1: 0n },
      normalSummonUsedThisTurn: [false, false],
      activeAttack: null,
      openIdleCmd: null,
      openBattleCmd: null,
      playableMap: new Map(),
      phaseResponses: null,
      aiPhaseActionCount: 0,
      aiUsedActKeys: new Map(),
      cards: {},
      locToInstId: new Map(),
      emz: [null, null],
      players: [0, 1].map(() => ({
        lp: 8000,
        deckCount: 0,
        extraFaceUpCount: 0,
        zones: {
          hand: [],
          mmz: [null, null, null, null, null],
          stz: [null, null, null, null, null],
          field: null,
          gy: [],
          banished: [],
          extra: [],
          deck: []
        }
      })),
      logs: []
    };
  }

  function destroyActiveWasmDuel() {
    resetDuelVfxRuntime();
    if (ocgCore && activeDuelHandle) {
      try {
        ocgCore.destroyDuel(activeDuelHandle);
      } catch (e) {}
    }
    activeDuelHandle = null;
  }

  function openDuelMode(opts = {}) {
    const app = getApp();
    const psct = getPsct();
    if (!app) return;

    roomHostCtx = null;
    remoteGuestBridge = null;
    pendingRemotePrompt = null;
    resetSurrenderArm();

    const deck = opts.customDeck || app.state.deck;
    const mainCount = (deck.main || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const extraCount = (deck.extra || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const sideCount = (deck.side || []).reduce((a, b) => a + Number(b.count || 0), 0);

    if (mainCount === 0) {
      toast(t('目前主牌組為空，請先加入卡片後再開始對戰', '当前主卡组为空，请先加入卡片后再开始对战'));
      return;
    }
    if (mainCount < 5) {
      toast(t('主牌組至少需要 5 張卡片才能抽取起始手牌', '主卡组至少需要 5 张卡片才能抽取起始手牌'));
      return;
    }

    const overItems = [];
    if (mainCount > 60) overItems.push({ label: t('主牌組 (Main Deck)', '主卡组 (Main Deck)'), count: mainCount, limit: 60 });
    if (extraCount > 15) overItems.push({ label: t('額外牌組 (Extra Deck)', '额外卡组 (Extra Deck)'), count: extraCount, limit: 15 });
    if (sideCount > 15) overItems.push({ label: t('副牌組 (Side Deck)', '副卡组 (Side Deck)'), count: sideCount, limit: 15 });
    if (overItems.length > 0 && psct && psct.showDeckLimitAlertModal) {
      psct.showDeckLimitAlertModal(overItems);
      return;
    }

    if (typeof app.closeDeckDrawer === 'function') app.closeDeckDrawer();
    if (window.ygoSimulator && typeof window.ygoSimulator.close === 'function') {
      window.ygoSimulator.close();
    }

    const root = document.getElementById('mdDuelRoot');
    if (!root) return;
    isOpen = true;
    root.classList.add('active');
    root.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    ensureDuelShellMounted();

    // 若使用者以 file:// 直接雙擊開啟 HTML，瀏覽器安全原則會封鎖 ES Module 與 .wasm，顯示一鍵啟動引導視窗！
    if (window.location.protocol === 'file:') {
      duelState = createInitialDuelState(deck.name, 0);
      currentPrompt = { kind: 'file_protocol_guide' };
      renderAll();
      return;
    }

    beginFreshDuel(opts.forceFirstSide, deck);
  }

  function closeDuelMode() {
    duelSessionId += 1;
    resetSurrenderArm();
    if (pendingUiResolver) {
      pendingUiResolver.reject(new DuelAbortedError());
      pendingUiResolver = null;
    }
    if (pendingRemotePrompt) {
      pendingRemotePrompt.reject(new DuelAbortedError());
      pendingRemotePrompt = null;
    }
    roomHostCtx = null;
    remoteGuestBridge = null;
    destroyActiveWasmDuel();
    currentPrompt = null;
    promptFieldPeekMode = false;
    floatingMenuInstId = null;
    centerPhaseMenuOpen = false;
    mobileSidebarOpen = false;
    zoneViewer = null;
    lastInspectedCode = 0;
    const sbClose = document.getElementById('mddSidebar');
    const bdClose = document.getElementById('mddSideBackdrop');
    const pmClose = document.getElementById('mddPhaseModal');
    if (sbClose) sbClose.classList.remove('mobile-open');
    if (bdClose) bdClose.classList.remove('active');
    if (pmClose) { pmClose.classList.remove('active'); pmClose.innerHTML = ''; }
    isOpen = false;
    guestLoadingSessionActive = false;
    resetDuelVfxRuntime();
    const root = document.getElementById('mdDuelRoot');
    if (root) {
      root.classList.remove('active');
      root.setAttribute('aria-hidden', 'true');
    }
    document.body.style.overflow = '';
  }

  function randomSeed64() {
    const hi = BigInt(Math.floor(Math.random() * 0x7fffffff) + 1);
    const lo = BigInt(Math.floor(Math.random() * 0xffffffff) + 1);
    return (hi << 32n) | lo;
  }

  function pickDeckAceCardId(deckObj) {
    if (!deckObj) return 0;
    const explicitCover = Number(deckObj.coverCardId || 0);
    if (explicitCover > 0) return explicitCover;
    const app = getApp();
    if (app && typeof app.getDeckCoverCardId === 'function') {
      const appCover = Number(app.getDeckCoverCardId(deckObj) || 0);
      if (appCover > 0) return appCover;
    }
    let bestId = 0;
    let bestScore = -1;
    const scan = (pool, isExtra) => {
      for (const item of (pool || [])) {
        const cid = Number(item.id || 0);
        const meta = getCardMeta(cid);
        if (!meta || !meta.data) continue;
        const atk = Math.max(0, Number(meta.data.atk || 0));
        const score = atk + (isExtra ? 900 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestId = cid;
        }
      }
    };
    scan(deckObj && deckObj.extra, true);
    scan(deckObj && deckObj.main, false);
    return bestId;
  }

  async function beginFreshDuel(forceFirstSide = undefined, explicitDeck = null) {
    duelSessionId += 1;
    const sessionId = duelSessionId;
    if (pendingUiResolver) {
      pendingUiResolver.reject(new DuelAbortedError());
      pendingUiResolver = null;
    }
    destroyActiveWasmDuel();
    currentPrompt = null;
    promptFieldPeekMode = false;
    floatingMenuInstId = null;
    centerPhaseMenuOpen = false;
    mobileSidebarOpen = false;
    zoneViewer = null;
    selectedInstId = null;
    const sbFresh = document.getElementById('mddSidebar');
    const bdFresh = document.getElementById('mddSideBackdrop');
    const pmFresh = document.getElementById('mddPhaseModal');
    if (sbFresh) sbFresh.classList.remove('mobile-open');
    if (bdFresh) bdFresh.classList.remove('active');
    if (pmFresh) { pmFresh.classList.remove('active'); pmFresh.innerHTML = ''; }
    previewCardCode = 0;
    lastInspectedCode = 0;

    const app = getApp();
    const deckObj = explicitDeck || (app && app.state ? app.state.deck : { name: '', main: [], extra: [] });
    const mainTotal = (deckObj.main || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const extraTotal = (deckObj.extra || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const aceCardId = pickDeckAceCardId(deckObj);
    duelState = createInitialDuelState(deckObj.name, 0);
    duelState.playerCoverIds = [aceCardId, aceCardId];

    try {
      // 1. 顯示滿版 Master Duel VS 對戰進場 Loading 頁面 (ygopro-core.wasm + 線上 Lua 腳本)
      const loadStartTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const MIN_VS_LOADING_MS = 560;
      const baseLoadMeta = {
        kind: 'loading_wasm',
        mainTotal,
        extraTotal,
        aceCardId
      };
      currentPrompt = {
        ...baseLoadMeta,
        file: 'ocgcore.wasm',
        pct: 6,
        done: 0,
        total: 0
      };
      renderAll();

      await ensureOcgCoreReady((msgText, pct) => {
        if (sessionId !== duelSessionId || !isOpen) return;
        currentPrompt = { ...baseLoadMeta, file: msgText, pct, done: 0, total: 0 };
        renderPromptModal();
      });
      assertSession(sessionId);

      await preloadDuelScripts(deckObj, (fileName, pct, done, total) => {
        if (sessionId !== duelSessionId || !isOpen) return;
        currentPrompt = { ...baseLoadMeta, file: fileName, pct, done, total };
        renderPromptModal();
      });
      assertSession(sessionId);

      currentPrompt = {
        ...baseLoadMeta,
        file: t('規則核心與牌組 Lua 腳本全數就緒！', '规则核心与卡组 Lua 脚本全数就绪！'),
        pct: 100,
        done: currentPrompt.total || 0,
        total: currentPrompt.total || 0
      };
      renderPromptModal();
      const elapsedMs = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - loadStartTs;
      await sleep(sessionId, Math.max(180, MIN_VS_LOADING_MS - elapsedMs));
      currentPrompt = null;

      // 2. 擲硬幣決定先攻 / 後攻 (0 = 玩家先攻, 1 = 電腦(自己) 先攻)
      let firstSide = forceFirstSide;
      if (firstSide !== 0 && firstSide !== 1) {
        const playerWonCoin = Math.random() < 0.55;
        firstSide = await waitForPlayerDecision(sessionId, {
          kind: 'coin_toss',
          playerWonCoin
        });
      }
      assertSession(sessionId);

      // 在 ygopro-core 中 team 0 固定為第一回合先攻玩家！
      // 因此當玩家先攻時 humanP = 0, aiP = 1；當電腦(自己)先攻時 humanP = 1, aiP = 0！
      const humanP = firstSide === 0 ? 0 : 1;
      duelState = createInitialDuelState(deckObj.name, humanP);

      const { OcgDuelMode, OcgLocation, OcgPosition } = ocgMod;
      const duel = await ocgCore.createDuel({
        flags: OcgDuelMode.MODE_MR5,
        seed: [randomSeed64(), randomSeed64(), randomSeed64(), randomSeed64()],
        team1: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
        team2: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
        cardReader: (code) => readOcgCardData(code),
        scriptReader: ocgHasJspi
          ? async (name) => await fetchLuaScript(name)
          : (name) => luaMemoryCache.get(normalizeScriptName(name)) ?? '',
        errorHandler: (type, text) => {
          console.warn('[ocgcore lua]', type, text);
        }
      });

      if (!duel) {
        throw new Error('ocgcore.createDuel 初始化失敗');
      }
      activeDuelHandle = duel;

      // 載入核心規則常數與展開程序庫
      await ocgCore.loadScript(duel, 'constant.lua', luaMemoryCache.get('constant.lua') || '');
      await ocgCore.loadScript(duel, 'utility.lua', luaMemoryCache.get('utility.lua') || '');

      // 展開主牌組與額外牌組，玩家與電腦(自己) 使用完全相同的鏡像牌組並各自獨立洗牌！
      const expandIds = (pool) => {
        const ids = [];
        for (const item of (pool || [])) {
          const cnt = Number(item.count || 1);
          const cid = Number(item.id);
          for (let i = 0; i < cnt; i++) ids.push(cid);
        }
        return ids;
      };

      const baseMain = expandIds(deckObj.main);
      const baseExtra = expandIds(deckObj.extra);

      for (const team of [0, 1]) {
        const shuffledMain = shuffleArray(baseMain);
        for (const code of shuffledMain) {
          await ocgCore.duelNewCard(duel, {
            team,
            duelist: 0,
            code,
            controller: team,
            location: OcgLocation.DECK,
            sequence: 0,
            position: OcgPosition.FACEDOWN_DEFENSE
          });
        }
        for (const exCode of baseExtra) {
          await ocgCore.duelNewCard(duel, {
            team,
            duelist: 0,
            code: exCode,
            controller: team,
            location: OcgLocation.EXTRA,
            sequence: 0,
            position: OcgPosition.FACEDOWN_DEFENSE
          });
        }
      }

      pushLog(
        `=== ${t('決鬥開始！引擎：ygopro-core.wasm', '决斗开始！引擎：ygopro-core.wasm')} v${ocgVersion.join('.')} (${ocgHasJspi ? 'JSPI' : 'Sync'}) · ${t('對手：電腦(自己)', '对手：电脑(自己)')} ===`,
        'system'
      );

      await ocgCore.startDuel(duel);
      syncBoardFromCore();
      if (duelState.players[0].zones.hand.length > 0) {
        selectedInstId = duelState.players[0].zones.hand[0];
      }
      renderAll();

      await runOcgDuelLoop(sessionId);
    } catch (err) {
      if (!(err instanceof DuelAbortedError)) {
        console.error('[ygoDuel Error]', err);
        toast(`${t('對戰引擎發生錯誤：', '对战引擎发生错误：')}${err.message || err}`);
      }
    }
  }

  // ================= P2P 線上房間雙人權威對戰與即時觀戰啟動器 =================
  async function startRoomHostDuel(roomCfg) {
    if (!roomCfg || !roomCfg.playerA || !roomCfg.playerB) return;
    duelSessionId += 1;
    const sessionId = duelSessionId;
    resetSurrenderArm();
    if (pendingUiResolver) {
      pendingUiResolver.reject(new DuelAbortedError());
      pendingUiResolver = null;
    }
    if (pendingRemotePrompt) {
      pendingRemotePrompt.reject(new DuelAbortedError());
      pendingRemotePrompt = null;
    }
    destroyActiveWasmDuel();
    remoteGuestBridge = null;
    currentPrompt = null;
    promptFieldPeekMode = false;
    floatingMenuInstId = null;
    centerPhaseMenuOpen = false;
    mobileSidebarOpen = false;
    zoneViewer = null;
    selectedInstId = null;
    const sbFresh = document.getElementById('mddSidebar');
    const bdFresh = document.getElementById('mddSideBackdrop');
    const pmFresh = document.getElementById('mddPhaseModal');
    if (sbFresh) sbFresh.classList.remove('mobile-open');
    if (bdFresh) bdFresh.classList.remove('active');
    if (pmFresh) { pmFresh.classList.remove('active'); pmFresh.innerHTML = ''; }
    previewCardCode = 0;
    lastInspectedCode = 0;

    if (!mountRemoteDuelWindowIfNeeded()) return;

    const { roomCode, localClientId, playerA, playerB, sendDuelPacket, onReturnToRoom } = roomCfg;
    const spectators = Array.isArray(roomCfg.spectators) ? roomCfg.spectators.slice() : [];

    const summarizeFighter = (p) => {
      const d = p.deck || { name: '', main: [], extra: [] };
      return {
        clientId: p.clientId,
        name: p.name || t('決鬥者', '决斗者'),
        deckName: d.name || t('牌組', '卡组'),
        aceCardId: pickDeckAceCardId(d),
        mainTotal: (d.main || []).reduce((a, b) => a + Number(b.count || 0), 0),
        extraTotal: (d.extra || []).reduce((a, b) => a + Number(b.count || 0), 0)
      };
    };

    const infoA = summarizeFighter(playerA);
    const infoB = summarizeFighter(playerB);
    const hostIsA = playerA.clientId === localClientId;
    const hostIsB = playerB.clientId === localClientId;
    const hostPreSpectator = !hostIsA && !hostIsB;
    const hostSelfInfo = hostIsB ? infoB : infoA;
    const hostOppInfo = hostIsB ? infoA : infoB;

    roomHostCtx = {
      roomCode,
      localClientId,
      playerA,
      playerB,
      spectators,
      sendDuelPacket,
      onReturnToRoom,
      readyForBoardSync: false,
      waitingOnTeam: null,
      teamClientIds: [playerA.clientId, playerB.clientId],
      teamNames: [infoA.name, infoB.name],
      teamChainToggles: { 0: 'AUTO', 1: 'AUTO' },
      lastLoadingPayload: null
    };

    duelState = createInitialDuelState(hostSelfInfo.deckName, 0);
    duelState.isRoomMode = true;
    duelState.isSpectator = hostPreSpectator;
    duelState.roomCode = roomCode;
    duelState.playerNames = [hostSelfInfo.name, hostOppInfo.name];
    duelState.playerDeckNames = [hostSelfInfo.deckName, hostOppInfo.deckName];
    duelState.playerCoverIds = [hostSelfInfo.aceCardId, hostOppInfo.aceCardId];

    const broadcastLoadingPct = (pct) => {
      if (sessionId !== duelSessionId || !isOpen || !roomHostCtx) return;
      const clamped = Math.max(4, Math.min(100, Math.round(pct)));
      roomHostCtx.lastLoadingPayload = {
        kind: 'DUEL_LOADING',
        roomCode,
        pct: clamped,
        selfInfo: infoA,
        oppInfo: infoB
      };
      currentPrompt = {
        kind: 'loading_wasm',
        pct: clamped,
        isRoomMode: true,
        isSpectator: hostPreSpectator,
        selfInfo: hostSelfInfo,
        oppInfo: hostOppInfo
      };
      renderPromptModal();

      if (playerA.clientId !== localClientId) {
        sendDuelPacket(playerA.clientId, {
          kind: 'DUEL_LOADING',
          roomCode,
          isSpectator: false,
          pct: clamped,
          selfInfo: infoA,
          oppInfo: infoB
        });
      }
      if (playerB.clientId !== localClientId) {
        sendDuelPacket(playerB.clientId, {
          kind: 'DUEL_LOADING',
          roomCode,
          isSpectator: false,
          pct: clamped,
          selfInfo: infoB,
          oppInfo: infoA
        });
      }
      for (const sp of spectators) {
        if (sp.clientId !== localClientId) {
          sendDuelPacket(sp.clientId, {
            kind: 'DUEL_LOADING',
            roomCode,
            isSpectator: true,
            pct: clamped,
            selfInfo: infoA,
            oppInfo: infoB
          });
        }
      }
    };

    try {
      const loadStartTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      renderAll();
      broadcastLoadingPct(8);

      await ensureOcgCoreReady((_, pct) => {
        broadcastLoadingPct(Math.min(40, pct));
      });
      assertSession(sessionId);

      // 合併預載雙方牌組所有卡片的 Lua 腳本！
      const combinedDeck = {
        main: [...(playerA.deck.main || []), ...(playerB.deck.main || [])],
        extra: [...(playerA.deck.extra || []), ...(playerB.deck.extra || [])]
      };
      await preloadDuelScripts(combinedDeck, (_, pct) => {
        broadcastLoadingPct(pct);
      });
      assertSession(sessionId);

      broadcastLoadingPct(100);
      const elapsedMs = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - loadStartTs;
      await sleep(sessionId, Math.max(180, 480 - elapsedMs));
      currentPrompt = null;

      // 2. 擲硬幣決定由誰選擇先攻 / 後攻
      const coinWinner = Math.random() < 0.5 ? playerA : playerB;
      const coinLoser = coinWinner === playerA ? playerB : playerA;

      if (coinLoser.clientId !== localClientId) {
        sendDuelPacket(coinLoser.clientId, {
          kind: 'DUEL_COIN_WAIT',
          roomCode,
          isSpectator: false,
          winnerName: coinWinner.name
        });
      }
      for (const sp of spectators) {
        if (sp.clientId !== localClientId) {
          sendDuelPacket(sp.clientId, {
            kind: 'DUEL_COIN_WAIT',
            roomCode,
            isSpectator: true,
            winnerName: coinWinner.name
          });
        }
      }

      let coinChoice = 0; // 0 = coinWinner 先攻, 1 = coinLoser 先攻
      if (coinWinner.clientId === localClientId) {
        coinChoice = await new Promise((resolve, reject) => {
          currentPrompt = {
            kind: 'coin_toss',
            isRoomMode: true,
            playerWonCoin: true,
            opponentName: coinLoser.name
          };
          renderAll();
          pendingUiResolver = { resolve, reject };
        });
      } else {
        currentPrompt = {
          kind: 'coin_toss_wait',
          winnerName: coinWinner.name
        };
        renderAll();
        remotePromptSeq += 1;
        const coinPromptId = `rp_coin_${sessionId}_${remotePromptSeq}`;
        sendDuelPacket(coinWinner.clientId, {
          kind: 'DUEL_COIN_PROMPT',
          roomCode,
          promptId: coinPromptId,
          opponentName: coinLoser.name
        });
        coinChoice = await new Promise((resolve, reject) => {
          pendingRemotePrompt = {
            promptId: coinPromptId,
            clientId: coinWinner.clientId,
            team: 0,
            resolve,
            reject
          };
        });
        currentPrompt = null;
      }
      assertSession(sessionId);

      // ygopro-core 中 team 0 固定為第一回合先攻玩家！
      const team0Player = Number(coinChoice) === 0 ? coinWinner : coinLoser;
      const team1Player = team0Player === playerA ? playerB : playerA;
      const team0Info = team0Player === playerA ? infoA : infoB;
      const team1Info = team1Player === playerA ? infoA : infoB;

      let hostHumanP = 0;
      let hostIsSpectator = false;
      if (team0Player.clientId === localClientId) {
        hostHumanP = 0;
      } else if (team1Player.clientId === localClientId) {
        hostHumanP = 1;
      } else {
        hostHumanP = 0;
        hostIsSpectator = true;
      }

      roomHostCtx.teamClientIds = [team0Player.clientId, team1Player.clientId];
      roomHostCtx.teamNames = [team0Info.name, team1Info.name];
      roomHostCtx.teamChainToggles = { 0: 'AUTO', 1: 'AUTO' };

      const uiSide0Info = hostHumanP === 0 ? team0Info : team1Info;
      const uiSide1Info = hostHumanP === 0 ? team1Info : team0Info;

      duelState = createInitialDuelState(uiSide0Info.deckName, hostHumanP);
      duelState.isRoomMode = true;
      duelState.isSpectator = hostIsSpectator;
      duelState.roomCode = roomCode;
      duelState.playerNames = [uiSide0Info.name, uiSide1Info.name];
      duelState.playerDeckNames = [uiSide0Info.deckName, uiSide1Info.deckName];
      duelState.playerCoverIds = [uiSide0Info.aceCardId, uiSide1Info.aceCardId];

      const { OcgDuelMode, OcgLocation, OcgPosition } = ocgMod;
      const duel = await ocgCore.createDuel({
        flags: OcgDuelMode.MODE_MR5,
        seed: [randomSeed64(), randomSeed64(), randomSeed64(), randomSeed64()],
        team1: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
        team2: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
        cardReader: (code) => readOcgCardData(code),
        scriptReader: ocgHasJspi
          ? async (name) => await fetchLuaScript(name)
          : (name) => luaMemoryCache.get(normalizeScriptName(name)) ?? '',
        errorHandler: (type, text) => {
          console.warn('[ocgcore lua]', type, text);
        }
      });

      if (!duel) {
        throw new Error('ocgcore.createDuel 初始化失敗');
      }
      activeDuelHandle = duel;

      await ocgCore.loadScript(duel, 'constant.lua', luaMemoryCache.get('constant.lua') || '');
      await ocgCore.loadScript(duel, 'utility.lua', luaMemoryCache.get('utility.lua') || '');

      const expandIds = (pool) => {
        const ids = [];
        for (const item of (pool || [])) {
          const cnt = Number(item.count || 1);
          const cid = Number(item.id);
          for (let i = 0; i < cnt; i++) ids.push(cid);
        }
        return ids;
      };

      const teamDecks = [team0Player.deck, team1Player.deck];
      for (const team of [0, 1]) {
        const dObj = teamDecks[team] || { main: [], extra: [] };
        const shuffledMain = shuffleArray(expandIds(dObj.main));
        for (const code of shuffledMain) {
          await ocgCore.duelNewCard(duel, {
            team,
            duelist: 0,
            code,
            controller: team,
            location: OcgLocation.DECK,
            sequence: 0,
            position: OcgPosition.FACEDOWN_DEFENSE
          });
        }
        for (const exCode of expandIds(dObj.extra)) {
          await ocgCore.duelNewCard(duel, {
            team,
            duelist: 0,
            code: exCode,
            controller: team,
            location: OcgLocation.EXTRA,
            sequence: 0,
            position: OcgPosition.FACEDOWN_DEFENSE
          });
        }
      }

      pushLog(
        `=== ${t('P2P 房間決鬥開始！', 'P2P 房间决斗开始！')} [${roomCode}] · ${t('先攻', '先攻')}：${team0Info.name} (${team0Info.deckName}) VS ${t('後攻', '后攻')}：${team1Info.name} (${team1Info.deckName}) ===`,
        'system'
      );

      await ocgCore.startDuel(duel);
      syncBoardFromCore();
      roomHostCtx.readyForBoardSync = true;
      if (!hostIsSpectator && duelState.players[0].zones.hand.length > 0) {
        selectedInstId = duelState.players[0].zones.hand[0];
      }
      broadcastRoomSnapshots();
      renderAll();

      await runOcgDuelLoop(sessionId);
    } catch (err) {
      if (!(err instanceof DuelAbortedError)) {
        console.error('[ygoDuel Room Error]', err);
        toast(`${t('房間對戰引擎發生錯誤：', '房间对战引擎发生错误：')}${err.message || err}`);
      }
    }
  }

  // ================= 6 大動態視覺演出引擎（連鎖環 / LP滾動與震動 / 召喚特效 / 純卡圖Cut-In / 回合橫幅 / 電影級結算） =================
  let vfxDisplayedLp = [8000, 8000];
  let vfxTargetLp = [8000, 8000];
  let vfxLpAnimRaf = [null, null];
  let vfxEventCounter = 0;
  let vfxLastPlayedSeq = 0;
  let guestLoadingSessionActive = false;

  function makeVfxEvent(payload) {
    vfxEventCounter += 1;
    return { seq: vfxEventCounter, ...payload };
  }

  function resetDuelVfxRuntime() {
    vfxDisplayedLp = [8000, 8000];
    vfxTargetLp = [8000, 8000];
    for (const s of [0, 1]) {
      if (vfxLpAnimRaf[s]) {
        cancelAnimationFrame(vfxLpAnimRaf[s]);
        vfxLpAnimRaf[s] = null;
      }
    }
    vfxLastPlayedSeq = 0;
    const vLayer = document.getElementById('mddVfxLayer');
    if (vLayer) vLayer.innerHTML = '';
    const cLayer = document.getElementById('mddChainVfxLayer');
    if (cLayer) cLayer.innerHTML = '';
    const arena = document.getElementById('mddArena');
    if (arena) arena.classList.remove('is-hit-shake', 'is-hit-shake-heavy');
  }

  function getCardCroppedArtUrl(code) {
    const n = Number(code || 0);
    return n > 0 ? `https://images.ygoprodeck.com/images/cards_cropped/${n}.jpg` : '';
  }

  function detectSummonVfxType(code, isNormalSummon = false) {
    const meta = getCardMeta(code);
    const tFlag = meta && meta.data ? Number(meta.data.type || 0) : 0;
    if (tFlag & 0x800000) return 'xyz';
    if (tFlag & 0x4000000) return 'link';
    if (tFlag & 0x2000) return 'synchro';
    if (tFlag & 0x40) return 'fusion';
    if (tFlag & 0x80) return 'ritual';
    return isNormalSummon ? 'normal' : 'special';
  }

  function shouldTriggerAceCutIn(code, side, summonVfxType) {
    const numCode = Number(code || 0);
    if (!numCode) return false;
    if (duelState && Array.isArray(duelState.turnCutInShownCodes) && duelState.turnCutInShownCodes.includes(numCode)) {
      return false;
    }
    if (['xyz', 'link', 'synchro', 'fusion', 'ritual'].includes(summonVfxType)) return true;
    if (duelState && Array.isArray(duelState.playerCoverIds) && Number(duelState.playerCoverIds[side]) === numCode) {
      return true;
    }
    const meta = getCardMeta(numCode);
    if (meta && meta.data) {
      const lv = Number(meta.data.level || 0) & 0xff;
      const atk = Number(meta.data.atk || 0);
      if (atk >= 2500 || lv >= 7) return true;
    }
    return false;
  }

  function isPortraitForcedLandscape() {
    return typeof window !== 'undefined' && window.innerWidth <= 900 && window.innerHeight > window.innerWidth;
  }

  function getElementCenterInArena(el) {
    const arena = document.getElementById('mddArena');
    if (!arena || !el) return null;
    const ar = arena.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    if (er.width <= 0 || er.height <= 0) return null;
    if (isPortraitForcedLandscape()) {
      return {
        x: (er.top + er.height / 2) - ar.top,
        y: ar.right - (er.left + er.width / 2)
      };
    }
    return {
      x: (er.left - ar.left) + er.width / 2,
      y: (er.top - ar.top) + er.height / 2
    };
  }

  function findSlotPointInArena(side, ocgLocation, ocgSequence) {
    const arena = document.getElementById('mddArena');
    if (!arena) return null;
    const OcgLocation = ocgMod ? ocgMod.OcgLocation : FALLBACK_OCG_LOC;
    const { loc, seq } = normalizeOcgLoc(ocgLocation, ocgSequence);
    let el = null;
    if (loc === OcgLocation.MZONE) {
      if (seq === 5 || seq === 6) {
        const uiEmzIdx = side === 0 ? (seq === 5 ? 0 : 1) : (seq === 5 ? 1 : 0);
        el = arena.querySelector(`[data-dslot="emz:${uiEmzIdx}"]`);
      } else if (seq >= 0 && seq <= 4) {
        el = arena.querySelector(`[data-dslot="${side}:mmz:${seq}"]`);
      }
    } else if (loc === OcgLocation.SZONE) {
      if (seq === 5) {
        el = arena.querySelector(`[data-dslot="${side}:field:0"]`);
      } else if (seq === 6 || seq === 7) {
        // 靈擺區：seq 6 為左靈擺 (S1·P -> stz:0)，seq 7 為右靈擺 (S5·P -> stz:4)
        const targetSt = seq === 6 ? 0 : 4;
        el = arena.querySelector(`[data-dslot="${side}:stz:${targetSt}"]`);
      } else if (seq >= 0 && seq <= 4) {
        el = arena.querySelector(`[data-dslot="${side}:stz:${seq}"]`);
      }
    } else if (loc === OcgLocation.GRAVE) {
      el = arena.querySelector(`#mddBoard [data-dpile="${side}:gy"]`) || arena.querySelector(`[data-dpile="${side}:gy"]`);
    } else if (loc === OcgLocation.REMOVED) {
      el = arena.querySelector(`#mddBoard [data-dpile="${side}:banished"]`) || arena.querySelector(`[data-dpile="${side}:banished"]`);
    } else if (loc === OcgLocation.DECK) {
      el = arena.querySelector(`#mddBoard [data-dpile="${side}:deck"]`);
    } else if (loc === OcgLocation.EXTRA) {
      el = arena.querySelector(`#mddBoard [data-dpile="${side}:extra"]`);
    } else if (loc === OcgLocation.HAND) {
      el = side === 0
        ? (arena.querySelector(`#mddSelfHand [data-dcard]`) || document.getElementById('mddSelfHand'))
        : (arena.querySelector('#mddHudOpp .mdd-opp-hand-strip') || document.getElementById('mddHudOpp'));
    }
    const pt = getElementCenterInArena(el);
    if (pt) return pt;
    return { x: arena.clientWidth * 0.5, y: side === 0 ? arena.clientHeight * 0.62 : arena.clientHeight * 0.34 };
  }

  function spawnFloatingLpPopup(side, delta) {
    const vLayer = document.getElementById('mddVfxLayer');
    const arena = document.getElementById('mddArena');
    const lpCard = document.getElementById(side === 0 ? 'mddLpCard0' : 'mddLpCard1');
    if (!vLayer || !arena || !delta) return;

    const pt = getElementCenterInArena(lpCard) || {
      x: side === 0 ? arena.clientWidth * 0.22 : arena.clientWidth * 0.78,
      y: side === 0 ? arena.clientHeight * 0.78 : arena.clientHeight * 0.12
    };
    const isDmg = delta < 0;
    const isHeavy = isDmg && Math.abs(delta) >= 2000;

    const pop = document.createElement('div');
    pop.className = `mdd-lp-float-pop ${isDmg ? 'is-dmg' : 'is-heal'} ${isHeavy ? 'is-heavy' : ''} ${side === 1 ? 'is-top-side' : ''}`;
    pop.style.left = `${Math.round(pt.x)}px`;
    pop.style.top = `${Math.round(side === 0 ? pt.y - 26 : pt.y + 44)}px`;
    pop.textContent = isDmg ? `-${Math.abs(delta)}` : `+${delta}`;
    vLayer.appendChild(pop);
    setTimeout(() => { try { pop.remove(); } catch (e) {} }, 1220);

    if (lpCard) {
      lpCard.classList.remove('is-lp-hit', 'is-lp-heal');
      void lpCard.offsetWidth;
      lpCard.classList.add(isDmg ? 'is-lp-hit' : 'is-lp-heal');
      setTimeout(() => lpCard.classList.remove('is-lp-hit', 'is-lp-heal'), 560);
    }

    if (isDmg) {
      arena.classList.remove('is-hit-shake', 'is-hit-shake-heavy');
      void arena.offsetWidth;
      arena.classList.add(isHeavy ? 'is-hit-shake-heavy' : 'is-hit-shake');
      setTimeout(() => arena.classList.remove('is-hit-shake', 'is-hit-shake-heavy'), 580);

      const vig = document.createElement('div');
      vig.className = `mdd-hit-vignette ${isHeavy ? 'is-heavy' : ''}`;
      vLayer.appendChild(vig);
      setTimeout(() => { try { vig.remove(); } catch (e) {} }, 600);
    }
  }

  function syncRollingLpVisuals() {
    if (!duelState || !duelState.players) return;
    for (const side of [0, 1]) {
      const targetLp = Math.max(0, Number(duelState.players[side]?.lp ?? 8000));
      const numEl = document.getElementById(side === 0 ? 'mddLpNum0' : 'mddLpNum1');
      const fillEl = document.getElementById(side === 0 ? 'mddLpFill0' : 'mddLpFill1');

      // 若目標 LP 與已排程的滾動目標相同，維持當前滾動進度不重複觸發傷害數字與震動
      if (vfxTargetLp[side] === targetLp) {
        const showVal = vfxDisplayedLp[side];
        if (numEl) {
          numEl.textContent = `LP ${showVal}`;
          numEl.classList.toggle('is-low', showVal <= 2000);
          numEl.classList.toggle('is-rolling', Boolean(vfxLpAnimRaf[side]));
        }
        if (fillEl) fillEl.style.width = `${Math.max(0, Math.min(100, (showVal / 8000) * 100))}%`;
        continue;
      }

      const trueDelta = targetLp - vfxTargetLp[side];
      const startLp = vfxDisplayedLp[side];
      const animDelta = targetLp - startLp;
      vfxTargetLp[side] = targetLp;
      if (vfxLpAnimRaf[side]) {
        cancelAnimationFrame(vfxLpAnimRaf[side]);
        vfxLpAnimRaf[side] = null;
      }

      spawnFloatingLpPopup(side, trueDelta);

      const duration = Math.abs(animDelta) >= 2500 ? 640 : 480;
      const startTime = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const curVal = Math.round(startLp + animDelta * eased);
        vfxDisplayedLp[side] = curVal;

        const liveNum = document.getElementById(side === 0 ? 'mddLpNum0' : 'mddLpNum1');
        const liveFill = document.getElementById(side === 0 ? 'mddLpFill0' : 'mddLpFill1');
        if (liveNum) {
          liveNum.textContent = `LP ${curVal}`;
          liveNum.classList.toggle('is-low', curVal <= 2000);
          liveNum.classList.toggle('is-rolling', progress < 1);
        }
        if (liveFill) {
          liveFill.style.width = `${Math.max(0, Math.min(100, (curVal / 8000) * 100))}%`;
        }

        if (progress < 1) {
          vfxLpAnimRaf[side] = requestAnimationFrame(step);
        } else {
          vfxDisplayedLp[side] = targetLp;
          vfxLpAnimRaf[side] = null;
        }
      };
      vfxLpAnimRaf[side] = requestAnimationFrame(step);
    }
  }

  function renderChainRingsOverlay() {
    const layer = document.getElementById('mddChainVfxLayer');
    const arena = document.getElementById('mddArena');
    if (!layer || !arena || !duelState) return;

    const stack = duelState.chainStack || [];
    if (stack.length === 0) {
      if (layer.childElementCount > 0) layer.innerHTML = '';
      return;
    }

    const resolvingNo = Number(duelState.resolvingChainNo || 0);
    const pts = [];
    const nodesHtml = [];

    for (let i = 0; i < stack.length; i++) {
      const ch = stack[i];
      let pt = null;
      if (ch.instId) {
        const cardEl = arena.querySelector(`[data-dcard="${ch.instId}"]`);
        pt = getElementCenterInArena(cardEl);
      }
      if (!pt && ch.ocgTriggerLoc !== undefined) {
        pt = findSlotPointInArena(ch.controller, ch.ocgTriggerLoc, ch.ocgTriggerSeq);
      }
      if (!pt) {
        const offsetX = (i - (stack.length - 1) / 2) * 74;
        pt = { x: arena.clientWidth * 0.5 + offsetX, y: ch.controller === 0 ? arena.clientHeight * 0.58 : arena.clientHeight * 0.36 };
      }
      // 避免多個連鎖落於同一張卡/墓地完全重疊
      for (let prevIdx = 0; prevIdx < pts.length; prevIdx++) {
        if (Math.hypot(pt.x - pts[prevIdx].x, pt.y - pts[prevIdx].y) < 34) {
          pt = { x: pt.x + 28, y: pt.y - 20 };
        }
      }
      pts.push(pt);

      const isResolving = resolvingNo === ch.linkNo;
      const isOpp = ch.controller === 1;
      nodesHtml.push(`
        <div class="mdd-chain-ring-node ${isOpp ? 'is-opp' : ''} ${isResolving ? 'is-resolving' : ''}" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px;">
          <div class="mdd-chain-ring-outer"></div>
          <div class="mdd-chain-ring-mid"></div>
          <div class="mdd-chain-ring-core">
            <small>CL</small>
            <strong>${ch.linkNo}</strong>
          </div>
        </div>
      `);
    }

    let svgPaths = '';
    for (let i = 1; i < pts.length; i++) {
      const p1 = pts[i - 1];
      const p2 = pts[i];
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - 26;
      const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      svgPaths += `<path class="mdd-chain-arc-glow" d="${d}" /><path class="mdd-chain-arc-core" d="${d}" />`;
    }

    layer.innerHTML = `
      ${svgPaths ? `<svg class="mdd-chain-svg">${svgPaths}</svg>` : ''}
      ${nodesHtml.join('')}
    `;
  }

  function buildSummonVfxSvg(vType) {
    if (vType === 'xyz') {
      return `
        <svg class="mdd-summon-vfx-svg" viewBox="0 0 240 240">
          <defs>
            <radialGradient id="xyzStarG" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <circle cx="120" cy="120" r="82" fill="none" stroke="rgba(251,191,36,0.55)" stroke-width="1.5" stroke-dasharray="6 6"/>
          <circle cx="38" cy="120" r="6" fill="url(#xyzStarG)"/>
          <circle cx="202" cy="120" r="6" fill="url(#xyzStarG)"/>
          <circle cx="120" cy="38" r="6" fill="url(#xyzStarG)"/>
          <circle cx="120" cy="202" r="6" fill="url(#xyzStarG)"/>
          <circle cx="62" cy="62" r="5" fill="#fde047"/>
          <circle cx="178" cy="178" r="5" fill="#fde047"/>
        </svg>`;
    }
    if (vType === 'link') {
      return `
        <svg class="mdd-summon-vfx-svg" viewBox="0 0 240 240">
          <polygon points="120,22 205,71 205,169 120,218 35,169 35,71" fill="none" stroke="rgba(56,189,248,0.9)" stroke-width="2.2"/>
          <polygon points="120,44 186,82 186,158 120,196 54,158 54,82" fill="none" stroke="rgba(186,230,253,0.65)" stroke-width="1.5" stroke-dasharray="10 6"/>
          <path d="M120 8 L128 24 L112 24 Z M120 232 L128 216 L112 216 Z M8 120 L24 112 L24 128 Z M232 120 L216 112 L216 128 Z" fill="#38bdf8"/>
        </svg>`;
    }
    if (vType === 'synchro') {
      return `
        <svg class="mdd-summon-vfx-svg" viewBox="0 0 240 240">
          <circle cx="120" cy="120" r="95" fill="none" stroke="rgba(167,243,208,0.85)" stroke-width="2" stroke-dasharray="14 8"/>
          <circle cx="120" cy="120" r="64" fill="none" stroke="#ffffff" stroke-width="2.4"/>
          <polygon points="120,28 127,108 212,120 127,132 120,212 113,132 28,120 113,108" fill="rgba(255,255,255,0.65)"/>
        </svg>`;
    }
    if (vType === 'fusion') {
      return `
        <svg class="mdd-summon-vfx-svg" viewBox="0 0 240 240">
          <path d="M120 24 C178 24, 214 78, 192 132 C172 182, 108 198, 72 162" fill="none" stroke="#e879f9" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M120 216 C62 216, 26 162, 48 108 C68 58, 132 42, 168 78" fill="none" stroke="#60a5fa" stroke-width="3.2" stroke-linecap="round"/>
        </svg>`;
    }
    if (vType === 'ritual') {
      return `
        <svg class="mdd-summon-vfx-svg" viewBox="0 0 240 240">
          <polygon points="120,24 204,170 36,170" fill="none" stroke="rgba(147,197,253,0.9)" stroke-width="2.2"/>
          <polygon points="120,216 204,70 36,70" fill="none" stroke="rgba(96,165,250,0.85)" stroke-width="2.2"/>
          <circle cx="120" cy="120" r="96" fill="none" stroke="rgba(191,219,254,0.85)" stroke-width="2" stroke-dasharray="4 6"/>
        </svg>`;
    }
    return '';
  }

  function playDuelVfxEvent(ev) {
    const vLayer = document.getElementById('mddVfxLayer');
    const arena = document.getElementById('mddArena');
    if (!vLayer || !arena || !ev) return;

    // 1. 回合切換大橫幅
    if (ev.kind === 'turn') {
      const isSelf = ev.side === 0;
      const isSpec = Boolean(duelState && duelState.isSpectator);
      const mainTitle = isSpec
        ? `${ev.playerName || getPlayerName(ev.side)} TURN`
        : (isSelf ? 'YOUR TURN' : 'OPPONENT TURN');
      const subTitle = isSpec
        ? `${ev.playerName || getPlayerName(ev.side)} ${t('的回合開始', '的回合开始')}`
        : (isSelf ? t('你的回合開始', '你的回合开始') : t('對手的回合開始', '对手的回合开始'));

      const wrap = document.createElement('div');
      wrap.className = 'mdd-turn-banner-wrap';
      wrap.innerHTML = `
        <div class="mdd-turn-banner ${isSelf ? 'is-self' : 'is-opp'}">
          <span class="mdd-turn-banner-kicker">TURN ${Number(ev.turnNumber || 1)}</span>
          <div class="mdd-turn-banner-title">${esc(mainTitle)}</div>
          <span class="mdd-turn-banner-sub">${esc(subTitle)}</span>
        </div>
      `;
      vLayer.appendChild(wrap);
      setTimeout(() => { try { wrap.remove(); } catch (e) {} }, 1180);
      return;
    }

    // 2. 依召喚類型變換的「召喚特效」 + 王牌純卡圖 Cut-In
    if (ev.kind === 'summon') {
      const vType = ev.summonType || 'special';
      const labelMap = {
        xyz: 'XYZ SUMMON',
        link: 'LINK SUMMON',
        synchro: 'SYNCHRO SUMMON',
        fusion: 'FUSION SUMMON',
        ritual: 'RITUAL SUMMON',
        normal: 'NORMAL SUMMON',
        special: 'SPECIAL SUMMON'
      };
      const pt = ev.forceCenter
        ? { x: arena.clientWidth * 0.5, y: arena.clientHeight * 0.48 }
        : findSlotPointInArena(ev.side ?? 0, ev.ocgLocation ?? 0x04, ev.ocgSequence ?? 2);

      const node = document.createElement('div');
      node.className = `mdd-summon-vfx type-${vType}`;
      node.style.left = `${Math.round(pt.x)}px`;
      node.style.top = `${Math.round(pt.y)}px`;
      node.innerHTML = `
        <div class="mdd-vfx-core"></div>
        <div class="mdd-vfx-ring-1"></div>
        <div class="mdd-vfx-ring-2"></div>
        ${buildSummonVfxSvg(vType)}
        <span class="mdd-summon-tag">${labelMap[vType] || 'SUMMON'}</span>
      `;
      vLayer.appendChild(node);
      setTimeout(() => { try { node.remove(); } catch (e) {} }, 1120);

      // 王牌怪獸登場 Cut-In：依需求只顯示純卡圖（無卡框、無文字條）
      if (ev.cutIn && ev.code > 0) {
        const cutWrap = document.createElement('div');
        cutWrap.className = 'mdd-cutin-stage';
        const bandCls = ['xyz', 'link', 'synchro', 'fusion', 'ritual'].includes(vType)
          ? `type-${vType}`
          : (ev.side === 1 ? 'type-opp' : 'type-xyz');
        const croppedUrl = getCardCroppedArtUrl(ev.code);
        const fallbackCardUrl = getCardPrimaryImg(ev.code);
        cutWrap.innerHTML = `
          <div class="mdd-cutin-band ${bandCls}">
            <div class="mdd-cutin-art-frame">
              <img class="mdd-cutin-art-img" src="${croppedUrl}" alt="">
              <div class="mdd-cutin-shine"></div>
            </div>
          </div>
        `;
        const artImg = cutWrap.querySelector('.mdd-cutin-art-img');
        if (artImg) {
          artImg.addEventListener('error', function onCropErr() {
            artImg.removeEventListener('error', onCropErr);
            artImg.classList.add('is-frame-crop');
            artImg.src = fallbackCardUrl;
            artImg.onerror = () => window.ygoApp && window.ygoApp.handleImageError(artImg, ev.code);
          });
        }
        vLayer.appendChild(cutWrap);
        setTimeout(() => { try { cutWrap.remove(); } catch (e) {} }, 1140);
      }
    }
  }

  function syncPendingVfxEvent() {
    if (!duelState || !duelState.vfxEvent) return;
    const ev = duelState.vfxEvent;
    if (ev.seq && ev.seq !== vfxLastPlayedSeq) {
      vfxLastPlayedSeq = ev.seq;
      playDuelVfxEvent(ev);
    }
  }

  // ================= Master Duel 雙人視覺介面渲染 =================
  function ensureDuelShellMounted() {
    const root = document.getElementById('mdDuelRoot');
    const curLang = isTw() ? 'zh_tw' : 'zh_cn';
    if (!root || root.dataset.mounted === curLang) return;
    root.dataset.mounted = curLang;

    root.innerHTML = `
      <div class="mdd-topbar">
        <div class="mdd-topbar-left">
          <button type="button" class="mdd-btn" id="mddBtnExit">${t('返回組牌', '返回组牌')}</button>
          <button type="button" class="mdd-btn mdd-btn-danger" id="mddBtnSurrender" style="display:none;">${t('投降', '投降')}</button>
          <button type="button" class="mdd-btn mdd-btn-primary" id="mddBtnRematch">${t('重新對戰', '重新对战')}</button>
          <button type="button" class="mdd-btn mdd-btn-ghost" id="mddBtnSoloMode">${t('切換單人沙盒', '切换单人沙盒')}</button>
          <span class="mdd-role-badge" id="mddRoleBadge" style="display:none;"></span>
          <span class="mdd-engine-badge" id="mddEngineBadge">ygopro-core.wasm</span>
          <span class="mdd-deck-label" id="mddDeckTitle"></span>
        </div>
        <div class="mdd-topbar-right">
          <button type="button" class="mdd-btn mdd-btn-toggle mdd-speed-btn" id="mddBtnTurbo">${t('連鎖速度 X1', '连锁速度 X1')}</button>
          <button type="button" class="mdd-btn mdd-mobile-side-btn" id="mddBtnToggleSide">${t('卡片詳情 / 戰況', '卡片详情 / 战况')}</button>
        </div>
      </div>

      <div class="mdd-main">
        <div class="mdd-arena" id="mddArena">
          <div class="mdd-player-hud mdd-hud-opp" id="mddHudOpp"></div>
          <div class="mdd-board-wrap">
            <div class="mdd-banner-strip" id="mddBannerStrip"></div>
            <div class="mdd-board" id="mddBoard"></div>
          </div>
          <div class="mdd-mobile-peek-bar" id="mddMobilePeekBar"></div>
          <div class="mdd-player-hud mdd-hud-self" id="mddHudSelf"></div>
          <div class="mdd-hand-bar" id="mddSelfHand"></div>
          <div class="mdd-chain-vfx-layer" id="mddChainVfxLayer"></div>
          <div class="mdd-vfx-layer" id="mddVfxLayer"></div>
        </div>

        <div class="mdd-side-backdrop" id="mddSideBackdrop"></div>
        <aside class="mdd-sidebar" id="mddSidebar">
          <div class="mdd-side-tabs">
            <button type="button" class="mdd-side-tab active" data-dtab="detail">${t('卡片詳情', '卡片详情')}</button>
            <button type="button" class="mdd-side-tab" data-dtab="log">${t('對戰紀錄', '对战纪录')}</button>
            <button type="button" class="mdd-side-close" id="mddBtnCloseSide" aria-label="Close">✕</button>
          </div>
          <div class="mdd-side-panel active" id="mddPanelDetail"></div>
          <div class="mdd-side-panel" id="mddPanelLog"></div>
        </aside>
      </div>

      <div class="mdd-modal-backdrop" id="mddPhaseModal"></div>
      <div class="mdd-modal-backdrop" id="mddZoneModal"></div>
      <div class="mdd-modal-backdrop" id="mddPromptModal"></div>
    `;

    document.getElementById('mddBtnExit').addEventListener('click', handleExitButtonClick);
    document.getElementById('mddBtnSurrender').addEventListener('click', () => handleSurrenderClick(false));
    document.getElementById('mddBtnRematch').addEventListener('click', () => {
      if (window.location.protocol === 'file:') {
        currentPrompt = { kind: 'file_protocol_guide' };
        renderPromptModal();
        return;
      }
      beginFreshDuel();
    });
    document.getElementById('mddBtnSoloMode').addEventListener('click', () => {
      closeDuelMode();
      if (window.ygoSimulator && typeof window.ygoSimulator.openSolo === 'function') {
        window.ygoSimulator.openSolo();
      }
    });

    const turboBtn = document.getElementById('mddBtnTurbo');
    const applySpeedPresetUi = () => {
      if (speedPreset === 'x2') {
        chainBeatMs = 1000;
        aiDelayMs = 750;
        eventBeatMs = 600;
        turboBtn.classList.add('is-active');
        turboBtn.innerHTML = `${t('連鎖速度', '连锁速度')} <span class="mdd-speed-pill">X2</span>`;
        turboBtn.title = t('目前為兩倍速（連鎖 1 秒）；點擊切回 X1（2 秒）', '当前为两倍速（连锁 1 秒）；点击切回 X1（2 秒）');
      } else {
        speedPreset = 'x1';
        chainBeatMs = 2000;
        aiDelayMs = 1500;
        eventBeatMs = 1200;
        turboBtn.classList.remove('is-active');
        turboBtn.innerHTML = `${t('連鎖速度', '连锁速度')} <span class="mdd-speed-pill">X1</span>`;
        turboBtn.title = t('目前為初始速度（連鎖 2 秒）；點擊切換為 X2 兩倍速（1 秒）', '当前为初始速度（连锁 2 秒）；点击切换为 X2 两倍速（1 秒）');
      }
    };
    applySpeedPresetUi();
    turboBtn.addEventListener('click', () => {
      speedPreset = speedPreset === 'x2' ? 'x1' : 'x2';
      applySpeedPresetUi();
    });

    const setMobileSideDrawer = (open, forceTab = null) => {
      mobileSidebarOpen = Boolean(open);
      if (forceTab) activeSidebarTab = forceTab;
      const sb = document.getElementById('mddSidebar');
      const bd = document.getElementById('mddSideBackdrop');
      if (sb) sb.classList.toggle('mobile-open', mobileSidebarOpen);
      if (bd) bd.classList.toggle('active', mobileSidebarOpen);
      if (forceTab) renderSidebar();
    };

    document.getElementById('mddBtnToggleSide').addEventListener('click', () => {
      setMobileSideDrawer(!mobileSidebarOpen);
    });
    document.getElementById('mddBtnCloseSide').addEventListener('click', () => {
      setMobileSideDrawer(false);
    });
    document.getElementById('mddSideBackdrop').addEventListener('click', () => {
      setMobileSideDrawer(false);
    });

    root.querySelectorAll('.mdd-side-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeSidebarTab = tab.dataset.dtab;
        renderSidebar();
      });
    });

    if (!window.__mddChainResizeBound) {
      window.__mddChainResizeBound = true;
      window.addEventListener('resize', () => {
        if (!isOpen || !duelState) return;
        requestAnimationFrame(() => {
          if (isOpen && duelState && duelState.chainStack && duelState.chainStack.length > 0) {
            renderChainRingsOverlay();
          }
        });
      });
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !isOpen) return;
        if (centerPhaseMenuOpen) {
          centerPhaseMenuOpen = false;
          renderAll();
        } else if (mobileSidebarOpen) {
          setMobileSideDrawer(false);
        }
      });
    }

    document.getElementById('mddPromptModal').addEventListener('click', (e) => {
      const peekFieldBtn = e.target.closest('[data-dpeek-field]');
      if (peekFieldBtn) {
        e.stopPropagation();
        promptFieldPeekMode = true;
        renderPromptModal();
        return;
      }
      const resumePromptBtn = e.target.closest('#mddResumePromptBtn');
      if (resumePromptBtn) {
        e.stopPropagation();
        promptFieldPeekMode = false;
        renderPromptModal();
      }
    });

    document.getElementById('mddArena').addEventListener('click', (e) => {
      if (!e.target.closest('.mdd-card') && !e.target.closest('.mdd-action-popover') && !e.target.closest('#mddCenterPhaseEmblem')) {
        if (floatingMenuInstId || centerPhaseMenuOpen) {
          floatingMenuInstId = null;
          centerPhaseMenuOpen = false;
          renderAll();
        }
      }
    });
  }

  function isWaitingBoardDecision() {
    return Boolean(currentPrompt && (currentPrompt.kind === 'board_idle' || currentPrompt.kind === 'board_battle'));
  }

  function renderFieldCardHtml(inst, playableActs) {
    const isPublic = isCardPublicToPlayer(inst);
    const boardInteractive = isWaitingBoardDecision();
    const isPlayable = boardInteractive && playableActs && playableActs.length > 0;
    const isSelected = selectedInstId === inst.instanceId;
    const isOpp = inst.controller === 1;
    const isAttacking = duelState.activeAttack && duelState.activeAttack.attackerId === inst.instanceId;
    const isAttackTarget = duelState.activeAttack && duelState.activeAttack.targetId === inst.instanceId;

    const cls = ['mdd-card'];
    if (isOpp) cls.push('is-opp');
    if (inst.position) cls.push(`pos-${inst.position}`);
    if (isPlayable) cls.push('is-playable');
    if (isSelected) cls.push('is-selected');
    if (isPublic && inst.negated) cls.push('is-negated');
    if (isAttacking) cls.push('is-attacking');
    if (isAttackTarget) cls.push('is-attack-target');

    let inner = '';
    if (!isPublic) {
      inner = '<div class="mdd-card-back"></div>';
    } else if (inst.isToken && !getCardMeta(inst.cardId)) {
      inner = `<div class="mdd-token-face"><span>TOKEN</span><strong>${inst.atk}/${inst.def}</strong></div>`;
    } else {
      inner = `<img class="mdd-card-img" src="${getCardPrimaryImg(inst.cardId)}" alt="${esc(getCardNameByCode(inst.cardId))}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${inst.cardId})">`;
    }

    const badges = [];
    if (isPublic && (inst.zone === 'mmz' || inst.zone === 'emz')) {
      const statStr = inst.isLink ? `ATK ${inst.atk}` : `${inst.atk} / ${inst.def}`;
      const diffCls = inst.atk > inst.baseAtk ? 'stat-boosted' : (inst.atk < inst.baseAtk ? 'stat-reduced' : '');
      badges.push(`<span class="mdd-stat-bar ${inst.position === 'atk' ? 'is-atk' : 'is-def'} ${diffCls}">${esc(statStr)}</span>`);
    }
    if (inst.overlays && inst.overlays.length > 0) {
      badges.push(`<span class="mdd-tag tag-ov">${t('素材', '素材')} ${inst.overlays.length}</span>`);
    }
    if (inst.counters > 0) {
      badges.push(`<span class="mdd-tag tag-ov" style="top:18px;">${t('指示物', '指示物')} ${inst.counters}</span>`);
    }
    if (isPublic && inst.negated) {
      badges.push(`<span class="mdd-tag tag-neg">${t('無效', '无效')}</span>`);
    }

    const popoverHtml = (floatingMenuInstId === inst.instanceId && isPlayable)
      ? `<div class="mdd-action-popover">
          ${playableActs.map((a, idx) => `<button type="button" class="mdd-pop-btn" data-dact-inst="${inst.instanceId}" data-dact-idx="${idx}">${esc(a.label)}</button>`).join('')}
          <button type="button" class="mdd-pop-btn mdd-pop-inspect-btn" data-dinspect-inst="${inst.instanceId}">${t('查看效果', '查看效果')}</button>
        </div>`
      : '';

    return `
      <div class="${cls.join(' ')}" data-dcard="${inst.instanceId}">
        <div class="mdd-card-frame">${inner}</div>
        ${badges.join('')}
        ${popoverHtml}
      </div>
    `;
  }

  function renderPileCellHtml(side, zone, label, playableMap) {
    const p = duelState.players[side];
    const list = zone === 'gy' ? p.zones.gy : (zone === 'banished' ? p.zones.banished : (zone === 'extra' ? p.zones.extra : p.zones.deck));
    const cnt = zone === 'deck' ? p.deckCount : list.length;
    const boardInteractive = isWaitingBoardDecision();
    const hasPlayableInside = side === 0 && boardInteractive && zone !== 'deck' && list.some(id => playableMap.has(id));
    const topId = zone !== 'deck' && cnt > 0 ? list[cnt - 1] : null;
    const topInst = topId ? duelState.cards[topId] : null;

    let thumb = '';
    if (cnt > 0) {
      if (zone === 'deck' || !topInst || !isCardPublicToPlayer(topInst) || (zone === 'extra' && !topInst.extraFaceUp)) {
        thumb = '<div class="mdd-pile-card"><div class="mdd-card-back"></div></div>';
      } else {
        thumb = `<div class="mdd-pile-card"><img class="mdd-card-img" src="${getCardPrimaryImg(topInst.cardId)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${topInst.cardId})"></div>`;
      }
    }

    const clickable = zone !== 'deck';
    const actBadge = hasPlayableInside
      ? `<span class="mdd-pile-action-dot">${zone === 'extra' ? t('可特召', '可特召') : t('可發動', '可发动')}</span>`
      : '';

    const portalCls = zone === 'gy'
      ? 'is-portal-gy'
      : (zone === 'banished' ? 'is-portal-banished' : `is-pile-${zone}`);

    return `
      <div class="mdd-cell mdd-pile-cell ${portalCls} ${side === 1 ? 'is-opp-cell' : ''} ${hasPlayableInside ? 'has-playable-pile' : ''}" ${clickable ? `data-dpile="${side}:${zone}"` : ''}>
        ${actBadge}
        ${thumb}
        <span class="mdd-cell-lbl">${esc(label)}</span>
        <span class="mdd-pile-cnt">${cnt}</span>
      </div>
    `;
  }

  function renderSingleSlotCellHtml(side, zone, slot, label, playableMap, linkedSlots) {
    const instId = zone === 'emz'
      ? duelState.emz[slot]
      : (zone === 'field' ? duelState.players[side].zones.field : duelState.players[side].zones[zone][slot]);
    const inst = instId ? duelState.cards[instId] : null;
    const isLinked = zone === 'mmz' && linkedSlots[side] && linkedSlots[side].has(slot);
    const acts = inst && inst.controller === 0 ? (playableMap.get(instId) || []) : [];

    const slotAttr = zone === 'emz' ? `emz:${slot}` : `${side}:${zone}:${slot}`;
    return `
      <div class="mdd-cell ${side === 1 ? 'is-opp-cell' : ''} ${zone === 'emz' ? 'is-emz-cell' : ''} ${isLinked ? 'is-linked-cell' : ''}" data-dslot="${slotAttr}">
        <span class="mdd-cell-lbl">${esc(label)}</span>
        ${inst ? renderFieldCardHtml(inst, acts) : ''}
      </div>
    `;
  }

  function renderAll() {
    if (!isOpen || !duelState) return;
    const isRoom = Boolean(duelState.isRoomMode);
    const isSpec = Boolean(duelState.isSpectator);

    const exitBtn = document.getElementById('mddBtnExit');
    if (exitBtn) {
      exitBtn.textContent = isRoom ? t('返回房間', '返回房间') : t('返回組牌', '返回组牌');
    }
    const rematchBtn = document.getElementById('mddBtnRematch');
    if (rematchBtn) rematchBtn.style.display = isRoom ? 'none' : '';
    const soloBtn = document.getElementById('mddBtnSoloMode');
    if (soloBtn) soloBtn.style.display = isRoom ? 'none' : '';
    const surrenderBtn = document.getElementById('mddBtnSurrender');
    if (surrenderBtn) {
      const showSurr = isRoom && !isSpec && duelState.winner === null;
      surrenderBtn.style.display = showSurr ? '' : 'none';
      if (!surrenderConfirmArmed) surrenderBtn.textContent = t('投降', '投降');
    }
    const roleBadge = document.getElementById('mddRoleBadge');
    if (roleBadge) {
      if (isSpec) {
        roleBadge.style.display = '';
        roleBadge.className = 'mdd-role-badge is-spectator';
        roleBadge.textContent = `${t('觀戰模式', '观战模式')}${duelState.roomCode ? ` · ${duelState.roomCode}` : ''}`;
      } else if (isRoom) {
        roleBadge.style.display = '';
        roleBadge.className = 'mdd-role-badge is-p2p-duel';
        roleBadge.textContent = `P2P ${t('房間', '房间')} · ${duelState.roomCode || 'LIVE'}`;
      } else {
        roleBadge.style.display = 'none';
      }
    }

    const titleEl = document.getElementById('mddDeckTitle');
    if (titleEl) {
      if (isRoom) {
        titleEl.textContent = `${getPlayerName(0)} vs ${getPlayerName(1)}`;
      } else {
        titleEl.textContent = `${duelState.deckName} — ${t('玩家 vs 電腦(自己)', '玩家 vs 电脑(自己)')}`;
      }
    }
    const badgeEl = document.getElementById('mddEngineBadge');
    if (badgeEl) {
      badgeEl.textContent = ocgCore
        ? `ygopro-core.wasm v${ocgVersion.join('.')} · Lua (${luaMemoryCache.size})`
        : (isRoom ? 'ygopro-core.wasm · P2P Sync' : 'ygopro-core.wasm');
    }

    const boardInteractive = !isSpec && isWaitingBoardDecision();
    const playableMap = boardInteractive ? duelState.playableMap : new Map();
    const linkedSlots = computeBilateralLinkedSlots();

    // 1. 對手 HUD 與背面手牌列
    const p0 = duelState.players[0];
    const p1 = duelState.players[1];
    const hudOpp = document.getElementById('mddHudOpp');
    const oppTotal = p1.zones.hand.length;
    const oppHandHtml = p1.zones.hand.map((hid, oIdx) => {
      const hc = duelState.cards[hid];
      const pub = isCardPublicToPlayer(hc);
      const off = oIdx - (oppTotal - 1) / 2;
      const rot = Math.max(-9, Math.min(9, -off * 2.1)).toFixed(2);
      const archY = (-Math.min(14, off * off * 1.35)).toFixed(1);
      return `<div class="mdd-opp-hand-card" data-dcard="${hid}" style="--opp-rot:${rot}deg;--opp-y:${archY}px;">${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(hc.cardId)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${hc.cardId})">` : '<div class="mdd-card-back"></div>'}</div>`;
    }).join('');
    const p1ShowLp = vfxDisplayedLp[1];
    const p1Pct = Math.max(0, Math.min(100, (p1ShowLp / 8000) * 100));
    const topAvatarTxt = isRoom ? (isSpec ? 'P2' : 'OPP') : 'AI';
    const oppGyLbl = isSpec ? `${getPlayerName(1)} ${t('墓地', '墓地')}` : t('對手墓地', '对手墓地');
    const oppBanLbl = isSpec ? `${getPlayerName(1)} ${t('除外', '除外')}` : t('對手除外', '对手除外');
    hudOpp.innerHTML = `
      <div class="mdd-opp-Quick-piles">
        <button type="button" class="mdd-mini-pile-btn" data-dpile="1:gy">${esc(oppGyLbl)} (${p1.zones.gy.length})</button>
        <button type="button" class="mdd-mini-pile-btn" data-dpile="1:banished">${esc(oppBanLbl)} (${p1.zones.banished.length})</button>
      </div>
      <div class="mdd-opp-hand-strip ${oppTotal >= 7 ? 'is-crowded' : ''}">${oppHandHtml}</div>
      <div class="mdd-lp-card is-opp-right ${duelState.turnPlayer === 1 ? 'is-turn' : ''}" id="mddLpCard1">
        <div class="mdd-lp-meta">
          <div class="mdd-lp-top">
            <strong class="mdd-lp-num ${p1ShowLp <= 2000 ? 'is-low' : ''}" id="mddLpNum1">LP ${p1ShowLp}</strong>
            <span class="mdd-pname">${esc(getPlayerName(1))}</span>
          </div>
          <div class="mdd-lp-bar"><div class="mdd-lp-fill fill-opp" id="mddLpFill1" style="width:${p1Pct}%"></div></div>
        </div>
        <div class="mdd-avatar avatar-ai">${topAvatarTxt}</div>
      </div>
    `;

    // 2. 戰況、即時動作特寫卡與連鎖動態橫幅
    const bannerEl = document.getElementById('mddBannerStrip');
    const chainBanner = duelState.chainStack.length > 0
      ? `<span class="mdd-chain-pill">${t('連鎖中', '连锁中')}：${duelState.chainStack.map(l => `CL${l.linkNo} ${l.cardName}`).join(' → ')}</span>`
      : '';
    const waitingPill = duelState.waitingBannerMsg
      ? `<span class="mdd-waiting-pill">${esc(duelState.waitingBannerMsg)}</span>`
      : '';
    let spotHtml = '';
    if (duelState.spotlight) {
      const sp = duelState.spotlight;
      let spCode = sp.code;
      let spIsBack = Boolean(sp.isBack);
      let spTitle = sp.title;
      // 若為本機觀戰者觀看私密抽牌/裡側除外特寫，自動遮蔽卡名與卡圖！
      if (isSpec && sp.privateForOcgTeam !== undefined && sp.privateForOcgTeam !== null) {
        spCode = 0;
        spIsBack = true;
        spTitle = sp.publicTitle || sp.title;
      }
      const spCls = sp.kind === 'chain' ? 'is-chain-spot' : (sp.kind === 'opp' ? 'is-opp-spot' : '');
      const thumb = spIsBack
        ? '<div class="mdd-spot-thumb"><div class="mdd-card-back"></div></div>'
        : (spCode > 0
          ? `<div class="mdd-spot-thumb"><img class="mdd-card-img" src="${getCardPrimaryImg(spCode)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${spCode})"></div>`
          : '');
      spotHtml = `
        <div class="mdd-spotlight-bar ${spCls}">
          ${thumb}
          <span class="mdd-spot-badge">${esc(sp.badge)}</span>
          <span class="mdd-spot-title">${esc(spTitle)}</span>
        </div>
      `;
    }
    const lingeringBanner = (duelState.lingeringCardCodes && duelState.lingeringCardCodes.length > 0)
      ? `<span class="mdd-lingering-pill">${t('本回合持續適用中', '本回合持续适用中')}：${duelState.lingeringCardCodes.map(cid => getCardNameByCode(cid)).join('、')}</span>`
      : '';
    const hasActiveBanner = Boolean(lingeringBanner || chainBanner || waitingPill || spotHtml);
    bannerEl.classList.toggle('is-visible', hasActiveBanner);
    bannerEl.innerHTML = hasActiveBanner
      ? `${lingeringBanner}${chainBanner}${waitingPill}${spotHtml}`
      : '';

    // 3. 5x7 鏡像決鬥盤（點擊右側金色圓圈開啟獨立階段調整視窗，不壓縮場地）
    const boardEl = document.getElementById('mddBoard');
    const idle = boardInteractive ? duelState.openIdleCmd : null;
    const bat = boardInteractive ? duelState.openBattleCmd : null;
    const canBp = Boolean(idle && idle.to_bp);
    const canMp2 = Boolean(bat && bat.to_m2);
    const canEp = Boolean((idle && idle.to_ep) || (bat && bat.to_ep));
    const hasPhaseAct = canBp || canMp2 || canEp;

    const turnOwnerLabel = isSpec
      ? `${esc(getPlayerName(duelState.turnPlayer))}`
      : (duelState.turnPlayer === 0 ? t('我方回合', '我方回合') : t('對手回合', '对手回合'));

    const centerPhaseHudHtml = `
      <div class="mdd-center-hud ${duelState.turnPlayer === 0 ? 'turn-self' : 'turn-opp'} ${hasPhaseAct ? 'has-phase-act' : ''}" id="mddCenterPhaseEmblem" role="button" tabindex="0" title="${t('點擊開啟階段調整視窗', '点击开启阶段调整视窗')}">
        <span class="mdd-emblem-turn">TURN ${duelState.turnNumber}</span>
        <strong class="mdd-emblem-phase">${esc(duelState.phase)}</strong>
        <span class="mdd-emblem-who">${turnOwnerLabel}</span>
      </div>
    `;

    boardEl.innerHTML = [
      // Row 1: 電腦(自己) 後場列
      renderPileCellHtml(1, 'deck', t('牌組', '卡组'), playableMap),
      renderSingleSlotCellHtml(1, 'stz', 4, 'S5', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'stz', 3, 'S4', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'stz', 2, 'S3', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'stz', 1, 'S2', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'stz', 0, 'S1', playableMap, linkedSlots),
      renderPileCellHtml(1, 'extra', t('額外', '额外'), playableMap),

      // Row 2: 電腦(自己) 怪獸列
      renderPileCellHtml(1, 'gy', t('墓地', '墓地'), playableMap),
      renderSingleSlotCellHtml(1, 'mmz', 4, 'M5', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'mmz', 3, 'M4', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'mmz', 2, 'M3', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'mmz', 1, 'M2', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'mmz', 0, 'M1', playableMap, linkedSlots),
      renderSingleSlotCellHtml(1, 'field', 0, t('場地', '场地'), playableMap, linkedSlots),

      // Row 3: 中央共用列（EMZ1 與 EMZ2 置中 + 中央水平分隔線 + 右側金色圓形回合／階段鈕，比照 Master Duel 橫式場地）
      renderPileCellHtml(1, 'banished', t('除外', '除外'), playableMap),
      '<div class="mdd-cell-spacer mdd-midline-seg"></div>',
      renderSingleSlotCellHtml(0, 'emz', 0, 'EMZ 1', playableMap, linkedSlots),
      '<div class="mdd-cell-spacer mdd-midline-seg is-center-gap"></div>',
      renderSingleSlotCellHtml(0, 'emz', 1, 'EMZ 2', playableMap, linkedSlots),
      centerPhaseHudHtml,
      renderPileCellHtml(0, 'banished', t('除外', '除外'), playableMap),

      // Row 4: 玩家 怪獸列
      renderSingleSlotCellHtml(0, 'field', 0, t('場地', '场地'), playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'mmz', 0, 'M1', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'mmz', 1, 'M2', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'mmz', 2, 'M3', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'mmz', 3, 'M4', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'mmz', 4, 'M5', playableMap, linkedSlots),
      renderPileCellHtml(0, 'gy', t('墓地', '墓地'), playableMap),

      // Row 5: 玩家 後場列
      renderPileCellHtml(0, 'extra', t('額外', '额外'), playableMap),
      renderSingleSlotCellHtml(0, 'stz', 0, 'S1 · P', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'stz', 1, 'S2', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'stz', 2, 'S3', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'stz', 3, 'S4', playableMap, linkedSlots),
      renderSingleSlotCellHtml(0, 'stz', 4, 'S5 · P', playableMap, linkedSlots),
      renderPileCellHtml(0, 'deck', t('牌組', '卡组'), playableMap)
    ].join('');

    // 3.5 行動版快速檢視已選卡片橫條 (手機模式下點卡即可一鍵開啟完整效果)
    const peekBar = document.getElementById('mddMobilePeekBar');
    if (peekBar) {
      const selInst = (!previewCardCode && selectedInstId) ? duelState.cards[selectedInstId] : null;
      const selPub = selInst && isCardPublicToPlayer(selInst);
      const selCode = previewCardCode || (selPub ? selInst.cardId : 0);
      if (selCode > 0) {
        const selMeta = getCardMeta(selCode);
        const selName = getCardNameByCode(selCode);
        const statHint = selMeta && (selMeta.data.type & 0x1)
          ? (selMeta.data.isLink ? `LINK-${selMeta.data.level} · ATK ${selInst ? selInst.atk : selMeta.data.atk}` : `ATK ${selInst ? selInst.atk : selMeta.data.atk} / DEF ${selInst ? selInst.def : selMeta.data.def}`)
          : (selMeta ? (isTw() ? selMeta.zh_tw.typesStr : selMeta.zh_cn.typesStr) : 'TOKEN');
        peekBar.innerHTML = `
          <div class="mdd-peek-left">
            <img class="mdd-peek-thumb" src="${getCardPrimaryImg(selCode)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${selCode})">
            <div class="mdd-peek-meta">
              <strong class="mdd-peek-name">${esc(selName)}</strong>
              <span class="mdd-peek-sub">${esc(statHint || '')}</span>
            </div>
          </div>
          <button type="button" class="mdd-btn mdd-btn-sm mdd-btn-primary" id="mddPeekOpenDetailBtn">${t('查看效果', '查看效果')}</button>
        `;
      } else {
        peekBar.innerHTML = `
          <span class="mdd-peek-placeholder">${t('點選場上或手牌卡片可檢視效果與發動指令', '点选场上或手卡卡片可检视效果与发动指令')}</span>
        `;
      }
    }

    // 4. 玩家 HUD（左下 LP ＋ 右下通召權與連鎖開關；階段切換統一點擊中央金色圓圈跳出獨立視窗）
    const p0ShowLp = vfxDisplayedLp[0];
    const p0Pct = Math.max(0, Math.min(100, (p0ShowLp / 8000) * 100));
    const nsUsed = duelState.normalSummonUsedThisTurn[0];
    const botAvatarTxt = isSpec ? 'P1' : 'YOU';
    document.getElementById('mddHudSelf').innerHTML = `
      <div class="mdd-lp-card ${duelState.turnPlayer === 0 ? 'is-turn' : ''}" id="mddLpCard0">
        <div class="mdd-avatar avatar-self">${botAvatarTxt}</div>
        <div class="mdd-lp-meta">
          <div class="mdd-lp-top">
            <span class="mdd-pname">${esc(getPlayerName(0))}</span>
            <strong class="mdd-lp-num ${p0ShowLp <= 2000 ? 'is-low' : ''}" id="mddLpNum0">LP ${p0ShowLp}</strong>
          </div>
          <div class="mdd-lp-bar"><div class="mdd-lp-fill fill-self" id="mddLpFill0" style="width:${p0Pct}%"></div></div>
        </div>
      </div>

      <div class="mdd-self-right-ctrls">
        ${isSpec ? `
          <span class="mdd-spectator-pill">${t('即時觀戰中 · 點擊卡片檢視效果', '即时观战中 · 点击卡片检视效果')}</span>
        ` : `
          <span class="mdd-ns-pill ${nsUsed ? 'is-used' : ''}">${t('通召權', '通召权')}：${nsUsed ? t('已用', '已用') : t('可用', '可用')}</span>
          <button type="button" class="mdd-chain-btn mode-${duelState.chainToggle.toLowerCase()}" id="mddChainToggleBtn" title="${t('點擊切換連鎖詢問模式：AUTO (對手動作與誘發時詢問) / ON (所有時點皆詢問) / OFF (略過選發連鎖)', '点击切换连锁询问模式：AUTO / ON / OFF')}">
            ${t('連鎖', '连锁')}：${duelState.chainToggle}
          </button>
        `}
      </div>
    `;

    // 5. 玩家底部手牌列（比照 Master Duel 貼齊底緣微扇形弧度；觀戰模式下自動以卡背遮蔽非公開手牌）
    const handEl = document.getElementById('mddSelfHand');
    const selfTotal = p0.zones.hand.length;
    handEl.classList.toggle('is-crowded', selfTotal >= 7);
    handEl.innerHTML = p0.zones.hand.map((hid, hIdx) => {
      const hc = duelState.cards[hid];
      const pub = isCardPublicToPlayer(hc);
      const acts = playableMap.get(hid) || [];
      const isPlayable = boardInteractive && acts.length > 0;
      const showPop = floatingMenuInstId === hid && isPlayable;
      const edgeCls = hIdx === 0 ? 'pop-align-left' : (hIdx === selfTotal - 1 && selfTotal >= 4 ? 'pop-align-right' : '');
      const off = hIdx - (selfTotal - 1) / 2;
      const rot = Math.max(-9, Math.min(9, off * 2.1)).toFixed(2);
      const archY = Math.min(14, off * off * 1.35).toFixed(1);
      const cardFaceHtml = pub
        ? `<img class="mdd-card-img" src="${getCardPrimaryImg(hc.cardId)}" alt="${esc(getCardNameByCode(hc.cardId))}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${hc.cardId})">`
        : '<div class="mdd-card-back"></div>';
      return `
        <div class="mdd-hand-card-wrap ${selectedInstId === hid || showPop ? 'is-raised' : ''}">
          ${showPop ? `<div class="mdd-action-popover is-hand-pop ${edgeCls}">
            ${acts.map((a, idx) => `<button type="button" class="mdd-pop-btn" data-dact-inst="${hid}" data-dact-idx="${idx}">${esc(a.label)}</button>`).join('')}
            <button type="button" class="mdd-pop-btn mdd-pop-inspect-btn" data-dinspect-inst="${hid}">${t('查看效果', '查看效果')}</button>
          </div>` : ''}
          <div class="mdd-card mdd-hand-card ${isPlayable ? 'is-playable' : ''} ${selectedInstId === hid ? 'is-selected' : ''}" data-dcard="${hid}" style="--fan-rot:${rot}deg;--fan-y:${archY}px;">
            <div class="mdd-card-frame">
              ${cardFaceHtml}
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (duelState.winner !== null && duelState.winner !== undefined) {
      centerPhaseMenuOpen = false;
      mobileSidebarOpen = false;
      const sbWin = document.getElementById('mddSidebar');
      const bdWin = document.getElementById('mddSideBackdrop');
      if (sbWin) sbWin.classList.remove('mobile-open');
      if (bdWin) bdWin.classList.remove('active');
    }
    renderPhaseModal({ isSpec, canBp, canMp2, canEp, turnOwnerLabel });
    bindBoardAndHandEvents(playableMap);
    syncRollingLpVisuals();
    renderChainRingsOverlay();
    syncPendingVfxEvent();
    renderSidebar();
    renderZoneViewerModal(playableMap);
    renderPromptModal();
  }

  function renderPhaseModal({ isSpec, canBp, canMp2, canEp, turnOwnerLabel }) {
    const modal = document.getElementById('mddPhaseModal');
    if (!modal || !duelState) return;
    if (!centerPhaseMenuOpen) {
      modal.classList.remove('active');
      modal.innerHTML = '';
      return;
    }
    const hasAnyJump = !isSpec && (canBp || canMp2 || canEp);
    modal.classList.add('active');
    modal.innerHTML = `
      <div class="mdd-modal mdd-phase-modal">
        <div class="mdd-modal-head">
          <div>
            <h3>${t('階段切換', '阶段切换')} · TURN ${duelState.turnNumber}</h3>
            <span class="mdd-phase-modal-sub">${turnOwnerLabel} · ${t('目前階段', '当前阶段')}：<strong>${esc(duelState.phase)}</strong></span>
          </div>
          <button type="button" class="mdd-modal-close" id="mddBtnClosePhaseModal" aria-label="Close">✕</button>
        </div>
        <div class="mdd-phase-modal-body">
          <div class="mdd-phase-track-bar mdd-phase-modal-track">
            ${PHASES.map(ph => {
              const jumpable = !isSpec && ((ph === 'BP' && canBp) || (ph === 'MP2' && canMp2) || (ph === 'EP' && canEp));
              return `<button type="button" class="mdd-ph-step ${duelState.phase === ph ? 'is-cur' : ''} ${jumpable ? 'is-jumpable' : ''}" ${jumpable ? `data-dphase="${ph}"` : 'disabled'}>${ph}</button>`;
            }).join('')}
          </div>
          ${hasAnyJump ? `
            <div class="mdd-phase-modal-actions">
              ${canBp ? `<button type="button" class="mdd-ph-act-btn btn-bp" data-dphase="BP">${t('進入戰鬥階段 (BP)', '进入战斗阶段 (BP)')}</button>` : ''}
              ${canMp2 ? `<button type="button" class="mdd-ph-act-btn" data-dphase="MP2">${t('進入主要階段 2 (MP2)', '进入主要阶段 2 (MP2)')}</button>` : ''}
              ${canEp ? `<button type="button" class="mdd-ph-act-btn btn-ep" data-dphase="EP">${t('結束回合 (EP)', '结束回合 (EP)')}</button>` : ''}
            </div>
          ` : `
            <div class="mdd-phase-modal-hint">
              ${isSpec
                ? t('目前為觀戰模式，僅顯示目前階段進度。', '当前为观战模式，仅显示当前阶段进度。')
                : t('目前為對手回合或效果處理中，暫無法切換階段。', '当前为对手回合或效果处理中，暂无法切换阶段。')}
            </div>
          `}
        </div>
      </div>
    `;
    modal.onclick = (e) => {
      if (e.target === modal) {
        centerPhaseMenuOpen = false;
        renderAll();
      }
    };
    const closeBtn = document.getElementById('mddBtnClosePhaseModal');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        centerPhaseMenuOpen = false;
        renderAll();
      });
    }
  }

  function bindBoardAndHandEvents(playableMap) {
    const root = document.getElementById('mdDuelRoot');
    const chainBtn = document.getElementById('mddChainToggleBtn');
    if (chainBtn) {
      chainBtn.addEventListener('click', () => {
        const order = ['AUTO', 'ON', 'OFF'];
        duelState.chainToggle = order[(order.indexOf(duelState.chainToggle) + 1) % order.length];
        if (roomHostCtx && roomHostCtx.teamChainToggles && !duelState.isSpectator) {
          roomHostCtx.teamChainToggles[duelState.humanP] = duelState.chainToggle;
        } else if (remoteGuestBridge && !duelState.isSpectator) {
          remoteGuestBridge.sendToHost({ type: 'SET_CHAIN_TOGGLE', mode: duelState.chainToggle });
        }
        renderAll();
      });
    }

    const openMobileDetailDrawer = () => {
      mobileSidebarOpen = true;
      activeSidebarTab = 'detail';
      const sb = document.getElementById('mddSidebar');
      const bd = document.getElementById('mddSideBackdrop');
      if (sb) sb.classList.add('mobile-open');
      if (bd) bd.classList.add('active');
      renderSidebar();
    };

    const peekBar = document.getElementById('mddMobilePeekBar');
    if (peekBar && peekBar.querySelector('.mdd-peek-left')) {
      peekBar.onclick = (e) => {
        e.stopPropagation();
        openMobileDetailDrawer();
      };
    } else if (peekBar) {
      peekBar.onclick = null;
    }
    const peekBtn = document.getElementById('mddPeekOpenDetailBtn');
    if (peekBtn) {
      peekBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openMobileDetailDrawer();
      });
    }

    const centerEmblem = document.getElementById('mddCenterPhaseEmblem');
    if (centerEmblem) {
      centerEmblem.addEventListener('click', (e) => {
        e.stopPropagation();
        floatingMenuInstId = null;
        centerPhaseMenuOpen = !centerPhaseMenuOpen;
        renderAll();
      });
    }

    root.querySelectorAll('[data-dinspect-inst]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedInstId = btn.dataset.dinspectInst;
        const inspectedInst = duelState.cards[selectedInstId];
        previewCardCode = 0;
        activeSidebarTab = 'detail';
        lastInspectedCode = (inspectedInst && isCardPublicToPlayer(inspectedInst)) ? inspectedInst.cardId : 0;
        floatingMenuInstId = null;
        openMobileDetailDrawer();
        renderAll();
      });
    });

    root.querySelectorAll('[data-dphase]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isWaitingBoardDecision() || duelState.isSpectator) return;
        const target = btn.dataset.dphase;
        centerPhaseMenuOpen = false;
        if (duelState.phaseResponses && duelState.phaseResponses[target]) {
          resolveActivePrompt(duelState.phaseResponses[target]);
          return;
        }
        if (!ocgMod) return;
        const { OcgResponseType, SelectIdleCMDAction, SelectBattleCMDAction } = ocgMod;
        if (currentPrompt.kind === 'board_idle') {
          if (target === 'BP') {
            resolveActivePrompt({ type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_BP, index: 0 });
          } else if (target === 'EP') {
            resolveActivePrompt({ type: OcgResponseType.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_EP, index: 0 });
          }
        } else if (currentPrompt.kind === 'board_battle') {
          if (target === 'MP2') {
            resolveActivePrompt({ type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_M2, index: 0 });
          } else if (target === 'EP') {
            resolveActivePrompt({ type: OcgResponseType.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_EP, index: 0 });
          }
        }
      });
    });

    root.querySelectorAll('[data-dpile]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const [sStr, zone] = el.dataset.dpile.split(':');
        const side = Number(sStr);
        if (zone === 'extra' && (side === 1 || duelState.isSpectator) && duelState.players[side].extraFaceUpCount === 0) {
          toast(t('裡側額外牌組為非公開資訊', '里侧额外卡组为非公开资讯'));
          return;
        }
        zoneViewer = { side, zone, selectedId: null };
        renderZoneViewerModal(playableMap);
      });
    });

    root.querySelectorAll('[data-dcard]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.dataset.dcard;
        const clickedInst = duelState.cards[id];
        selectedInstId = id;
        previewCardCode = 0;
        activeSidebarTab = 'detail';
        lastInspectedCode = (clickedInst && isCardPublicToPlayer(clickedInst)) ? clickedInst.cardId : 0;
        const acts = (clickedInst && clickedInst.controller === 0) ? (playableMap.get(id) || []) : [];
        if (isWaitingBoardDecision() && acts.length > 0 && !promptFieldPeekMode) {
          floatingMenuInstId = floatingMenuInstId === id ? null : id;
        } else {
          floatingMenuInstId = null;
          // 若玩家在自由時點點擊自己魔陷區的覆蓋卡（陷阱或速攻魔法）卻尚無可執行動作，即時提示規則原因！
          if (isWaitingBoardDecision() && !promptFieldPeekMode && clickedInst && clickedInst.controller === 0 && clickedInst.zone === 'stz' && !clickedInst.isFaceUp) {
            const locKey = makeLocKey(clickedInst.ocgController, clickedInst.ocgLocation, clickedInst.ocgSequence, -1);
            const setTurn = duelState.setTurnByLocKey.get(locKey);
            const cName = getCardNameByCode(clickedInst.cardId);
            if (setTurn === duelState.turnNumber) {
              toast(`「${cName}」${t('為本回合剛覆蓋的陷阱／速攻魔法，依規則需至下個回合（對方回合起）滿足條件時才能發動！', '为本回合刚盖放的陷阱／速攻魔法，依规则需至下个回合（对方回合起）满足条件时才能发动！')}`);
            } else {
              toast(`「${cName}」${t('目前尚未滿足發動條件或時點；當對手行動或符合條件時將自動跳出連鎖詢問！', '目前尚未满足发动条件或时点；当对手行动或符合条件时将自动跳出连锁询问！')}`);
            }
          }
          // 無操作選單（例如對手卡片、非可發動卡片或觀戰模式）時，直接跳出獨立「卡片詳情」視窗看完整效果（不壓縮場地）
          openMobileDetailDrawer();
        }
        renderAll();
      });
      // 右鍵點擊任意卡片（包含可發動卡）可直接跳出卡片詳情視窗
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = el.dataset.dcard;
        const clickedInst = duelState.cards[id];
        selectedInstId = id;
        previewCardCode = 0;
        activeSidebarTab = 'detail';
        lastInspectedCode = (clickedInst && isCardPublicToPlayer(clickedInst)) ? clickedInst.cardId : 0;
        floatingMenuInstId = null;
        openMobileDetailDrawer();
        renderAll();
      });
    });

    root.querySelectorAll('[data-dact-inst]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const instId = btn.dataset.dactInst;
        const idx = Number(btn.dataset.dactIdx);
        const acts = playableMap.get(instId) || [];
        const act = acts[idx];
        floatingMenuInstId = null;
        if (act && act.response && isWaitingBoardDecision()) {
          resolveActivePrompt(act.response);
        } else {
          renderAll();
        }
      });
    });
  }

  function renderStructuredDetailSectionHtml(meta, section = 'monster', instSide = null) {
    const lang = isTw() ? 'zh_tw' : 'zh_cn';
    const rawFallback = section === 'pendulum'
      ? (lang === 'zh_tw' ? meta.zh_tw.pdesc : meta.zh_cn.pdesc)
      : (lang === 'zh_tw' ? meta.zh_tw.desc : meta.zh_cn.desc);
    const parsed = analyzeSectionClausesFallback(meta, section, lang);
    if (!parsed || !parsed.clauses || parsed.clauses.length === 0) {
      return `<div class="mdd-detail-txt">${esc((rawFallback || '').trim())}</div>`;
    }
    const hCounts = new Map();
    for (const k of ((duelState && duelState.turnUsedHoptKeys) || [])) {
      hCounts.set(k, (hCounts.get(k) || 0) + 1);
    }
    const dSet = new Set((duelState && duelState.duelUsedDoptKeys) || []);
    const checkSide = (instSide === 0 || instSide === 1) ? instSide : 0;

    const bannersHtml = (parsed.optBanners || []).map(b =>
      `<div class="mdd-opt-banner">${esc(b)}</div>`
    ).join('');
    const reqHtml = parsed.summonReq
      ? `<div class="mdd-opt-req-line">${esc(parsed.summonReq)}</div>`
      : '';
    const notesHtml = (parsed.headerNotes || []).map(n =>
      `<div class="mdd-opt-req-line">${esc(n)}</div>`
    ).join('');

    const clausesHtml = (parsed.clauses || []).map(cl => {
      const sym = cl.symbol || '';
      const isDoptUsed = cl.optKind === 'dopt' && dSet.has(`${checkSide}:${meta.id}:${sym || 'ALL'}`);
      const hKey = `${checkSide}:${meta.id}:${cl.optKind === 'hopt_shared' ? 'SHARED' : (sym || 'ALL')}`;
      const usedCount = hCounts.get(hKey) || 0;
      const maxUses = cl.optKind === 'hopt_multi' ? (Number(cl.optMaxUses) || 2) : 1;
      const isHoptExhausted = ['hopt', 'hopt_card_act', 'hopt_shared', 'hopt_multi'].includes(cl.optKind) && usedCount >= maxUses;
      const isHoptPartial = cl.optKind === 'hopt_multi' && usedCount > 0 && usedCount < maxUses;
      const usedPill = isDoptUsed
        ? `<span class="mdd-opt-used-pill">${t('本局已用', '本局已用')}</span>`
        : (isHoptExhausted
          ? `<span class="mdd-opt-used-pill">${cl.optKind === 'hopt_multi' ? t(`本回合已用 (${usedCount}/${maxUses})`, `本回合已用 (${usedCount}/${maxUses})`) : t('本回合已用', '本回合已用')}</span>`
          : (isHoptPartial
            ? `<span class="mdd-opt-tag is-sopt">${t(`已用 ${usedCount}/${maxUses}`, `已用 ${usedCount}/${maxUses}`)}</span>`
            : ''));

      const bulletsHtml = (cl.bullets && cl.bullets.length > 0)
        ? `<div class="mdd-clause-bullets">${cl.bullets.map(b => `
            <div class="mdd-clause-bullet">
              ${b.optLabel ? `<span class="mdd-opt-tag ${b.optCss || 'is-hopt'}" style="margin-right:4px;">${esc(b.optLabel)}</span>` : ''}
              <span>● ${esc(b.dispBody)}</span>
            </div>
          `).join('')}</div>`
        : '';

      return `
        <div class="mdd-clause-item ${(isHoptExhausted || isDoptUsed) ? 'is-hopt-used' : ''}">
          <div class="mdd-clause-head">
            ${sym ? `<span class="mdd-clause-num">${esc(sym)}</span>` : ''}
            ${cl.optLabel ? `<span class="mdd-opt-tag ${cl.optCss || 'is-none'}">${esc(cl.optLabel)}</span>` : ''}
            ${usedPill}
          </div>
          ${cl.dispBody ? `<div class="mdd-clause-body">${esc(cl.dispBody)}</div>` : ''}
          ${bulletsHtml}
        </div>
      `;
    }).join('');

    return `${bannersHtml}${reqHtml}${notesHtml}<div class="mdd-clause-list">${clausesHtml}</div>`;
  }

  function buildCardDetailBodyHtml(inst, fallbackCode = 0) {
    const targetCode = Number(fallbackCode || (inst && isCardPublicToPlayer(inst) ? inst.cardId : 0));
    if (!inst && !targetCode) {
      return `<div class="mdd-empty-note">${t('點擊任一張卡片可檢視效果、即時數值與超量素材。', '点击任一张卡片可检视效果、即时数值与超量素材。')}</div>`;
    }
    if (inst && !fallbackCode && !isCardPublicToPlayer(inst)) {
      return `
        <div class="mdd-detail-hidden">
          <div class="mdd-hidden-back"><div class="mdd-card-back"></div></div>
          <strong>${t('非公開資訊卡片', '非公开资讯卡片')}</strong>
          <p>${t('此卡片為對手裡側表示或非公開卡片，翻開前無法檢視內容。', '此卡片为对手里侧表示或非公开卡片，翻开前无法检视内容。')}</p>
        </div>
      `;
    }
    if (inst && inst.isToken && !getCardMeta(targetCode)) {
      return `
        <div class="mdd-detail-title">${esc(getCardNameByCode(targetCode))}</div>
        <div class="mdd-detail-chips"><span>TOKEN</span><span>LV ${inst.level}</span><span>ATK ${inst.atk} / DEF ${inst.def}</span></div>
      `;
    }
    const meta = getCardMeta(targetCode);
    const langObj = meta ? (isTw() ? meta.zh_tw : meta.zh_cn) : null;
    if (!langObj) {
      return `<div class="mdd-empty-note">${t('查無此卡片詳細資料', '查无此卡片详细资料')}</div>`;
    }
    const liveAtk = inst ? inst.atk : (meta.data && meta.data.atk >= 0 ? meta.data.atk : '?');
    const liveDef = inst ? inst.def : (meta.data && meta.data.def >= 0 ? meta.data.def : '?');
    const liveLv = inst ? inst.level : (meta.data ? meta.data.level : 0);
    const ovHtml = inst && inst.overlays && inst.overlays.length > 0
      ? `<div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('疊放超量素材', '叠放超量素材')} (${inst.overlays.length})</div><div class="mdd-detail-txt">${inst.overlays.map(c => `● ${esc(getCardNameByCode(c))}`).join('\n')}</div></div>`
      : '';
    const instSide = inst ? inst.controller : null;

    return `
      <div class="mdd-detail-head">
        <img class="mdd-detail-img" src="${getCardPrimaryImg(meta.id)}" alt="${esc(langObj.name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${meta.id})">
        <div style="min-width:0;flex:1;">
          <div class="mdd-detail-title">${esc(langObj.name)}</div>
          <div class="mdd-detail-sub">${esc(langObj.typesStr || '')}</div>
          ${meta.data.type & 0x1 ? `<div class="mdd-detail-chips"><span>${meta.data.isLink ? `LINK-${meta.data.level}` : `${meta.data.type & 0x800000 ? 'RANK' : 'LV'} ${liveLv}`}</span><span>ATK ${liveAtk}${meta.data.isLink ? '' : ` / DEF ${liveDef}`}</span></div>` : ''}
        </div>
      </div>
      ${ovHtml}
      ${langObj.pdesc ? `<div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('靈擺效果', '灵摆效果')}</div>${renderStructuredDetailSectionHtml(meta, 'pendulum', instSide)}</div>` : ''}
      <div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('卡片效果', '卡片效果')}</div>${renderStructuredDetailSectionHtml(meta, 'monster', instSide)}</div>
    `;
  }

  function renderZoneViewerModal(playableMap) {
    const backdrop = document.getElementById('mddZoneModal');
    if (!backdrop) return;
    if (!zoneViewer || !duelState) {
      backdrop.classList.remove('active');
      backdrop.innerHTML = '';
      return;
    }
    const { side, zone } = zoneViewer;
    const p = duelState.players[side];
    let list = zone === 'extra' ? p.zones.extra.slice() : p.zones[zone].slice().reverse();
    if ((side === 1 || duelState.isSpectator) && zone === 'extra') {
      list = list.filter(id => duelState.cards[id] && duelState.cards[id].extraFaceUp);
    }
    // 將可發動/可特召的卡片排到最前方，方便一鍵點選！
    if (side === 0 && !duelState.isSpectator && isWaitingBoardDecision()) {
      list.sort((a, b) => ((playableMap.has(b) ? 1 : 0) - (playableMap.has(a) ? 1 : 0)));
    }

    if (!zoneViewer.selectedId || !list.includes(zoneViewer.selectedId)) {
      zoneViewer.selectedId = list[0] || null;
      if (zoneViewer.selectedId) {
        selectedInstId = zoneViewer.selectedId;
        previewCardCode = 0;
      }
    }

    const activeInst = zoneViewer.selectedId ? duelState.cards[zoneViewer.selectedId] : null;
    const activeActs = (activeInst && side === 0 && isWaitingBoardDecision()) ? (playableMap.get(zoneViewer.selectedId) || []) : [];

    const zTitle = zone === 'extra' ? t('額外牌組', '额外卡组') : (zone === 'gy' ? t('墓地', '墓地') : t('除外區', '除外区'));
    const tilesHtml = list.length === 0
      ? `<div class="mdd-empty-note">${t('此區域目前沒有公開卡片', '此区域目前没有公开卡片')}</div>`
      : list.map(id => {
          const c = duelState.cards[id];
          const pub = isCardPublicToPlayer(c);
          const acts = (side === 0 && isWaitingBoardDecision()) ? (playableMap.get(id) || []) : [];
          const isInspectSel = id === zoneViewer.selectedId;
          const name = pub ? getCardNameByCode(c.cardId) : t('裡側除外卡片', '里侧除外卡片');
          return `
            <div class="mdd-zone-tile ${acts.length > 0 ? 'is-playable' : ''} ${isInspectSel ? 'is-active-inspect' : ''}" data-zview-card="${id}">
              <div class="mdd-zone-thumb">
                ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.cardId})">` : '<div class="mdd-card-back"></div>'}
                ${c.extraFaceUp ? `<span class="mdd-tag tag-ov">${t('表側', '表侧')}</span>` : ''}
              </div>
              <div class="mdd-zone-name">${esc(name)}</div>
              ${acts.map((a, aIdx) => `<button type="button" class="mdd-btn mdd-btn-sm mdd-btn-primary" style="width:100%;" data-zv-act="${id}:${aIdx}">${esc(a.label)}</button>`).join('')}
            </div>
          `;
        }).join('');

    const detailPaneHtml = list.length > 0 ? `
      <div class="mdd-zone-detail-pane" id="mddZoneDetailPane">
        <div class="mdd-zone-detail-scroll">
          ${buildCardDetailBodyHtml(activeInst, 0)}
        </div>
        ${activeActs.length > 0 ? `
          <div class="mdd-zone-detail-acts">
            ${activeActs.map((a, aIdx) => `<button type="button" class="mdd-btn mdd-btn-primary" style="flex:1;" data-zv-act="${zoneViewer.selectedId}:${aIdx}">${esc(a.label)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    ` : '';

    backdrop.classList.add('active');
    backdrop.innerHTML = `
      <div class="mdd-modal mdd-zone-modal-wide">
        <div class="mdd-modal-head">
          <strong>${esc(getPlayerName(side))} — ${esc(zTitle)} (${list.length})</strong>
          <button type="button" class="mdd-close-x" id="mddCloseZoneBtn">✕</button>
        </div>
        <div class="mdd-modal-body mdd-zone-inspector-body ${list.length > 0 ? 'has-detail' : ''}">
          <div class="mdd-zone-list-pane">
            <div class="mdd-zone-grid">${tilesHtml}</div>
          </div>
          ${detailPaneHtml}
        </div>
      </div>
    `;

    document.getElementById('mddCloseZoneBtn').addEventListener('click', () => {
      zoneViewer = null;
      renderZoneViewerModal(playableMap);
    });
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        zoneViewer = null;
        renderZoneViewerModal(playableMap);
      }
    };
    backdrop.querySelectorAll('[data-zview-card]').forEach(tile => {
      tile.addEventListener('click', () => {
        const pickedId = tile.dataset.zviewCard;
        zoneViewer.selectedId = pickedId;
        selectedInstId = pickedId;
        previewCardCode = 0;
        renderSidebar();
        renderZoneViewerModal(playableMap);
      });
    });
    backdrop.querySelectorAll('[data-zv-act]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const [id, idxStr] = btn.dataset.zvAct.split(':');
        const acts = playableMap.get(id) || [];
        const act = acts[Number(idxStr)];
        zoneViewer = null;
        renderZoneViewerModal(playableMap);
        if (act && act.response && isWaitingBoardDecision()) {
          resolveActivePrompt(act.response);
        }
      });
    });
  }

  // ================= Master Duel 互動決策彈窗渲染 =================
  function renderPromptModal() {
    const backdrop = document.getElementById('mddPromptModal');
    if (!backdrop || !duelState) return;

    // 1. 勝負結算電影級橫幅
    if (duelState.winner !== null) {
      backdrop.classList.remove('is-vs-loading-screen', 'is-field-peek');
      const isRoom = Boolean(duelState.isRoomMode);
      const isSpec = Boolean(duelState.isSpectator);
      const won = duelState.winner === 0;
      const draw = duelState.winner === -1;
      const bannerTxt = draw
        ? 'DRAW'
        : (isSpec ? `${getPlayerName(duelState.winner)} WIN` : (won ? 'VICTORY' : 'DEFEAT'));
      const kickerTxt = draw
        ? t('平手收場', '平手收场')
        : (isSpec ? t('決鬥結算', '决斗结算') : (won ? t('決鬥勝利', '决斗胜利') : t('決鬥敗北', '决斗败北')));
      const winSideIdx = draw ? 0 : duelState.winner;
      const emblemCode = Number((duelState.playerCoverIds && duelState.playerCoverIds[winSideIdx]) || 0);
      const st = duelState.stats || { maxSingleDamage: 0, maxChainLength: 0, summonCount: 0 };
      const emblemHtml = emblemCode > 0
        ? `<div class="mdd-finale-art-emblem"><img class="mdd-cutin-art-img" id="mddFinaleArtImg" src="${getCardCroppedArtUrl(emblemCode)}" alt=""></div>`
        : '';

      backdrop.classList.add('active');
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-result-modal is-cinematic ${draw || isSpec || won ? 'is-victory' : 'is-defeat'}">
          <div class="mdd-finale-rays"></div>
          <span class="mdd-finale-kicker">${esc(kickerTxt)}</span>
          <div class="mdd-result-banner">${esc(bannerTxt)}</div>
          ${emblemHtml}
          <div class="mdd-result-sub">${esc(duelState.winReason)}</div>
          <div class="mdd-finale-stats">
            <div class="mdd-finale-stat-card"><span>${t('總回合', '总回合')}</span><strong>${Number(duelState.turnNumber || 1)}</strong></div>
            <div class="mdd-finale-stat-card"><span>${t('最高傷害', '最高伤害')}</span><strong>${Number(st.maxSingleDamage || 0)}</strong></div>
            <div class="mdd-finale-stat-card"><span>${t('最高連鎖', '最高连锁')}</span><strong>CL${Number(st.maxChainLength || 0)}</strong></div>
            <div class="mdd-finale-stat-card"><span>${t('召喚次數', '召唤次数')}</span><strong>${Number(st.summonCount || 0)}</strong></div>
          </div>
          <div class="mdd-result-actions">
            ${isRoom ? `
              <button type="button" class="mdd-btn mdd-btn-primary" id="mddResExitBtn">${t('返回房間大廳', '返回房间大厅')}</button>
            ` : `
              <button type="button" class="mdd-btn" id="mddResExitBtn">${t('返回組牌', '返回组牌')}</button>
              <button type="button" class="mdd-btn mdd-btn-primary" id="mddResAgainBtn">${t('再戰一場', '再战一场')}</button>
            `}
          </div>
        </div>
      `;
      const finImg = document.getElementById('mddFinaleArtImg');
      if (finImg && emblemCode > 0) {
        const fbUrl = getCardPrimaryImg(emblemCode);
        finImg.addEventListener('error', function onFinErr() {
          finImg.removeEventListener('error', onFinErr);
          finImg.classList.add('is-frame-crop');
          finImg.src = fbUrl;
        });
      }
      document.getElementById('mddResExitBtn').addEventListener('click', handleExitButtonClick);
      const againBtn = document.getElementById('mddResAgainBtn');
      if (againBtn) againBtn.addEventListener('click', () => beginFreshDuel());
      return;
    }

    // 自由操作階段不遮擋決鬥盤
    if (!currentPrompt || isWaitingBoardDecision()) {
      backdrop.classList.remove('active', 'is-vs-loading-screen', 'is-field-peek');
      backdrop.innerHTML = '';
      return;
    }

    backdrop.classList.add('active');
    const pr = currentPrompt;
    backdrop.classList.toggle('is-vs-loading-screen', pr.kind === 'loading_wasm');

    const canPeekField = [
      'chain_prompt',
      'confirm_yes_no',
      'pick_cards',
      'pick_unselect_cards',
      'pick_slot',
      'pick_pos',
      'pick_option',
      'pick_tribute',
      'pick_sum',
      'announce_card'
    ].includes(pr.kind);
    backdrop.classList.toggle('is-field-peek', Boolean(canPeekField && promptFieldPeekMode));

    if (canPeekField && promptFieldPeekMode) {
      backdrop.innerHTML = `
        <div class="mdd-field-peek-bar">
          <span>${t('檢視場地模式：可自由點選對手或我方場上、墓地、除外區卡片查看完整效果', '检视场地模式：可自由点选对手或我方场上、墓地、除外区卡片查看完整效果')}</span>
          <button type="button" class="mdd-btn mdd-btn-sm mdd-btn-primary" id="mddResumePromptBtn">${t('返回決策視窗', '返回决策视窗')}</button>
        </div>
      `;
      return;
    }
    const peekFieldBtnHtml = `<button type="button" class="mdd-btn mdd-btn-sm mdd-peek-field-btn" data-dpeek-field="1">${t('檢視場地', '检视场地')}</button>`;

    // 2. file:// 安全限制說明與一鍵本地伺服器啟動教學
    if (pr.kind === 'file_protocol_guide') {
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${t('需透過本地伺服器或 HTTPS 開啟 ygopro-core.wasm 對戰引擎', '需通过本地服务器或 HTTPS 开启 ygopro-core.wasm 对战引擎')}</strong>
            <button type="button" class="mdd-close-x" id="mddGuideCloseX">✕</button>
          </div>
          <div class="mdd-modal-body">
            <div class="mdd-server-guide">
              <div>
                ${t(
                  '100% 全自動對戰模式採用真實 YGOPro 開源規則核心（ygopro-core 編譯之 ocgcore.wasm），並動態從線上腳本庫載入牌組卡片的 .lua 腳本。因瀏覽器安全機制禁止 file:// 直接載入 WebAssembly ES Module，請使用以下任一方式開啟：',
                  '100% 全自动对战模式采用真实 YGOPro 开源规则核心（ygopro-core 编译之 ocgcore.wasm），并动态从线上脚本库加载卡组卡片的 .lua 脚本。因浏览器安全机制禁止 file:// 直接加载 WebAssembly ES Module，请使用以下任一方式开启：'
                )}
              </div>
              <div class="mdd-guide-step">
                <strong>${t('方式一（本機一鍵啟動）', '方式一（本机一键启动）')}：</strong><br>
                ${t('點兩下專案資料夾內的', '双击项目文件夹内的')} <span class="mdd-code-pill">啟動對戰伺服器.bat</span>，${t('系統會自動啟動本地伺服器並開啟', '系统会自动启动本地服务器并开启')} <span class="mdd-code-pill">http://127.0.0.1:8765/index.html</span>。
              </div>
              <div class="mdd-guide-step">
                <strong>${t('方式二（雲端網頁開啟）', '方式二（云端网页开启）')}：</strong><br>
                ${t('部署至 GitHub Pages 等 HTTPS 空間後直接透過網址開啟，無須安裝任何程式。', '部署至 GitHub Pages 等 HTTPS 空间后直接通过网址开启，无须安装任何程序。')}
              </div>
            </div>
          </div>
          <div class="mdd-modal-foot">
            <button type="button" class="mdd-btn" id="mddGuideCopyUrlBtn">${t('複製本地對戰網址', '复制本地对战网址')}</button>
            <button type="button" class="mdd-btn" id="mddGuideSoloBtn">${t('改用離線單人沙盒', '改用离线单人沙盒')}</button>
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddGuideBackBtn">${t('返回組牌', '返回组牌')}</button>
          </div>
        </div>
      `;
      document.getElementById('mddGuideCloseX').addEventListener('click', closeDuelMode);
      document.getElementById('mddGuideBackBtn').addEventListener('click', closeDuelMode);
      document.getElementById('mddGuideSoloBtn').addEventListener('click', () => {
        closeDuelMode();
        if (window.ygoSimulator && typeof window.ygoSimulator.openSolo === 'function') {
          window.ygoSimulator.openSolo();
        }
      });
      document.getElementById('mddGuideCopyUrlBtn').addEventListener('click', () => {
        if (navigator.clipboard) navigator.clipboard.writeText('http://127.0.0.1:8765/index.html');
        toast(t('已複製 http://127.0.0.1:8765/index.html', '已复制 http://127.0.0.1:8765/index.html'));
      });
      return;
    }

    // 3. Master Duel 滿版 VS 對戰進場 Loading 頁面 (支援單人與 P2P 房間雙人自選代表卡圖示)
    if (pr.kind === 'loading_wasm') {
      const pct = Math.max(0, Math.min(100, Number(pr.pct || 0)));
      const sInfo = pr.selfInfo || {
        name: getPlayerName(0),
        deckName: duelState.deckName,
        aceCardId: pr.aceCardId || 0,
        mainTotal: pr.mainTotal || 0,
        extraTotal: pr.extraTotal || 0
      };
      const oInfo = pr.oppInfo || {
        name: getPlayerName(1),
        deckName: duelState.deckName,
        aceCardId: pr.aceCardId || 0,
        mainTotal: pr.mainTotal || 0,
        extraTotal: pr.extraTotal || 0
      };
      const makeCover = (cid) => cid > 0
        ? `<img class="mdd-card-img" src="${getCardPrimaryImg(cid)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${cid})">`
        : '<div class="mdd-card-back"></div>';
      const selfRoleLbl = pr.isSpectator ? 'DUELIST 1 · LIVE' : 'DUELIST · YOU';
      const oppRoleLbl = pr.isRoomMode ? (pr.isSpectator ? 'DUELIST 2 · LIVE' : 'P2P OPPONENT') : 'MIRROR AI · CPU';

      backdrop.innerHTML = `
        <div class="mdd-vs-loading" id="mddVsLoadingScreen">
          <div class="mdd-vs-stage">
            <div class="mdd-vs-fighter is-self">
              <div class="mdd-vs-cover">${makeCover(sInfo.aceCardId)}</div>
              <div class="mdd-vs-info">
                <span class="mdd-vs-role">${selfRoleLbl}</span>
                <strong class="mdd-vs-name">${esc(sInfo.name)}</strong>
                <span class="mdd-vs-deck">${esc(sInfo.deckName)}</span>
                <div class="mdd-vs-pills">
                  <span class="mdd-vs-pill">${t('主牌組', '主卡组')} ${sInfo.mainTotal || 0}</span>
                  <span class="mdd-vs-pill">${t('額外', '额外')} ${sInfo.extraTotal || 0}</span>
                </div>
              </div>
            </div>

            <div class="mdd-vs-center" aria-hidden="true">
              <span class="mdd-vs-letters">VS</span>
            </div>

            <div class="mdd-vs-fighter is-ai">
              <div class="mdd-vs-cover">${makeCover(oInfo.aceCardId)}</div>
              <div class="mdd-vs-info">
                <span class="mdd-vs-role">${oppRoleLbl}</span>
                <strong class="mdd-vs-name">${esc(oInfo.name)}</strong>
                <span class="mdd-vs-deck">${esc(oInfo.deckName)}</span>
                <div class="mdd-vs-pills">
                  ${pr.isRoomMode ? `
                    <span class="mdd-vs-pill">${t('主牌組', '主卡组')} ${oInfo.mainTotal || 0}</span>
                    <span class="mdd-vs-pill">${t('額外', '额外')} ${oInfo.extraTotal || 0}</span>
                  ` : `
                    <span class="mdd-vs-pill">${t('鏡像同牌組', '镜像同卡组')}</span>
                    <span class="mdd-vs-pill">Master Rule 5</span>
                  `}
                </div>
              </div>
            </div>
          </div>

          <div class="mdd-vs-console">
            <div class="mdd-vs-bar-track">
              <div class="mdd-vs-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // 4. 開局擲硬幣決定先後攻（含 P2P 等待對方選擇先後攻畫面）
    if (pr.kind === 'coin_toss_wait') {
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-coin-modal">
          <div class="mdd-modal-head"><strong>${t('決定先攻 / 後攻', '决定先攻 / 后攻')}</strong></div>
          <div class="mdd-modal-body mdd-coin-body">
            <div class="mdd-coin-circle coin-lose">${t('等待', '等待')}</div>
            <div class="mdd-coin-msg">${t('「', '「')}${esc(pr.winnerName || '')}${t('」贏得了擲硬幣，正在選擇先攻或後攻...', '」赢得了掷硬币，正在选择先攻或后攻...')}</div>
          </div>
        </div>
      `;
      return;
    }

    if (pr.kind === 'coin_toss') {
      const oppName = pr.opponentName || getPlayerName(1);
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-coin-modal">
          <div class="mdd-modal-head"><strong>${t('決定先攻 / 後攻', '决定先攻 / 后攻')}</strong></div>
          <div class="mdd-modal-body mdd-coin-body">
            <div class="mdd-coin-circle ${pr.playerWonCoin ? 'coin-win' : 'coin-lose'}">${pr.playerWonCoin ? t('正面', '正面') : t('反面', '反面')}</div>
            <div class="mdd-coin-msg">${pr.playerWonCoin
              ? `${t('你贏得了擲硬幣！請選擇先攻或後攻（對手：', '你赢得了掷硬币！请选择先攻或后攻（对手：')}${esc(oppName)}）`
              : `${esc(oppName)} ${t('贏得了擲硬幣，並選擇了先攻！', '赢得了掷硬币，并选择了先攻！')}`}</div>
            <div class="mdd-coin-btns">
              ${pr.playerWonCoin ? `
                <button type="button" class="mdd-btn mdd-btn-primary" data-coin-first="0">${t('選擇先攻 (Going First)', '选择先攻 (Going First)')}</button>
                <button type="button" class="mdd-btn" data-coin-first="1">${t('選擇後攻 (Going Second)', '选择后攻 (Going Second)')}</button>
              ` : `
                <button type="button" class="mdd-btn mdd-btn-primary" data-coin-first="1">${t('開始決鬥 (DUEL START)', '开始决斗 (DUEL START)')}</button>
              `}
            </div>
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-coin-first]').forEach(btn => {
        btn.addEventListener('click', () => resolveActivePrompt(Number(btn.dataset.coinFirst)));
      });
      return;
    }

    // 5. SELECT_PLACE / SELECT_DISFIELD 選擇格子戰術圖
    if (pr.kind === 'pick_slot') {
      if (!pr._chosen) pr._chosen = [];
      const chosenKeys = new Set(pr._chosen.map(x => x.key));
      const placeByUi = new Map();
      for (const pl of pr.places) {
        const uiKey = `${pl.uiSide}:${pl.uiZone}:${pl.uiSlot}`;
        if (!placeByUi.has(uiKey)) placeByUi.set(uiKey, pl);
      }
      const linked = computeBilateralLinkedSlots();
      const hasOpp = pr.places.some(p => p.uiSide === 1);
      const hasSelfM = pr.places.some(p => p.uiSide === 0 && (p.uiZone === 'mmz' || p.uiZone === 'emz'));
      const hasSelfSt = pr.places.some(p => p.uiSide === 0 && (p.uiZone === 'stz' || p.uiZone === 'field'));

      const makeSlotBtn = (uiSide, uiZone, uiSlot, lbl) => {
        const uiKey = `${uiSide}:${uiZone}:${uiSlot}`;
        const pl = placeByUi.get(uiKey);
        const ok = Boolean(pl) && !chosenKeys.has(pl.key);
        const occId = uiZone === 'emz'
          ? duelState.emz[uiSlot]
          : (uiZone === 'field' ? duelState.players[uiSide].zones.field : duelState.players[uiSide].zones[uiZone][uiSlot]);
        const occ = occId ? duelState.cards[occId] : null;
        const pub = occ && isCardPublicToPlayer(occ);
        const isLnk = uiZone === 'mmz' && linked[uiSide] && linked[uiSide].has(uiSlot);
        return `
          <button type="button" class="mdd-slot-pick ${ok ? 'is-ok' : 'is-off'}" ${ok ? `data-dpick-uikey="${uiKey}"` : 'disabled'}>
            ${occ && pub ? `<img class="mdd-slot-occ-img" src="${getCardPrimaryImg(occ.cardId)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${occ.cardId})">` : ''}
            <span class="mdd-slot-pick-lbl">${esc(lbl)}</span>
            ${ok && isLnk ? `<span class="mdd-slot-badge b-lnk">${t('箭頭指向', '箭头指向')}</span>` : ''}
          </button>
        `;
      };

      const rows = [];
      if (hasOpp) {
        rows.push(`<div class="mdd-slot-section-lbl">${t('對方場地', '对方场地')}</div>`);
        rows.push(`<div class="mdd-slot-pick-row">${[4, 3, 2, 1, 0].map(i => makeSlotBtn(1, 'stz', i, `對手 S${i + 1}`)).join('')}</div>`);
        rows.push(`<div class="mdd-slot-pick-row">${[4, 3, 2, 1, 0].map(i => makeSlotBtn(1, 'mmz', i, `對手 M${i + 1}`)).join('')}</div>`);
      }
      if (hasSelfM || (!hasSelfSt && !hasOpp)) {
        rows.push(`
          <div class="mdd-slot-pick-row">
            <div class="mdd-slot-pick-spacer"></div>
            ${makeSlotBtn(0, 'emz', 0, 'EMZ 1')}
            <div class="mdd-slot-pick-spacer"></div>
            ${makeSlotBtn(0, 'emz', 1, 'EMZ 2')}
            <div class="mdd-slot-pick-spacer"></div>
          </div>
          <div class="mdd-slot-pick-row">${[0, 1, 2, 3, 4].map(i => makeSlotBtn(0, 'mmz', i, `M${i + 1}`)).join('')}</div>
        `);
      }
      if (hasSelfSt) {
        rows.push(`<div class="mdd-slot-pick-row">${[0, 1, 2, 3, 4].map(i => makeSlotBtn(0, 'stz', i, `S${i + 1}`)).join('')}</div>`);
        if (placeByUi.has('0:field:0')) {
          rows.push(`<div class="mdd-slot-pick-row">${makeSlotBtn(0, 'field', 0, t('場地區域', '场地区域'))}</div>`);
        }
      }

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${esc(pr.title)}</strong>
            <div class="mdd-modal-head-right">
              ${pr.count > 1 ? `<span class="mdd-pick-count">${pr._chosen.length} / ${pr.count}</span>` : ''}
              ${peekFieldBtnHtml}
            </div>
          </div>
          <div class="mdd-modal-body"><div class="mdd-slot-pick-map">${rows.join('')}</div></div>
        </div>
      `;
      backdrop.querySelectorAll('[data-dpick-uikey]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pl = placeByUi.get(btn.dataset.dpickUikey);
          if (!pl) return;
          pr._chosen.push(pl);
          if (pr._chosen.length >= pr.count) {
            resolveActivePrompt(pr._chosen.map(x => x.ocgPlace));
          } else {
            renderPromptModal();
          }
        });
      });
      return;
    }

    // 6. SELECT_POSITION 直立攻擊 vs 橫置守備選擇
    if (pr.kind === 'pick_pos') {
      const meta = getCardMeta(pr.code);
      const tok = tokenMetaCache.get(pr.code);
      const atk = meta && meta.data ? (meta.data.atk >= 0 ? meta.data.atk : '?') : (tok ? tok.atk : 0);
      const def = meta && meta.data ? (meta.data.def >= 0 ? meta.data.def : '?') : (tok ? tok.def : 0);
      const colsCls = pr.choices.length >= 4 ? 'cols-4' : (pr.choices.length === 3 ? 'cols-3' : '');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${t('請選擇「', '请选择「')}${esc(pr.cardName)}${t('」的表示形式', '」的表示形式')}</strong>
            ${peekFieldBtnHtml}
          </div>
          <div class="mdd-modal-body">
            <div class="mdd-pos-choices ${colsCls}">
              ${pr.choices.map(ch => {
                const art = ch.facedown
                  ? '<div class="mdd-card-back"></div>'
                  : (meta
                    ? `<img class="mdd-card-img" src="${getCardPrimaryImg(pr.code)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${pr.code})">`
                    : '<div class="mdd-token-face"><span>TOKEN</span></div>');
                return `
                  <button type="button" class="mdd-pos-btn" data-dpick-pos="${ch.pos}">
                    <div class="mdd-pos-stage"><div class="mdd-pos-card ${ch.horiz ? 'is-horiz' : ''}">${art}</div></div>
                    <strong>${esc(ch.label)}</strong>
                    <span class="mdd-pos-stat ${ch.horiz ? 's-def' : 's-atk'}">${ch.horiz ? `DEF ${def}` : `ATK ${atk}`}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-dpick-pos]').forEach(btn => {
        btn.addEventListener('click', () => resolveActivePrompt(Number(btn.dataset.dpickPos)));
      });
      return;
    }

    // 7. SELECT_CARD 選卡視窗 (代價 / 檢索 / 破壞對象 / 素材)
    if (pr.kind === 'pick_cards') {
      if (!pr._picked) pr._picked = [];
      const isReady = pr._picked.length >= pr.min && pr._picked.length <= pr.max;
      const peekCode = Number(pr._peekCode || 0);

      const tiles = pr.selects.map((c, idx) => {
        const pOrder = pr._picked.indexOf(idx);
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = c._zTag || (c.overlay_sequence !== undefined
          ? `${formatZoneShort(c.controller, c.location, c.sequence)}·${t('素材', '素材')}`
          : formatZoneShort(c.controller, c.location, c.sequence));
        return `
          <div class="mdd-zone-tile ${pOrder !== -1 ? 'is-selected-pick' : ''}" data-mpick-idx="${idx}" data-mpick-code="${c.code || 0}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
              ${pOrder !== -1 ? `<span class="mdd-pick-order">#${pOrder + 1}</span>` : ''}
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
            ${pub ? `<button type="button" class="mdd-tile-effect-btn ${peekCode === c.code ? 'is-open' : ''}" data-mpick-peek="${c.code}">${peekCode === c.code ? t('收起效果', '收起效果') : t('查看效果', '查看效果')}</button>` : ''}
          </div>
        `;
      }).join('');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${esc(pr.title)}</strong>
            <div class="mdd-modal-head-right">
              <span class="mdd-pick-count">${t('已選', '已选')} ${pr._picked.length} / ${pr.max}</span>
              ${peekFieldBtnHtml}
            </div>
          </div>
          <div class="mdd-modal-body">
            ${peekCode > 0 ? `<div class="mdd-stack-preview-pane" style="margin-bottom:0.65rem;">${buildCardDetailBodyHtml(null, peekCode)}</div>` : ''}
            <div class="mdd-zone-grid">${tiles}</div>
          </div>
          <div class="mdd-modal-foot">
            ${pr.canCancel ? `<button type="button" class="mdd-btn" id="mddCancelPickBtn">${t('取消', '取消')}</button>` : ''}
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddConfirmPicksBtn" ${isReady ? '' : 'disabled'}>${t('確認選擇', '确认选择')}</button>
          </div>
        </div>
      `;

      backdrop.querySelectorAll('[data-mpick-peek]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cCode = Number(btn.dataset.mpickPeek || 0);
          pr._peekCode = pr._peekCode === cCode ? 0 : cCode;
          if (cCode > 0) {
            previewCardCode = cCode;
            lastInspectedCode = cCode;
            activeSidebarTab = 'detail';
            renderSidebar();
          }
          renderPromptModal();
        });
      });

      backdrop.querySelectorAll('[data-mpick-idx]').forEach(tile => {
        tile.addEventListener('click', () => {
          const idx = Number(tile.dataset.mpickIdx);
          const code = Number(tile.dataset.mpickCode || 0);
          if (code > 0) {
            previewCardCode = code;
            renderSidebar();
          }
          const exist = pr._picked.indexOf(idx);
          if (exist !== -1) {
            pr._picked.splice(exist, 1);
          } else {
            if (pr.min === 1 && pr.max === 1 && !pr.canCancel) {
              resolveActivePrompt([idx]);
              return;
            }
            if (pr._picked.length < pr.max) pr._picked.push(idx);
          }
          renderPromptModal();
        });
      });

      if (pr.canCancel) {
        document.getElementById('mddCancelPickBtn').addEventListener('click', () => resolveActivePrompt(null));
      }
      document.getElementById('mddConfirmPicksBtn').addEventListener('click', () => {
        if (pr._picked.length >= pr.min && pr._picked.length <= pr.max) {
          resolveActivePrompt(pr._picked.slice());
        }
      });
      return;
    }

    // 8. SELECT_UNSELECT_CARD 逐步動態選素材/多對象視窗 (超量/連結/同步/複合效果)
    if (pr.kind === 'pick_unselect_cards') {
      const unselLen = pr.unselectCards.length;
      const selLen = pr.selectCards.length;
      const peekCode = Number(pr._peekCode || 0);

      const unselTiles = pr.unselectCards.map((c, j) => {
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = c._zTag || formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile is-selected-pick" data-unsel-remove="${selLen + j}" data-u-code="${c.code || 0}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
              <span class="mdd-pick-order">#${j + 1}</span>
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
            ${pub ? `<button type="button" class="mdd-tile-effect-btn ${peekCode === c.code ? 'is-open' : ''}" data-mpick-peek="${c.code}">${peekCode === c.code ? t('收起效果', '收起效果') : t('查看效果', '查看效果')}</button>` : ''}
          </div>
        `;
      }).join('');

      const selTiles = pr.selectCards.map((c, i) => {
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = c._zTag || formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile" data-unsel-add="${i}" data-u-code="${c.code || 0}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
            ${pub ? `<button type="button" class="mdd-tile-effect-btn ${peekCode === c.code ? 'is-open' : ''}" data-mpick-peek="${c.code}">${peekCode === c.code ? t('收起效果', '收起效果') : t('查看效果', '查看效果')}</button>` : ''}
          </div>
        `;
      }).join('');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${esc(pr.title)}</strong>
            <div class="mdd-modal-head-right">
              <span class="mdd-pick-count">${t('已選', '已选')} ${unselLen}</span>
              ${peekFieldBtnHtml}
            </div>
          </div>
          <div class="mdd-modal-body">
            ${peekCode > 0 ? `<div class="mdd-stack-preview-pane" style="margin-bottom:0.65rem;">${buildCardDetailBodyHtml(null, peekCode)}</div>` : ''}
            <div class="mdd-zone-grid">${unselTiles}${selTiles}</div>
          </div>
          <div class="mdd-modal-foot">
            ${pr.canCancel && unselLen === 0 ? `<button type="button" class="mdd-btn" id="mddUnselCancelBtn">${t('取消', '取消')}</button>` : ''}
            ${pr.canFinish ? `<button type="button" class="mdd-btn mdd-btn-primary" id="mddUnselFinishBtn">${t('確認完成', '确认完成')}</button>` : ''}
          </div>
        </div>
      `;

      backdrop.querySelectorAll('[data-mpick-peek]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cCode = Number(btn.dataset.mpickPeek || 0);
          pr._peekCode = pr._peekCode === cCode ? 0 : cCode;
          if (cCode > 0) {
            previewCardCode = cCode;
            lastInspectedCode = cCode;
            activeSidebarTab = 'detail';
            renderSidebar();
          }
          renderPromptModal();
        });
      });

      backdrop.querySelectorAll('[data-unsel-add]').forEach(tile => {
        tile.addEventListener('click', () => {
          const code = Number(tile.dataset.uCode || 0);
          if (code > 0) previewCardCode = code;
          resolveActivePrompt(Number(tile.dataset.unselAdd));
        });
      });
      backdrop.querySelectorAll('[data-unsel-remove]').forEach(tile => {
        tile.addEventListener('click', () => {
          const code = Number(tile.dataset.uCode || 0);
          if (code > 0) previewCardCode = code;
          resolveActivePrompt(Number(tile.dataset.unselRemove));
        });
      });
      const cancelBtn = document.getElementById('mddUnselCancelBtn');
      if (cancelBtn) cancelBtn.addEventListener('click', () => resolveActivePrompt(null));
      const finishBtn = document.getElementById('mddUnselFinishBtn');
      if (finishBtn) finishBtn.addEventListener('click', () => resolveActivePrompt(null));
      return;
    }

    // 9. SELECT_TRIBUTE 上級召喚解放選卡
    if (pr.kind === 'pick_tribute') {
      if (!pr._picked) pr._picked = [];
      const curParamSum = pr._picked.reduce((acc, i) => acc + Math.max(1, Number(pr.selects[i].release_param || 1)), 0);
      const isReady = curParamSum >= pr.min && pr._picked.length <= pr.max;

      const tiles = pr.selects.map((c, idx) => {
        const pOrder = pr._picked.indexOf(idx);
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側怪獸', '里侧怪兽');
        const zTag = c._zTag || formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile ${pOrder !== -1 ? 'is-selected-pick' : ''}" data-mtrib-idx="${idx}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
              ${pOrder !== -1 ? `<span class="mdd-pick-order">#${pOrder + 1}</span>` : ''}
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
          </div>
        `;
      }).join('');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(pr.title)}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body"><div class="mdd-zone-grid">${tiles}</div></div>
          <div class="mdd-modal-foot">
            ${pr.canCancel ? `<button type="button" class="mdd-btn" id="mddTribCancelBtn">${t('取消', '取消')}</button>` : ''}
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddTribOkBtn" ${isReady ? '' : 'disabled'}>${t('確認解放', '确认解放')}</button>
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-mtrib-idx]').forEach(tile => {
        tile.addEventListener('click', () => {
          const idx = Number(tile.dataset.mtribIdx);
          const pos = pr._picked.indexOf(idx);
          if (pos !== -1) pr._picked.splice(pos, 1);
          else if (pr._picked.length < pr.max) pr._picked.push(idx);
          renderPromptModal();
        });
      });
      if (pr.canCancel) document.getElementById('mddTribCancelBtn').addEventListener('click', () => resolveActivePrompt(null));
      document.getElementById('mddTribOkBtn').addEventListener('click', () => {
        if (isReady) resolveActivePrompt(pr._picked.slice());
      });
      return;
    }

    // 10. SELECT_SUM 等級合計素材選擇
    if (pr.kind === 'pick_sum') {
      if (!pr._picked) pr._picked = [];
      const must = pr.msg.selects_must || [];
      const pool = pr.msg.selects || [];
      const target = Number(pr.msg.amount || 0);
      const exactOnly = Number(pr.msg.select_max) !== 0;

      const checkPickedValid = () => {
        if (pr._picked.length < pr.msg.min || pr._picked.length > pr.msg.max) return false;
        let sums = [must.reduce((a, m) => a + (m.amount & 0xffff), 0)];
        for (const pIdx of pr._picked) {
          const item = pool[pIdx];
          const v1 = item.amount & 0xffff;
          const v2 = (item.amount >>> 16) & 0xffff;
          const next = [];
          for (const s of sums) {
            next.push(s + v1);
            if (v2 > 0 && v2 !== v1) next.push(s + v2);
          }
          sums = next;
        }
        return sums.some(s => (exactOnly ? s === target : s >= target));
      };
      const isReady = checkPickedValid();

      const tiles = pool.map((c, idx) => {
        const pOrder = pr._picked.indexOf(idx);
        const name = getCardNameByCode(c.code);
        return `
          <div class="mdd-zone-tile ${pOrder !== -1 ? 'is-selected-pick' : ''}" data-msum-idx="${idx}">
            <div class="mdd-zone-thumb">
              <img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">LV ${c.amount & 0xffff}</span>
              ${pOrder !== -1 ? `<span class="mdd-pick-order">#${pOrder + 1}</span>` : ''}
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
          </div>
        `;
      }).join('');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(pr.title)}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body"><div class="mdd-zone-grid">${tiles}</div></div>
          <div class="mdd-modal-foot">
            <button type="button" class="mdd-btn" id="mddSumAutoBtn">${t('自動配對素材', '自动配对素材')}</button>
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddSumOkBtn" ${isReady ? '' : 'disabled'}>${t('確認素材', '确认素材')}</button>
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-msum-idx]').forEach(tile => {
        tile.addEventListener('click', () => {
          const idx = Number(tile.dataset.msumIdx);
          const pos = pr._picked.indexOf(idx);
          if (pos !== -1) pr._picked.splice(pos, 1);
          else if (pr._picked.length < pr.msg.max) pr._picked.push(idx);
          renderPromptModal();
        });
      });
      document.getElementById('mddSumAutoBtn').addEventListener('click', () => resolveActivePrompt(pr.autoSolvedIndicies || solveSelectSumIndicies(pr.msg)));
      document.getElementById('mddSumOkBtn').addEventListener('click', () => {
        if (isReady) {
          const mustIndices = Array.from({ length: must.length }, (_, i) => i);
          resolveActivePrompt([...mustIndices, ...pr._picked.map(i => must.length + i)]);
        }
      });
      return;
    }

    // 11. SELECT_OPTION / 宣言選項清單 (顯示卡片來源與卡片效果上的實際選項原文)
    if (pr.kind === 'pick_option') {
      const optCardName = pr.code > 0 ? getCardNameByCode(pr.code) : '';
      const headTxt = pr.headTitle || (optCardName
        ? `${t('請選擇「', '请选择「')}${optCardName}${t('」要適用的效果', '」要适用的效果')}`
        : t('請選擇要適用的效果或選項', '请选择要适用的效果或选项'));
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(headTxt)}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body" style="display:flex;flex-direction:column;gap:0.6rem;">
            ${pr.code > 0 ? `
              <div class="mdd-opt-card-bar">
                <img class="mdd-opt-card-img" src="${getCardPrimaryImg(pr.code)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${pr.code})">
                <div class="mdd-opt-card-info">
                  <strong>${esc(optCardName)}</strong>
                  <span>${t('請點選下方對應的卡片效果選項：', '请点选下方对应的卡片效果选项：')}</span>
                </div>
              </div>
            ` : ''}
            ${pr.options.map(o => `<button type="button" class="mdd-bullet-choice" data-dopt-idx="${o.idx}">${esc(o.label)}</button>`).join('')}
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-dopt-idx]').forEach(btn => {
        btn.addEventListener('click', () => resolveActivePrompt(Number(btn.dataset.doptIdx)));
      });
      return;
    }

    // 12. SELECT_EFFECTYN / SELECT_YESNO 確認彈窗 (可直接查看完整卡片效果與一回合一次限制)
    if (pr.kind === 'confirm_yes_no') {
      const ynMeta = pr.code > 0 ? getCardMeta(pr.code) : null;
      const ynOptTag = pr.optLabel
        ? `<span class="mdd-opt-tag ${pr.optCss || 'is-none'}" style="margin-bottom:0.25rem;">${esc(pr.optLabel)}</span>`
        : '';
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(pr.headTitle || t('效果發動確認', '效果发动确认'))}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body" style="display:flex;flex-direction:column;gap:0.65rem;">
            ${pr.code > 0 ? `<div style="display:flex;gap:0.75rem;align-items:flex-start;">
              <img src="${getCardPrimaryImg(pr.code)}" alt="" style="width:62px;border-radius:5px;flex-shrink:0;" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${pr.code})">
              <div style="min-width:0;flex:1;">
                <div class="mdd-confirm-text" style="margin-bottom:0.25rem;font-weight:800;">${esc(pr.title)}</div>
                ${ynOptTag}
                ${pr.subDesc ? `<div class="mdd-clause-highlight">${esc(pr.subDesc)}</div>` : ''}
              </div>
            </div>` : `<div class="mdd-confirm-text">${esc(pr.title)}</div>`}
            ${ynMeta ? `
              <div class="mdd-detail-box">
                <div class="mdd-detail-lbl">${t('完整卡片效果', '完整卡片效果')}</div>
                <div style="max-height:210px;overflow-y:auto;">${renderStructuredDetailSectionHtml(ynMeta, 'monster', 0)}</div>
              </div>
            ` : ''}
          </div>
          <div class="mdd-modal-foot">
            <button type="button" class="mdd-btn" id="mddNoBtn">${t('不發動 / 否', '不发动 / 否')}</button>
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddYesBtn">${t('發動 / 是', '发动 / 是')}</button>
          </div>
        </div>
      `;
      document.getElementById('mddNoBtn').addEventListener('click', () => resolveActivePrompt(false));
      document.getElementById('mddYesBtn').addEventListener('click', () => resolveActivePrompt(true));
      return;
    }

    // 13. SELECT_CHAIN 誘發 / 二速連鎖確認視窗 (點擊卡片先跳出「發動再確認 + 完整看效果」視窗！)
    if (pr.kind === 'chain_prompt') {
      const stack = duelState.chainStack;
      const top = stack[stack.length - 1];
      const hasTriggerOption = pr._hasTriggerOption !== undefined
        ? Boolean(pr._hasTriggerOption)
        : pr.selects.some((s, idx) => isSelectEntryTriggerEffect(s) || (stack.length === 0 && idx < (pr.speCount || 0) && Number(pr.combinedTiming || 0) === 0));
      const anyLuaTrigger = pr._anyLuaTrigger !== undefined
        ? Boolean(pr._anyLuaTrigger)
        : pr.selects.some(s => isSelectEntryTriggerEffect(s));

      // 子畫面：使用者點擊某張可連鎖／誘發卡片後，跳出「發動效果再確認」視窗並完整呈現該卡效果！
      if (pr._confirmPickIdx !== undefined && pr._confirmPickIdx !== null && pr.selects[pr._confirmPickIdx]) {
        const pickIdx = Number(pr._confirmPickIdx);
        const s = pr.selects[pickIdx];
        const name = getCardNameByCode(s.code);
        const ci = s._sym !== undefined ? { sym: s._sym, fullText: s._clause, optLabel: s._optLabel, optCss: s._optCss } : decodeClauseInfoFromDesc(s.description, s.code);
        const sym = ci.sym;
        const specificClause = ci.fullText;
        const zTag = s._zTag || formatZoneShort(s.controller, s.location, s.sequence);
        const instKey = makeLocKey(s.controller, s.location, s.sequence, -1);
        const matchedInstId = duelState.locToInstId ? duelState.locToInstId.get(instKey) : null;
        const matchedInst = matchedInstId ? duelState.cards[matchedInstId] : null;

        backdrop.innerHTML = `
          <div class="mdd-modal mdd-chain-confirm-modal" id="mddChainConfirmSubModal">
            <div class="mdd-modal-head">
              <strong>${t('發動效果再確認', '发动效果再确认')} — 「${esc(name)}」${sym ? ` ${esc(sym)}` : ''}</strong>
              <div class="mdd-modal-head-right">
                ${peekFieldBtnHtml}
                <button type="button" class="mdd-close-x" id="mddBackChainXBtn" title="${t('返回選卡', '返回选卡')}">✕</button>
              </div>
            </div>
            <div class="mdd-modal-body" style="display:flex;flex-direction:column;gap:0.65rem;">
              <div class="mdd-chain-confirm-banner">
                <span>${t('即將從', '即将从')}【<strong>${esc(zTag)}</strong>】${t('發動', '发动')}「<strong>${esc(name)}</strong>」${sym ? ` ${esc(sym)}` : ''} ${ci.optLabel ? `<span class="mdd-opt-tag ${ci.optCss || 'is-none'}" style="margin-left:4px;">${esc(ci.optLabel)}</span>` : ''} ${t('的效果，請確認卡片效果後決定是否發動：', '的效果，请确认卡片效果后决定是否发动：')}</span>
                ${specificClause ? `<div class="mdd-clause-highlight">${esc(specificClause)}</div>` : ''}
              </div>
              <div class="mdd-chain-confirm-detail">
                ${buildCardDetailBodyHtml(matchedInst, s.code)}
              </div>
            </div>
            <div class="mdd-modal-foot">
              <button type="button" class="mdd-btn" id="mddBackChainPickBtn">${t('返回重選', '返回重选')}</button>
              ${!pr.forced ? `<button type="button" class="mdd-btn" id="mddPassChainBtn">${anyLuaTrigger ? t('不發動 (略過)', '不发动 (略过)') : t('不連鎖 (取消)', '不连锁 (取消)')}</button>` : ''}
              <button type="button" class="mdd-btn mdd-btn-primary" id="mddConfirmChainPickBtn">${t('確認發動', '确认发动')}</button>
            </div>
          </div>
        `;
        document.getElementById('mddBackChainPickBtn').addEventListener('click', () => {
          pr._confirmPickIdx = null;
          renderPromptModal();
        });
        document.getElementById('mddBackChainXBtn').addEventListener('click', () => {
          pr._confirmPickIdx = null;
          renderPromptModal();
        });
        const passBtn = document.getElementById('mddPassChainBtn');
        if (passBtn) passBtn.addEventListener('click', () => resolveActivePrompt(null));
        document.getElementById('mddConfirmChainPickBtn').addEventListener('click', () => {
          resolveActivePrompt(pickIdx);
        });
        return;
      }

      let topDesc = '';
      if (top && !(anyLuaTrigger && top.controller === 0 && Number(pr.combinedTiming || 0) === 0)) {
        const isChainReply = stack.length >= 2;
        const verb = isChainReply ? t('連鎖發動了', '连锁发动了') : t('發動了', '发动了');
        topDesc = `${getPlayerName(top.controller)} ${verb} CL${top.linkNo}「${top.cardName}」${top.clauseSym ? ` ${top.clauseSym}` : ''}！`;
      } else {
        topDesc = pr._freeTimingDesc || describeFreeChainTiming(Number(pr.combinedTiming || 0), anyLuaTrigger || hasTriggerOption);
      }

      const inspectStackCode = Number(pr._inspectStackCode || 0);
      const stackHtml = stack.length > 0
        ? `<div class="mdd-chain-stack-box">
            ${stack.map(l => `
              <div class="mdd-chain-stack-row is-clickable-row ${inspectStackCode === l.cardId ? 'is-inspecting' : ''}" data-dchain-stack-code="${l.cardId}">
                <span class="mdd-chain-cl-tag">CL${l.linkNo}</span>
                <span class="mdd-chain-who-tag ${l.controller === 0 ? 'who-self' : 'who-opp'}">${esc(getPlayerName(l.controller))}</span>
                <strong style="flex:1;min-width:0;">${esc(l.cardName)}${l.clauseSym ? ` ${esc(l.clauseSym)}` : ''}</strong>
                ${l.cardId > 0 ? `<span class="mdd-stack-peek-hint">${inspectStackCode === l.cardId ? t('收起效果', '收起效果') : t('查看效果', '查看效果')}</span>` : ''}
              </div>
            `).join('')}
            ${inspectStackCode > 0 ? `<div class="mdd-stack-preview-pane">${buildCardDetailBodyHtml(null, inspectStackCode)}</div>` : ''}
          </div>`
        : '';

      const headLabel = anyLuaTrigger
        ? t('誘發 / 連鎖確認 (Trigger & Chain Window)', '诱发 / 连锁确认 (Trigger & Chain Window)')
        : t('連鎖確認 (Chain Window)', '连锁确认 (Chain Window)');
      const questionPrompt = anyLuaTrigger
        ? t('請點選卡片檢視效果並確認是否發動：', '请点选卡片检视效果并确认是否发动：')
        : t('是否接續連鎖？（點擊下方卡片可先查看完整效果再確認發動）', '是否接续连锁？（点击下方卡片可先查看完整效果再确认发动）');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(headLabel)}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body">
            ${stackHtml}
            <div class="mdd-chain-alert">${esc(topDesc)} ${esc(questionPrompt)}</div>
            <div class="mdd-zone-grid">
              ${pr.selects.map((s, oIdx) => {
                const name = getCardNameByCode(s.code);
                const sym = s._sym !== undefined ? s._sym : decodeClauseSymFromDesc(s.description, s.code);
                const zTag = s._zTag || formatZoneShort(s.controller, s.location, s.sequence);
                const isTrig = s._isTrig !== undefined ? Boolean(s._isTrig) : isSelectEntryTriggerEffect(s);
                return `
                  <div class="mdd-zone-tile is-playable" data-dchain-pick="${oIdx}">
                    <div class="mdd-zone-thumb">
                      <img class="mdd-card-img" src="${getCardPrimaryImg(s.code)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${s.code})">
                      ${isTrig ? `<span class="mdd-tag tag-trig">${t('誘發', '诱发')}</span>` : ''}
                      <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
                    </div>
                    <div class="mdd-zone-name">${esc(name)}${sym ? ` ${esc(sym)}` : ''}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div class="mdd-modal-foot">
            ${!pr.forced ? `<button type="button" class="mdd-btn" id="mddPassChainBtn">${anyLuaTrigger ? t('不發動 (略過)', '不发动 (略过)') : t('不連鎖 (取消)', '不连锁 (取消)')}</button>` : ''}
          </div>
        </div>
      `;
      const passBtn = document.getElementById('mddPassChainBtn');
      if (passBtn) passBtn.addEventListener('click', () => resolveActivePrompt(null));
      backdrop.querySelectorAll('[data-dchain-stack-code]').forEach(row => {
        row.addEventListener('click', () => {
          const cid = Number(row.dataset.dchainStackCode || 0);
          if (!cid) return;
          pr._inspectStackCode = pr._inspectStackCode === cid ? 0 : cid;
          renderPromptModal();
        });
      });
      backdrop.querySelectorAll('[data-dchain-pick]').forEach(tile => {
        tile.addEventListener('click', () => {
          const oIdx = Number(tile.dataset.dchainPick);
          const chosenEntry = pr.selects[oIdx];
          if (chosenEntry && chosenEntry.code > 0) {
            previewCardCode = chosenEntry.code;
            renderSidebar();
          }
          pr._confirmPickIdx = oIdx;
          renderPromptModal();
        });
      });
      return;
    }

    // 14. ANNOUNCE_CARD 宣言卡名搜尋視窗
    if (pr.kind === 'announce_card') {
      const q = (pr._query || '').trim().toLowerCase();
      const app = getApp();
      const matches = [];
      if (app && app.state && app.state.allCards) {
        if (Array.isArray(pr.matchingCardIds)) {
          for (const cid of pr.matchingCardIds) {
            if (matches.length >= 24) break;
            const c = app.state.allCards.get(Number(cid));
            if (!c) continue;
            if (q && !c.zh_tw.name.toLowerCase().includes(q) && !c.zh_cn.name.toLowerCase().includes(q)) continue;
            matches.push(c);
          }
        } else if (ocgMod) {
          for (const c of app.state.allCards.values()) {
            if (matches.length >= 24) break;
            if (q && !c.zh_tw.name.toLowerCase().includes(q) && !c.zh_cn.name.toLowerCase().includes(q)) continue;
            const od = readOcgCardData(c.id);
            if (ocgMod.cardMatchesOpcode(od, pr.opcodes)) {
              matches.push(c);
            }
          }
        }
      }
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${t('請輸入關鍵字並選擇要宣言的卡名', '请输入关键字并选择要宣言的卡名')}</strong>${peekFieldBtnHtml}</div>
          <div class="mdd-modal-body">
            <input type="text" class="mdd-announce-input" id="mddAnnounceInput" value="${esc(pr._query || '')}" placeholder="${t('輸入卡片名稱搜尋...', '输入卡片名称搜索...')}">
            <div class="mdd-zone-grid">
              ${matches.map(c => {
                const nm = isTw() ? c.zh_tw.name : c.zh_cn.name;
                return `
                  <div class="mdd-zone-tile" data-dann-code="${c.id}">
                    <div class="mdd-zone-thumb"><img class="mdd-card-img" src="${getCardPrimaryImg(c.id)}" alt=""></div>
                    <div class="mdd-zone-name">${esc(nm)}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      const inp = document.getElementById('mddAnnounceInput');
      inp.focus();
      inp.addEventListener('input', () => {
        pr._query = inp.value;
        renderPromptModal();
      });
      backdrop.querySelectorAll('[data-dann-code]').forEach(tile => {
        tile.addEventListener('click', () => resolveActivePrompt(Number(tile.dataset.dannCode)));
      });
    }
  }

  function renderSidebar() {
    const root = document.getElementById('mdDuelRoot');
    if (!root || !duelState) return;
    root.querySelectorAll('.mdd-side-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.dtab === activeSidebarTab);
    });
    const detailPanel = document.getElementById('mddPanelDetail');
    const logPanel = document.getElementById('mddPanelLog');
    detailPanel.classList.toggle('active', activeSidebarTab === 'detail');
    logPanel.classList.toggle('active', activeSidebarTab === 'log');

    const inst = (!previewCardCode && selectedInstId) ? duelState.cards[selectedInstId] : null;
    const detailKey = `${selectedInstId || ''}:${previewCardCode || 0}:${inst ? inst.cardId : 0}`;
    detailPanel.innerHTML = buildCardDetailBodyHtml(inst, previewCardCode);
    if (detailKey !== lastRenderedDetailKey) {
      lastRenderedDetailKey = detailKey;
      detailPanel.scrollTop = 0;
    }

    logPanel.innerHTML = duelState.logs.length === 0
      ? `<div class="mdd-empty-note">${t('尚無對戰紀錄', '尚无对战纪录')}</div>`
      : `<div class="mdd-log-list">${duelState.logs.slice().reverse().map(l => `
          <div class="mdd-log-item kind-${l.kind}">
            <span class="mdd-log-meta">T${l.turn} ${l.phase}</span>
            <span>${esc(l.text)}</span>
          </div>
        `).join('')}</div>`;
  }

  window.ygoDuel = {
    open: openDuelMode,
    close: closeDuelMode,
    startDirect: (firstSide = 0, customDeck = null) => openDuelMode({ forceFirstSide: firstSide, customDeck }),
    startRoomHostDuel,
    receiveRoomClientPacket,
    handleRoomMemberDisconnected,
    sendFullSnapshotToSpectator,
    applyRemoteHostPacket,
    surrenderNow: () => handleSurrenderClick(true),
    setAiDelay: (ms) => {
      speedPreset = 'custom';
      aiDelayMs = Math.max(10, Number(ms) || 100);
      eventBeatMs = Math.max(12, Math.round(aiDelayMs * 0.55));
      chainBeatMs = Math.max(15, Math.round(aiDelayMs * 0.85));
    },
    getSpeedInfo: () => ({ speedPreset, chainBeatMs, eventBeatMs, aiDelayMs }),
    getState: () => duelState,
    triggerVfxPreview: (ev) => {
      if (!ev) return;
      if (ev.kind === 'lp_delta' && duelState && duelState.players) {
        const s = Number(ev.side ?? 1);
        const amt = Number(ev.delta || -2500);
        duelState.players[s].lp = Math.max(0, duelState.players[s].lp + amt);
        if (amt < 0 && duelState.stats) {
          duelState.stats.maxSingleDamage = Math.max(duelState.stats.maxSingleDamage, Math.abs(amt));
        }
        renderAll();
        return;
      }
      if (ev.kind === 'chain_preview' && duelState) {
        duelState.chainStack = Array.isArray(ev.links) ? ev.links : [];
        duelState.resolvingChainNo = Number(ev.resolvingNo || 0);
        renderAll();
        return;
      }
      if (ev.kind === 'victory_preview' && duelState) {
        duelState.winner = ev.winner ?? 0;
        duelState.winReason = ev.winReason || t('對手生命值歸零', '对手基本分归零');
        duelState.playerCoverIds = duelState.playerCoverIds || [Number(ev.emblemCode || 9484285), 89631139];
        duelState.stats = ev.stats || { maxSingleDamage: 2800, maxChainLength: 3, summonCount: 6 };
        renderAll();
        return;
      }
      playDuelVfxEvent(makeVfxEvent(ev));
    },
    getEngineInfo: () => ({
      isWasm: Boolean(ocgCore),
      version: ocgVersion,
      hasJspi: ocgHasJspi,
      loadedLuaCount: luaMemoryCache.size,
      loadedScripts: [...luaMemoryCache.keys()]
    })
  };
})();
