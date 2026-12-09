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
  let activeSidebarTab = 'detail'; // 'detail' | 'log'
  let mobileSidebarOpen = false;
  let aiDelayMs = 460;
  let pendingUiResolver = null;
  let currentPrompt = null;
  let floatingMenuInstId = null;
  let zoneViewer = null;

  // WASM 核心與線上 Lua 快取單例
  let ocgMod = null;
  let ocgCore = null;
  let ocgHasJspi = false;
  let ocgVersion = [0, 0];
  let activeDuelHandle = null;

  const luaMemoryCache = new Map([
    ['c0.lua', ''],
    ['proc_unofficial.lua', ''],
    ['unofficial_proc.lua', '']
  ]);
  const luaInflightMap = new Map();
  const luaDescCache = new Map(); // code -> Map<idx, { tw, cn }>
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
    return uiSide === 0 ? t('玩家', '玩家') : t('電腦(自己)', '电脑(自己)');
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

  // 從載入的 c<id>.lua 自動解析 aux.Stringid(id, idx) 對應的中文效果描述與衍生物數值！
  function registerLuaMetadataIfCard(cleanName, luaText) {
    const m = cleanName.match(/^c(\d+)\.lua$/i);
    if (!m || !luaText) return;
    const code = Number(m[1]);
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

  function buildCardStringIdMap(code, luaText) {
    const res = new Map();
    const meta = getCardMeta(code);

    // 擷取中文卡片說明中的 ①②③ 條款與 ● 子選項
    const clausesTw = [];
    const clausesCn = [];
    const bulletsTw = [];
    const bulletsCn = [];

    if (meta) {
      const linesCn = `${meta.zh_cn.pdesc || ''}\n${meta.zh_cn.desc || ''}`.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const linesTw = `${meta.zh_tw.pdesc || ''}\n${meta.zh_tw.desc || ''}`.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      linesCn.forEach((line, i) => {
        const twLine = linesTw[i] || toLang(line);
        const cm = line.match(/^([①②③④⑤⑥⑦⑧])/);
        if (cm) {
          const shortCn = line.length > 44 ? `${line.slice(0, 44)}…` : line;
          const shortTw = twLine.length > 44 ? `${twLine.slice(0, 44)}…` : twLine;
          clausesCn.push({ sym: cm[1], full: line, short: shortCn });
          clausesTw.push({ sym: cm[1], full: twLine, short: shortTw });
        } else if (line.startsWith('●') || line.startsWith('•')) {
          bulletsCn.push(line.replace(/^[●•]\s*/, ''));
          bulletsTw.push(twLine.replace(/^[●•]\s*/, ''));
        }
      });
    }

    const lines = luaText.split(/\r?\n/);
    let effectOrdinal = 0;
    let bulletOrdinal = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const regex = /Stringid\s*\(\s*id\s*,\s*(\d+)\s*\)/g;
      let match;
      while ((match = regex.exec(line)) !== null) {
        const idx = Number(match[1]);
        if (res.has(idx)) continue;

        // 檢查前後 8 行是否為 CLIENT_HINT 自肅提示或 SelectOption / SelectEffect ● 選項
        const windowText = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 7)).join('\n');
        let nearestComment = '';
        for (let k = i; k >= Math.max(0, i - 5); k--) {
          const cm = lines[k].trim().match(/^--\s*(.+)/);
          if (cm) {
            nearestComment = cm[1];
            break;
          }
        }

        const isClientHint = /EFFECT_FLAG_CLIENT_HINT/.test(windowText);
        const isOptionSelect = /SelectOption|SelectEffect/.test(line) || /SelectOption|SelectEffect/.test(lines[Math.max(0, i - 1)] || '');

        if (isOptionSelect && bulletOrdinal < bulletsCn.length) {
          res.set(idx, {
            tw: `● ${bulletsTw[bulletOrdinal]}`,
            cn: `● ${bulletsCn[bulletOrdinal]}`
          });
          bulletOrdinal++;
        } else if (!isClientHint && /SetDescription/.test(line) && effectOrdinal < clausesCn.length) {
          res.set(idx, {
            tw: `${clausesTw[effectOrdinal].short}`,
            cn: `${clausesCn[effectOrdinal].short}`,
            sym: clausesTw[effectOrdinal].sym
          });
          effectOrdinal++;
        } else {
          const hintPair = translateLuaCommentHint(nearestComment);
          if (hintPair) {
            res.set(idx, { tw: hintPair[0], cn: hintPair[1] });
          } else if (bulletOrdinal < bulletsCn.length) {
            res.set(idx, {
              tw: `● ${bulletsTw[bulletOrdinal]}`,
              cn: `● ${bulletsCn[bulletOrdinal]}`
            });
            bulletOrdinal++;
          } else {
            res.set(idx, {
              tw: `效果選項 #${idx + 1}`,
              cn: `效果选项 #${idx + 1}`
            });
          }
        }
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

  function decodeClauseSymFromDesc(descBig, cardCode) {
    const d = typeof descBig === 'bigint' ? descBig : BigInt(descBig || 0);
    if (d < 1048576n) return '';
    const code = Number(d >> 20n) || Number(cardCode || 0);
    const idx = Number(d & 0xfffffn);
    const cardMap = luaDescCache.get(code);
    if (cardMap && cardMap.has(idx) && cardMap.get(idx).sym) {
      return cardMap.get(idx).sym;
    }
    return '';
  }

  function getHintSelectTitle(hintNum, fallbackTw, fallbackCn) {
    const n = Number(hintNum || 0);
    if (HINTMSG_MAP[n]) return t(HINTMSG_MAP[n][0], HINTMSG_MAP[n][1]);
    if (n > 0 && sysStringsCn.has(n)) return toLang(sysStringsCn.get(n));
    return t(fallbackTw, fallbackCn);
  }

  // ================= WASM 核心初始化與卡片 CDB 結構映射 =================
  async function ensureOcgCoreReady(onProgress) {
    await ensureStringsLoaded();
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

  function unpackSetcodes(rawSetcode) {
    if (!rawSetcode) return [];
    if (Array.isArray(rawSetcode)) return rawSetcode.map(Number).filter(x => x > 0);
    let v = BigInt(rawSetcode);
    const out = [];
    for (let i = 0; i < 4; i++) {
      const chunk = Number(v & 0xffffn);
      if (chunk > 0) out.push(chunk);
      v >>= 16n;
    }
    return out;
  }

  function readOcgCardData(code) {
    const num = Number(code || 0);
    const meta = getCardMeta(num);
    if (!meta) {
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

    let alias = Number(rd.alias || 0);
    if (!alias && meta.zh_cn && meta.zh_cn.desc) {
      const am = meta.zh_cn.desc.match(/这[个张]卡名在规则上当作「([^」]+)」使用/);
      if (am) {
        const targetId = ensureExactNameMap().get(am[1]);
        if (targetId && targetId !== num) alias = targetId;
      }
    }

    const lscale = ((rawLevel >>> 24) & 0xff) || Number(meta.data && meta.data.scale) || 0;
    const rscale = ((rawLevel >>> 16) & 0xff) || Number(meta.data && meta.data.scale) || 0;

    return {
      code: num,
      alias,
      setcodes: unpackSetcodes(rd.setcode),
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
  function toUiSide(ocgController) {
    return Number(ocgController) === duelState.humanP ? 0 : 1;
  }

  function normalizeOcgLoc(location, sequence) {
    const { OcgLocation } = ocgMod;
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

    // 同步當前連鎖堆疊 (field.chain)
    duelState.chainStack = (field.chain || []).map((ch, idx) => ({
      linkNo: idx + 1,
      cardId: Number(ch.code || 0),
      cardName: getCardNameByCode(ch.code),
      controller: toUiSide(ch.triggering_controller),
      ocgTriggerController: Number(ch.triggering_controller),
      clauseSym: decodeClauseSymFromDesc(ch.description, ch.code),
      descText: decodeDescriptionBigInt(ch.description, ch.code)
    }));

    duelState.cards = cards;
    duelState.locToInstId = locToInstId;
    duelState.players = sides;
    duelState.emz = emz;

    if (selectedInstId && !cards[selectedInstId]) {
      selectedInstId = sides[0].zones.hand[0] || null;
    }
  }

  // 計算場上雙向連結箭頭指向的怪獸格
  function computeBilateralLinkedSlots() {
    const res = [new Set(), new Set()];
    if (!duelState || !ocgMod) return res;
    const { OcgLinkMarker } = ocgMod;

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
    if (inst.controller === 0 && inst.owner === 0) return true;
    if (inst.isPublic) return true;
    if (inst.zone === 'hand' || inst.zone === 'deck') return false;
    if (inst.zone === 'extra' && !inst.extraFaceUp) return false;
    if (!inst.isFaceUp && ['mmz', 'emz', 'stz', 'field', 'banished'].includes(inst.zone)) return false;
    return true;
  }

  // ================= 訊息事件處理與對戰紀錄生成 =================
  function formatZoneShort(ocgCtrl, location, sequence) {
    if (!ocgMod) return '';
    const { OcgLocation } = ocgMod;
    const sideLbl = toUiSide(ocgCtrl) === 0 ? t('我方', '我方') : t('對方', '对方');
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

  function handleEventMessage(m) {
    const { OcgMessageType, OcgPhase, OcgHintType, OcgLocation } = ocgMod;
    switch (m.type) {
      case OcgMessageType.NEW_TURN: {
        const uiSide = toUiSide(m.player);
        duelState.turnCountRaw += 1;
        duelState.turnNumber = duelState.turnCountRaw;
        duelState.turnPlayer = uiSide;
        duelState.normalSummonUsedThisTurn = [false, false];
        duelState.activeAttack = null;
        duelState.aiPhaseActionCount = 0;
        duelState.aiUsedActKeys.clear();
        pushLog(`=== [Turn ${duelState.turnNumber}] ${getPlayerName(uiSide)} ${t('的回合', '的回合')} ===`, 'system');
        break;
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
        duelState.bannerMsg = `${getPlayerName(duelState.turnPlayer)} — ${phNames[duelState.phase] || duelState.phase}`;
        break;
      }

      case OcgMessageType.HINT: {
        if (m.hint_type === OcgHintType.SELECTMSG) {
          duelState.lastSelectHintByPlayer[m.player] = m.hint;
        } else if (m.hint_type === OcgHintType.OPSELECTED) {
          const optTxt = decodeDescriptionBigInt(m.hint);
          if (optTxt) {
            pushLog(`[${t('效果選擇', '效果选择')}] ${optTxt}`, 'chain');
          }
        }
        break;
      }

      case OcgMessageType.DRAW: {
        const side = toUiSide(m.player);
        const cnt = (m.drawn || []).length;
        if (duelState.turnCountRaw > 0 && cnt > 0) {
          pushLog(`[${getPlayerName(side)}] ${t(`抽了 ${cnt} 張牌`, `抽了 ${cnt} 张卡`)}`);
        }
        break;
      }

      case OcgMessageType.SUMMONING: {
        const side = toUiSide(m.controller);
        duelState.normalSummonUsedThisTurn[side] = true;
        pushLog(`[${getPlayerName(side)}] ${t('通常召喚', '通常召唤')}「${getCardNameByCode(m.code)}」`);
        break;
      }

      case OcgMessageType.SPSUMMONING: {
        const side = toUiSide(m.controller);
        pushLog(`[${getPlayerName(side)}] ${t('特殊召喚', '特殊召唤')}「${getCardNameByCode(m.code)}」`);
        break;
      }

      case OcgMessageType.FLIPSUMMONING: {
        const side = toUiSide(m.controller);
        pushLog(`[${getPlayerName(side)}] ${t('反轉召喚', '反转召唤')}「${getCardNameByCode(m.code)}」`);
        break;
      }

      case OcgMessageType.SET: {
        const side = toUiSide(m.controller);
        const isMon = m.location === OcgLocation.MZONE;
        pushLog(`[${getPlayerName(side)}] ${isMon ? t('裡側守備覆蓋怪獸', '里侧守备盖放怪兽') : t('覆蓋魔法·陷阱卡', '盖放魔法·陷阱卡')}`);
        break;
      }

      case OcgMessageType.CHAINING: {
        const side = toUiSide(m.triggering_controller);
        const sym = decodeClauseSymFromDesc(m.description, m.code);
        const cardName = getCardNameByCode(m.code);
        duelState.lastChainingInfo = {
          chainSize: m.chain_size,
          code: m.code,
          cardName,
          side,
          ocgController: m.triggering_controller,
          clauseSym: sym,
          desc: decodeDescriptionBigInt(m.description, m.code)
        };
        pushLog(`[CL${m.chain_size}] ${getPlayerName(side)} ${t('發動', '发动')}「${cardName}」${sym ? ` ${sym}` : ''}`, 'chain');
        duelState.bannerMsg = `CL${m.chain_size}：${getPlayerName(side)} ${t('發動', '发动')}「${cardName}」${sym}`;
        break;
      }

      case OcgMessageType.CHAIN_NEGATED:
      case OcgMessageType.CHAIN_DISABLED: {
        pushLog(`[CL${m.chain_size}] ${t('連鎖發動或效果被無效！', '连锁发动或效果被无效！')}`, 'interrupt');
        break;
      }

      case OcgMessageType.CHAIN_END: {
        duelState.lastChainingInfo = null;
        break;
      }

      case OcgMessageType.DAMAGE: {
        const side = toUiSide(m.player);
        pushLog(`[${getPlayerName(side)}] ${t('受到傷害', '受到伤害')} -${m.amount}`, 'battle');
        break;
      }

      case OcgMessageType.RECOVER: {
        const side = toUiSide(m.player);
        pushLog(`[${getPlayerName(side)}] ${t('回復生命值', '回复基本分')} +${m.amount}`);
        break;
      }

      case OcgMessageType.PAY_LPCOST: {
        const side = toUiSide(m.player);
        pushLog(`[${getPlayerName(side)}] ${t('支付基本分代價', '支付基本分代价')} -${m.amount}`);
        break;
      }

      case OcgMessageType.ATTACK: {
        const atkSide = toUiSide(m.card.controller);
        const atkKey = makeLocKey(m.card.controller, m.card.location, m.card.sequence, -1);
        const atkInstId = duelState.locToInstId ? duelState.locToInstId.get(atkKey) : null;
        const tgtInstId = m.target && duelState.locToInstId
          ? duelState.locToInstId.get(makeLocKey(m.target.controller, m.target.location, m.target.sequence, -1))
          : null;
        duelState.activeAttack = { attackerId: atkInstId, targetId: tgtInstId };
        const atkCard = atkInstId && duelState.cards[atkInstId] ? getCardNameByCode(duelState.cards[atkInstId].cardId) : t('怪獸', '怪兽');
        if (!m.target) {
          pushLog(`[${getPlayerName(atkSide)}] 「${atkCard}」${t('宣言直接攻擊！', '宣言直接攻击！')}`, 'battle');
        } else {
          const tgtObj = tgtInstId && duelState.cards[tgtInstId];
          const tgtName = tgtObj && isCardPublicToPlayer(tgtObj) ? `「${getCardNameByCode(tgtObj.cardId)}」` : t('裡側守備怪獸', '里侧守备怪兽');
          pushLog(`[${getPlayerName(atkSide)}] 「${atkCard}」${t('攻擊', '攻击')} ${tgtName}`, 'battle');
        }
        break;
      }

      case OcgMessageType.DAMAGE_STEP_END:
      case OcgMessageType.ATTACK_DISABLED: {
        duelState.activeAttack = null;
        break;
      }

      case OcgMessageType.CONFIRM_CARDS:
      case OcgMessageType.CONFIRM_DECKTOP: {
        if (m.cards && m.cards.length > 0) {
          const names = m.cards.filter(c => c.code > 0).map(c => `「${getCardNameByCode(c.code)}」`).join('、');
          if (names) {
            pushLog(`[${t('公開確認', '公开确认')}] ${names}`, 'system');
          }
        }
        break;
      }

      case OcgMessageType.MOVE: {
        if (m.card > 0 && m.from.location !== m.to.location) {
          // 記錄關鍵離場/送墓/除外/加手/回牌組動作
          const toLoc = m.to.location;
          const fromLoc = m.from.location;
          const ownerSide = toUiSide(m.to.controller);
          const isPublicMove =
            toLoc === OcgLocation.GRAVE ||
            (toLoc === OcgLocation.REMOVED && (m.to.position & ocgMod.OcgPosition.FACEUP) !== 0) ||
            (toLoc === OcgLocation.HAND && (ownerSide === 0 || fromLoc === OcgLocation.GRAVE || fromLoc === OcgLocation.MZONE)) ||
            (toLoc === OcgLocation.DECK && fromLoc !== OcgLocation.DECK && (ownerSide === 0 || (m.from.position & ocgMod.OcgPosition.FACEUP) !== 0));
          if (isPublicMove && toLoc !== OcgLocation.MZONE && toLoc !== OcgLocation.SZONE) {
            const cName = getCardNameByCode(m.card);
            if (toLoc === OcgLocation.GRAVE) {
              pushLog(`「${cName}」${t('送去墓地', '送去墓地')}`);
            } else if (toLoc === OcgLocation.REMOVED) {
              pushLog(`「${cName}」${t('除外', '除外')}`);
            } else if (toLoc === OcgLocation.HAND && fromLoc === OcgLocation.DECK) {
              pushLog(`[${getPlayerName(ownerSide)}] ${t('從牌組將', '从卡组将')}「${cName}」${t('加入手牌', '加入手卡')}`);
            } else if (toLoc === OcgLocation.DECK) {
              pushLog(`「${cName}」${t('返回牌組', '返回卡组')}`);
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

  // ================= 玩家互動等待機制 =================
  function waitForPlayerDecision(sessionId, promptSpec) {
    assertSession(sessionId);
    currentPrompt = promptSpec;
    floatingMenuInstId = null;
    renderAll();
    return new Promise((resolve, reject) => {
      pendingUiResolver = { resolve, reject };
    });
  }

  function resolveActivePrompt(value) {
    if (!pendingUiResolver) return;
    const r = pendingUiResolver;
    pendingUiResolver = null;
    currentPrompt = null;
    r.resolve(value);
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
      const sym = decodeClauseSymFromDesc(e.description, e.code);
      const desc = decodeDescriptionBigInt(e.description, e.code);
      let lbl = t('發動效果', '发动效果');
      if (e.description === 1160n) {
        lbl = t('放置在靈擺區域', '放置在灵摆区域');
      } else if (sym) {
        lbl = `${t('發動效果', '发动效果')} ${sym}${multi && desc ? ` (${desc.slice(0, 18)})` : ''}`;
      } else if (multi && desc) {
        lbl = `${t('發動', '发动')}：${desc.slice(0, 22)}`;
      } else if (desc && e.description < 1048576n) {
        lbl = desc;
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
      const sym = decodeClauseSymFromDesc(e.description, e.code);
      addAct(e, `${t('發動效果', '发动效果')}${sym ? ` ${sym}` : ''}`, SelectBattleCMDAction.SELECT_CHAIN, idx);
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
        await sleep(sessionId, Math.min(aiDelayMs, 380));
        duelState.aiPhaseActionCount += 1;
        const tooManyActions = duelState.aiPhaseActionCount > 22;

        if (!tooManyActions) {
          // 1. 優先發動手牌/場上/墓地可推進展開的效果 (同一非一回合一次效果每階段至多發動 1 次防止死循環)
          if (msg.activates && msg.activates.length > 0) {
            const pickIdx = msg.activates.findIndex(a => {
              const actKey = `${a.code}:${a.location}:${String(a.description)}`;
              return (duelState.aiUsedActKeys.get(actKey) || 0) < 1;
            });
            if (pickIdx >= 0) {
              const chosen = msg.activates[pickIdx];
              const actKey = `${chosen.code}:${chosen.location}:${String(chosen.description)}`;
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
        await sleep(sessionId, Math.min(aiDelayMs, 360));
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
        const topLink = duelState.chainStack[duelState.chainStack.length - 1];
        if (topLink) {
          // 電腦不會無故連鎖康自己的效果；當玩家發動效果時立即精準連鎖！
          if (topLink.controller === 0) {
            await sleep(sessionId, Math.min(aiDelayMs, 260));
            return { type: OcgResponseType.SELECT_CHAIN, index: 0 };
          }
          return { type: OcgResponseType.SELECT_CHAIN, index: null };
        }
        // 自由時點：在玩家的回合遇到關鍵階段結束 / 召喚 / 攻擊時發動蓋牌或二速效果
        if (duelState.turnPlayer === 0) {
          const goodTiming =
            msg.spe_count > 0 &&
            ((msg.hint_timing & (OcgHintTiming.MAIN_END | OcgHintTiming.BATTLE_START | OcgHintTiming.ATTACK | OcgHintTiming.SPSUMMON | OcgHintTiming.SUMMON | OcgHintTiming.END_PHASE)) !== 0 ||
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
              await sleep(sessionId, Math.min(aiDelayMs, 260));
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
  function shouldPromptHumanChain(msg) {
    if (!msg.selects || msg.selects.length === 0) return false;
    if (msg.forced) return true;
    const mode = duelState.chainToggle;
    if (mode === 'OFF') return false;
    if (mode === 'ON') return true;

    // Master Duel 標準 AUTO 模式邏輯：
    // 1. 若目前已有連鎖正在堆疊：僅在最新一環是「對手 (電腦(自己))」發動時詢問玩家 (不打擾玩家自排連鎖；需自排可切 ON)
    if (duelState.chainStack.length > 0) {
      const top = duelState.chainStack[duelState.chainStack.length - 1];
      return top.controller === 1;
    }

    // 2. 自由連鎖時點：若在對手的回合，於主要階段結束 / 召喚 / 特召 / 攻擊 / 戰階 / 結束階段或卡片建議時點詢問
    const { OcgHintTiming, OcgPhase } = ocgMod;
    if (duelState.turnPlayer === 1) {
      if (msg.spe_count > 0) return true;
      const keyMask =
        OcgHintTiming.MAIN_END |
        OcgHintTiming.BATTLE_START |
        OcgHintTiming.BATTLE_END |
        OcgHintTiming.END_PHASE |
        OcgHintTiming.SUMMON |
        OcgHintTiming.SPSUMMON |
        OcgHintTiming.FLIPSUMMON |
        OcgHintTiming.ATTACK |
        OcgHintTiming.DAMAGE_STEP;
      return (msg.hint_timing & keyMask) !== 0;
    }

    // 3. 在玩家自己的回合：主要階段已有自由操作權；僅在戰鬥階段自由時點詢問速攻/二速效果
    if (
      duelState.rawPhase === OcgPhase.BATTLE_START ||
      duelState.rawPhase === OcgPhase.BATTLE_STEP ||
      duelState.rawPhase === OcgPhase.DAMAGE ||
      duelState.rawPhase === OcgPhase.BATTLE
    ) {
      return msg.spe_count > 0 || (msg.hint_timing & OcgHintTiming.ATTACK) !== 0;
    }
    return false;
  }

  async function computeHumanResponse(sessionId, msg) {
    const { OcgMessageType, OcgResponseType, OcgPosition } = ocgMod;

    switch (msg.type) {
      case OcgMessageType.SELECT_IDLECMD: {
        duelState.openIdleCmd = msg;
        duelState.openBattleCmd = null;
        duelState.playableMap = buildPlayableMapFromIdleCmd(msg);
        const resp = await waitForPlayerDecision(sessionId, { kind: 'board_idle' });
        duelState.openIdleCmd = null;
        duelState.playableMap = new Map();
        return resp;
      }

      case OcgMessageType.SELECT_BATTLECMD: {
        duelState.openBattleCmd = msg;
        duelState.openIdleCmd = null;
        duelState.playableMap = buildPlayableMapFromBattleCmd(msg);
        const resp = await waitForPlayerDecision(sessionId, { kind: 'board_battle' });
        duelState.openBattleCmd = null;
        duelState.playableMap = new Map();
        return resp;
      }

      case OcgMessageType.SELECT_CHAIN: {
        if (!shouldPromptHumanChain(msg)) {
          return { type: OcgResponseType.SELECT_CHAIN, index: null };
        }
        const pickedIndex = await waitForPlayerDecision(sessionId, {
          kind: 'chain_prompt',
          forced: msg.forced,
          selects: msg.selects
        });
        return { type: OcgResponseType.SELECT_CHAIN, index: pickedIndex };
      }

      case OcgMessageType.SELECT_EFFECTYN: {
        const cardName = getCardNameByCode(msg.code);
        const desc = decodeDescriptionBigInt(msg.description, msg.code);
        const zoneStr = formatZoneShort(msg.controller, msg.location, msg.sequence);
        const yes = await waitForPlayerDecision(sessionId, {
          kind: 'confirm_yes_no',
          code: msg.code,
          headTitle: t('誘發 / 選發效果確認', '诱发 / 选发效果确认'),
          title: `${t('是否發動', '是否发动')}【${zoneStr}】「${cardName}」${t('的效果？', '的效果？')}`,
          subDesc: desc
        });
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
        });
        return { type: OcgResponseType.SELECT_YESNO, yes: Boolean(yes) };
      }

      case OcgMessageType.SELECT_OPTION: {
        const options = (msg.options || []).map((optBig, idx) => ({
          idx,
          label: decodeDescriptionBigInt(optBig) || `${t('選項', '选项')} ${idx + 1}`
        }));
        const chosenIdx = await waitForPlayerDecision(sessionId, {
          kind: 'pick_option',
          options
        });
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
        });
        return { type: OcgResponseType.SELECT_POSITION, position: Number(pos) };
      }

      case OcgMessageType.SELECT_PLACE:
      case OcgMessageType.SELECT_DISFIELD: {
        const places = decodeSelectablePlaces(msg);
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
        });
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
        });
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
        });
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
        });
        return { type: OcgResponseType.SELECT_TRIBUTE, indicies: pickedIndicies };
      }

      case OcgMessageType.SELECT_SUM: {
        const baseTitle = getHintSelectTitle(Number(duelState.lastSelectHintByPlayer[msg.player] || 512n), '請選擇等級合計符合條件的素材', '请选择等级合计符合条件的素材');
        const pickedIndicies = await waitForPlayerDecision(sessionId, {
          kind: 'pick_sum',
          title: `${baseTitle} (${t('目標等級合計', '目标等级合计')}：${msg.amount})`,
          msg
        });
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
        });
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
        });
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
        });
        return { type: OcgResponseType.ANNOUNCE_RACE, races: [opts[chosenIdx].bit] };
      }

      case OcgMessageType.ANNOUNCE_CARD: {
        const pickedCode = await waitForPlayerDecision(sessionId, {
          kind: 'announce_card',
          opcodes: msg.opcodes || []
        });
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
        });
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
      for (const m of messages) {
        if (m.type === OcgMessageType.RETRY) {
          console.warn('[ocgcore.wasm] Received MSG_RETRY! Aborting current response cycle.');
          toast(t('規則引擎收到不合法回應 (RETRY)，請重新選擇', '规则引擎收到不合法回应 (RETRY)，请重新选择'));
          break;
        }
        handleEventMessage(m);
        if (WAITING_MESSAGE_TYPES.has(m.type)) {
          waitingMsg = m;
        }
      }

      syncBoardFromCore();
      renderAll();

      if (duelState.winner !== null || status === OcgProcessResult.END) {
        renderAll();
        break;
      }

      if (waitingMsg) {
        assertSession(sessionId);
        let response = null;
        if (waitingMsg.player === duelState.humanP) {
          response = await computeHumanResponse(sessionId, waitingMsg);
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
      deckName: deckName || t('當前牌組', '当前卡组'),
      humanP,
      aiP: 1 - humanP,
      turnCountRaw: 0,
      turnNumber: 1,
      turnPlayer: humanP === 0 ? 0 : 1,
      phase: 'DP',
      rawPhase: 1,
      winner: null,
      winReason: '',
      bannerMsg: '',
      chainToggle: 'AUTO',
      chainStack: [],
      lastChainingInfo: null,
      lastSelectHintByPlayer: { 0: 0n, 1: 0n },
      normalSummonUsedThisTurn: [false, false],
      activeAttack: null,
      openIdleCmd: null,
      openBattleCmd: null,
      playableMap: new Map(),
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
    if (pendingUiResolver) {
      pendingUiResolver.reject(new DuelAbortedError());
      pendingUiResolver = null;
    }
    destroyActiveWasmDuel();
    currentPrompt = null;
    floatingMenuInstId = null;
    zoneViewer = null;
    isOpen = false;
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
    floatingMenuInstId = null;
    zoneViewer = null;
    selectedInstId = null;
    previewCardCode = 0;

    const app = getApp();
    const deckObj = explicitDeck || (app && app.state ? app.state.deck : { name: '', main: [], extra: [] });
    const mainTotal = (deckObj.main || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const extraTotal = (deckObj.extra || []).reduce((a, b) => a + Number(b.count || 0), 0);
    const aceCardId = pickDeckAceCardId(deckObj);
    duelState = createInitialDuelState(deckObj.name, 0);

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
          <button type="button" class="mdd-btn mdd-btn-primary" id="mddBtnRematch">${t('重新對戰', '重新对战')}</button>
          <button type="button" class="mdd-btn mdd-btn-ghost" id="mddBtnSoloMode">${t('切換單人沙盒', '切换单人沙盒')}</button>
          <span class="mdd-engine-badge" id="mddEngineBadge">ygopro-core.wasm</span>
          <span class="mdd-deck-label" id="mddDeckTitle"></span>
        </div>
        <div class="mdd-topbar-right">
          <button type="button" class="mdd-btn mdd-btn-toggle" id="mddBtnTurbo">${t('AI 速度：標準', 'AI 速度：标准')}</button>
          <button type="button" class="mdd-btn mdd-mobile-side-btn" id="mddBtnToggleSide">${t('卡片詳情 / 戰況', '卡片详情 / 战况')}</button>
        </div>
      </div>

      <div class="mdd-main">
        <div class="mdd-arena" id="mddArena">
          <div class="mdd-player-hud mdd-hud-opp" id="mddHudOpp"></div>
          <div class="mdd-banner-strip" id="mddBannerStrip"></div>
          <div class="mdd-board-wrap">
            <div class="mdd-board" id="mddBoard"></div>
          </div>
          <div class="mdd-player-hud mdd-hud-self" id="mddHudSelf"></div>
          <div class="mdd-hand-bar" id="mddSelfHand"></div>
        </div>

        <aside class="mdd-sidebar" id="mddSidebar">
          <div class="mdd-side-tabs">
            <button type="button" class="mdd-side-tab active" data-dtab="detail">${t('卡片詳情', '卡片详情')}</button>
            <button type="button" class="mdd-side-tab" data-dtab="log">${t('對戰紀錄', '对战纪录')}</button>
          </div>
          <div class="mdd-side-panel active" id="mddPanelDetail"></div>
          <div class="mdd-side-panel" id="mddPanelLog"></div>
        </aside>
      </div>

      <div class="mdd-modal-backdrop" id="mddZoneModal"></div>
      <div class="mdd-modal-backdrop" id="mddPromptModal"></div>
    `;

    document.getElementById('mddBtnExit').addEventListener('click', closeDuelMode);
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
    turboBtn.addEventListener('click', () => {
      aiDelayMs = aiDelayMs <= 160 ? 460 : 120;
      turboBtn.classList.toggle('is-active', aiDelayMs <= 160);
      turboBtn.textContent = aiDelayMs <= 160 ? t('AI 速度：極速', 'AI 速度：极速') : t('AI 速度：標準', 'AI 速度：标准');
    });

    document.getElementById('mddBtnToggleSide').addEventListener('click', () => {
      mobileSidebarOpen = !mobileSidebarOpen;
      document.getElementById('mddSidebar').classList.toggle('mobile-open', mobileSidebarOpen);
    });

    root.querySelectorAll('.mdd-side-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeSidebarTab = tab.dataset.dtab;
        renderSidebar();
      });
    });

    document.getElementById('mddArena').addEventListener('click', (e) => {
      if (!e.target.closest('.mdd-card') && !e.target.closest('.mdd-action-popover')) {
        if (floatingMenuInstId) {
          floatingMenuInstId = null;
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
      ? `<div class="mdd-action-popover">${playableActs.map((a, idx) => `<button type="button" class="mdd-pop-btn" data-dact-inst="${inst.instanceId}" data-dact-idx="${idx}">${esc(a.label)}</button>`).join('')}</div>`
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

    return `
      <div class="mdd-cell mdd-pile-cell ${side === 1 ? 'is-opp-cell' : ''} ${hasPlayableInside ? 'has-playable-pile' : ''}" ${clickable ? `data-dpile="${side}:${zone}"` : ''}>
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

    return `
      <div class="mdd-cell ${side === 1 ? 'is-opp-cell' : ''} ${zone === 'emz' ? 'is-emz-cell' : ''} ${isLinked ? 'is-linked-cell' : ''}">
        <span class="mdd-cell-lbl">${esc(label)}</span>
        ${inst ? renderFieldCardHtml(inst, acts) : ''}
      </div>
    `;
  }

  function renderAll() {
    if (!isOpen || !duelState) return;
    const titleEl = document.getElementById('mddDeckTitle');
    if (titleEl) {
      titleEl.textContent = `${duelState.deckName} — ${t('玩家 vs 電腦(自己)', '玩家 vs 电脑(自己)')}`;
    }
    const badgeEl = document.getElementById('mddEngineBadge');
    if (badgeEl) {
      badgeEl.textContent = ocgCore
        ? `ygopro-core.wasm v${ocgVersion.join('.')} · Lua (${luaMemoryCache.size})`
        : 'ygopro-core.wasm';
    }

    const boardInteractive = isWaitingBoardDecision();
    const playableMap = boardInteractive ? duelState.playableMap : new Map();
    const linkedSlots = computeBilateralLinkedSlots();

    // 1. 對手 HUD 與背面手牌列
    const p0 = duelState.players[0];
    const p1 = duelState.players[1];
    const hudOpp = document.getElementById('mddHudOpp');
    const oppHandHtml = p1.zones.hand.map(hid => {
      const hc = duelState.cards[hid];
      const pub = isCardPublicToPlayer(hc);
      return `<div class="mdd-opp-hand-card" data-dcard="${hid}">${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(hc.cardId)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${hc.cardId})">` : '<div class="mdd-card-back"></div>'}</div>`;
    }).join('');
    const p1Pct = Math.max(0, Math.min(100, (p1.lp / 8000) * 100));
    hudOpp.innerHTML = `
      <div class="mdd-lp-card ${duelState.turnPlayer === 1 ? 'is-turn' : ''}">
        <div class="mdd-avatar avatar-ai">AI</div>
        <div class="mdd-lp-meta">
          <div class="mdd-lp-top">
            <span class="mdd-pname">${esc(getPlayerName(1))}</span>
            <strong class="mdd-lp-num ${p1.lp <= 2000 ? 'is-low' : ''}">LP ${p1.lp}</strong>
          </div>
          <div class="mdd-lp-bar"><div class="mdd-lp-fill fill-opp" style="width:${p1Pct}%"></div></div>
        </div>
      </div>
      <div class="mdd-opp-hand-strip">${oppHandHtml}</div>
      <div class="mdd-opp-Quick-piles">
        <button type="button" class="mdd-mini-pile-btn" data-dpile="1:gy">${t('對手墓地', '对手墓地')} (${p1.zones.gy.length})</button>
        <button type="button" class="mdd-mini-pile-btn" data-dpile="1:banished">${t('對手除外', '对手除外')} (${p1.zones.banished.length})</button>
      </div>
    `;

    // 2. 戰況與連鎖動態橫幅
    const bannerEl = document.getElementById('mddBannerStrip');
    const chainBanner = duelState.chainStack.length > 0
      ? `<span class="mdd-chain-pill">${t('連鎖中', '连锁中')}：${duelState.chainStack.map(l => `CL${l.linkNo} ${l.cardName}`).join(' → ')}</span>`
      : '';
    bannerEl.innerHTML = `
      ${chainBanner}
      <span class="mdd-banner-text">${esc(duelState.bannerMsg || '')}</span>
    `;

    // 3. 5x7 鏡像決鬥盤與階段切換控制
    const boardEl = document.getElementById('mddBoard');
    const idle = boardInteractive ? duelState.openIdleCmd : null;
    const bat = boardInteractive ? duelState.openBattleCmd : null;
    const canBp = Boolean(idle && idle.to_bp);
    const canMp2 = Boolean(bat && bat.to_m2);
    const canEp = Boolean((idle && idle.to_ep) || (bat && bat.to_ep));

    const centerPhaseHudHtml = `
      <div class="mdd-center-hud ${duelState.turnPlayer === 0 ? 'turn-self' : 'turn-opp'}">
        <div class="mdd-turn-badge">TURN ${duelState.turnNumber} · ${esc(getPlayerName(duelState.turnPlayer))}</div>
        <div class="mdd-phase-track">
          ${PHASES.map(ph => `<span class="mdd-ph-dot ${duelState.phase === ph ? 'is-cur' : ''}">${ph}</span>`).join('')}
        </div>
        <div class="mdd-phase-btns">
          ${canBp ? `<button type="button" class="mdd-ph-act-btn btn-bp" data-dphase="BP">${t('進入戰階 (BP)', '进入战阶 (BP)')}</button>` : ''}
          ${canMp2 ? `<button type="button" class="mdd-ph-act-btn" data-dphase="MP2">${t('進入主要2 (MP2)', '进入主要2 (MP2)')}</button>` : ''}
          ${canEp ? `<button type="button" class="mdd-ph-act-btn btn-ep" data-dphase="EP">${t('結束回合 (EP)', '结束回合 (EP)')}</button>` : ''}
        </div>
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

      // Row 3: 中央共用列
      renderPileCellHtml(1, 'banished', t('除外', '除外'), playableMap),
      '<div class="mdd-cell-spacer"></div>',
      renderSingleSlotCellHtml(0, 'emz', 0, 'EMZ 1', playableMap, linkedSlots),
      centerPhaseHudHtml,
      renderSingleSlotCellHtml(0, 'emz', 1, 'EMZ 2', playableMap, linkedSlots),
      '<div class="mdd-cell-spacer"></div>',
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

    // 4. 玩家 HUD 與 MD 連鎖開關
    const p0Pct = Math.max(0, Math.min(100, (p0.lp / 8000) * 100));
    const nsUsed = duelState.normalSummonUsedThisTurn[0];
    document.getElementById('mddHudSelf').innerHTML = `
      <div class="mdd-lp-card ${duelState.turnPlayer === 0 ? 'is-turn' : ''}">
        <div class="mdd-avatar avatar-self">YOU</div>
        <div class="mdd-lp-meta">
          <div class="mdd-lp-top">
            <span class="mdd-pname">${esc(getPlayerName(0))}</span>
            <strong class="mdd-lp-num ${p0.lp <= 2000 ? 'is-low' : ''}">LP ${p0.lp}</strong>
          </div>
          <div class="mdd-lp-bar"><div class="mdd-lp-fill fill-self" style="width:${p0Pct}%"></div></div>
        </div>
      </div>
      <div class="mdd-self-status">
        <span class="mdd-ns-pill ${nsUsed ? 'is-used' : ''}">${t('通召權', '通召权')}：${nsUsed ? t('已用', '已用') : t('可用', '可用')}</span>
      </div>
      <div class="mdd-chain-toggle-group">
        <button type="button" class="mdd-chain-btn mode-${duelState.chainToggle.toLowerCase()}" id="mddChainToggleBtn" title="${t('點擊切換連鎖詢問模式：AUTO (對手動作時詢問) / ON (所有時點皆詢問) / OFF (略過選發連鎖)', '点击切换连锁询问模式：AUTO / ON / OFF')}">
          ${t('連鎖', '连锁')}：${duelState.chainToggle}
        </button>
      </div>
    `;

    // 5. 玩家底部發光手牌列
    const handEl = document.getElementById('mddSelfHand');
    handEl.innerHTML = p0.zones.hand.map(hid => {
      const hc = duelState.cards[hid];
      const acts = playableMap.get(hid) || [];
      const isPlayable = boardInteractive && acts.length > 0;
      const showPop = floatingMenuInstId === hid && isPlayable;
      return `
        <div class="mdd-hand-card-wrap">
          ${showPop ? `<div class="mdd-action-popover is-hand-pop">${acts.map((a, idx) => `<button type="button" class="mdd-pop-btn" data-dact-inst="${hid}" data-dact-idx="${idx}">${esc(a.label)}</button>`).join('')}</div>` : ''}
          <div class="mdd-card mdd-hand-card ${isPlayable ? 'is-playable' : ''} ${selectedInstId === hid ? 'is-selected' : ''}" data-dcard="${hid}">
            <div class="mdd-card-frame">
              <img class="mdd-card-img" src="${getCardPrimaryImg(hc.cardId)}" alt="${esc(getCardNameByCode(hc.cardId))}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${hc.cardId})">
            </div>
          </div>
        </div>
      `;
    }).join('');

    bindBoardAndHandEvents(playableMap);
    renderSidebar();
    renderZoneViewerModal(playableMap);
    renderPromptModal();
  }

  function bindBoardAndHandEvents(playableMap) {
    const root = document.getElementById('mdDuelRoot');
    const chainBtn = document.getElementById('mddChainToggleBtn');
    if (chainBtn) {
      chainBtn.addEventListener('click', () => {
        const order = ['AUTO', 'ON', 'OFF'];
        duelState.chainToggle = order[(order.indexOf(duelState.chainToggle) + 1) % order.length];
        renderAll();
      });
    }

    root.querySelectorAll('[data-dphase]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!isWaitingBoardDecision() || !ocgMod) return;
        const target = btn.dataset.dphase;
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
        if (side === 1 && zone === 'extra' && duelState.players[1].extraFaceUpCount === 0) {
          toast(t('對手的裡側額外牌組為非公開資訊', '对手的里侧额外卡组为非公开资讯'));
          return;
        }
        zoneViewer = { side, zone };
        renderZoneViewerModal(playableMap);
      });
    });

    root.querySelectorAll('[data-dcard]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.dataset.dcard;
        selectedInstId = id;
        previewCardCode = 0;
        const acts = playableMap.get(id) || [];
        if (isWaitingBoardDecision() && acts.length > 0) {
          floatingMenuInstId = floatingMenuInstId === id ? null : id;
        } else {
          floatingMenuInstId = null;
        }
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
    if (side === 1 && zone === 'extra') {
      list = list.filter(id => duelState.cards[id] && duelState.cards[id].extraFaceUp);
    }
    // 將可發動/可特召的卡片排到最前方，方便一鍵點選！
    if (side === 0 && isWaitingBoardDecision()) {
      list.sort((a, b) => ((playableMap.has(b) ? 1 : 0) - (playableMap.has(a) ? 1 : 0)));
    }

    const zTitle = zone === 'extra' ? t('額外牌組', '额外卡组') : (zone === 'gy' ? t('墓地', '墓地') : t('除外區', '除外区'));
    const tilesHtml = list.length === 0
      ? `<div class="mdd-empty-note">${t('此區域目前沒有公開卡片', '此区域目前没有公开卡片')}</div>`
      : list.map(id => {
          const c = duelState.cards[id];
          const pub = isCardPublicToPlayer(c);
          const acts = (side === 0 && isWaitingBoardDecision()) ? (playableMap.get(id) || []) : [];
          const name = pub ? getCardNameByCode(c.cardId) : t('裡側除外卡片', '里侧除外卡片');
          return `
            <div class="mdd-zone-tile ${acts.length > 0 ? 'is-playable' : ''}" data-zview-card="${id}">
              <div class="mdd-zone-thumb">
                ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.cardId)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.cardId})">` : '<div class="mdd-card-back"></div>'}
                ${c.extraFaceUp ? `<span class="mdd-tag tag-ov">${t('表側', '表侧')}</span>` : ''}
              </div>
              <div class="mdd-zone-name">${esc(name)}</div>
              ${acts.map((a, aIdx) => `<button type="button" class="mdd-btn mdd-btn-sm mdd-btn-primary" style="width:100%;" data-zv-act="${id}:${aIdx}">${esc(a.label)}</button>`).join('')}
            </div>
          `;
        }).join('');

    backdrop.classList.add('active');
    backdrop.innerHTML = `
      <div class="mdd-modal">
        <div class="mdd-modal-head">
          <strong>${esc(getPlayerName(side))} — ${esc(zTitle)} (${list.length})</strong>
          <button type="button" class="mdd-close-x" id="mddCloseZoneBtn">✕</button>
        </div>
        <div class="mdd-modal-body">
          <div class="mdd-zone-grid">${tilesHtml}</div>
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
        selectedInstId = tile.dataset.zviewCard;
        previewCardCode = 0;
        renderSidebar();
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

    // 1. 勝負結算畫面
    if (duelState.winner !== null) {
      backdrop.classList.remove('is-vs-loading-screen');
      const won = duelState.winner === 0;
      const draw = duelState.winner === -1;
      backdrop.classList.add('active');
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-result-modal ${won ? 'is-victory' : 'is-defeat'}">
          <div class="mdd-result-banner">${draw ? 'DRAW' : (won ? 'VICTORY' : 'DEFEAT')}</div>
          <div class="mdd-result-sub">${esc(duelState.winReason)}</div>
          <div class="mdd-result-actions">
            <button type="button" class="mdd-btn" id="mddResExitBtn">${t('返回組牌', '返回组牌')}</button>
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddResAgainBtn">${t('再戰一場', '再战一场')}</button>
          </div>
        </div>
      `;
      document.getElementById('mddResExitBtn').addEventListener('click', closeDuelMode);
      document.getElementById('mddResAgainBtn').addEventListener('click', () => beginFreshDuel());
      return;
    }

    // 自由操作階段不遮擋決鬥盤
    if (!currentPrompt || isWaitingBoardDecision()) {
      backdrop.classList.remove('active', 'is-vs-loading-screen');
      backdrop.innerHTML = '';
      return;
    }

    backdrop.classList.add('active');
    const pr = currentPrompt;
    backdrop.classList.toggle('is-vs-loading-screen', pr.kind === 'loading_wasm');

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

    // 3. Master Duel 滿版 VS 對戰進場 Loading 頁面 (簡潔進度條版)
    if (pr.kind === 'loading_wasm') {
      const pct = Math.max(0, Math.min(100, Number(pr.pct || 0)));
      const coverHtml = pr.aceCardId > 0
        ? `<img class="mdd-card-img" src="${getCardPrimaryImg(pr.aceCardId)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${pr.aceCardId})">`
        : '<div class="mdd-card-back"></div>';

      backdrop.innerHTML = `
        <div class="mdd-vs-loading" id="mddVsLoadingScreen">
          <div class="mdd-vs-stage">
            <div class="mdd-vs-fighter is-self">
              <div class="mdd-vs-cover">${coverHtml}</div>
              <div class="mdd-vs-info">
                <span class="mdd-vs-role">DUELIST · YOU</span>
                <strong class="mdd-vs-name">${esc(getPlayerName(0))}</strong>
                <span class="mdd-vs-deck">${esc(duelState.deckName)}</span>
                <div class="mdd-vs-pills">
                  <span class="mdd-vs-pill">${t('主牌組', '主卡组')} ${pr.mainTotal || 0}</span>
                  <span class="mdd-vs-pill">${t('額外', '额外')} ${pr.extraTotal || 0}</span>
                </div>
              </div>
            </div>

            <div class="mdd-vs-center" aria-hidden="true">
              <span class="mdd-vs-letters">VS</span>
            </div>

            <div class="mdd-vs-fighter is-ai">
              <div class="mdd-vs-cover">${coverHtml}</div>
              <div class="mdd-vs-info">
                <span class="mdd-vs-role">MIRROR AI · CPU</span>
                <strong class="mdd-vs-name">${esc(getPlayerName(1))}</strong>
                <span class="mdd-vs-deck">${esc(duelState.deckName)}</span>
                <div class="mdd-vs-pills">
                  <span class="mdd-vs-pill">${t('鏡像同牌組', '镜像同卡组')}</span>
                  <span class="mdd-vs-pill">Master Rule 5</span>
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

    // 4. 開局擲硬幣決定先後攻
    if (pr.kind === 'coin_toss') {
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-coin-modal">
          <div class="mdd-modal-head"><strong>${t('決定先攻 / 後攻', '决定先攻 / 后攻')}</strong></div>
          <div class="mdd-modal-body mdd-coin-body">
            <div class="mdd-coin-circle ${pr.playerWonCoin ? 'coin-win' : 'coin-lose'}">${pr.playerWonCoin ? t('正面', '正面') : t('反面', '反面')}</div>
            <div class="mdd-coin-msg">${pr.playerWonCoin
              ? t('你贏得了擲硬幣！請選擇先攻或後攻（對手：電腦(自己)）', '你赢得了掷硬币！请选择先攻或后攻（对手：电脑(自己)）')
              : t('電腦(自己) 贏得了擲硬幣，並選擇了先攻！', '电脑(自己) 赢得了掷硬币，并选择了先攻！')}</div>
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
            ${pr.count > 1 ? `<span class="mdd-pick-count">${pr._chosen.length} / ${pr.count}</span>` : ''}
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
          <div class="mdd-modal-head"><strong>${t('請選擇「', '请选择「')}${esc(pr.cardName)}${t('」的表示形式', '」的表示形式')}</strong></div>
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

      const tiles = pr.selects.map((c, idx) => {
        const pOrder = pr._picked.indexOf(idx);
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = c.overlay_sequence !== undefined
          ? `${formatZoneShort(c.controller, c.location, c.sequence)}·${t('素材', '素材')}`
          : formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile ${pOrder !== -1 ? 'is-selected-pick' : ''}" data-mpick-idx="${idx}" data-mpick-code="${c.code || 0}">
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
          <div class="mdd-modal-head">
            <strong>${esc(pr.title)}</strong>
            <span class="mdd-pick-count">${t('已選', '已选')} ${pr._picked.length} / ${pr.max}</span>
          </div>
          <div class="mdd-modal-body"><div class="mdd-zone-grid">${tiles}</div></div>
          <div class="mdd-modal-foot">
            ${pr.canCancel ? `<button type="button" class="mdd-btn" id="mddCancelPickBtn">${t('取消', '取消')}</button>` : ''}
            <button type="button" class="mdd-btn mdd-btn-primary" id="mddConfirmPicksBtn" ${isReady ? '' : 'disabled'}>${t('確認選擇', '确认选择')}</button>
          </div>
        </div>
      `;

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

      const unselTiles = pr.unselectCards.map((c, j) => {
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile is-selected-pick" data-unsel-remove="${selLen + j}" data-u-code="${c.code || 0}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
              <span class="mdd-pick-order">#${j + 1}</span>
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
          </div>
        `;
      }).join('');

      const selTiles = pr.selectCards.map((c, i) => {
        const pub = c.code > 0;
        const name = pub ? getCardNameByCode(c.code) : t('裡側卡片', '里侧卡片');
        const zTag = formatZoneShort(c.controller, c.location, c.sequence);
        return `
          <div class="mdd-zone-tile" data-unsel-add="${i}" data-u-code="${c.code || 0}">
            <div class="mdd-zone-thumb">
              ${pub ? `<img class="mdd-card-img" src="${getCardPrimaryImg(c.code)}" alt="${esc(name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${c.code})">` : '<div class="mdd-card-back"></div>'}
              <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
            </div>
            <div class="mdd-zone-name">${esc(name)}</div>
          </div>
        `;
      }).join('');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head">
            <strong>${esc(pr.title)}</strong>
            <span class="mdd-pick-count">${t('已選', '已选')} ${unselLen}</span>
          </div>
          <div class="mdd-modal-body">
            <div class="mdd-zone-grid">${unselTiles}${selTiles}</div>
          </div>
          <div class="mdd-modal-foot">
            ${pr.canCancel && unselLen === 0 ? `<button type="button" class="mdd-btn" id="mddUnselCancelBtn">${t('取消', '取消')}</button>` : ''}
            ${pr.canFinish ? `<button type="button" class="mdd-btn mdd-btn-primary" id="mddUnselFinishBtn">${t('確認完成', '确认完成')}</button>` : ''}
          </div>
        </div>
      `;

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
        const zTag = formatZoneShort(c.controller, c.location, c.sequence);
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
          <div class="mdd-modal-head"><strong>${esc(pr.title)}</strong></div>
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
          <div class="mdd-modal-head"><strong>${esc(pr.title)}</strong></div>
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
      document.getElementById('mddSumAutoBtn').addEventListener('click', () => resolveActivePrompt(solveSelectSumIndicies(pr.msg)));
      document.getElementById('mddSumOkBtn').addEventListener('click', () => {
        if (isReady) {
          const mustIndices = Array.from({ length: must.length }, (_, i) => i);
          resolveActivePrompt([...mustIndices, ...pr._picked.map(i => must.length + i)]);
        }
      });
      return;
    }

    // 11. SELECT_OPTION / 宣言選項清單
    if (pr.kind === 'pick_option') {
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${esc(pr.headTitle || t('請選擇要適用的效果或選項', '请选择要适用的效果或选项'))}</strong></div>
          <div class="mdd-modal-body" style="display:flex;flex-direction:column;gap:0.5rem;">
            ${pr.options.map(o => `<button type="button" class="mdd-bullet-choice" data-dopt-idx="${o.idx}">${esc(o.label)}</button>`).join('')}
          </div>
        </div>
      `;
      backdrop.querySelectorAll('[data-dopt-idx]').forEach(btn => {
        btn.addEventListener('click', () => resolveActivePrompt(Number(btn.dataset.doptIdx)));
      });
      return;
    }

    // 12. SELECT_EFFECTYN / SELECT_YESNO 確認彈窗
    if (pr.kind === 'confirm_yes_no') {
      backdrop.innerHTML = `
        <div class="mdd-modal mdd-modal-sm">
          <div class="mdd-modal-head"><strong>${esc(pr.headTitle || t('效果發動確認', '效果发动确认'))}</strong></div>
          <div class="mdd-modal-body">
            ${pr.code > 0 ? `<div style="display:flex;gap:0.75rem;align-items:center;margin-bottom:0.65rem;">
              <img src="${getCardPrimaryImg(pr.code)}" alt="" style="width:56px;border-radius:4px;" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${pr.code})">
              <div>
                <div class="mdd-confirm-text" style="margin-bottom:0.2rem;font-weight:800;">${esc(pr.title)}</div>
                ${pr.subDesc ? `<div style="font-size:0.76rem;color:#93c5fd;">${esc(pr.subDesc)}</div>` : ''}
              </div>
            </div>` : `<div class="mdd-confirm-text">${esc(pr.title)}</div>`}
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

    // 13. SELECT_CHAIN 二速連鎖確認視窗
    if (pr.kind === 'chain_prompt') {
      const top = duelState.chainStack[duelState.chainStack.length - 1];
      const topDesc = top
        ? `${getPlayerName(top.controller)} ${t('發動了', '发动了')}「${top.cardName}」${top.clauseSym}！`
        : t('目前處於自由二速連鎖時點！', '目前处于自由二速连锁时点！');

      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${t('連鎖確認 (Chain Window)', '连锁确认 (Chain Window)')}</strong></div>
          <div class="mdd-modal-body">
            <div class="mdd-chain-alert">${esc(topDesc)} ${t('是否連鎖發動我方卡片效果？', '是否连锁发动我方卡片效果？')}</div>
            <div class="mdd-zone-grid">
              ${pr.selects.map((s, oIdx) => {
                const name = getCardNameByCode(s.code);
                const sym = decodeClauseSymFromDesc(s.description, s.code);
                const zTag = formatZoneShort(s.controller, s.location, s.sequence);
                return `
                  <div class="mdd-zone-tile is-playable" data-dchain-pick="${oIdx}">
                    <div class="mdd-zone-thumb">
                      <img class="mdd-card-img" src="${getCardPrimaryImg(s.code)}" alt="" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${s.code})">
                      <span class="mdd-tag tag-ov" style="bottom:3px;left:3px;top:auto;">${esc(zTag)}</span>
                    </div>
                    <div class="mdd-zone-name">${esc(name)}${sym ? ` ${esc(sym)}` : ''}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div class="mdd-modal-foot">
            ${!pr.forced ? `<button type="button" class="mdd-btn" id="mddPassChainBtn">${t('不連鎖 (取消)', '不连锁 (取消)')}</button>` : ''}
          </div>
        </div>
      `;
      const passBtn = document.getElementById('mddPassChainBtn');
      if (passBtn) passBtn.addEventListener('click', () => resolveActivePrompt(null));
      backdrop.querySelectorAll('[data-dchain-pick]').forEach(tile => {
        tile.addEventListener('click', () => resolveActivePrompt(Number(tile.dataset.dchainPick)));
      });
      return;
    }

    // 14. ANNOUNCE_CARD 宣言卡名搜尋視窗
    if (pr.kind === 'announce_card') {
      const q = (pr._query || '').trim().toLowerCase();
      const app = getApp();
      const matches = [];
      if (app && app.state && app.state.allCards) {
        for (const c of app.state.allCards.values()) {
          if (matches.length >= 24) break;
          if (q && !c.zh_tw.name.toLowerCase().includes(q) && !c.zh_cn.name.toLowerCase().includes(q)) continue;
          const od = readOcgCardData(c.id);
          if (ocgMod.cardMatchesOpcode(od, pr.opcodes)) {
            matches.push(c);
          }
        }
      }
      backdrop.innerHTML = `
        <div class="mdd-modal">
          <div class="mdd-modal-head"><strong>${t('請輸入關鍵字並選擇要宣言的卡名', '请输入关键字并选择要宣言的卡名')}</strong></div>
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
    const targetCode = previewCardCode || (inst && isCardPublicToPlayer(inst) ? inst.cardId : 0);

    if (!inst && !previewCardCode) {
      detailPanel.innerHTML = `<div class="mdd-empty-note">${t('點擊任一張卡片可檢視效果、即時數值與超量素材。', '点击任一张卡片可检视效果、即时数值与超量素材。')}</div>`;
    } else if (inst && !isCardPublicToPlayer(inst)) {
      detailPanel.innerHTML = `
        <div class="mdd-detail-hidden">
          <div class="mdd-hidden-back"><div class="mdd-card-back"></div></div>
          <strong>${t('非公開資訊卡片', '非公开资讯卡片')}</strong>
          <p>${t('此卡片為電腦(自己)的手牌或裡側表示卡片，翻開或送入墓地前無法檢視內容。', '此卡片为电脑(自己)的手牌或里侧表示卡片，翻开或送入墓地前无法检视内容。')}</p>
        </div>
      `;
    } else if (inst && inst.isToken && !getCardMeta(targetCode)) {
      detailPanel.innerHTML = `
        <div class="mdd-detail-title">${esc(getCardNameByCode(targetCode))}</div>
        <div class="mdd-detail-chips"><span>TOKEN</span><span>LV ${inst.level}</span><span>ATK ${inst.atk} / DEF ${inst.def}</span></div>
      `;
    } else {
      const meta = getCardMeta(targetCode);
      const langObj = meta ? (isTw() ? meta.zh_tw : meta.zh_cn) : null;
      const liveAtk = inst ? inst.atk : (meta && meta.data ? (meta.data.atk >= 0 ? meta.data.atk : '?') : 0);
      const liveDef = inst ? inst.def : (meta && meta.data ? (meta.data.def >= 0 ? meta.data.def : '?') : 0);
      const liveLv = inst ? inst.level : (meta && meta.data ? meta.data.level : 0);
      const ovHtml = inst && inst.overlays && inst.overlays.length > 0
        ? `<div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('疊放超量素材', '叠放超量素材')} (${inst.overlays.length})</div><div class="mdd-detail-txt">${inst.overlays.map(c => `● ${esc(getCardNameByCode(c))}`).join('\n')}</div></div>`
        : '';

      detailPanel.innerHTML = langObj ? `
        <div class="mdd-detail-head">
          <img class="mdd-detail-img" src="${getCardPrimaryImg(meta.id)}" alt="${esc(langObj.name)}" onerror="window.ygoApp && window.ygoApp.handleImageError(this, ${meta.id})">
          <div>
            <div class="mdd-detail-title">${esc(langObj.name)}</div>
            <div class="mdd-detail-sub">${esc(langObj.typesStr || '')}</div>
            ${meta.data.type & 0x1 ? `<div class="mdd-detail-chips"><span>${meta.data.isLink ? `LINK-${meta.data.level}` : `${meta.data.type & 0x800000 ? 'RANK' : 'LV'} ${liveLv}`}</span><span>ATK ${liveAtk}${meta.data.isLink ? '' : ` / DEF ${liveDef}`}</span></div>` : ''}
          </div>
        </div>
        ${ovHtml}
        ${langObj.pdesc ? `<div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('靈擺效果', '灵摆效果')}</div><div class="mdd-detail-txt">${esc(langObj.pdesc.trim())}</div></div>` : ''}
        <div class="mdd-detail-box"><div class="mdd-detail-lbl">${t('卡片效果', '卡片效果')}</div><div class="mdd-detail-txt">${esc((langObj.desc || '').trim())}</div></div>
      ` : '';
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
    setAiDelay: (ms) => { aiDelayMs = Math.max(10, Number(ms) || 100); },
    getState: () => duelState,
    getEngineInfo: () => ({
      isWasm: Boolean(ocgCore),
      version: ocgVersion,
      hasJspi: ocgHasJspi,
      loadedLuaCount: luaMemoryCache.size,
      loadedScripts: [...luaMemoryCache.keys()]
    })
  };
})();
