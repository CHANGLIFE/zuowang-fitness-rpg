/* 坐忘诀 · 数值与内容配置
 * 所有数字来自《坐忘诀-产品策划方案-v0.1》4.2 / 附录 A
 * 原则：数字由代码计算，不交给 AI；按时长与组数计价，不按重量与速度 */
(function (global) {
  'use strict';

  /* ---------- 境界体系：20 阶，跨 9 境 ---------- */
  var STAGES = [];
  function push(realmKey, realmName, names, costs, cap, tier) {
    for (var i = 0; i < names.length; i++) {
      STAGES.push({
        idx: STAGES.length,
        realmKey: realmKey,
        realmName: realmName,
        name: names[i],
        cost: costs[i],
        cap: cap,
        tier: tier
      });
    }
  }
  var lq = [], lqCost = [];
  for (var i = 1; i <= 9; i++) { lq.push('练气' + ['一','二','三','四','五','六','七','八','九'][i - 1] + '层'); lqCost.push(500); }
  push('lianqi', '练气期', lq, lqCost, 200, 1);
  push('zhuji', '筑基期', ['筑基初期', '筑基中期', '筑基后期'], [2000, 2500, 3000], 250, 2);
  push('jindan', '金丹期', ['金丹期'], [10000], 300, 3);
  push('yuanying', '元婴期', ['元婴期'], [20000], 350, 4);
  push('huashen', '化神期', ['化神期'], [35000], 400, 5);
  push('fanxu', '返虚期', ['返虚期'], [60000], 450, 6);
  push('dacheng', '大乘期', ['大乘期'], [100000], 500, 7);
  push('dujie', '渡劫期', ['渡劫期'], [160000], 600, 8);

  /* 每个大境界的现实体征对照：游戏数字必须能翻译回身体 */
  var REALMS = {
    lianqi: {
      name: '练气期', motto: '起身，即是修行',
      body: '下班不再腰背发僵，起身不头晕。',
      unlock: '久坐守护、每日功课、黄阶功法',
      trial: null
    },
    zhuji: {
      name: '筑基期', motto: '道心初成，日日不辍',
      body: '一天不活动会觉得少了点什么。',
      unlock: '五行属性、灵石、玄阶功法',
      trial: {
        name: '筑基劫',
        desc: '累计 7 天，每日起身疏经不少于 3 次',
        goal: 7,
        metric: 'standDays'
      }
    },
    jindan: {
      name: '金丹期', motto: '气沉丹田，行止有度',
      body: '爬三层楼不喘，坐姿自然挺直。',
      unlock: '渡劫试炼、心愿单、地阶功法',
      trial: {
        name: '金丹劫',
        desc: '道心连击达到 14 天，且完成过 1 次 30 分钟以上修炼',
        goal: 14,
        metric: 'streak',
        extra: 'longSession30'
      }
    },
    yuanying: {
      name: '元婴期', motto: '脱胎换骨，筋骨重塑',
      body: '体检报告上少了几个箭头。',
      unlock: '功法图鉴、境界称号、天阶功法',
      trial: {
        name: '元婴劫',
        desc: '近 30 天内完成 12 次正式修炼',
        goal: 12,
        metric: 'formal30'
      }
    },
    huashen: {
      name: '化神期', motto: '神行合一，气象自成',
      body: '精力能撑到下班后，周末想出门。',
      unlock: '自定义功法、周报统计',
      trial: {
        name: '化神劫',
        desc: '完成 1 次 45 分钟以上修炼，且道心连击达到 21 天',
        goal: 21,
        metric: 'streak',
        extra: 'longSession45'
      }
    },
    fanxu: {
      name: '返虚期', motto: '返璞归真，不假外求',
      body: '身体状态稳定，身边的人开始问你最近怎么了。',
      unlock: '传道、道场',
      trial: {
        name: '返虚劫',
        desc: '体魄、气海、筋骨各达到 6 重（各 120 点）',
        goal: 6,
        metric: 'attr3'
      }
    },
    dacheng: {
      name: '大乘期', motto: '大道至简，行即是道',
      body: '生活方式已经重塑，运动不再是任务。',
      unlock: '全库功法开放',
      trial: {
        name: '大乘劫',
        desc: '累计修行满 200 天',
        goal: 200,
        metric: 'totalDays'
      }
    },
    dujie: {
      name: '渡劫期', motto: '行云流水，坐忘无碍',
      body: '你可以带着别人一起动了。',
      unlock: '飞升',
      trial: {
        name: '飞升劫',
        desc: '道心连击达到 100 天不断',
        goal: 100,
        metric: 'streak'
      }
    }
  };

  /* 大境界突破时的五行总点门槛（防止只刷一种动作） */
  var ATTR_GATE = { zhuji: 40, jindan: 100, yuanying: 200, huashen: 320, fanxu: 460, dacheng: 620, dujie: 800 };

  /* ---------- 五行五维属性 ---------- */
  var ATTRS = [
    { key: 'po', name: '体魄', wx: '土', color: '#9a6b2f', desc: '力量、肌肉量', feed: '力量训练、俯卧撑、深蹲、臀桥' },
    { key: 'hai', name: '气海', wx: '火', color: '#b23a2e', desc: '心肺耐力', feed: '快走、爬楼、跳绳、有氧' },
    { key: 'jin', name: '筋骨', wx: '木', color: '#2f6b62', desc: '柔韧、体态', feed: '拉伸、瑜伽、体态训练' },
    { key: 'shen', name: '神识', wx: '水', color: '#3a5a7a', desc: '专注、精力', feed: '呼吸吐纳、规律作息、复盘' },
    { key: 'fa', name: '身法', wx: '金', color: '#8a7a2a', desc: '敏捷、平衡', feed: '平衡训练、球类、跳绳' }
  ];
  var ATTR_PER_LEVEL = 20;   /* 每 20 点一重 */
  var ATTR_MAX_LEVEL = 9;    /* 共 9 重 */

  /* ---------- 功法库（动作即功法） ---------- */
  var GONGFU = [
    {
      id: 'guixi', name: '龟息功', tier: 1, minStage: 0, dur: 180, qi: 9,
      attrs: { shen: 3 }, type: 'breath', seal: '息',
      desc: '腹式呼吸，一吸四秒、屏七秒、呼八秒。门槛最低的入门功法。',
      steps: [
        { t: 0, text: '坐直，双脚落地，肩膀放松下沉' },
        { t: 30, text: '一手放在腹部，感受吸气时腹部鼓起' },
        { t: 90, text: '保持节奏：吸 4 秒，屏 7 秒，呼 8 秒' },
        { t: 150, text: '呼吸渐缓，杂念放下' }
      ],
      breath: { in: 4, hold: 7, out: 8 }
    },
    {
      id: 'yinjing', name: '引颈诀', tier: 1, minStage: 0, dur: 120, qi: 6,
      attrs: { jin: 2 }, type: 'stretch', seal: '引',
      desc: '颈部放松与活动。久坐第一伤是颈椎，先把它松开。',
      steps: [
        { t: 0, text: '头部缓慢向右倾，停 5 秒，换左侧' },
        { t: 30, text: '下巴缓慢收向胸口，停 5 秒，再抬头' },
        { t: 60, text: '头部缓慢画圈，前后各 5 圈' },
        { t: 90, text: '双手交叉放在后脑，颈部轻轻后仰对抗' }
      ]
    },
    {
      id: 'duobu', name: '踱步术', tier: 1, minStage: 0, dur: 60, qi: 2,
      attrs: { fa: 1 }, type: 'walk', seal: '步',
      desc: '起身走动一分钟。最小的动作，也是最难坚持的动作。',
      steps: [
        { t: 0, text: '站起来，走出座位，去接一杯水' },
        { t: 20, text: '边走边活动脚踝，膝盖微屈' },
        { t: 40, text: '走回座位，伸展一下手臂' }
      ]
    },
    {
      id: 'kaoshan', name: '靠山立', tier: 1, minStage: 0, dur: 180, qi: 6,
      attrs: { jin: 3 }, type: 'stretch', seal: '立',
      desc: '靠墙站立，把被椅子压弯的脊柱重新摆正。',
      steps: [
        { t: 0, text: '后脑、肩胛、臀部、脚跟贴墙站立' },
        { t: 60, text: '下颌微收，让后脑更贴墙' },
        { t: 120, text: '双臂沿墙面上举再放下，重复 5 次' }
      ]
    },
    {
      id: 'zhanyi', name: '展翼式', tier: 1, minStage: 0, dur: 120, qi: 6,
      attrs: { jin: 2 }, type: 'stretch', seal: '翼',
      desc: '肩背激活。打开被键盘锁住的胸腔。',
      steps: [
        { t: 0, text: '双臂侧平举，掌心向前，缓慢后展 10 次' },
        { t: 40, text: '双手十指交扣于背后，向后拉伸停 10 秒' },
        { t: 80, text: '肩胛骨向中间夹紧，保持 5 秒放松，重复 8 次' }
      ]
    },
    {
      id: 'dengyun', name: '登云阶', tier: 1, minStage: 0, dur: 60, qi: 8,
      attrs: { hai: 1 }, type: 'cardio', seal: '阶',
      desc: '爬两层楼梯。不追求速度，能说话的速度刚刚好。',
      steps: [
        { t: 0, text: '找到楼梯间，上一层' },
        { t: 30, text: '再上一层，用鼻子呼吸' },
        { t: 50, text: '走回原位，放慢呼吸' }
      ]
    },
    {
      id: 'fuan', name: '扶案撑', tier: 1, minStage: 0, dur: 120, qi: 8,
      attrs: { po: 2 }, type: 'strength', seal: '撑',
      desc: '双手撑桌面的俯卧撑。零器械的力量入门。',
      steps: [
        { t: 0, text: '双手撑在桌沿，身体成一条斜线' },
        { t: 20, text: '缓慢下压再撑起，做 8 次' },
        { t: 60, text: '休息 30 秒，再做一组' },
        { t: 95, text: '最后一组，注意手肘不要外翻' }
      ]
    },
    {
      id: 'shisui', name: '拾穗式', tier: 1, minStage: 0, dur: 180, qi: 9,
      attrs: { jin: 3 }, type: 'stretch', seal: '穗',
      desc: '髋部与腰背拉伸。久坐让髋关节变紧，这里松开它。',
      steps: [
        { t: 0, text: '站立，双脚与肩同宽，向前屈身，手往下探' },
        { t: 50, text: '一腿向前迈出弓步，后腿伸直，停 20 秒后换边' },
        { t: 110, text: '坐姿，臀部向后转动，腰背拉长，停 20 秒' },
        { t: 150, text: '缓慢起身，不要突然站直' }
      ]
    },
    {
      id: 'hubu', name: '虎步', tier: 2, minStage: 9, dur: 600, qi: 30,
      attrs: { po: 6, jin: 3 }, type: 'strength', seal: '虎',
      desc: '靠墙静蹲加臀桥。下肢力量与髋部稳定的根基。',
      steps: [
        { t: 0, text: '背靠墙，双脚前移，膝盖弯曲成静蹲' },
        { t: 60, text: '保持静蹲 45 秒，起身放松 15 秒' },
        { t: 180, text: '躺下做臀桥：臀部抬起停 2 秒，重复 12 次' },
        { t: 360, text: '再完成 2 组静蹲，每组 45 秒' },
        { t: 540, text: '站立拉伸大腿前侧' }
      ]
    },
    {
      id: 'benlei', name: '奔雷走', tier: 2, minStage: 9, dur: 1200, qi: 40,
      attrs: { hai: 2, fa: 1 }, type: 'cardio', seal: '雷',
      desc: '二十分钟快走。气海扩容的主力功法。',
      steps: [
        { t: 0, text: '前 3 分钟慢走热身' },
        { t: 180, text: '加快步频，保持能说话但不能唱歌的强度' },
        { t: 900, text: '最后 3 分钟放慢，让心率回落' },
        { t: 1140, text: '站立拉伸小腿' }
      ]
    },
    {
      id: 'tieban', name: '铁板桥', tier: 2, minStage: 9, dur: 180, qi: 24,
      attrs: { po: 3, jin: 2 }, type: 'strength', seal: '桥',
      desc: '平板支撑三组。核心稳了，腰才不痛。',
      steps: [
        { t: 0, text: '前臂撑地，身体成一条直线，保持 30 秒' },
        { t: 40, text: '休息 20 秒，第二组' },
        { t: 90, text: '休息 20 秒，第三组' },
        { t: 140, text: '俯卧放松，腰背轻轻伸展' }
      ]
    },
    {
      id: 'hengji', name: '金鸡独立', tier: 2, minStage: 9, dur: 180, qi: 24,
      attrs: { fa: 3 }, type: 'balance', seal: '衡',
      desc: '单腿平衡。身法之始，也是最容易忽略的一环。',
      steps: [
        { t: 0, text: '右脚抬起，保持平衡 30 秒' },
        { t: 45, text: '换左脚，30 秒' },
        { t: 90, text: '闭眼再试一次，30 秒' },
        { t: 140, text: '双脚站立，缓慢左右转移重心' }
      ]
    },
    {
      id: 'fuhu', name: '伏虎', tier: 3, minStage: 12, dur: 240, qi: 32,
      attrs: { po: 4 }, type: 'strength', seal: '伏',
      desc: '标准俯卧撑三组。体魄进阶的标志。',
      steps: [
        { t: 0, text: '第一组，做不动时膝盖着地' },
        { t: 60, text: '休息 45 秒，第二组' },
        { t: 130, text: '休息 45 秒，第三组' },
        { t: 200, text: '胸部拉伸，放松肩部' }
      ]
    },
    {
      id: 'zhenyue', name: '镇岳', tier: 3, minStage: 12, dur: 240, qi: 32,
      attrs: { po: 4 }, type: 'strength', seal: '岳',
      desc: '深蹲三组。下盘不稳，一切免谈。',
      steps: [
        { t: 0, text: '第一组 12 次，膝盖与脚尖同向' },
        { t: 70, text: '休息 45 秒，第二组' },
        { t: 140, text: '休息 45 秒，第三组' },
        { t: 200, text: '大腿与臀部拉伸' }
      ]
    },
    {
      id: 'qingyuan', name: '青鸢', tier: 3, minStage: 12, dur: 300, qi: 36,
      attrs: { hai: 3, fa: 2 }, type: 'cardio', seal: '鸢',
      desc: '跳绳五分钟。气海与身法同时精进。',
      steps: [
        { t: 0, text: '空摇热身 30 秒' },
        { t: 30, text: '跳 60 秒，休息 30 秒，循环' },
        { t: 240, text: '放慢，小腿拉伸' }
      ]
    },
    {
      id: 'jingang', name: '金刚不坏', tier: 4, minStage: 13, dur: 2700, qi: 120,
      attrs: { po: 8, hai: 4, jin: 4 }, type: 'strength', seal: '刚',
      desc: '四十五分钟完整训练。灵气封顶，但收益最高。',
      steps: [
        { t: 0, text: '关节活动热身 5 分钟' },
        { t: 300, text: '主体训练：力量、有氧、拉伸自由组合' },
        { t: 2400, text: '整理放松 5 分钟' }
      ]
    }
  ];

  var TIER_NAME = { 1: '黄阶', 2: '玄阶', 3: '地阶', 4: '天阶' };
  var TIER_COLOR = { 1: '#9a6b2f', 2: '#2f6b62', 3: '#6a4a7a', 4: '#b88a2a' };

  /* ---------- 快捷打卡（不跟练，直接记录已完成的运动） ---------- */
  var QUICK = [
    { id: 'walk10', name: '户外快走 10 分钟', qi: 20, attrs: { hai: 1 }, sec: 600, formal: true, icon: '走' },
    { id: 'stand30', name: '站立办公 30 分钟', qi: 15, attrs: { jin: 1 }, sec: 1800, formal: false, icon: '站' },
    { id: 'water', name: '起身接水', qi: 2, attrs: {}, sec: 30, formal: false, icon: '水', dailyMax: 8 },
    { id: 'stairs', name: '爬楼梯 2 层', qi: 8, attrs: { hai: 1 }, sec: 120, formal: false, icon: '阶', dailyMax: 6 },
    { id: 'train20', name: '完整训练 20 分钟', qi: 60, attrs: { po: 3, hai: 1, jin: 1 }, sec: 1200, formal: true, icon: '炼' },
    { id: 'train30', name: '完整训练 30 分钟', qi: 90, attrs: { po: 5, hai: 2, jin: 2 }, sec: 1800, formal: true, icon: '炼' },
    { id: 'train45', name: '完整训练 45 分钟', qi: 120, attrs: { po: 7, hai: 3, jin: 3 }, sec: 2700, formal: true, icon: '炼' }
  ];

  /* ---------- 每日四门功课 ---------- */
  var TASKS = [
    { id: 'morning', name: '晨间吐纳', desc: '完成一次龟息功（呼吸吐纳）', qi: 9, icon: '晨' },
    { id: 'stand', name: '起身疏经', desc: '响应久坐提醒起身不少于 3 次', qi: 15, icon: '起' },
    { id: 'main', name: '今日主修', desc: '当日累计修炼满 20 分钟', qi: 30, icon: '修' },
    { id: 'night', name: '睡前收功', desc: '完成一次拉伸类功法，并写一句复盘', qi: 6, icon: '收' }
  ];

  var TIER_MODE = {
    sanxiu: { name: '散修', desc: '主修 20 分钟，适合第一周与恢复期', min: 20 },
    kuxiu: { name: '苦修', desc: '主修 30 分钟，适合稳定期', min: 30 },
    biguan: { name: '闭关', desc: '主修 45 分钟，适合进阶期', min: 45 }
  };

  /* ---------- 久坐守护 ---------- */
  var SIT = {
    warn: 40,          /* 分钟：预警 */
    clog: 45,          /* 分钟：淤塞，收益减半 */
    madCount: 5,       /* 单日淤塞次数：走火入魔 */
    standBonus: 5,     /* 响应提醒的疏经奖励 */
    dndMax: 3          /* 每日闭关免打扰次数 */
  };

  /* ---------- 连击倍数 ---------- */
  var STREAK_MULT = [
    { d: 30, m: 1.5 },
    { d: 14, m: 1.3 },
    { d: 7, m: 1.2 },
    { d: 3, m: 1.1 }
  ];

  /* ---------- 灵石与道具 ---------- */
  var ITEMS = [
    { id: 'tea', name: '清心茶', desc: '今日免打扰 2 小时', cost: 20, icon: '茶' },
    { id: 'shield', name: '护体金光', desc: '今日淤塞不降收益', cost: 30, icon: '金' },
    { id: 'array', name: '聚灵阵', desc: '今日气海上限提高 20%', cost: 40, icon: '阵' }
  ];

  /* ---------- 成就（只奖励做过的事，从不唠叨） ---------- */
  var ACHIEVES = [
    { id: 'first', name: '初入道门', desc: '完成第一次修炼', check: function (s) { return s.stats.sessions >= 1; } },
    { id: 'streak3', name: '道心初现', desc: '道心连击 3 天', check: function (s) { return s.streak.best >= 3; } },
    { id: 'streak7', name: '七日不辍', desc: '道心连击 7 天', check: function (s) { return s.streak.best >= 7; } },
    { id: 'streak30', name: '月月精进', desc: '道心连击 30 天', check: function (s) { return s.streak.best >= 30; } },
    { id: 'stand100', name: '破坐者', desc: '累计起身 100 次', check: function (s) { return s.stats.stands >= 100; } },
    { id: 'stand500', name: '行云流水', desc: '累计起身 500 次', check: function (s) { return s.stats.stands >= 500; } },
    { id: 'full', name: '功课圆满', desc: '首次四门功课全满', check: function (s) { return s.stats.fullDays >= 1; } },
    { id: 'sit5', name: '知止', desc: '单日久坐不超过 5 小时', check: function (s) { return s.stats.minSitDay !== null && s.stats.minSitDay <= 300; } },
    { id: 'long45', name: '闭关有成', desc: '完成一次 45 分钟以上修炼', check: function (s) { return s.stats.long45 >= 1; } },
    { id: 'zhuji', name: '筑基', desc: '突破至筑基期', check: function (s) { return s.stage >= 9; } },
    { id: 'jindan', name: '金丹', desc: '突破至金丹期', check: function (s) { return s.stage >= 12; } },
    { id: 'yuanying', name: '元婴', desc: '突破至元婴期', check: function (s) { return s.stage >= 13; } }
  ];

  /* ---------- 剧情模板池（本地规则引擎） ---------- */
  var STORY = {
    welcome: [
      '{name}，你终于醒了。\n格子间里灵气稀薄，椅子是封印。你体内的灵根被压了很久，久到你自己都忘了它的存在。\n从今天起，每一次起身，都是在把它重新唤醒。'
    ],
    morning: [
      '晨光入窗，{realm}的{name}吐出一口浊气。\n昨日久坐留下的淤塞还未散尽，身体像一张没有展开的弓。\n今日不必强求，起身一次，便是一次修行。',
      '窗外有风。{name}从座位上站起，脊柱一节节松开。\n道心已连 {streak} 日。这些数字不大，却是你自己挣来的。',
      '{name}，今日的功课已备好。\n修行不在深山，在你的椅子和你的双腿之间。',
      '清晨的灵气最干净。{name}若能在此时吐纳三次，一天的淤塞都会轻一些。\n不必赶路，只需起步。'
    ],
    afterBreath: [
      '一呼一吸之间，{name}的杂念慢慢沉下去。\n神识清明了几分。坐魔退到了暗处。',
      '呼吸拉长，肩颈松开。{name}忽然发现，自己已经很久没有这样安静地喘过气了。',
      '吐纳完毕。{realm}的修为又厚了一分。'
    ],
    afterStretch: [
      '{name}的筋骨像久未使用的弓弦，被重新拉开。\n有些酸，这是身体在醒。',
      '肩背松开的那一刻，{name}听见自己脊柱发出的轻响。\n久坐欠下的债，正在一点一点还。'
    ],
    afterWalk: [
      '走动的这一分钟，比你想的更有用。\n{name}的血液开始流动，坐魔失去了立足之地。',
      '起身，走动。{name}做到了最难的一步：开始。'
    ],
    afterStrength: [
      '{name}的肌肉在发热。体魄不是天生的，是一次一次撑出来的。\n注意，明日若酸痛，便是身体在长。',
      '一组一组做下去。{name}今日没有偷懒，也没有硬撑。这刚刚好。'
    ],
    afterCardio: [
      '心肺在加速，气海在扩张。{name}能感觉到身体深处有什么东西被点亮了。',
      '喘，但不难受。{name}走在一条对的路上。'
    ],
    afterBalance: [
      '摇晃，然后稳住。{name}的身法就是这样练出来的。',
      '平衡不在脚上，在心里。{name}今日又稳了一分。'
    ],
    clogWarn: [
      '坐魔逼近。{name}，你的经脉开始发紧。\n还有几分钟，起身一次就好。',
      '椅子在吸你的灵气。{name}，站起来，走两步。',
      '{name}，你已经坐了很久。身体在提醒你，只是你太忙没听见。'
    ],
    clogged: [
      '{name}的经脉淤塞了。灵气运转滞涩，今日所得减半。\n不怪你，椅子太舒服。起身即可疏通。',
      '淤塞未散。{name}，此刻的每一分钟都在抵消你的努力。'
    ],
    mad: [
      '坐魔入体，{name}走火入魔。\n今日灵气尽数散去，道基未损，明日再来。\n记住这个感觉，它是你最该提防的敌人。'
    ],
    cleared: [
      '经脉已通。{name}的灵气重新流动起来。\n这是今天最值钱的五秒。',
      '起身一次，淤塞尽散。{name}，坐魔拿你没办法。'
    ],
    return: [
      '{name}，你回来了。\n道心散了，修为还在。从前的一切都还在账户上。\n不必自责，今日完成一次起身，就算重新开始。'
    ],
    break: {
      lianqi: '练气九层，气满则溢。{name}盘膝而坐，体内灵气开始冲撞经脉。\n这是第一道关。过了，你才算真正入了门。',
      zhuji: '筑基已成，丹田之中开始凝结。{name}的呼吸变得绵长，灵气不再散乱。\n金丹之劫，在于坚持。',
      jindan: '丹成九转，{name}的体内有光在凝聚。\n元婴将出，脱胎换骨。这一劫，考验的是日复一日。',
      yuanying: '元婴初成，{name}的神识向外铺开，第一次看清自己的身体。\n化神之路，始于不再怀疑。',
      huashen: '神形合一。{name}已不必刻意维持，行走坐卧皆在修行。\n返虚一关，要的是放下。',
      fanxu: '返虚之后，{name}不再向外求。身体的变化已经不需要数字来证明。\n大乘之境，是把修行过成了日子。',
      dacheng: '大道至简。{name}走过的每一步都算数。\n最后一劫，只问一句：你还愿意继续吗。'
    },
    // 奇遇：完成修炼后小概率触发
    chance: [
      { text: '{name}在起身时无意间撞见了窗外的晚霞。\n那一刻心念通达，灵气自行增长。', stones: 3, qi: 10 },
      { text: '一位路过的前辈看了{name}一眼：\n「坐得少的人，气色都不一样。」\n说完便走了，留下一缕灵气。', stones: 2, qi: 15 },
      { text: '{name}今日的动作比昨日稳了一分。\n这一点点进步，被天地记下了。', stones: 0, qi: 20 },
      { text: '深夜，{name}忽然想起很久没这么认真对待过身体。\n这份念想化成了灵石。', stones: 5, qi: 5 }
    ]
  };

  /* 身体感受选项（复盘用） */
  var FEELS = [
    { id: 'light', name: '轻松' },
    { id: 'normal', name: '一般' },
    { id: 'heavy', name: '沉重' },
    { id: 'sore', name: '酸痛' }
  ];

  global.ZWData = {
    STAGES: STAGES,
    REALMS: REALMS,
    ATTR_GATE: ATTR_GATE,
    ATTRS: ATTRS,
    ATTR_PER_LEVEL: ATTR_PER_LEVEL,
    ATTR_MAX_LEVEL: ATTR_MAX_LEVEL,
    GONGFU: GONGFU,
    TIER_NAME: TIER_NAME,
    TIER_COLOR: TIER_COLOR,
    QUICK: QUICK,
    TASKS: TASKS,
    TIER_MODE: TIER_MODE,
    SIT: SIT,
    STREAK_MULT: STREAK_MULT,
    ITEMS: ITEMS,
    ACHIEVES: ACHIEVES,
    STORY: STORY,
    FEELS: FEELS,
    TYPE_NAME: { breath: '吐纳', stretch: '拉伸', walk: '走动', strength: '力量', cardio: '有氧', balance: '平衡' },
    TYPE_STORY: { breath: 'afterBreath', stretch: 'afterStretch', walk: 'afterWalk', strength: 'afterStrength', cardio: 'afterCardio', balance: 'afterBalance' }
  };
})(window);
