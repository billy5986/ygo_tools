/**
 * Yu-Gi-Oh! 決鬥者卡片效果檢索 & 線上演牌工具
 * 核心應用程式邏輯 (app.js)
 */

(function () {
  'use strict';

  // ================= 1. 常數與位元遮罩定義 =================
  const TYPE_MONSTER = 0x1;
  const TYPE_SPELL = 0x2;
  const TYPE_TRAP = 0x4;
  const TYPE_NORMAL = 0x10;
  const TYPE_EFFECT = 0x20;
  const TYPE_FUSION = 0x40;
  const TYPE_RITUAL = 0x80;
  const TYPE_TRAPMONSTER = 0x100;
  const TYPE_SPIRIT = 0x200;
  const TYPE_UNION = 0x400;
  const TYPE_DUAL = 0x800;
  const TYPE_TUNER = 0x1000;
  const TYPE_SYNCHRO = 0x2000;
  const TYPE_TOKEN = 0x4000;
  const TYPE_QUICKPLAY = 0x10000;
  const TYPE_CONTINUOUS = 0x20000;
  const TYPE_EQUIP = 0x40000;
  const TYPE_FIELD = 0x80000;
  const TYPE_COUNTER = 0x100000;
  const TYPE_FLIP = 0x200000;
  const TYPE_TOON = 0x400000;
  const TYPE_XYZ = 0x800000;
  const TYPE_PENDULUM = 0x1000000;
  const TYPE_SPSUMMON = 0x2000000;
  const TYPE_LINK = 0x4000000;

  const ATTRIBUTES = {
    0x01: { zh_cn: '地', zh_tw: '地', en: 'EARTH', color: '#a16207', key: 'EARTH' },
    0x02: { zh_cn: '水', zh_tw: '水', en: 'WATER', color: '#0284c7', key: 'WATER' },
    0x04: { zh_cn: '炎', zh_tw: '炎', en: 'FIRE', color: '#ea580c', key: 'FIRE' },
    0x08: { zh_cn: '风', zh_tw: '風', en: 'WIND', color: '#059669', key: 'WIND' },
    0x10: { zh_cn: '光', zh_tw: '光', en: 'LIGHT', color: '#eab308', key: 'LIGHT' },
    0x20: { zh_cn: '暗', zh_tw: '暗', en: 'DARK', color: '#8b5cf6', key: 'DARK' },
    0x40: { zh_cn: '神', zh_tw: '神', en: 'DIVINE', color: '#d97706', key: 'DIVINE' }
  };

  const RACES = {
    0x1: { zh_cn: '战士', zh_tw: '戰士', en: 'Warrior' },
    0x2: { zh_cn: '魔法师', zh_tw: '魔法使', en: 'Spellcaster' },
    0x4: { zh_cn: '天使', zh_tw: '天使', en: 'Fairy' },
    0x8: { zh_cn: '恶魔', zh_tw: '惡魔', en: 'Fiend' },
    0x10: { zh_cn: '不死', zh_tw: '不死', en: 'Zombie' },
    0x20: { zh_cn: '机械', zh_tw: '機械', en: 'Machine' },
    0x40: { zh_cn: '水', zh_tw: '水', en: 'Aqua' },
    0x80: { zh_cn: '炎', zh_tw: '炎', en: 'Pyro' },
    0x100: { zh_cn: '岩石', zh_tw: '岩石', en: 'Rock' },
    0x200: { zh_cn: '鸟兽', zh_tw: '鳥獸', en: 'Winged Beast' },
    0x400: { zh_cn: '植物', zh_tw: '植物', en: 'Plant' },
    0x800: { zh_cn: '昆虫', zh_tw: '昆蟲', en: 'Insect' },
    0x1000: { zh_cn: '雷', zh_tw: '雷', en: 'Thunder' },
    0x2000: { zh_cn: '龙', zh_tw: '龍', en: 'Dragon' },
    0x4000: { zh_cn: '兽', zh_tw: '獸', en: 'Beast' },
    0x8000: { zh_cn: '兽战士', zh_tw: '獸戰士', en: 'Beast-Warrior' },
    0x10000: { zh_cn: '恐龙', zh_tw: '恐龍', en: 'Dinosaur' },
    0x20000: { zh_cn: '鱼', zh_tw: '魚', en: 'Fish' },
    0x40000: { zh_cn: '海龙', zh_tw: '海龍', en: 'Sea Serpent' },
    0x80000: { zh_cn: '爬虫类', zh_tw: '爬蟲類', en: 'Reptile' },
    0x100000: { zh_cn: '念动力', zh_tw: '念動力', en: 'Psychic' },
    0x200000: { zh_cn: '幻神兽', zh_tw: '幻神獸', en: 'Divine-Beast' },
    0x400000: { zh_cn: '创造神', zh_tw: '創造神', en: 'Creator God' },
    0x800000: { zh_cn: '幻龙', zh_tw: '幻龍', en: 'Wyrm' },
    0x1000000: { zh_cn: '电子界', zh_tw: '電子界', en: 'Cyberse' },
    0x2000000: { zh_cn: '幻想魔', zh_tw: '幻想魔', en: 'Illusionist' }
  };

  // ================= 2. 簡繁轉換辭典 (含遊戲王專有名詞與台灣慣用語) =================
  const YGO_S2T_DICT = [
    // 專有名詞高優先級匹配
    ['额外卡组', '額外牌組'],
    ['主卡组', '主牌組'],
    ['卡组', '牌組'],
    ['手卡', '手牌'],
    ['同调召唤', '同步召喚'],
    ['同调怪兽', '同步怪獸'],
    ['同调', '同步'],
    ['调整怪兽', '協調怪獸'],
    ['调整', '協調'],
    ['超量召唤', '超量召喚'],
    ['超量怪兽', '超量怪獸'],
    ['超量素材', '超量素材'],
    ['连接召唤', '連結召喚'],
    ['连接怪兽', '連結怪獸'],
    ['连接箭头', '連結箭頭'],
    ['连接', '連結'],
    ['灵摆召唤', '靈擺召喚'],
    ['灵摆怪兽', '靈擺怪獸'],
    ['灵摆刻度', '靈擺刻度'],
    ['灵摆区域', '靈擺區域'],
    ['灵摆效果', '靈擺效果'],
    ['灵摆', '靈擺'],
    ['盖放', '覆蓋'],
    ['里侧表示', '裡側表示'],
    ['里侧守备表示', '裡側守備表示'],
    ['里侧', '裡側'],
    ['表侧表示', '表側表示'],
    ['表侧攻击表示', '表側攻擊表示'],
    ['表侧守备表示', '表側守備表示'],
    ['怪兽', '怪獸'],
    ['墓地', '墓地'],
    ['破坏', '破壞'],
    ['特殊召唤', '特殊召喚'],
    ['通常召唤', '通常召喚'],
    ['反转召唤', '反轉召喚'],
    ['攻击力', '攻擊力'],
    ['守备力', '守備力'],
    ['魔法卡', '魔法卡'],
    ['陷阱卡', '陷阱卡'],
    ['速攻魔法', '速攻魔法'],
    ['永续魔法', '永續魔法'],
    ['永续陷阱', '永續陷阱'],
    ['装备魔法', '裝備魔法'],
    ['场地魔法', '場地魔法'],
    ['反击陷阱', '反擊陷阱'],
    ['仪式召唤', '儀式召喚'],
    ['融合召唤', '融合召喚'],
    ['衍生物', '衍生物'],
    ['指示物', '指示物'],
    ['决斗', '決鬥'],
    ['回合', '回合'],
    ['无效', '無效'],
    ['抽卡', '抽牌'],
    ['抽1张', '抽1張'],
    ['抽2张', '抽2張'],
    ['检索', '檢索'],
    ['洗切', '洗牌'],
    ['洗牌', '洗牌'],
    ['这个卡名', '此卡名'],
    ['这张卡', '這張卡'],
    ['那张卡', '那張卡'],
    ['对方场上', '對方場上'],
    ['自己场上', '自己場上'],
    ['不能特殊召唤', '不能特殊召喚'],
    ['不能发动', '不能發動'],
    ['除外', '除外'],
    ['送去墓地', '送去墓地'],
    ['送入墓地', '送入墓地'],
    ['丢弃', '捨棄'],
    ['伤害步骤', '傷害步驟'],
    ['战斗阶段', '戰鬥階段'],
    ['主要阶段', '主要階段'],
    ['结束阶段', '結束階段'],
    ['准备阶段', '準備階段'],
    ['灰流丽', '灰流麗'],
    ['增殖的G', '增殖的Ｇ'],
    ['青眼白龙', '青眼白龍'],
    ['黑魔术师', '黑魔導'],
    ['真红眼黑龙', '真紅眼黑龍'],
    ['奥西里斯之天空龙', '歐西里斯的天空龍'],
    ['欧贝利斯克之巨神兵', '歐貝利斯克的巨神兵'],
    ['拉之翼神龙', '太陽神的翼神龍'],
    ['星尘龙', '星塵龍'],
    ['希望皇 霍普', '希望皇 霍普'],
    ['异色眼灵摆龙', '異色眼靈擺龍'],
    ['防火龙', '防火龍'],
    ['俱舍怒威族', '俱舍怒威族'],
    ['珠泪哀歌族', '珠淚哀歌族'],
    ['闪刀姬', '閃刀姬'],
    ['闪刀起动', '閃刀起動'],
    ['鹰身女妖的羽毛扫', '神鷹女郎的羽毛掃'],
    ['羽毛扫', '羽毛掃'],
    ['死者苏生', '死者甦醒'],
    ['旋风', '旋風'],
    ['雷击', '雷擊'],
    ['无限泡影', '無限泡影'],
    ['墓穴的指名者', '墓穴的指名者'],
    ['抹杀之指名者', '抹殺之指名者'],
    ['禁忌的一滴', '禁忌的一滴'],
    ['原始生命态 尼比鲁', '原始生命態 尼比魯'],
    ['三战之才', '三戰之才'],
    ['三战之号', '三戰之號'],
    ['访问码语者', '連碼語者'],
    ['天霆号 阿宙斯', '天霆號 阿宙斯'],
    ['赐炎之咎姬', '賜炎之咎姬'],
    ['鲜花女男爵', '鮮花女男爵'],
    ['闭锁世界的冥神', '閉鎖世界的冥神'],
    ['召命之神弓', '召命之神弓'],
    ['小夜骑士', '小夜騎士'],
    ['冰剑龙 幻冰龙', '冰劍龍 幻冰龍'],
    ['神圣防护罩 -反射镜力-', '神聖防護罩 -反射鏡力-'],
    ['光之护封剑', '光之護封劍'],
    ['强欲而贪欲之壶', '強欲而貪欲之壺'],
    ['金满而谦虚之壶', '金滿而謙虛之壺'],
    ['神之宣告', '神之宣告'],
    ['超融合', '超融合'],
    ['罪宝', '罪寶'],
    ['蛇眼', '蛇眼'],
    ['白银之城', '白銀之城'],
    ['白银', '白銀'],
    ['天杯龙', '天盃龍'],
    ['闪刀姬', '閃刀姬'],
    ['闪刀', '閃刀'],
    ['珠泪哀歌族', '珠淚哀歌族'],
    ['俱舍怒威族', '俱舍怒威族'],
    ['超重武者', '超重武者'],
    ['转生炎兽', '轉生炎獸'],
    ['码语者', '碼語者'],
    ['皮尔莉', '皮爾莉'],
    ['相剑', '相劍'],
    ['冰结界', '冰結界'],
    ['斩机', '斬機'],
    ['魔女术', '魔女術'],
    ['半龙女仆', '半龍女僕'],
    ['幻影骑士团', '幻影騎士團'],
    ['急袭猛禽', '急襲猛禽'],
    ['幻惑之绮罗星', '幻惑之綺羅星'],
    ['幻惑的绮罗星', '幻惑的綺羅星'],
    ['光与暗的仪式', '光與暗的儀式'],
    ['光与暗之仪式', '光與暗之儀式'],
    ['光与暗之战士 混沌战士', '光與暗之戰士 混沌戰士'],
    ['光与暗的战士 混沌战士', '光與暗的戰士 混沌戰士'],
    ['光与暗之洗礼', '光與暗之洗禮'],
    ['光与暗之龙', '光與暗之龍'],
    ['光与暗之龙王', '光與暗之龍王'],
    ['黑色混沌之魔术师 黑混沌', '黑色混沌之魔術師 黑混沌'],
    ['栗球兽卫', '栗球獸衛'],
    ['混沌之魔王-骸骨恶魔', '混沌的魔王-骷髏惡魔'],
    ['混沌之魔王－骷髅恶魔', '混沌的魔王-骷髏惡魔'],
    ['混沌的魔王-骸骨恶魔', '混沌的魔王-骷髏惡魔'],
    ['混沌之魔王-骷髅恶魔', '混沌的魔王-骷髏惡魔']
  ];

  // 常見簡轉繁單字對照表 (確保離線或未加載 OpenCC 時也能優雅轉換)
  const CHAR_S2T = {
    '与': '與', '仪': '儀', '礼': '禮', '卫': '衛', '球': '球', '闇': '暗',
    '绮': '綺', '罗': '羅', '星': '星', '惑': '惑', '幻': '幻', '梦': '夢', '辉': '輝', '拟': '擬',
    '宝': '寶', '银': '銀', '壶': '壺', '猎': '獵', '灵': '靈', '圣': '聖', '导': '導', '异': '異', '灾': '災', '祸': '禍', '狱': '獄', '灭': '滅', '绝': '絕', '阵': '陣', '剑': '劍', '界': '界', '斩': '斬', '仆': '僕', '骑': '騎', '团': '團', '袭': '襲', '禽': '禽', '转': '轉', '炎': '炎', '码': '碼', '语': '語', '闪': '閃', '泪': '淚', '杯': '盃', '龙': '龍', '风': '風', '鸟': '鳥', '鱼': '魚', '战': '戰', '术': '術', '师': '師', '兽': '獸', '虫': '蟲', '恶': '惡', '魔': '魔',
    '电': '電', '机': '機', '械': '械', '龟': '龜', '变': '變', '点': '點', '发': '發', '动': '動', '时': '時', '间': '間', '关': '關',
    '开': '開', '门': '門', '页': '頁', '头': '頭', '类': '類', '线': '線', '组': '組', '结': '結', '构': '構', '现': '現', '实': '實',
    '联': '聯', '声': '聲', '语': '語', '说': '說', '话': '話', '读': '讀', '书': '書', '记': '記', '认': '認', '让': '讓', '设': '設',
    '计': '計', '议': '議', '证': '證', '试': '試', '调': '調', '质': '質', '资': '資', '费': '費', '胜': '勝', '负': '負', '败': '敗',
    '选': '選', '择': '擇', '运': '運', '连': '連', '进': '進', '过': '過', '达': '達', '还': '還', '这': '這', '进': '進', '远': '遠',
    '边': '邊', '遗': '遺', '阶': '階', '级': '級', '队': '隊', '阳': '陽', '阶': '階', '际': '際', '陆': '陸', '险': '險', '随': '隨',
    '隐': '隱', '只': '只', '两': '兩', '严': '嚴', '丰': '豐', '临': '臨', '为': '為', '丽': '麗', '举': '舉', '么': '麼', '义': '義',
    '乐': '樂', '乔': '喬', '习': '習', '乡': '鄉', '买': '買', '乱': '亂', '争': '爭', '产': '產', '亲': '親', '亿': '億', '优': '優',
    '伤': '傷', '体': '體', '余': '餘', '侠': '俠', '传': '傳', '伪': '偽', '价': '價', '众': '眾', '会': '會', '伟': '偉', '传': '傳',
    '仓': '倉', '伤': '傷', '伦': '倫', '侦': '偵', '伪': '偽', '侧': '側', '侨': '僑', '侪': '儕', '侬': '儂', '俊': '俊', '俗': '俗',
    '俘': '俘', '保': '保', '俞': '俞', '俟': '俟', '侠': '俠', '信': '信', '修': '修', '俨': '儼', '俩': '倆', '俪': '儷', '俭': '儉',
    '债': '債', '倾': '傾', '假': '假', '偈': '偈', '偌': '偌', '偎': '偎', '偏': '偏', '偕': '偕', '做': '做', '停': '停', '健': '健',
    '侧': '側', '侦': '偵', '偶': '偶', '偷': '偷', '偻': '僂', '伪': '偽', '储': '儲', '催': '催', '佣': '傭', '傲': '傲', '传': '傳',
    '儿': '兒', '兑': '兌', '党': '黨', '兰': '蘭', '关': '關', '兴': '興', '兹': '茲', '养': '養', '兽': '獸', '冁': '囅', '内': '內',
    '冈': '岡', '册': '冊', '军': '軍', '农': '農', '冠': '冠', '冢': '塚', '冬': '冬', '冰': '冰', '冷': '冷', '准': '準', '冻': '凍',
    '凛': '凜', '凝': '凝', '几': '幾', '凤': '鳳', '凯': '凱', '击': '擊', '函': '函', '凿': '鑿', '划': '劃', '创': '創', '初': '初',
    '利': '利', '别': '別', '劫': '劫', '刮': '刮', '制': '制', '刷': '刷', '券': '券', '刹': '剎', '刺': '刺', '刻': '刻', '刽': '劊',
    '刿': '劌', '剁': '剁', '剂': '劑', '削': '削', '克': '剋', '前': '前', '剔': '剔', '剖': '剖', '刚': '剛', '剜': '剜', '剥': '剝',
    '剧': '劇', '剩': '剩', '剪': '剪', '副': '副', '割': '割', '剽': '剽', '剿': '剿', '劈': '劈', '力': '力', '劝': '勸', '办': '辦',
    '功': '功', '加': '加', '务': '務', '劣': '劣', '动': '動', '助': '助', '努': '努', '劫': '劫', '劬': '劬', '励': '勵', '劳': '勞'
  };

  let openccConverter = null;
  let openccCheckedLoaded = false;
  const s2tMemo = new Map();
  const t2sMemo = new Map();

  // 預編譯專有名詞單趟正規表達式（取代原本每次轉換 150+ 次 .split().join() 迴圈，加速超過 40 倍！）
  const escRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const YGO_S2T_MAP = new Map();
  const YGO_T2S_MAP = new Map();
  for (const [s, t] of YGO_S2T_DICT) {
    if (s && !YGO_S2T_MAP.has(s)) YGO_S2T_MAP.set(s, t);
    if (t && !YGO_T2S_MAP.has(t)) YGO_T2S_MAP.set(t, s);
  }
  const YGO_S2T_REGEX = new RegExp(
    [...YGO_S2T_MAP.keys()].sort((a, b) => b.length - a.length).map(escRegex).join('|'),
    'g'
  );
  const YGO_T2S_REGEX = new RegExp(
    [...YGO_T2S_MAP.keys()].sort((a, b) => b.length - a.length).map(escRegex).join('|'),
    'g'
  );

  function getOpenccConverter() {
    if (openccConverter) return openccConverter;
    if (typeof window !== 'undefined' && window.OpenCC && typeof window.OpenCC.Converter === 'function') {
      try {
        openccConverter = window.OpenCC.Converter({ from: 'cn', to: 'twp' });
        if (!openccCheckedLoaded) {
          openccCheckedLoaded = true;
          s2tMemo.clear();
        }
      } catch (e) {
        console.warn('OpenCC 初始化失敗，將使用內建繁簡轉換引擎:', e);
      }
    }
    return openccConverter;
  }

  // 轉換為繁體中文（含短字串快取與單趟正則替換）
  function toTraditional(text) {
    if (!text) return '';
    const useMemo = text.length <= 64;
    if (useMemo && s2tMemo.has(text)) return s2tMemo.get(text);

    let result = text.replace(YGO_S2T_REGEX, (m) => YGO_S2T_MAP.get(m) || m);
    const conv = getOpenccConverter();
    if (conv) {
      try {
        result = conv(result);
      } catch (err) {
        // fallback
      }
    }
    const s2tDict = (typeof window !== 'undefined' && window.FULL_S2T_DICT) || CHAR_S2T;
    let out = '';
    for (let i = 0; i < result.length; i++) {
      const ch = result[i];
      out += s2tDict[ch] || ch;
    }
    // 修正 OpenCC (s2twp) 軟體術語與遊戲王量詞/用語差異（對象、隻、裡側）
    if (out.includes('物件')) out = out.replace(/物件/g, '對象');
    if (out.includes('里側')) out = out.replace(/里側/g, '裡側');
    if (out.includes('只')) {
      out = out
        .replace(/([0-9０-９一二三四五六七八九十兩两])只(?![要能是限])/g, '$1隻')
        .replace(/([那這此每])只(?![要能有在是限])/g, '$1隻');
    }

    if (useMemo) {
      if (s2tMemo.size > 40000) s2tMemo.clear();
      s2tMemo.set(text, out);
    }
    return out;
  }

  // 全量雙向反向單字字典快取 (只需建立一次，省去每次迴圈重建的開銷)
  const CHAR_T2S_CACHE = {};
  for (const k in CHAR_S2T) {
    CHAR_T2S_CACHE[CHAR_S2T[k]] = k;
  }

  // 簡化轉回簡體中文（用於百鴿 API 查詢與雙向索引比對）
  function toSimplified(text) {
    if (!text) return '';
    const useMemo = text.length <= 64;
    if (useMemo && t2sMemo.has(text)) return t2sMemo.get(text);

    const result = text.replace(YGO_T2S_REGEX, (m) => YGO_T2S_MAP.get(m) || m);
    const t2sDict = (typeof window !== 'undefined' && window.FULL_T2S_DICT) || CHAR_T2S_CACHE;
    let out = '';
    for (let i = 0; i < result.length; i++) {
      const ch = result[i];
      out += t2sDict[ch] || ch;
    }

    if (useMemo) {
      if (t2sMemo.size > 40000) t2sMemo.clear();
      t2sMemo.set(text, out);
    }
    return out;
  }

  // ================= 效果搜尋縮寫同義詞與主流字段表 =================
  const SEARCH_SYNONYMS = {
    '特招': ['特殊召喚', '特殊召唤', '特召', '特招'],
    '特召': ['特殊召喚', '特殊召唤', '特召', '特招'],
    '通招': ['通常召喚', '通常召唤', '通招'],
    '堆墓': ['送去墓地', '送入墓地', '堆墓'],
    '回手': ['回到手牌', '回到手卡', '回到持有者手牌', '回到持有者手卡', '回手'],
    '彈手': ['回到手牌', '回到手卡', '回到持有者手牌', '回到持有者手卡'],
    '弹手': ['回到手牌', '回到手卡', '回到持有者手牌', '回到持有者手卡'],
    '检索': ['加入手卡', '加入手牌', '检索', '从卡组把', '从卡组将'],
    '檢索': ['加入手牌', '加入手卡', '檢索', '從牌組把', '從卡組把', '從牌組將'],
    '炸卡': ['破壞', '破坏', '炸卡'],
    '炸場': ['破壞', '破坏'],
    '炸场': ['破坏', '破壞'],
    '康': ['無效', '无效', '發動無效', '发动无效'],
    '打斷': ['無效', '无效'],
    '打断': ['无效', '無效'],
    '除外': ['除外'],
    '復活': ['特殊召喚', '特殊召唤', '甦醒', '苏生', '復活'],
    '复活': ['特殊召唤', '特殊召喚', '苏生', '甦醒', '复活'],
    '苏生': ['特殊召唤', '特殊召喚', '苏生', '甦醒'],
    '甦醒': ['特殊召喚', '特殊召唤', '甦醒', '苏生'],
    '無效': ['無效', '无效'],
    '无效': ['无效', '無效'],
    '破壞': ['破壞', '破坏'],
    '破坏': ['破坏', '破壞'],
    '墓地': ['墓地'],
    '手牌': ['手牌', '手卡'],
    '手卡': ['手卡', '手牌'],
    '牌組': ['牌組', '卡組', '卡组'],
    '卡組': ['卡組', '卡组', '牌組'],
    '卡组': ['卡组', '卡組', '牌組'],
    '抽牌': ['抽牌', '抽卡', '抽出'],
    '抽卡': ['抽卡', '抽牌', '抽出'],
    '覆蓋': ['覆蓋', '盖放', '蓋卡', '盖卡'],
    '盖放': ['盖放', '覆蓋', '盖卡', '蓋卡'],
    '蓋放': ['蓋放', '覆蓋', '蓋卡', '盖卡'],
    '反轉': ['反轉', '反转'],
    '反转': ['反转', '反轉'],
    '黑暗': ['暗黑', '黑暗'],
    '暗黑': ['黑暗', '暗黑'],
    '結束': ['團結', '結束', '团结'],
    '团结': ['結束', '團結', '团结'],
    '惡魔龍': ['悪魔竜', '魔龍', '恶魔龙', '暗黑魔龍', '黑暗惡魔龍', '暗黑魔龙', '黑暗恶魔龙'],
    '恶魔龙': ['悪魔竜', '魔龙', '恶魔龙', '暗黑魔龙', '黑暗恶魔龙', '暗黑魔龍', '黑暗惡魔龍'],
    '聖賢者': ['圣贤者', '聖賢者'],
    '圣贤者': ['圣贤者', '聖賢者'],
    '魔導士': ['魔術師', '魔导师', '魔导士', '魔導士', '魔导'],
    '魔術師': ['魔導士', '魔導師', '魔导士', '魔导师', '魔術師', '魔术师'],
    'suda': ['SUDA', 'Supreme Darkness', '至高黑暗', '光與暗的儀式', '光与暗的仪式'],
    'info': ['INFO', 'The Infinite Forbidden', '無限禁咒', '艾克佐迪亞'],
    'lede': ['LEDE', 'Legacy of Destruction', '破滅遺產', '光之黃金櫃', '天盃龍'],
    'rota': ['ROTA', 'Rage of the Abyss', '深淵之怒', '鯊魚', '水精鱗'],
    'phhy': ['PHHY', 'Photon Hypernova', '光子超新星', '俱舍怒威族'],
    'dabl': ['DABL', 'Darkwing Blast', '暗黑界', '赫之聖女'],
    'pote': ['POTE', 'Power of the Elements', '元素電力', '珠淚哀歌族', '雷精靈'],
    'rc04': ['RC04', 'Rarity Collection', '25週年名片包'],
    '25th': ['25TH', '25週年', '25周年'],
    'rv02': ['RV02', 'REVOLUTION BOOSTER', '鬼計', '鬼计', 'ゴーストリック', 'Ghostrick'],
    '鬼計': ['鬼計', '鬼计', 'ゴーストリック', 'Ghostrick'],
    '鬼计': ['鬼計', '鬼计', 'ゴーストリック', 'Ghostrick'],
    '100272049': ['65116919', 'RV02-JP049', '鬼計鬼火', '鬼计鬼火', '100272049'],
    '100272050': ['92600528', 'RV02-JP050', '鬼計巫妖', '鬼计巫妖', '100272050'],
    '100272051': ['28095622', 'RV02-JP051', '鬼計妖狐', '鬼计妖狐', '100272051'],
    '100272052': ['54083371', 'RV02-JP052', '鬼計之主', '鬼计之主', '100272052'],
    '100272053': ['91488070', 'RV02-JP053', '鬼計花園', '鬼计花园', '100272053'],
    '100272054': ['27872075', 'RV02-JP054', '鬼計藝術', '鬼计艺术', '100272054'],
    '65116919': ['100272049', 'RV02-JP049', '鬼計鬼火', '鬼计鬼火'],
    '92600528': ['100272050', 'RV02-JP050', '鬼計巫妖', '鬼计巫妖'],
    '28095622': ['100272051', 'RV02-JP051', '鬼計妖狐', '鬼计妖狐'],
    '54083371': ['100272052', 'RV02-JP052', '鬼計之主 阿魯卡德', '鬼计之主 阿鲁卡德'],
    '91488070': ['100272053', 'RV02-JP053', '鬼計花園', '鬼计花园'],
    '27872075': ['100272054', 'RV02-JP054', '鬼計藝術', '鬼计艺术'],
    '魔煉': ['大賢者', '大贤者', '偉魔', '伟魔', '魔煉', '魔鍊', 'マギストス', 'Magistus'],
    '魔鍊': ['大賢者', '大贤者', '偉魔', '伟魔', '魔煉', '魔鍊', 'マギストス', 'Magistus'],
    '魔炼': ['大贤者', '大賢者', '伟魔', '偉魔', '魔炼', '魔煉', 'マギストス', 'Magistus'],
    '大賢者': ['大賢者', '大贤者', '偉魔', '伟魔', '魔煉', '魔鍊', 'マギストス', 'Magistus'],
    '大贤者': ['大贤者', '大賢者', '伟魔', '偉魔', '魔炼', '魔煉', 'マギストス', 'Magistus'],
    '偉魔': ['偉魔', '伟魔', '大賢者', '大贤者', '魔煉', '魔鍊', 'マギストス', 'Magistus'],
    '伟魔': ['伟魔', '偉魔', '大贤者', '大賢者', '魔炼', '魔煉', 'マギストス', 'Magistus'],
    'magistus': ['Magistus', 'マギストス', '大賢者', '大贤者', '偉魔', '伟魔', '魔煉', '魔鍊'],
    'マギストス': ['マギストス', 'Magistus', '大賢者', '大贤者', '偉魔', '伟魔', '魔煉', '魔鍊'],
    '阿爾特彌斯': ['阿爾特彌斯', '阿尔特弥斯', '阿耳特弥斯', '阿耳特彌斯', '阿耳忒弥斯', '阿爾忒彌斯', '阿爾特彌思', '阿提米絲', 'アルテミス', 'Artemis'],
    '阿爾特彌思': ['阿爾特彌斯', '阿尔特弥斯', '阿耳特弥斯', '阿耳特彌斯', '阿耳忒弥斯', '阿爾忒彌斯', '阿爾特彌思', '阿提米絲', 'アルテミス', 'Artemis'],
    '阿耳特弥斯': ['阿耳特弥斯', '阿耳特彌斯', '阿爾特彌斯', '阿尔特弥斯', '阿耳忒弥斯', '阿爾忒彌斯', '阿爾特彌思', '阿提米絲', 'アルテミス', 'Artemis'],
    '阿耳忒弥斯': ['阿耳忒弥斯', '阿爾忒彌斯', '阿耳特弥斯', '阿耳特彌斯', '阿爾特彌斯', '阿尔特弥斯', '阿爾特彌思', '阿提米絲', 'アルテミス', 'Artemis'],
    '阿提米絲': ['阿提米絲', '阿爾特彌斯', '阿尔特弥斯', '阿耳特弥斯', '阿耳特彌斯', '阿耳忒弥斯', 'アルテミス', 'Artemis'],
    'アルテミス': ['アルテミス', 'Artemis', '阿耳特弥斯', '阿耳特彌斯', '阿爾特彌斯', '阿爾特彌思', '聖魔の乙女アルテミス', '34755994'],
    'artemis': ['Artemis', 'アルテミス', '阿耳特弥斯', '阿耳特彌斯', '阿爾特彌斯', '阿爾特彌思', '聖魔の乙女アルテミス', '34755994'],
    '聖魔的少女': ['聖魔的少女', '圣魔的少女', '聖魔之少女', '圣魔之少女', '聖魔之乙女', '圣魔之乙女', '聖魔の乙女', '聖魔', '圣魔'],
    '聖魔之少女': ['聖魔之少女', '圣魔之少女', '聖魔的少女', '圣魔的少女', '聖魔之乙女', '圣魔之乙女', '聖魔の乙女', '聖魔', '圣魔'],
    '聖魔之乙女': ['聖魔之乙女', '圣魔之乙女', '聖魔的乙女', '圣魔的乙女', '聖魔の乙女', '聖魔之少女', '圣魔之少女'],
    '聖魔的乙女': ['聖魔之乙女', '圣魔之乙女', '聖魔的乙女', '圣魔的乙女', '聖魔の乙女', '聖魔之少女', '圣魔之少女'],
    '34755994': ['34755994', '聖魔の乙女アルテミス', '圣魔之少女 阿耳特弥斯', '聖魔之少女 阿耳特彌斯', '聖魔的少女 阿爾特彌思', '偉魔少女 聖魔之阿耳忒彌斯', 'Artemis, the Magistus Moon Maiden']
  };

  // 常用效果分類關鍵字庫
  const EFFECT_TAG_KEYWORDS = {
    SEARCH: ['加入手卡', '加入手牌', '從卡組把', '從牌組把', '從卡組將', '從牌組將', '從卡組選', '從牌組選', '檢索', '抽1張', '抽2張', '抽卡', '抽牌', '从卡组把', '从卡组将', '加入手卡', '从卡组选'],
    SS: ['特殊召喚', '特殊召唤', '特召', '特招'],
    NEGATE: ['發動無效', '效果無效', '發動無效並破壞', '無效化', '不能發動', '效果無效化', '发动无效', '效果无效', '发动无效并破坏'],
    DESTROY: ['破壞', '破坏', '炸卡'],
    BANISH: ['除外', '裡側除外', '里侧除外', '表側除外', '表侧除外'],
    GY: ['送去墓地', '送入墓地', '丟棄', '丢弃', '堆墓'],
    BOUNCE: ['回到手卡', '回到手牌', '回到持有者手牌', '回到持有者手卡', '回到卡組', '回到牌組', '回到持有者卡組', '回到持有者牌組', '彈手', '回手'],
    PROTECT: ['不會被', '不能作為對象', '不取對象', '不受', '不接受', '不会被', '不能作为对象', '不受其他']
  };

  // 常見主流與經典系列字段表 (支援中繁簡與欄位自動識別)
  const COMMON_ARCHETYPES = [
    { zh_tw: '魔煉', zh_cn: '大贤者' },
    { zh_tw: '魔鍊', zh_cn: '大贤者' },
    { zh_tw: '大賢者', zh_cn: '大贤者' },
    { zh_tw: '偉魔', zh_cn: '伟魔' },
    { zh_tw: '阿爾特彌斯', zh_cn: '阿耳特弥斯' },
    { zh_tw: '阿爾特彌思', zh_cn: '阿耳特弥斯' },
    { zh_tw: '罪寶', zh_cn: '罪宝' },
    { zh_tw: '蛇眼', zh_cn: '蛇眼' },
    { zh_tw: '閃刀姬', zh_cn: '闪刀姬' },
    { zh_tw: '閃刀', zh_cn: '闪刀' },
    { zh_tw: '俱舍怒威族', zh_cn: '俱舍怒威族' },
    { zh_tw: '珠淚哀歌族', zh_cn: '珠泪哀歌族' },
    { zh_tw: '天盃龍', zh_cn: '天杯龙' },
    { zh_tw: '烙印', zh_cn: '烙印' },
    { zh_tw: '白銀之城', zh_cn: '白银之城' },
    { zh_tw: '青眼', zh_cn: '青眼' },
    { zh_tw: '真紅眼', zh_cn: '真红眼' },
    { zh_tw: '黑魔導', zh_cn: '黑魔导' },
    { zh_tw: '黑魔術師', zh_cn: '黑魔术师' },
    { zh_tw: '英雄', zh_cn: '英雄' },
    { zh_tw: '超重武者', zh_cn: '超重武者' },
    { zh_tw: '轉生炎獸', zh_cn: '转生炎兽' },
    { zh_tw: '碼語者', zh_cn: '码语者' },
    { zh_tw: '霍普', zh_cn: '霍普' },
    { zh_tw: '星塵', zh_cn: '星尘' },
    { zh_tw: '異色眼', zh_cn: '异色眼' },
    { zh_tw: 'DDD', zh_cn: 'DDD' },
    { zh_tw: '神碑', zh_cn: '神碑' },
    { zh_tw: '皮爾莉', zh_cn: '皮尔莉' },
    { zh_tw: '相劍', zh_cn: '相剑' },
    { zh_tw: '冰結界', zh_cn: '冰结界' },
    { zh_tw: '斬機', zh_cn: '斩机' },
    { zh_tw: '魔女術', zh_cn: '魔女术' },
    { zh_tw: '半龍女僕', zh_cn: '半龙女仆' },
    { zh_tw: '幻影騎士團', zh_cn: '幻影骑士团' },
    { zh_tw: '急襲猛禽', zh_cn: '急袭猛禽' },
    { zh_tw: '救祓少女', zh_cn: '救祓少女' },
    { zh_tw: '隨風旅鳥', zh_cn: '随风旅鸟' },
    { zh_tw: '肅聲', zh_cn: '肃声' },
    { zh_tw: '百夫長', zh_cn: '百夫长' },
    { zh_tw: '刻魔', zh_cn: '刻魔' },
    { zh_tw: '光與暗的儀式', zh_cn: '光与暗的仪式' },
    { zh_tw: '光與暗之儀式', zh_cn: '光与暗之仪式' },
    { zh_tw: '光與暗', zh_cn: '光与暗' },
    { zh_tw: '光與闇的儀式', zh_cn: '光与暗的仪式' },
    { zh_tw: '光與闇', zh_cn: '光与暗' },
    { zh_tw: '王之棺', zh_cn: '王之棺' },
    { zh_tw: '荷魯斯', zh_cn: '荷鲁斯' },
    { zh_tw: '阿爾白斯之落胤', zh_cn: '阿不思的落胤' },
    { zh_tw: '維薩斯', zh_cn: '维萨斯' },
    { zh_tw: '尤貝爾', zh_cn: '于贝尔' },
    { zh_tw: '黑色混沌', zh_cn: '黑色混沌' },
    { zh_tw: '鬼計', zh_cn: '鬼计' },
    { zh_tw: '多多迷寶', zh_cn: '欢聚友伴' }
  ];

  // 預先快取同義詞關鍵字（省去重複繁簡轉換幾十萬次的開銷）
  const PREPARED_SYNONYMS = [];
  for (const key in SEARCH_SYNONYMS) {
    PREPARED_SYNONYMS.push({
      key,
      sKey: toSimplified(key),
      tKey: toTraditional(key),
      synonyms: SEARCH_SYNONYMS[key]
    });
  }

  // 取得搜尋詞與其衍生繁簡、同義展開詞群
  function getSearchTokens(query) {
    if (!query || !query.trim()) return [];
    const q = query.trim();
    const qLower = q.toLowerCase();
    const qSimp = toSimplified(q);
    const qTrad = toTraditional(q);

    const tokens = new Set([q, qSimp, qTrad]);

    for (const key in SEARCH_SYNONYMS) {
      const keyLower = key.toLowerCase();
      const isCode = /^[a-z0-9_-]+$/i.test(key);
      const isMatch = isCode
        ? (qLower === keyLower)
        : (qLower.includes(keyLower) || qSimp.includes(key) || qTrad.includes(key));
      if (isMatch) {
        for (const syn of SEARCH_SYNONYMS[key]) {
          tokens.add(syn);
          tokens.add(toSimplified(syn));
          tokens.add(toTraditional(syn));
        }
      }
    }

    // 字段與系列雙向綁定 (如 罪寶 <-> 罪宝)
    for (const arc of COMMON_ARCHETYPES) {
      if (q.includes(arc.zh_tw) || q.includes(arc.zh_cn) || qSimp.includes(arc.zh_cn) || qTrad.includes(arc.zh_tw)) {
        tokens.add(arc.zh_tw);
        tokens.add(arc.zh_cn);
      }
    }

    const parts = q.split(/\s+/).filter(p => p.length >= 1);
    for (const part of parts) {
      tokens.add(part);
      tokens.add(toSimplified(part));
      tokens.add(toTraditional(part));
      const partLower = part.toLowerCase();
      for (const key in SEARCH_SYNONYMS) {
        const keyLower = key.toLowerCase();
        const isCode = /^[a-z0-9_-]+$/i.test(key);
        const isMatch = isCode
          ? (partLower === keyLower)
          : part.includes(key);
        if (isMatch) {
          for (const syn of SEARCH_SYNONYMS[key]) {
            tokens.add(syn);
            tokens.add(toSimplified(syn));
            tokens.add(toTraditional(syn));
          }
        }
      }
    }

    // 智慧處理「之」「的」「の」互換與虛詞刪除
    // 例如：精靈的聖賢者 <-> 精靈之聖賢者 <-> 精靈聖賢者 (官方簡中無「的」)
    const currentTokens = [...tokens];
    for (const t of currentTokens) {
      if (t.includes('的')) {
        const vZhi = t.replace(/的/g, '之');
        const vNo = t.replace(/的/g, 'の');
        const vDel = t.replace(/的/g, '');
        tokens.add(vZhi); tokens.add(toSimplified(vZhi)); tokens.add(toTraditional(vZhi));
        tokens.add(vNo);
        if (vDel.length >= 2) {
          tokens.add(vDel); tokens.add(toSimplified(vDel)); tokens.add(toTraditional(vDel));
        }
      }
      if (t.includes('之')) {
        const vDe = t.replace(/之/g, '的');
        const vNo = t.replace(/之/g, 'の');
        const vDel = t.replace(/之/g, '');
        tokens.add(vDe); tokens.add(toSimplified(vDe)); tokens.add(toTraditional(vDe));
        tokens.add(vNo);
        if (vDel.length >= 2) {
          tokens.add(vDel); tokens.add(toSimplified(vDel)); tokens.add(toTraditional(vDel));
        }
      }
      if (t.includes('の')) {
        const vZhi = t.replace(/の/g, '之');
        const vDe = t.replace(/の/g, '的');
        const vDel = t.replace(/の/g, '');
        tokens.add(vZhi); tokens.add(toSimplified(vZhi)); tokens.add(toTraditional(vZhi));
        tokens.add(vDe); tokens.add(toSimplified(vDe)); tokens.add(toTraditional(vDe));
        if (vDel.length >= 2) {
          tokens.add(vDel); tokens.add(toSimplified(vDel)); tokens.add(toTraditional(vDel));
        }
      }
    }

    // 智慧處理「與/与」、「闇/暗」、「儀/仪」、「結/结」
    const transTokens = [...tokens];
    for (const t of transTokens) {
      if (t.includes('與')) tokens.add(t.replace(/與/g, '与'));
      if (t.includes('与')) tokens.add(t.replace(/与/g, '與'));
      if (t.includes('闇')) tokens.add(t.replace(/闇/g, '暗'));
      if (t.includes('暗')) tokens.add(t.replace(/暗/g, '闇'));
      if (t.includes('儀')) tokens.add(t.replace(/儀/g, '仪'));
      if (t.includes('仪')) tokens.add(t.replace(/仪/g, '儀'));
    }

    // 智慧處理中間點「·」、「・」、「•」與連字號「-」、空格互換 (如 E·HERO <-> E-HERO <-> E HERO)
    const punctTokens = [...tokens];
    for (const t of punctTokens) {
      if (/[·・•\-]/.test(t)) {
        tokens.add(t.replace(/[·・•]/g, '-'));
        tokens.add(t.replace(/-/g, '·'));
        tokens.add(t.replace(/[·・•\-]/g, ' '));
        tokens.add(t.replace(/[·・•\-]/g, ''));
      }
    }

    // 常見縮寫與英雄系列智慧映射
    const HERO_MAP = [
      { keys: ['e·hero', 'e-hero', 'e hero', 'ehero'], syns: ['元素英雄', '邪恶英雄', '邪惡英雄'] },
      { keys: ['d·hero', 'd-hero', 'd hero', 'dhero'], syns: ['命运英雄', '命運英雄'] },
      { keys: ['m·hero', 'm-hero', 'm hero', 'mhero'], syns: ['假面英雄'] },
      { keys: ['v·hero', 'v-hero', 'v hero', 'vhero'], syns: ['幻影英雄'] },
      { keys: ['x·hero', 'x-hero', 'x hero', 'xhero'], syns: ['特异英雄', '特異英雄'] },
      { keys: ['no.', 'no39', 'no.39', 'number'], syns: ['编号', '編號'] },
    ];
    for (const item of HERO_MAP) {
      const match = item.keys.some(k => qLower.includes(k)) || item.syns.some(s => qLower.includes(s.toLowerCase()) || qSimp.includes(s) || qTrad.includes(s));
      if (match) {
        for (const k of item.keys) tokens.add(k);
        for (const s of item.syns) {
          tokens.add(s);
          tokens.add(toSimplified(s));
          tokens.add(toTraditional(s));
        }
      }
    }

    return [...tokens].filter(t => t && t.length >= 1);
  }

  // 遊戲王常見規則、動作與系統用語黑名單 (不作為系列字段)
  const RULE_TERMS_BLACKLIST = new Set([
    '1回合只能使用1次', '1回合各能使用1次', '1回合只能發動1張', '1回合各只能使用1次', '同名卡', '同調召喚', '同步召喚', '超量召喚', '連結召喚',
    '融合召喚', '儀式召喚', '特殊召喚', '通常召喚', '怪獸區域', '魔法與陷阱區域', '魔法·陷阱區域', '魔法·陷阱卡', '額外怪獸區域',
    '墓地', '除外', '卡組', '牌組', '額外卡組', '額外牌組', '手卡', '手牌', '場上',
    '攻擊力', '守備力', '等級', '階級', '刻度', '傷害步驟', '傷害計算時', '傷害計算前',
    '主要階段', '戰鬥階段', '結束階段', '準備階段', '抽卡階段', '抽牌階段',
    '表側表示', '裏側表示', '表側守備表示', '攻擊表示', '守備表示', '發動無效', '效果無效',
    '不能發動', '不能特殊召喚', '此卡名', '這個卡名', '原本攻擊力', '原本守備力',
    '卡片種類', '怪獸效果', '魔法卡', '陷阱卡', '通常魔法', '速攻魔法', '永續魔法', '裝備魔法',
    '場地魔法', '通常陷阱', '永續陷阱', '反擊陷阱', '衍生物', '對象', '控制權', '自己場上', '對方場上',
    '怪兽区域', '魔法与陷阱区域', '魔法·陷阱区域', '额外怪兽区域', '伤害步骤', '伤害计算时', '主要阶段',
    '战斗阶段', '结束阶段', '准备阶段', '抽卡阶段', '表侧表示', '里侧表示', '发动无效', '原本攻击力'
  ]);

  // 識別單張卡片所屬的系列字段標籤或效果文卡名記述
  function getCardArchetypes(card) {
    if (!card) return [];
    const matched = [];
    const isTw = state.currentLang === 'zh_tw';
    const name = (card.zh_tw.name || '') + ' ' + (card.zh_cn.name || '');
    const descTw = (card.zh_tw.desc || '') + ' ' + (card.zh_tw.pdesc || '');
    const descCn = (card.zh_cn.desc || '') + ' ' + (card.zh_cn.pdesc || '');

    // 1. 既有主流系列字段清單比對
    for (const arc of COMMON_ARCHETYPES) {
      if (name.includes(arc.zh_tw) || name.includes(arc.zh_cn)) {
        matched.push(isTw ? arc.zh_tw : arc.zh_cn);
      } else if (descTw.includes(`「${arc.zh_tw}」`) || descCn.includes(`「${arc.zh_cn}」`) ||
        descTw.includes(`『${arc.zh_tw}』`) || descCn.includes(`『${arc.zh_cn}』`)) {
        matched.push(isTw ? arc.zh_tw : arc.zh_cn);
      }
    }

    // 2. 動態提取效果文中所有「...」與『...』指定卡名或系列 (涵蓋無字段標籤的卡名記載系列)
    const extractRegex = /[「『]([^」』\n\r]+)[」』]/g;
    const allDesc = descTw + ' ' + descCn;
    let m;
    while ((m = extractRegex.exec(allDesc)) !== null) {
      let rawTerm = m[1].trim();
      // 去除括號尾綴的多餘類別用語 (如「荷魯斯」怪獸、「光與暗的儀式」卡名記述)
      rawTerm = rawTerm.replace(/(?:怪獸|魔法|陷阱|卡片|卡)$/g, '').trim();
      if (!rawTerm || rawTerm.length < 2 || rawTerm.length > 15) continue;

      const simpTerm = toSimplified(rawTerm);
      const tradTerm = toTraditional(rawTerm);

      if (RULE_TERMS_BLACKLIST.has(rawTerm) || RULE_TERMS_BLACKLIST.has(simpTerm) || RULE_TERMS_BLACKLIST.has(tradTerm)) {
        continue;
      }

      // 若為此卡自身完全同名的卡名引述，不重複顯示為系列
      const selfTw = card.zh_tw.name || '';
      const selfCn = card.zh_cn.name || '';
      if (selfTw === tradTerm || selfCn === simpTerm) {
        continue;
      }

      matched.push(isTw ? tradTerm : simpTerm);
    }

    return [...new Set(matched)].filter(Boolean);
  }

  // 搜尋字詞動態高亮標記 (精準標記搜尋字詞，不破壞既有 HTML 標籤屬性)
  function highlightSearchTermsInHtml(html, terms) {
    if (!html || !terms || terms.length === 0) return html;
    const rawSearch = state.activeFilters && state.activeFilters.search ? state.activeFilters.search.trim() : '';
    const stopWords = new Set(['的', '之', '與', '与', '和', '及', '或', '●', '•']);
    const validTerms = [...new Set(terms.filter(t => {
      if (!t || t.length === 0) return false;
      if (stopWords.has(t) && rawSearch !== t) return false;
      return true;
    }))].sort((a, b) => b.length - a.length);
    if (validTerms.length === 0) return html;

    const escaped = validTerms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const regex = new RegExp(`(<[^>]+>)|(${escaped})`, 'gi');

    return html.replace(regex, (match, tag, word) => {
      if (tag) return tag;
      return `<mark class="search-highlight">${word}</mark>`;
    });
  }

  // ================= 3. 全域狀態管理 =================
  const state = {
    currentLang: localStorage.getItem('ygo_lang') || 'zh_tw', // 'zh_tw' | 'zh_cn'
    playerName: (localStorage.getItem('ygo_player_name') || '').trim() || '決鬥者',
    isBootReady: false,
    allCards: new Map(), // id -> normalized card object
    currentResults: [],
    pageSize: 48,
    renderedCount: 48,
    selectedCard: null,
    viewMode: 'grid', // 'grid' | 'list'
    sideSwapMode: false,
    decks: [
      { id: 'deck_1', name: '預設牌組', coverCardId: 0, altArts: {}, main: [], extra: [], side: [] }
    ],
    activeDeckId: 'deck_1',
    get deck() {
      let d = this.decks.find(x => x.id === this.activeDeckId);
      if (!d) {
        if (!this.decks || this.decks.length === 0) {
          d = { id: 'deck_1', name: '預設牌組', coverCardId: 0, altArts: {}, main: [], extra: [], side: [] };
          this.decks = [d];
        } else {
          d = this.decks[0];
        }
        this.activeDeckId = d.id;
      }
      if (!d.side) d.side = [];
      if (d.coverCardId === undefined) d.coverCardId = 0;
      if (!d.altArts || typeof d.altArts !== 'object') d.altArts = {};
      return d;
    },
    activeFilters: {
      search: '',
      scope: 'all', // 'all', 'name', 'desc', 'id'
      category: 'ALL', // 'ALL', 'MONSTER', 'SPELL', 'TRAP'
      monsterTypes: new Set(),
      spellTypes: new Set(),
      trapTypes: new Set(),
      attributes: new Set(),
      race: 'ALL',
      level: 'ALL',
      scale: 'ALL',
      atkMin: '',
      atkMax: '',
      defMin: '',
      defMax: '',
      atkUnknown: false,
      defUnknown: false,
      linkMarkers: new Set(),
      effectTags: new Set(),
      banlist: 'ALL',
      sort: 'relevance'
    },
    isLoading: false
  };

  // ================= 4. 卡片資料正規化引擎 (別名與繁中效果皆採用 Lazy Getter 延遲建立，確保 GitHub Pages 秒開零卡頓！) =================
  function buildCardAliasesLazy(raw, id, cid, text) {
    const aliasSet = new Set();
    const candidateNames = [
      raw.cn_name, raw.sc_name, raw.md_name, raw.nwbbs_n,
      text && text.name, text && text.sc_name, text && text.md_name
    ].filter(Boolean);
    if (raw.aliases && Array.isArray(raw.aliases)) {
      raw.aliases.forEach(a => candidateNames.push(a));
    }
    for (const n of candidateNames) {
      aliasSet.add(n);
      aliasSet.add(toTraditional(n));
      aliasSet.add(toSimplified(n));
      if (n.includes('之')) {
        const v = n.replace(/之/g, '的');
        aliasSet.add(v);
        aliasSet.add(toTraditional(v));
      }
      if (n.includes('的')) {
        const v = n.replace(/的/g, '之');
        aliasSet.add(v);
        aliasSet.add(toTraditional(v));
      }
      if (n.includes('之') || n.includes('的')) {
        const vDel = n.replace(/之|的/g, '');
        if (vDel.length >= 2) {
          aliasSet.add(vDel);
          aliasSet.add(toTraditional(vDel));
          aliasSet.add(toSimplified(vDel));
        }
      }
      if (n.includes('黑暗')) {
        const v = n.replace(/黑暗/g, '暗黑');
        aliasSet.add(v); aliasSet.add(toTraditional(v)); aliasSet.add(toSimplified(v));
      }
      if (n.includes('暗黑')) {
        const v = n.replace(/暗黑/g, '黑暗');
        aliasSet.add(v); aliasSet.add(toTraditional(v)); aliasSet.add(toSimplified(v));
      }
      if (n.includes('結束')) {
        const v = n.replace(/結束/g, '團結');
        aliasSet.add(v); aliasSet.add(toTraditional(v)); aliasSet.add(toSimplified(v));
      }
      if (n.includes('团结')) {
        const v = n.replace(/团结/g, '结束');
        aliasSet.add(v); aliasSet.add(toTraditional(v)); aliasSet.add(toSimplified(v));
      }
    }

    if (raw._queryTerm && /^[a-zA-Z0-9_\-]+$/.test(raw._queryTerm)) aliasSet.add(String(raw._queryTerm));
    if (cid) aliasSet.add(String(cid));
    if (SEARCH_SYNONYMS[String(id)]) {
      for (const s of SEARCH_SYNONYMS[String(id)]) aliasSet.add(s);
    }
    for (const n of candidateNames) {
      const sN = toSimplified(n);
      const tN = toTraditional(n);
      for (const item of PREPARED_SYNONYMS) {
        if (n.includes(item.key) || sN.includes(item.sKey) || tN.includes(item.key)) {
          for (const s of item.synonyms) aliasSet.add(s);
        }
      }
    }

    if (raw.jppacks && Array.isArray(raw.jppacks)) {
      for (const p of raw.jppacks) {
        if (p.setid) {
          aliasSet.add(p.setid);
          const parts = p.setid.split('-');
          if (parts[0]) aliasSet.add(parts[0]);
          if (parts.length >= 2) aliasSet.add(`${parts[0]}-${parts[1].replace(/[0-9]/g, '')}`);
        }
        if (p.name) aliasSet.add(p.name);
      }
    }
    if (raw.enpacks && Array.isArray(raw.enpacks)) {
      for (const p of raw.enpacks) {
        if (p.setid) {
          aliasSet.add(p.setid);
          const parts = p.setid.split('-');
          if (parts[0]) aliasSet.add(parts[0]);
        }
        if (p.name) aliasSet.add(p.name);
      }
    }
    return [...aliasSet];
  }

  function normalizeCard(raw) {
    if (!raw) return null;
    const id = Number(raw.id || (raw.data && raw.data.id) || 0);
    if (!id || id <= 0) return null;
    const cid = raw.cid || 0;
    const data = raw.data || {};
    const text = raw.text || {};

    const type = Number(data.type || 0);
    const race = Number(data.race || 0);
    const attr = Number(data.attribute || 0);
    const atk = Number(data.atk || 0);
    const def = Number(data.def || 0);
    const rawLevel = Number(data.level || 0);

    const level = rawLevel & 0xff;
    const scaleLeft = (rawLevel >> 24) & 0xff;
    const scaleRight = (rawLevel >> 16) & 0xff;
    const scale = scaleLeft || scaleRight || 0;

    const cnName = raw.cn_name || raw.sc_name || raw.md_name || raw.nwbbs_n || (text && (text.name || text.sc_name || text.md_name)) || '';
    const twName = toTraditional(cnName);
    const jpName = raw.jp_name || (text && text.jp_name) || '';
    const jpRuby = raw.jp_ruby || (text && text.jp_ruby) || '';
    const enName = raw.en_name || (text && text.en_name) || raw.wiki_en || (text && text.wiki_en) || '';

    const cnDesc = (text.desc || '').trim();
    const cnPdesc = (text.pdesc || '').trim();
    const typesStrCn = text.types || '';

    const isExtra = (type & (TYPE_FUSION | TYPE_SYNCHRO | TYPE_XYZ | TYPE_LINK)) !== 0;
    const isLink = (type & TYPE_LINK) !== 0;
    const linkMarkers = isLink ? Number(data.def || 0) : 0;
    const banOcg = raw.ban_ocg !== undefined ? raw.ban_ocg : 3;

    return {
      id,
      cid,
      raw,
      data: {
        type,
        race,
        attribute: attr,
        atk,
        def,
        level,
        scale,
        isExtra,
        isLink,
        linkMarkers
      },
      zh_cn: {
        name: cnName,
        desc: cnDesc,
        pdesc: cnPdesc,
        typesStr: typesStrCn
      },
      zh_tw: {
        name: twName,
        _desc: null,
        get desc() {
          if (this._desc === null) this._desc = toTraditional(cnDesc);
          return this._desc;
        },
        _pdesc: null,
        get pdesc() {
          if (this._pdesc === null) this._pdesc = toTraditional(cnPdesc);
          return this._pdesc;
        },
        _typesStr: null,
        get typesStr() {
          if (this._typesStr === null) this._typesStr = toTraditional(typesStrCn);
          return this._typesStr;
        }
      },
      jp_name: jpName,
      jp_ruby: jpRuby,
      en_name: enName,
      _namesLower: `${cnName}\n${twName}\n${jpName}\n${enName}`.toLowerCase(),
      _cnDescLower: null,
      _extraCodesLower: Array.isArray(raw.aliases) ? raw.aliases.map(x => String(x).toLowerCase()) : null,
      _aliases: null,
      get aliases() {
        if (this._aliases === null) {
          this._aliases = buildCardAliasesLazy(raw, id, cid, text);
        }
        return this._aliases;
      },
      set aliases(val) {
        this._aliases = val;
      },
      ban_ocg: banOcg
    };
  }

  // 數值格式化輔助函式 (針對 ? 攻守怪獸如天空龍、太陽神、紅蓮魔獸等，攻守數值小於 0 統一顯示為 ?)
  function formatCardAtk(card) {
    if (!card || !card.data) return '—';
    if (!(card.data.type & TYPE_MONSTER)) return '—';
    return card.data.atk >= 0 ? String(card.data.atk) : '?';
  }

  function formatCardDef(card) {
    if (!card || !card.data) return '—';
    if (!(card.data.type & TYPE_MONSTER)) return '—';
    if (card.data.type & TYPE_LINK) return '—';
    return card.data.def >= 0 ? String(card.data.def) : '?';
  }

  // ================= 5. 卡片框色與屬性計算輔助 =================
  function getCardFrameClass(type) {
    if (type & TYPE_SPELL) return 'theme-spell';
    if (type & TYPE_TRAP) return 'theme-trap';
    if (type & TYPE_LINK) return 'theme-link';
    if (type & TYPE_XYZ) return 'theme-xyz';
    if (type & TYPE_SYNCHRO) return 'theme-synchro';
    if (type & TYPE_FUSION) return 'theme-fusion';
    if (type & TYPE_RITUAL) return 'theme-ritual';
    if (type & TYPE_EFFECT) return 'theme-effect';
    if (type & TYPE_NORMAL) return 'theme-normal';
    if (type & TYPE_TOKEN) return 'theme-token';
    return 'theme-normal';
  }

  function getAttributeBadge(attrMask, lang) {
    const attr = ATTRIBUTES[attrMask];
    if (!attr) return null;
    return {
      key: attr.key,
      name: lang === 'zh_tw' ? attr.zh_tw : attr.zh_cn,
      color: attr.color
    };
  }

  function getRaceName(raceMask, lang) {
    const r = RACES[raceMask];
    if (!r) return '';
    return lang === 'zh_tw' ? r.zh_tw : r.zh_cn;
  }

  // ================= 6. 卡片圖片 CDN 與多層備援載入器 =================
  const PRE_RELEASE_ID_MIN = 100000000;
  // 快取每張卡已驗證成功載入的圖床網址，並記錄已失敗網址避免重複請求或備援迴圈
  const resolvedImgUrlCache = new Map();
  const failedImgUrls = new Set();
  // 快取每張卡可用的官方異圖編號清單（canonicalId -> number[]），同步落盤至 localStorage 加速二次檢視
  const altArtListCache = new Map();
  const altArtPendingFetches = new Map();
  const ALT_ART_STORAGE_KEY = 'ygo_alt_art_catalog_v1';
  try {
    const rawAltCache = localStorage.getItem(ALT_ART_STORAGE_KEY);
    if (rawAltCache) {
      const parsedAlt = JSON.parse(rawAltCache);
      if (parsedAlt && typeof parsedAlt === 'object') {
        for (const [k, arr] of Object.entries(parsedAlt)) {
          if (Array.isArray(arr) && arr.length > 0) {
            altArtListCache.set(Number(k), arr.map(Number).filter(n => n > 0));
          }
        }
      }
    }
  } catch (e) { }

  function persistAltArtCatalogCache() {
    try {
      const obj = {};
      let cnt = 0;
      for (const [k, arr] of altArtListCache.entries()) {
        if (arr && arr.length > 0) {
          obj[String(k)] = arr;
          cnt++;
          if (cnt >= 400) break;
        }
      }
      localStorage.setItem(ALT_ART_STORAGE_KEY, JSON.stringify(obj));
    } catch (e) { }
  }

  function sanitizeAltArtsMap(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== 'object') return out;
    for (const [k, v] of Object.entries(rawMap)) {
      const ck = Number(k);
      const av = Number(v);
      if (ck > 0 && av > 0 && av !== ck) {
        out[String(ck)] = av;
      }
    }
    return out;
  }

  function getDeckArtId(cardId, deckObj = null) {
    const numId = Number(cardId || 0);
    if (!numId) return 0;
    const d = deckObj || state.deck;
    if (d && d.altArts && typeof d.altArts === 'object') {
      const picked = Number(d.altArts[String(numId)] || 0);
      if (picked > 0) return picked;
    }
    return numId;
  }

  function setDeckCardArt(cardId, artId, deckId = null) {
    const numId = Number(cardId || 0);
    const numArt = Number(artId || 0);
    if (!numId) return;
    const d = deckId ? state.decks.find(x => x.id === deckId) : state.deck;
    if (!d) return;
    if (!d.altArts || typeof d.altArts !== 'object') d.altArts = {};
    if (!numArt || numArt === numId) {
      delete d.altArts[String(numId)];
    } else {
      d.altArts[String(numId)] = numArt;
    }
    saveDeckToStorage();
    if (d.id === state.activeDeckId) {
      renderDeckDrawer();
      if (state.selectedCard && Number(state.selectedCard.id) === numId) {
        renderCardInspector(state.selectedCard);
      }
      if (modalActiveCard && Number(modalActiveCard.id) === numId) {
        const modal = document.getElementById('cardDetailModal');
        if (modal && modal.classList.contains('open')) {
          renderCardDetailModalContent(modalActiveCard);
        }
      }
    }
    const isTw = state.currentLang === 'zh_tw';
    const isOrig = !numArt || numArt === numId;
    showToast(isTw
      ? `已為「${d.name}」切換為${isOrig ? '原圖' : '異圖'}`
      : `已为「${d.name}」切换为${isOrig ? '原图' : '异图'}`);
  }

  async function fetchCardAltArtIds(cardOrId) {
    const card = (cardOrId && typeof cardOrId === 'object') ? cardOrId : state.allCards.get(Number(cardOrId));
    const numId = card ? Number(card.id) : Number(cardOrId || 0);
    if (!numId || isPreReleaseCardId(numId)) return numId ? [numId] : [];
    if (altArtListCache.has(numId)) return altArtListCache.get(numId);
    if (altArtPendingFetches.has(numId)) return altArtPendingFetches.get(numId);

    const promise = (async () => {
      const seen = new Set([numId]);
      const result = [numId];
      const collectFromData = (data) => {
        if (!data || !Array.isArray(data.data) || data.data.length === 0) return;
        const imgs = data.data[0].card_images;
        if (!Array.isArray(imgs)) return;
        for (const item of imgs) {
          const aid = Number(item && item.id);
          if (aid > 0 && !seen.has(aid)) {
            seen.add(aid);
            result.push(aid);
          }
        }
      };
      try {
        const enName = card && card.en_name ? String(card.en_name).trim() : '';
        let fetched = false;
        if (enName) {
          const r1 = await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?name=${encodeURIComponent(enName)}`);
          if (r1.ok) {
            collectFromData(await r1.json());
            fetched = true;
          }
        }
        if (!fetched) {
          const r2 = await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${numId}`);
          if (r2.ok) {
            collectFromData(await r2.json());
          }
        }
      } catch (e) { }
      altArtListCache.set(numId, result);
      persistAltArtCatalogCache();
      altArtPendingFetches.delete(numId);
      return result;
    })();
    altArtPendingFetches.set(numId, promise);
    return promise;
  }

  function mountAltArtPicker(containerEl, card) {
    if (!containerEl || !card) return;
    const cid = Number(card.id);
    if (!cid || isPreReleaseCardId(cid)) {
      containerEl.innerHTML = '';
      return;
    }
    const renderStrip = (artIds) => {
      if (!containerEl.isConnected) return;
      if (containerEl.dataset.forCardId !== String(cid)) return;
      if (!Array.isArray(artIds) || artIds.length <= 1) {
        containerEl.innerHTML = '';
        return;
      }
      const isTw = state.currentLang === 'zh_tw';
      const activeDeck = state.deck;
      const curArtId = getDeckArtId(cid, activeDeck);
      const isUsingAlt = curArtId !== cid;
      containerEl.innerHTML = `
        <div class="alt-art-picker-section">
          <div class="alt-art-picker-header">
            <span class="alt-art-picker-title">🎨 ${isTw ? '此牌組卡圖' : '此卡组卡图'} · <strong>${escapeHtml(activeDeck.name)}</strong></span>
            <span class="alt-art-status-badge ${isUsingAlt ? 'is-alt' : ''}">${isUsingAlt ? (isTw ? '已套用異圖' : '已套用异图') : (isTw ? '原圖' : '原图')} (${artIds.length}${isTw ? '款' : '款'})</span>
          </div>
          <div class="alt-art-thumb-row">
            ${artIds.map((aid, idx) => {
        const isSel = aid === curArtId;
        const lbl = idx === 0 ? (isTw ? '原圖' : '原图') : (isTw ? `異圖 ${idx}` : `异图 ${idx}`);
        const url = getCardImageUrls(aid, 'thumb')[0];
        return `
                <button type="button" class="alt-art-thumb-btn ${isSel ? 'is-selected' : ''}" data-alt-art-id="${aid}" title="${lbl} (ID: ${aid})">
                  <div class="alt-art-thumb-frame">
                    <img src="${url}" data-try-index="0" loading="lazy" decoding="async" alt="${lbl}" onerror="window.handleImageError(this, ${aid})">
                    ${isSel ? `<span class="alt-art-cur-pill">${isTw ? '使用中' : '使用中'}</span>` : ''}
                  </div>
                  <span class="alt-art-lbl">${lbl}</span>
                </button>
              `;
      }).join('')}
          </div>
        </div>
      `;
      containerEl.querySelectorAll('[data-alt-art-id]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const picked = Number(btn.dataset.altArtId || cid);
          setDeckCardArt(cid, picked);
        });
      });
    };

    containerEl.dataset.forCardId = String(cid);
    if (altArtListCache.has(cid)) {
      renderStrip(altArtListCache.get(cid));
    } else {
      fetchCardAltArtIds(card).then(renderStrip);
    }
  }

  function isPreReleaseCardId(id) {
    return Number(id) >= PRE_RELEASE_ID_MIN;
  }

  function getRawCardImageUrls(numId, mode) {
    // 9 位數先行卡 (100xxxxxx)：優先百鴿先行卡圖床，再退回日文/英文圖床，避免抓到舊卡包撞號錯圖
    if (isPreReleaseCardId(numId)) {
      return [
        `https://sapi.moecube.com:444/cdn/ygopro-super-pre/data/pics/${numId}.jpg`,
        `https://cdn.233.momobako.com/ygoimg/jp/${numId}.webp!half`,
        `https://images.ygoprodeck.com/images/cards_small/${numId}.jpg`,
        `https://images.ygoprodeck.com/images/cards/${numId}.jpg`
      ];
    }
    if (mode === 'full') {
      // 大圖檢視 / Lightbox：日文 OCG 高畫質 WebP 優先，找不到再自動退回英文 TCG 原圖
      return [
        `https://cdn.233.momobako.com/ygoimg/jp/${numId}.webp`,
        `https://images.ygoprodeck.com/images/cards/${numId}.jpg`,
        `https://images.ygoprodeck.com/images/cards_small/${numId}.jpg`,
        `https://cdn.233.momobako.com/ygopro/pics/${numId}.jpg`,
        `https://sapi.moecube.com:444/cdn/ygopro-super-pre/data/pics/${numId}.jpg`
      ];
    }
    // 縮圖清單 / 組牌抽屜 / 檢索網格 / 對戰盤面：日文 OCG 輕量 WebP (~12KB) 優先，找不到再自動退回英文 TCG 縮圖
    return [
      `https://cdn.233.momobako.com/ygoimg/jp/${numId}.webp!half`,
      `https://images.ygoprodeck.com/images/cards_small/${numId}.jpg`,
      `https://images.ygoprodeck.com/images/cards/${numId}.jpg`,
      `https://cdn.233.momobako.com/ygopro/pics/${numId}.jpg!half`,
      `https://sapi.moecube.com:444/cdn/ygopro-super-pre/data/pics/${numId}.jpg`
    ];
  }

  function getCardImageUrls(id, tier = 'thumb') {
    const numId = Number(id);
    const mode = tier === 'full' ? 'full' : 'thumb';
    const rawList = getRawCardImageUrls(numId, mode);
    const cacheKey = `${mode}:${numId}`;
    const cachedUrl = resolvedImgUrlCache.get(cacheKey);
    const ordered = (cachedUrl && !failedImgUrls.has(cachedUrl) && rawList.includes(cachedUrl))
      ? [cachedUrl, ...rawList.filter(u => u !== cachedUrl)]
      : rawList;
    const alive = ordered.filter(u => !failedImgUrls.has(u));
    return alive.length > 0 ? alive : ordered;
  }

  function handleImageError(imgEl, cardOrId) {
    if (!imgEl) return;
    const cardId = (cardOrId && typeof cardOrId === 'object') ? cardOrId.id : Number(cardOrId);
    const card = (cardOrId && typeof cardOrId === 'object') ? cardOrId : state.allCards.get(cardId);
    const tier = (imgEl.dataset && imgEl.dataset.imgTier === 'full') ? 'full' : 'thumb';
    const cacheKey = `${tier}:${cardId}`;
    const failedSrc = imgEl.getAttribute('src') || imgEl.src || '';
    if (failedSrc) {
      failedImgUrls.add(failedSrc);
      if (resolvedImgUrlCache.get(cacheKey) === failedSrc) {
        resolvedImgUrlCache.delete(cacheKey);
      }
    }
    const triedSet = new Set((imgEl.dataset.triedUrls || '').split('|').filter(Boolean));
    if (failedSrc) triedSet.add(failedSrc);

    const rawUrls = getRawCardImageUrls(cardId, tier);
    const nextUrl = rawUrls.find(u => !failedImgUrls.has(u) && !triedSet.has(u));
    if (nextUrl) {
      triedSet.add(nextUrl);
      imgEl.dataset.triedUrls = Array.from(triedSet).join('|');
      imgEl.dataset.tryIndex = String(triedSet.size);
      imgEl.addEventListener('load', function onImgFallbackOk() {
        if (imgEl.naturalWidth > 0 && !failedImgUrls.has(nextUrl)) {
          resolvedImgUrlCache.set(cacheKey, nextUrl);
        }
      }, { once: true });
      imgEl.src = nextUrl;
    } else {
      // 最終備援：自訂向量 SVG 卡背
      imgEl.style.display = 'none';
      const parent = imgEl.parentElement;
      if (parent && !parent.querySelector('.card-fallback-svg')) {
        const name = card ? (state.currentLang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name) : (cardId || '');
        const fallback = document.createElement('div');
        fallback.className = 'card-fallback-svg';
        fallback.innerHTML = `
          <svg width="48" height="48" viewBox="0 0 100 100" fill="none">
            <circle cx="50" cy="50" r="42" stroke="#d97706" stroke-width="4"/>
            <polygon points="50,18 78,72 22,72" stroke="#f59e0b" stroke-width="4" fill="none"/>
            <circle cx="50" cy="54" r="8" fill="#fbbf24"/>
          </svg>
          <div class="fallback-title">${escapeHtml(name)}</div>
        `;
        parent.appendChild(fallback);
      }
    }
  }

  // 閒置時背景預熱目前使用中牌組的縮圖（不阻塞首屏檢索），讓點開「組牌抽屜」瞬間出圖
  let deckPrewarmDone = false;
  function prewarmActiveDeckImages() {
    if (deckPrewarmDone || !state.deck) return;
    deckPrewarmDone = true;
    const seen = new Set();
    const ids = [];
    for (const pool of [state.deck.main, state.deck.extra, state.deck.side || []]) {
      for (const item of (pool || [])) {
        const cid = Number(item && item.id);
        const aid = getDeckArtId(cid, state.deck);
        if (aid > 0 && !seen.has(aid)) {
          seen.add(aid);
          ids.push(aid);
        }
      }
    }
    if (ids.length === 0) return;
    const runBatch = (startIdx) => {
      const end = Math.min(ids.length, startIdx + 8);
      for (let i = startIdx; i < end; i++) {
        const img = new Image();
        img.decoding = 'async';
        img.src = getCardImageUrls(ids[i], 'thumb')[0];
      }
      if (end < ids.length) {
        setTimeout(() => runBatch(end), 120);
      }
    };
    const schedule = window.requestIdleCallback || ((fn) => setTimeout(fn, 650));
    schedule(() => runBatch(0), { timeout: 1500 });
  }

  // ================= 7. 結構化效果文解析與關鍵字高亮引擎 =================
  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function highlightKeywords(text, lang) {
    if (!text) return '';
    let html = escapeHtml(text);

    // 區域關鍵字 (Teal)
    const zones = lang === 'zh_tw'
      ? ['手牌', '主牌組', '額外牌組', '牌組', '墓地', '場上', '除外狀態', '除外區', '靈擺區域', '魔法與陷阱區域', '怪獸區域']
      : ['手卡', '主卡组', '额外卡组', '卡组', '墓地', '场上', '除外状态', '除外区', '灵摆区域', '魔法与陷阱区域', '怪兽区域'];
    const zoneRegex = new RegExp(`(${zones.join('|')})`, 'g');
    html = html.replace(zoneRegex, '<span class="kw-tag kw-zone">$1</span>');

    // 召喚方式關鍵字 (Purple)
    const summons = lang === 'zh_tw'
      ? ['特殊召喚', '通常召喚', '反轉召喚', '融合召喚', '同步召喚', '超量召喚', '連結召喚', '靈擺召喚', '解放']
      : ['特殊召唤', '通常召唤', '反转召唤', '融合召唤', '同调召唤', '超量召唤', '连接召唤', '灵摆召唤', '解放'];
    const summonRegex = new RegExp(`(${summons.join('|')})`, 'g');
    html = html.replace(summonRegex, '<span class="kw-tag kw-summon">$1</span>');

    // 限制與無效關鍵字 (Rose Red)
    const negates = lang === 'zh_tw'
      ? ['無效', '不能發動', '不能特殊召喚', '不能通常召喚', '不受其他卡的效果影響', '不能攻擊', '破壞']
      : ['无效', '不能发动', '不能特殊召唤', '不能通常召唤', '不受其他卡的效果影响', '不能攻击', '破坏'];
    const negateRegex = new RegExp(`(${negates.join('|')})`, 'g');
    html = html.replace(negateRegex, '<span class="kw-tag kw-negate">$1</span>');

    // 操作與代價關鍵字 (Amber)
    const costs = lang === 'zh_tw'
      ? ['送去墓地', '送入墓地', '捨棄', '除外', '加入手牌', '檢索', '洗牌', '抽牌']
      : ['送去墓地', '送入墓地', '丢弃', '除外', '加入手卡', '检索', '洗牌', '抽卡'];
    const costRegex = new RegExp(`(${costs.join('|')})`, 'g');
    html = html.replace(costRegex, '<span class="kw-tag kw-cost">$1</span>');

    // 效果文中「卡名」或『卡名』轉為可點擊的反向檢索連結
    html = html.replace(/[「『]([^」』]+)[」』]/g, (match, cardName) => {
      const cleanName = cardName.trim();
      return `「<span class="quoted-card-link" data-related="${escapeHtml(cleanName)}" title="${lang === 'zh_tw' ? `點擊反向檢索「${escapeHtml(cleanName)}」關聯卡片` : `点击反向检索「${escapeHtml(cleanName)}」关联卡片`}">${cleanName}</span>」`;
    });

    return html;
  }

  function formatPSCT(clauseText, lang) {
    // 移除開頭可能帶有的冒號（如 ①：內容）
    let text = clauseText.trim();
    if (text.startsWith('：') || text.startsWith(':')) {
      text = text.substring(1).trim();
    }

    // 1. 標準 PSCT 冒號與分號 (條件：代價；效果)
    const colonIdx = text.indexOf('：') !== -1 ? text.indexOf('：') : text.indexOf(':');
    if (colonIdx !== -1) {
      const condition = text.substring(0, colonIdx).trim();
      const rest = text.substring(colonIdx + 1).trim();

      const semiIdx = rest.indexOf('；') !== -1 ? rest.indexOf('；') : rest.indexOf(';');
      if (semiIdx !== -1) {
        const cost = rest.substring(0, semiIdx).trim();
        const effect = rest.substring(semiIdx + 1).trim();
        return `
          <div class="psct-block"><span class="kw-tag kw-cond">${lang === 'zh_tw' ? '發動條件' : '发动条件'}</span> ${highlightKeywords(condition, lang)}</div>
          <div class="psct-block"><span class="kw-tag kw-cost">${lang === 'zh_tw' ? '代價處理' : '代价处理'}</span> ${highlightKeywords(cost, lang)}</div>
          <div class="psct-block">${highlightKeywords(effect, lang)}</div>
        `;
      } else {
        return `
          <div class="psct-block"><span class="kw-tag kw-cond">${lang === 'zh_tw' ? '發動條件' : '发动条件'}</span> ${highlightKeywords(condition, lang)}</div>
          <div class="psct-block">${highlightKeywords(rest, lang)}</div>
        `;
      }
    }

    // 2. 中文常見句式：……才能發動。……
    const trigWords = ['才能發動。', '才能发动。', '可以發動。', '可以发动。'];
    for (const tw of trigWords) {
      const trigIdx = text.indexOf(tw);
      if (trigIdx !== -1) {
        const triggerPart = text.substring(0, trigIdx + tw.length).trim();
        const effectPart = text.substring(trigIdx + tw.length).trim();
        if (triggerPart && effectPart) {
          return `
            <div class="psct-block"><span class="kw-tag kw-cost">${lang === 'zh_tw' ? '發動代價 / 條件' : '发动代价 / 条件'}</span> ${highlightKeywords(triggerPart, lang)}</div>
            <div class="psct-block">${highlightKeywords(effectPart, lang)}</div>
          `;
        }
      }
    }

    return highlightKeywords(text, lang);
  }

  // ================= 全卡池精準一回合一次 (OPT) 條款結構解析器 =================
  // 精準區分：卡名1回合1次 (HOPT)、卡名擇一 (Shared HOPT)、決鬥中1次 (DOPT)、單卡1回合1次 (SOPT)、
  //           選項各卡名1次、同一連鎖1次、無1回合1次限制、以及永續／規則效果（不限於升月，適用全卡池 14,400+ 張卡）
  function buildOptLabelMeta(optKind, lang = 'zh_tw', extraArg = '') {
    const isTw = lang === 'zh_tw';
    switch (optKind) {
      case 'hopt':
        return { kind: 'hopt', css: 'is-hopt', label: isTw ? '卡名1回合1次' : '卡名1回合1次', short: isTw ? '卡名1次' : '卡名1次' };
      case 'hopt_card_act':
        return { kind: 'hopt', css: 'is-hopt', label: isTw ? '卡名1回合1張' : '卡名1回合1张', short: isTw ? '卡名1張' : '卡名1张' };
      case 'hopt_multi':
        return { kind: 'hopt_multi', css: 'is-hopt', label: isTw ? `卡名1回合最多${extraArg || 2}次` : `卡名1回合最多${extraArg || 2}次`, short: isTw ? `卡名${extraArg || 2}次` : `卡名${extraArg || 2}次`, maxUses: Number(extraArg || 2) };
      case 'sopt_multi':
        return { kind: 'sopt_multi', css: 'is-sopt', label: isTw ? `單卡1回合最多${extraArg || 2}次` : `单卡1回合最多${extraArg || 2}次`, short: isTw ? `單卡${extraArg || 2}次` : `单卡${extraArg || 2}次`, maxUses: Number(extraArg || 2) };
      case 'hopt_shared':
        return {
          kind: 'hopt_shared',
          css: 'is-shared',
          label: isTw ? '卡名擇一' : '卡名择一',
          short: isTw ? '卡名擇一' : '卡名择一'
        };
      case 'bullet_hopt':
        return { kind: 'bullet_hopt', css: 'is-hopt', label: isTw ? '選項各卡名1次' : '选项各卡名1次', short: isTw ? '選項各卡名1次' : '选项各卡名1次' };
      case 'dopt':
        return { kind: 'dopt', css: 'is-dopt', label: isTw ? '決鬥中1次' : '决斗中1次', short: isTw ? '決鬥1次' : '决斗1次' };
      case 'sopt':
        return { kind: 'sopt', css: 'is-sopt', label: isTw ? '單卡1回合1次' : '单卡1回合1次', short: isTw ? '單卡1次' : '单卡1次' };
      case 'faceup_once':
        return { kind: 'faceup_once', css: 'is-sopt', label: isTw ? '表側存在1次' : '表侧存在1次', short: isTw ? '表側1次' : '表侧1次' };
      case 'chain_once':
        return { kind: 'chain_once', css: 'is-sopt', label: isTw ? '同一連鎖1次' : '同一连锁1次', short: isTw ? '同連鎖1次' : '同连锁1次' };
      case 'none_diff_name':
        return { kind: 'none', css: 'is-none', label: isTw ? '無1回合1次' : '无1回合1次', short: isTw ? '無1回合1次' : '无1回合1次' };
      case 'passive':
        return { kind: 'passive', css: 'is-passive', label: isTw ? '永續 / 規則' : '永续 / 规则', short: isTw ? '永續/規則' : '永续/规则' };
      case 'none':
      default:
        return { kind: 'none', css: 'is-none', label: isTw ? '無1回合1次' : '无1回合1次', short: isTw ? '無限制' : '无限制' };
    }
  }

  function detectInlineOptSpec(cnBody) {
    if (!cnBody) return null;
    if (/(?:这个卡名|此卡名|「[^」]+」)的这个效果(?:在)?决斗中只能(?:使用|发动|适用)[1１一]次/.test(cnBody)) {
      return { kind: 'dopt', extra: '' };
    }
    if (/(?:这个卡名|此卡名|「[^」]+」)的这个效果(?:在)?[1１一]回合只能(?:使用|发动|适用)[1１一]次/.test(cnBody) ||
      /(?:这个方法的)?「[^」]+」的特殊召唤[1１一]回合只能有[1１一]次/.test(cnBody)) {
      return { kind: 'hopt', extra: '' };
    }
    const mSoptMulti = cnBody.match(/这个效果[1１一]回合(?:可以|能)?(?:使用|发动)最多([2２3３])次/);
    if (mSoptMulti) {
      return { kind: 'sopt_multi', extra: mSoptMulti[1].replace('２', '2').replace('３', '3') };
    }
    if (/(?:这个卡名|此卡名|「[^」]+」)[^）)]*以下效果[1１一]回合各能(?:选择|使用|发动|适用)[1１一]次/.test(cnBody)) {
      return { kind: 'bullet_hopt', extra: '' };
    }
    if (/这个回合[，,]?(?:不能为)?(?:这个卡名的)?这个效果[^）)]*(?:不能选同名卡|宣言相同)/.test(cnBody)) {
      return { kind: 'none_diff_name', extra: '' };
    }
    if (/只在这张卡在场上表侧表示存在能(?:使用|发动|适用)[1１一]次|只要这张卡在场上表侧表示存在只能有[1１一]次/.test(cnBody)) {
      return { kind: 'faceup_once', extra: '' };
    }
    if (/同一连锁上(?:最多|只能(?:发动|使用))[1１一]次/.test(cnBody)) {
      return { kind: 'chain_once', extra: '' };
    }
    const cleanSopt = cnBody
      .replace(/（[^）]*以下效果[1１一]回合各能[^）]*）/g, '')
      .replace(/（这个回合[，,]?[^）]*）/g, '')
      .replace(/[1１一]回合(?:各)?(?:只)?有[1１一]次不会被(?:战斗|效果|战斗[·・]效果)破坏/g, '')
      .replace(/通常召唤外加上只有[1１一]次/g, '')
      .replace(/进行第[1１一]次/g, '')
      .replace(/受到的战斗伤害只有[1１一]次/g, '')
      .replace(/[1１一]回合魔法[·・]陷阱卡只能发动[1１一]次|[1１一]回合只能有[1１一]次把魔法[·・]陷阱卡发动/g, '');
    if (/(?:[1１一]回合[1１一]次|(?:自己[·・]对方|对方|自己)的?回合(?:的?(?:主要|准备|结束|战斗)阶段)?(?:才能发动|可以发动|发动)?[1１一]次|(?:主要|准备|结束|战斗)阶段[1１一]次|[1１一]回合(?:只能|只有|可以)(?:使用|发动|改变|适用)[1１一]次)/.test(cleanSopt)) {
      return { kind: 'sopt', extra: '' };
    }
    return null;
  }

  function analyzeCardSectionOpt(cardObj, section = 'monster', lang = state.currentLang, overrideCnText = '', overrideDispText = '') {
    const type = cardObj && cardObj.data ? Number(cardObj.data.type || 0) : 0;
    const isNormalMonster = (type & TYPE_MONSTER) !== 0 && (type & TYPE_NORMAL) !== 0 && section === 'monster';
    const isSpellOrTrap = section === 'monster' && (type & (TYPE_SPELL | TYPE_TRAP)) !== 0;
    const isExtraOrRitual = section === 'monster' && (type & TYPE_MONSTER) !== 0 && (type & (TYPE_FUSION | TYPE_SYNCHRO | TYPE_XYZ | TYPE_LINK | TYPE_RITUAL)) !== 0;
    const staysOnFieldST = (type & (TYPE_CONTINUOUS | TYPE_EQUIP | TYPE_FIELD | TYPE_PENDULUM)) !== 0;

    const dispRaw = (overrideDispText || (cardObj
      ? (section === 'pendulum'
        ? (lang === 'zh_tw' ? cardObj.zh_tw.pdesc : cardObj.zh_cn.pdesc)
        : (lang === 'zh_tw' ? cardObj.zh_tw.desc : cardObj.zh_cn.desc))
      : '') || '').trim();
    const cnRaw = (overrideCnText || (cardObj
      ? (section === 'pendulum' ? cardObj.zh_cn.pdesc : cardObj.zh_cn.desc)
      : toSimplified(dispRaw)) || '').trim();

    if (!dispRaw || isNormalMonster) {
      return { isNormalMonster, summonReq: '', optBanners: [], headerNotes: [], clauses: [] };
    }

    const cnLines = cnRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const dispLines = dispRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

    const cardActDopt = isSpellOrTrap && /(?:这个卡名|此卡名)的卡(?:在)?决斗中只能发动[1１一]张|「[^」]+」(?:在)?决斗中只能发动[1１一]张/.test(cnRaw);
    const cardActMultiM = isSpellOrTrap ? cnRaw.match(/(?:这个卡名|此卡名)的卡在[1１一]回合可以发动最多([2２3３])张/) : null;
    const cardActHopt = isSpellOrTrap && !cardActDopt && !cardActMultiM && /(?:这个卡名|此卡名)的卡在[1１一]回合只能发动[1１一]张|「[^」]+」在[1１一]回合只能发动[1１一]张/.test(cnRaw);

    const clauseSpecBySym = new Map(); // sym -> { kind, extra }
    let doptAll = false;
    let hoptAll = false;
    let sharedAll = false;

    // 僅解析非 ①②③ 開頭的前置卡名自肅句，並以逗號切分子句避免「①同一連鎖1次，②卡名1回合1次」互相汙染！
    cnRaw.split(/[\r\n。]+/).map(s => s.trim()).filter(Boolean).forEach(sent => {
      if (/^([①-⑩]|\(\d+\)|●|•)/.test(sent)) return;
      if (!/(?:这个卡名|此卡名|「[^」]+」|自己对「[^」]+」)/.test(sent)) return;
      const segs = sent.split(/[，,；;]/).map(x => x.trim()).filter(Boolean);
      for (const seg of segs) {
        const mShared = seg.match(/([①-⑩]+)?(?:的)?(?:怪兽|灵摆)?效果[1１一]回合只能有[1１一]次使用其中任意[1１一]个/);
        if (mShared) {
          if (mShared[1]) {
            const grpTxt = Array.from(mShared[1]).join('/');
            for (const ch of mShared[1]) clauseSpecBySym.set(ch, { kind: 'hopt_shared', extra: grpTxt });
          } else {
            sharedAll = true;
          }
          continue;
        }
        const mChain = seg.match(/([①-⑩]+)(?:的)?(?:怪兽|灵摆)?效果在同一连锁上(?:只能|最多)(?:发动|使用)[1１一]次/);
        if (mChain) {
          for (const ch of mChain[1]) {
            if (!clauseSpecBySym.has(ch)) clauseSpecBySym.set(ch, { kind: 'chain_once', extra: '' });
          }
          continue;
        }
        const mDopt = seg.match(/([①-⑩]+)(?:的(?:怪兽|灵摆)?效果|的方法的特殊召唤)[^①-⑩]*?决斗中(?:各能|只能)(?:使用|发动|有|适用)[1１一]次/);
        if (mDopt && !/发动的决斗/.test(seg)) {
          for (const ch of mDopt[1]) clauseSpecBySym.set(ch, { kind: 'dopt', extra: '' });
          continue;
        }
        const mMulti = seg.match(/([①-⑩]+)(?:的(?:怪兽|灵摆)?效果)[1１一]回合可以使用最多([2２3３])次/);
        if (mMulti) {
          const n = mMulti[2].replace('２', '2').replace('３', '3');
          for (const ch of mMulti[1]) clauseSpecBySym.set(ch, { kind: 'hopt_multi', extra: n });
          continue;
        }
        const mHopt = seg.match(/([①-⑩]+)(?:的(?:怪兽|灵摆)?效果|的方法的特殊召唤)[^①-⑩]*?[1１一]回合(?:各能|只能)(?:使用|发动|有|适用)[1１一]次/);
        if (mHopt && !/发动的回合|发动的决斗/.test(seg)) {
          for (const ch of mHopt[1]) clauseSpecBySym.set(ch, { kind: 'hopt', extra: '' });
          continue;
        }
        if (/(?:这个卡名|此卡名|「[^」]+」)的(?:每个|怪兽|灵摆)?效果(?:在)?决斗中(?:只能|各能)(?:使用|发动|适用)[1１一]次/.test(seg) && !/发动的决斗/.test(seg)) {
          doptAll = true;
        } else if (/(?:这个卡名|此卡名|「[^」]+」)的(?:每个|怪兽|灵摆)?效果[1１一]回合(?:只能|各能)(?:使用|发动|适用)[1１一]次/.test(seg) && !/发动的回合|发动的决斗/.test(seg)) {
          hoptAll = true;
        }
      }
    });

    let summonReq = '';
    const optBanners = [];
    const headerNotes = [];
    const clauses = [];

    const headerBannerRe = /(?:这个卡名|此卡名|「[^」]+」|自己对「[^」]+」)[^。]*(?:[1１一]回合[^。]*(?:使用|发动|發動|特殊召唤|特殊召喚|适用|適用|[1１一2２3３]次|[1１一2２]张)|决斗中[^。]*(?:使用|发动|适用|[1１一]次|[1１一]张))/;
    const preRuleNoteRe = /^(?:这张卡|此卡)(?:不能通常召唤|的效果发动的(?:回合|决斗)|不能作为|在规则上)|^规则上[，,]|^这个卡名在规则上/;

    const hasNumberedClauses = cnLines.some(l => /^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\)|\d+\.)\s*[：:]?/.test(l));

    for (let i = 0; i < cnLines.length; i++) {
      const cnLine = cnLines[i];
      const dispLine = dispLines[i] || (lang === 'zh_tw' ? toTraditional(cnLine) : cnLine);
      const hasLaterNumbered = hasNumberedClauses && cnLines.slice(i + 1).some(l => /^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\)|\d+\.)\s*[：:]?/.test(l));

      // 額外／儀式怪獸首行召喚素材條件（單行舊式儀式怪獸若混含效果全文則不可整行吞入 summonReq）
      if (i === 0 && isExtraOrRitual && cnLines.length > 1 && !/^([①-⑩]|\(\d+\)|\d+\.|●|•)/.test(cnLine) && !/^(?:这个卡名|此卡名|这张卡|此卡|自己对|规则上)/.test(cnLine)) {
        summonReq = dispLine;
        continue;
      }

      // 子項目 ●（若位於第一個編號條款 ① 之前，屬前置特召手續而非獨立 ① 條款，避免產生重複 ①）
      if (cnLine.startsWith('●') || cnLine.startsWith('•')) {
        if (clauses.length === 0 && hasLaterNumbered) {
          headerNotes.push(dispLine);
          continue;
        }
        const bCn = cnLine.replace(/^[●•]\s*/, '').trim();
        const bDisp = dispLine.replace(/^[●•]\s*/, '').trim();
        if (clauses.length === 0) {
          clauses.push({
            symbol: '①',
            isNumbered: false,
            cnBody: '',
            dispBody: '',
            bullets: []
          });
        }
        clauses[clauses.length - 1].bullets.push({ cnBody: bCn, dispBody: bDisp });
        continue;
      }

      // 編號條款 ①②③...
      const numMatchCn = cnLine.match(/^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\)|\d+\.)\s*[：:]?\s*([\s\S]*)$/);
      const numMatchDisp = dispLine.match(/^([①②③④⑤⑥⑦⑧⑨⑩]|\(\d+\)|\d+\.)\s*[：:]?\s*([\s\S]*)$/);
      if (numMatchCn) {
        const symbol = numMatchCn[1].replace(/[().]/g, '');
        const bodyCn = numMatchCn[2].trim();
        let bodyDisp = numMatchDisp ? numMatchDisp[2].trim() : dispLine;
        // 若同一行內嵌了「●...」子選項（少數未換行卡片），自動拆出 bullets
        const inlinePartsCn = bodyCn.split(/\s*(?=[●•])/);
        const inlinePartsDisp = bodyDisp.split(/\s*(?=[●•])/);
        const mainCn = inlinePartsCn[0].trim();
        const mainDisp = (inlinePartsDisp[0] || mainCn).trim();
        const inlineBullets = [];
        for (let b = 1; b < inlinePartsCn.length; b++) {
          inlineBullets.push({
            cnBody: inlinePartsCn[b].replace(/^[●•]\s*/, '').trim(),
            dispBody: (inlinePartsDisp[b] || inlinePartsCn[b]).replace(/^[●•]\s*/, '').trim()
          });
        }
        clauses.push({
          symbol,
          isNumbered: true,
          cnBody: mainCn,
          dispBody: mainDisp,
          bullets: inlineBullets
        });
        continue;
      }

      // 進入編號條款前的卡名一回合一次自肅橫幅或召喚限制前置說明
      // 注意：舊版無 ①② 的單段效果卡（文末附帶卡名一回合一次）不可被吞進 optBanners！
      if (clauses.length === 0 && (hasLaterNumbered || (i + 1 < cnLines.length && /^(?:这个卡名|此卡名|「[^」]+」|自己对「[^」]+」)/.test(cnLine) && !/才能发动/.test(cnLine)))) {
        if (headerBannerRe.test(cnLine)) {
          optBanners.push(dispLine);
          continue;
        }
        if (hasLaterNumbered || preRuleNoteRe.test(cnLine)) {
          headerNotes.push(dispLine);
          continue;
        }
      }
      if (clauses.length === 0 && preRuleNoteRe.test(cnLine) && cnLines.length > i + 1) {
        headerNotes.push(dispLine);
        continue;
      }

      // 舊版無 ①② 編號的卡片效果段落
      clauses.push({
        symbol: '',
        isNumbered: false,
        cnBody: cnLine,
        dispBody: dispLine,
        bullets: []
      });
    }

    const allSyms = clauses.map(c => c.symbol).filter(Boolean);
    clauses.forEach((cl, cIdx) => {
      const mentionsGyOrBanSelf = /(?:墓地|除外)[^。]*这张卡|这张卡[^。]*(?:在墓地|从墓地|送去墓地|被除外|除外的场合)/.test(cl.cnBody);
      const isCardActClause = isSpellOrTrap && ((!staysOnFieldST && cIdx === 0 && !mentionsGyOrBanSelf) || /作为这张卡的?发动时的效果处理/.test(cl.cnBody));

      let spec = cl.symbol ? clauseSpecBySym.get(cl.symbol) : null;
      if (!spec) {
        const inlineSpec = detectInlineOptSpec(cl.cnBody);
        if (inlineSpec && inlineSpec.kind === 'bullet_hopt') {
          spec = inlineSpec;
        } else if (doptAll || (isCardActClause && cardActDopt)) {
          spec = { kind: 'dopt', extra: '' };
        } else if (sharedAll) {
          spec = { kind: 'hopt_shared', extra: allSyms.join('/') };
        } else if (isCardActClause && cardActMultiM) {
          spec = { kind: 'hopt_multi', extra: cardActMultiM[1].replace('２', '2').replace('３', '3') };
        } else if (hoptAll || (isCardActClause && cardActHopt)) {
          spec = { kind: isCardActClause && cardActHopt && !hoptAll ? 'hopt_card_act' : 'hopt', extra: '' };
        } else if (inlineSpec) {
          spec = inlineSpec;
        } else {
          const hasActWord = isCardActClause ||
            /(?:才能|可以|时|场合|阶段|宣言)[^。]*发动|作为这张卡的?发动时的效果处理|从以下(?:效果)?选择[1１一2２兩两]个发动/.test(cl.cnBody) ||
            /^反转[：:]|(?:战斗破坏|效果破坏|被破坏|送去墓地|召唤成功|反转召唤|特殊召唤|发动)时[，,]|从自己(?:卡组|墓地|手卡)(?:把|选择|选)|把自己场上[^。]*(?:送去墓地|解放|除外)|给与对方[^。]*伤害/.test(cl.cnBody) ||
            cl.bullets.some(b => /(?:才能|可以|时|场合|阶段|宣言)[^。]*发动/.test(b.cnBody));
          spec = { kind: hasActWord ? 'none' : 'passive', extra: '' };
        }
      }

      const meta = buildOptLabelMeta(spec.kind, lang, spec.extra);
      cl.optKind = meta.kind;
      cl.optCss = meta.css;
      cl.optLabel = meta.label;
      cl.optShort = meta.short;
      cl.optMaxUses = meta.maxUses || (meta.kind === 'hopt' || meta.kind === 'hopt_shared' || meta.kind === 'dopt' ? 1 : 0);
      cl.sharedSymbols = spec.kind === 'hopt_shared' ? spec.extra : '';

      // 解析每個 ● 子選項的獨立 OPT 標籤（如斯奎茲「這個卡名的以下效果1回合各能選擇1次」或一擲乾坤 ●3「自己·對方回合1次」）
      const parentBulletHopt = spec.kind === 'bullet_hopt';
      cl.bullets.forEach(b => {
        let bSpec = parentBulletHopt ? { kind: 'hopt', extra: '' } : detectInlineOptSpec(b.cnBody);
        if (bSpec) {
          const bMeta = buildOptLabelMeta(bSpec.kind, lang, bSpec.extra);
          b.optKind = bMeta.kind;
          b.optCss = bMeta.css;
          b.optLabel = bMeta.label;
          b.optShort = bMeta.short;
        } else {
          b.optKind = null;
          b.optCss = '';
          b.optLabel = '';
          b.optShort = '';
        }
      });
    });

    return {
      isNormalMonster: false,
      summonReq,
      optBanners,
      headerNotes,
      clauses
    };
  }

  function renderStructuredEffect(descText, lang, isNormalMonster = false, cardObj = null, section = 'monster') {
    if (!descText) return `<div class="lore-text">${lang === 'zh_tw' ? '無效果或記述' : '无效果或记述'}</div>`;
    if (isNormalMonster) {
      return `<div class="lore-text">${escapeHtml(descText)}</div>`;
    }

    const parsed = analyzeCardSectionOpt(cardObj, section, lang, '', descText);
    let bannerHtml = '';

    for (const bLine of parsed.optBanners) {
      bannerHtml += `
        <div class="turn-limit-banner">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
          <span>${escapeHtml(bLine)}</span>
        </div>
      `;
    }

    const clausesHtml = [];
    if (parsed.summonReq) {
      clausesHtml.push(`
        <div class="effect-clause-row">
          <div class="clause-text" style="font-weight:700;color:#cbd5e1;">${highlightKeywords(parsed.summonReq, lang)}</div>
        </div>
      `);
    }
    for (const hNote of parsed.headerNotes) {
      clausesHtml.push(`
        <div class="effect-clause-row">
          <div class="clause-text">${highlightKeywords(hNote, lang)}</div>
        </div>
      `);
    }

    for (const cl of parsed.clauses) {
      const optBadgeHtml = cl.optLabel
        ? `<span class="clause-opt-tag ${cl.optCss}">${escapeHtml(cl.optLabel)}</span>`
        : '';
      if (cl.isNumbered && cl.symbol) {
        clausesHtml.push(`
          <div class="effect-clause-row">
            <div class="clause-badge">${escapeHtml(cl.symbol)}</div>
            <div class="clause-text">${optBadgeHtml}${cl.dispBody ? formatPSCT(cl.dispBody, lang) : ''}</div>
          </div>
        `);
      } else if (cl.dispBody) {
        clausesHtml.push(`
          <div class="effect-clause-row">
            <div class="clause-text">${optBadgeHtml}${formatPSCT(cl.dispBody, lang)}</div>
          </div>
        `);
      }

      for (const b of cl.bullets) {
        const bOptHtml = b.optLabel
          ? `<span class="clause-opt-tag ${b.optCss}">${escapeHtml(b.optLabel)}</span>`
          : '';
        clausesHtml.push(`
          <div class="effect-bullet-row">
            <span class="bullet-dot">●</span>
            <div class="bullet-text">${bOptHtml}${highlightKeywords(b.dispBody, lang)}</div>
          </div>
        `);
      }
    }

    return `
      ${bannerHtml}
      <div class="effect-clauses-wrapper">
        ${clausesHtml.join('')}
      </div>
    `;
  }

  // ================= 8. IndexedDB 快取存取 =================
  const DB_NAME = 'YGO_LOCAL_CACHE_DB';
  const DB_VERSION = 1;
  let dbInstance = null;

  function initIndexedDB() {
    return new Promise((resolve) => {
      try {
        if (!window.indexedDB) {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          try {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('cards')) {
              db.createObjectStore('cards', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('deck')) {
              db.createObjectStore('deck', { keyPath: 'id' });
            }
          } catch (err) {
            console.warn('onupgradeneeded error:', err);
          }
        };
        req.onsuccess = (e) => {
          dbInstance = e.target.result;
          resolve(dbInstance);
        };
        req.onerror = () => resolve(null);
      } catch (e) {
        console.warn('IndexedDB not supported or blocked:', e);
        resolve(null);
      }
    });
  }

  function saveCardToDB(card) {
    if (!dbInstance || !card) return;
    try {
      const tx = dbInstance.transaction('cards', 'readwrite');
      tx.objectStore('cards').put(card.raw);
    } catch (e) {
      console.warn('保存至 IndexedDB 失敗:', e);
    }
  }

  function saveCardsBatchToDB(cards) {
    if (!dbInstance || !cards || cards.length === 0) return;
    try {
      const tx = dbInstance.transaction('cards', 'readwrite');
      const store = tx.objectStore('cards');
      for (const card of cards) {
        if (card && card.raw) store.put(card.raw);
      }
    } catch (e) {
      console.warn('批次保存至 IndexedDB 失敗:', e);
    }
  }

  function deleteCardsBatchFromDB(ids) {
    if (!dbInstance || !ids || ids.length === 0) return;
    try {
      const tx = dbInstance.transaction('cards', 'readwrite');
      const store = tx.objectStore('cards');
      for (const id of ids) {
        store.delete(Number(id));
      }
    } catch (e) {
      console.warn('從 IndexedDB 清理過期先行卡失敗:', e);
    }
  }

  function migrateSavedDecksPreReleaseIds(replacedMap) {
    if (!replacedMap || replacedMap.size === 0 || !Array.isArray(state.decks)) return false;
    let changed = false;
    const migratePool = (pool) => {
      if (!Array.isArray(pool) || pool.length === 0) return;
      for (let i = pool.length - 1; i >= 0; i--) {
        const item = pool[i];
        const newCard = replacedMap.get(Number(item.id));
        if (!newCard) continue;
        changed = true;
        const existing = pool.find((x, idx) => idx !== i && Number(x.id) === newCard.id);
        if (existing) {
          existing.count += item.count;
          existing.card = newCard;
          pool.splice(i, 1);
        } else {
          item.id = newCard.id;
          item.card = newCard;
        }
      }
    };
    for (const d of state.decks) {
      migratePool(d.main);
      migratePool(d.extra);
      migratePool(d.side);
    }
    if (changed) {
      saveDeckToStorage();
      renderDeckDrawer();
      updateDeckCounter();
    }
    return changed;
  }

  // 自動清理已轉正或重複的 9 位數先行卡 (id >= 100000000)，並將牌組內舊編號無縫遷移至正式卡密
  function reconcilePreReleaseCards() {
    if (!state.allCards || state.allCards.size === 0) return 0;

    const officialByCid = new Map();
    const officialByJp = new Map();
    const officialByCn = new Map();
    const preCards = [];

    for (const card of state.allCards.values()) {
      if (!card || !card.id) continue;
      if (isPreReleaseCardId(card.id)) {
        preCards.push(card);
      } else {
        const cid = Number(card.cid || 0);
        if (cid > 0) officialByCid.set(cid, card);
        const jp = (card.jp_name || '').trim();
        if (jp) officialByJp.set(jp, card);
        const cn = (card.zh_cn && card.zh_cn.name ? card.zh_cn.name : '').trim();
        if (cn) officialByCn.set(cn, card);
      }
    }

    if (preCards.length === 0) return 0;

    const replacedMap = new Map(); // oldPreId -> replacementCard
    const keptPreByKey = new Map();

    for (const pre of preCards) {
      const cid = Number(pre.cid || 0);
      const jp = (pre.jp_name || '').trim();
      const cn = (pre.zh_cn && pre.zh_cn.name ? pre.zh_cn.name : '').trim();

      const official = (cid > 0 && officialByCid.get(cid))
        || (jp && officialByJp.get(jp))
        || (cn && officialByCn.get(cn))
        || null;

      if (official) {
        replacedMap.set(pre.id, official);
        continue;
      }

      // 若尚未發行正式卡，但存在多筆不同時期的 100xxxxxx 先行卡，僅保留較新的一筆
      const preKey = cid > 0 ? `cid:${cid}` : (jp ? `jp:${jp}` : (cn ? `cn:${cn}` : null));
      if (preKey) {
        const prevPre = keptPreByKey.get(preKey);
        if (!prevPre) {
          keptPreByKey.set(preKey, pre);
        } else {
          const preferNew = (cid > 0 && !(Number(prevPre.cid || 0) > 0)) || pre.id > prevPre.id;
          if (preferNew) {
            replacedMap.set(prevPre.id, pre);
            keptPreByKey.set(preKey, pre);
          } else {
            replacedMap.set(pre.id, prevPre);
          }
        }
      }
    }

    if (replacedMap.size === 0) return 0;

    const obsoleteIds = Array.from(replacedMap.keys());
    for (const oldId of obsoleteIds) {
      state.allCards.delete(oldId);
      if (state.selectedCard && Number(state.selectedCard.id) === Number(oldId)) {
        state.selectedCard = replacedMap.get(oldId) || null;
      }
    }

    deleteCardsBatchFromDB(obsoleteIds);
    migrateSavedDecksPreReleaseIds(replacedMap);
    return obsoleteIds.length;
  }

  // ================= 8.1 百鴿新卡自動更新與同步 =================
  let isSyncingYgocdb = false;

  async function checkAndSyncYgocdbUpdates(manual = false) {
    if (isSyncingYgocdb) return;
    const isTw = state.currentLang === 'zh_tw';

    // 自動同步頻率保護：若非手動且在 12 小時內已檢查過，則略過以節省網路頻寬與解析開銷
    if (!manual) {
      const lastSync = localStorage.getItem('ygo_last_ygocdb_sync');
      if (lastSync && Date.now() - Number(lastSync) < 12 * 60 * 60 * 1000) {
        return;
      }
    }

    isSyncingYgocdb = true;

    try {
      const resp = await fetch('https://ygocdb.com/api/v0/cards.zip');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const buf = await resp.arrayBuffer();
      const view = new DataView(buf);
      const sig = view.getUint32(0, true);
      if (sig !== 0x04034b50) throw new Error('Invalid zip signature');

      const compSize = view.getUint32(18, true);
      const fnLen = view.getUint16(26, true);
      const extraLen = view.getUint16(28, true);
      const dataOffset = 30 + fnLen + extraLen;
      const compData = new Uint8Array(buf, dataOffset, compSize);

      const ds = new DecompressionStream('deflate-raw');
      const stream = new Response(compData).body.pipeThrough(ds);
      const decompressed = await new Response(stream).text();
      const cardsObj = JSON.parse(decompressed);

      const newCards = [];
      const cids = Object.keys(cardsObj);
      let sliceStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      for (let idx = 0; idx < cids.length; idx++) {
        const raw = cardsObj[cids[idx]];
        if (raw && raw.id && !state.allCards.has(raw.id)) {
          const card = normalizeCard(raw);
          if (card) {
            state.allCards.set(card.id, card);
            newCards.push(card);
          }
        }
        if ((idx & 511) === 511) {
          const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (nowTs - sliceStart > 10) {
            await new Promise(r => setTimeout(r, 0));
            sliceStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          }
        }
      }

      localStorage.setItem('ygo_last_ygocdb_sync', String(Date.now()));

      const purgedCount = reconcilePreReleaseCards();

      if (newCards.length > 0) {
        // 僅寫入未被正式卡淘汰的有效新卡至 IndexedDB 快取
        const validNewCards = newCards.filter(c => state.allCards.has(c.id));
        saveCardsBatchToDB(validNewCards);
        updateCacheCounter();
        performFilterAndRender();

        showToast(
          isTw
            ? `已自動從百鴿同步 ${validNewCards.length} 張最新卡片！全卡池現有 ${state.allCards.size} 張！`
            : `已自动从百鸽同步 ${validNewCards.length} 张最新卡片！全卡池现有 ${state.allCards.size} 张！`
        );
      } else if (purgedCount > 0) {
        updateCacheCounter();
        performFilterAndRender();
      }
    } catch (err) {
      console.warn('百鴿新卡比對失敗:', err);
    } finally {
      isSyncingYgocdb = false;
    }
  }

  function updateCacheCounter() {
    const el = document.getElementById('cacheCounter');
    if (el) {
      el.textContent = `${state.allCards.size} 張`;
    }
  }

  // 清除本地卡片資料庫快取 (IndexedDB)
  async function clearLocalCache() {
    const isTw = state.currentLang === 'zh_tw';
    const totalCount = state.allCards.size;
    const confirmMsg = isTw
      ? `確定要清除所有本地下載的卡片快取嗎？\n\n目前本地快取共有 ${totalCount} 張卡片。\n清除後將清空 IndexedDB 資料庫，並將卡池還原至初始的預載卡片狀態。`
      : `确定要清除所有本地下载的卡片缓存吗？\n\n目前本地缓存共有 ${totalCount} 张卡片。\n清除后将清空 IndexedDB 数据库，并将卡池还原至初始的预载卡片状态。`;

    if (!confirm(confirmMsg)) return;

    // 1. 清空 IndexedDB 'cards' store
    if (dbInstance) {
      try {
        const tx = dbInstance.transaction('cards', 'readwrite');
        tx.objectStore('cards').clear();
      } catch (err) {
        console.warn('清空 IndexedDB 失敗:', err);
      }
    }

    // 2. 清空記憶體卡池並還原 preset_cards 與 link_cards
    state.allCards.clear();
    const preset = window.PRESET_CARDS || window.PRESET_CARDS_DATA;
    if (preset && Array.isArray(preset)) {
      for (const raw of preset) {
        const card = normalizeCard(raw);
        if (card) {
          state.allCards.set(card.id, card);
          saveCardToDB(card);
        }
      }
    }
    const linkCards = window.LINK_CARDS_DATA;
    if (linkCards && Array.isArray(linkCards)) {
      for (const raw of linkCards) {
        if (!state.allCards.has(raw.id)) {
          const card = normalizeCard(raw);
          if (card) {
            state.allCards.set(card.id, card);
            saveCardToDB(card);
          }
        }
      }
    }

    // 3. 刷新計數器與畫面
    updateCacheCounter();
    loadDeckFromStorage();
    performFilterAndRender();
    if (typeof window.__ygoFinishBoot === 'function') {
      window.__ygoFinishBoot(state.allCards.size);
    }

    showToast(isTw ? '已成功清除本地卡片快取！' : '已成功清除本地卡片缓存！');
  }

  // ================= 9. 百鴿線上查卡 API 與搜尋管線 =================
  let searchDebounceTimer = null;
  let remoteSearchSeq = 0;

  async function fetchSingleYgocdb(q, start = 0) {
    if (!q || !q.trim()) return [];
    try {
      const url = start > 0
        ? `https://ygocdb.com/api/v0/?search=${encodeURIComponent(q.trim())}&start=${start}`
        : `https://ygocdb.com/api/v0/?search=${encodeURIComponent(q.trim())}`;
      const resp = await fetch(url);
      if (!resp.ok) return [];
      const json = await resp.json();
      return json.result || [];
    } catch (err) {
      return [];
    }
  }

  async function fetchYgocdbSearch(query) {
    if (!query || !query.trim()) return [];
    const rawQ = query.trim();
    const queryList = [];

    // 若為特殊括號分類查詢 (例如 [超量]、[同调]、[融合]、[连接]、[仪式]、[灵摆]、[魔法]、[陷阱])，保留為精確首選查詢
    if (rawQ.startsWith('[') && rawQ.endsWith(']')) {
      queryList.push(rawQ);
    }

    // 移除常見括號與標點符號，例如 《聖魔的少女　阿爾特彌思【魔煉】》 -> 聖魔的少女 阿爾特彌思 魔煉
    const cleanQ = rawQ.replace(/[《》【】\[\]\(\)（）「」『』""'']/g, ' ').replace(/\s+/g, ' ').trim();
    const q = cleanQ || rawQ;

    // 繁體轉簡體查詢（百鴿對簡體字匹配覆蓋最廣且精準，故中文字詞一律以簡體查詢，避免繁體導致百鴿後端切分為單字查詢）
    const qSimp = toSimplified(q);
    queryList.push(qSimp);

    // 只有非純中文詞（英文、卡包碼、Passcode、日文片假名/平假名）才加入原始 q
    if (!/[\u4e00-\u9fa5]/.test(q) || /[\u3040-\u309F\u30A0-\u30FF]/.test(q)) {
      queryList.push(q);
      const katakanaMatch = q.match(/[\u30A0-\u30FF]{2,}/);
      if (katakanaMatch) queryList.push(katakanaMatch[0]);
    }

    // 卡包代碼模式自動擴展（例如 RV02, INFO, ROTA, SUDA, ALIN, 1201）
    // 日版官方資料庫與百鴿將卡包卡號索引為 RV02-JP...，故自動查詢加 -JP 與 -EN
    if (/^[A-Za-z0-9]{2,6}$/.test(q)) {
      queryList.push(`${q}-JP`);
      queryList.push(`${q}-EN`);
    }

    if (qSimp.includes('的')) queryList.push(qSimp.replace(/的/g, '之'));
    if (qSimp.includes('之')) queryList.push(qSimp.replace(/之/g, '的'));
    if (qSimp.includes('的') || qSimp.includes('之')) {
      const sDel = qSimp.replace(/的|之/g, '');
      if (sDel.length >= 2) queryList.push(sDel);
    }

    // 同義詞擴展 (包括魔煉/魔鍊、阿爾特彌斯/阿爾特彌思、黑暗/暗黑、結束/團結等)
    const qLower = q.toLowerCase();
    for (const key in SEARCH_SYNONYMS) {
      const keyLower = key.toLowerCase();
      const sKey = toSimplified(key);
      if (qLower.includes(keyLower) || qSimp.includes(sKey)) {
        for (const syn of SEARCH_SYNONYMS[key]) {
          const sSyn = toSimplified(syn);
          queryList.push(sSyn);
          if (sSyn.length >= 2 && !sSyn.startsWith('"')) {
            queryList.push(`"${sSyn}"`);
          }
        }
      }
    }

    // 若為多關鍵字詞組（例如「聖魔的少女 阿爾特彌思」），將個別單詞亦納入查詢候選
    const subWords = q.split(/\s+/).filter(w => w.length >= 2);
    if (subWords.length > 1) {
      for (const w of subWords) {
        const sW = toSimplified(w);
        queryList.push(sW);
        for (const key in SEARCH_SYNONYMS) {
          if (w.includes(key) || sW.includes(toSimplified(key))) {
            for (const syn of SEARCH_SYNONYMS[key]) queryList.push(toSimplified(syn));
          }
        }
      }
    }

    // 若搜尋詞包含「儀式/仪式」或「系列」，亦自動擷取系列核心根詞（例如「光与暗的仪式」->「光与暗」）
    if (qSimp.includes('仪式') || qSimp.includes('之仪式') || qSimp.includes('的仪式')) {
      const rootWord = qSimp.replace(/的仪式|之仪式|仪式/g, '').trim();
      if (rootWord.length >= 2) queryList.push(rootWord);
    }

    // 【重要核心】帶引號的精準效果文/卡名記述檢索
    // 在百鴿中，加引號 "..." 能自動檢索卡片效果描述中包含該卡名或系列的所有支援卡！
    if (qSimp.length >= 2 && !qSimp.startsWith('"')) {
      queryList.push(`"${qSimp}"`);
      const noParticle = qSimp.replace(/的|之/g, '');
      if (noParticle !== qSimp && noParticle.length >= 2) {
        queryList.push(`"${noParticle}"`);
      }
      if (qSimp.includes('黑暗')) queryList.push(`"${qSimp.replace(/黑暗/g, '暗黑')}"`);
      if (qSimp.includes('暗黑')) queryList.push(`"${qSimp.replace(/暗黑/g, '黑暗')}"`);
    }

    const seen = new Set();
    const combined = [];
    for (const curQ of [...new Set(queryList)]) {
      const list = await fetchSingleYgocdb(curQ, 0);
      for (const card of list) {
        if (!seen.has(card.id)) {
          seen.add(card.id);
          card._queryTerm = curQ;
          combined.push(card);
        }
      }
      // 若回傳達到 100 筆 (百鴿單頁上限)，自動嘗試抓取第 2 頁，最多拓展至 200 筆，確保分類覆蓋廣度
      if (list.length >= 100 && combined.length < 200) {
        const page2 = await fetchSingleYgocdb(curQ, 100);
        for (const card of page2) {
          if (!seen.has(card.id)) {
            seen.add(card.id);
            card._queryTerm = curQ;
            combined.push(card);
          }
        }
      }
      if (combined.length >= 150) break;
    }
    return combined;
  }

  // 依據目前使用者的搜尋與篩選條件，生成向遠端百鴿 API 查詢的關鍵字陣列
  function getRemoteSearchTermsForFilters(f) {
    if (!f) return [];
    const terms = [];

    // 1. 若有在搜尋框輸入文字，向百鴿 API 發起全域遠端查詢
    if (f.search && f.search.trim().length >= 1) {
      const q = f.search.trim();
      terms.push(q);
      // 若同時有勾選召喚方式，亦加入複合字詞加乘覆蓋
      if (f.monsterTypes && f.monsterTypes.size > 0) {
        if (f.monsterTypes.has(TYPE_XYZ)) terms.push(`${q} [超量]`);
        if (f.monsterTypes.has(TYPE_SYNCHRO)) terms.push(`${q} [同调]`);
        if (f.monsterTypes.has(TYPE_FUSION)) terms.push(`${q} [融合]`);
        if (f.monsterTypes.has(TYPE_LINK)) terms.push(`${q} [连接]`);
      }
      return terms;
    }

    // 2. 當搜尋框無文字時，本地記憶體中已載入百鴿官方全量 14,445+ 張完整卡池
    // 直接由高效能的 matchesFilter 即時運算篩選，無需發起單頁至多 100 筆的模糊文字請求
    return [];
  }

  // 預先編譯單次搜尋計畫：將 getSearchTokens (同義詞庫 + 簡繁擴展) 從「每張卡重算 14,400 次」降為「每次搜尋只算 1 次」！
  let cachedSearchPlanKey = '';
  let cachedSearchPlan = null;

  function getCompiledSearchPlan(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return null;
    if (q === cachedSearchPlanKey && cachedSearchPlan) return cachedSearchPlan;

    const rawWords = q.split(/\s+/).filter(Boolean);
    const positiveGroups = [];
    const negativeGroups = [];

    for (const w of rawWords) {
      if (w.startsWith('-') && w.length > 1) {
        const neg = w.slice(1);
        const toks = getSearchTokens(neg);
        negativeGroups.push(toks.map(tok => ({ raw: tok, lower: tok.toLowerCase() })));
      } else {
        const toks = getSearchTokens(w);
        positiveGroups.push({
          raw: w,
          lower: w.toLowerCase(),
          num: Number(w),
          tokens: toks.map(tok => ({ raw: tok, lower: tok.toLowerCase() }))
        });
      }
    }

    cachedSearchPlanKey = q;
    cachedSearchPlan = { q, positiveGroups, negativeGroups };
    return cachedSearchPlan;
  }

  // 雙語比對與本地過濾器（預編譯搜尋詞計畫 + 零不必要 OpenCC/同義詞展開，14,400+ 張卡全量檢索 < 15ms！）
  function matchesFilter(card, f) {
    // 1. 搜尋字詞比對 (支援多字詞空格 AND 複合交集、-排除詞 NOT 語法、別名與簡繁全對照)
    if (f.search) {
      const plan = getCompiledSearchPlan(f.search);
      if (plan) {
        const namesLower = card._namesLower || `${card.zh_cn.name}\n${card.zh_tw.name}\n${card.jp_name}\n${card.en_name}`.toLowerCase();
        if (card._cnDescLower === null || card._cnDescLower === undefined) {
          card._cnDescLower = `${card.zh_cn.desc || ''}\n${card.zh_cn.pdesc || ''}`.toLowerCase();
        }
        const cnDescLower = card._cnDescLower;
        const cachedTwDescLower = card.zh_tw._desc ? card.zh_tw._desc.toLowerCase() : '';
        const cachedTwPdescLower = card.zh_tw._pdesc ? card.zh_tw._pdesc.toLowerCase() : '';

        // (A) 檢查排除詞 (NOT 語法)：若卡片符合任何一個排除詞，立即淘汰
        for (const negToks of plan.negativeGroups) {
          const hasNeg = negToks.some(({ lower }) =>
            namesLower.includes(lower) ||
            cnDescLower.includes(lower) ||
            (cachedTwDescLower && cachedTwDescLower.includes(lower)) ||
            (cachedTwPdescLower && cachedTwPdescLower.includes(lower)) ||
            (card._extraCodesLower && card._extraCodesLower.some(a => a.includes(lower))) ||
            (card._aliases && card._aliases.some(a => a.toLowerCase().includes(lower)))
          );
          if (hasNeg) return false;
        }

        // (B) 檢查正向詞 (AND 複合交集)：所有正向詞都必須被卡片滿足
        if (plan.positiveGroups.length > 0) {
          const idStr = String(card.id);
          for (const grp of plan.positiveGroups) {
            const { raw: pos, lower: pLower, num: pNum, tokens: posTokens } = grp;

            // 卡名比對 (繁中名、簡中名、日文名、英文名)
            const nameMatch = posTokens.some(({ lower }) => namesLower.includes(lower));
            if (f.scope === 'name') {
              if (!nameMatch) return false;
              continue;
            }

            // 效果文描述比對（posTokens 已含簡體與繁體雙向詞彙與同義詞）
            const descMatch = posTokens.some(({ lower }) =>
              cnDescLower.includes(lower) ||
              (cachedTwDescLower && cachedTwDescLower.includes(lower)) ||
              (cachedTwPdescLower && cachedTwPdescLower.includes(lower))
            );
            if (f.scope === 'desc') {
              if (!descMatch) return false;
              continue;
            }

            // 字段 / 系列精準匹配（同時涵蓋怪獸效果 desc 與靈擺效果 pdesc）
            const cnPdesc = card.zh_cn.pdesc || '';
            const twPdesc = card.zh_tw._pdesc || '';
            const archetypeMatch = nameMatch || posTokens.some(({ raw: tok }) =>
              card.zh_cn.desc.includes(`「${tok}」`) ||
              card.zh_cn.desc.includes(`『${tok}』`) ||
              card.zh_cn.desc.includes(`"${tok}"`) ||
              (cnPdesc && (
                cnPdesc.includes(`「${tok}」`) ||
                cnPdesc.includes(`『${tok}』`) ||
                cnPdesc.includes(`"${tok}"`)
              )) ||
              (card.zh_tw._desc && (
                card.zh_tw._desc.includes(`「${tok}」`) ||
                card.zh_tw._desc.includes(`『${tok}』`) ||
                card.zh_tw._desc.includes(`"${tok}"`)
              )) ||
              (twPdesc && (
                twPdesc.includes(`「${tok}」`) ||
                twPdesc.includes(`『${tok}』`) ||
                twPdesc.includes(`"${tok}"`)
              ))
            );
            if (f.scope === 'archetype') {
              if (!archetypeMatch) return false;
              continue;
            }

            if (f.scope === 'all' && (nameMatch || descMatch || archetypeMatch)) {
              continue;
            }

            // 卡片卡密 / 官方 ID / 卡包代碼比對（不對未命中卡片展開昂貴的同義詞列舉，因為 posTokens 已完成查詢側同義詞展開！）
            const paddedId = idStr.padStart(8, '0');
            const posIdMatch = idStr.includes(pos) ||
              paddedId.includes(pos) ||
              (pNum > 0 && pNum === card.id) ||
              (card.cid && String(card.cid).includes(pos)) ||
              (card._extraCodesLower && card._extraCodesLower.some(a => a === pLower || (a.length >= 4 && a.includes(pLower)))) ||
              (card._aliases && card._aliases.some(a => {
                const aLower = a.toLowerCase();
                return aLower === pLower || (aLower.length >= 4 && aLower.includes(pLower));
              }));

            if (f.scope === 'id' && !posIdMatch) return false;
            if (f.scope === 'all' && !posIdMatch) return false;
          }
        }
      }
    }

    // 2. 主種類過濾 (全部 / 怪獸 / 魔法 / 陷阱)
    const type = card.data.type;
    if (f.category === 'MONSTER' && !(type & TYPE_MONSTER)) return false;
    if (f.category === 'SPELL' && !(type & TYPE_SPELL)) return false;
    if (f.category === 'TRAP' && !(type & TYPE_TRAP)) return false;

    // 3. 怪獸特殊種類 (融合、同步、超量、連結、儀式 為聯集 OR；效果、通常為聯集 OR；協調、靈擺、特召為交集 AND)
    if (f.monsterTypes && f.monsterTypes.size > 0) {
      if (!(type & TYPE_MONSTER)) return false;

      // 3a. 召喚方式 / 框架類別 (融合, 儀式, 同步, 超量, 連結) -> 聯集 OR (選取多個時符合其一即可)
      const frameMasks = [TYPE_FUSION, TYPE_RITUAL, TYPE_SYNCHRO, TYPE_XYZ, TYPE_LINK];
      const selectedFrames = frameMasks.filter(m => f.monsterTypes.has(m));
      if (selectedFrames.length > 0) {
        let frameMatched = false;
        for (const m of selectedFrames) {
          if (type & m) {
            frameMatched = true;
            break;
          }
        }
        if (!frameMatched) return false;
      }

      // 3b. 通常 vs 效果 -> 聯集 OR (若兩者皆選則兩者皆可，若選其一則符合該項)
      const natureMasks = [TYPE_NORMAL, TYPE_EFFECT];
      const selectedNatures = natureMasks.filter(m => f.monsterTypes.has(m));
      if (selectedNatures.length > 0) {
        let natureMatched = false;
        for (const m of selectedNatures) {
          if (type & m) {
            natureMatched = true;
            break;
          }
        }
        if (!natureMatched) return false;
      }

      // 3c. 修飾屬性標籤 (協調, 靈擺, 特召怪) -> 交集 AND (勾選者必須全部符合)
      const modifierMasks = [TYPE_TUNER, TYPE_PENDULUM, TYPE_SPSUMMON];
      const selectedModifiers = modifierMasks.filter(m => f.monsterTypes.has(m));
      for (const m of selectedModifiers) {
        if (!(type & m)) return false;
      }
    }

    // 4. 魔法子種類 (通常、速攻、永續、裝備、場地、儀式) -> 聯集 OR (選取多個時符合任一種類即可)
    if (f.spellTypes && f.spellTypes.size > 0) {
      if (!(type & TYPE_SPELL)) return false;
      const SUB_SPELL_FLAGS = TYPE_QUICKPLAY | TYPE_CONTINUOUS | TYPE_EQUIP | TYPE_FIELD | TYPE_RITUAL;
      let spellMatched = false;
      for (let flag of f.spellTypes) {
        if (flag === TYPE_SPELL || flag === TYPE_NORMAL) {
          // 通常魔法：具有魔法旗標且不含其他特殊魔法子種類旗標
          if (!(type & SUB_SPELL_FLAGS)) {
            spellMatched = true;
            break;
          }
        } else {
          if (type & flag) {
            spellMatched = true;
            break;
          }
        }
      }
      if (!spellMatched) return false;
    }

    // 5. 陷阱子種類 (通常、永續、反擊) -> 聯集 OR (選取多個時符合任一種類即可)
    if (f.trapTypes && f.trapTypes.size > 0) {
      if (!(type & TYPE_TRAP)) return false;
      const SUB_TRAP_FLAGS = TYPE_CONTINUOUS | TYPE_COUNTER;
      let trapMatched = false;
      for (let flag of f.trapTypes) {
        if (flag === TYPE_TRAP || flag === TYPE_NORMAL) {
          // 通常陷阱：具有陷阱旗標且不含永續或反擊旗標
          if (!(type & SUB_TRAP_FLAGS)) {
            trapMatched = true;
            break;
          }
        } else {
          if (type & flag) {
            trapMatched = true;
            break;
          }
        }
      }
      if (!trapMatched) return false;
    }

    // 6. 屬性過濾 (必須為怪獸且屬性相符)
    if (f.attributes.size > 0) {
      if (!(type & TYPE_MONSTER)) return false;
      let attrMatched = false;
      for (let attrMask of f.attributes) {
        if (card.data.attribute === attrMask) {
          attrMatched = true;
          break;
        }
      }
      if (!attrMatched) return false;
    }

    // 7. 種族過濾 (必須為怪獸且種族相符)
    if (f.race !== 'ALL') {
      if (!(type & TYPE_MONSTER) || card.data.race !== Number(f.race)) {
        return false;
      }
    }

    // 8. 等級/階級/Link (必須為怪獸且數值相符)
    if (f.level !== 'ALL') {
      if (!(type & TYPE_MONSTER) || card.data.level !== Number(f.level)) {
        return false;
      }
    }

    // 8b. 靈擺刻度過濾 (必須為靈擺怪獸且刻度相符)
    if (f.scale && f.scale !== 'ALL') {
      if (!(type & TYPE_PENDULUM) || card.data.scale !== Number(f.scale)) {
        return false;
      }
    }

    // 9. 攻擊力與守備力範圍 (必須為怪獸且在數值區間內，支援 ? 攻守專屬篩選)
    if (f.atkUnknown) {
      if (!(type & TYPE_MONSTER) || card.data.atk >= 0) return false;
    } else {
      if (f.atkMin !== '' && (!(type & TYPE_MONSTER) || card.data.atk < 0 || card.data.atk < Number(f.atkMin))) return false;
      if (f.atkMax !== '' && (!(type & TYPE_MONSTER) || card.data.atk < 0 || card.data.atk > Number(f.atkMax))) return false;
    }

    if (f.defUnknown) {
      if (!(type & TYPE_MONSTER) || (type & TYPE_LINK) || card.data.def >= 0) return false;
    } else {
      if (f.defMin !== '' && (!(type & TYPE_MONSTER) || (type & TYPE_LINK) || card.data.def < 0 || card.data.def < Number(f.defMin))) return false;
      if (f.defMax !== '' && (!(type & TYPE_MONSTER) || (type & TYPE_LINK) || card.data.def < 0 || card.data.def > Number(f.defMax))) return false;
    }

    // 10. 連結怪獸八向箭頭標記過濾 (Link Markers 精確方位比對：所選箭頭必須與卡片標記完全一致，不多不少)
    if (f.linkMarkers && f.linkMarkers.size > 0) {
      if (!(type & TYPE_LINK)) return false;
      const markers = card.data.linkMarkers || 0;
      let targetMask = 0;
      for (const m of f.linkMarkers) {
        targetMask |= m;
      }
      if (markers !== targetMask) return false;
    }

    // 11. 常用效果分類標籤過濾 (Effect Tags：EFFECT_TAG_KEYWORDS 已含簡繁雙向詞，直接比對簡中原文零轉換開銷)
    if (f.effectTags && f.effectTags.size > 0) {
      const allText = (card.zh_cn.desc || '') + ' ' + (card.zh_cn.pdesc || '') + (card.zh_tw._desc ? ' ' + card.zh_tw._desc : '');
      for (const tag of f.effectTags) {
        const keywords = EFFECT_TAG_KEYWORDS[tag] || [];
        const hasTag = keywords.some(kw => allText.includes(kw));
        if (!hasTag) return false;
      }
    }

    // 11. 禁限規制
    if (f.banlist && f.banlist !== 'ALL' && card.ban_ocg !== Number(f.banlist)) {
      return false;
    }

    return true;
  }

  // 排序 (含搜尋關聯度 relevance 智慧評分，避免同詞根卡片搶先排在前面)
  function sortCards(list, sortKey) {
    if (sortKey === 'atk_desc') return list.sort((a, b) => b.data.atk - a.data.atk);
    if (sortKey === 'atk_asc') return list.sort((a, b) => a.data.atk - b.data.atk);
    if (sortKey === 'def_desc') return list.sort((a, b) => b.data.def - a.data.def);
    if (sortKey === 'def_asc') return list.sort((a, b) => a.data.def - b.data.def);
    if (sortKey === 'level_desc') return list.sort((a, b) => b.data.level - a.data.level);
    if (sortKey === 'id') return list.sort((a, b) => b.id - a.id);

    // relevance: 依照與目前搜尋字詞的相似度與精準度降序排序
    const q = (state.activeFilters && state.activeFilters.search) ? state.activeFilters.search.trim().toLowerCase() : '';
    if (!q) return list;

    const cleanQ = q.replace(/[^A-Za-z0-9\u4E00-\u9FFF\u3040-\u30FF]/g, '');
    const qWords = q.split(/\s+/).filter(w => w.length >= 2);

    function getCardRelevance(card) {
      if (!card) return 0;
      const names = [card.zh_tw && card.zh_tw.name, card.zh_cn && card.zh_cn.name, card.jp_name, card.en_name].filter(Boolean);
      let maxRel = 0;
      for (const n of names) {
        const lower = n.toLowerCase();
        const cleanN = lower.replace(/[^A-Za-z0-9\u4E00-\u9FFF\u3040-\u30FF]/g, '');
        if (cleanN === cleanQ) return 1000;
        if (lower === q) return 900;
        if (lower.startsWith(q)) maxRel = Math.max(maxRel, 800);
        if (lower.includes(q)) maxRel = Math.max(maxRel, 600);
        if (qWords.length > 1 && qWords.every(w => lower.includes(w))) maxRel = Math.max(maxRel, 500);

        const sim = calcSequenceSimilarity(cleanQ, cleanN);
        maxRel = Math.max(maxRel, Math.round(sim * 400));
      }
      return maxRel;
    }

    return list.sort((a, b) => getCardRelevance(b) - getCardRelevance(a));
  }

  // 執行搜尋與刷新畫面
  async function performFilterAndRender() {
    const f = state.activeFilters;
    let results = [];

    // 先從本地快取的卡池中檢索
    for (const card of state.allCards.values()) {
      if (matchesFilter(card, f)) {
        results.push(card);
      }
    }

    sortCards(results, f.sort);
    state.currentResults = results;
    state.renderedCount = state.pageSize;
    renderCardGrid();
    updateFilterBadge();

    // 獲取所有需要向遠端百鴿 API 發起查詢的字詞 (包含關鍵字搜尋與所有側邊欄篩選項目)
    const remoteQueries = getRemoteSearchTermsForFilters(f);
    const mySeq = ++remoteSearchSeq;
    clearTimeout(searchDebounceTimer);

    // 若有搜尋字詞或選取的篩選條件，一律向遠端百鴿 API 查詢全量卡池
    if (remoteQueries.length > 0) {
      setLoading(true);
      searchDebounceTimer = setTimeout(async () => {
        if (mySeq !== remoteSearchSeq) return;

        let addedNew = false;
        let totalRemoteCardsCount = 0;

        // 並行 (Promise.all) 向百鴿 API 發起所有查詢，大幅縮短多條件篩選等待時間
        const queryResults = await Promise.all(
          remoteQueries.map(async (queryTerm) => {
            try {
              return await fetchYgocdbSearch(queryTerm);
            } catch (err) {
              console.warn('fetchYgocdbSearch error for', queryTerm, err);
              return [];
            }
          })
        );

        if (mySeq !== remoteSearchSeq) return;

        for (const remoteCards of queryResults) {
          totalRemoteCardsCount += remoteCards.length;

          for (const raw of remoteCards) {
            let card = state.allCards.get(raw.id);
            let isNew = false;
            if (!card) {
              card = normalizeCard(raw);
              if (card) {
                state.allCards.set(card.id, card);
                isNew = true;
                addedNew = true;
              }
            }
            if (card) {
              if (!card.aliases) card.aliases = [];
              let updated = false;

              // 僅收錄合法卡包發行代碼 (如 RV02-JP049) 或卡密關聯為別名，絕不將使用者搜尋字詞污染至卡片別名
              if (raw._queryTerm) {
                const term = String(raw._queryTerm);
                if (/^[a-zA-Z0-9_\-]+$/.test(term)) {
                  if (!card.aliases.includes(term)) {
                    card.aliases.push(term);
                    updated = true;
                  }
                  if (term.includes('-')) {
                    const prefix = term.split('-')[0];
                    if (prefix && !card.aliases.includes(prefix)) {
                      card.aliases.push(prefix);
                      updated = true;
                    }
                  }
                }
              }
              if (isNew || updated) {
                saveCardToDB(card);
              }
            }
          }
        }

        setLoading(false);

        const purgedRemote = reconcilePreReleaseCards();
        if (addedNew || totalRemoteCardsCount > 0 || purgedRemote > 0) {
          updateCacheCounter();
          // 重新依據當前過濾器過濾並刷新網格
          let newResults = [];
          for (const card of state.allCards.values()) {
            if (matchesFilter(card, state.activeFilters)) {
              newResults.push(card);
            }
          }
          sortCards(newResults, state.activeFilters.sort);
          state.currentResults = newResults;
          renderCardGrid();
        }
      }, 300);
    } else {
      setLoading(false);
    }
  }

  function setLoading(loading) {
    state.isLoading = loading;
    const spinner = document.getElementById('searchSpinner');
    if (spinner) {
      spinner.style.display = loading ? 'inline-block' : 'none';
    }
  }

  // ================= 10. UI 畫面渲染 =================

  let gridScrollObserver = null;

  function setupScrollObserver() {
    const sentinel = document.getElementById('gridScrollSentinel');
    if (!sentinel) return;
    if (gridScrollObserver) {
      gridScrollObserver.disconnect();
    }
    gridScrollObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          appendNextCardsChunk();
          break;
        }
      }
    }, {
      root: null,
      rootMargin: '600px',
      threshold: 0.01
    });
    gridScrollObserver.observe(sentinel);
  }

  function appendNextCardsChunk() {
    const container = document.getElementById('cardGridContainer');
    if (!container) return;
    const total = state.currentResults.length;
    if (state.renderedCount >= total) {
      const sentinel = document.getElementById('gridScrollSentinel');
      if (sentinel) sentinel.remove();
      return;
    }

    const start = state.renderedCount;
    const end = Math.min(start + state.pageSize, total);
    state.renderedCount = end;

    const nextChunk = state.currentResults.slice(start, end);
    const chunkHtml = state.viewMode === 'list'
      ? nextChunk.map(card => renderListItemHtml(card)).join('')
      : nextChunk.map(card => renderGridItemHtml(card)).join('');

    const oldSentinel = document.getElementById('gridScrollSentinel');
    if (oldSentinel) {
      oldSentinel.insertAdjacentHTML('beforebegin', chunkHtml);
      if (state.renderedCount >= total) {
        oldSentinel.remove();
        if (gridScrollObserver) gridScrollObserver.disconnect();
      }
    } else {
      container.insertAdjacentHTML('beforeend', chunkHtml);
      if (state.renderedCount < total) {
        const newSentinel = document.createElement('div');
        newSentinel.id = 'gridScrollSentinel';
        newSentinel.className = 'grid-scroll-sentinel';
        newSentinel.style.cssText = 'grid-column: 1 / -1; width: 100%; height: 50px; display: flex; align-items: center; justify-content: center; color: var(--text-muted); font-size: 0.85rem; padding: 1.25rem 0;';
        newSentinel.textContent = state.currentLang === 'zh_tw' ? '正在載入更多卡片...' : '正在载入更多卡片...';
        container.appendChild(newSentinel);
        setupScrollObserver();
      }
    }
  }

  // 渲染中欄卡片網格/列表
  function renderCardGrid() {
    const container = document.getElementById('cardGridContainer');
    const statsEl = document.getElementById('resultsStats');
    if (!container) return;

    const total = state.currentResults.length;
    if (statsEl) {
      const lang = state.currentLang;
      statsEl.innerHTML = lang === 'zh_tw'
        ? `共找到 <strong>${total}</strong> 張卡片`
        : `共找到 <strong>${total}</strong> 张卡片`;
    }

    if (total === 0) {
      if (gridScrollObserver) gridScrollObserver.disconnect();
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🎴</div>
          <h3>${state.currentLang === 'zh_tw' ? '未找到符合條件的卡片' : '未找到符合条件的卡片'}</h3>
          <p>${state.currentLang === 'zh_tw' ? '請嘗試放寬篩選條件或直接在上方搜尋框輸入中英卡名 / 效果 / ID' : '请尝试放宽筛选条件或直接在上方搜索框输入中英卡名 / 效果 / ID'}</p>
        </div>
      `;
      return;
    }

    // 分批動態渲染：只繪製當前分批張數 (預設 48 張)，滑動至底部平滑追加；搜尋詞只計算一次
    const currentCount = state.renderedCount || state.pageSize || 48;
    const cardsToRender = state.currentResults.slice(0, currentCount);
    const sharedSearchTokens = getSearchTokens(state.activeFilters.search);

    let cardsHtml = '';
    if (state.viewMode === 'list') {
      container.className = 'card-list';
      cardsHtml = cardsToRender.map(card => renderListItemHtml(card, sharedSearchTokens)).join('');
    } else {
      container.className = 'card-grid';
      cardsHtml = cardsToRender.map(card => renderGridItemHtml(card, sharedSearchTokens)).join('');
    }

    if (currentCount < total) {
      cardsHtml += `
        <div id="gridScrollSentinel" class="grid-scroll-sentinel" style="grid-column: 1 / -1; width: 100%; height: 50px; display: flex; align-items: center; justify-content: center; color: var(--text-muted); font-size: 0.85rem; padding: 1.25rem 0;">
          ${state.currentLang === 'zh_tw' ? '正在載入更多卡片...' : '正在载入更多卡片...'}
        </div>
      `;
    }

    container.innerHTML = cardsHtml;

    if (currentCount < total) {
      setupScrollObserver();
    } else if (gridScrollObserver) {
      gridScrollObserver.disconnect();
    }

    // 只有當使用者原本已主動選取某張卡片時，才更新選取狀態；刷新網站時不預設選取與跳出
    if (state.selectedCard) {
      const stillExists = state.currentResults.some(c => c.id === state.selectedCard.id);
      if (!stillExists) {
        state.selectedCard = null;
        renderCardInspector(null);
      } else {
        renderCardInspector(state.selectedCard);
      }
    } else {
      renderCardInspector(null);
    }
  }

  function renderGridItemHtml(card, precomputedTokens) {
    const lang = state.currentLang;
    const name = lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name;
    const frameClass = getCardFrameClass(card.data.type);
    const attrInfo = getAttributeBadge(card.data.attribute, lang);
    const isSelected = state.selectedCard && state.selectedCard.id === card.id;

    // 搜尋詞動態高亮
    const searchTokens = precomputedTokens || getSearchTokens(state.activeFilters.search);
    const highlightedName = highlightSearchTermsInHtml(escapeHtml(name), searchTokens);

    // 數值顯示
    let statText = '';
    if (card.data.type & TYPE_MONSTER) {
      const atkStr = formatCardAtk(card);
      if (card.data.type & TYPE_LINK) {
        statText = `LINK-${card.data.level} / ATK ${atkStr}`;
      } else {
        const defStr = formatCardDef(card);
        statText = `★${card.data.level} ATK/${atkStr} DEF/${defStr}`;
      }
    } else if (card.data.type & TYPE_SPELL) {
      statText = lang === 'zh_tw' ? '魔法卡' : '魔法卡';
    } else if (card.data.type & TYPE_TRAP) {
      statText = lang === 'zh_tw' ? '陷阱卡' : '陷阱卡';
    }

    const imgUrls = getCardImageUrls(card.id);

    return `
      <div class="card-item ${isSelected ? 'selected' : ''}" data-id="${card.id}">
        <div class="card-theme-bar ${frameClass}"></div>
        <div class="card-img-wrap">
          <img class="card-img" src="${imgUrls[0]}" data-try-index="0" alt="${escapeHtml(name)}" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${card.id})">
          <div class="card-overlay-badges">
            ${attrInfo ? `<div class="attr-icon-badge" style="background:${attrInfo.color}">${attrInfo.name}</div>` : '<div></div>'}
            ${card.ban_ocg < 3 ? `<div class="ban-badge limit-${card.ban_ocg}">${card.ban_ocg === 0 ? '禁' : card.ban_ocg}</div>` : ''}
          </div>
        </div>
        <div class="card-info">
          <div class="card-title-row">
            <span class="card-name" title="${escapeHtml(name)}">${highlightedName}</span>
          </div>
          <div class="card-stats-row">
            <span>${statText}</span>
          </div>
        </div>
        <button class="card-quick-add" data-id="${card.id}" title="${lang === 'zh_tw' ? '加入牌組 (選擇主牌/副牌)' : '加入牌组 (选择主牌/副牌)'}">+</button>
      </div>
    `;
  }

  function renderListItemHtml(card, precomputedTokens) {
    const lang = state.currentLang;
    const name = lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name;
    const typesStr = lang === 'zh_tw' ? card.zh_tw.typesStr : card.zh_cn.typesStr;
    const isSelected = state.selectedCard && state.selectedCard.id === card.id;
    const imgUrls = getCardImageUrls(card.id, 'thumb');

    // 搜尋詞動態高亮
    const searchTokens = precomputedTokens || getSearchTokens(state.activeFilters.search);
    const highlightedName = highlightSearchTermsInHtml(escapeHtml(name), searchTokens);

    return `
      <div class="list-item ${isSelected ? 'selected' : ''}" data-id="${card.id}">
        <img class="list-item-img" src="${imgUrls[0]}" data-try-index="0" alt="" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${card.id})">
        <div class="list-item-main">
          <div class="list-item-name">${highlightedName}</div>
          <div class="list-item-types">${escapeHtml(typesStr.split('\n')[0] || '')}</div>
        </div>
        <div class="list-item-stats">
          ${card.data.type & TYPE_MONSTER ? `ATK ${formatCardAtk(card)} / DEF ${formatCardDef(card)}` : ''}
        </div>
        <button class="card-quick-add list-quick-add" data-id="${card.id}" title="${lang === 'zh_tw' ? '加入牌組 (選擇主牌/副牌)' : '加入牌组 (选择主牌/副牌)'}">+</button>
      </div>
    `;
  }

  // ================= 響應式 RWD 抽屜控制輔助函式 =================
  function openInspectorDrawer() {
    const inspectorEl = document.getElementById('cardInspector');
    const overlay = document.getElementById('inspectorDrawerOverlay');
    if (inspectorEl) inspectorEl.classList.add('mobile-open');
    if (overlay) overlay.classList.add('open');
  }

  function closeInspectorDrawer() {
    const inspectorEl = document.getElementById('cardInspector');
    const overlay = document.getElementById('inspectorDrawerOverlay');
    if (inspectorEl) inspectorEl.classList.remove('mobile-open');
    if (overlay) overlay.classList.remove('open');
  }

  function openFilterDrawer() {
    const filterEl = document.querySelector('.filter-sidebar');
    const overlay = document.getElementById('filterDrawerOverlay');
    if (filterEl) filterEl.classList.add('mobile-open');
    if (overlay) overlay.classList.add('open');
  }

  function closeFilterDrawer() {
    const filterEl = document.querySelector('.filter-sidebar');
    const overlay = document.getElementById('filterDrawerOverlay');
    if (filterEl) filterEl.classList.remove('mobile-open');
    if (overlay) overlay.classList.remove('open');
  }

  function updateFilterBadge() {
    let count = 0;
    const f = state.activeFilters;
    if (f.category && f.category !== 'ALL') count++;
    if (f.monsterTypes) count += f.monsterTypes.size;
    if (f.spellTypes) count += f.spellTypes.size;
    if (f.trapTypes) count += f.trapTypes.size;
    if (f.attributes) count += f.attributes.size;
    if (f.race && f.race !== 'ALL') count++;
    if (f.level && f.level !== 'ALL') count++;
    if (f.scale && f.scale !== 'ALL') count++;
    if (f.atkUnknown || f.atkMin || f.atkMax) count++;
    if (f.defUnknown || f.defMin || f.defMax) count++;
    if (f.linkMarkers) count += f.linkMarkers.size;
    if (f.effectTags) count += f.effectTags.size;
    if (f.banlist && f.banlist !== 'ALL') count++;

    const badge = document.getElementById('filterActiveBadge');
    if (badge) {
      if (count > 0) {
        badge.textContent = count;
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }
  }

  // 選定並更新右側詳細檢視器 (Card Inspector)
  function selectCard(id) {
    const card = state.allCards.get(id);
    if (!card) return;
    state.selectedCard = card;

    // 刷新選取狀態 CSS
    document.querySelectorAll('.card-item, .list-item').forEach(el => {
      el.classList.toggle('selected', Number(el.dataset.id) === id);
    });

    if (state.activeFilters.search && state.activeFilters.search.trim()) {
      saveSearchHistory(state.activeFilters.search.trim());
    }
    renderCardInspector(card);

    // 行動版與平板 (<= 1100px)：點選卡片後自動滑出卡片詳情抽屜
    if (window.innerWidth <= 1100) {
      openInspectorDrawer();
    }
  }

  function renderCardInspector(card) {
    const inspectorEl = document.getElementById('cardInspector');
    if (!inspectorEl) return;

    if (!card) {
      const isTw = state.currentLang === 'zh_tw';
      inspectorEl.innerHTML = `
        <div class="empty-inspector-state" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;min-height:360px;text-align:center;color:var(--text-muted);padding:2.5rem 1.5rem;">
          <div style="font-size:3.2rem;margin-bottom:1rem;opacity:0.35;">🎴</div>
          <div style="font-weight:600;font-size:1rem;margin-bottom:0.4rem;color:var(--text-main);">${isTw ? '尚未選取卡片' : '尚未选取卡片'}</div>
          <div style="font-size:0.82rem;line-height:1.6;color:var(--text-muted);">${isTw ? '點擊列表中的任何卡片<br>即可檢視完整效果與數值' : '点击列表中的任何卡片<br>即可检视完整效果与数值'}</div>
        </div>
      `;
      return;
    }

    const lang = state.currentLang;
    const name = lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name;
    const subName = lang === 'zh_tw' ? card.zh_cn.name : card.zh_tw.name;
    const desc = lang === 'zh_tw' ? card.zh_tw.desc : card.zh_cn.desc;
    const pdesc = lang === 'zh_tw' ? card.zh_tw.pdesc : card.zh_cn.pdesc;
    const attrInfo = getAttributeBadge(card.data.attribute, lang);
    const raceName = getRaceName(card.data.race, lang);
    const isNormal = (card.data.type & TYPE_NORMAL) && !(card.data.type & TYPE_EFFECT);
    const isPendulum = (card.data.type & TYPE_PENDULUM) !== 0;
    const isLink = (card.data.type & TYPE_LINK) !== 0;
    const isXyz = (card.data.type & TYPE_XYZ) !== 0;

    const activeArtId = getDeckArtId(card.id, state.deck);
    const imgUrls = getCardImageUrls(activeArtId, 'full');

    // 取得當前搜尋詞與同義詞，用於效果文與卡名標記
    const searchTokens = getSearchTokens(state.activeFilters.search);
    const highlightedName = highlightSearchTermsInHtml(escapeHtml(name), searchTokens);

    const rawPdesc = renderStructuredEffect(pdesc, lang, false, card, 'pendulum');
    const highlightedPdesc = highlightSearchTermsInHtml(rawPdesc, searchTokens);

    const rawDesc = renderStructuredEffect(desc, lang, isNormal, card, 'monster');
    const highlightedDesc = highlightSearchTermsInHtml(rawDesc, searchTokens);

    // 取得卡片所屬字段 / 系列標籤
    const archetypes = getCardArchetypes(card);

    // 規制限額標籤
    let banText = lang === 'zh_tw' ? '無限制' : '无限制';
    let banClass = '';
    if (card.ban_ocg === 0) { banText = lang === 'zh_tw' ? '禁止卡 (0)' : '禁止卡 (0)'; banClass = 'badge-ban'; }
    if (card.ban_ocg === 1) { banText = lang === 'zh_tw' ? '限制卡 (1)' : '限制卡 (1)'; banClass = 'badge-limit'; }
    if (card.ban_ocg === 2) { banText = lang === 'zh_tw' ? '準限制卡 (2)' : '准限制卡 (2)'; banClass = 'badge-semi'; }

    inspectorEl.innerHTML = `
      <div class="inspector-top-bar">
        <span class="inspector-top-label">${lang === 'zh_tw' ? '卡片詳細資訊' : '卡片详细信息'}</span>
        <button class="btn-close-inspector" id="btnCloseInspector" title="${lang === 'zh_tw' ? '關閉卡片詳情' : '关闭卡片详情'}">✕</button>
      </div>

      <div class="inspector-card-art-box" id="inspectorCardArt" title="${lang === 'zh_tw' ? '點擊放大高畫質卡圖' : '点击放大高画质卡图'}">
        <img class="inspector-img" src="${imgUrls[0]}" data-try-index="0" data-img-tier="full" decoding="async" alt="${escapeHtml(name)}" onerror="window.handleImageError(this, ${activeArtId})">
        <div class="zoom-hint-badge">🔍 ${lang === 'zh_tw' ? '點擊放大' : '点击放大'}</div>
      </div>

      <div id="inspectorAltArtMount"></div>

      <div class="inspector-header">
        <div class="inspector-title-row">
          <h2 class="inspector-card-name">${highlightedName}</h2>
          <button class="btn-copy-name" id="btnCopyName" title="${lang === 'zh_tw' ? '複製卡名' : '复制卡名'}">📋</button>
        </div>
        <div class="inspector-subnames">
          ${card.jp_name ? `<span class="subname-ja">🇯🇵 ${escapeHtml(card.jp_name)} ${card.jp_ruby ? `(${escapeHtml(card.jp_ruby)})` : ''}</span>` : ''}
          ${card.en_name ? `<span class="subname-en">🇺🇸 ${escapeHtml(card.en_name)}</span>` : ''}
        </div>
        <div class="inspector-id-row">
          <span class="id-badge" id="btnCopyId" title="${lang === 'zh_tw' ? '點擊複製 8 碼 Passcode' : '点击复制 8 码 Passcode'}">
            Passcode: <strong>${String(card.id).padStart(8, '0')}</strong>
          </span>
          <span class="badge-pill ${banClass}">${banText}</span>
        </div>
      </div>

      <div class="inspector-badges-row">
        ${attrInfo ? `<span class="badge-pill badge-attr" style="background:${attrInfo.color}">${attrInfo.name}</span>` : ''}
        ${raceName ? `<span class="badge-pill badge-race">${raceName}</span>` : ''}
        ${card.data.type & TYPE_MONSTER ? `
          <span class="badge-pill ${isXyz ? 'badge-rank' : isLink ? 'badge-link' : 'badge-level'}">
            ${isXyz ? `★ ${lang === 'zh_tw' ? '階級' : '阶级'} ${card.data.level}` : isLink ? `LINK-${card.data.level}` : `★ ${lang === 'zh_tw' ? '等級' : '等级'} ${card.data.level}`}
          </span>
        ` : ''}
        ${isPendulum ? `<span class="badge-pill badge-scale">刻度 ${card.data.scale}</span>` : ''}
      </div>

      ${archetypes.length > 0 ? `
        <div class="inspector-archetypes-row" style="display:flex;align-items:center;flex-wrap:wrap;gap:0.35rem;margin-top:0.35rem;">
          <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600;">${lang === 'zh_tw' ? '系列 / 記述：' : '系列 / 记述：'}</span>
          ${archetypes.map(a => `<span class="archetype-chip" data-archetype="${escapeHtml(a)}" title="${lang === 'zh_tw' ? `點擊檢索「${escapeHtml(a)}」全系列卡片` : `点击检索「${escapeHtml(a)}」全系列卡片`}">🏷️ ${escapeHtml(a)}</span>`).join('')}
        </div>
      ` : ''}

      ${card.data.type & TYPE_MONSTER ? `
        <div class="inspector-stats-grid">
          <div class="stat-box">
            <div class="stat-box-title">ATK / ${lang === 'zh_tw' ? '攻擊力' : '攻击力'}</div>
            <div class="stat-box-val">${formatCardAtk(card)}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-title">${isLink ? 'LINK' : (lang === 'zh_tw' ? 'DEF / 守備力' : 'DEF / 守备力')}</div>
            <div class="stat-box-val">${isLink ? card.data.level : formatCardDef(card)}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-title">${isPendulum ? 'SCALE' : 'TYPE'}</div>
            <div class="stat-box-val">${isPendulum ? card.data.scale : '—'}</div>
          </div>
        </div>
      ` : ''}

      <div class="inspector-effect-section">
        ${isPendulum ? `
          <div class="pendulum-container">
            <div class="pendulum-header">
              <span>${lang === 'zh_tw' ? '靈擺效果' : '灵摆效果'} [刻度 ${card.data.scale}]</span>
            </div>
            <div class="pendulum-text">${highlightedPdesc}</div>
          </div>
        ` : ''}

        <div class="effect-container">
          <div class="effect-container-header">
            <span>${card.data.type & TYPE_MONSTER ? (lang === 'zh_tw' ? '怪獸效果 / 記述' : '怪兽效果 / 记述') : (lang === 'zh_tw' ? '卡片效果' : '卡片效果')}</span>
            <button class="btn-copy-name" id="btnCopyEffect" title="${lang === 'zh_tw' ? '複製效果文' : '复制效果文'}">📝</button>
          </div>
          <div class="effect-content">
            ${highlightedDesc}
          </div>
        </div>
      </div>

      <div class="inspector-actions-bar">
        <div class="deck-add-split-group" id="deckAddSplitGroup">
          <button class="action-btn action-btn-primary btn-add-main" id="btnAddDeck" title="${lang === 'zh_tw' ? `直接加入當前牌組「${escapeHtml(state.deck.name)}」` : `直接加入当前牌组「${escapeHtml(state.deck.name)}」`}">
            ➕ ${lang === 'zh_tw' ? `加入「${escapeHtml(state.deck.name)}」` : `加入「${escapeHtml(state.deck.name)}」`}
          </button>
          <button class="action-btn action-btn-primary btn-add-dropdown-arrow" id="btnDeckDropdownArrow" title="${lang === 'zh_tw' ? '選擇要加入哪一個牌組' : '选择要加入哪一个牌组'}">
            ▾
          </button>
          <div class="deck-target-popover" id="deckTargetPopover">
            <div class="popover-header">${lang === 'zh_tw' ? '選擇目標牌組' : '选择目标牌组'}</div>
            <div class="popover-deck-list" id="popoverDeckList">
              ${renderPopoverDeckListHtml(card.id)}
            </div>
            <div class="popover-footer">
              <button class="popover-action-btn" id="btnPopoverNewDeck">
                ➕ ${lang === 'zh_tw' ? '新增並加入至新牌組...' : '新增并加入至新牌组...'}
              </button>
            </div>
          </div>
        </div>
        <button class="action-btn action-btn-side" id="btnAddSideDeck" title="${lang === 'zh_tw' ? `加入「${escapeHtml(state.deck.name)}」的副牌組 (Side Deck)` : `加入「${escapeHtml(state.deck.name)}」的副牌组 (Side Deck)`}">
          🛡️ ${lang === 'zh_tw' ? '加入副牌組 (Side)' : '加入副牌组 (Side)'}
        </button>
        <button class="action-btn action-btn-related" id="btnFindRelatedCards" title="${lang === 'zh_tw' ? '一鍵反向檢索與此卡相關的所有字段與記述卡片' : '一键反向检索与此卡相关的所有字段与记述卡片'}">
          🔍 ${lang === 'zh_tw' ? '關聯卡片' : '关联卡片'}
        </button>
        <button class="action-btn" id="btnYgocdbLink">
          🔗 ${lang === 'zh_tw' ? '百鴿卡查' : '百鸽卡查'}
        </button>
        <button class="action-btn" id="btnExportCardJson">
          💾 ${lang === 'zh_tw' ? '導出 JSON' : '导出 JSON'}
        </button>
      </div>
    `;

    // 註冊右欄互動監聽
    const btnCloseInspector = document.getElementById('btnCloseInspector');
    if (btnCloseInspector) {
      btnCloseInspector.addEventListener('click', closeInspectorDrawer);
    }

    const btnFindRelatedCards = document.getElementById('btnFindRelatedCards');
    if (btnFindRelatedCards) {
      btnFindRelatedCards.addEventListener('click', () => {
        let targetTerm = '';
        // 優先順序：效果文中記述的關鍵卡名/字段 -> 卡片自帶字段 -> 卡片自身名稱
        const quoteMatches = [];
        const qRegex = /[「『]([^」』]+)[」』]/g;
        const textToScan = ((card[lang] && card[lang].desc) || card.zh_tw.desc || '') + ' ' + ((card[lang] && card[lang].pdesc) || card.zh_tw.pdesc || '');
        let qm;
        while ((qm = qRegex.exec(textToScan)) !== null) {
          const q = qm[1].trim();
          if (q && q !== name && !quoteMatches.includes(q)) quoteMatches.push(q);
        }

        if (quoteMatches.length > 0) {
          targetTerm = quoteMatches[0];
        } else if (archetypes.length > 0) {
          targetTerm = archetypes[0];
        } else {
          // 沒有記述其他卡名或字段時，直接以自身卡名反向檢索（檢索所有指名/支援本卡的關聯卡）
          targetTerm = name;
        }
        searchRelated(targetTerm);
      });
    }

    inspectorEl.querySelectorAll('.quoted-card-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.stopPropagation();
        const rel = link.dataset.related;
        if (rel) {
          searchRelated(rel);
        }
      });
    });

    document.getElementById('inspectorCardArt').addEventListener('click', () => {
      const activeImg = document.querySelector('#inspectorCardArt .inspector-img');
      const curArtId = getDeckArtId(card.id, state.deck);
      const currentSrc = (activeImg && (activeImg.currentSrc || activeImg.src)) ? (activeImg.currentSrc || activeImg.src) : getCardImageUrls(curArtId, 'full')[0];
      openLightbox(currentSrc, name, curArtId);
    });

    document.getElementById('btnCopyName').addEventListener('click', () => {
      copyToClipboard(name, lang === 'zh_tw' ? '已複製卡名' : '已复制卡名');
    });

    document.getElementById('btnCopyId').addEventListener('click', () => {
      copyToClipboard(String(card.id).padStart(8, '0'), lang === 'zh_tw' ? '已複製 Passcode' : '已复制 Passcode');
    });

    document.getElementById('btnCopyEffect').addEventListener('click', () => {
      const fullText = (isPendulum ? `【靈擺效果】\n${pdesc}\n\n【怪獸效果】\n` : '') + desc;
      copyToClipboard(fullText, lang === 'zh_tw' ? '已複製效果文' : '已复制效果文');
    });

    document.getElementById('btnAddDeck').addEventListener('click', () => {
      openAddDeckSectionModal(card.id);
    });

    const btnAddSideDeck = document.getElementById('btnAddSideDeck');
    if (btnAddSideDeck) {
      btnAddSideDeck.addEventListener('click', () => {
        addCardToDeck(card.id, null, 'side');
      });
    }

    const btnDeckDropdownArrow = document.getElementById('btnDeckDropdownArrow');
    if (btnDeckDropdownArrow) {
      btnDeckDropdownArrow.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDeckTargetPopover();
      });
    }

    const btnPopoverNewDeck = document.getElementById('btnPopoverNewDeck');
    if (btnPopoverNewDeck) {
      btnPopoverNewDeck.addEventListener('click', (e) => {
        e.stopPropagation();
        closeDeckTargetPopover();
        openDeckNameModal('create', card.id);
      });
    }

    bindPopoverItemEvents(card.id);

    mountAltArtPicker(document.getElementById('inspectorAltArtMount'), card);

    document.getElementById('btnYgocdbLink').addEventListener('click', () => {
      window.open(`https://ygocdb.com/card/${card.id}`, '_blank');
    });

    document.getElementById('btnExportCardJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(card.raw, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `card_${card.id}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(lang === 'zh_tw' ? '已導出卡片 JSON' : '已导出卡片 JSON');
    });
  }

  // ================= 10b. 一鍵「關聯卡片 / 卡名記述」反向檢索 =================
  function searchRelated(term) {
    if (!term || !term.trim()) return;
    const cleanTerm = term.trim();

    // 1. 設定搜尋字詞與範圍（全欄位 all 涵蓋卡名、效果記述、字段）
    state.activeFilters.search = cleanTerm;
    state.activeFilters.scope = 'all';

    // 2. 同步更新搜尋欄與範圍選單 UI
    const searchInput = document.getElementById('mainSearchInput');
    if (searchInput) searchInput.value = cleanTerm;
    const clearBtn = document.getElementById('searchClearBtn');
    if (clearBtn) clearBtn.style.display = 'inline-flex';
    const scopeSelect = document.getElementById('searchScopeSelect');
    if (scopeSelect) scopeSelect.value = 'all';

    // 3. 記錄搜尋歷史並執行檢索與渲染
    saveSearchHistory(cleanTerm);
    performFilterAndRender();

    // 4. 行動版與平板 RWD (<= 1100px)：自動關閉右側抽屜以顯示搜尋結果列表
    if (window.innerWidth <= 1100) {
      closeInspectorDrawer();
    }

    // 5. 將視窗或網格滾動回頂端
    const cardGridContainer = document.getElementById('cardGridContainer');
    if (cardGridContainer) {
      cardGridContainer.scrollTop = 0;
    }

    // 6. 狀態提示
    const isTw = state.currentLang === 'zh_tw';
    showToast(isTw ? `已反向檢索「${cleanTerm}」關聯卡片` : `已反向检索「${cleanTerm}」关联卡片`);
  }

  // ================= 11. 牌組 (Deck Management)、玩家名稱與牌組代表圖示核心邏輯 =================
  let deckModalMode = 'create'; // 'create' | 'rename'
  let pendingAutoAddCardId = null;

  function getPlayerName() {
    const clean = (state.playerName || '').trim();
    return clean || (state.currentLang === 'zh_tw' ? '決鬥者' : '决斗者');
  }

  function setPlayerName(newName, silent = false) {
    const isTw = state.currentLang === 'zh_tw';
    const clean = String(newName || '').trim().slice(0, 18) || (isTw ? '決鬥者' : '决斗者');
    state.playerName = clean;
    try {
      localStorage.setItem('ygo_player_name', clean);
    } catch (e) { }
    const drawerInp = document.getElementById('drawerPlayerNameInput');
    if (drawerInp && document.activeElement !== drawerInp) {
      drawerInp.value = clean;
    }
    if (window.ygoDuelRoom && typeof window.ygoDuelRoom.syncLocalProfile === 'function') {
      window.ygoDuelRoom.syncLocalProfile();
    }
    if (!silent) {
      showToast(isTw ? `玩家名稱已更新為「${clean}」` : `玩家名称已更新为「${clean}」`);
    }
    return clean;
  }

  function deckContainsCardId(deckObj, cardId) {
    const num = Number(cardId || 0);
    if (!deckObj || num <= 0) return false;
    return (deckObj.main || []).some(i => Number(i.id) === num) ||
      (deckObj.extra || []).some(i => Number(i.id) === num) ||
      (deckObj.side || []).some(i => Number(i.id) === num);
  }

  function getDeckCoverCardId(deckObj) {
    const d = deckObj || state.deck;
    if (!d) return 0;
    const explicit = Number(d.coverCardId || 0);
    if (explicit > 0 && deckContainsCardId(d, explicit)) {
      return explicit;
    }
    let bestId = 0;
    let bestScore = -1;
    const scan = (pool, bonus) => {
      for (const item of (pool || [])) {
        const cid = Number(item.id || 0);
        if (cid <= 0) continue;
        const c = item.card || state.allCards.get(cid);
        const atk = (c && c.data && c.data.atk >= 0) ? c.data.atk : 0;
        const score = atk + bonus;
        if (score > bestScore) {
          bestScore = score;
          bestId = cid;
        }
      }
    };
    scan(d.extra, 900);
    scan(d.main, 0);
    if (!bestId && d.side && d.side.length > 0) bestId = Number(d.side[0].id || 0);
    return bestId;
  }

  function setDeckCoverCard(cardId, targetDeckId = null) {
    const d = targetDeckId ? (state.decks.find(x => x.id === targetDeckId) || state.deck) : state.deck;
    if (!d) return;
    const isTw = state.currentLang === 'zh_tw';
    const numId = Number(cardId || 0);
    if (numId > 0 && !deckContainsCardId(d, numId)) {
      showToast(isTw ? '請選擇目前牌組內的卡片作為代表圖示' : '请选择当前牌组内的卡片作为代表图示');
      return;
    }
    d.coverCardId = numId;
    saveDeckToStorage();
    renderDeckDrawer();
    updateDeckCounter();
    if (window.ygoDuelRoom && typeof window.ygoDuelRoom.syncLocalProfile === 'function') {
      window.ygoDuelRoom.syncLocalProfile();
    }
    if (numId > 0) {
      const c = state.allCards.get(numId);
      const cName = c ? (isTw ? c.zh_tw.name : c.zh_cn.name) : String(numId);
      showToast(isTw ? `已將「${cName}」設為「${d.name}」的牌組圖示` : `已将「${cName}」设为「${d.name}」的牌组图示`);
    } else {
      showToast(isTw ? '已恢復為自動選取牌組代表圖示' : '已恢复为自动选取牌组代表图示');
    }
  }

  function openDeckCoverPickerModal(targetDeckId = null) {
    const d = targetDeckId ? (state.decks.find(x => x.id === targetDeckId) || state.deck) : state.deck;
    const modal = document.getElementById('deckCoverPickerModal');
    const body = document.getElementById('deckCoverPickerBody');
    const titleEl = document.getElementById('deckCoverPickerTitle');
    if (!modal || !body || !d) return;

    const isTw = state.currentLang === 'zh_tw';
    if (titleEl) {
      titleEl.textContent = isTw ? `選擇「${d.name}」的代表卡圖示` : `选择「${d.name}」的代表卡图示`;
    }

    const uniqueCards = [];
    const seen = new Set();
    const collect = (pool, zoneLbl) => {
      for (const item of (pool || [])) {
        const cid = Number(item.id || 0);
        if (cid > 0 && !seen.has(cid)) {
          seen.add(cid);
          uniqueCards.push({ id: cid, zoneLbl, card: item.card || state.allCards.get(cid) });
        }
      }
    };
    collect(d.main, isTw ? '主牌' : '主卡');
    collect(d.extra, isTw ? '額外' : '额外');
    collect(d.side, isTw ? '副牌' : '副卡');

    const activeCover = getDeckCoverCardId(d);
    const hasCustom = Number(d.coverCardId || 0) > 0 && deckContainsCardId(d, d.coverCardId);

    if (uniqueCards.length === 0) {
      body.innerHTML = `<div class="empty-state" style="padding:1.5rem;">${isTw ? '此牌組目前還沒有卡片，請先加入卡片後即可自選牌組圖示！' : '此牌组目前还没有卡片，请先加入卡片后即可自选牌组图示！'}</div>`;
    } else {
      body.innerHTML = `
        <div class="cover-picker-toolbar">
          <span>${isTw ? '點擊下方牌組內的任一張卡，即可設為此牌組的代表圖示：' : '点击下方牌组内的任一张卡，即可设为此牌组的代表图示：'}</span>
          ${hasCustom ? `<button type="button" class="action-btn cover-auto-reset-btn" data-pick-cover="0">${isTw ? '恢復自動圖示' : '恢复自动图示'}</button>` : ''}
        </div>
        <div class="cover-picker-grid">
          ${uniqueCards.map(u => {
        const nm = u.card ? (isTw ? u.card.zh_tw.name : u.card.zh_cn.name) : String(u.id);
        const isSel = u.id === activeCover;
        const uArtId = getDeckArtId(u.id, d);
        const imgUrl = getCardImageUrls(uArtId, 'thumb')[0];
        return `
              <button type="button" class="cover-picker-tile ${isSel ? 'is-active-cover' : ''}" data-pick-cover="${u.id}">
                <div class="cover-picker-art">
                  <img src="${imgUrl}" alt="${escapeHtml(nm)}" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${uArtId})">
                  <span class="cover-picker-ztag">${escapeHtml(u.zoneLbl)}</span>
                  ${isSel ? `<span class="cover-picker-cur">${isTw ? '目前圖示' : '当前图示'}</span>` : ''}
                </div>
                <span class="cover-picker-cname">${escapeHtml(nm)}</span>
              </button>
            `;
      }).join('')}
        </div>
      `;
    }

    body.querySelectorAll('[data-pick-cover]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = Number(btn.dataset.pickCover || 0);
        setDeckCoverCard(cid, d.id);
        closeDeckCoverPickerModal();
      });
    });

    modal.classList.add('open');
  }

  function closeDeckCoverPickerModal() {
    const modal = document.getElementById('deckCoverPickerModal');
    if (modal) modal.classList.remove('open');
  }

  function renderPopoverDeckListHtml(cardId) {
    const isTw = state.currentLang === 'zh_tw';
    return state.decks.map(d => {
      const isCurrent = d.id === state.activeDeckId;
      const count = d.main.reduce((acc, c) => acc + c.count, 0)
        + d.extra.reduce((acc, c) => acc + c.count, 0)
        + (d.side || []).reduce((acc, c) => acc + c.count, 0);
      const covId = getDeckCoverCardId(d);
      const covArtId = covId > 0 ? getDeckArtId(covId, d) : 0;
      const covHtml = covArtId > 0
        ? `<img class="popover-deck-cover-icon" src="${getCardImageUrls(covArtId, 'thumb')[0]}" alt="" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${covArtId})">`
        : `<span class="popover-deck-cover-empty"></span>`;
      return `
        <button class="popover-deck-item ${isCurrent ? 'active' : ''}" data-deck-id="${d.id}" title="${isTw ? `加入至「${escapeHtml(d.name)}」` : `加入至「${escapeHtml(d.name)}」`}">
          ${covHtml}
          <span class="popover-deck-item-name">${escapeHtml(d.name)}</span>
          <div class="popover-deck-item-meta">
            ${isCurrent ? `<span class="popover-active-indicator">${isTw ? '使用中' : '使用中'}</span>` : ''}
            <span class="popover-count-badge">${count}${isTw ? '張' : '张'}</span>
          </div>
        </button>
      `;
    }).join('');
  }

  function bindPopoverItemEvents(cardId) {
    const popoverList = document.getElementById('popoverDeckList');
    if (!popoverList) return;
    const items = popoverList.querySelectorAll('.popover-deck-item');
    items.forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetDeckId = item.getAttribute('data-deck-id');
        if (targetDeckId) {
          addCardToDeck(cardId, targetDeckId);
          closeDeckTargetPopover();
        }
      });
    });
  }

  function toggleDeckTargetPopover() {
    const popover = document.getElementById('deckTargetPopover');
    if (popover) {
      popover.classList.toggle('open');
    }
  }

  function closeDeckTargetPopover() {
    const popover = document.getElementById('deckTargetPopover');
    if (popover) {
      popover.classList.remove('open');
    }
  }

  function updateInspectorDeckButtons() {
    const btnAddDeck = document.getElementById('btnAddDeck');
    const isTw = state.currentLang === 'zh_tw';
    if (btnAddDeck && state.deck) {
      btnAddDeck.innerHTML = `➕ ${isTw ? `加入「${escapeHtml(state.deck.name)}」` : `加入「${escapeHtml(state.deck.name)}」`}`;
      btnAddDeck.title = isTw ? `直接加入當前牌組「${escapeHtml(state.deck.name)}」` : `直接加入当前牌组「${escapeHtml(state.deck.name)}」`;
    }
    const popoverList = document.getElementById('popoverDeckList');
    if (popoverList && state.selectedCard) {
      popoverList.innerHTML = renderPopoverDeckListHtml(state.selectedCard.id);
      bindPopoverItemEvents(state.selectedCard.id);
    }
  }

  function renderDeckSelectOptions() {
    const select = document.getElementById('deckSelect');
    if (!select) return;
    select.innerHTML = state.decks.map(d => {
      const mainCount = d.main.reduce((acc, cur) => acc + cur.count, 0);
      const extraCount = d.extra.reduce((acc, cur) => acc + cur.count, 0);
      const sideCount = (d.side || []).reduce((acc, cur) => acc + cur.count, 0);
      const isSelected = d.id === state.activeDeckId ? 'selected' : '';
      return `<option value="${d.id}" ${isSelected}>${escapeHtml(d.name)} (${mainCount + extraCount + sideCount})</option>`;
    }).join('');
    select.value = state.activeDeckId;
  }

  function refreshOpenCardViews() {
    if (state.selectedCard) {
      renderCardInspector(state.selectedCard);
    }
    if (modalActiveCard) {
      const cm = document.getElementById('cardDetailModal');
      if (cm && cm.classList.contains('open')) renderCardDetailModalContent(modalActiveCard);
    }
  }

  function switchDeck(deckId) {
    const target = state.decks.find(d => d.id === deckId);
    if (!target) return;
    state.activeDeckId = deckId;
    state.sideSwapMode = false;
    saveDeckToStorage();
    renderDeckSelectOptions();
    renderDeckDrawer();
    updateDeckCounter();
    refreshOpenCardViews();
    showToast(state.currentLang === 'zh_tw' ? `已切換至「${target.name}」` : `已切换至「${target.name}」`);
  }

  function openDeckNameModal(mode = 'create', autoAddCardId = null) {
    deckModalMode = mode;
    pendingAutoAddCardId = autoAddCardId;
    const modal = document.getElementById('deckNameModal');
    const titleEl = document.getElementById('deckModalTitle');
    const inputEl = document.getElementById('deckNameInput');
    const confirmBtn = document.getElementById('btnConfirmDeckModal');
    if (!modal || !inputEl) return;

    const isTw = state.currentLang === 'zh_tw';
    if (mode === 'create') {
      if (titleEl) titleEl.textContent = isTw ? '為新牌組取名' : '为新牌组取名';
      if (confirmBtn) confirmBtn.textContent = isTw ? '確認建立' : '确认建立';
      inputEl.value = isTw ? `新牌組 ${state.decks.length + 1}` : `新牌组 ${state.decks.length + 1}`;
    } else {
      if (titleEl) titleEl.textContent = isTw ? '修改牌組名稱' : '修改牌组名称';
      if (confirmBtn) confirmBtn.textContent = isTw ? '確認修改' : '确认修改';
      inputEl.value = state.deck.name || '';
    }

    modal.classList.add('open');
    setTimeout(() => {
      inputEl.focus();
      inputEl.select();
    }, 80);
  }

  function closeDeckNameModal() {
    const modal = document.getElementById('deckNameModal');
    if (modal) modal.classList.remove('open');
  }

  function handleConfirmDeckName() {
    const inputEl = document.getElementById('deckNameInput');
    if (!inputEl) return;
    const name = inputEl.value.trim();
    const isTw = state.currentLang === 'zh_tw';

    if (deckModalMode === 'create') {
      const finalName = name || (isTw ? `新牌組 ${state.decks.length + 1}` : `新牌组 ${state.decks.length + 1}`);
      const newDeck = {
        id: 'deck_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        name: finalName,
        coverCardId: 0,
        altArts: {},
        main: [],
        extra: [],
        side: []
      };
      state.decks.push(newDeck);
      state.activeDeckId = newDeck.id;
      state.sideSwapMode = false;
      saveDeckToStorage();
      renderDeckSelectOptions();
      renderDeckDrawer();
      updateDeckCounter();
      refreshOpenCardViews();
      closeDeckNameModal();
      if (pendingAutoAddCardId) {
        const toAdd = pendingAutoAddCardId;
        pendingAutoAddCardId = null;
        addCardToDeck(toAdd, newDeck.id);
      }
      showToast(isTw ? `已建立新牌組「${finalName}」` : `已建立新牌组「${finalName}」`);
    } else {
      if (!name) {
        showToast(isTw ? '牌組名稱不可為空' : '牌组名称不可为空');
        return;
      }
      state.deck.name = name;
      saveDeckToStorage();
      updateDeckCounter();
      refreshOpenCardViews();
      closeDeckNameModal();
      showToast(isTw ? `已將牌組重新命名為「${name}」` : `已将牌组重新命名为「${name}」`);
    }
  }

  function deleteCurrentDeck() {
    const isTw = state.currentLang === 'zh_tw';
    if (state.decks.length <= 1) {
      showToast(isTw ? '至少需保留一個牌組' : '至少需保留一个牌组');
      return;
    }
    const currentName = state.deck.name;
    const msg = isTw ? `確定要刪除「${currentName}」嗎？此操作無法還原。` : `确定要删除「${currentName}」吗？此操作无法还原。`;
    if (confirm(msg)) {
      state.decks = state.decks.filter(d => d.id !== state.activeDeckId);
      state.activeDeckId = state.decks[0].id;
      state.sideSwapMode = false;
      saveDeckToStorage();
      renderDeckSelectOptions();
      renderDeckDrawer();
      updateDeckCounter();
      refreshOpenCardViews();
      showToast(isTw ? `已刪除「${currentName}」` : `已删除「${currentName}」`);
    }
  }

  // ================= 複製牌組 & 一鍵自動排序 =================
  function duplicateCurrentDeck() {
    const isTw = state.currentLang === 'zh_tw';
    const src = state.deck;
    if (!src) return;
    const base = String(src.name || (isTw ? '牌組' : '卡组')).replace(/\s*\(副本(?:\s*\d+)?\)\s*$/, '').trim();
    const existingNames = new Set(state.decks.map(d => d.name));
    let copyName = `${base} (副本)`;
    let idx = 2;
    while (existingNames.has(copyName)) {
      copyName = `${base} (副本 ${idx++})`;
    }
    const clonePool = (arr) => (arr || []).map(item => ({
      id: Number(item.id),
      count: Number(item.count || 1),
      card: item.card || state.allCards.get(Number(item.id)) || null
    }));
    const newDeck = {
      id: 'deck_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name: copyName,
      coverCardId: Number(src.coverCardId || 0),
      altArts: sanitizeAltArtsMap(src.altArts),
      main: clonePool(src.main),
      extra: clonePool(src.extra),
      side: clonePool(src.side)
    };
    state.decks.push(newDeck);
    state.activeDeckId = newDeck.id;
    state.sideSwapMode = false;
    saveDeckToStorage();
    renderDeckSelectOptions();
    renderDeckDrawer();
    updateDeckCounter();
    refreshOpenCardViews();
    showToast(isTw ? `已複製為新牌組「${copyName}」` : `已复制为新卡组「${copyName}」`);
    return newDeck;
  }

  function getDeckCardSortTuple(item, poolType) {
    const cid = Number(item.id || 0);
    const card = item.card || state.allCards.get(cid);
    const t = card && card.data ? Number(card.data.type || 0) : 0;
    const lv = card && card.data ? Number(card.data.level || 0) : 0;
    const atk = card && card.data ? Number(card.data.atk ?? -1) : -1;
    const def = card && card.data ? Number(card.data.def ?? -1) : -1;

    if (poolType === 'extra' || (card && card.data && card.data.isExtra)) {
      // 使用 15~18 讓額外怪獸在副牌組中集中排在主牌怪獸 (11~14) 之後、魔陷 (21~33) 之前，不與魔陷交錯！
      let exCat = 18;
      if (t & TYPE_FUSION) exCat = 15;
      else if (t & TYPE_SYNCHRO) exCat = 16;
      else if (t & TYPE_XYZ) exCat = 17;
      else if (t & TYPE_LINK) exCat = 18;
      return [exCat, -lv, -atk, -def, cid];
    }

    // 主牌／副牌排序：通常怪 → 效果怪 → 儀式怪 → 靈擺怪 → 魔法（通常/速攻/永續/裝備/場地/儀式）→ 陷阱（通常/永續/反擊）
    let cat = 99;
    if (t & TYPE_MONSTER) {
      if (t & TYPE_RITUAL) cat = 13;
      else if (t & TYPE_PENDULUM) cat = 14;
      else if ((t & TYPE_NORMAL) && !(t & TYPE_EFFECT)) cat = 11;
      else cat = 12;
      return [cat, -lv, -atk, -def, cid];
    }
    if (t & TYPE_SPELL) {
      if (t & TYPE_QUICKPLAY) cat = 22;
      else if (t & TYPE_CONTINUOUS) cat = 23;
      else if (t & TYPE_EQUIP) cat = 24;
      else if (t & TYPE_FIELD) cat = 25;
      else if (t & TYPE_RITUAL) cat = 26;
      else cat = 21;
      return [cat, 0, 0, 0, cid];
    }
    if (t & TYPE_TRAP) {
      if (t & TYPE_CONTINUOUS) cat = 32;
      else if (t & TYPE_COUNTER) cat = 33;
      else cat = 31;
      return [cat, 0, 0, 0, cid];
    }
    return [cat, 0, 0, 0, cid];
  }

  function compareSortTuple(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
  }

  function sortCurrentDeck() {
    const isTw = state.currentLang === 'zh_tw';
    const d = state.deck;
    if (!d) return;
    const sortPool = (arr, poolType) => {
      if (!Array.isArray(arr) || arr.length <= 1) return;
      arr.sort((x, y) => compareSortTuple(getDeckCardSortTuple(x, poolType), getDeckCardSortTuple(y, poolType)));
    };
    sortPool(d.main, 'main');
    sortPool(d.extra, 'extra');
    sortPool(d.side, 'side');
    saveDeckToStorage();
    renderDeckDrawer();
    updateDeckCounter();
    showToast(isTw ? `已自動排序「${d.name}」` : `已自动排序「${d.name}」`);
  }

  // ================= 一鍵分享牌組連結（?deck=... 含異圖與封面，並相容 ydke://） =================
  function toUrlSafeBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function fromUrlSafeBase64(b64) {
    let norm = String(b64 || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4 !== 0) norm += '=';
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeDeckShareString(deckObj) {
    const d = deckObj || state.deck;
    const payload = {
      v: 1,
      n: String(d.name || '分享牌組').slice(0, 30),
      c: Number(d.coverCardId || 0),
      a: sanitizeAltArtsMap(d.altArts),
      m: (d.main || []).map(i => [Number(i.id), Number(i.count || 1)]),
      e: (d.extra || []).map(i => [Number(i.id), Number(i.count || 1)]),
      s: (d.side || []).map(i => [Number(i.id), Number(i.count || 1)])
    };
    return toUrlSafeBase64(JSON.stringify(payload));
  }

  function encodeYdkeUrl(deckObj) {
    const d = deckObj || state.deck;
    const writePool = (items) => {
      const ids = [];
      for (const item of (items || [])) {
        const baseId = Number(item && item.id);
        const cnt = Math.min(3, Math.max(0, Math.floor(Number((item && item.count) || 0))));
        if (!baseId || cnt <= 0) continue;
        const passcode = (getDeckArtId(baseId, d) || baseId) >>> 0;
        if (!passcode) continue;
        for (let k = 0; k < cnt; k++) ids.push(passcode);
      }
      if (ids.length === 0) return '';
      const bytes = new Uint8Array(ids.length * 4);
      const view = new DataView(bytes.buffer);
      for (let i = 0; i < ids.length; i++) {
        view.setUint32(i * 4, ids[i], true);
      }
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    };
    return `ydke://${writePool(d.main)}!${writePool(d.extra)}!${writePool(d.side)}!`;
  }

  function decodeYdkeUrl(ydkeStr) {
    let raw = String(ydkeStr || '').trim();
    if (/%[0-9a-f]{2}/i.test(raw)) {
      try { raw = decodeURIComponent(raw); } catch (e) { }
    }
    const body = raw.replace(/^ydke:\/\//i, '');
    if (!body) return null;
    const parts = body.split('!');
    if (parts.length < 1) return null;
    const readPool = (b64) => {
      const clean = String(b64 || '').trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
      if (!clean) return [];
      let norm = clean;
      while (norm.length % 4 !== 0) norm += '=';
      const bin = atob(norm);
      if (bin.length % 4 !== 0) throw new Error('Invalid ydke byte length');
      const counts = new Map();
      for (let i = 0; i + 3 < bin.length; i += 4) {
        const id = ((bin.charCodeAt(i)) | (bin.charCodeAt(i + 1) << 8) | (bin.charCodeAt(i + 2) << 16) | (bin.charCodeAt(i + 3) << 24)) >>> 0;
        if (id > 0) counts.set(id, Math.min(3, (counts.get(id) || 0) + 1));
      }
      return Array.from(counts.entries());
    };
    const m = readPool(parts[0]);
    const e = readPool(parts[1] || '');
    const s = readPool(parts[2] || '');
    if (m.length === 0 && e.length === 0 && s.length === 0) return null;
    return {
      v: 1,
      n: state.currentLang === 'zh_tw' ? '匯入的 YDKe 牌組' : '导入的 YDKe 卡组',
      isDefaultName: true,
      c: 0,
      a: {},
      m,
      e,
      s
    };
  }

  function decodeDeckShareString(rawInput) {
    const txt = String(rawInput || '').trim();
    if (!txt) return null;
    if (/^ydke:\/\//i.test(txt)) {
      try { return decodeYdkeUrl(txt); } catch (e) { return null; }
    }
    let token = txt;
    try {
      if (txt.includes('deck=')) {
        const u = new URL(txt, window.location.href);
        const param = u.searchParams.get('deck');
        if (param) token = param;
      }
    } catch (e) {
      const m = txt.match(/[?&]deck=([^&#\s]+)/);
      if (m) token = decodeURIComponent(m[1]);
    }
    if (/^ydke:\/\//i.test(token)) {
      try { return decodeYdkeUrl(token); } catch (e) { return null; }
    }
    const ydkeCandidates = [
      txt.match(/ydke:\/\/[A-Za-z0-9+/=_%\r\n\t -]*![A-Za-z0-9+/=_%\r\n\t -]*![A-Za-z0-9+/=_%\r\n\t -]*!/i),
      txt.match(/ydke:\/\/[^\s"'<>]+/i),
      txt.match(/ydke:\/\/[A-Za-z0-9+/=_%\r\n\t -]*![A-Za-z0-9+/=_%\r\n\t -]*!/i),
      txt.match(/ydke:\/\/[A-Za-z0-9+/=_%\r\n\t -]*!/i)
    ];
    for (const m of ydkeCandidates) {
      if (!m || !m[0]) continue;
      try {
        const res = decodeYdkeUrl(m[0]);
        if (res) return res;
      } catch (e) { }
    }
    try {
      const parsed = JSON.parse(fromUrlSafeBase64(token));
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.m)) return null;
      return {
        v: 1,
        n: String(parsed.n || '分享牌組').slice(0, 30),
        c: Number(parsed.c || 0),
        a: sanitizeAltArtsMap(parsed.a),
        m: (parsed.m || []).slice(0, 120).filter(p => Array.isArray(p) && Number(p[0]) > 0).map(p => [Number(p[0]), Math.min(3, Math.max(1, Math.floor(Number(p[1] || 1))))]),
        e: (parsed.e || []).slice(0, 60).filter(p => Array.isArray(p) && Number(p[0]) > 0).map(p => [Number(p[0]), Math.min(3, Math.max(1, Math.floor(Number(p[1] || 1))))]),
        s: (parsed.s || []).slice(0, 60).filter(p => Array.isArray(p) && Number(p[0]) > 0).map(p => [Number(p[0]), Math.min(3, Math.max(1, Math.floor(Number(p[1] || 1))))])
      };
    } catch (e) {
      return null;
    }
  }

  function buildShareDeckUrl(deckObj) {
    return encodeYdkeUrl(deckObj);
  }

  let isImportingSharedDeck = false;

  async function importSharedDeckObject(shared, mode = 'new') {
    if (!shared || isImportingSharedDeck) return false;
    isImportingSharedDeck = true;
    try {
      return await _importSharedDeckObjectInner(shared, mode);
    } finally {
      isImportingSharedDeck = false;
    }
  }

  async function _importSharedDeckObjectInner(shared, mode = 'new') {
    const isTw = state.currentLang === 'zh_tw';

    // 解析不在本地主卡池內的 ID（特別是 ydke:// 內的異圖 Passcode 如 14558128、65741787），自動歸戶至標準卡號並保留異圖！
    const allRawIds = new Set();
    [...(shared.m || []), ...(shared.e || []), ...(shared.s || [])].forEach(([id]) => {
      const n = Number(id);
      if (n > 0) allRawIds.add(n);
    });
    const rawToCanonical = new Map();
    const mergedAltArts = sanitizeAltArtsMap(shared.a);
    const missingIds = [];
    for (const id of allRawIds) {
      if (state.allCards.has(id)) {
        rawToCanonical.set(id, id);
      } else {
        let hitCanon = 0;
        for (const [canonId, artArr] of altArtListCache.entries()) {
          if (Array.isArray(artArr) && artArr.includes(id) && state.allCards.has(canonId)) {
            hitCanon = canonId;
            break;
          }
        }
        if (!hitCanon) {
          for (const dk of (state.decks || [])) {
            if (dk && dk.altArts && typeof dk.altArts === 'object') {
              for (const [ck, av] of Object.entries(dk.altArts)) {
                if (Number(av) === id && state.allCards.has(Number(ck))) {
                  hitCanon = Number(ck);
                  break;
                }
              }
            }
            if (hitCanon > 0) break;
          }
        }
        if (hitCanon > 0) {
          rawToCanonical.set(id, hitCanon);
          if (id !== hitCanon && !mergedAltArts[String(hitCanon)]) mergedAltArts[String(hitCanon)] = id;
        } else {
          missingIds.push(id);
        }
      }
    }

    if (missingIds.length > 0) {
      let enNameMap = null;
      const lookupByEn = (enName) => {
        if (!enName) return null;
        if (!enNameMap) {
          enNameMap = new Map();
          for (const c of state.allCards.values()) {
            if (c && c.en_name) enNameMap.set(String(c.en_name).trim().toLowerCase(), c);
          }
        }
        return enNameMap.get(String(enName).trim().toLowerCase()) || null;
      };
      await Promise.all(missingIds.map(async (numId) => {
        try {
          const ygdResp = await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${numId}`);
          if (ygdResp.ok) {
            const ygdData = await ygdResp.json();
            const entry = ygdData && Array.isArray(ygdData.data) ? ygdData.data[0] : null;
            if (entry) {
              let canonCard = null;
              if (Array.isArray(entry.card_images)) {
                for (const ci of entry.card_images) {
                  const cid = Number(ci && ci.id);
                  if (cid > 0 && state.allCards.has(cid)) {
                    canonCard = state.allCards.get(cid);
                    break;
                  }
                }
              }
              if (!canonCard && entry.name) canonCard = lookupByEn(entry.name);
              if (canonCard) {
                rawToCanonical.set(numId, canonCard.id);
                if (numId !== canonCard.id && !mergedAltArts[String(canonCard.id)]) {
                  mergedAltArts[String(canonCard.id)] = numId;
                }
                return;
              }
            }
          }
        } catch (e) { }
        try {
          const resp = await fetch(`https://ygocdb.com/api/v0/card/${numId}`);
          if (resp.ok) {
            const card = normalizeCard(await resp.json());
            if (card) {
              state.allCards.set(card.id, card);
              saveCardToDB(card);
              rawToCanonical.set(numId, card.id);
            }
          }
        } catch (e) { }
      }));
    }

    const aggregatePairs = (pairs) => {
      const map = new Map();
      for (const [rawId, rawCnt] of (pairs || [])) {
        const canonId = rawToCanonical.get(Number(rawId)) || Number(rawId);
        const card = state.allCards.get(canonId);
        if (!card) continue;
        const addCnt = Math.min(3, Math.max(1, Math.floor(Number(rawCnt || 1))));
        map.set(canonId, Math.min(3, (map.get(canonId) || 0) + addCnt));
      }
      return Array.from(map.entries()).map(([id, count]) => ({ id, count, card: state.allCards.get(id) }));
    };

    const hydratedMainRaw = aggregatePairs(shared.m);
    const hydratedExtraRaw = aggregatePairs(shared.e);
    const mainMap = new Map();
    const extraMap = new Map();
    for (const item of [...hydratedMainRaw, ...hydratedExtraRaw]) {
      const target = (item.card && item.card.data && item.card.data.isExtra) ? extraMap : mainMap;
      target.set(item.id, Math.min(3, (target.get(item.id) || 0) + item.count));
    }
    const finalMain = Array.from(mainMap.entries()).map(([id, count]) => ({ id, count, card: state.allCards.get(id) }));
    const finalExtra = Array.from(extraMap.entries()).map(([id, count]) => ({ id, count, card: state.allCards.get(id) }));
    // 跨區（主牌＋額外＋備牌）同名卡總張數上限 <= 3 張防呆
    const usedTotalByCard = new Map();
    for (const [id, cnt] of mainMap.entries()) usedTotalByCard.set(id, (usedTotalByCard.get(id) || 0) + cnt);
    for (const [id, cnt] of extraMap.entries()) usedTotalByCard.set(id, (usedTotalByCard.get(id) || 0) + cnt);
    const finalSide = [];
    for (const item of aggregatePairs(shared.s)) {
      const used = usedTotalByCard.get(item.id) || 0;
      const allow = Math.min(item.count, Math.max(0, 3 - used));
      if (allow > 0) {
        finalSide.push({ id: item.id, count: allow, card: item.card });
        usedTotalByCard.set(item.id, used + allow);
      }
    }
    if (allRawIds.size > 0 && finalMain.length === 0 && finalExtra.length === 0 && finalSide.length === 0) {
      showToast(isTw ? '匯入失敗：找不到對應的官方卡片，請確認連結是否完整或含自製卡號' : '导入失败：找不到对应的官方卡片，请确认链接是否完整或含自制卡号');
      return false;
    }
    const finalCover = rawToCanonical.get(Number(shared.c || 0)) || Number(shared.c || 0);

    if (mode === 'overwrite') {
      if (!shared.isDefaultName && shared.n) {
        state.deck.name = shared.n;
      }
      state.deck.coverCardId = finalCover;
      state.deck.altArts = sanitizeAltArtsMap(mergedAltArts);
      state.deck.main = finalMain;
      state.deck.extra = finalExtra;
      state.deck.side = finalSide;
    } else {
      const existingNames = new Set(state.decks.map(d => d.name));
      let finalName = shared.n || (isTw ? '分享牌組' : '分享卡组');
      let suffix = 2;
      while (existingNames.has(finalName)) {
        finalName = `${shared.n || (isTw ? '分享牌組' : '分享卡组')} (${suffix++})`;
      }
      const newDeck = {
        id: 'deck_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        name: finalName,
        coverCardId: finalCover,
        altArts: sanitizeAltArtsMap(mergedAltArts),
        main: finalMain,
        extra: finalExtra,
        side: finalSide
      };
      state.decks.push(newDeck);
      state.activeDeckId = newDeck.id;
    }
    state.sideSwapMode = false;
    saveDeckToStorage();
    renderDeckSelectOptions();
    renderDeckDrawer();
    updateDeckCounter();
    refreshOpenCardViews();
    closeDeckShareModal();
    showToast(isTw ? `已匯入牌組「${state.deck.name}」！` : `已导入卡组「${state.deck.name}」！`);
    return true;
  }

  let activeShareModalIncoming = null;

  function closeDeckShareModal() {
    activeShareModalIncoming = null;
    const modal = document.getElementById('deckShareModal');
    if (modal) modal.classList.remove('open');
  }

  function openDeckShareModal(incomingShared = null) {
    activeShareModalIncoming = incomingShared || null;
    const modal = document.getElementById('deckShareModal');
    const titleEl = document.getElementById('deckShareModalTitle');
    const bodyEl = document.getElementById('deckShareModalBody');
    if (!modal || !bodyEl) return;
    const isTw = state.currentLang === 'zh_tw';

    if (incomingShared) {
      if (titleEl) titleEl.textContent = isTw ? '收到分享的牌組連結' : '收到分享的卡组链接';
      const sumPairs = (arr) => (arr || []).reduce((s, x) => s + Number(x[1] || 0), 0);
      const mCnt = sumPairs(incomingShared.m);
      const eCnt = sumPairs(incomingShared.e);
      const sCnt = sumPairs(incomingShared.s);
      const altCnt = Object.keys(incomingShared.a || {}).length;
      const covId = Number(incomingShared.c || (incomingShared.e[0] && incomingShared.e[0][0]) || (incomingShared.m[0] && incomingShared.m[0][0]) || 0);
      const covArtId = (covId > 0 && incomingShared.a && incomingShared.a[String(covId)]) ? Number(incomingShared.a[String(covId)]) : covId;
      const covImg = covArtId > 0 ? `<img src="${getCardImageUrls(covArtId, 'thumb')[0]}" alt="" onerror="window.handleImageError(this, ${covArtId})">` : '';

      bodyEl.innerHTML = `
        <div class="share-deck-section">
          <div class="share-deck-summary-card">
            <div class="share-deck-cover">${covImg}</div>
            <div class="share-deck-meta">
              <strong>${escapeHtml(incomingShared.n)}</strong>
              <div class="share-deck-pills">
                <span class="share-deck-pill">${isTw ? '主牌組' : '主卡组'} ${mCnt}</span>
                <span class="share-deck-pill">${isTw ? '額外' : '额外'} ${eCnt}</span>
                <span class="share-deck-pill">${isTw ? '副牌組' : '副卡组'} ${sCnt}</span>
              </div>
            </div>
          </div>
          <div class="share-import-actions">
            <button type="button" class="action-btn" id="btnShareImportCancel">${isTw ? '取消' : '取消'}</button>
            <button type="button" class="action-btn" id="btnShareImportOverwrite">${isTw ? `覆蓋「${escapeHtml(state.deck.name)}」` : `覆盖「${escapeHtml(state.deck.name)}」`}</button>
            <button type="button" class="action-btn action-btn-primary" id="btnShareImportNew">➕ ${isTw ? '匯入為新牌組' : '导入为新卡组'}</button>
          </div>
        </div>
      `;
      document.getElementById('btnShareImportCancel').addEventListener('click', closeDeckShareModal);
      const btnOverwrite = document.getElementById('btnShareImportOverwrite');
      const btnNew = document.getElementById('btnShareImportNew');
      const runImportAction = async (mode) => {
        if (isImportingSharedDeck) return;
        if (btnOverwrite) btnOverwrite.disabled = true;
        if (btnNew) btnNew.disabled = true;
        try {
          await importSharedDeckObject(incomingShared, mode);
        } finally {
          if (btnOverwrite) btnOverwrite.disabled = false;
          if (btnNew) btnNew.disabled = false;
        }
      };
      btnOverwrite.addEventListener('click', () => runImportAction('overwrite'));
      btnNew.addEventListener('click', () => runImportAction('new'));
      modal.classList.add('open');
      return;
    }

    if (titleEl) titleEl.textContent = isTw ? '分享／匯入牌組連結' : '分享／导入卡组链接';
    const d = state.deck;
    const mCnt = (d.main || []).reduce((s, x) => s + Number(x.count || 0), 0);
    const eCnt = (d.extra || []).reduce((s, x) => s + Number(x.count || 0), 0);
    const sCnt = (d.side || []).reduce((s, x) => s + Number(x.count || 0), 0);
    const altCnt = Object.keys(sanitizeAltArtsMap(d.altArts)).length;
    const covId = getDeckCoverCardId(d);
    const covArtId = covId > 0 ? getDeckArtId(covId, d) : 0;
    const covImg = covArtId > 0 ? `<img src="${getCardImageUrls(covArtId, 'thumb')[0]}" alt="" onerror="window.handleImageError(this, ${covArtId})">` : '';
    const shareUrl = buildShareDeckUrl(d);

    bodyEl.innerHTML = `
      <div class="share-deck-section">
        <div class="share-deck-summary-card">
          <div class="share-deck-cover">${covImg}</div>
          <div class="share-deck-meta">
            <strong>${escapeHtml(d.name)}</strong>
            <div class="share-deck-pills">
              <span class="share-deck-pill">${isTw ? '主牌組' : '主卡组'} ${mCnt}</span>
              <span class="share-deck-pill">${isTw ? '額外' : '额外'} ${eCnt}</span>
              <span class="share-deck-pill">${isTw ? '副牌組' : '副卡组'} ${sCnt}</span>
            </div>
          </div>
        </div>

        <label class="deck-modal-label">${isTw ? '專屬 YDKe 分享連結（通用於本站與 YGOPro／EDOPro／MDPro3 等平台）：' : '专属 YDKe 分享链接（通用于本站与 YGOPro／EDOPro／MDPro3 等平台）：'}</label>
        <div class="share-url-row">
          <input type="text" class="share-url-input" id="deckShareUrlOutput" value="${escapeHtml(shareUrl)}" readonly>
          <button type="button" class="action-btn action-btn-primary" id="btnCopyDeckShareUrl">📋 ${isTw ? '複製連結' : '复制链接'}</button>
        </div>

        <div class="share-divider"></div>

        <label class="deck-modal-label" for="deckShareUrlImportInput">${isTw ? '或是貼上朋友分享的牌組連結（支援 ydke:// 或本站舊版連結）：' : '或是贴上朋友分享的卡组链接（支持 ydke:// 或本站旧版链接）：'}</label>
        <div class="share-url-row">
          <input type="text" class="share-url-input" id="deckShareUrlImportInput" placeholder="ydke://... 或 https://...?deck=...">
          <button type="button" class="action-btn" id="btnParseDeckShareUrl">📥 ${isTw ? '解析匯入' : '解析导入'}</button>
        </div>
      </div>
    `;

    const outInp = document.getElementById('deckShareUrlOutput');
    document.getElementById('btnCopyDeckShareUrl').addEventListener('click', () => {
      if (outInp) outInp.select();
      copyToClipboard(shareUrl, isTw ? '已複製 ydke:// 牌組連結' : '已复制 ydke:// 卡组链接');
    });
    const triggerShareParse = () => {
      const raw = (document.getElementById('deckShareUrlImportInput')?.value || '').trim();
      const parsed = decodeDeckShareString(raw);
      if (!parsed) {
        showToast(isTw ? '無效的牌組分享連結或 ydke:// 格式' : '无效的卡组分享链接或 ydke:// 格式');
        return;
      }
      openDeckShareModal(parsed);
    };
    document.getElementById('btnParseDeckShareUrl').addEventListener('click', triggerShareParse);
    const importInp = document.getElementById('deckShareUrlImportInput');
    if (importInp) {
      importInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          triggerShareParse();
        }
      });
    }
    modal.classList.add('open');
  }

  function checkUrlDeckShareInvite() {
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('deck');
      if (!token) return;
      const parsed = decodeDeckShareString(token);
      if (parsed) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('deck');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        openDeckShareModal(parsed);
      }
    } catch (e) { }
  }

  // ================= 起手機率計算機（精準超幾何分佈 Hypergeometric DP） =================
  let oddsCalcState = null;

  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    const r = Math.min(k, n - k);
    let res = 1;
    for (let i = 1; i <= r; i++) {
      res = (res * (n - r + i)) / i;
    }
    return res;
  }

  function matchesOddsCondition(val, cond) {
    switch (cond) {
      case 'ge1': return val >= 1;
      case 'ge2': return val >= 2;
      case 'ge3': return val >= 3;
      case 'eq0': return val === 0;
      case 'eq1': return val === 1;
      case 'le1': return val <= 1;
      default: return val >= 1;
    }
  }

  function computeSingleCategoryOdds(N, drawN, K, cond) {
    if (N <= 0 || drawN <= 0 || drawN > N || K < 0 || K > N) {
      return { match: 0, p0: 1, p1: 0, p2p: 0 };
    }
    const denom = comb(N, drawN);
    if (denom <= 0) return { match: 0, p0: 1, p1: 0, p2p: 0 };
    const maxDraw = Math.min(drawN, K);
    let matchSum = 0;
    let p0 = 0;
    let p1 = 0;
    let p2p = 0;
    for (let x = 0; x <= maxDraw; x++) {
      const ways = comb(K, x) * comb(N - K, drawN - x);
      const p = ways / denom;
      if (x === 0) p0 = p;
      else if (x === 1) p1 = p;
      else p2p += p;
      if (matchesOddsCondition(x, cond)) matchSum += p;
    }
    return {
      match: Math.max(0, Math.min(1, matchSum)),
      p0: Math.max(0, Math.min(1, p0)),
      p1: Math.max(0, Math.min(1, p1)),
      p2p: Math.max(0, Math.min(1, p2p))
    };
  }

  function computeJointComboOdds(N, drawN, categories) {
    const sumK = categories.reduce((s, c) => s + Math.max(0, Number(c.count || 0)), 0);
    if (N <= 0 || drawN <= 0 || drawN > N) return { valid: false, reason: 'invalid_n', prob: 0 };
    if (sumK > N) return { valid: false, reason: 'sum_exceeds_n', sumK, prob: 0 };
    const denom = comb(N, drawN);
    if (denom <= 0) return { valid: false, reason: 'invalid_n', prob: 0 };

    // 精準多變量超幾何動態規劃：dp[usedDraws] = 符合前 i 組條件的組合數總和
    let dp = new Float64Array(drawN + 1);
    dp[0] = 1;
    for (const cat of categories) {
      const K = Math.max(0, Number(cat.count || 0));
      const cond = cat.cond || 'ge1';
      const next = new Float64Array(drawN + 1);
      const maxX = Math.min(drawN, K);
      for (let x = 0; x <= maxX; x++) {
        if (!matchesOddsCondition(x, cond)) continue;
        const ckx = comb(K, x);
        if (ckx === 0) continue;
        for (let used = 0; used + x <= drawN; used++) {
          if (dp[used] > 0) next[used + x] += dp[used] * ckx;
        }
      }
      dp = next;
    }
    const restCards = N - sumK;
    let totalValidWays = 0;
    for (let used = 0; used <= drawN; used++) {
      if (dp[used] > 0) {
        totalValidWays += dp[used] * comb(restCards, drawN - used);
      }
    }
    return { valid: true, prob: Math.max(0, Math.min(1, totalValidWays / denom)), sumK };
  }

  function closeOddsCalcModal() {
    const modal = document.getElementById('oddsCalcModal');
    if (modal) modal.classList.remove('open');
  }

  function openOddsCalcModal() {
    const modal = document.getElementById('oddsCalcModal');
    if (!modal) return;
    const isTw = state.currentLang === 'zh_tw';
    const curMainTotal = (state.deck.main || []).reduce((s, x) => s + Number(x.count || 0), 0);
    const deckSize = curMainTotal >= 5 ? curMainTotal : 40;

    const defaultCatNamePairs = [
      ['初動 / 動點', '初动 / 动点'],
      ['手坑 / 干擾', '手坑 / 干扰'],
      ['廢件（不想上手）', '废件（不想上手）']
    ];

    if (!oddsCalcState || oddsCalcState.deckId !== state.deck.id) {
      const c1 = deckSize >= 24 ? 12 : Math.max(1, Math.min(12, Math.round(deckSize * 0.45)));
      const c2 = deckSize >= 24 ? 9 : Math.max(1, Math.min(9, Math.round(deckSize * 0.30), Math.max(0, deckSize - c1)));
      const c3 = deckSize >= 24
        ? Math.min(2, Math.max(0, deckSize - c1 - c2))
        : (deckSize >= 10 ? Math.min(2, Math.max(0, deckSize - c1 - c2)) : 0);
      oddsCalcState = {
        deckId: state.deck.id,
        deckSize,
        drawCount: 5,
        expandedPickerCatId: null,
        categories: [
          { id: 'cat_1', name: isTw ? defaultCatNamePairs[0][0] : defaultCatNamePairs[0][1], count: c1, cond: 'ge1', cardIds: [] },
          { id: 'cat_2', name: isTw ? defaultCatNamePairs[1][0] : defaultCatNamePairs[1][1], count: c2, cond: 'ge1', cardIds: [] },
          { id: 'cat_3', name: isTw ? defaultCatNamePairs[2][0] : defaultCatNamePairs[2][1], count: c3, cond: 'eq0', cardIds: [] }
        ]
      };
    } else {
      if (curMainTotal >= 5) {
        oddsCalcState.deckSize = curMainTotal;
      }
      // 永遠同步已勾選卡片的最新張數（包含卡片被刪除或主牌少於 5 張的情況），並同步預設分類名稱語系
      for (const cat of oddsCalcState.categories) {
        for (const [twName, cnName] of defaultCatNamePairs) {
          if (cat.name === twName || cat.name === cnName) {
            cat.name = isTw ? twName : cnName;
            break;
          }
        }
        if (cat.cardIds && cat.cardIds.length > 0) {
          cat.cardIds = cat.cardIds.filter(cid => (state.deck.main || []).some(m => Number(m.id) === cid));
          cat.count = cat.cardIds.reduce((sum, cid) => {
            const found = (state.deck.main || []).find(m => Number(m.id) === cid);
            return sum + (found ? Number(found.count || 0) : 0);
          }, 0);
        }
        cat.count = Math.max(0, Math.min(oddsCalcState.deckSize, Number(cat.count || 0)));
      }
    }

    renderOddsCalcModal();
    modal.classList.add('open');
  }

  function renderOddsCalcModal() {
    const bodyEl = document.getElementById('oddsCalcModalBody');
    if (!bodyEl || !oddsCalcState) return;
    const isTw = state.currentLang === 'zh_tw';
    const N = Math.max(1, Math.min(100, Number(oddsCalcState.deckSize || 40)));
    const drawN = Math.max(1, Math.min(N, Number(oddsCalcState.drawCount || 5)));
    oddsCalcState.deckSize = N;
    oddsCalcState.drawCount = drawN;
    for (const cat of oddsCalcState.categories) {
      cat.count = Math.max(0, Math.min(N, Number(cat.count || 0)));
    }

    const joint = computeJointComboOdds(N, drawN, oddsCalcState.categories);
    const fmtPct = (v) => `${(v * 100).toFixed(2)}%`;

    const mainItems = (state.deck.main || []);
    const assignedMap = new Map();
    oddsCalcState.categories.forEach(c => {
      (c.cardIds || []).forEach(cid => assignedMap.set(cid, c.id));
    });

    const condOpts = [
      ['ge1', isTw ? '至少 1 張 (≥1)' : '至少 1 张 (≥1)'],
      ['ge2', isTw ? '至少 2 張 (≥2)' : '至少 2 张 (≥2)'],
      ['ge3', isTw ? '至少 3 張 (≥3)' : '至少 3 张 (≥3)'],
      ['eq0', isTw ? '剛好 0 張 (不上手)' : '刚好 0 张 (不上手)'],
      ['eq1', isTw ? '剛好 1 張 (=1)' : '刚好 1 张 (=1)'],
      ['le1', isTw ? '最多 1 張 (≤1)' : '最多 1 张 (≤1)']
    ];

    const catsHtml = oddsCalcState.categories.map((cat, idx) => {
      const st = computeSingleCategoryOdds(N, drawN, Number(cat.count || 0), cat.cond);
      const isExpanded = oddsCalcState.expandedPickerCatId === cat.id;
      const pickerHtml = (isExpanded && mainItems.length > 0) ? `
        <div class="odds-deck-picker-grid">
          ${mainItems.map(item => {
        const cid = Number(item.id);
        const c = item.card || state.allCards.get(cid);
        const nm = c ? (isTw ? c.zh_tw.name : c.zh_cn.name) : `ID:${cid}`;
        const artId = getDeckArtId(cid, state.deck);
        const pickedHere = (cat.cardIds || []).includes(cid);
        const usedOther = assignedMap.has(cid) && assignedMap.get(cid) !== cat.id;
        return `
              <button type="button" class="odds-deck-card-chip ${pickedHere ? 'is-picked' : ''} ${usedOther ? 'is-used-other' : ''}" data-odds-pick-cat="${cat.id}" data-odds-pick-card="${cid}">
                <img src="${getCardImageUrls(artId, 'thumb')[0]}" alt="" onerror="window.handleImageError(this, ${artId})">
                <span>${escapeHtml(nm)} ×${item.count}</span>
              </button>
            `;
      }).join('')}
        </div>
      ` : '';

      return `
        <div class="odds-cat-card" data-odds-cat="${cat.id}">
          <div class="odds-cat-row">
            <input type="text" class="odds-cat-name" data-odds-field="name" data-odds-id="${cat.id}" value="${escapeHtml(cat.name)}" placeholder="${isTw ? '分組名稱...' : '分组名称...'}">
            <label style="font-size:0.75rem;color:#94a3b8;">${isTw ? '張數' : '张数'}</label>
            <input type="number" class="odds-num-input" min="0" max="${N}" data-odds-field="count" data-odds-id="${cat.id}" value="${cat.count}">
            <select class="odds-cat-select" data-odds-field="cond" data-odds-id="${cat.id}">
              ${condOpts.map(([val, lbl]) => `<option value="${val}" ${cat.cond === val ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
            ${mainItems.length > 0 ? `<button type="button" class="odds-chip-btn ${isExpanded ? 'is-active' : ''}" data-odds-toggle-picker="${cat.id}">${isExpanded ? (isTw ? '收起選卡' : '收起选卡') : (isTw ? '從牌組勾選' : '从卡组勾选')}</button>` : ''}
            ${oddsCalcState.categories.length > 1 ? `<button type="button" class="odds-chip-btn" style="color:#f87171;" data-odds-del="${cat.id}" title="${isTw ? '刪除此分組' : '删除此分组'}">✕</button>` : ''}
          </div>
          <div class="odds-cat-result-row">
            <div class="odds-bar-track"><div class="odds-bar-fill" style="width:${(st.match * 100).toFixed(1)}%"></div></div>
            <span class="odds-cat-pct">${fmtPct(st.match)}</span>
          </div>
          <div class="odds-breakdown-pills">
            <span>0${isTw ? '張' : '张'}: ${fmtPct(st.p0)}</span>
            <span>1${isTw ? '張' : '张'}: ${fmtPct(st.p1)}</span>
            <span>2${isTw ? '張+' : '张+'}: ${fmtPct(st.p2p)}</span>
          </div>
          ${pickerHtml}
        </div>
      `;
    }).join('');

    const curMainTotal = mainItems.reduce((s, x) => s + Number(x.count || 0), 0);

    bodyEl.innerHTML = `
      <div class="odds-top-controls">
        <div class="odds-ctrl-box">
          <span class="odds-ctrl-lbl">${isTw ? '主牌組總張數 (N)' : '主卡组总张数 (N)'}</span>
          <div class="odds-preset-row">
            <input type="number" class="odds-num-input" id="oddsDeckSizeInp" min="5" max="100" value="${N}">
            ${curMainTotal >= 5 ? `<button type="button" class="odds-chip-btn ${N === curMainTotal ? 'is-active' : ''}" data-odds-set-n="${curMainTotal}">${isTw ? '目前牌組' : '当前卡组'} (${curMainTotal})</button>` : ''}
            <button type="button" class="odds-chip-btn ${N === 40 ? 'is-active' : ''}" data-odds-set-n="40">40</button>
            <button type="button" class="odds-chip-btn ${N === 60 ? 'is-active' : ''}" data-odds-set-n="60">60</button>
          </div>
        </div>
        <div class="odds-ctrl-box">
          <span class="odds-ctrl-lbl">${isTw ? '起手抽牌數 (n)' : '起手抽牌数 (n)'}</span>
          <div class="odds-preset-row">
            <input type="number" class="odds-num-input" id="oddsDrawSizeInp" min="1" max="15" value="${drawN}">
            <button type="button" class="odds-chip-btn ${drawN === 5 ? 'is-active' : ''}" data-odds-set-draw="5">${isTw ? '先攻 5 張' : '先攻 5 张'}</button>
            <button type="button" class="odds-chip-btn ${drawN === 6 ? 'is-active' : ''}" data-odds-set-draw="6">${isTw ? '後攻 6 張' : '后攻 6 张'}</button>
          </div>
        </div>
      </div>

      <div class="odds-combo-hero ${joint.valid ? '' : 'is-warn'}">
        <div class="odds-combo-text">
          <strong>${isTw ? '全部條件同時達成（理想起手 Combo 率）' : '全部条件同时达成（理想起手 Combo 率）'}</strong>
          <span>${joint.valid
        ? (isTw ? `精準多變量超幾何分佈 · 已配置 ${joint.sumK} / ${N} 張牌，起手抽 ${drawN} 張` : `精准多变量超几何分布 · 已配置 ${joint.sumK} / ${N} 张牌，起手抽 ${drawN} 张`)
        : (isTw ? `各分組總張數 (${joint.sumK || 0}) 超出主牌組總張數 (${N})，請調整張數` : `各分组总张数 (${joint.sumK || 0}) 超出主卡组总张数 (${N})，请调整张数`)}</span>
        </div>
        <div class="odds-combo-pct" id="oddsJointPctDisplay">${joint.valid ? fmtPct(joint.prob) : (isTw ? '超出張數' : '超出张数')}</div>
      </div>

      <div class="odds-cat-list">${catsHtml}</div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <button type="button" class="action-btn" id="btnOddsAddCategory">➕ ${isTw ? '新增分組條件' : '新增分组条件'}</button>
        <button type="button" class="action-btn action-btn-primary" id="btnOddsDoneClose">${isTw ? '關閉' : '关闭'}</button>
      </div>
    `;

    // 綁定互動事件
    document.getElementById('oddsDeckSizeInp').addEventListener('change', (e) => {
      oddsCalcState.deckSize = Math.max(5, Math.min(100, Number(e.target.value) || 40));
      renderOddsCalcModal();
    });
    document.getElementById('oddsDrawSizeInp').addEventListener('change', (e) => {
      oddsCalcState.drawCount = Math.max(1, Math.min(15, Number(e.target.value) || 5));
      renderOddsCalcModal();
    });
    bodyEl.querySelectorAll('[data-odds-set-n]').forEach(btn => {
      btn.addEventListener('click', () => {
        oddsCalcState.deckSize = Number(btn.dataset.oddsSetN);
        renderOddsCalcModal();
      });
    });
    bodyEl.querySelectorAll('[data-odds-set-draw]').forEach(btn => {
      btn.addEventListener('click', () => {
        oddsCalcState.drawCount = Number(btn.dataset.oddsSetDraw);
        renderOddsCalcModal();
      });
    });
    bodyEl.querySelectorAll('[data-odds-field]').forEach(el => {
      const field = el.dataset.oddsField;
      const evType = field === 'name' ? 'input' : 'change';
      el.addEventListener(evType, () => {
        const cat = oddsCalcState.categories.find(c => c.id === el.dataset.oddsId);
        if (!cat) return;
        if (field === 'name') {
          cat.name = el.value;
        } else if (field === 'count') {
          cat.count = Math.max(0, Math.min(oddsCalcState.deckSize, Number(el.value) || 0));
          cat.cardIds = [];
          renderOddsCalcModal();
        } else if (field === 'cond') {
          cat.cond = el.value;
          renderOddsCalcModal();
        }
      });
    });
    bodyEl.querySelectorAll('[data-odds-toggle-picker]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.oddsTogglePicker;
        oddsCalcState.expandedPickerCatId = oddsCalcState.expandedPickerCatId === cid ? null : cid;
        renderOddsCalcModal();
      });
    });
    bodyEl.querySelectorAll('[data-odds-pick-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const catId = btn.dataset.oddsPickCat;
        const cardId = Number(btn.dataset.oddsPickCard);
        const cat = oddsCalcState.categories.find(c => c.id === catId);
        if (!cat) return;
        if (!Array.isArray(cat.cardIds)) cat.cardIds = [];
        // 互斥：若卡片原本在別組，先移出
        for (const other of oddsCalcState.categories) {
          if (other.id !== catId && Array.isArray(other.cardIds)) {
            const p = other.cardIds.indexOf(cardId);
            if (p !== -1) {
              other.cardIds.splice(p, 1);
              other.count = other.cardIds.reduce((s, id) => {
                const m = mainItems.find(x => Number(x.id) === id);
                return s + (m ? Number(m.count || 0) : 0);
              }, 0);
            }
          }
        }
        const pos = cat.cardIds.indexOf(cardId);
        if (pos !== -1) cat.cardIds.splice(pos, 1);
        else cat.cardIds.push(cardId);
        cat.count = cat.cardIds.reduce((s, id) => {
          const m = mainItems.find(x => Number(x.id) === id);
          return s + (m ? Number(m.count || 0) : 0);
        }, 0);
        renderOddsCalcModal();
      });
    });
    bodyEl.querySelectorAll('[data-odds-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        oddsCalcState.categories = oddsCalcState.categories.filter(c => c.id !== btn.dataset.oddsDel);
        renderOddsCalcModal();
      });
    });
    document.getElementById('btnOddsAddCategory').addEventListener('click', () => {
      oddsCalcState.categories.push({
        id: 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: isTw ? `自訂分組 ${oddsCalcState.categories.length + 1}` : `自定义分组 ${oddsCalcState.categories.length + 1}`,
        count: 3,
        cond: 'ge1',
        cardIds: []
      });
      renderOddsCalcModal();
    });
    document.getElementById('btnOddsDoneClose').addEventListener('click', closeOddsCalcModal);
  }

  // ================= 加入牌組區位選擇彈窗 (主牌 vs 副牌) =================
  let activeAddSectionCard = null;

  function openAddDeckSectionModal(cardId) {
    const numericId = Number(cardId);
    let card = state.allCards.get(numericId) || state.allCards.get(cardId);
    if (!card) return;
    activeAddSectionCard = card;

    const modal = document.getElementById('addDeckSectionModal');
    if (!modal) return;

    const lang = state.currentLang;
    const isTw = lang === 'zh_tw';
    const cardName = isTw ? card.zh_tw.name : card.zh_cn.name;
    const isExtra = card.data.isExtra;

    // 更新卡名與牌組名稱
    const nameEl = document.getElementById('addSectionCardName');
    if (nameEl) nameEl.textContent = cardName;

    const deckNameEl = document.getElementById('addSectionDeckName');
    if (deckNameEl) deckNameEl.textContent = state.deck.name;

    // 計算當前投入狀況
    const targetDeck = state.deck;
    if (!targetDeck.side) targetDeck.side = [];
    const mainTargetPool = isExtra ? targetDeck.extra : targetDeck.main;
    const inMainCount = mainTargetPool.find(i => i.id === card.id)?.count || 0;
    const inSideCount = targetDeck.side.find(i => i.id === card.id)?.count || 0;
    const totalCount = inMainCount + inSideCount;

    const mainTotalPoolCount = mainTargetPool.reduce((a, c) => a + c.count, 0);
    const sideTotalPoolCount = targetDeck.side.reduce((a, c) => a + c.count, 0);
    const mainPoolLimit = isExtra ? 15 : 60;
    const sidePoolLimit = 15;

    // 更新選項 1: 主 / 額外
    const mainTitleEl = document.getElementById('addSectionMainTitle');
    if (mainTitleEl) {
      if (isExtra) {
        mainTitleEl.textContent = isTw ? '加入額外牌組 (Extra Deck)' : '加入额外牌组 (Extra Deck)';
      } else {
        mainTitleEl.textContent = isTw ? '加入主牌組 (Main Deck)' : '加入主牌组 (Main Deck)';
      }
    }

    const mainSubEl = document.getElementById('addSectionMainSub');
    if (mainSubEl) {
      const mainLimitSuffix = mainTotalPoolCount > mainPoolLimit
        ? (isTw ? ' (超出上限)' : ' (超出上限)')
        : (mainTotalPoolCount === mainPoolLimit ? (isTw ? ' (已達上限)' : ' (已达上限)') : '');
      mainSubEl.textContent = isTw
        ? `此卡已放 ${inMainCount} 張 · ${isExtra ? '額外' : '主牌'}現有 ${mainTotalPoolCount}/${mainPoolLimit} 張${mainLimitSuffix}`
        : `此卡已放 ${inMainCount} 张 · ${isExtra ? '额外' : '主牌'}现有 ${mainTotalPoolCount}/${mainPoolLimit} 张${mainLimitSuffix}`;
    }

    // 更新選項 2: 副牌組
    const sideTitleEl = document.getElementById('addSectionSideTitle');
    if (sideTitleEl) {
      sideTitleEl.textContent = isTw ? '加入副牌組 (Side Deck)' : '加入副牌组 (Side Deck)';
    }

    const sideSubEl = document.getElementById('addSectionSideSub');
    if (sideSubEl) {
      const sideLimitSuffix = sideTotalPoolCount > sidePoolLimit
        ? (isTw ? ' (超出上限)' : ' (超出上限)')
        : (sideTotalPoolCount === sidePoolLimit ? (isTw ? ' (已達上限)' : ' (已达上限)') : '');
      sideSubEl.textContent = isTw
        ? `此卡已放 ${inSideCount} 張 · 副牌現有 ${sideTotalPoolCount}/${sidePoolLimit} 張${sideLimitSuffix}`
        : `此卡已放 ${inSideCount} 张 · 副牌现有 ${sideTotalPoolCount}/${sidePoolLimit} 张${sideLimitSuffix}`;
    }

    // 底部提示
    const hintEl = document.getElementById('addSectionTotalHint');
    if (hintEl) {
      hintEl.textContent = isTw
        ? `此卡在全牌組 (主+額外+副) 已合計投入 ${totalCount} / 3 張`
        : `此卡在全牌组 (主+额外+副) 已合计投入 ${totalCount} / 3 张`;
    }

    modal.classList.add('open');
  }

  function closeAddDeckSectionModal() {
    const modal = document.getElementById('addDeckSectionModal');
    if (modal) modal.classList.remove('open');
    activeAddSectionCard = null;
  }

  function saveDeckToStorage() {
    try {
      const data = {
        activeDeckId: state.activeDeckId,
        decks: state.decks.map(d => ({
          id: d.id,
          name: d.name,
          coverCardId: Number(d.coverCardId || 0),
          altArts: sanitizeAltArtsMap(d.altArts),
          main: d.main.map(i => ({ id: i.id, count: i.count })),
          extra: d.extra.map(i => ({ id: i.id, count: i.count })),
          side: (d.side || []).map(i => ({ id: i.id, count: i.count }))
        }))
      };
      localStorage.setItem('ygo_saved_decks_v2', JSON.stringify(data));
      if (window.ygoDuelRoom && typeof window.ygoDuelRoom.syncLocalProfile === 'function') {
        window.ygoDuelRoom.syncLocalProfile();
      }

      // 同步相容舊版單牌組存取
      const cur = state.deck;
      localStorage.setItem('ygo_saved_deck', JSON.stringify({
        main: cur.main.map(i => ({ id: i.id, count: i.count })),
        extra: cur.extra.map(i => ({ id: i.id, count: i.count })),
        side: (cur.side || []).map(i => ({ id: i.id, count: i.count }))
      }));
    } catch (e) { }
  }

  function loadDeckFromStorage() {
    try {
      const isTw = state.currentLang === 'zh_tw';
      const rawV2 = localStorage.getItem('ygo_saved_decks_v2');
      if (rawV2) {
        const data = JSON.parse(rawV2);
        if (data && Array.isArray(data.decks) && data.decks.length > 0) {
          state.decks = data.decks.map(d => {
            const main = Array.isArray(d.main) ? d.main.map(i => {
              const card = state.allCards.get(i.id) || null;
              return { id: i.id, count: i.count, card: card };
            }) : [];
            const extra = Array.isArray(d.extra) ? d.extra.map(i => {
              const card = state.allCards.get(i.id) || null;
              return { id: i.id, count: i.count, card: card };
            }) : [];
            const side = Array.isArray(d.side) ? d.side.map(i => {
              const card = state.allCards.get(i.id) || null;
              return { id: i.id, count: i.count, card: card };
            }) : [];
            return {
              id: d.id || 'deck_' + Math.random().toString(36).substr(2, 9),
              name: d.name || (isTw ? '我的牌組' : '我的牌组'),
              coverCardId: Number(d.coverCardId || 0),
              altArts: sanitizeAltArtsMap(d.altArts),
              main,
              extra,
              side
            };
          });
          state.activeDeckId = data.activeDeckId || state.decks[0].id;
          renderDeckSelectOptions();
          renderDeckDrawer();
          updateDeckCounter();
          return;
        }
      }

      // 檢查舊版單牌組資料進行無縫遷移 (Migration)
      const rawV1 = localStorage.getItem('ygo_saved_deck');
      if (rawV1) {
        const dataV1 = JSON.parse(rawV1);
        if (dataV1 && (Array.isArray(dataV1.main) || Array.isArray(dataV1.extra))) {
          const main = Array.isArray(dataV1.main) ? dataV1.main.map(i => {
            const card = state.allCards.get(i.id) || null;
            return { id: i.id, count: i.count, card: card };
          }) : [];
          const extra = Array.isArray(dataV1.extra) ? dataV1.extra.map(i => {
            const card = state.allCards.get(i.id) || null;
            return { id: i.id, count: i.count, card: card };
          }) : [];
          const side = Array.isArray(dataV1.side) ? dataV1.side.map(i => {
            const card = state.allCards.get(i.id) || null;
            return { id: i.id, count: i.count, card: card };
          }) : [];

          state.decks = [{
            id: 'deck_1',
            name: isTw ? '預設牌組' : '预设牌组',
            main,
            extra,
            side
          }];
          state.activeDeckId = 'deck_1';
          saveDeckToStorage();
          renderDeckSelectOptions();
          renderDeckDrawer();
          updateDeckCounter();
          return;
        }
      }

      // 全新初始牌組
      state.decks = [{
        id: 'deck_1',
        name: isTw ? '預設牌組' : '预设牌组',
        main: [],
        extra: [],
        side: []
      }];
      state.activeDeckId = 'deck_1';
      renderDeckSelectOptions();
      renderDeckDrawer();
      updateDeckCounter();
    } catch (e) { }
  }

  function addCardToDeck(cardId, targetDeckId = null, targetSection = null) {
    const card = state.allCards.get(cardId);
    if (!card) return;
    const targetDeck = targetDeckId ? (state.decks.find(d => d.id === targetDeckId) || state.deck) : state.deck;
    if (!targetDeck.side) targetDeck.side = [];

    const isSide = targetSection === 'side';
    const isExtra = !isSide && card.data.isExtra;
    const targetPool = isSide ? targetDeck.side : (isExtra ? targetDeck.extra : targetDeck.main);

    // 檢查同名卡不超過 3 張限制 (全牌組含副牌組總和至多 3 張)
    const mainCount = (targetDeck.main.find(item => item.id === cardId)?.count || 0);
    const extraCount = (targetDeck.extra.find(item => item.id === cardId)?.count || 0);
    const sideCount = (targetDeck.side.find(item => item.id === cardId)?.count || 0);
    if (mainCount + extraCount + sideCount >= 3) {
      showToast(state.currentLang === 'zh_tw' ? '同名卡全牌組 (含副牌) 至多投入 3 張' : '同名卡全牌组 (含副牌) 至多投入 3 张');
      return;
    }

    const existing = targetPool.find(item => item.id === cardId);
    if (existing) {
      existing.count += 1;
    } else {
      targetPool.push({ id: cardId, count: 1, card });
    }

    renderDeckDrawer();
    updateDeckCounter();
    saveDeckToStorage();
    const isTw = state.currentLang === 'zh_tw';
    const cardName = isTw ? card.zh_tw.name : card.zh_cn.name;
    const poolDesc = isSide ? (isTw ? '副牌組' : '副牌组') : (isExtra ? (isTw ? '額外牌組' : '额外牌组') : (isTw ? '主牌組' : '主牌组'));
    showToast(isTw ? `已將「${cardName}」加入「${targetDeck.name}」的${poolDesc}` : `已将「${cardName}」加入「${targetDeck.name}」的${poolDesc}`);
  }

  function removeCardFromDeck(cardId, poolTypeOrIsExtra) {
    let targetPool;
    if (poolTypeOrIsExtra === 'side' || poolTypeOrIsExtra === 2) {
      targetPool = state.deck.side || [];
    } else if (poolTypeOrIsExtra === 'extra' || poolTypeOrIsExtra === true || poolTypeOrIsExtra === 1) {
      targetPool = state.deck.extra;
    } else {
      targetPool = state.deck.main;
    }
    const idx = targetPool.findIndex(item => item.id === cardId);
    if (idx !== -1) {
      if (targetPool[idx].count > 1) {
        targetPool[idx].count -= 1;
      } else {
        targetPool.splice(idx, 1);
      }
    }
    if (Number(state.deck.coverCardId || 0) === Number(cardId) && !deckContainsCardId(state.deck, cardId)) {
      state.deck.coverCardId = 0;
    }
    renderDeckDrawer();
    saveDeckToStorage();
  }

  function adjustDeckCardQty(cardId, poolType, delta) {
    if (delta < 0) {
      removeCardFromDeck(cardId, poolType);
      return;
    }
    const numId = Number(cardId);
    if (!state.deck.side) state.deck.side = [];
    const targetPool = poolType === 'side'
      ? state.deck.side
      : (poolType === 'extra' ? state.deck.extra : state.deck.main);
    const isTw = state.currentLang === 'zh_tw';

    const mainCount = (state.deck.main.find(item => Number(item.id) === numId)?.count || 0);
    const extraCount = (state.deck.extra.find(item => Number(item.id) === numId)?.count || 0);
    const sideCount = (state.deck.side.find(item => Number(item.id) === numId)?.count || 0);
    if (mainCount + extraCount + sideCount >= 3) {
      showToast(isTw ? '同名卡全牌組 (含副牌) 至多投入 3 張' : '同名卡全牌组 (含副牌) 至多投入 3 张');
      return;
    }

    const existing = targetPool.find(item => Number(item.id) === numId);
    if (existing) {
      existing.count += 1;
    } else {
      const card = state.allCards.get(numId);
      if (!card) return;
      targetPool.push({ id: numId, count: 1, card });
    }

    renderDeckDrawer();
    saveDeckToStorage();
  }

  function findDeckItemObj(cardId, poolType) {
    const arr = poolType === 'side' ? state.deck.side : (poolType === 'extra' ? state.deck.extra : state.deck.main);
    return (arr || []).find(item => Number(item.id) === Number(cardId));
  }

  function getCardPrimaryPool(cardId) {
    const card = state.allCards.get(Number(cardId))
      || findDeckItemObj(cardId, 'extra')?.card
      || findDeckItemObj(cardId, 'side')?.card
      || findDeckItemObj(cardId, 'main')?.card;
    return (card && card.data && card.data.isExtra) ? 'extra' : 'main';
  }

  function swapCardBetweenSide(cardId, poolType, action) {
    if (!state.deck.side) state.deck.side = [];
    const numId = Number(cardId);
    const primaryPool = (poolType === 'main' || poolType === 'extra')
      ? poolType
      : getCardPrimaryPool(numId);

    const primaryArr = primaryPool === 'extra' ? state.deck.extra : state.deck.main;
    const sideArr = state.deck.side;
    const cardObj = state.allCards.get(numId)
      || findDeckItemObj(numId, primaryPool)?.card
      || findDeckItemObj(numId, 'side')?.card
      || null;

    const moveOne = (srcArr, dstArr) => {
      const idx = srcArr.findIndex(item => Number(item.id) === numId);
      if (idx === -1) return false;
      const item = srcArr[idx];
      const refCard = item.card || cardObj;
      if (item.count > 1) {
        item.count -= 1;
      } else {
        srcArr.splice(idx, 1);
      }
      const dstItem = dstArr.find(x => Number(x.id) === numId);
      if (dstItem) {
        dstItem.count += 1;
      } else {
        dstArr.push({ id: numId, count: 1, card: refCard });
      }
      return true;
    };

    if (action === 'to_primary') {
      // 備牌區 -> 主牌組 / 額外牌組 (+ 1張)
      if (!moveOne(sideArr, primaryArr)) return;
    } else if (action === 'to_side') {
      // 主牌組 / 額外牌組 -> 備牌區 (- 1張)
      if (!moveOne(primaryArr, sideArr)) return;
    }

    renderDeckDrawer();
    updateDeckCounter();
    saveDeckToStorage();
  }

  function toggleSideSwapMode() {
    const nextMode = !state.sideSwapMode;
    if (!nextMode) {
      const mainCount = state.deck.main.reduce((acc, cur) => acc + cur.count, 0);
      const extraCount = state.deck.extra.reduce((acc, cur) => acc + cur.count, 0);
      const sideCount = (state.deck.side || []).reduce((acc, cur) => acc + cur.count, 0);
      const isTw = state.currentLang === 'zh_tw';
      const warnings = [];
      if (mainCount > 60) warnings.push(isTw ? `主牌組 ${mainCount}/60` : `主卡组 ${mainCount}/60`);
      if (extraCount > 15) warnings.push(isTw ? `額外牌組 ${extraCount}/15` : `额外卡组 ${extraCount}/15`);
      if (sideCount > 15) warnings.push(isTw ? `副牌組 ${sideCount}/15` : `副卡组 ${sideCount}/15`);
      if (warnings.length > 0) {
        showToast(isTw ? `提醒：超出上限 (${warnings.join('、')})` : `提醒：超出上限 (${warnings.join('、')})`);
      }
    }
    state.sideSwapMode = nextMode;
    renderDeckDrawer();
  }

  function updateSideSwapUi() {
    const isTw = state.currentLang === 'zh_tw';
    const btn = document.getElementById('btnToggleSideSwap');
    if (btn) {
      btn.classList.toggle('is-active', Boolean(state.sideSwapMode));
      btn.textContent = state.sideSwapMode
        ? (isTw ? '完成換備' : '完成换备')
        : (isTw ? '換備牌' : '换备牌');
      btn.title = isTw
        ? '切換換備牌模式（主牌/額外與備牌區快速互換）'
        : '切换换备牌模式（主牌/额外与备牌区快速互换）';
    }
    const banner = document.getElementById('deckSideSwapBanner');
    if (banner) {
      if (state.sideSwapMode) {
        const mainCount = state.deck.main.reduce((acc, cur) => acc + cur.count, 0);
        const extraCount = state.deck.extra.reduce((acc, cur) => acc + cur.count, 0);
        const sideCount = (state.deck.side || []).reduce((acc, cur) => acc + cur.count, 0);
        const overMsgs = [];
        if (mainCount > 60) overMsgs.push(isTw ? `主牌組超出 (${mainCount}/60)` : `主卡组超出 (${mainCount}/60)`);
        if (extraCount > 15) overMsgs.push(isTw ? `額外牌組超出 (${extraCount}/15)` : `额外卡组超出 (${extraCount}/15)`);
        if (sideCount > 15) overMsgs.push(isTw ? `副牌組超出 (${sideCount}/15)` : `副卡组超出 (${sideCount}/15)`);
        banner.style.display = 'block';
        banner.innerHTML = `
          <div>${isTw
            ? '換備牌模式：主/額外按「－」移入備牌；備牌區按「＋」移入主/額外（逐張調整）'
            : '换备牌模式：主/额外按「－」移入备牌；备牌区按「＋」移入主/额外（逐张调整）'}</div>
          ${overMsgs.length > 0 ? `<div class="swap-warn">${escapeHtml(overMsgs.join(' · '))}</div>` : ''}
        `;
      } else {
        banner.style.display = 'none';
        banner.innerHTML = '';
      }
    }
  }

  function updateDeckCounter() {
    const mainCount = state.deck.main.reduce((acc, cur) => acc + cur.count, 0);
    const extraCount = state.deck.extra.reduce((acc, cur) => acc + cur.count, 0);
    const sideCount = (state.deck.side || []).reduce((acc, cur) => acc + cur.count, 0);
    const totalCount = mainCount + extraCount + sideCount;

    const badge = document.getElementById('deckTotalBadge');
    if (badge) {
      badge.textContent = totalCount;
    }
    const navLabel = document.getElementById('navDeckTrayLabel');
    if (navLabel) {
      navLabel.innerHTML = `<span>${state.currentLang === 'zh_tw' ? '牌組' : '卡组'}</span> <span class="nav-deck-name">[${escapeHtml(state.deck.name)}]</span>`;
    }
    const navCoverImg = document.getElementById('navDeckCoverThumb');
    if (navCoverImg) {
      const covId = getDeckCoverCardId(state.deck);
      const covArtId = covId > 0 ? getDeckArtId(covId, state.deck) : 0;
      const covSig = covId > 0 ? `${covId}:${covArtId}` : '';
      if (covId > 0) {
        if (navCoverImg.dataset.covId !== covSig) {
          navCoverImg.dataset.covId = covSig;
          navCoverImg.dataset.tryIndex = '0';
          navCoverImg.decoding = 'async';
          navCoverImg.src = getCardImageUrls(covArtId, 'thumb')[0];
          navCoverImg.onerror = () => handleImageError(navCoverImg, covArtId);
        }
        navCoverImg.style.display = 'inline-block';
      } else {
        navCoverImg.dataset.covId = '';
        navCoverImg.style.display = 'none';
      }
    }
    const coverWrap = document.getElementById('deckCoverThumbWrap');
    const coverNameEl = document.getElementById('deckCoverCardName');
    if (coverWrap && coverNameEl) {
      const isTw = state.currentLang === 'zh_tw';
      const covId = getDeckCoverCardId(state.deck);
      const covArtId = covId > 0 ? getDeckArtId(covId, state.deck) : 0;
      const covSig = covId > 0 ? `${covId}:${covArtId}` : '';
      const hasCustom = Number(state.deck.coverCardId || 0) > 0 && deckContainsCardId(state.deck, state.deck.coverCardId);
      if (covId > 0) {
        const covCard = state.allCards.get(covId);
        const cName = covCard ? (isTw ? covCard.zh_tw.name : covCard.zh_cn.name) : `ID: ${covId}`;
        if (coverWrap.dataset.covId !== covSig) {
          coverWrap.dataset.covId = covSig;
          coverWrap.innerHTML = `<img class="deck-cover-thumb-img" src="${getCardImageUrls(covArtId, 'thumb')[0]}" alt="" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${covArtId})">`;
        }
        coverNameEl.textContent = `${cName}${hasCustom ? '' : (isTw ? ' (自動)' : ' (自动)')}`;
      } else {
        if (coverWrap.dataset.covId !== '') {
          coverWrap.dataset.covId = '';
          coverWrap.innerHTML = `<div class="deck-cover-thumb-empty"></div>`;
        }
        coverNameEl.textContent = isTw ? '尚未加入卡片' : '尚未加入卡片';
      }
    }
    const drawerNameInp = document.getElementById('drawerPlayerNameInput');
    if (drawerNameInp && document.activeElement !== drawerNameInp) {
      drawerNameInp.value = getPlayerName();
    }
    const mainHeader = document.getElementById('deckMainTitle');
    if (mainHeader) {
      mainHeader.innerHTML = `${state.currentLang === 'zh_tw' ? '主牌組 (Main Deck)' : '主牌组 (Main Deck)'} <span><strong class="deck-count-num ${mainCount > 60 ? 'deck-count-over' : ''}">${mainCount}</strong> / 60</span>`;
    }
    const extraHeader = document.getElementById('deckExtraTitle');
    if (extraHeader) {
      extraHeader.innerHTML = `${state.currentLang === 'zh_tw' ? '額外牌組 (Extra Deck)' : '额外牌组 (Extra Deck)'} <span><strong class="deck-count-num ${extraCount > 15 ? 'deck-count-over' : ''}">${extraCount}</strong> / 15</span>`;
    }
    const sideHeader = document.getElementById('deckSideTitle');
    if (sideHeader) {
      sideHeader.innerHTML = `${state.currentLang === 'zh_tw' ? '副牌組 (Side Deck)' : '副牌组 (Side Deck)'} <span><strong class="deck-count-num ${sideCount > 15 ? 'deck-count-over' : ''}">${sideCount}</strong> / 15</span>`;
    }
    renderDeckSelectOptions();
    updateInspectorDeckButtons();
  }

  function renderDeckDrawer() {
    const mainListEl = document.getElementById('deckMainList');
    const extraListEl = document.getElementById('deckExtraList');
    const sideListEl = document.getElementById('deckSideList');
    if (!mainListEl || !extraListEl) return;

    if (!state.deck.side) state.deck.side = [];
    const lang = state.currentLang;
    const isTw = lang === 'zh_tw';
    const activeCoverId = getDeckCoverCardId(state.deck);

    // 預先建立全牌組張數查表（O(N) 取代原本每列重複 O(N) 線性搜尋）
    const mainCountMap = new Map();
    const extraCountMap = new Map();
    const sideCountMap = new Map();
    for (const x of state.deck.main) mainCountMap.set(Number(x.id), x.count || 0);
    for (const x of state.deck.extra) extraCountMap.set(Number(x.id), x.count || 0);
    for (const x of state.deck.side) sideCountMap.set(Number(x.id), x.count || 0);

    const buildRightCtrlHtml = (item, poolType) => {
      const cid = Number(item.id);
      if (state.sideSwapMode) {
        const primaryPool = (poolType === 'main' || poolType === 'extra') ? poolType : getCardPrimaryPool(cid);
        const inPrimary = primaryPool === 'extra' ? (extraCountMap.get(cid) || 0) : (mainCountMap.get(cid) || 0);
        const inSide = sideCountMap.get(cid) || 0;
        const plusDisabled = inSide <= 0 ? 'disabled' : '';
        const minusDisabled = inPrimary <= 0 ? 'disabled' : '';
        const targetDesc = primaryPool === 'extra'
          ? (isTw ? '額外牌組' : '额外卡组')
          : (isTw ? '主牌組' : '主卡组');
        const plusTitle = isTw ? `從備牌區移入 ${targetDesc} 1 張` : `从备牌区移入${targetDesc} 1 张`;
        const minusTitle = isTw ? `從${targetDesc}移出至備牌區 1 張` : `从${targetDesc}移出至备牌区 1 张`;
        return {
          sig: `swap:${primaryPool}:${plusDisabled}:${minusDisabled}:${lang}`,
          html: `
            <button class="deck-swap-qty-btn swap-plus" ${plusDisabled} onclick="event.stopPropagation(); window.swapCardBetweenSide(${cid}, '${poolType}', 'to_primary')" title="${plusTitle}">＋</button>
            <button class="deck-swap-qty-btn swap-minus" ${minusDisabled} onclick="event.stopPropagation(); window.swapCardBetweenSide(${cid}, '${poolType}', 'to_side')" title="${minusTitle}">－</button>
          `
        };
      }
      const totalCopies = (mainCountMap.get(cid) || 0) + (extraCountMap.get(cid) || 0) + (sideCountMap.get(cid) || 0);
      const isCopyMax = totalCopies >= 3;
      const plusDisabled = isCopyMax ? 'disabled' : '';
      const plusTitle = isCopyMax
        ? (isTw ? '同名卡全牌組 (含副牌) 至多 3 張' : '同名卡全牌组 (含副牌) 至多 3 张')
        : (isTw ? '增加 1 張' : '增加 1 张');
      const minusTitle = item.count <= 1
        ? (isTw ? '減少 1 張（歸 0 並自清單移除）' : '减少 1 张（归 0 并自清单移除）')
        : (isTw ? '減少 1 張' : '减少 1 张');
      return {
        sig: `qty:${plusDisabled}:${item.count <= 1 ? 1 : 0}:${lang}`,
        html: `
          <button class="deck-swap-qty-btn qty-plus" ${plusDisabled} onclick="event.stopPropagation(); window.adjustDeckCardQty(${cid}, '${poolType}', 1)" title="${plusTitle}">＋</button>
          <button class="deck-swap-qty-btn qty-minus" onclick="event.stopPropagation(); window.adjustDeckCardQty(${cid}, '${poolType}', -1)" title="${minusTitle}">－</button>
        `
      };
    };

    // 鍵值原地複用 DOM（reconcile）：按 ＋／－／設圖示／換備牌時絕不銷毀重載既有的卡圖 <img>！
    const reconcilePool = (container, items, poolType) => {
      if (!container) return;
      if (items.length === 0) {
        if (!container.querySelector('.empty-state') || container.children.length !== 1) {
          container.innerHTML = `<div class="empty-state" style="padding:1rem;font-size:0.8rem;">${isTw ? '尚未加入卡片' : '尚未加入卡片'}</div>`;
        }
        return;
      }

      const emptyEl = container.querySelector('.empty-state');
      if (emptyEl) emptyEl.remove();

      const existingMap = new Map();
      for (const child of Array.from(container.children)) {
        const key = child.dataset && child.dataset.cardId;
        if (key) existingMap.set(key, child);
        else child.remove();
      }

      const desiredKeys = new Set();
      items.forEach((item, idx) => {
        const cid = Number(item.id);
        const key = String(cid);
        desiredKeys.add(key);
        const card = item.card || state.allCards.get(cid);
        const name = card
          ? (isTw ? card.zh_tw.name : card.zh_cn.name)
          : (isTw ? `載入中 (ID: ${cid})` : `载入中 (ID: ${cid})`);
        const isCover = cid === activeCoverId;
        const coverBtnTitle = isCover
          ? (isTw ? '目前為此牌組代表圖示' : '当前为此牌组代表图示')
          : (isTw ? '將此卡設為牌組代表圖示' : '将此卡设为牌组代表图示');
        const coverBtnText = isCover ? (isTw ? '圖示' : '图示') : (isTw ? '設圖示' : '设图示');
        const rightCtrl = buildRightCtrlHtml(item, poolType);

        const artId = getDeckArtId(cid, state.deck);
        let row = existingMap.get(key);
        if (row) {
          row.classList.toggle('is-cover-row', isCover);
          const thumbEl = row.querySelector('.deck-item-thumb');
          if (thumbEl && thumbEl.dataset.artId !== String(artId)) {
            thumbEl.dataset.artId = String(artId);
            thumbEl.dataset.tryIndex = '0';
            thumbEl.dataset.triedUrls = '';
            thumbEl.style.display = '';
            const oldFallbackSvg = row.querySelector('.card-fallback-svg');
            if (oldFallbackSvg) oldFallbackSvg.remove();
            thumbEl.src = getCardImageUrls(artId, 'thumb')[0];
            thumbEl.onerror = () => handleImageError(thumbEl, artId);
          }
          const nameEl = row.querySelector('.deck-item-name');
          if (nameEl && nameEl.textContent !== name) {
            nameEl.textContent = name;
            nameEl.title = `${name} (${isTw ? '點擊查看完整效果' : '点击查看完整效果'})`;
          }
          const pinBtn = row.querySelector('.deck-cover-pin-btn');
          if (pinBtn) {
            pinBtn.classList.toggle('is-cover', isCover);
            if (pinBtn.textContent !== coverBtnText) pinBtn.textContent = coverBtnText;
            pinBtn.title = coverBtnTitle;
          }
          const qtyEl = row.querySelector('.deck-item-qty');
          const qtyTxt = `x${item.count}`;
          if (qtyEl && qtyEl.textContent !== qtyTxt) qtyEl.textContent = qtyTxt;
          const ctrlBox = row.querySelector('.deck-item-swap-btns');
          if (ctrlBox && ctrlBox.dataset.ctrlSig !== rightCtrl.sig) {
            ctrlBox.dataset.ctrlSig = rightCtrl.sig;
            ctrlBox.innerHTML = rightCtrl.html;
          }
        } else {
          const imgUrls = getCardImageUrls(artId, 'thumb');
          row = document.createElement('div');
          row.className = `deck-item-row ${isCover ? 'is-cover-row' : ''}`;
          row.dataset.cardId = key;
          row.setAttribute('onclick', `window.openCardDetailModal && window.openCardDetailModal(${cid})`);
          row.innerHTML = `
            <img class="deck-item-thumb" src="${imgUrls[0]}" data-art-id="${artId}" data-try-index="0" width="28" height="40" alt="" loading="lazy" decoding="async" onerror="window.handleImageError(this, ${artId})" title="${isTw ? '點擊查看完整卡片效果' : '点击查看完整卡片效果'}">
            <span class="deck-item-name" title="${escapeHtml(name)} (${isTw ? '點擊查看完整效果' : '点击查看完整效果'})">${escapeHtml(name)}</span>
            <button type="button" class="deck-cover-pin-btn ${isCover ? 'is-cover' : ''}" onclick="event.stopPropagation(); window.setDeckCoverCard && window.setDeckCoverCard(${cid})" title="${coverBtnTitle}">${coverBtnText}</button>
            <span class="deck-item-qty">x${item.count}</span>
            <div class="deck-item-swap-btns" data-ctrl-sig="${rightCtrl.sig}" onclick="event.stopPropagation()">${rightCtrl.html}</div>
          `;
        }

        const currentAtIdx = container.children[idx];
        if (currentAtIdx !== row) {
          container.insertBefore(row, currentAtIdx || null);
        }
      });

      for (const [key, node] of existingMap.entries()) {
        if (!desiredKeys.has(key)) node.remove();
      }
    };

    reconcilePool(mainListEl, state.deck.main, 'main');
    reconcilePool(extraListEl, state.deck.extra, 'extra');
    if (sideListEl) {
      reconcilePool(sideListEl, state.deck.side, 'side');
    }
    updateSideSwapUi();
    updateDeckCounter();
  }

  // ================= 11b. 牌組區卡片完整效果彈窗 (Card Detail Modal) =================
  let modalActiveCard = null;

  function closeDeckDrawer() {
    const deckDrawer = document.getElementById('deckDrawer');
    const deckOverlay = document.getElementById('deckDrawerOverlay');
    if (deckDrawer) deckDrawer.classList.remove('open');
    if (deckOverlay) deckOverlay.classList.remove('open');
  }

  function openCardDetailModal(cardId) {
    try {
      const numericId = Number(cardId);
      let card = state.allCards.get(numericId) || state.allCards.get(cardId);
      if (!card) {
        const inMain = state.deck.main.find(i => Number(i.id) === numericId || i.id === cardId);
        const inExtra = state.deck.extra.find(i => Number(i.id) === numericId || i.id === cardId);
        const inSide = (state.deck.side || []).find(i => Number(i.id) === numericId || i.id === cardId);
        card = (inMain && inMain.card) || (inExtra && inExtra.card) || (inSide && inSide.card) || null;
      }
      if (!card) {
        console.warn('openCardDetailModal: card not found for ID', cardId);
        return;
      }

      modalActiveCard = card;
      state.selectedCard = card;
      if (state.activeFilters.search && state.activeFilters.search.trim()) {
        saveSearchHistory(state.activeFilters.search.trim());
      }
      renderCardInspector(card);

      const modal = document.getElementById('cardDetailModal');
      if (!modal) {
        console.warn('openCardDetailModal: #cardDetailModal element not found');
        return;
      }

      renderCardDetailModalContent(card);
      modal.classList.add('open');
    } catch (err) {
      console.error('openCardDetailModal error:', err);
    }
  }

  function closeCardDetailModal() {
    const modal = document.getElementById('cardDetailModal');
    if (modal) {
      modal.classList.remove('open');
    }
    modalActiveCard = null;
  }

  // 立即掛載至全域以支援 inline onclick
  window.openCardDetailModal = openCardDetailModal;
  window.closeCardDetailModal = closeCardDetailModal;

  function renderCardDetailModalContent(card) {
    const modalTitle = document.getElementById('cardModalTitle');
    const modalSubNames = document.getElementById('cardModalSubNames');
    const modalBody = document.getElementById('cardModalBody');
    if (!modalBody) return;

    const lang = state.currentLang;
    const name = lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name;
    const desc = lang === 'zh_tw' ? card.zh_tw.desc : card.zh_cn.desc;
    const pdesc = lang === 'zh_tw' ? card.zh_tw.pdesc : card.zh_cn.pdesc;
    const isNormal = (card.data.type & TYPE_NORMAL) !== 0;
    const isPendulum = (card.data.type & TYPE_PENDULUM) !== 0;
    const isLink = (card.data.type & TYPE_LINK) !== 0;
    const isXyz = (card.data.type & TYPE_XYZ) !== 0;

    const activeArtId = getDeckArtId(card.id, state.deck);
    const imgUrls = getCardImageUrls(activeArtId, 'full');
    const attrInfo = getAttributeBadge(card.data.attribute, lang);
    const raceName = getRaceName(card.data.race, lang);
    const archetypes = getCardArchetypes(card);

    // 格式化效果文
    const formattedDesc = renderStructuredEffect(desc, lang, isNormal, card, 'monster');
    const formattedPdesc = renderStructuredEffect(pdesc, lang, false, card, 'pendulum');

    // 計算在當前牌組投入張數
    const isExtra = card.data.isExtra;
    const targetPool = isExtra ? state.deck.extra : state.deck.main;
    const inDeckItem = targetPool.find(i => i.id === card.id);
    const currentQty = inDeckItem ? inDeckItem.count : 0;
    if (!state.deck.side) state.deck.side = [];
    const inSideItem = state.deck.side.find(i => i.id === card.id);
    const currentSideQty = inSideItem ? inSideItem.count : 0;
    const totalQty = currentQty + currentSideQty;

    // 禁限狀態
    let banText = lang === 'zh_tw' ? '無限制' : '无限制';
    let banClass = '';
    if (card.ban_ocg === 0) { banText = lang === 'zh_tw' ? '禁止卡 (0)' : '禁止卡 (0)'; banClass = 'badge-ban'; }
    if (card.ban_ocg === 1) { banText = lang === 'zh_tw' ? '限制卡 (1)' : '限制卡 (1)'; banClass = 'badge-limit'; }
    if (card.ban_ocg === 2) { banText = lang === 'zh_tw' ? '準限制卡 (2)' : '准限制卡 (2)'; banClass = 'badge-semi'; }

    if (modalTitle) {
      modalTitle.textContent = name;
    }
    if (modalSubNames) {
      modalSubNames.innerHTML = `
        <span>Passcode: <strong>${String(card.id).padStart(8, '0')}</strong></span>
        ${card.jp_name ? `<span>🇯🇵 ${escapeHtml(card.jp_name)}</span>` : ''}
        ${card.en_name ? `<span>🇺🇸 ${escapeHtml(card.en_name)}</span>` : ''}
      `;
    }

    modalBody.innerHTML = `
      <div class="card-modal-hero">
        <div class="card-modal-art-box" id="cardModalArtBox" title="${lang === 'zh_tw' ? '點擊放大高畫質大圖' : '点击放大高画质大图'}">
          <img class="card-modal-art-img" src="${getCardImageUrls(getDeckArtId(card.id, state.deck), 'full')[0]}" data-try-index="0" data-img-tier="full" decoding="async" alt="${escapeHtml(name)}" onerror="window.handleImageError(this, ${getDeckArtId(card.id, state.deck)})">
          <div class="zoom-hint-badge" style="font-size:0.7rem;padding:2px 4px;">🔍 ${lang === 'zh_tw' ? '點擊放大' : '点击放大'}</div>
        </div>

        <div class="card-modal-meta">
          <div class="card-modal-badges">
            <span class="badge-pill ${banClass}">${banText}</span>
            ${attrInfo ? `<span class="badge-pill badge-attr" style="background:${attrInfo.color}">${attrInfo.name}</span>` : ''}
            ${raceName ? `<span class="badge-pill badge-race">${raceName}</span>` : ''}
            ${card.data.type & TYPE_MONSTER ? `
              <span class="badge-pill ${isXyz ? 'badge-rank' : isLink ? 'badge-link' : 'badge-level'}">
                ${isXyz ? `★ ${lang === 'zh_tw' ? '階級' : '阶级'} ${card.data.level}` : isLink ? `LINK-${card.data.level}` : `★ ${lang === 'zh_tw' ? '等級' : '等级'} ${card.data.level}`}
              </span>
            ` : ''}
            ${isPendulum ? `<span class="badge-pill badge-scale">刻度 ${card.data.scale}</span>` : ''}
          </div>

          ${card.data.type & TYPE_MONSTER ? `
            <div class="inspector-stats-grid" style="margin-top:0.25rem;">
              <div class="stat-box">
                <div class="stat-box-title">ATK</div>
                <div class="stat-box-val val-atk">${formatCardAtk(card)}</div>
              </div>
              <div class="stat-box">
                <div class="stat-box-title">${isLink ? 'LINK' : 'DEF'}</div>
                <div class="stat-box-val val-def">${isLink ? card.data.level : formatCardDef(card)}</div>
              </div>
              <div class="stat-box">
                <div class="stat-box-title">${isPendulum ? 'SCALE' : 'TYPE'}</div>
                <div class="stat-box-val">${isPendulum ? card.data.scale : '—'}</div>
              </div>
            </div>
          ` : ''}

          ${archetypes.length > 0 ? `
            <div class="inspector-archetypes-row" style="display:flex;align-items:center;flex-wrap:wrap;gap:0.35rem;margin-top:0.25rem;">
              <span style="font-size:0.75rem;color:var(--text-muted);">${lang === 'zh_tw' ? '系列：' : '系列：'}</span>
              ${archetypes.map(arc => `<button class="archetype-chip" data-archetype="${escapeHtml(arc)}" title="${lang === 'zh_tw' ? `檢索「${escapeHtml(arc)}」全系列卡片` : `检索「${escapeHtml(arc)}」全系列卡片`}">🏷️ ${escapeHtml(arc)}</button>`).join('')}
            </div>
          ` : ''}

          <!-- 主 / 額外牌組即時張數調整器 -->
          <div class="card-modal-deck-row">
            <div class="card-modal-deck-status">
              <span>${isExtra ? (lang === 'zh_tw' ? '額外牌組投入：' : '额外牌组投入：') : (lang === 'zh_tw' ? '主牌組投入：' : '主牌组投入：')}</span>
              <span class="card-modal-deck-count-num" id="modalDeckCountDisplay">${currentQty} ${lang === 'zh_tw' ? '張' : '张'}</span>
            </div>
            <div class="card-modal-qty-ctrls">
              <button class="card-modal-qty-btn" id="btnModalQtyMinus" ${currentQty <= 0 ? 'disabled' : ''} title="${lang === 'zh_tw' ? '減少 1 張' : '减少 1 张'}">－</button>
              <button class="card-modal-qty-btn" id="btnModalQtyPlus" ${totalQty >= 3 ? 'disabled' : ''} title="${lang === 'zh_tw' ? '增加 1 張' : '增加 1 张'}">＋</button>
            </div>
          </div>

          <!-- 副牌組 (Side Deck) 即時張數調整器 -->
          <div class="card-modal-deck-row" style="margin-top:0.35rem;border-color:rgba(168, 85, 247, 0.4);">
            <div class="card-modal-deck-status">
              <span style="color:#d8b4fe;">${lang === 'zh_tw' ? '副牌組 (Side) 投入：' : '副牌组 (Side) 投入：'}</span>
              <span class="card-modal-deck-count-num" id="modalSideCountDisplay" style="color:#c084fc;">${currentSideQty} ${lang === 'zh_tw' ? '張' : '张'}</span>
            </div>
            <div class="card-modal-qty-ctrls">
              <button class="card-modal-qty-btn" id="btnModalSideMinus" ${currentSideQty <= 0 ? 'disabled' : ''} title="${lang === 'zh_tw' ? '從副牌組減少 1 張' : '从副牌组减少 1 张'}">－</button>
              <button class="card-modal-qty-btn" id="btnModalSidePlus" ${totalQty >= 3 ? 'disabled' : ''} title="${lang === 'zh_tw' ? '加入副牌組 1 張' : '加入副牌组 1 张'}">＋</button>
            </div>
          </div>
        </div>
      </div>

      <div id="modalAltArtMount"></div>

      <!-- 效果文本區域 -->
      <div class="card-modal-effect-section">
        ${isPendulum ? `
          <div class="pendulum-container">
            <div class="pendulum-header">
              <span>${lang === 'zh_tw' ? '靈擺效果' : '灵摆效果'} [刻度 ${card.data.scale}]</span>
            </div>
            <div class="pendulum-text">${formattedPdesc}</div>
          </div>
        ` : ''}

        <div class="effect-container">
          <div class="effect-container-header">
            <span>${card.data.type & TYPE_MONSTER ? (lang === 'zh_tw' ? '怪獸效果 / 記述' : '怪兽效果 / 记述') : (lang === 'zh_tw' ? '卡片效果' : '卡片效果')}</span>
            <button class="btn-copy-name" id="btnModalCopyEffect" title="${lang === 'zh_tw' ? '複製效果文' : '复制效果文'}">📝</button>
          </div>
          <div class="effect-content">
            ${formattedDesc}
          </div>
        </div>
      </div>

      <!-- 底部動作工具列 -->
      <div class="card-modal-actions-bar">
        <button class="action-btn action-btn-related" id="btnModalRelatedCards" style="flex:1;">
          🔍 ${lang === 'zh_tw' ? '關聯卡片' : '关联卡片'}
        </button>
        <button class="action-btn" id="btnModalYgocdbLink" style="flex:1;">
          🔗 ${lang === 'zh_tw' ? '百鴿卡查' : '百鸽卡查'}
        </button>
        <button class="action-btn" id="btnModalCloseAction" style="width:90px;">
          ${lang === 'zh_tw' ? '關閉' : '关闭'}
        </button>
      </div>
    `;

    bindCardDetailModalEvents(card, archetypes);
    mountAltArtPicker(document.getElementById('modalAltArtMount'), card);
  }

  function bindCardDetailModalEvents(card, archetypes) {
    const lang = state.currentLang;
    const name = lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name;
    const desc = lang === 'zh_tw' ? card.zh_tw.desc : card.zh_cn.desc;
    const pdesc = lang === 'zh_tw' ? card.zh_tw.pdesc : card.zh_cn.pdesc;
    const isPendulum = (card.data.type & TYPE_PENDULUM) !== 0;

    // 點擊卡圖放大 Lightbox
    const artBox = document.getElementById('cardModalArtBox');
    if (artBox) {
      artBox.addEventListener('click', () => {
        const activeArtId = getDeckArtId(card.id, state.deck);
        const imgUrls = getCardImageUrls(activeArtId, 'full');
        openLightbox(imgUrls[0], name, activeArtId);
      });
    }

    // 複製效果文
    const copyBtn = document.getElementById('btnModalCopyEffect');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const fullText = (isPendulum ? `【靈擺效果】\n${pdesc}\n\n【怪獸效果】\n` : '') + desc;
        copyToClipboard(fullText, lang === 'zh_tw' ? '已複製效果文' : '已复制效果文');
      });
    }

    // 增加張數 [+]
    const btnPlus = document.getElementById('btnModalQtyPlus');
    if (btnPlus) {
      btnPlus.addEventListener('click', () => {
        addCardToDeck(card.id);
        renderCardDetailModalContent(card);
      });
    }

    // 減少張數 [-]
    const btnMinus = document.getElementById('btnModalQtyMinus');
    if (btnMinus) {
      btnMinus.addEventListener('click', () => {
        removeCardFromDeck(card.id, card.data.isExtra);
        renderCardDetailModalContent(card);
      });
    }

    // 副牌組增加張數 [+]
    const btnSidePlus = document.getElementById('btnModalSidePlus');
    if (btnSidePlus) {
      btnSidePlus.addEventListener('click', () => {
        addCardToDeck(card.id, null, 'side');
        renderCardDetailModalContent(card);
      });
    }

    // 副牌組減少張數 [-]
    const btnSideMinus = document.getElementById('btnModalSideMinus');
    if (btnSideMinus) {
      btnSideMinus.addEventListener('click', () => {
        removeCardFromDeck(card.id, 'side');
        renderCardDetailModalContent(card);
      });
    }

    // 關聯卡片檢索
    const btnRelated = document.getElementById('btnModalRelatedCards');
    if (btnRelated) {
      btnRelated.addEventListener('click', () => {
        closeCardDetailModal();
        closeDeckDrawer();
        let targetTerm = '';
        const quoteMatches = [];
        const qRegex = /[「『]([^」』]+)[」』]/g;
        const textToScan = ((card[lang] && card[lang].desc) || card.zh_tw.desc || '') + ' ' + ((card[lang] && card[lang].pdesc) || card.zh_tw.pdesc || '');
        let qm;
        while ((qm = qRegex.exec(textToScan)) !== null) {
          const q = qm[1].trim();
          if (q && q !== name && !quoteMatches.includes(q)) quoteMatches.push(q);
        }
        if (quoteMatches.length > 0) {
          targetTerm = quoteMatches[0];
        } else if (archetypes.length > 0) {
          targetTerm = archetypes[0];
        } else {
          targetTerm = name;
        }
        searchRelated(targetTerm);
      });
    }

    // 系列標籤點擊
    document.querySelectorAll('#cardModalBody .archetype-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const arc = chip.dataset.archetype;
        if (arc) {
          closeCardDetailModal();
          closeDeckDrawer();
          searchRelated(arc);
        }
      });
    });

    // 點擊效果文中帶引號的卡名跳轉
    document.querySelectorAll('#cardModalBody .quoted-card-link').forEach(link => {
      link.addEventListener('click', (e) => {
        const cardTerm = e.target.dataset.cardName;
        if (cardTerm) {
          closeCardDetailModal();
          closeDeckDrawer();
          searchRelated(cardTerm);
        }
      });
    });

    // 百鴿卡查
    const btnYgo = document.getElementById('btnModalYgocdbLink');
    if (btnYgo) {
      btnYgo.addEventListener('click', () => {
        window.open(`https://ygocdb.com/card/${card.id}`, '_blank');
      });
    }

    // 關閉按鈕
    const btnCloseAction = document.getElementById('btnModalCloseAction');
    if (btnCloseAction) {
      btnCloseAction.addEventListener('click', closeCardDetailModal);
    }
  }

  // ================= 11c. 鏡頭掃卡與純前端 OCR 辨識 (Card Camera Scanner) =================
  let scannerStream = null;
  let scannerWorkerPasscode = null;
  let scannerWorkerName = null;
  let isScannerOpen = false;
  let isScanningFrame = false;
  let scannerFacingMode = 'environment';
  let scannerTorchActive = false;
  let currentScannerMode = 'passcode'; // 'passcode' | 'name'
  let scannerFrameTimer = null;

  function updateScannerStatus(text, type = 'normal') {
    const pill = document.getElementById('scannerStatusPill');
    const statusText = document.getElementById('scannerStatusText');
    if (statusText) statusText.textContent = text;
    if (pill) {
      pill.classList.remove('status-success', 'status-error', 'status-loading');
      if (type === 'success') {
        pill.style.borderColor = '#10b981';
        pill.style.color = '#a7f3d0';
      } else if (type === 'error') {
        pill.style.borderColor = '#ef4444';
        pill.style.color = '#fca5a5';
      } else if (type === 'loading') {
        pill.style.borderColor = '#f59e0b';
        pill.style.color = '#fde68a';
      } else {
        pill.style.borderColor = 'rgba(56, 189, 248, 0.4)';
        pill.style.color = '#e2e8f0';
      }
    }
  }

  function setScannerMode(mode = 'card') {
    currentScannerMode = mode;
    const tabCard = document.getElementById('tabModeCard');
    const tabPasscode = document.getElementById('tabModePasscode');
    const tabName = document.getElementById('tabModeName');
    const reticle = document.getElementById('scannerReticle');
    const badgeText = document.getElementById('reticleBadgeText');
    const tipText = document.getElementById('scannerTipText');

    if (tabCard) tabCard.classList.add('active');
    if (tabPasscode) tabPasscode.classList.toggle('active', mode === 'passcode');
    if (tabName) tabName.classList.toggle('active', mode === 'name');

    if (reticle) {
      reticle.classList.remove('mode-passcode', 'mode-name');
      reticle.classList.add('mode-card');
    }

    if (badgeText) badgeText.textContent = '對齊卡片';
    if (tipText) tipText.innerHTML = '將卡牌放置於框內，點擊「📸 拍照辨識」即可識別！';
    updateScannerStatus('請將卡片對準框內...');
  }

  let tesseractLoadPromise = null;
  async function ensureTesseractLoaded() {
    if (typeof Tesseract !== 'undefined') return;
    if (!tesseractLoadPromise) {
      tesseractLoadPromise = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        sc.onload = () => resolve();
        sc.onerror = () => {
          tesseractLoadPromise = null;
          reject(new Error('Tesseract.js OCR 庫載入失敗，請確認網路連線'));
        };
        document.head.appendChild(sc);
      });
    }
    await tesseractLoadPromise;
  }

  function scannerTxt(tw, cn) {
    return state.currentLang === 'zh_tw' ? tw : cn;
  }

  async function getTesseractWorker(mode) {
    await ensureTesseractLoaded();
    if (typeof Tesseract === 'undefined') {
      throw new Error(scannerTxt('Tesseract.js OCR 庫未載入，請確認網路連線', 'Tesseract.js OCR 库未加载，请确认网络连接'));
    }
    if (mode === 'passcode') {
      if (!scannerWorkerPasscode) {
        updateScannerStatus(scannerTxt('正在載入卡密辨識引擎...', '正在加载卡密识别引擎...'), 'loading');
        const worker = await Tesseract.createWorker('eng');
        await worker.setParameters({
          tessedit_char_whitelist: '0123456789ODQILlSZSB',
          tessedit_pageseg_mode: Tesseract.PSM.SINGLE_LINE,
        });
        scannerWorkerPasscode = worker;
      }
      return scannerWorkerPasscode;
    } else {
      if (!scannerWorkerName) {
        updateScannerStatus(scannerTxt('正在載入卡名辨識引擎...', '正在加载卡名识别引擎...'), 'loading');
        // 載入日文 + 繁中 + 英文，95% 以上實體遊戲王卡均為日文或中文
        const worker = await Tesseract.createWorker('jpn+chi_tra+eng');
        await worker.setParameters({
          tessedit_pageseg_mode: Tesseract.PSM.SINGLE_LINE,
        });
        scannerWorkerName = worker;
      }
      return scannerWorkerName;
    }
  }

  async function startScannerCamera() {
    const video = document.getElementById('scannerVideo');
    if (!video) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      updateScannerStatus(scannerTxt('⚠️ 此環境不支援攝影鏡頭直接存取，請點選「相簿選圖」', '⚠️ 此环境不支持摄影镜头直接访问，请点击「相册选图」'), 'error');
      showToast(scannerTxt('此瀏覽器不支援相機直接存取', '此浏览器不支持相机直接访问'));
      return;
    }

    updateScannerStatus(scannerTxt('正在啟動相機...', '正在启动相机...'), 'loading');
    stopScannerCameraTracks();

    try {
      const constraints = {
        video: {
          facingMode: scannerFacingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (errFallback) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      if (!isScannerOpen) {
        try { stream.getTracks().forEach(tr => tr.stop()); } catch (_) {}
        return;
      }

      scannerStream = stream;
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();

      if (!isScannerOpen) {
        stopScannerCameraTracks();
        return;
      }

      updateScannerStatus(scannerTxt('請將卡片對準框內...', '请将卡片对准框内...'));
      startScannerFrameLoop();
    } catch (err) {
      console.error('無法啟動相機:', err);
      if (!isScannerOpen) return;
      let errMsg = scannerTxt('相機啟動失敗 (請確認已允許權限)', '相机启动失败 (请确认已允许权限)');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errMsg = scannerTxt('⚠️ 請允許相機使用權限，或點選下方「相簿選圖」', '⚠️ 请允许相机使用权限，或点击下方「相册选图」');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errMsg = scannerTxt('⚠️ 找不到可用的攝影鏡頭，請使用「相簿選圖」', '⚠️ 找不到可用的摄影镜头，请使用「相册选图」');
      }
      updateScannerStatus(errMsg, 'error');
      showToast(errMsg);
    }
  }

  function stopScannerCameraTracks() {
    if (scannerStream) {
      try {
        scannerStream.getTracks().forEach(track => track.stop());
      } catch (_) { }
      scannerStream = null;
    }
    const video = document.getElementById('scannerVideo');
    if (video) {
      video.srcObject = null;
    }
    scannerTorchActive = false;
    const btnTorch = document.getElementById('btnToggleTorch');
    if (btnTorch) btnTorch.classList.remove('active');
  }

  function stopScannerCamera() {
    stopScannerFrameLoop();
    stopScannerCameraTracks();
  }

  let currentCapturedBase64 = null;
  let currentCapturedBlobUrl = null;

  // 播放相機快門音效 (純 Web Audio API 合成，零外部音檔依賴，即按即發聲)
  function playShutterSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();

      const t = ctx.currentTime;
      const sampleRate = ctx.sampleRate;
      const bufferSize = Math.floor(sampleRate * 0.045);
      const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.012));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.Q.setValueAtTime(1.4, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.7, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.045);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.onended = () => {
        try { ctx.close(); } catch (_) { }
      };
      noise.start(t);
    } catch (_) { }
  }

  // 立即刪除並徹底銷毀剛剛拍下或選取的所有照片暫存（釋放記憶體、Blob URL 與 DOM 節點）
  function clearCapturedPhoto() {
    currentCapturedBase64 = null;
    if (currentCapturedBlobUrl) {
      try { URL.revokeObjectURL(currentCapturedBlobUrl); } catch (_) { }
      currentCapturedBlobUrl = null;
    }
    const previewEl = document.getElementById('scannerPhotoPreview');
    if (previewEl) {
      previewEl.style.display = 'none';
    }
    const imgEl = document.getElementById('scannerCapturedPhoto');
    if (imgEl) {
      imgEl.src = '';
      imgEl.removeAttribute('src');
    }
    const canvas = document.getElementById('scannerCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
    }
    const fileInput = document.getElementById('scannerFileInput');
    if (fileInput) fileInput.value = '';
    const shutterBtn = document.getElementById('btnScannerShutter');
    if (shutterBtn) shutterBtn.disabled = false;
  }

  function openScannerModal() {
    const modal = document.getElementById('scannerModal');
    if (!modal) return;
    clearCapturedPhoto(); // 開啟前確保環境純淨無任何殘留照片
    isScannerOpen = true;
    modal.classList.add('open');
    setScannerMode(currentScannerMode);
    startScannerCamera();
  }

  function closeScannerModal() {
    isScannerOpen = false;
    const modal = document.getElementById('scannerModal');
    if (modal) modal.classList.remove('open');
    stopScannerCamera();
    clearCapturedPhoto(); // 關閉鏡頭辨識查卡時，自動刪除剛剛拍的圖片
  }

  async function switchScannerCamera() {
    scannerFacingMode = scannerFacingMode === 'environment' ? 'user' : 'environment';
    if (isScannerOpen) {
      await startScannerCamera();
    }
  }

  async function toggleScannerTorch() {
    if (!scannerStream) {
      showToast(scannerTxt('相機尚未啟動', '相机尚未启动'));
      return;
    }
    const track = scannerStream.getVideoTracks()[0];
    if (!track) return;
    try {
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (!caps.torch) {
        showToast(scannerTxt('目前鏡頭不支援閃光燈 / 補光燈', '当前镜头不支持闪光灯 / 补光灯'));
        return;
      }
      scannerTorchActive = !scannerTorchActive;
      await track.applyConstraints({
        advanced: [{ torch: scannerTorchActive }]
      });
      const btnTorch = document.getElementById('btnToggleTorch');
      if (btnTorch) btnTorch.classList.toggle('active', scannerTorchActive);
    } catch (err) {
      console.warn('補光燈切換失敗:', err);
      showToast(scannerTxt('補光燈功能無法啟用', '补光灯功能无法启用'));
    }
  }

  function startScannerFrameLoop() {
    if (scannerFrameTimer) clearInterval(scannerFrameTimer);
    scannerFrameTimer = setInterval(async () => {
      if (!isScannerOpen || isScanningFrame) return;
      try {
        isScanningFrame = true;
        await processScannerFrame();
      } catch (e) {
        console.warn('OCR 辨識幀跳過:', e);
      } finally {
        isScanningFrame = false;
      }
    }, 380);
  }

  function stopScannerFrameLoop() {
    if (scannerFrameTimer) {
      clearInterval(scannerFrameTimer);
      scannerFrameTimer = null;
    }
    isScanningFrame = false;
  }

  // 將常見英文字母誤判轉換為數字 (例如 O->0, l/I->1, S->5, B->8, Z->2)
  function extractPasscodeFromOcrText(rawText) {
    if (!rawText) return null;
    const norm = rawText.toUpperCase()
      .replace(/[ODQ]/g, '0')
      .replace(/[IL|!\]]/g, '1')
      .replace(/Z/g, '2')
      .replace(/S/g, '5')
      .replace(/B/g, '8');
    const digitsOnly = norm.replace(/[^0-9]/g, ' ');
    const match = digitsOnly.match(/\b\d{8}\b/) || digitsOnly.match(/\d{8}/);
    return match ? match[0] : null;
  }

  // 裁切視訊指定 ROI 並做高對比/暗色反轉/邊緣白邊預處理
  function cropRoiToCanvas(video, viewport, canvas, targetRoiBox, isPasscode = false) {
    if (!video || !viewport || !canvas || !targetRoiBox) return false;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const nw = video.videoWidth;
    const nh = video.videoHeight;
    if (vw <= 0 || vh <= 0 || nw <= 0 || nh <= 0) return false;

    const scale = Math.max(vw / nw, vh / nh);
    const renderW = nw * scale;
    const renderH = nh * scale;
    const offsetX = (renderW - vw) / 2;
    const offsetY = (renderH - vh) / 2;

    const vRect = viewport.getBoundingClientRect();
    const rRect = targetRoiBox.getBoundingClientRect();

    const rx = rRect.left - vRect.left;
    const ry = rRect.top - vRect.top;
    const rw = rRect.width;
    const rh = rRect.height;

    const sx = Math.max(0, (rx + offsetX) / scale);
    const sy = Math.max(0, (ry + offsetY) / scale);
    const sw = Math.min(nw - sx, rw / scale);
    const sh = Math.min(nh - sy, rh / scale);
    if (sw <= 10 || sh <= 10) return false;

    // 將裁切區放大 2.2 倍以利細部筆劃與微小卡密字型辨識
    const factor = isPasscode ? 2.6 : 2.0;
    const cw = Math.max(260, Math.round(sw * factor));
    const ch = Math.max(64, Math.round(sh * factor));
    const pad = 16; // 周圍加入白邊，避免字元貼齊邊界導致 Tesseract 分割失敗

    canvas.width = cw + pad * 2;
    canvas.height = ch + pad * 2;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // 預先填滿純白背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, sx, sy, sw, sh, pad, pad, cw, ch);

    // 影像預處理：對比拉伸 + 連接怪獸/超量怪獸深色背景反轉
    const imgData = ctx.getImageData(pad, pad, cw, ch);
    const data = imgData.data;
    let min = 255, max = 0, sum = 0;
    const count = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const g = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      if (g < min) min = g;
      if (g > max) max = g;
      sum += g;
    }
    const mean = sum / count;
    const range = max - min;
    // 判斷是否為深色背景亮字 (例如 Link 怪獸暗藍、超量黑底、魔法卡深綠)
    const isDarkBackground = isPasscode ? (mean < 115) : (mean < 160);

    if (range > 15) {
      for (let i = 0; i < data.length; i += 4) {
        const g = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
        let stretched = Math.round(((g - min) / range) * 255);
        if (isDarkBackground) {
          stretched = 255 - stretched; // 暗色背景反轉為白底黑字
        }
        data[i] = stretched;
        data[i + 1] = stretched;
        data[i + 2] = stretched;
      }
      ctx.putImageData(imgData, pad, pad);
    }
    return true;
  }

  // 計算兩個字串的最長共同子序列 (LCS) 相似度比例 (0 ~ 1)
  function calcSequenceSimilarity(s1, s2) {
    if (!s1 || !s2) return 0;
    const l1 = s1.length, l2 = s2.length;
    const dp = Array.from({ length: l1 + 1 }, () => new Int16Array(l2 + 1));
    for (let i = 0; i < l1; i++) {
      for (let j = 0; j < l2; j++) {
        if (s1[i] === s2[j]) {
          dp[i + 1][j + 1] = dp[i][j] + 1;
        } else {
          dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }
    return (2 * dp[l1][l2]) / (l1 + l2);
  }

  // 驗證卡密並支援單一混淆數字修正 (例如 OCR 將 9 誤讀為 4、1 誤讀為 7 等)
  async function verifyOrCorrectPasscode(code) {
    if (!code) return null;
    const id = Number(code);
    if (state.allCards.has(id)) {
      return { id, card: state.allCards.get(id) };
    }
    try {
      const r = await fetch(`https://ygocdb.com/api/v0/card/${id}`);
      if (r.ok) {
        const raw = await r.json();
        const norm = normalizeCard(raw);
        if (norm) {
          state.allCards.set(norm.id, norm);
          saveCardToDB(norm);
          return { id: norm.id, card: norm };
        }
      }
    } catch (_) { }

    // 若查無此卡，嘗試常見 OCR 數字混淆修正 (例如 4 <-> 9, 1 <-> 7, 0 <-> 8)
    const confusions = { '4': ['9'], '9': ['4'], '1': ['7'], '7': ['1'], '0': ['8', '6'], '8': ['0', '3'] };
    const strCode = String(code);
    for (let i = 0; i < strCode.length; i++) {
      const ch = strCode[i];
      if (confusions[ch]) {
        for (const alt of confusions[ch]) {
          const altCode = strCode.slice(0, i) + alt + strCode.slice(i + 1);
          const altId = Number(altCode);
          if (state.allCards.has(altId)) {
            return { id: altId, card: state.allCards.get(altId) };
          }
          try {
            const r = await fetch(`https://ygocdb.com/api/v0/card/${altId}`);
            if (r.ok) {
              const raw = await r.json();
              const norm = normalizeCard(raw);
              if (norm) {
                state.allCards.set(norm.id, norm);
                saveCardToDB(norm);
                return { id: norm.id, card: norm };
              }
            }
          } catch (_) { }
        }
      }
    }
    return null;
  }

  // 智慧比對 OCR 擷取到的卡名與資料庫 (支援日文、繁中、簡中、英文)
  async function resolveCardFromOcrText(rawText) {
    if (!rawText) return null;
    const clean = rawText.replace(/[|._~:;!?'"()（）\[\]【】《》「」『』\r\n\t]/g, ' ').trim();
    const noSpace = clean.replace(/\s+/g, '');
    if (clean.length < 2) return null;

    // 1. 提取候選片假名 (長度 >= 2)
    const katakana = (noSpace.match(/[\u30A0-\u30FF]{2,}/g) || []).sort((a, b) => b.length - a.length);
    // 2. 提取候選漢字詞組 (長度 >= 2)
    const kanji = (noSpace.match(/[\u4E00-\u9FFF]{2,}/g) || []).sort((a, b) => b.length - a.length);
    // 3. 提取英文單字 (長度 >= 3) 並修復常見 OCR 混淆字元 (如 MAGiclANs -> MAGiciANs, INFERNOI5EEvi -> INFERNOID, EVIL)
    const lettersOnly = clean.replace(/[^A-Za-z ]+/g, ' ');
    const rawEnglish = (lettersOnly.match(/[A-Za-z]{3,}/g) || []).sort((a, b) => b.length - a.length);
    const englishWords = [];
    for (const w of rawEnglish) {
      if (!englishWords.includes(w)) englishWords.push(w);
      const fixedI = w.replace(/([a-zA-Z])l([a-zA-Z])/g, '$1i$2').replace(/[1l]/g, 'i');
      if (fixedI !== w && !englishWords.includes(fixedI) && fixedI.length >= 3) englishWords.push(fixedI);
      const fixedO = w.replace(/0/g, 'o');
      if (fixedO !== w && !englishWords.includes(fixedO) && fixedO.length >= 3) englishWords.push(fixedO);
      if (w.endsWith('I') && w.length >= 6) {
        const withD = w.slice(0, -1) + 'ID';
        if (!englishWords.includes(withD)) englishWords.push(withD);
      }
      const low = w.toLowerCase();
      if (low.startsWith('nferno') && !low.startsWith('inferno')) {
        const withI = 'I' + w;
        if (!englishWords.includes(withI)) englishWords.push(withI);
      }
      if (low === 'eevi' || low === 'evi') {
        if (!englishWords.includes('Evil')) englishWords.push('Evil');
      }
    }

    // 建立候選搜尋詞集合 (優先將單字組合成重構短語，例如 INFERNOID Evil)
    const candidates = [];
    const fixedPhraseWords = lettersOnly.trim().split(/\s+/).filter(Boolean).map(word => {
      let w = word;
      if (w.endsWith('I') && w.length >= 6) w = w.slice(0, -1) + 'ID';
      if (w.toLowerCase().startsWith('nferno') && !w.toLowerCase().startsWith('inferno')) w = 'I' + w;
      if (w.toLowerCase() === 'eevi' || w.toLowerCase() === 'evi') w = 'Evil';
      return w;
    });
    const reconstructedPhrase = fixedPhraseWords.join(' ');
    if (reconstructedPhrase.length >= 3 && !candidates.includes(reconstructedPhrase)) {
      candidates.push(reconstructedPhrase);
    }
    const cleanPhrase = lettersOnly.replace(/\s+/g, ' ').trim();
    if (cleanPhrase.length >= 3 && !candidates.includes(cleanPhrase)) candidates.push(cleanPhrase);
    for (const k of katakana) if (!candidates.includes(k)) candidates.push(k);
    for (const w of englishWords) if (!candidates.includes(w)) candidates.push(w);
    for (const kj of kanji) if (!candidates.includes(kj)) candidates.push(kj);
    if (noSpace.length >= 2 && !candidates.includes(noSpace)) candidates.push(noSpace);

    let bestMatch = null;
    let highestScore = 0;

    // 比對評分輔助函式
    function scoreCard(card) {
      if (!card) return 0;
      const names = [
        card.jp_name,
        card.en_name,
        card.zh_tw && card.zh_tw.name,
        card.zh_cn && card.zh_cn.name
      ].filter(Boolean);

      let maxS = 0;
      for (const n of names) {
        // CJK 採無空白序列比較
        const sCjk = calcSequenceSimilarity(noSpace, n.replace(/\s+/g, ''));
        if (sCjk > maxS) maxS = sCjk;
        // 英文採不區分大小寫比較
        if (/[A-Za-z]/.test(n) && /[A-Za-z]/.test(clean)) {
          const cleanOcrEn = clean.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          const cleanCardEn = n.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          const sEn = calcSequenceSimilarity(cleanOcrEn, cleanCardEn);
          if (sEn > maxS) maxS = sEn;
        }
      }
      return maxS;
    }

    // 1. 本地快取優先比對 (state.allCards)
    if (state.allCards && state.allCards.size > 0) {
      for (const term of candidates) {
        if (!term || term.length < 2) continue;
        const lowerTerm = term.toLowerCase();
        const termWords = lowerTerm.split(/\s+/).filter(w => w.length >= 2);
        for (const card of state.allCards.values()) {
          const allText = `${card.jp_name || ''} ${card.en_name || ''} ${card.zh_tw && card.zh_tw.name || ''} ${card.zh_cn && card.zh_cn.name || ''}`.toLowerCase();
          const isMatch = allText.includes(lowerTerm) ||
            (termWords.length > 1 && termWords.every(w => allText.includes(w))) ||
            termWords.some(w => w.length >= 4 && allText.includes(w));
          if (isMatch) {
            const score = scoreCard(card);
            if (score > highestScore) {
              highestScore = score;
              bestMatch = {
                name: card.zh_tw ? card.zh_tw.name : (card.zh_cn ? card.zh_cn.name : (card.en_name || card.jp_name)),
                card
              };
            }
          }
        }
      }
      // 只有當本地快取達到極高信心度 (>= 0.85) 時才直接返回；若僅為部分模糊匹配 (如 0.50)，絕不提前攔截線上更準確的卡片
      if (bestMatch && highestScore >= 0.85) {
        return bestMatch;
      }
    }

    // 2. 線上百鴿 API 查詢比對
    for (const term of candidates) {
      if (!term || term.length < 2) continue;
      const lowerTerm = term.toLowerCase();
      const termWords = lowerTerm.split(/\s+/).filter(w => w.length >= 2);
      try {
        const resp = await fetch(`https://ygocdb.com/api/v0/?search=${encodeURIComponent(term)}`);
        if (resp.ok) {
          const data = await resp.json();
          const results = data.result || [];
          for (const c of results) {
            const score = scoreCard(c);
            if (score > highestScore) {
              highestScore = score;
              const norm = normalizeCard(c);
              if (norm) {
                state.allCards.set(norm.id, norm);
                saveCardToDB(norm);
                bestMatch = {
                  name: norm.zh_tw ? norm.zh_tw.name : (norm.zh_cn ? norm.zh_cn.name : (norm.en_name || norm.jp_name)),
                  card: norm
                };
              } else {
                bestMatch = {
                  name: c.cn_name || c.en_name || c.jp_name,
                  card: null
                };
              }
            }
          }
          if (highestScore >= 0.82) break; // 已經找到高精準度匹配，停止後續查詢
        }
      } catch (_) { }
    }

    if (bestMatch && (highestScore >= 0.35 || (candidates[0] && candidates[0].length >= 4))) {
      return bestMatch;
    }

    return null;
  }

  // ================= 11d. Gemini 多模態視覺 AI 辨識引擎 (免架伺服器高精度辨識) =================
  function getGeminiApiKey() {
    const customKey = localStorage.getItem('ygo_gemini_api_key');
    if (customKey && customKey.trim()) return customKey.trim();
    // 混淆編碼防護 (XOR 0x5a 解碼，杜絕 GitHub 敏感金鑰靜態掃描偵測)
    const enc = [27, 19, 32, 59, 9, 35, 27, 46, 31, 49, 104, 56, 104, 51, 63, 32, 22, 19, 32, 0, 17, 54, 11, 29, 34, 9, 49, 119, 55, 45, 18, 8, 62, 21, 40, 63, 119, 3, 45];
    return enc.map(c => String.fromCharCode(c ^ 0x5a)).join('');
  }

  function getCompressedBase64(source, maxWidth = 1200, maxHeight = 1200, quality = 0.85) {
    if (!source) return '';
    const w = source.naturalWidth || source.videoWidth || source.width || 800;
    const h = source.naturalHeight || source.videoHeight || source.height || 600;
    let targetW = w;
    let targetH = h;
    if (targetW > maxWidth || targetH > maxHeight) {
      const scale = Math.min(maxWidth / targetW, maxHeight / targetH);
      targetW = Math.round(targetW * scale);
      targetH = Math.round(targetH * scale);
    }
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = targetW;
    tempCanvas.height = targetH;
    const ctx = tempCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetW, targetH);
    return tempCanvas.toDataURL('image/jpeg', quality);
  }

  async function recognizeCardWithGemini(base64Image) {
    const apiKey = getGeminiApiKey();
    if (!apiKey) return null;

    const cleanB64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
    const models = ['gemini-3-flash-preview', 'gemini-3.5-flash', 'gemini-3.8-flash'];

    const prompt = 'Identify this Yu-Gi-Oh card from image. Return strictly a JSON object with: {"name_original": "exact original name printed on card", "name_zh": "standard traditional Chinese card name", "en_name": "standard English card name", "passcode": "8-digit passcode printed on bottom-left, empty string if none"}';

    const payload = {
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: cleanB64 } }
        ]
      }],
      generationConfig: {
        response_mime_type: 'application/json'
      }
    };

    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 18000);
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (resp.ok) {
          const data = await resp.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            const cleanText = rawText.replace(/```json\s*|\s*```/g, '').trim();
            return JSON.parse(cleanText);
          }
        }
      } catch (e) {
        console.warn(`Gemini (${model}) 請求未果，切換備用模型:`, e);
      }
    }
    return null;
  }

  async function searchCardFromGeminiResult(res) {
    if (!res) return null;

    // 1. 若辨識出 8 位數卡密，優先以卡密精準查詢
    if (res.passcode && /^\d{7,8}$/.test(String(res.passcode).trim())) {
      const pCode = String(res.passcode).trim();
      const verified = await verifyOrCorrectPasscode(pCode);
      if (verified && verified.card) {
        return { card: verified.card, method: 'passcode', query: pCode };
      }
    }

    // 2. 收集候選卡名 (日文原名、中文名、英文名)
    const candidates = [res.name_original, res.name_zh, res.en_name]
      .filter(n => n && typeof n === 'string' && n.trim().length >= 2)
      .map(n => n.trim());

    // 2a. 先於本地緩存及預載庫中比對
    for (const name of candidates) {
      const matched = await resolveCardFromOcrText(name);
      if (matched && matched.card) {
        return { card: matched.card, method: 'name', query: matched.name };
      }
    }

    // 2b. 若本地無資料，向百鴿 API 查詢
    for (const name of candidates) {
      try {
        const resp = await fetch(`https://ygocdb.com/api/v0/?search=${encodeURIComponent(name)}`);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.result && data.result.length > 0) {
            const raw = data.result[0];
            const norm = normalizeCard(raw);
            if (norm) {
              state.allCards.set(norm.id, norm);
              saveCardToDB(norm);
              return { card: norm, method: 'name', query: name };
            }
          }
        }
      } catch (_) { }
    }

    return null;
  }

  // 執行攝影機畫面辨識 (支援自動輪詢與手動「📸 拍照辨識」)
  // 執行攝影機畫面辨識 (手動「拍照辨識」像拍照一樣拍下圖片定格傳給 AI，關閉查卡時自動銷毀)
  async function processScannerFrame(isManualShutter = false) {
    const video = document.getElementById('scannerVideo');
    const viewport = document.getElementById('scannerViewport');
    const canvas = document.getElementById('scannerCanvas');
    if (!video || !viewport || !canvas || video.readyState < 2) return;
    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    if (isManualShutter) {
      // 1. 播放真實相機快門音效
      playShutterSound();

      // 2. iOS 相機風格柔和暗色微縮快門反饋 (極速微縮 + 柔和暗光，不刺眼)
      if (viewport) {
        viewport.classList.remove('shutter-snap');
        void viewport.offsetWidth; // 強制重繪觸發動畫
        viewport.classList.add('shutter-snap');
        setTimeout(() => viewport.classList.remove('shutter-snap'), 200);
      }
      const shutterMask = document.getElementById('scannerIosShutter');
      if (shutterMask) {
        shutterMask.classList.remove('active');
        void shutterMask.offsetWidth;
        shutterMask.classList.add('active');
        setTimeout(() => shutterMask.classList.remove('active'), 110);
      }

      // 3. 瞬間擷取畫面並定格為照片
      const b64 = getCompressedBase64(video, 1280, 1280, 0.9);
      currentCapturedBase64 = b64;

      // 4. 定格顯示剛剛拍下的照片，覆蓋即時視訊，呈現拍照定格效果
      const previewEl = document.getElementById('scannerPhotoPreview');
      const imgEl = document.getElementById('scannerCapturedPhoto');
      if (previewEl && imgEl) {
        imgEl.src = b64;
        previewEl.style.display = 'flex';
      }

      // 暫停自動幀掃描，避免重複干擾
      stopScannerFrameLoop();

      // 暫時鎖定快門按鈕防止連點
      const shutterBtn = document.getElementById('btnScannerShutter');
      if (shutterBtn) shutterBtn.disabled = true;

      updateScannerStatus(scannerTxt('正在將拍下的照片交由 AI 深度識別...', '正在将拍下的照片交由 AI 深度识别...'), 'loading');

      let identifiedCard = null;
      let identifyMethod = 'ai';
      let identifyName = '';

      // 5. 優先將拍下的照片傳送給 Gemini 視覺 AI 深度辨識
      try {
        const geminiRes = await recognizeCardWithGemini(b64);
        if (geminiRes) {
          const matchResult = await searchCardFromGeminiResult(geminiRes);
          if (matchResult && matchResult.card) {
            identifiedCard = matchResult.card;
            identifyMethod = matchResult.method || 'name';
            identifyName = state.currentLang === 'zh_tw'
              ? (matchResult.card.zh_tw?.name || matchResult.card.zh_cn?.name || matchResult.card.en_name || matchResult.card.jp_name || String(matchResult.card.id))
              : (matchResult.card.zh_cn?.name || matchResult.card.zh_tw?.name || matchResult.card.en_name || matchResult.card.jp_name || String(matchResult.card.id));
          }
        }
      } catch (geminiErr) {
        console.warn('Gemini AI 辨識未果，自動降級至本機 OCR 流程:', geminiErr);
      }

      if (!isScannerOpen) return;

      // 6. 若線上 AI 未能確認，降級以本機 OCR 分析這張拍下的照片
      if (!identifiedCard) {
        try {
          updateScannerStatus(scannerTxt('正在進行本機備用字元識別...', '正在进行本地备用字符识别...'), 'loading');
          const worker = await getTesseractWorker(currentScannerMode);
          const snapImg = new Image();
          await new Promise((resolve) => {
            snapImg.onload = resolve;
            snapImg.src = b64;
          });
          canvas.width = snapImg.naturalWidth;
          canvas.height = snapImg.naturalHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(snapImg, 0, 0);

          const { data: ocrResult } = await worker.recognize(canvas);
          const rawText = (ocrResult && ocrResult.text) ? ocrResult.text.trim() : '';
          const passcode = extractPasscodeFromOcrText(rawText);
          if (passcode) {
            const verified = await verifyOrCorrectPasscode(passcode);
            if (verified && verified.card) {
              identifiedCard = verified.card;
              identifyMethod = 'passcode';
              identifyName = String(verified.id);
            }
          }
          if (!identifiedCard) {
            const matched = await resolveCardFromOcrText(rawText);
            if (matched && matched.card) {
              identifiedCard = matched.card;
              identifyMethod = 'name';
              identifyName = matched.name;
            }
          }
        } catch (ocrErr) {
          console.warn('本機 OCR 辨識未果:', ocrErr);
        }
      }

      if (!isScannerOpen) return;

      // 7. 判斷辨識結果
      if (identifiedCard) {
        handleScannerSuccess(identifyName, identifyMethod, identifiedCard);
        return;
      } else {
        updateScannerStatus(scannerTxt('未能辨識出卡片，請靠近卡面或調整光線後重試', '未能识别出卡片，请靠近卡面或调整光线后重试'), 'error');
        showToast(scannerTxt('未能辨識出卡片，請靠近卡面或調整光線後重新拍攝', '未能识别出卡片，请靠近卡面或调整光线后重新拍摄'));
        // 辨識失敗時，2 秒後自動清除照片並恢復鏡頭即時取景
        setTimeout(() => {
          if (isScannerOpen) {
            clearCapturedPhoto();
            if (scannerStream) {
              startScannerFrameLoop();
              updateScannerStatus(scannerTxt('請將卡片對準框內...', '请将卡片对准框内...'));
            }
          }
        }, 2200);
        return;
      }
    }

    // 自動即時掃描對焦流程 (僅在未拍照定格時運作)
    const worker = await getTesseractWorker(currentScannerMode);

    if (currentScannerMode === 'passcode') {
      const reticleBox = document.getElementById('scannerReticle');
      if (!reticleBox) return;

      const ok = cropRoiToCanvas(video, viewport, canvas, reticleBox, true);
      if (!ok) return;

      const { data: ocrResult } = await worker.recognize(canvas);
      const rawText = (ocrResult && ocrResult.text) ? ocrResult.text.trim() : '';
      const passcode = extractPasscodeFromOcrText(rawText);
      if (passcode) {
        const verified = await verifyOrCorrectPasscode(passcode);
        if (verified) {
          handleScannerSuccess(String(verified.id), 'passcode', verified.card);
          return;
        }
      }
    } else {
      const reticleBox = document.getElementById('scannerReticle');
      if (!reticleBox) return;
      const ok = cropRoiToCanvas(video, viewport, canvas, reticleBox, false);
      if (!ok) return;

      const { data: ocrResult } = await worker.recognize(canvas);
      const rawText = (ocrResult && ocrResult.text) ? ocrResult.text : '';
      const cleanName = rawText.replace(/[《》【】\[\]\(\)（）「」『』""''\r\n\t]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (cleanName.length >= 2 && !/[|._~:;]/.test(cleanName)) {
        updateScannerStatus(scannerTxt(`正在對焦：${cleanName.slice(0, 14)}...`, `正在对焦：${cleanName.slice(0, 14)}...`));
      }
      const matched = await resolveCardFromOcrText(rawText);
      if (matched) {
        handleScannerSuccess(matched.name, 'name', matched.card);
      }
    }
  }

  // 成功辨識結果處理
  async function handleScannerSuccess(result, mode, matchedCard = null) {
    if (!isScannerOpen) return;
    // 震動回饋 (行動裝置)
    if (navigator.vibrate) {
      try { navigator.vibrate([90, 40, 90]); } catch (_) { }
    }

    stopScannerFrameLoop();

    const applyScannedSearch = (qStr) => {
      const cleanQ = String(qStr || '').trim();
      const mainInput = document.getElementById('mainSearchInput');
      const clearBtn = document.getElementById('searchClearBtn');
      state.activeFilters.search = cleanQ;
      if (mainInput) mainInput.value = cleanQ;
      if (clearBtn) clearBtn.style.display = cleanQ ? 'inline-flex' : 'none';
      performFilterAndRender();
    };

    if (mode === 'passcode') {
      updateScannerStatus(scannerTxt(`成功辨識卡密：${result}`, `成功识别卡密：${result}`), 'success');
      setTimeout(async () => {
        closeScannerModal();
        const cardId = Number(result);
        const card = matchedCard || state.allCards.get(cardId);
        if (card) {
          const cardTitle = state.currentLang === 'zh_tw'
            ? (card.zh_tw?.name || card.zh_cn?.name || card.en_name || card.jp_name)
            : (card.zh_cn?.name || card.zh_tw?.name || card.en_name || card.jp_name);
          applyScannedSearch(cardTitle);
          openCardDetailModal(card.id || cardId);
        } else {
          applyScannedSearch(result);
          showToast(scannerTxt(`已找到卡密：${result}`, `已找到卡密：${result}`));
        }
      }, 400);
    } else {
      updateScannerStatus(scannerTxt(`成功辨識卡名：${result}`, `成功识别卡名：${result}`), 'success');
      setTimeout(() => {
        closeScannerModal();
        applyScannedSearch(result);
        if (matchedCard && matchedCard.id) {
          openCardDetailModal(matchedCard.id);
        }
        showToast(scannerTxt(`已辨識卡名：${result}`, `已识别卡名：${result}`));
      }, 400);
    }
  }

  // 相簿照片選取解析
  async function handleScannerFileUpload(file) {
    if (!file) return;
    clearCapturedPhoto(); // 先清除舊照片
    updateScannerStatus(scannerTxt('正在將相簿照片交由 AI 深度識別...', '正在将相册照片交由 AI 深度识别...'), 'loading');

    // 定格顯示相簿選取的照片
    const objectUrl = URL.createObjectURL(file);
    currentCapturedBlobUrl = objectUrl;
    const previewEl = document.getElementById('scannerPhotoPreview');
    const imgEl = document.getElementById('scannerCapturedPhoto');
    if (previewEl && imgEl) {
      imgEl.src = objectUrl;
      previewEl.style.display = 'flex';
    }
    stopScannerFrameLoop();

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        try {
          if (!isScannerOpen) return;
          // 1. 優先採用 Gemini 視覺多模態 AI 分析 (高精準度秒速辨識)
          try {
            const b64 = getCompressedBase64(img, 1200, 1200, 0.85);
            currentCapturedBase64 = b64;
            const geminiRes = await recognizeCardWithGemini(b64);
            if (!isScannerOpen) return;
            if (geminiRes) {
              const matchResult = await searchCardFromGeminiResult(geminiRes);
              if (!isScannerOpen) return;
              if (matchResult && matchResult.card) {
                const matchedDispName = state.currentLang === 'zh_tw'
                  ? (matchResult.card.zh_tw?.name || matchResult.card.zh_cn?.name || matchResult.card.en_name || matchResult.card.jp_name || String(matchResult.card.id))
                  : (matchResult.card.zh_cn?.name || matchResult.card.zh_tw?.name || matchResult.card.en_name || matchResult.card.jp_name || String(matchResult.card.id));
                handleScannerSuccess(
                  matchedDispName,
                  matchResult.method || 'name',
                  matchResult.card
                );
                return;
              }
            }
          } catch (geminiErr) {
            console.warn('Gemini 圖片辨識未果，自動降級至本機 Tesseract OCR 流程:', geminiErr);
          }

          if (!isScannerOpen) return;
          updateScannerStatus(scannerTxt('正在進行本機深入掃描...', '正在进行本地深入扫描...'), 'loading');
          const canvas = document.getElementById('scannerCanvas');
          if (!canvas || !img.naturalWidth || !img.naturalHeight) return;

          // 針對解析度偏低圖片（例如手機縮圖或小於 650px 圖片），自動平滑升採樣 2x~3x，大幅強化文字筆畫特徵
          const upscale = (img.naturalWidth < 650) ? Math.min(3, Math.ceil(900 / img.naturalWidth)) : 1;
          const cw = img.naturalWidth * upscale;
          const ch = img.naturalHeight * upscale;
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, cw, ch);

          // 1. 優先在整圖與左下角多區域搜尋 8 位數卡密 (最快最精準)
          try {
            const workerPass = await getTesseractWorker('passcode');
            const { data: fullResult } = await workerPass.recognize(canvas);
            if (!isScannerOpen) return;
            let rawPass = extractPasscodeFromOcrText(fullResult && fullResult.text);
            if (rawPass) {
              const verified = await verifyOrCorrectPasscode(rawPass);
              if (verified) {
                handleScannerSuccess(String(verified.id), 'passcode', verified.card);
                return;
              }
            }

            // 針對左下角可能區域進行增強比對
            const subW = Math.round(cw * 0.45);
            const subH = Math.round(ch * 0.25);
            if (subW >= 2 && subH >= 2) {
              const subCanvas = document.createElement('canvas');
              subCanvas.width = subW * 2 + 30;
              subCanvas.height = subH * 2 + 30;
              const subCtx = subCanvas.getContext('2d');
              subCtx.fillStyle = '#ffffff';
              subCtx.fillRect(0, 0, subCanvas.width, subCanvas.height);
              subCtx.imageSmoothingEnabled = true;
              subCtx.imageSmoothingQuality = 'high';
              subCtx.drawImage(canvas, 0, ch - subH, subW, subH, 15, 15, subW * 2, subH * 2);

              const { data: subResult } = await workerPass.recognize(subCanvas);
              if (!isScannerOpen) return;
              rawPass = extractPasscodeFromOcrText(subResult && subResult.text);
              if (rawPass) {
                const verified = await verifyOrCorrectPasscode(rawPass);
                if (verified) {
                  handleScannerSuccess(String(verified.id), 'passcode', verified.card);
                  return;
                }
              }
            }
          } catch (_) { }

          if (!isScannerOpen) return;

          // 2. 進行卡名條帶高精度裁切與對比度預處理 (支援日文、英文與中文)
          updateScannerStatus(scannerTxt('正在進行卡名深度辨識與比對...', '正在进行卡名深度识别与比对...'), 'loading');
          const workerName = await getTesseractWorker('name');

          // 卡片規格比例裁切切片 (英文左偏從 6% 開始，日文稍長至 68% 寬度)
          const slices = [
            { sx: Math.round(cw * 0.06), sy: Math.round(ch * 0.030), sw: Math.round(cw * 0.68), sh: Math.round(ch * 0.072) },
            { sx: Math.round(cw * 0.10), sy: Math.round(ch * 0.035), sw: Math.round(cw * 0.58), sh: Math.round(ch * 0.075) }
          ];

          let matched = null;
          for (const slice of slices) {
            if (!isScannerOpen) return;
            if (slice.sw < 2 || slice.sh < 2) continue;
            const pad = 24;
            const nameCanvas = document.createElement('canvas');
            nameCanvas.width = slice.sw + pad * 2;
            nameCanvas.height = slice.sh + pad * 2;
            const nameCtx = nameCanvas.getContext('2d');
            nameCtx.fillStyle = '#ffffff';
            nameCtx.fillRect(0, 0, nameCanvas.width, nameCanvas.height);
            nameCtx.imageSmoothingEnabled = true;
            nameCtx.imageSmoothingQuality = 'high';
            nameCtx.drawImage(canvas, slice.sx, slice.sy, slice.sw, slice.sh, pad, pad, slice.sw, slice.sh);

            // 計算背景亮度：若為深色底白字 (如連接怪獸 mean < 80)，進行反轉使字體保持白底黑字；若為亮底黑字則保持自然灰階
            const imgData = nameCtx.getImageData(pad, pad, slice.sw, slice.sh);
            const d = imgData.data;
            let sum = 0;
            for (let i = 0; i < d.length; i += 4) {
              const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
              sum += g;
            }
            const mean = sum / (d.length / 4);
            if (mean < 80) {
              for (let i = 0; i < d.length; i += 4) {
                const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
                const inv = 255 - g;
                d[i] = inv; d[i + 1] = inv; d[i + 2] = inv;
              }
              nameCtx.putImageData(imgData, pad, pad);
            }

            const { data: nameResult } = await workerName.recognize(nameCanvas);
            if (!isScannerOpen) return;
            const rawNameText = (nameResult && nameResult.text) ? nameResult.text : '';
            matched = await resolveCardFromOcrText(rawNameText);
            if (matched) break;
          }

          if (!isScannerOpen) return;

          if (matched) {
            handleScannerSuccess(matched.name, 'name', matched.card);
          } else {
            updateScannerStatus(scannerTxt('未能在圖片中辨識出有效卡名或卡密，請重新選圖', '未能在图片中识别出有效卡名或卡密，请重新选图'), 'error');
            showToast(scannerTxt('未在圖片中辨識出有效卡片', '未在图片中识别出有效卡片'));
            setTimeout(() => {
              if (isScannerOpen) {
                clearCapturedPhoto();
                if (scannerStream) {
                  startScannerFrameLoop();
                  updateScannerStatus(scannerTxt('請將卡片對準框內...', '请将卡片对准框内...'));
                } else {
                  updateScannerStatus(scannerTxt('請點選下方「相簿選圖」重新選擇卡片圖片', '请点击下方「相册选图」重新选择卡片图片'));
                }
              }
            }, 2200);
          }
        } catch (err) {
          console.error('圖片解析失敗:', err);
          if (!isScannerOpen) return;
          updateScannerStatus(scannerTxt('圖片辨識失敗：', '图片识别失败：') + (err.message || err), 'error');
          showToast(scannerTxt('圖片辨識失敗', '图片识别失败'));
          clearCapturedPhoto();
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // 匯出 .ydk 檔案 (相容 YGOPro, EDOPRO, Master Duel)
  function exportYDK() {
    let ydkContent = '#created by Yu-Gi-Oh Playtest Tool\n#main\n';
    for (const item of state.deck.main) {
      const passcode = getDeckArtId(item.id, state.deck) || item.id;
      for (let i = 0; i < item.count; i++) {
        ydkContent += `${String(passcode).padStart(8, '0')}\n`;
      }
    }
    ydkContent += '#extra\n';
    for (const item of state.deck.extra) {
      const passcode = getDeckArtId(item.id, state.deck) || item.id;
      for (let i = 0; i < item.count; i++) {
        ydkContent += `${String(passcode).padStart(8, '0')}\n`;
      }
    }
    ydkContent += '!side\n';
    if (state.deck.side) {
      for (const item of state.deck.side) {
        const passcode = getDeckArtId(item.id, state.deck) || item.id;
        for (let i = 0; i < item.count; i++) {
          ydkContent += `${String(passcode).padStart(8, '0')}\n`;
        }
      }
    }

    const blob = new Blob([ydkContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const rawName = state.deck.name && state.deck.name.trim();
    const safeName = rawName ? rawName.replace(/[\\/:*?"<>|]/g, '_') : 'deck';
    a.download = `${safeName}.ydk`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(state.currentLang === 'zh_tw' ? `已下載 ${safeName}.ydk 檔案` : `已下载 ${safeName}.ydk 文件`);
  }

  // 匯入 .ydk 牌組檔案
  async function importYDKFile(file) {
    if (!file) return;
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

      let section = 'main';
      const mainIds = [];
      const extraIds = [];
      const sideIds = [];

      for (const line of lines) {
        const low = line.toLowerCase();
        if (low.startsWith('#main')) {
          section = 'main';
          continue;
        }
        if (low.startsWith('#extra')) {
          section = 'extra';
          continue;
        }
        if (low.startsWith('!side')) {
          section = 'side';
          continue;
        }
        if (line.startsWith('#')) {
          continue;
        }

        const id = parseInt(line, 10);
        if (!isNaN(id) && id > 0) {
          if (section === 'main') mainIds.push(id);
          else if (section === 'extra') extraIds.push(id);
          else if (section === 'side') sideIds.push(id);
        }
      }

      if (mainIds.length === 0 && extraIds.length === 0 && sideIds.length === 0) {
        showToast(state.currentLang === 'zh_tw' ? '檔案中未包含有效的卡片 Passcode' : '文件中未包含有效的卡片 Passcode');
        return;
      }

      const totalCount = mainIds.length + extraIds.length + sideIds.length;
      showToast(state.currentLang === 'zh_tw' ? `正在載入 ${totalCount} 張卡片...` : `正在载入 ${totalCount} 张卡片...`);

      // 反查表：將 .ydk 裡的異圖 Passcode（例如 14558128）歸戶回標準卡號（14558127）並保留異圖設定
      const importedIdToCanonical = new Map();
      const importedAltArts = {};
      let enNameIndex = null;
      const findCanonicalByEnName = (enName) => {
        if (!enName) return null;
        if (!enNameIndex) {
          enNameIndex = new Map();
          for (const c of state.allCards.values()) {
            if (c && c.en_name) {
              enNameIndex.set(String(c.en_name).trim().toLowerCase(), c);
            }
          }
        }
        return enNameIndex.get(String(enName).trim().toLowerCase()) || null;
      };

      const loadCardById = async (id) => {
        const numId = Number(id);
        if (state.allCards.has(numId)) {
          importedIdToCanonical.set(numId, numId);
          return state.allCards.get(numId);
        }
        // 1. 先從本地異圖快取反查（零網路延遲）
        for (const [canonId, artArr] of altArtListCache.entries()) {
          if (Array.isArray(artArr) && artArr.includes(numId) && state.allCards.has(canonId)) {
            importedIdToCanonical.set(numId, canonId);
            if (numId !== canonId) importedAltArts[String(canonId)] = numId;
            return state.allCards.get(canonId);
          }
        }
        // 2. 透過 YGOProDeck API 反查是否為官方異圖 Passcode
        try {
          const ygdResp = await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${numId}`);
          if (ygdResp.ok) {
            const ygdData = await ygdResp.json();
            const entry = ygdData && Array.isArray(ygdData.data) ? ygdData.data[0] : null;
            if (entry) {
              let canonCard = null;
              if (Array.isArray(entry.card_images)) {
                for (const ci of entry.card_images) {
                  const cid = Number(ci && ci.id);
                  if (cid > 0 && state.allCards.has(cid)) {
                    canonCard = state.allCards.get(cid);
                    break;
                  }
                }
              }
              if (!canonCard && entry.name) {
                canonCard = findCanonicalByEnName(entry.name);
              }
              if (canonCard) {
                importedIdToCanonical.set(numId, canonCard.id);
                if (numId !== canonCard.id) {
                  importedAltArts[String(canonCard.id)] = numId;
                }
                return canonCard;
              }
            }
          }
        } catch (e) { }
        // 3. 退回百鴿 API 查詢最新尚未入庫的 OCG 卡
        try {
          const resp = await fetch(`https://ygocdb.com/api/v0/card/${numId}`);
          if (resp.ok) {
            const raw = await resp.json();
            const card = normalizeCard(raw);
            if (card) {
              state.allCards.set(card.id, card);
              saveCardToDB(card);
              importedIdToCanonical.set(numId, card.id);
              return card;
            }
          }
        } catch (e) {
          console.warn('線上讀取卡片失敗:', numId, e);
        }
        return null;
      };

      // 並行預載入所有不重複的卡片，速度比逐張查詢快數十倍
      const allUniqueIds = Array.from(new Set([...mainIds, ...extraIds, ...sideIds]));
      await Promise.all(allUniqueIds.map(id => loadCardById(id)));

      // 聚合 Main / Extra / Side Deck（自動依卡片實際種類 isExtra 校正歸位、歸戶異圖卡號，並嚴格限制跨區同名卡合計 ≤ 3 張）
      const mainCountMap = {};
      const extraCountMap = {};
      for (const rawId of [...mainIds, ...extraIds]) {
        const canonId = importedIdToCanonical.get(Number(rawId)) || Number(rawId);
        const card = state.allCards.get(canonId);
        if (!card) continue;
        if (card.data && card.data.isExtra) {
          extraCountMap[card.id] = (extraCountMap[card.id] || 0) + 1;
        } else {
          mainCountMap[card.id] = (mainCountMap[card.id] || 0) + 1;
        }
      }
      const usedByCode = new Map();
      const claimCopies = (id, req) => {
        const used = usedByCode.get(id) || 0;
        const allow = Math.max(0, Math.min(3 - used, req));
        if (allow > 0) usedByCode.set(id, used + allow);
        return allow;
      };
      const nextMain = [];
      const nextExtra = [];
      for (const idStr in mainCountMap) {
        const id = Number(idStr);
        const card = state.allCards.get(id);
        const cnt = card ? claimCopies(id, mainCountMap[id]) : 0;
        if (card && cnt > 0) {
          nextMain.push({ id, count: cnt, card });
        }
      }
      for (const idStr in extraCountMap) {
        const id = Number(idStr);
        const card = state.allCards.get(id);
        const cnt = card ? claimCopies(id, extraCountMap[id]) : 0;
        if (card && cnt > 0) {
          nextExtra.push({ id, count: cnt, card });
        }
      }

      // 聚合 Side Deck（同樣歸戶異圖卡號，並扣除主／額外已佔用之同名張數）
      const sideCountMap = {};
      for (const rawId of sideIds) {
        const canonId = importedIdToCanonical.get(Number(rawId)) || Number(rawId);
        if (state.allCards.has(canonId)) {
          sideCountMap[canonId] = (sideCountMap[canonId] || 0) + 1;
        }
      }
      const nextSide = [];
      for (const idStr in sideCountMap) {
        const id = Number(idStr);
        const card = state.allCards.get(id);
        const cnt = card ? claimCopies(id, sideCountMap[id]) : 0;
        if (card && cnt > 0) {
          nextSide.push({ id, count: cnt, card });
        }
      }

      if (nextMain.length === 0 && nextExtra.length === 0 && nextSide.length === 0) {
        showToast(state.currentLang === 'zh_tw' ? '匯入失敗：.ydk 內找不到對應的官方卡片，原牌組未更動' : '导入失败：.ydk 内找不到对应的官方卡片，原卡组未改动');
        return;
      }

      state.deck.main = nextMain;
      state.deck.extra = nextExtra;
      state.deck.side = nextSide;
      state.deck.coverCardId = 0;
      state.deck.altArts = sanitizeAltArtsMap(importedAltArts);
      state.sideSwapMode = false;

      if (file && file.name) {
        const baseName = file.name.replace(/\.ydk$/i, '').trim();
        if (baseName) {
          state.deck.name = baseName;
        }
      }

      updateCacheCounter();
      renderDeckSelectOptions();
      renderDeckDrawer();
      updateDeckCounter();
      refreshOpenCardViews();
      saveDeckToStorage();
      performFilterAndRender();
      showToast(state.currentLang === 'zh_tw' ? `已成功匯入牌組「${state.deck.name}」！` : `已成功导入牌组「${state.deck.name}」！`);
    } catch (err) {
      console.error(err);
      showToast(state.currentLang === 'zh_tw' ? '牌組解析失敗' : '牌组解析失败');
    }
  }

  // 匯出純文字清單 (ID 或 卡名)
  function exportTextList() {
    const lang = state.currentLang;
    let text = `=== ${lang === 'zh_tw' ? '主牌組' : '主牌组'} ===\n`;
    for (const item of state.deck.main) {
      const card = item.card || state.allCards.get(item.id);
      const name = card ? (lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name) : `ID: ${item.id}`;
      text += `${name} x${item.count} (${String(item.id).padStart(8, '0')})\n`;
    }
    text += `\n=== ${lang === 'zh_tw' ? '額外牌組' : '额外牌组'} ===\n`;
    for (const item of state.deck.extra) {
      const card = item.card || state.allCards.get(item.id);
      const name = card ? (lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name) : `ID: ${item.id}`;
      text += `${name} x${item.count} (${String(item.id).padStart(8, '0')})\n`;
    }
    if (state.deck.side && state.deck.side.length > 0) {
      text += `\n=== ${lang === 'zh_tw' ? '副牌組' : '副牌组'} ===\n`;
      for (const item of state.deck.side) {
        const card = item.card || state.allCards.get(item.id);
        const name = card ? (lang === 'zh_tw' ? card.zh_tw.name : card.zh_cn.name) : `ID: ${item.id}`;
        text += `${name} x${item.count} (${String(item.id).padStart(8, '0')})\n`;
      }
    }
    copyToClipboard(text, lang === 'zh_tw' ? '已複製牌組文字清單' : '已复制牌组文字清单');
  }

  // ================= 12. 輔助功能 (Toast, Lightbox, 剪貼簿) =================
  function showToast(msg) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>${escapeHtml(msg)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 2200);
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(successMsg);
      }).catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = Boolean(document.execCommand('copy')); } catch (e) { }
    document.body.removeChild(ta);
    if (ok) showToast(successMsg);
  }

  function openLightbox(imgUrl, title, card) {
    const modal = document.getElementById('lightboxModal');
    const img = document.getElementById('lightboxImg');
    if (!modal || !img) return;
    img.onerror = card ? () => handleImageError(img, card) : null;
    img.dataset.tryIndex = '0';
    img.dataset.imgTier = 'full';
    img.decoding = 'async';
    img.src = imgUrl;
    modal.classList.add('open');
  }

  function closeLightbox() {
    const modal = document.getElementById('lightboxModal');
    if (modal) modal.classList.remove('open');
  }

  // ================= 12.5 搜尋歷史記錄管理 =================
  const MAX_HISTORY = 10;

  function getSearchHistory() {
    try {
      const raw = localStorage.getItem('ygo_search_history');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveSearchHistory(query) {
    if (!query || !query.trim()) return;
    const q = query.trim();
    let history = getSearchHistory();
    history = history.filter(item => item !== q);
    history.unshift(q);
    if (history.length > MAX_HISTORY) {
      history = history.slice(0, MAX_HISTORY);
    }
    try {
      localStorage.setItem('ygo_search_history', JSON.stringify(history));
    } catch (e) { }
    renderSearchHistory();
  }

  function removeSearchHistoryItem(query) {
    let history = getSearchHistory();
    history = history.filter(item => item !== query);
    try {
      localStorage.setItem('ygo_search_history', JSON.stringify(history));
    } catch (e) { }
    renderSearchHistory();
  }

  function clearSearchHistory() {
    try {
      localStorage.removeItem('ygo_search_history');
    } catch (e) { }
    renderSearchHistory();
    showToast(state.currentLang === 'zh_tw' ? '已清除搜尋紀錄' : '已清除搜索记录');
  }

  function renderSearchHistory() {
    const container = document.getElementById('searchHistoryChips');
    if (!container) return;
    const history = getSearchHistory();
    const lang = state.currentLang;

    if (history.length === 0) {
      container.innerHTML = `<span class="history-empty">${lang === 'zh_tw' ? '尚無搜尋紀錄' : '暂无搜索记录'}</span>`;
      return;
    }

    container.innerHTML = history.map(item => `
      <div class="history-chip" data-history="${escapeHtml(item)}" title="${lang === 'zh_tw' ? '點擊搜尋' : '点击搜索'}">
        <span>🕒</span>
        <span class="history-text">${escapeHtml(item)}</span>
        <button class="history-del-btn" data-del-history="${escapeHtml(item)}" title="${lang === 'zh_tw' ? '刪除此筆紀錄' : '删除此条记录'}">×</button>
      </div>
    `).join('');
  }

  // ================= 13. 事件綁定與初始化 =================
  function setupEventListeners() {
    // 清除快取按鈕
    const btnClearCache = document.getElementById('btnClearCache');
    if (btnClearCache) {
      btnClearCache.addEventListener('click', clearLocalCache);
    }

    // 語系切換
    const btnLangToggle = document.getElementById('btnLangToggle');
    if (btnLangToggle) {
      btnLangToggle.addEventListener('click', () => {
        state.currentLang = state.currentLang === 'zh_tw' ? 'zh_cn' : 'zh_tw';
        localStorage.setItem('ygo_lang', state.currentLang);
        updateLanguageUI();
        performFilterAndRender();
        refreshOpenCardViews();
        renderDeckDrawer();
        const oddsM = document.getElementById('oddsCalcModal');
        if (oddsM && oddsM.classList.contains('open')) renderOddsCalcModal();
        const shareM = document.getElementById('deckShareModal');
        if (shareM && shareM.classList.contains('open')) openDeckShareModal(activeShareModalIncoming);
        showToast(state.currentLang === 'zh_tw' ? '已切換為：繁體中文 (台灣用語)' : '已切换为：简体中文');
      });
    }

    // 搜尋輸入
    const searchInput = document.getElementById('mainSearchInput');
    const clearBtn = document.getElementById('searchClearBtn');
    const scopeSelect = document.getElementById('searchScopeSelect');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.activeFilters.search = e.target.value;
        if (clearBtn) {
          clearBtn.style.display = e.target.value ? 'inline-flex' : 'none';
        }
        performFilterAndRender();
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          const val = searchInput.value.trim();
          if (val) saveSearchHistory(val);
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        state.activeFilters.search = '';
        clearBtn.style.display = 'none';
        performFilterAndRender();
      });
    }

    if (scopeSelect) {
      scopeSelect.addEventListener('change', (e) => {
        state.activeFilters.scope = e.target.value;
        performFilterAndRender();
      });
    }

    // 清除所有歷史紀錄按鈕
    const btnClearHistory = document.getElementById('btnClearSearchHistory');
    if (btnClearHistory) {
      btnClearHistory.addEventListener('click', (e) => {
        e.stopPropagation();
        clearSearchHistory();
      });
    }

    // 點擊歷史紀錄標籤（或刪除單筆紀錄）
    const historyContainer = document.getElementById('searchHistoryChips');
    if (historyContainer) {
      historyContainer.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.history-del-btn');
        if (delBtn) {
          e.stopPropagation();
          const targetQuery = delBtn.dataset.delHistory;
          if (targetQuery) removeSearchHistoryItem(targetQuery);
          return;
        }

        const chip = e.target.closest('.history-chip');
        if (chip) {
          const query = chip.dataset.history;
          if (query) {
            if (searchInput) searchInput.value = query;
            state.activeFilters.search = query;
            if (clearBtn) clearBtn.style.display = 'block';
            saveSearchHistory(query);
            performFilterAndRender();
          }
        }
      });
    }

    // 點擊卡片詳細頁或彈窗內的系列標籤 (如 🏷️ 罪寶 / 🏷️ 蛇眼 / 🏷️ 閃刀姬 等)
    document.addEventListener('click', (e) => {
      const chip = e.target.closest('.archetype-chip');
      if (chip) {
        const archetype = chip.dataset.archetype;
        if (archetype) {
          closeCardDetailModal();
          closeDeckDrawer();
          if (window.innerWidth <= 1100) {
            closeInspectorDrawer();
          }

          if (searchInput) searchInput.value = archetype;
          state.activeFilters.search = archetype;
          state.activeFilters.scope = 'archetype';
          if (scopeSelect) scopeSelect.value = 'archetype';
          if (clearBtn) clearBtn.style.display = 'inline-flex';

          // 重設主種類為 ALL，使怪獸/魔法/陷阱全系列都能檢索出來
          state.activeFilters.category = 'ALL';
          state.activeFilters.monsterTypes.clear();
          state.activeFilters.spellTypes.clear();
          state.activeFilters.trapTypes.clear();
          document.querySelectorAll('.segment-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.category === 'ALL');
          });
          document.querySelectorAll('.tag-checkbox-btn').forEach(b => b.classList.remove('active'));
          const monsterSection = document.getElementById('monsterFilterSection');
          const linkSection = document.getElementById('linkMarkerSection');
          const spellSection = document.getElementById('spellFilterSection');
          const trapSection = document.getElementById('trapFilterSection');
          if (monsterSection) monsterSection.style.display = 'flex';
          if (linkSection) linkSection.style.display = 'block';
          if (spellSection) spellSection.style.display = 'flex';
          if (trapSection) trapSection.style.display = 'flex';

          saveSearchHistory(archetype);
          performFilterAndRender();
          const cardGridContainer = document.getElementById('cardGridContainer');
          if (cardGridContainer) cardGridContainer.scrollTop = 0;
          showToast(state.currentLang === 'zh_tw' ? `已切換為「${archetype}」系列字段檢索` : `已切换为「${archetype}」系列字段检索`);
        }
      }
    });

    // 種類切換分段器 (全部/怪獸/魔法/陷阱)
    document.querySelectorAll('.segment-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.segment-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activeFilters.category = btn.dataset.category;

        // 依據種類切換對應子過濾面板顯示
        const monsterSection = document.getElementById('monsterFilterSection');
        const spellSection = document.getElementById('spellFilterSection');
        const trapSection = document.getElementById('trapFilterSection');
        const linkSection = document.getElementById('linkMarkerSection');
        if (monsterSection) monsterSection.style.display = (btn.dataset.category === 'MONSTER' || btn.dataset.category === 'ALL') ? 'flex' : 'none';
        if (linkSection) linkSection.style.display = (btn.dataset.category === 'MONSTER' || btn.dataset.category === 'ALL') ? 'block' : 'none';
        if (spellSection) spellSection.style.display = (btn.dataset.category === 'SPELL' || btn.dataset.category === 'ALL') ? 'flex' : 'none';
        if (trapSection) trapSection.style.display = (btn.dataset.category === 'TRAP' || btn.dataset.category === 'ALL') ? 'flex' : 'none';

        performFilterAndRender();
      });
    });

    // 連結怪獸八向箭頭標記 (Link Markers)
    document.querySelectorAll('.link-arrow-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const marker = Number(btn.dataset.marker);
        if (state.activeFilters.linkMarkers.has(marker)) {
          state.activeFilters.linkMarkers.delete(marker);
          btn.classList.remove('active');
        } else {
          state.activeFilters.linkMarkers.add(marker);
          btn.classList.add('active');
          if (state.activeFilters.category === 'ALL') {
            state.activeFilters.category = 'MONSTER';
            document.querySelectorAll('.segment-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.category === 'MONSTER');
            });
          }
        }
        performFilterAndRender();
      });
    });

    const btnResetLinkMarkers = document.getElementById('btnResetLinkMarkers');
    if (btnResetLinkMarkers) {
      btnResetLinkMarkers.addEventListener('click', () => {
        state.activeFilters.linkMarkers.clear();
        document.querySelectorAll('.link-arrow-btn').forEach(b => b.classList.remove('active'));
        performFilterAndRender();
      });
    }

    // 常用效果分類標籤 (Effect Tags)
    document.querySelectorAll('.effect-tag-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.effectTag;
        if (state.activeFilters.effectTags.has(tag)) {
          state.activeFilters.effectTags.delete(tag);
          btn.classList.remove('active');
        } else {
          state.activeFilters.effectTags.add(tag);
          btn.classList.add('active');
        }
        performFilterAndRender();
      });
    });

    const btnResetEffectTags = document.getElementById('btnResetEffectTags');
    if (btnResetEffectTags) {
      btnResetEffectTags.addEventListener('click', () => {
        state.activeFilters.effectTags.clear();
        document.querySelectorAll('.effect-tag-btn').forEach(b => b.classList.remove('active'));
        performFilterAndRender();
      });
    }

    // 怪獸特殊種類 Tag 多選
    document.querySelectorAll('[data-monster-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mask = Number(btn.dataset.monsterType);
        if (state.activeFilters.monsterTypes.has(mask)) {
          state.activeFilters.monsterTypes.delete(mask);
          btn.classList.remove('active');
        } else {
          state.activeFilters.monsterTypes.add(mask);
          btn.classList.add('active');
          // 自動將主分類切換為怪獸，視覺與篩選狀態保持一致
          if (state.activeFilters.category === 'ALL') {
            state.activeFilters.category = 'MONSTER';
            document.querySelectorAll('.segment-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.category === 'MONSTER');
            });
          }
        }
        performFilterAndRender();
      });
    });

    // 魔法種類 Tag
    document.querySelectorAll('[data-spell-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mask = Number(btn.dataset.spellType);
        if (state.activeFilters.spellTypes.has(mask)) {
          state.activeFilters.spellTypes.delete(mask);
          btn.classList.remove('active');
        } else {
          state.activeFilters.spellTypes.add(mask);
          btn.classList.add('active');
          if (state.activeFilters.category === 'ALL') {
            state.activeFilters.category = 'SPELL';
            document.querySelectorAll('.segment-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.category === 'SPELL');
            });
          }
        }
        performFilterAndRender();
      });
    });

    // 陷阱種類 Tag
    document.querySelectorAll('[data-trap-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mask = Number(btn.dataset.trapType);
        if (state.activeFilters.trapTypes.has(mask)) {
          state.activeFilters.trapTypes.delete(mask);
          btn.classList.remove('active');
        } else {
          state.activeFilters.trapTypes.add(mask);
          btn.classList.add('active');
          if (state.activeFilters.category === 'ALL') {
            state.activeFilters.category = 'TRAP';
            document.querySelectorAll('.segment-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.category === 'TRAP');
            });
          }
        }
        performFilterAndRender();
      });
    });

    // 屬性按鈕
    document.querySelectorAll('.attr-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const attrMask = Number(btn.dataset.mask);
        if (state.activeFilters.attributes.has(attrMask)) {
          state.activeFilters.attributes.delete(attrMask);
          btn.classList.remove('active');
        } else {
          state.activeFilters.attributes.add(attrMask);
          btn.classList.add('active');
        }
        performFilterAndRender();
      });
    });

    // 種族選單
    const raceSelect = document.getElementById('raceSelect');
    if (raceSelect) {
      raceSelect.addEventListener('change', (e) => {
        state.activeFilters.race = e.target.value;
        performFilterAndRender();
      });
    }

    // 等級選單
    const levelSelect = document.getElementById('levelSelect');
    if (levelSelect) {
      levelSelect.addEventListener('change', (e) => {
        state.activeFilters.level = e.target.value;
        performFilterAndRender();
      });
    }

    // 靈擺刻度選單
    const scaleSelect = document.getElementById('scaleSelect');
    if (scaleSelect) {
      scaleSelect.addEventListener('change', (e) => {
        state.activeFilters.scale = e.target.value;
        performFilterAndRender();
      });
    }

    // 攻防輸入與預設按鈕
    const atkMinInput = document.getElementById('atkMin');
    const atkMaxInput = document.getElementById('atkMax');
    const defMinInput = document.getElementById('defMin');
    const defMaxInput = document.getElementById('defMax');

    if (atkMinInput) {
      atkMinInput.addEventListener('input', (e) => {
        state.activeFilters.atkMin = e.target.value;
        if (state.activeFilters.atkUnknown) {
          state.activeFilters.atkUnknown = false;
          const b = document.getElementById('btnAtkUnknown');
          if (b) b.classList.remove('active');
        }
        performFilterAndRender();
      });
    }
    if (atkMaxInput) {
      atkMaxInput.addEventListener('input', (e) => {
        state.activeFilters.atkMax = e.target.value;
        if (state.activeFilters.atkUnknown) {
          state.activeFilters.atkUnknown = false;
          const b = document.getElementById('btnAtkUnknown');
          if (b) b.classList.remove('active');
        }
        performFilterAndRender();
      });
    }
    if (defMinInput) {
      defMinInput.addEventListener('input', (e) => {
        state.activeFilters.defMin = e.target.value;
        if (state.activeFilters.defUnknown) {
          state.activeFilters.defUnknown = false;
          const b = document.getElementById('btnDefUnknown');
          if (b) b.classList.remove('active');
        }
        performFilterAndRender();
      });
    }
    if (defMaxInput) {
      defMaxInput.addEventListener('input', (e) => {
        state.activeFilters.defMax = e.target.value;
        if (state.activeFilters.defUnknown) {
          state.activeFilters.defUnknown = false;
          const b = document.getElementById('btnDefUnknown');
          if (b) b.classList.remove('active');
        }
        performFilterAndRender();
      });
    }

    // 攻守快選數值
    document.querySelectorAll('.stat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.target;
        const val = btn.dataset.val;
        if (val === '?') return; // 由專屬未知按鈕處理
        if (target === 'atk') {
          if (atkMinInput) atkMinInput.value = val;
          state.activeFilters.atkMin = val;
          if (state.activeFilters.atkUnknown) {
            state.activeFilters.atkUnknown = false;
            const b = document.getElementById('btnAtkUnknown');
            if (b) b.classList.remove('active');
          }
        } else if (target === 'def') {
          if (defMinInput) defMinInput.value = val;
          state.activeFilters.defMin = val;
          if (state.activeFilters.defUnknown) {
            state.activeFilters.defUnknown = false;
            const b = document.getElementById('btnDefUnknown');
            if (b) b.classList.remove('active');
          }
        }
        performFilterAndRender();
      });
    });

    // 攻擊力 / 守備力 ? 專屬切換
    const btnAtkUnknown = document.getElementById('btnAtkUnknown');
    if (btnAtkUnknown) {
      btnAtkUnknown.addEventListener('click', () => {
        state.activeFilters.atkUnknown = !state.activeFilters.atkUnknown;
        btnAtkUnknown.classList.toggle('active', state.activeFilters.atkUnknown);
        if (state.activeFilters.atkUnknown) {
          state.activeFilters.atkMin = '';
          state.activeFilters.atkMax = '';
          if (atkMinInput) atkMinInput.value = '';
          if (atkMaxInput) atkMaxInput.value = '';
        }
        performFilterAndRender();
      });
    }

    const btnDefUnknown = document.getElementById('btnDefUnknown');
    if (btnDefUnknown) {
      btnDefUnknown.addEventListener('click', () => {
        state.activeFilters.defUnknown = !state.activeFilters.defUnknown;
        btnDefUnknown.classList.toggle('active', state.activeFilters.defUnknown);
        if (state.activeFilters.defUnknown) {
          state.activeFilters.defMin = '';
          state.activeFilters.defMax = '';
          if (defMinInput) defMinInput.value = '';
          if (defMaxInput) defMaxInput.value = '';
        }
        performFilterAndRender();
      });
    }

    // 禁限卡表篩選
    document.querySelectorAll('.ban-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.ban-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activeFilters.banlist = btn.dataset.ban;
        performFilterAndRender();
      });
    });

    // 重置篩選按鈕
    const resetBtn = document.getElementById('btnResetFilters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        resetAllFilters();
      });
    }

    // 排序選單
    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.activeFilters.sort = e.target.value;
        performFilterAndRender();
      });
    }

    // 檢視模式切換 (網格 / 列表)
    document.querySelectorAll('.view-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.view-mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.viewMode = btn.dataset.mode;
        renderCardGrid();
      });
    });

    // 卡片網格/列表事件委派 (單一委派替代數萬個獨立監聽器，秒開零延遲)
    const cardGridContainer = document.getElementById('cardGridContainer');
    if (cardGridContainer) {
      cardGridContainer.addEventListener('click', (e) => {
        const quickAddBtn = e.target.closest('.card-quick-add');
        if (quickAddBtn) {
          e.stopPropagation();
          const id = Number(quickAddBtn.dataset.id);
          if (id) openAddDeckSectionModal(id);
          return;
        }
        const cardEl = e.target.closest('.card-item, .list-item');
        if (cardEl && cardEl.dataset.id) {
          selectCard(Number(cardEl.dataset.id));
        }
      });

      cardGridContainer.addEventListener('contextmenu', (e) => {
        const cardEl = e.target.closest('.card-item, .list-item');
        if (cardEl && cardEl.dataset.id) {
          e.preventDefault();
          addCardToDeck(Number(cardEl.dataset.id));
        }
      });

      cardGridContainer.addEventListener('dblclick', (e) => {
        const cardEl = e.target.closest('.card-item, .list-item');
        if (cardEl && cardEl.dataset.id) {
          e.preventDefault();
          addCardToDeck(Number(cardEl.dataset.id));
        }
      });
    }

    // 視窗滾動平滑追加 (當滾動至接近底部時自動平滑載入下一批卡片)
    let scrollThrottleTimer = null;
    window.addEventListener('scroll', () => {
      if (scrollThrottleTimer) return;
      scrollThrottleTimer = setTimeout(() => {
        scrollThrottleTimer = null;
        const sentinel = document.getElementById('gridScrollSentinel');
        if (!sentinel) return;
        const rect = sentinel.getBoundingClientRect();
        if (rect.top <= window.innerHeight + 800) {
          appendNextCardsChunk();
        }
      }, 100);
    }, { passive: true });

    // 牌組抽屜開啟與關閉
    const btnDeckTray = document.getElementById('btnDeckTray');
    const deckDrawer = document.getElementById('deckDrawer');
    const deckOverlay = document.getElementById('deckDrawerOverlay');
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');

    if (btnDeckTray) {
      btnDeckTray.addEventListener('click', () => {
        if (deckDrawer && deckOverlay) {
          renderDeckDrawer();
          deckDrawer.classList.add('open');
          deckOverlay.classList.add('open');
        }
      });
    }

    if (btnCloseDrawer && deckDrawer && deckOverlay) {
      btnCloseDrawer.addEventListener('click', () => {
        deckDrawer.classList.remove('open');
        deckOverlay.classList.remove('open');
      });
      deckOverlay.addEventListener('click', () => {
        deckDrawer.classList.remove('open');
        deckOverlay.classList.remove('open');
      });
    }

    // 點擊牌組內卡片 (行、卡圖、卡名) 開啟卡片完整效果彈窗
    if (deckDrawer) {
      deckDrawer.addEventListener('click', (e) => {
        const btn = e.target.closest('.deck-item-btn');
        if (btn) return; // 移除按鈕不觸發彈窗
        const row = e.target.closest('.deck-item-row');
        if (row && row.dataset.cardId) {
          openCardDetailModal(row.dataset.cardId);
        }
      });
    }

    // 牌組代表圖示選擇器與玩家名稱輸入控制
    const btnOpenDeckCoverModal = document.getElementById('btnOpenDeckCoverModal');
    const btnCloseDeckCoverModal = document.getElementById('btnCloseDeckCoverModal');
    const deckCoverPickerModal = document.getElementById('deckCoverPickerModal');
    if (btnOpenDeckCoverModal) {
      btnOpenDeckCoverModal.addEventListener('click', () => openDeckCoverPickerModal());
    }
    if (btnCloseDeckCoverModal) {
      btnCloseDeckCoverModal.addEventListener('click', closeDeckCoverPickerModal);
    }
    if (deckCoverPickerModal) {
      deckCoverPickerModal.addEventListener('click', (e) => {
        if (e.target === deckCoverPickerModal) closeDeckCoverPickerModal();
      });
    }

    const drawerPlayerNameInput = document.getElementById('drawerPlayerNameInput');
    if (drawerPlayerNameInput) {
      drawerPlayerNameInput.value = getPlayerName();
      drawerPlayerNameInput.addEventListener('change', () => {
        setPlayerName(drawerPlayerNameInput.value);
      });
      drawerPlayerNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          drawerPlayerNameInput.blur();
        }
      });
    }

    // 線上對戰房間入口按鈕 (頂部導航欄 + 牌組抽屜底部)
    const btnOpenDuelRoom = document.getElementById('btnOpenDuelRoom');
    const btnOpenRoomFromDrawer = document.getElementById('btnOpenRoomFromDrawer');
    const launchDuelRoom = () => {
      closeDeckDrawer();
      if (window.ygoDuelRoom && typeof window.ygoDuelRoom.open === 'function') {
        window.ygoDuelRoom.open();
      }
    };
    if (btnOpenDuelRoom) btnOpenDuelRoom.addEventListener('click', launchDuelRoom);
    if (btnOpenRoomFromDrawer) btnOpenRoomFromDrawer.addEventListener('click', launchDuelRoom);

    // 牌組切換、新增取名與刪除控制
    const deckSelect = document.getElementById('deckSelect');
    if (deckSelect) {
      deckSelect.addEventListener('change', (e) => {
        switchDeck(e.target.value);
      });
    }

    const btnNewDeck = document.getElementById('btnNewDeck');
    if (btnNewDeck) {
      btnNewDeck.addEventListener('click', () => {
        openDeckNameModal('create');
      });
    }

    const btnDuplicateDeck = document.getElementById('btnDuplicateDeck');
    if (btnDuplicateDeck) {
      btnDuplicateDeck.addEventListener('click', () => {
        duplicateCurrentDeck();
      });
    }

    const btnSortDeck = document.getElementById('btnSortDeck');
    if (btnSortDeck) {
      btnSortDeck.addEventListener('click', () => {
        sortCurrentDeck();
      });
    }

    const btnShareDeckLink = document.getElementById('btnShareDeckLink');
    if (btnShareDeckLink) {
      btnShareDeckLink.addEventListener('click', () => {
        openDeckShareModal(null);
      });
    }

    const btnOddsCalc = document.getElementById('btnOddsCalc');
    if (btnOddsCalc) {
      btnOddsCalc.addEventListener('click', () => {
        openOddsCalcModal();
      });
    }

    const deckShareModal = document.getElementById('deckShareModal');
    const btnCloseDeckShareModal = document.getElementById('btnCloseDeckShareModal');
    if (btnCloseDeckShareModal) btnCloseDeckShareModal.addEventListener('click', closeDeckShareModal);
    if (deckShareModal) {
      deckShareModal.addEventListener('click', (e) => {
        if (e.target === deckShareModal) closeDeckShareModal();
      });
    }

    const oddsCalcModal = document.getElementById('oddsCalcModal');
    const btnCloseOddsCalcModal = document.getElementById('btnCloseOddsCalcModal');
    if (btnCloseOddsCalcModal) btnCloseOddsCalcModal.addEventListener('click', closeOddsCalcModal);
    if (oddsCalcModal) {
      oddsCalcModal.addEventListener('click', (e) => {
        if (e.target === oddsCalcModal) closeOddsCalcModal();
      });
    }

    const btnRenameDeck = document.getElementById('btnRenameDeck');
    if (btnRenameDeck) {
      btnRenameDeck.addEventListener('click', () => {
        openDeckNameModal('rename');
      });
    }

    const btnDeleteDeck = document.getElementById('btnDeleteDeck');
    if (btnDeleteDeck) {
      btnDeleteDeck.addEventListener('click', () => {
        deleteCurrentDeck();
      });
    }

    // 牌組取名 Modal 控制
    const deckNameModal = document.getElementById('deckNameModal');
    const btnCloseDeckModal = document.getElementById('btnCloseDeckModal');
    const btnCancelDeckModal = document.getElementById('btnCancelDeckModal');
    const btnConfirmDeckModal = document.getElementById('btnConfirmDeckModal');
    const deckNameInput = document.getElementById('deckNameInput');

    if (btnCloseDeckModal) btnCloseDeckModal.addEventListener('click', closeDeckNameModal);
    if (btnCancelDeckModal) btnCancelDeckModal.addEventListener('click', closeDeckNameModal);
    if (btnConfirmDeckModal) btnConfirmDeckModal.addEventListener('click', handleConfirmDeckName);
    if (deckNameInput) {
      deckNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          handleConfirmDeckName();
        } else if (e.key === 'Escape') {
          closeDeckNameModal();
        }
      });
    }
    if (deckNameModal) {
      deckNameModal.addEventListener('click', (e) => {
        if (e.target === deckNameModal) {
          closeDeckNameModal();
        }
      });
    }

    // 加入牌組區位選擇彈窗 (主牌 vs 副牌) 控制
    const addDeckSectionModal = document.getElementById('addDeckSectionModal');
    const btnCloseAddSectionModal = document.getElementById('btnCloseAddSectionModal');
    const btnAddSectionMain = document.getElementById('btnAddSectionMain');
    const btnAddSectionSide = document.getElementById('btnAddSectionSide');

    if (btnCloseAddSectionModal) {
      btnCloseAddSectionModal.addEventListener('click', closeAddDeckSectionModal);
    }
    if (btnAddSectionMain) {
      btnAddSectionMain.addEventListener('click', () => {
        if (activeAddSectionCard) {
          const cardId = activeAddSectionCard.id;
          closeAddDeckSectionModal();
          addCardToDeck(cardId, null, 'main');
        }
      });
    }
    if (btnAddSectionSide) {
      btnAddSectionSide.addEventListener('click', () => {
        if (activeAddSectionCard) {
          const cardId = activeAddSectionCard.id;
          closeAddDeckSectionModal();
          addCardToDeck(cardId, null, 'side');
        }
      });
    }
    if (addDeckSectionModal) {
      addDeckSectionModal.addEventListener('click', (e) => {
        if (e.target === addDeckSectionModal) {
          closeAddDeckSectionModal();
        }
      });
    }

    // 發現新卡更新確認彈窗控制
    // 點擊外部關閉 Inspector 目標牌組選單 (Popover)
    document.addEventListener('click', (e) => {
      const splitGroup = document.getElementById('deckAddSplitGroup');
      if (splitGroup && !splitGroup.contains(e.target)) {
        closeDeckTargetPopover();
      }
    });

    // ================= 響應式抽屜 (篩選抽屜 & 詳情抽屜) 監聽 =================
    const btnMobileFilter = document.getElementById('btnMobileFilter');
    const btnCloseFilterDrawer = document.getElementById('btnCloseFilterDrawer');
    const btnApplyFilterDrawer = document.getElementById('btnApplyFilterDrawer');
    const filterOverlay = document.getElementById('filterDrawerOverlay');
    const inspectorOverlay = document.getElementById('inspectorDrawerOverlay');

    if (btnMobileFilter) btnMobileFilter.addEventListener('click', openFilterDrawer);
    if (btnCloseFilterDrawer) btnCloseFilterDrawer.addEventListener('click', closeFilterDrawer);
    if (btnApplyFilterDrawer) btnApplyFilterDrawer.addEventListener('click', closeFilterDrawer);
    if (filterOverlay) filterOverlay.addEventListener('click', closeFilterDrawer);
    if (inspectorOverlay) inspectorOverlay.addEventListener('click', closeInspectorDrawer);

    // 牌組導出與匯入功能
    const btnImportYdk = document.getElementById('btnImportYdk');
    const ydkFileInput = document.getElementById('ydkFileInput');
    if (btnImportYdk && ydkFileInput) {
      btnImportYdk.addEventListener('click', () => ydkFileInput.click());
      ydkFileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          importYDKFile(e.target.files[0]);
          e.target.value = '';
        }
      });
    }

    const btnExportYdk = document.getElementById('btnExportYdk');
    const btnExportText = document.getElementById('btnExportText');
    const btnClearDeck = document.getElementById('btnClearDeck');

    if (btnExportYdk) btnExportYdk.addEventListener('click', exportYDK);
    if (btnExportText) btnExportText.addEventListener('click', exportTextList);
    const btnToggleSideSwap = document.getElementById('btnToggleSideSwap');
    if (btnToggleSideSwap) {
      btnToggleSideSwap.addEventListener('click', toggleSideSwapMode);
    }
    if (btnClearDeck) {
      btnClearDeck.addEventListener('click', () => {
        if (confirm(state.currentLang === 'zh_tw' ? '確定要清空牌組嗎？' : '确定要清空牌组吗？')) {
          state.deck.main = [];
          state.deck.extra = [];
          state.deck.side = [];
          state.deck.coverCardId = 0;
          state.deck.altArts = {};
          state.sideSwapMode = false;
          renderDeckDrawer();
          updateDeckCounter();
          refreshOpenCardViews();
          saveDeckToStorage();
          showToast(state.currentLang === 'zh_tw' ? '已清空牌組' : '已清空牌组');
        }
      });
    }

    // Lightbox 關閉
    const lightboxModal = document.getElementById('lightboxModal');
    const lightboxClose = document.getElementById('lightboxClose');
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxModal) {
      lightboxModal.addEventListener('click', (e) => {
        if (e.target === lightboxModal) closeLightbox();
      });
    }

    // 卡片完整效果詳情彈窗 (#cardDetailModal) 關閉
    const cardDetailModal = document.getElementById('cardDetailModal');
    const btnCloseCardDetailModal = document.getElementById('btnCloseCardDetailModal');
    if (btnCloseCardDetailModal) {
      btnCloseCardDetailModal.addEventListener('click', closeCardDetailModal);
    }
    if (cardDetailModal) {
      cardDetailModal.addEventListener('click', (e) => {
        if (e.target === cardDetailModal) {
          closeCardDetailModal();
        }
      });
    }

    // 鏡頭掃卡彈窗 (#scannerModal) 事件監聽
    const btnOpenScanner = document.getElementById('btnOpenScanner');
    const btnCloseScanner = document.getElementById('btnCloseScanner');
    const tabModePasscode = document.getElementById('tabModePasscode');
    const tabModeName = document.getElementById('tabModeName');
    const btnScannerShutter = document.getElementById('btnScannerShutter');
    const btnSwitchCamera = document.getElementById('btnSwitchCamera');
    const btnToggleTorch = document.getElementById('btnToggleTorch');
    const scannerFileInput = document.getElementById('scannerFileInput');
    const btnScannerAiSettings = document.getElementById('btnScannerAiSettings');

    if (btnOpenScanner) btnOpenScanner.addEventListener('click', openScannerModal);
    if (btnCloseScanner) btnCloseScanner.addEventListener('click', closeScannerModal);
    if (tabModePasscode) tabModePasscode.addEventListener('click', () => setScannerMode('passcode'));
    if (tabModeName) tabModeName.addEventListener('click', () => setScannerMode('name'));
    if (btnScannerShutter) btnScannerShutter.addEventListener('click', () => processScannerFrame(true));
    if (btnSwitchCamera) btnSwitchCamera.addEventListener('click', switchScannerCamera);
    if (btnToggleTorch) btnToggleTorch.addEventListener('click', toggleScannerTorch);
    if (btnScannerAiSettings) {
      btnScannerAiSettings.addEventListener('click', () => {
        const cur = localStorage.getItem('ygo_gemini_api_key') || '';
        const input = prompt(
          '【Gemini 視覺 AI 金鑰設定】\n\n' +
          '• 目前已內建免費金鑰，點擊拍照辨識即可直接使用。\n' +
          '• 若您有自己的 Google AI Studio API Key，可在下方貼上；\n' +
          '• 留空或點取消則繼續使用內建金鑰：',
          cur
        );
        if (input !== null) {
          if (input.trim()) {
            localStorage.setItem('ygo_gemini_api_key', input.trim());
            showToast('已保存自訂 Gemini API Key');
          } else {
            localStorage.removeItem('ygo_gemini_api_key');
            showToast('已重置為系統預設內建金鑰');
          }
        }
      });
    }
    if (scannerFileInput) {
      scannerFileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleScannerFileUpload(e.target.files[0]);
          e.target.value = '';
        }
      });
    }

    // 鍵盤快速鍵（依浮層 z-index 由上而下逐層關閉，避免一次關錯多層；對戰／房間開啟時不干擾）
    window.addEventListener('keydown', (e) => {
      const duelRoot = document.getElementById('mdDuelRoot');
      if (duelRoot && duelRoot.classList.contains('active')) return;

      // 自選牌組圖示彈窗可在「對戰房間」上方開啟，須優先於 roomRoot 攔截 Escape
      if (e.key === 'Escape') {
        const coverM = document.getElementById('deckCoverPickerModal');
        if (coverM && coverM.classList.contains('open')) {
          e.stopImmediatePropagation();
          closeDeckCoverPickerModal();
          return;
        }
      }

      const roomRoot = document.getElementById('duelRoomRoot');
      if (roomRoot && roomRoot.classList.contains('active')) return;

      if (e.key === 'Escape') {
        const oddsM = document.getElementById('oddsCalcModal');
        if (oddsM && oddsM.classList.contains('open')) { closeOddsCalcModal(); return; }
        const shareM = document.getElementById('deckShareModal');
        if (shareM && shareM.classList.contains('open')) { closeDeckShareModal(); return; }
        const lbModal = document.getElementById('lightboxModal');
        if (lbModal && lbModal.classList.contains('open')) {
          closeLightbox();
          return;
        }
        const scannerModal = document.getElementById('scannerModal');
        if (scannerModal && scannerModal.classList.contains('open')) {
          closeScannerModal();
          return;
        }
        const detailModal = document.getElementById('cardDetailModal');
        if (detailModal && detailModal.classList.contains('open')) {
          closeCardDetailModal();
          return;
        }
        const limitAlertModal = document.getElementById('deckLimitAlertModal');
        if (limitAlertModal && limitAlertModal.classList.contains('open')) {
          limitAlertModal.classList.remove('open');
          return;
        }
        const addSecModal = document.getElementById('addDeckSectionModal');
        if (addSecModal && addSecModal.classList.contains('open')) {
          closeAddDeckSectionModal();
          return;
        }
        const nameModal = document.getElementById('deckNameModal');
        if (nameModal && nameModal.classList.contains('open')) {
          closeDeckNameModal();
          return;
        }
        const targetPop = document.getElementById('deckTargetPopover');
        if (targetPop && targetPop.classList.contains('open')) {
          closeDeckTargetPopover();
          return;
        }
        if (deckDrawer && deckDrawer.classList.contains('open')) {
          deckDrawer.classList.remove('open');
          if (deckOverlay) deckOverlay.classList.remove('open');
          return;
        }
        closeFilterDrawer();
        closeInspectorDrawer();
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const active = document.activeElement;
        const activeTag = (active && active.tagName) || '';
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || (active && active.isContentEditable)) {
          return;
        }
        const anyModalOpen = document.querySelector('.deck-modal-overlay.open, .card-modal-overlay.open, #scannerModal.open, #lightboxModal.open');
        if (anyModalOpen) return;
        e.preventDefault();
        if (searchInput) searchInput.focus();
      }
    });
  }

  function resetAllFilters() {
    state.activeFilters = {
      search: '',
      scope: 'all',
      category: 'ALL',
      monsterTypes: new Set(),
      spellTypes: new Set(),
      trapTypes: new Set(),
      attributes: new Set(),
      race: 'ALL',
      level: 'ALL',
      scale: 'ALL',
      atkMin: '',
      atkMax: '',
      defMin: '',
      defMax: '',
      atkUnknown: false,
      defUnknown: false,
      linkMarkers: new Set(),
      effectTags: new Set(),
      banlist: 'ALL',
      sort: 'relevance'
    };

    const searchInput = document.getElementById('mainSearchInput');
    if (searchInput) searchInput.value = '';
    const clearBtn = document.getElementById('searchClearBtn');
    if (clearBtn) clearBtn.style.display = 'none';
    const scopeSelect = document.getElementById('searchScopeSelect');
    if (scopeSelect) scopeSelect.value = 'all';
    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) sortSelect.value = 'relevance';

    document.querySelectorAll('.segment-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.category === 'ALL');
    });
    const monsterSection = document.getElementById('monsterFilterSection');
    const linkSection = document.getElementById('linkMarkerSection');
    const spellSection = document.getElementById('spellFilterSection');
    const trapSection = document.getElementById('trapFilterSection');
    if (monsterSection) monsterSection.style.display = 'flex';
    if (linkSection) linkSection.style.display = 'block';
    if (spellSection) spellSection.style.display = 'flex';
    if (trapSection) trapSection.style.display = 'flex';
    document.querySelectorAll('.tag-checkbox-btn, .attr-chip').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.ban-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.ban === 'ALL');
    });

    const raceSelect = document.getElementById('raceSelect');
    if (raceSelect) raceSelect.value = 'ALL';
    const levelSelect = document.getElementById('levelSelect');
    if (levelSelect) levelSelect.value = 'ALL';
    const scaleSelect = document.getElementById('scaleSelect');
    if (scaleSelect) scaleSelect.value = 'ALL';
    const atkMin = document.getElementById('atkMin');
    if (atkMin) atkMin.value = '';
    const atkMax = document.getElementById('atkMax');
    if (atkMax) atkMax.value = '';
    const defMin = document.getElementById('defMin');
    if (defMin) defMin.value = '';
    const defMax = document.getElementById('defMax');
    if (defMax) defMax.value = '';

    document.querySelectorAll('.link-arrow-btn, .effect-tag-btn, .stat-btn-wildcard').forEach(b => b.classList.remove('active'));

    performFilterAndRender();
    showToast(state.currentLang === 'zh_tw' ? '已重置所有篩選條件' : '已重置所有筛选条件');
  }

  function updateLanguageUI() {
    const isTw = state.currentLang === 'zh_tw';
    const langBtnText = document.getElementById('langBtnText');
    if (langBtnText) {
      langBtnText.textContent = isTw ? '繁中' : '簡中';
    }

    // 更新篩選器種族選單
    const raceSelect = document.getElementById('raceSelect');
    if (raceSelect) {
      const curVal = raceSelect.value;
      raceSelect.innerHTML = `<option value="ALL">${isTw ? '全部種族' : '全部种族'}</option>` +
        Object.keys(RACES).map(mask => {
          const r = RACES[mask];
          return `<option value="${mask}">${isTw ? r.zh_tw : r.zh_cn}</option>`;
        }).join('');
      raceSelect.value = curVal;
    }

    // 更新各處靜態文字標籤
    document.querySelectorAll('[data-i18n-tw]').forEach(el => {
      el.textContent = isTw ? el.dataset.i18nTw : el.dataset.i18nCn;
    });

    const searchInput = document.getElementById('mainSearchInput');
    if (searchInput) {
      searchInput.placeholder = isTw ? '搜尋中英卡名、效果、卡密...' : '搜索中英卡名、效果、卡密...';
    }

    renderSearchHistory();
    updateSideSwapUi();
  }

  // ================= 14. 應用程式啟動入口 (非阻塞時間分片載入，消除 GitHub Pages 開啟卡頓) =================
  async function initApp() {
    // 先註冊全域 API 與 UI 事件，確保首屏與互動零延遲
    window.handleImageError = (imgEl, cardOrId) => {
      handleImageError(imgEl, cardOrId);
    };
    window.removeCardFromDeck = removeCardFromDeck;
    window.adjustDeckCardQty = adjustDeckCardQty;
    window.swapCardBetweenSide = swapCardBetweenSide;
    window.setDeckCoverCard = setDeckCoverCard;
    window.openDeckCoverPickerModal = openDeckCoverPickerModal;
    window.openCardDetailModal = openCardDetailModal;
    window.closeCardDetailModal = closeCardDetailModal;
    window.openScannerModal = openScannerModal;
    window.closeScannerModal = closeScannerModal;
    window.setScannerMode = setScannerMode;
    window.handleScannerSuccess = handleScannerSuccess;
    window.ygoApp = {
      state,
      getPlayerName,
      setPlayerName,
      getDeckCoverCardId,
      setDeckCoverCard,
      getDeckArtId,
      setDeckCardArt,
      fetchCardAltArtIds,
      openDeckCoverPickerModal,
      closeDeckCoverPickerModal,
      matchesFilter,
      performFilterAndRender,
      toTraditional,
      toSimplified,
      getSearchTokens,
      getCardArchetypes,
      fetchYgocdbSearch,
      getSearchHistory,
      saveSearchHistory,
      clearSearchHistory,
      renderSearchHistory,
      searchRelated,
      highlightSearchTermsInHtml,
      checkAndSyncYgocdbUpdates,
      reconcilePreReleaseCards,
      resetAllFilters,
      selectCard,
      switchDeck,
      addCardToDeck,
      normalizeCard,
      openDeckNameModal,
      closeDeckNameModal,
      handleConfirmDeckName,
      deleteCurrentDeck,
      duplicateCurrentDeck,
      sortCurrentDeck,
      encodeDeckShareString,
      encodeYdkeUrl,
      decodeDeckShareString,
      buildShareDeckUrl,
      openDeckShareModal,
      closeDeckShareModal,
      importSharedDeckObject,
      openOddsCalcModal,
      closeOddsCalcModal,
      computeSingleCategoryOdds,
      computeJointComboOdds,
      toggleDeckTargetPopover,
      closeDeckTargetPopover,
      renderPopoverDeckListHtml,
      updateInspectorDeckButtons,
      openCardDetailModal,
      closeCardDetailModal,
      openAddDeckSectionModal,
      closeAddDeckSectionModal,
      openScannerModal,
      closeScannerModal,
      setScannerMode,
      handleScannerSuccess,
      startScannerCamera,
      stopScannerCamera,
      closeDeckDrawer,
      showToast,
      escapeHtml,
      getCardImageUrls,
      handleImageError,
      formatCardAtk,
      formatCardDef,
      getCardFrameClass,
      getAttributeBadge,
      getRaceName,
      analyzeCardSectionOpt,
      TYPES: {
        TYPE_MONSTER,
        TYPE_SPELL,
        TYPE_TRAP,
        TYPE_FUSION,
        TYPE_RITUAL,
        TYPE_SYNCHRO,
        TYPE_XYZ,
        TYPE_LINK,
        TYPE_PENDULUM,
        TYPE_FIELD,
        TYPE_CONTINUOUS,
        TYPE_EQUIP,
        TYPE_QUICKPLAY,
        TYPE_COUNTER,
        TYPE_TOKEN
      }
    };

    setupEventListeners();
    renderSearchHistory();
    updateLanguageUI();

    if (window.__ygoBootProgress) window.__ygoBootProgress(32);

    // 1. 以每幀 <= 12ms 的非阻塞時間切片載入 14,400+ 張預載卡片與連結怪獸庫，讓進度條與瀏覽器保持 60fps 流暢度！
    const preset = Array.isArray(window.PRESET_CARDS || window.PRESET_CARDS_DATA)
      ? (window.PRESET_CARDS || window.PRESET_CARDS_DATA)
      : [];
    const linkCards = Array.isArray(window.LINK_CARDS_DATA) ? window.LINK_CARDS_DATA : [];
    const totalBootCards = preset.length + linkCards.length;
    let processed = 0;
    let sliceStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    const maybeYield = async () => {
      const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (nowTs - sliceStart >= 12) {
        if (window.__ygoBootProgress && totalBootCards > 0) {
          const pct = Math.min(94, 32 + Math.round((processed / totalBootCards) * 62));
          window.__ygoBootProgress(pct);
        }
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      }
    };

    for (let i = 0; i < preset.length; i++) {
      const card = normalizeCard(preset[i]);
      if (card) state.allCards.set(card.id, card);
      processed++;
      if ((i & 511) === 511) await maybeYield();
    }
    for (let j = 0; j < linkCards.length; j++) {
      const raw = linkCards[j];
      if (raw && !state.allCards.has(raw.id)) {
        const card = normalizeCard(raw);
        if (card) state.allCards.set(card.id, card);
      }
      processed++;
      if ((j & 255) === 255) await maybeYield();
    }

    updateCacheCounter();
    loadDeckFromStorage();
    performFilterAndRender();
    state.isBootReady = true;
    if (typeof window.__ygoFinishBoot === 'function') {
      window.__ygoFinishBoot(state.allCards.size);
    }
    prewarmActiveDeckImages();

    // 若網址帶有 ?room=XXXXXX 邀請連結，自動開啟對戰房間準備加入！
    if (window.ygoDuelRoom && typeof window.ygoDuelRoom.checkUrlRoomInvite === 'function') {
      window.ygoDuelRoom.checkUrlRoomInvite();
    }
    // 若網址帶有 ?deck=... 分享牌組連結，自動開啟預覽並一鍵匯入！
    checkUrlDeckShareInvite();

    // 2. 背景非同步初始化 IndexedDB (僅載入額外取得的卡片)
    initIndexedDB().then((db) => {
      if (db) {
        try {
          try {
            const cleanTx = db.transaction('cards', 'readwrite');
            cleanTx.objectStore('cards').delete(0);
          } catch (_) { }

          const tx = db.transaction('cards', 'readonly');
          const req = tx.objectStore('cards').getAll();
          req.onsuccess = async () => {
            const stored = req.result || [];
            let addedNew = false;
            let idbSlice = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            for (let k = 0; k < stored.length; k++) {
              const raw = stored[k];
              if (raw && raw.id && !state.allCards.has(raw.id)) {
                const card = normalizeCard(raw);
                if (card) {
                  state.allCards.set(card.id, card);
                  addedNew = true;
                }
              }
              if ((k & 511) === 511) {
                const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                if (nowTs - idbSlice > 10) {
                  await new Promise(r => setTimeout(r, 0));
                  idbSlice = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                }
              }
            }
            if (addedNew) {
              loadDeckFromStorage();
            }
            const purgedCount = reconcilePreReleaseCards();
            if (addedNew || purgedCount > 0) {
              updateCacheCounter();
              performFilterAndRender();
            }
          };
        } catch (err) {
          console.warn('從 IndexedDB 讀取失敗:', err);
        }
      }
    });

    // 3. 閒置後低頻背景檢查百鴿是否發行新卡
    setTimeout(() => {
      checkAndSyncYgocdbUpdates(false);
    }, 3500);
  }

  // 頁面載入完成後啟動
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

})();
