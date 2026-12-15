/* 坐忘诀 · 数值与内容配置 v2
 * 原则：
 * 1. 数字全部由代码计算，不交给 AI
 * 2. 按时长计价，不按重量与速度。硬撑不会多给一分
 * 3. 成长曲线前密后疏：最需要正反馈的头两周，反馈最密
 * 4. 上限是保护，不是障碍。灵气封顶 + 时长封顶 + 调息日，三层防过度运动 */
(function (global) {
  'use strict';

  /* ============================================================
   * 一、境界体系：30 阶跨 8 境
   * 练气九层（9 阶）+ 其余七境各分初/中/后（3 阶 × 7）
   * ============================================================ */
  var REALM_DEF = [
    {
      key: 'lianqi', name: '练气期', tier: 1, cap: 200,
      place: '静室', scene: '格子间里的一方蒲团',
      motto: '起身，即是修行',
      body: '下班不再腰背发僵，起身不头晕。',
      unlock: '久坐守护、每日功课、黄阶功法、修炼地图',
      stages: ['练气一层', '练气二层', '练气三层', '练气四层', '练气五层', '练气六层', '练气七层', '练气八层', '练气九层'],
      costs: [60, 90, 120, 160, 200, 250, 300, 360, 420],
      trial: null
    },
    {
      key: 'zhuji', name: '筑基期', tier: 2, cap: 240,
      place: '引灵峰', scene: '窗外第一次有了风',
      motto: '道心初成，日日不辍',
      body: '一天不活动会觉得少了点什么。',
      unlock: '五行属性、灵石、玄阶功法、调息日',
      stages: ['筑基初期', '筑基中期', '筑基后期'],
      costs: [700, 1100, 1500],
      trial: { name: '筑基劫', desc: '累计 7 天，每日起身疏经不少于 3 次', goal: 7, metric: 'standDays' }
    },
    {
      key: 'jindan', name: '金丹期', tier: 3, cap: 280,
      place: '丹房', scene: '身体开始自己记得要动',
      motto: '气沉丹田，行止有度',
      body: '爬三层楼不喘，坐姿自然挺直。',
      unlock: '渡劫试炼、心愿单、地阶功法、周常功课',
      stages: ['金丹初期', '金丹中期', '金丹后期'],
      costs: [2000, 2600, 3200],
      trial: { name: '金丹劫', desc: '道心连击达到 14 天，且有 1 天修满主修时长', goal: 14, metric: 'streak', extra: 'day30' }
    },
    {
      key: 'yuanying', name: '元婴期', tier: 4, cap: 320,
      place: '紫府', scene: '心里那盏灯亮了',
      motto: '脱胎换骨，筋骨重塑',
      body: '体检报告上少了几个箭头。',
      unlock: '功法熟练度、天阶功法',
      stages: ['元婴初期', '元婴中期', '元婴后期'],
      costs: [4200, 5000, 6400],
      trial: { name: '元婴劫', desc: '近 30 天内有 12 天修满主修时长', goal: 12, metric: 'formal30' }
    },
    {
      key: 'huashen', name: '化神期', tier: 5, cap: 360,
      place: '神游台', scene: '精力能撑到下班以后',
      motto: '神行合一，气象自成',
      body: '精力能撑到下班后，周末想出门。',
      unlock: '仙阶功法、属性上限再开',
      stages: ['化神初期', '化神中期', '化神后期'],
      costs: [7000, 8500, 11000],
      trial: { name: '化神劫', desc: '道心连击达到 21 天，且有 1 天超出主修时长 10 分钟', goal: 21, metric: 'streak', extra: 'day45' }
    },
    {
      key: 'fanxu', name: '返虚期', tier: 6, cap: 400,
      place: '归墟', scene: '不再需要数字来证明',
      motto: '返璞归真，不假外求',
      body: '身体状态稳定，身边的人开始问你最近怎么了。',
      unlock: '传道、道场',
      stages: ['返虚初期', '返虚中期', '返虚后期'],
      costs: [11000, 13500, 16000],
      trial: { name: '返虚劫', desc: '体魄、气海、筋骨各达到 5 重（各 100 点）', goal: 5, metric: 'attr3' }
    },
    {
      key: 'dacheng', name: '大乘期', tier: 7, cap: 450,
      place: '大道崖', scene: '修行过成了日子',
      motto: '大道至简，行即是道',
      body: '生活方式已经重塑，运动不再是任务。',
      unlock: '全库功法开放',
      stages: ['大乘初期', '大乘中期', '大乘后期'],
      costs: [15000, 19000, 23000],
      trial: { name: '大乘劫', desc: '累计修行满 200 天', goal: 200, metric: 'totalDays' }
    },
    {
      key: 'dujie', name: '渡劫期', tier: 8, cap: 500,
      place: '天门', scene: '云海之上，门已半开',
      motto: '行云流水，坐忘无碍',
      body: '你可以带着别人一起动了。',
      unlock: '飞升',
      stages: ['渡劫初期', '渡劫中期', '渡劫后期'],
      costs: [20000, 25000, 30000],
      trial: { name: '飞升劫', desc: '道心连击达到 100 天不断', goal: 100, metric: 'streak' }
    }
  ];

  /* 境界灵气倍率：让「做满主修时长」在任何境界都约等于气海上限的七成。
   * 没有它，功法灵气不随境界成长，后期每日上限形同虚设，成长会停滞。
   * 定在七成，是给功法熟练度（最高 +30%）和属性加成（最高 +12%）留出兑现空间，
   * 否则加成会把气海顶满，加成也就白加了。 */
  var REALM_QI_MULT = {
    lianqi: 2.0, zhuji: 2.5, jindan: 2.9, yuanying: 3.3,
    huashen: 3.7, fanxu: 4.1, dacheng: 4.6, dujie: 5.2
  };

  var STAGES = [];
  var REALMS = {};
  var REALM_ORDER = [];
  var REALM_START = {};

  REALM_DEF.forEach(function (rd) {
    var qm = REALM_QI_MULT[rd.key] || 1;
    REALM_ORDER.push(rd.key);
    REALM_START[rd.key] = STAGES.length;
    rd.stages.forEach(function (nm, i) {
      STAGES.push({
        idx: STAGES.length,
        realmKey: rd.key,
        realmName: rd.name,
        name: nm,
        cost: rd.costs[i],
        cap: rd.cap,
        qiMult: qm,
        tier: rd.tier,
        stepInRealm: i,
        realmSize: rd.stages.length
      });
    });
    REALMS[rd.key] = {
      key: rd.key, name: rd.name, tier: rd.tier, cap: rd.cap, qiMult: qm,
      place: rd.place, scene: rd.scene,
      motto: rd.motto, body: rd.body, unlock: rd.unlock,
      trial: rd.trial,
      stageNames: rd.stages, costs: rd.costs
    };
  });

  /* 大境界突破时的五行总点门槛（防止只刷一种动作） */
  var ATTR_GATE = { zhuji: 50, jindan: 150, yuanying: 300, huashen: 480, fanxu: 660, dacheng: 820, dujie: 960 };

  /* ============================================================
   * 二、五行五维属性
   * 属性上限随境界解锁：不会提前封顶，也不会一步到位
   * 属性有实际加成：成长反哺修炼效率，形成正循环
   * ============================================================ */
  var ATTRS = [
    { key: 'po', name: '体魄', wx: '土', color: '#dba35c', desc: '力量、肌肉量', feed: '力量训练、俯卧撑、深蹲、臀桥' },
    { key: 'hai', name: '气海', wx: '火', color: '#e2725b', desc: '心肺耐力', feed: '快走、爬楼、跳绳、有氧' },
    { key: 'jin', name: '筋骨', wx: '木', color: '#6fc7a8', desc: '柔韧、体态', feed: '拉伸、瑜伽、体态训练' },
    { key: 'shen', name: '神识', wx: '水', color: '#6aa6d9', desc: '专注、精力', feed: '呼吸吐纳、规律作息、复盘' },
    { key: 'fa', name: '身法', wx: '金', color: '#e6cb78', desc: '敏捷、平衡', feed: '平衡训练、球类、跳绳' }
  ];
  var ATTR_PER_LEVEL = 20;   /* 每 20 点一重 */

  /* 各境界的属性重数上限。总点上限 = 5 × 12 × 20 = 1200 */
  var ATTR_CAP_BY_REALM = { lianqi: 3, zhuji: 5, jindan: 7, yuanying: 9, huashen: 10, fanxu: 11, dacheng: 12, dujie: 12 };
  var ATTR_MAX_LEVEL = 12;

  /* 属性加成：每重给什么 */
  var ATTR_FX = {
    po: { pct: 0.01, types: ['strength'], desc: '力量类功法灵气 +1%／重' },
    hai: { capAdd: 2, desc: '每日气海上限 +2／重' },
    jin: { pct: 0.01, types: ['stretch'], desc: '拉伸类功法灵气 +1%／重' },
    shen: { chance: 0.01, desc: '奇遇概率 +1%／重' },
    fa: { stand: 0.5, desc: '起身疏经奖励 +0.5／重' }
  };

  /* ============================================================
   * 三、功法库（动作即功法）25 门
   * 灵气按时长计价：约 3 灵气/分钟起，阶位越高单位收益略高
   * ============================================================ */
  var GONGFU = [
    /* ---------- 黄阶：练气一层全开 ---------- */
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
      id: 'kaoshan', name: '靠山立', tier: 1, minStage: 0, dur: 180, qi: 9,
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
      id: 'dengyun', name: '登云阶', tier: 1, minStage: 0, dur: 60, qi: 3,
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

    /* ---------- 玄阶：筑基初期 ---------- */
    {
      id: 'hubu', name: '虎步', tier: 2, minStage: 9, dur: 600, qi: 35,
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
      id: 'benlei', name: '奔雷走', tier: 2, minStage: 9, dur: 1200, qi: 70,
      attrs: { hai: 4, fa: 2 }, type: 'cardio', seal: '雷',
      desc: '二十分钟快走。气海扩容的主力功法。',
      steps: [
        { t: 0, text: '前 3 分钟慢走热身' },
        { t: 180, text: '加快步频，保持能说话但不能唱歌的强度' },
        { t: 900, text: '最后 3 分钟放慢，让心率回落' },
        { t: 1140, text: '站立拉伸小腿' }
      ]
    },
    {
      id: 'tieban', name: '铁板桥', tier: 2, minStage: 9, dur: 180, qi: 11,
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
      id: 'hengji', name: '金鸡独立', tier: 2, minStage: 9, dur: 180, qi: 11,
      attrs: { fa: 4 }, type: 'balance', seal: '衡',
      desc: '单腿平衡。身法之始，也是最容易忽略的一环。',
      steps: [
        { t: 0, text: '右脚抬起，保持平衡 30 秒' },
        { t: 45, text: '换左脚，30 秒' },
        { t: 90, text: '闭眼再试一次，30 秒' },
        { t: 140, text: '双脚站立，缓慢左右转移重心' }
      ]
    },

    /* ---------- 地阶：金丹期 ---------- */
    {
      id: 'fuhu', name: '伏虎', tier: 3, minStage: 12, dur: 240, qi: 16,
      attrs: { po: 5 }, type: 'strength', seal: '伏',
      desc: '标准俯卧撑三组。体魄进阶的标志。',
      steps: [
        { t: 0, text: '第一组，做不动时膝盖着地' },
        { t: 60, text: '休息 45 秒，第二组' },
        { t: 130, text: '休息 45 秒，第三组' },
        { t: 200, text: '胸部拉伸，放松肩部' }
      ]
    },
    {
      id: 'zhenyue', name: '镇岳', tier: 3, minStage: 12, dur: 240, qi: 16,
      attrs: { po: 5 }, type: 'strength', seal: '岳',
      desc: '深蹲三组。下盘不稳，一切免谈。',
      steps: [
        { t: 0, text: '第一组 12 次，膝盖与脚尖同向' },
        { t: 70, text: '休息 45 秒，第二组' },
        { t: 140, text: '休息 45 秒，第三组' },
        { t: 200, text: '大腿与臀部拉伸' }
      ]
    },
    {
      id: 'qingyuan', name: '青鸢', tier: 3, minStage: 12, dur: 300, qi: 20,
      attrs: { hai: 4, fa: 2 }, type: 'cardio', seal: '鸢',
      desc: '跳绳五分钟。气海与身法同时精进。',
      steps: [
        { t: 0, text: '空摇热身 30 秒' },
        { t: 30, text: '跳 60 秒，休息 30 秒，循环' },
        { t: 240, text: '放慢，小腿拉伸' }
      ]
    },
    {
      id: 'qingshen', name: '轻身术', tier: 3, minStage: 13, dur: 300, qi: 20,
      attrs: { hai: 3, fa: 4 }, type: 'cardio', seal: '轻',
      desc: '开合跳与高抬腿。不用绳子也能把心率提起来。',
      steps: [
        { t: 0, text: '原地踏步 30 秒，让脚踝热起来' },
        { t: 30, text: '开合跳 40 秒，休息 20 秒，循环' },
        { t: 180, text: '高抬腿 30 秒，休息 30 秒' },
        { t: 250, text: '站定，缓慢深呼吸，等心率回落' }
      ]
    },

    /* ---------- 天阶：元婴期 ---------- */
    {
      id: 'jingang', name: '金刚不坏', tier: 4, minStage: 15, dur: 2700, qi: 200,
      attrs: { po: 8, hai: 4, jin: 4 }, type: 'strength', seal: '刚',
      desc: '四十五分钟完整训练。灵气封顶，但收益最高。',
      steps: [
        { t: 0, text: '关节活动热身 5 分钟' },
        { t: 300, text: '主体训练：力量、有氧、拉伸自由组合' },
        { t: 2400, text: '整理放松 5 分钟' }
      ]
    },
    {
      id: 'songgu', name: '松骨功', tier: 4, minStage: 16, dur: 600, qi: 45,
      attrs: { jin: 8, shen: 3 }, type: 'stretch', seal: '松',
      desc: '全身筋膜放松。练完像给身体换了一次油。',
      steps: [
        { t: 0, text: '颈部与肩胛：缓慢画圈各 10 次' },
        { t: 120, text: '胸椎伸展：双手抱头，上身后仰停 10 秒，重复 6 次' },
        { t: 260, text: '髋部：鸽子式左右各停 40 秒' },
        { t: 420, text: '大腿后侧与小腿：各停 30 秒' },
        { t: 540, text: '仰卧，全身放松，呼吸放慢' }
      ]
    },

    /* ---------- 仙阶：化神期及以上 ---------- */
    {
      id: 'liuxu', name: '流虚步', tier: 5, minStage: 18, dur: 900, qi: 75,
      attrs: { hai: 6, fa: 6 }, type: 'cardio', seal: '流',
      desc: '快走中加入变向与停步。气海与身法一起练。',
      steps: [
        { t: 0, text: '慢走 2 分钟热身' },
        { t: 120, text: '快走 3 分钟，然后突然停步站稳 5 秒' },
        { t: 300, text: '侧向并步走 2 分钟，左右各一次' },
        { t: 480, text: '倒退慢走 1 分钟（注意身后）' },
        { t: 600, text: '快走 3 分钟收尾' },
        { t: 840, text: '站定拉伸小腿与大腿' }
      ]
    },
    {
      id: 'tuna', name: '吐纳归元', tier: 5, minStage: 19, dur: 600, qi: 50,
      attrs: { shen: 10 }, type: 'breath', seal: '元',
      desc: '十分钟呼吸加身体扫描。神识成长最快的一门。',
      steps: [
        { t: 0, text: '坐直，闭眼，注意力放在呼吸上' },
        { t: 120, text: '吸 4 秒，屏 4 秒，呼 6 秒' },
        { t: 300, text: '把注意力移到脚趾，感受它的存在，再慢慢上移' },
        { t: 480, text: '扫描到头顶，再从头顶回到腹部' },
        { t: 560, text: '缓缓睁眼，活动手指' }
      ],
      breath: { in: 4, hold: 4, out: 6 }
    },
    {
      id: 'wuxing', name: '五行导引', tier: 5, minStage: 21, dur: 1200, qi: 100,
      attrs: { jin: 7, shen: 5, po: 3 }, type: 'stretch', seal: '导',
      desc: '五式导引，对应五行。筋骨、神识、体魄一起松动。',
      steps: [
        { t: 0, text: '木式：双臂上举如托天，脊柱拉长，停 15 秒' },
        { t: 240, text: '火式：扩胸后展，肩胛夹紧，停 10 秒，重复 8 次' },
        { t: 480, text: '土式：马步沉腰，双手按膝，停 30 秒' },
        { t: 720, text: '金式：侧弓步拉伸，左右各停 30 秒' },
        { t: 960, text: '水式：俯身屈膝，脊柱一节节放松，停 20 秒' },
        { t: 1140, text: '收势：缓慢起身，深呼吸三次' }
      ]
    },
    {
      id: 'zhoutian', name: '周天搬运', tier: 5, minStage: 22, dur: 1500, qi: 125,
      attrs: { hai: 8, po: 6, jin: 3 }, type: 'cardio', seal: '周',
      desc: '二十五分钟综合循环。力量、有氧、拉伸一圈走完。',
      steps: [
        { t: 0, text: '关节活动热身 3 分钟' },
        { t: 180, text: '深蹲 15 次，接快走 3 分钟' },
        { t: 480, text: '俯卧撑 10 次，接快走 3 分钟' },
        { t: 780, text: '臀桥 15 次，接快走 3 分钟' },
        { t: 1080, text: '全身拉伸 5 分钟' },
        { t: 1400, text: '站定调息，等心率回落' }
      ]
    },
    {
      id: 'taiji', name: '太极云手', tier: 5, minStage: 24, dur: 1800, qi: 150,
      attrs: { fa: 8, jin: 8, shen: 4 }, type: 'balance', seal: '云',
      desc: '三十分钟缓慢连贯的平衡与柔韧。慢，就是这门的要点。',
      steps: [
        { t: 0, text: '起势：双脚与肩同宽，重心下沉' },
        { t: 180, text: '云手：双手在胸前交替划圆，腰随之转动' },
        { t: 600, text: '野马分鬃：弓步分掌，左右各 8 次' },
        { t: 1020, text: '金鸡独立：单腿支撑，双手上举，各 40 秒' },
        { t: 1380, text: '白鹤亮翅：缓慢展开双臂，停 20 秒' },
        { t: 1680, text: '收势：双手下落，回到起势' }
      ]
    },
    {
      id: 'wanjun', name: '万钧步', tier: 5, minStage: 25, dur: 1200, qi: 100,
      attrs: { po: 9, hai: 6 }, type: 'strength', seal: '钧',
      desc: '负重深蹲与爬楼。体魄的最后一程。',
      steps: [
        { t: 0, text: '徒手深蹲热身 15 次' },
        { t: 120, text: '负重深蹲（背包即可）12 次 × 3 组' },
        { t: 540, text: '爬楼 4 层，用鼻子呼吸' },
        { t: 780, text: '再爬 4 层，下楼时放慢' },
        { t: 1020, text: '大腿与臀部拉伸' }
      ]
    },
    {
      id: 'zuowang', name: '坐忘无碍', tier: 5, minStage: 27, dur: 2700, qi: 225,
      attrs: { po: 4, hai: 4, jin: 4, shen: 4, fa: 4 }, type: 'breath', seal: '忘',
      desc: '四十五分钟闭关：动静结合，最后归于静坐。坐忘诀的本门功法。',
      steps: [
        { t: 0, text: '关节活动热身 5 分钟' },
        { t: 300, text: '力量：俯卧撑、深蹲、臀桥各 3 组' },
        { t: 900, text: '有氧：快走或踏步 12 分钟' },
        { t: 1620, text: '拉伸：全身大肌群各 30 秒' },
        { t: 2040, text: '静坐：闭眼，只数呼吸' },
        { t: 2520, text: '缓缓睁眼，起身' }
      ],
      breath: { in: 4, hold: 7, out: 8 }
    }
  ];

  var TIER_NAME = { 1: '黄阶', 2: '玄阶', 3: '地阶', 4: '天阶', 5: '仙阶' };
  var TIER_COLOR = { 1: '#d9b56c', 2: '#6fc7a8', 3: '#b58ad9', 4: '#f3dc9c', 5: '#f0b8a8' };

  /* 功法熟练度：同一门练得越多越精，灵气加成递增 */
  var GF_LEVELS = [
    { n: 0, name: '入门', need: 0, bonus: 0 },
    { n: 1, name: '小成', need: 3, bonus: 0.1 },
    { n: 2, name: '大成', need: 10, bonus: 0.2 },
    { n: 3, name: '圆满', need: 25, bonus: 0.3 }
  ];

  /* ============================================================
   * 四、现实运动 ↔ 修仙修炼 映射表
   * 这是整个游戏的认知骨架：用户看得懂"我做的事在游戏里是什么"
   * ============================================================ */
  var MAPPING = [
    { real: '起身走动 1 分钟', xian: '踱步术 · 疏经', attr: '身法', gf: 'duobu', why: '打破久坐，血液重新流动' },
    { real: '腹式呼吸 3 分钟', xian: '龟息功 · 吐纳', attr: '神识', gf: 'guixi', why: '心率下降，焦躁缓解' },
    { real: '颈肩拉伸 2 分钟', xian: '引颈诀 · 舒筋', attr: '筋骨', gf: 'yinjing', why: '松开被屏幕锁住的颈椎' },
    { real: '靠墙站立 3 分钟', xian: '靠山立 · 正骨', attr: '筋骨', gf: 'kaoshan', why: '把压弯的脊柱摆回去' },
    { real: '肩背激活 2 分钟', xian: '展翼式 · 开胸', attr: '筋骨', gf: 'zhanyi', why: '打开被键盘锁住的胸腔' },
    { real: '爬两层楼梯', xian: '登云阶 · 行气', attr: '气海', gf: 'dengyun', why: '心肺被唤醒，不追求速度' },
    { real: '桌面俯卧撑 2 分钟', xian: '扶案撑 · 锻体', attr: '体魄', gf: 'fuan', why: '零器械的力量入门' },
    { real: '髋腰拉伸 3 分钟', xian: '拾穗式 · 松髋', attr: '筋骨', gf: 'shisui', why: '久坐让髋关节变紧' },
    { real: '静蹲与臀桥 10 分钟', xian: '虎步 · 固本', attr: '体魄', gf: 'hubu', why: '下肢是久坐人群最弱的一环' },
    { real: '快走 20 分钟', xian: '奔雷走 · 扩海', attr: '气海', gf: 'benlei', why: '气海扩容的主力' },
    { real: '平板支撑 3 组', xian: '铁板桥 · 护腰', attr: '体魄', gf: 'tieban', why: '核心稳了，腰才不痛' },
    { real: '单腿平衡 3 分钟', xian: '金鸡独立 · 定身', attr: '身法', gf: 'hengji', why: '平衡最先随久坐退化' },
    { real: '跳绳 5 分钟', xian: '青鸢 · 轻身', attr: '气海', gf: 'qingyuan', why: '心肺与协调一起练' },
    { real: '完整训练 45 分钟', xian: '金刚不坏 · 闭关', attr: '体魄', gf: 'jingang', why: '一次把力量、有氧、拉伸做完' },
    { real: '写一句复盘', xian: '悟道 · 省身', attr: '神识', gf: null, why: '把身体的感受记下来' },
    { real: '久坐超过 45 分钟', xian: '坐魔入体 · 淤塞', attr: null, gf: null, why: '收益减半，起身一次即可疏通', bad: true }
  ];

  /* ============================================================
   * 五、每日功课与周常
   * ============================================================ */
  var TASKS = [
    { id: 'morning', name: '晨间吐纳', desc: '完成一次龟息功（呼吸吐纳）', qi: 9, stones: 2, icon: '晨' },
    { id: 'stand', name: '起身疏经', desc: '响应久坐提醒起身不少于 3 次', qi: 15, stones: 2, icon: '起' },
    { id: 'main', name: '今日主修', desc: '当日累计修炼满目标时长', qi: 30, stones: 3, icon: '修' },
    { id: 'night', name: '睡前收功', desc: '完成一次拉伸类功法，并写一句复盘', qi: 6, stones: 2, icon: '收' }
  ];

  var TIER_MODE = {
    sanxiu: { name: '散修', desc: '主修 20 分钟，适合第一周与恢复期', min: 20 },
    kuxiu: { name: '苦修', desc: '主修 30 分钟，适合稳定期', min: 30 },
    biguan: { name: '闭关', desc: '主修 45 分钟，适合进阶期', min: 45 }
  };

  /* 周常功课：每周一重置 */
  var WEEKLY = [
    { id: 'w_stand', name: '疏经周课', desc: '本周起身疏经 20 次', goal: 20, metric: 'stand', stones: 30 },
    { id: 'w_formal', name: '主修周课', desc: '本周完成 5 次正式修炼（20 分钟以上）', goal: 5, metric: 'formal', stones: 40 },
    { id: 'w_rest', name: '调息周课', desc: '本周至少调息 1 天', goal: 1, metric: 'rest', stones: 25 }
  ];

  /* ============================================================
   * 六、上限与休息日（防过度运动的核心）
   * ============================================================ */
  var LIMIT = {
    dailySec: 3600,        /* 每日计入灵气的运动时长上限：60 分钟 */
    weeklySec: 18000,      /* 每周计入灵气的运动时长上限：300 分钟（WHO 中高强度上限） */
    singleSec: 2700,       /* 单次上限 45 分钟 */
    firstQi: 10,           /* 每日首修奖励 */
    restSec: 1200,         /* 调息日时长上限 20 分钟 */
    restCapRatio: 0.5,     /* 调息日气海上限比例 */
    restPerWeek: 2,        /* 每周最多调息 2 天 */
    restStones: 10,        /* 完成调息奖励灵石 */
    suggestAfter: 6        /* 连续修行 6 天后建议调息 */
  };

  /* ============================================================
   * 七、久坐守护
   * ============================================================ */
  var SIT = {
    warn: 40,
    clog: 45,
    madCount: 5,
    standBonus: 5,
    dndMax: 3
  };

  var STREAK_MULT = [
    { d: 30, m: 1.5 },
    { d: 14, m: 1.3 },
    { d: 7, m: 1.2 },
    { d: 3, m: 1.1 }
  ];

  /* ============================================================
   * 八、灵石与道具
   * ============================================================ */
  var ITEMS = [
    { id: 'tea', name: '清心茶', desc: '今日免打扰 2 小时', cost: 20, icon: '茶' },
    { id: 'shield', name: '护体金光', desc: '今日淤塞不降收益', cost: 30, icon: '金' },
    { id: 'array', name: '聚灵阵', desc: '今日气海上限提高 20%', cost: 40, icon: '阵' }
  ];

  /* ============================================================
   * 九、成就
   * A. 阶段成就：按境界分链，每境 3-4 个，形成进阶感
   * B. 行为成就：只奖励做过的事，从不唠叨
   * prog(s) 返回 [当前, 目标]，用于进度条
   * ============================================================ */
  var STAGE_ACHIEVES = [
    /* 练气期 */
    { id: 'sa_1', realm: 'lianqi', name: '初醒', desc: '完成第一次修炼', stones: 5, check: function (s) { return s.stats.sessions >= 1; }, prog: function (s) { return [s.stats.sessions, 1]; } },
    { id: 'sa_2', realm: 'lianqi', name: '入门', desc: '修至练气三层', stones: 10, check: function (s) { return s.stage >= 2; }, prog: function (s) { return [s.stage + 1, 3]; } },
    { id: 'sa_3', realm: 'lianqi', name: '气感', desc: '修至练气六层', stones: 15, check: function (s) { return s.stage >= 5; }, prog: function (s) { return [s.stage + 1, 6]; } },
    { id: 'sa_4', realm: 'lianqi', name: '练气圆满', desc: '修至练气九层', stones: 25, check: function (s) { return s.stage >= 8; }, prog: function (s) { return [s.stage + 1, 9]; } },
    /* 筑基期 */
    { id: 'sa_5', realm: 'zhuji', name: '立基', desc: '突破至筑基期', stones: 40, check: function (s) { return s.stage >= 9; }, prog: function (s) { return [s.stage + 1, 10]; } },
    { id: 'sa_6', realm: 'zhuji', name: '固本', desc: '修至筑基中期', stones: 30, check: function (s) { return s.stage >= 10; }, prog: function (s) { return [s.stage + 1, 11]; } },
    { id: 'sa_7', realm: 'zhuji', name: '筑基圆满', desc: '修至筑基后期', stones: 50, check: function (s) { return s.stage >= 11; }, prog: function (s) { return [s.stage + 1, 12]; } },
    /* 金丹期 */
    { id: 'sa_8', realm: 'jindan', name: '凝丹', desc: '突破至金丹期', stones: 80, check: function (s) { return s.stage >= 12; }, prog: function (s) { return [s.stage + 1, 13]; } },
    { id: 'sa_9', realm: 'jindan', name: '丹成', desc: '修至金丹中期', stones: 60, check: function (s) { return s.stage >= 13; }, prog: function (s) { return [s.stage + 1, 14]; } },
    { id: 'sa_10', realm: 'jindan', name: '金丹圆满', desc: '修至金丹后期', stones: 100, check: function (s) { return s.stage >= 14; }, prog: function (s) { return [s.stage + 1, 15]; } },
    /* 元婴期 */
    { id: 'sa_11', realm: 'yuanying', name: '婴成', desc: '突破至元婴期', stones: 120, check: function (s) { return s.stage >= 15; }, prog: function (s) { return [s.stage + 1, 16]; } },
    { id: 'sa_12', realm: 'yuanying', name: '婴满', desc: '修至元婴中期', stones: 90, check: function (s) { return s.stage >= 16; }, prog: function (s) { return [s.stage + 1, 17]; } },
    { id: 'sa_13', realm: 'yuanying', name: '元婴圆满', desc: '修至元婴后期', stones: 150, check: function (s) { return s.stage >= 17; }, prog: function (s) { return [s.stage + 1, 18]; } },
    /* 化神期 */
    { id: 'sa_14', realm: 'huashen', name: '神游', desc: '突破至化神期', stones: 180, check: function (s) { return s.stage >= 18; }, prog: function (s) { return [s.stage + 1, 19]; } },
    { id: 'sa_15', realm: 'huashen', name: '神凝', desc: '修至化神中期', stones: 130, check: function (s) { return s.stage >= 19; }, prog: function (s) { return [s.stage + 1, 20]; } },
    { id: 'sa_16', realm: 'huashen', name: '化神圆满', desc: '修至化神后期', stones: 220, check: function (s) { return s.stage >= 20; }, prog: function (s) { return [s.stage + 1, 21]; } },
    /* 返虚期 */
    { id: 'sa_17', realm: 'fanxu', name: '返虚', desc: '突破至返虚期', stones: 260, check: function (s) { return s.stage >= 21; }, prog: function (s) { return [s.stage + 1, 22]; } },
    { id: 'sa_18', realm: 'fanxu', name: '虚静', desc: '修至返虚中期', stones: 180, check: function (s) { return s.stage >= 22; }, prog: function (s) { return [s.stage + 1, 23]; } },
    { id: 'sa_19', realm: 'fanxu', name: '返虚圆满', desc: '修至返虚后期', stones: 300, check: function (s) { return s.stage >= 23; }, prog: function (s) { return [s.stage + 1, 24]; } },
    /* 大乘期 */
    { id: 'sa_20', realm: 'dacheng', name: '大乘', desc: '突破至大乘期', stones: 360, check: function (s) { return s.stage >= 24; }, prog: function (s) { return [s.stage + 1, 25]; } },
    { id: 'sa_21', realm: 'dacheng', name: '乘满', desc: '修至大乘中期', stones: 240, check: function (s) { return s.stage >= 25; }, prog: function (s) { return [s.stage + 1, 26]; } },
    { id: 'sa_22', realm: 'dacheng', name: '大乘圆满', desc: '修至大乘后期', stones: 420, check: function (s) { return s.stage >= 26; }, prog: function (s) { return [s.stage + 1, 27]; } },
    /* 渡劫期 */
    { id: 'sa_23', realm: 'dujie', name: '临劫', desc: '突破至渡劫期', stones: 500, check: function (s) { return s.stage >= 27; }, prog: function (s) { return [s.stage + 1, 28]; } },
    { id: 'sa_24', realm: 'dujie', name: '劫满', desc: '修至渡劫中期', stones: 320, check: function (s) { return s.stage >= 28; }, prog: function (s) { return [s.stage + 1, 29]; } },
    { id: 'sa_25', realm: 'dujie', name: '渡劫圆满', desc: '修至渡劫后期', stones: 600, check: function (s) { return s.stage >= 29; }, prog: function (s) { return [s.stage + 1, 30]; } },
    { id: 'sa_26', realm: 'dujie', name: '飞升', desc: '渡劫成功，飞升上界', stones: 1000, check: function (s) { return !!s.flown; }, prog: function (s) { return [s.flown ? 1 : 0, 1]; } }
  ];

  var ACHIEVES = [
    { id: 'streak3', name: '道心初现', desc: '道心连击 3 天', stones: 5, check: function (s) { return s.streak.best >= 3; }, prog: function (s) { return [s.streak.best, 3]; } },
    { id: 'streak7', name: '七日不辍', desc: '道心连击 7 天', stones: 10, check: function (s) { return s.streak.best >= 7; }, prog: function (s) { return [s.streak.best, 7]; } },
    { id: 'streak14', name: '两周成习', desc: '道心连击 14 天', stones: 20, check: function (s) { return s.streak.best >= 14; }, prog: function (s) { return [s.streak.best, 14]; } },
    { id: 'streak30', name: '月月精进', desc: '道心连击 30 天', stones: 40, check: function (s) { return s.streak.best >= 30; }, prog: function (s) { return [s.streak.best, 30]; } },
    { id: 'streak60', name: '两月不怠', desc: '道心连击 60 天', stones: 80, check: function (s) { return s.streak.best >= 60; }, prog: function (s) { return [s.streak.best, 60]; } },
    { id: 'streak100', name: '百日道心', desc: '道心连击 100 天', stones: 200, check: function (s) { return s.streak.best >= 100; }, prog: function (s) { return [s.streak.best, 100]; } },

    { id: 'stand20', name: '起身成习', desc: '累计起身 20 次', stones: 5, check: function (s) { return s.stats.stands >= 20; }, prog: function (s) { return [s.stats.stands, 20]; } },
    { id: 'stand100', name: '破坐者', desc: '累计起身 100 次', stones: 20, check: function (s) { return s.stats.stands >= 100; }, prog: function (s) { return [s.stats.stands, 100]; } },
    { id: 'stand500', name: '行云流水', desc: '累计起身 500 次', stones: 80, check: function (s) { return s.stats.stands >= 500; }, prog: function (s) { return [s.stats.stands, 500]; } },

    { id: 'full1', name: '功课圆满', desc: '首次四门功课全满', stones: 10, check: function (s) { return s.stats.fullDays >= 1; }, prog: function (s) { return [s.stats.fullDays, 1]; } },
    { id: 'full10', name: '十日圆满', desc: '累计 10 天功课全满', stones: 40, check: function (s) { return s.stats.fullDays >= 10; }, prog: function (s) { return [s.stats.fullDays, 10]; } },
    { id: 'full30', name: '月满', desc: '累计 30 天功课全满', stones: 120, check: function (s) { return s.stats.fullDays >= 30; }, prog: function (s) { return [s.stats.fullDays, 30]; } },

    { id: 'sit5', name: '知止', desc: '单日久坐不超过 5 小时', stones: 15, check: function (s) { return s.stats.minSitDay !== null && s.stats.minSitDay <= 300; }, prog: function (s) { return [s.stats.minSitDay === null ? 0 : Math.max(0, 300 - s.stats.minSitDay), 300]; } },
    { id: 'long30', name: '半小时', desc: '完成一次 30 分钟以上修炼', stones: 15, check: function (s) { return s.stats.long30 >= 1; }, prog: function (s) { return [s.stats.long30, 1]; } },
    { id: 'long45', name: '闭关有成', desc: '完成一次 45 分钟以上修炼', stones: 30, check: function (s) { return s.stats.long45 >= 1; }, prog: function (s) { return [s.stats.long45, 1]; } },

    { id: 'gf1', name: '功法小成', desc: '任一功法达到小成', stones: 10, check: function (s) { return gfMaxLevel(s) >= 1; }, prog: function (s) { return [gfMaxLevel(s), 1]; } },
    { id: 'gf3', name: '三门小成', desc: '三门功法达到小成', stones: 25, check: function (s) { return gfCountLevel(s, 1) >= 3; }, prog: function (s) { return [gfCountLevel(s, 1), 3]; } },
    { id: 'gfmax', name: '一门圆满', desc: '任一功法达到圆满', stones: 60, check: function (s) { return gfMaxLevel(s) >= 3; }, prog: function (s) { return [gfMaxLevel(s), 3]; } },

    { id: 'attr200', name: '五行初成', desc: '五行总点达到 200', stones: 20, check: function (s) { return attrTotalOf(s) >= 200; }, prog: function (s) { return [attrTotalOf(s), 200]; } },
    { id: 'attr600', name: '五行大成', desc: '五行总点达到 600', stones: 80, check: function (s) { return attrTotalOf(s) >= 600; }, prog: function (s) { return [attrTotalOf(s), 600]; } },
    { id: 'attr1200', name: '五行圆满', desc: '五行总点达到 1200', stones: 300, check: function (s) { return attrTotalOf(s) >= 1200; }, prog: function (s) { return [attrTotalOf(s), 1200]; } },

    { id: 'rest1', name: '知止不殆', desc: '首次完成调息', stones: 10, check: function (s) { return (s.stats.restDays || 0) >= 1; }, prog: function (s) { return [s.stats.restDays || 0, 1]; } },
    { id: 'rest10', name: '张弛有度', desc: '累计调息 10 天', stones: 50, check: function (s) { return (s.stats.restDays || 0) >= 10; }, prog: function (s) { return [s.stats.restDays || 0, 10]; } },
    { id: 'week5', name: '周课常修', desc: '累计完成 5 个周常', stones: 40, check: function (s) { return (s.stats.weekDone || 0) >= 5; }, prog: function (s) { return [s.stats.weekDone || 0, 5]; } },
    { id: 'week20', name: '周课不落', desc: '累计完成 20 个周常', stones: 150, check: function (s) { return (s.stats.weekDone || 0) >= 20; }, prog: function (s) { return [s.stats.weekDone || 0, 20]; } }
  ];

  /* 成就内部用到的查询（放在数据层避免循环依赖） */
  function attrTotalOf(s) {
    var t = 0;
    for (var i = 0; i < ATTRS.length; i++) t += (s.attrs[ATTRS[i].key] || 0);
    return t;
  }
  function gfLevelOf(s, id) {
    var n = (s.gf && s.gf[id]) || 0, lv = 0;
    for (var i = 0; i < GF_LEVELS.length; i++) if (n >= GF_LEVELS[i].need) lv = GF_LEVELS[i].n;
    return lv;
  }
  function gfMaxLevel(s) {
    var m = 0;
    GONGFU.forEach(function (g) { m = Math.max(m, gfLevelOf(s, g.id)); });
    return m;
  }
  function gfCountLevel(s, lv) {
    var c = 0;
    GONGFU.forEach(function (g) { if (gfLevelOf(s, g.id) >= lv) c++; });
    return c;
  }

  /* ============================================================
   * 十、修炼地图：8 个地点，一境一地
   * ============================================================ */
  var MAP_NODES = [
    { key: 'lianqi', x: 60, y: 330 },
    { key: 'zhuji', x: 185, y: 250 },
    { key: 'jindan', x: 315, y: 310 },
    { key: 'yuanying', x: 445, y: 200 },
    { key: 'huashen', x: 565, y: 280 },
    { key: 'fanxu', x: 695, y: 170 },
    { key: 'dacheng', x: 815, y: 240 },
    { key: 'dujie', x: 935, y: 105 }
  ];

  /* ============================================================
   * 十一、剧情模板池（本地规则引擎）
   * ============================================================ */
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
    'return': [
      '{name}，你回来了。\n道心散了，修为还在。从前的一切都还在账户上。\n不必自责，今日完成一次起身，就算重新开始。'
    ],
    rest: [
      '{name}今日调息。\n修行不是把自己逼到墙角，是知道什么时候该收。\n今天不动，明天才动得更好。',
      '身体在恢复。{name}放下功课，只做呼吸。\n这也是修行的一部分。'
    ],
    unlock: [
      '{name}翻开一卷新功法。\n纸页泛黄，字迹却新。上面写的每一个动作，你都做得出来。'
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
    chance: [
      { text: '{name}在起身时无意间撞见了窗外的晚霞。\n那一刻心念通达，灵气自行增长。', stones: 3, qi: 10 },
      { text: '一位路过的前辈看了{name}一眼：\n「坐得少的人，气色都不一样。」\n说完便走了，留下一缕灵气。', stones: 2, qi: 15 },
      { text: '{name}今日的动作比昨日稳了一分。\n这一点点进步，被天地记下了。', stones: 0, qi: 20 },
      { text: '深夜，{name}忽然想起很久没这么认真对待过身体。\n这份念想化成了灵石。', stones: 5, qi: 5 }
    ]
  };

  var FEELS = [
    { id: 'light', name: '轻松' },
    { id: 'normal', name: '一般' },
    { id: 'heavy', name: '沉重' },
    { id: 'sore', name: '酸痛' }
  ];

  global.ZWData = {
    STAGES: STAGES,
    REALMS: REALMS,
    REALM_DEF: REALM_DEF,
    REALM_QI_MULT: REALM_QI_MULT,
    REALM_ORDER: REALM_ORDER,
    REALM_START: REALM_START,
    ATTR_GATE: ATTR_GATE,
    ATTRS: ATTRS,
    ATTR_PER_LEVEL: ATTR_PER_LEVEL,
    ATTR_MAX_LEVEL: ATTR_MAX_LEVEL,
    ATTR_CAP_BY_REALM: ATTR_CAP_BY_REALM,
    ATTR_FX: ATTR_FX,
    GONGFU: GONGFU,
    TIER_NAME: TIER_NAME,
    TIER_COLOR: TIER_COLOR,
    GF_LEVELS: GF_LEVELS,
    MAPPING: MAPPING,
    QUICK: QUICK(),
    TASKS: TASKS,
    TIER_MODE: TIER_MODE,
    WEEKLY: WEEKLY,
    LIMIT: LIMIT,
    SIT: SIT,
    STREAK_MULT: STREAK_MULT,
    ITEMS: ITEMS,
    ACHIEVES: ACHIEVES,
    STAGE_ACHIEVES: STAGE_ACHIEVES,
    MAP_NODES: MAP_NODES,
    STORY: STORY,
    FEELS: FEELS,
    TYPE_NAME: { breath: '吐纳', stretch: '拉伸', walk: '走动', strength: '力量', cardio: '有氧', balance: '平衡' },
    TYPE_STORY: { breath: 'afterBreath', stretch: 'afterStretch', walk: 'afterWalk', strength: 'afterStrength', cardio: 'afterCardio', balance: 'afterBalance' }
  };

  /* 快捷打卡（不跟练，直接记录已完成的运动） */
  function QUICK() {
    return [
      { id: 'walk10', name: '户外快走 10 分钟', qi: 30, attrs: { hai: 2 }, sec: 600, formal: true, icon: '走', type: 'cardio' },
      { id: 'stand30', name: '站立办公 30 分钟', qi: 45, attrs: { jin: 3 }, sec: 1800, formal: false, icon: '站', type: 'stretch' },
      { id: 'water', name: '起身接水', qi: 2, attrs: {}, sec: 30, formal: false, icon: '水', type: 'walk', dailyMax: 8 },
      { id: 'stairs', name: '爬楼梯 2 层', qi: 8, attrs: { hai: 1 }, sec: 120, formal: false, icon: '阶', type: 'cardio', dailyMax: 6 },
      { id: 'train20', name: '完整训练 20 分钟', qi: 70, attrs: { po: 3, hai: 2, jin: 2 }, sec: 1200, formal: true, icon: '炼', type: 'strength' },
      { id: 'train30', name: '完整训练 30 分钟', qi: 105, attrs: { po: 5, hai: 3, jin: 3 }, sec: 1800, formal: true, icon: '炼', type: 'strength' },
      { id: 'train45', name: '完整训练 45 分钟', qi: 200, attrs: { po: 7, hai: 4, jin: 4 }, sec: 2700, formal: true, icon: '炼', type: 'strength' }
    ];
  }
})(window);
