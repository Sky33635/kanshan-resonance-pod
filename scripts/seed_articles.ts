import fs from 'fs';
import path from 'path';
import {
  computeParagraphId,
  createTimeCapsule,
  getArticleWithParagraphs,
  getDb,
  getViewpointCache,
  upsertArticleWithParagraphs,
  upsertViewpointCache,
  type SignalType,
  type SourceTier,
} from '../src/lib/db';
import { splitIntoSectionAwareParagraphs } from '../src/lib/text';

interface SeedCapsuleInput {
  signal_type: SignalType;
  content: string;
  reader_alias: string;
  is_verified_zhihu: boolean;
}

interface SeedParagraphInput {
  content: string;
  resonance_count: number;
  confused_count: number;
  debate_count: number;
  support_quote: string;
  support_author: string;
  counter_quote: string;
  counter_author: string;
  source_tier?: SourceTier;
  capsules: SeedCapsuleInput[];
}

interface SeedArticleInput {
  id: string;
  title: string;
  author_name: string;
  author_badge: string;
  source_url: string;
  active_readers_count: number;
  paragraphs: SeedParagraphInput[];
}

const SEED_ARTICLES: SeedArticleInput[] = [
  {
    id: 'zhihu_demo_ai_companion',
    title: '为什么我们需要的不是「全知 AI 老师」，而是能陪我们一起困惑的同频伙伴？',
    author_name: '林深见鹿',
    author_badge: '认知科学 · 人机交互优秀答主',
    source_url: '',
    active_readers_count: 1428,
    paragraphs: [
      {
        content:
          '过去两年，大多数阅读辅助工具都在比拼谁能更快把一万字长文压缩成三行要点。但真正读过厚书或长回答的人都知道，摘要消灭了文本里最珍贵的「犹豫感」与「留白」。当 AI 抢先替你得出结论，你其实丧失了和作者灵魂对视的那三分钟。',
        resonance_count: 184,
        confused_count: 23,
        debate_count: 19,
        support_quote: '效率工具追求的是「到达终点」，而深度阅读的价值恰恰在于「在路上迷路时的思考纹理」。',
        support_author: '陈墨 · 出版编辑',
        counter_quote: '信息过载时代，先用摘要筛选出值得精读的 5% 长文，并不排斥后续的慢阅读。',
        counter_author: '周行 · 产品架构师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '太戳了！每次看 AI 总结完一篇长回答，总觉得像嚼别人嚼过的甘蔗，甜味没了。',
            reader_alias: '深夜潜水员 #402',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '通勤地铁上只有 10 分钟，三行要点还是能救命的，关键是读完摘要后能不能一键回到原段落。',
            reader_alias: '知乎 · 互联网产品盐选作者',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '「和作者灵魂对视的那三分钟」这句话直接收藏，阅读本来就是慢变量。',
            reader_alias: '图书馆靠窗座 #17',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '人类在深夜独自阅读时，最孤独的瞬间往往不是「看不懂某个术语」，而是「读到一句击中内心的话，却不知道此刻屏幕另一端还有谁也在同一行字前停了下来」。这种对共鸣的渴望，本质上是一种跨时空的社交确认。',
        resonance_count: 246,
        confused_count: 12,
        debate_count: 11,
        support_quote: '纸质书时代的批注与借书卡之所以迷人，是因为它留下了「前人曾在此驻足」的温度。',
        support_author: '沈书 · 媒介史研究者',
        counter_quote: '过度实时化的弹幕式批注容易破坏沉浸感，克制的「按需打捞」比满屏飘字更优雅。',
        counter_author: '许微 · 交互设计师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '就像在旧书店买到一本书，翻开某页刚好看见前任主人用铅笔画的波浪线。',
            reader_alias: '旧书摊拾荒者 #88',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'confused',
            content: '如果同一个段落只有赞同的声音，会不会反而变成回音室？',
            reader_alias: '逻辑洁癖患者 #309',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '每当深夜读到好句子，看到旁边的共鸣灯亮着，就会觉得世界其实挺温柔的。',
            reader_alias: '凌晨两点的台灯 #142',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '因此，AI 陪伴产品真正该做的不是扮演一个居高临下的「老师」去纠正读者，而是退后一步，成为一名敏锐的「语义对齐引擎」与「情绪传递员」：当你对某段话感到疑惑或想要反驳时，它负责把散落在时空里的同频知友与对立视角打捞到你面前。',
        resonance_count: 163,
        confused_count: 31,
        debate_count: 27,
        support_quote: '好的副驾不会抢方向盘，只会在你转弯时提醒盲区里还有另一条风景。',
        support_author: '陆航 · AI 应用研究员',
        counter_quote: '如果 AI 不做任何价值判断，如何防止低质量情绪宣泄淹没真正有营养的观点？',
        counter_author: '韩铮 · 社区治理工程师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '「不做全知老师，只做情绪传递员」，这个定位比天天在侧边栏问「需要我帮你写周报吗」舒服太多。',
            reader_alias: '知乎 · AI 交互专栏作者',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'debate',
            content: '前提是打捞出来的观点得有真实出处，不能是模型自己编造的「知友说」。',
            reader_alias: '硬核查证党 #512',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'confused',
            content: '好奇这个「语义对齐」在长文跨段落时怎么保证不跑偏？',
            reader_alias: 'NLP 炼丹师 #074',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '与此同时，一个有生命力的数字伙伴必须学会「克制地呼吸」。当你连续阅读二十分钟毫无动作时，它不该弹出冰冷的广告或催促你打卡，而是悄悄打个盹——用一种不打扰的在场感告诉你：我还在，你随时可以点亮下一个段落。',
        resonance_count: 139,
        confused_count: 8,
        debate_count: 6,
        support_quote: '「不打扰的在场感」（Ambient Presence）是陪伴型硬件和软件最稀缺的交互素质。',
        support_author: '唐宁 · 工业设计讲师',
        counter_quote: '如果动画频率过高或动作过于夸张，反而会分散长文阅读时的注意力。',
        counter_author: '方圆 · 视觉设计师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '看山打瞌睡那个设计太真实了，像图书馆里坐在对面的朋友也在偷偷犯困。',
            reader_alias: '熬夜赶论文 #219',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '终于有不催我「今日已学 0 分钟」的软件了！',
            reader_alias: '反内卷观察员 #631',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '当一篇长文读完，真正留存下来的不是冰冷的阅读时长数字，而是你在哪几段话里产生过思维火花、又与哪些素未谋面的知友完成过一次隔空击掌。把这些微小的共振封存下来，阅读才终于从单机游戏变成了一场温暖的接力。',
        resonance_count: 205,
        confused_count: 9,
        debate_count: 14,
        support_quote: '知识的传递靠结论，但思想的传承靠「问题意识」的接力。',
        support_author: '顾言 · 哲学系博士',
        counter_quote: '社交属性太强会不会让一部分纯粹喜欢独处阅读的人产生压力？匿名代号很关键。',
        counter_author: '夏至 · 自由撰稿人',
        capsules: [
          {
            signal_type: 'resonance',
            content: '匿名代号 + 领域标签的平衡刚刚好，既能看出对方专业背景，又没有熟人社交包袱。',
            reader_alias: '知乎 · 心理学话题答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '读到最后一段点亮第三盏灯，收到共振卡那一刻真有「隔空击掌」的感觉。',
            reader_alias: '夜航船乘客 #105',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '希望能支持把共振卡直接转成知乎想法，让更多没看原文的人也能顺着段落进来讨论。',
            reader_alias: '想法重度用户 #904',
            is_verified_zhihu: false,
          },
        ],
      },
    ],
  },
  {
    id: 'zhihu_demo_slow_engineering',
    title: '大模型时代的「慢工程学」：为什么越强大的模型，越需要笨拙而确定性的软件底座？',
    author_name: '架构师老张',
    author_badge: '分布式系统 · 知乎年度新知答主',
    source_url: '',
    active_readers_count: 986,
    paragraphs: [
      {
        content:
          '很多团队在拿到大模型 API 的第一周，会陷入一种「提示词万能论」的幻觉：仿佛只要把 System Prompt 写得足够长，就能替代数据库索引、状态机和异常处理。但只要真实流量一进来，概率输出的不确定性就会立刻把脆弱的链路击穿。',
        resonance_count: 152,
        confused_count: 14,
        debate_count: 22,
        support_quote: '工程的核心职责，就是把底层的概率性（Probabilistic）封装成用户侧的确定性（Deterministic）。',
        support_author: '李明 · 基础设施负责人',
        counter_quote: '在原型验证阶段，过度设计状态机确实会拖慢迭代速度，关键在于何时从「快跑」切换到「加固」。',
        counter_author: '王悦 · 独立开发者',
        capsules: [
          {
            signal_type: 'resonance',
            content: '血泪教训！上次黑客松全靠 Prompt 硬撑格式，演示现场模型多吐了一句废话直接 JSON.parse 报错。',
            reader_alias: '前端救火队员 #318',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '现在结构化输出（Structured Output）已经稳很多了，状态机主要用来控成本和兜底。',
            reader_alias: '知乎 · 后端架构答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '「把概率性封装成确定性」这句可以直接贴在工位上当座右铭。',
            reader_alias: '代码洁癖 #701',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '真正成熟的 AI 应用架构，往往是「三层漏斗」：能用本地哈希指纹与 SQLite 缓存解决的，绝不发起网络请求；能用轻量级搜索接口拼装的，绝不消耗昂贵的深度推理额度；只有当用户明确要求全网思辨时，才把最稀缺的算力留到刀刃上。',
        resonance_count: 198,
        confused_count: 17,
        debate_count: 9,
        support_quote: '缓存命中率每提升 10%，不仅省钱，更重要的是把交互延迟压进人类感知的 100ms 黄金线以内。',
        support_author: '赵宇 · 性能优化专家',
        counter_quote: '本地缓存如果缺乏失效淘汰机制，热门话题的观点可能会滞后于最新讨论。',
        counter_author: '孙磊 · 数据工程师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '50ms 内的响应速度对陪伴感太重要了，等 5 秒才出字的话，情绪早就凉了。',
            reader_alias: '延迟敏感患者 #112',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'confused',
            content: '段落指纹用全文 SHA-256 的话，原作者改了一个标点符号是不是就匹配不上了？',
            reader_alias: '测试工程师 #445',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '先做 whitespace 标准化再取 SHA-256 前 16 位，已经能防掉大多数排版空格差异了。',
            reader_alias: '架构小学徒 #288',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '更值得警惕的是「演示环境脆弱症」。无数惊艳的 Demo 倒在现场断网、配额耗尽或第三方接口抖动上。优秀的工程团队不会在代码里写死假数据去欺骗自己，而是设计显式的降级开关——系统诚实地告诉用户当前处于离线兜底模式，同时保证核心闭环依然丝滑可用。',
        resonance_count: 141,
        confused_count: 6,
        debate_count: 15,
        support_quote: '优雅降级（Graceful Degradation）不是备胎方案，而是生产系统的一等公民。',
        support_author: '陈岩 · SRE 专家',
        counter_quote: '面向普通 C 端用户时，技术降级提示不宜过于专业，需要翻译成产品化的温柔文案。',
        counter_author: '林溪 · 用户体验研究员',
        capsules: [
          {
            signal_type: 'resonance',
            content: '诚实标出 Demo Fallback 比假装已连上云端高级多了，评委一眼就能看出工程素养。',
            reader_alias: '知乎 · 黑客松评委观察',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'debate',
            content: '离线兜底库如果不持续扩充，新粘贴的冷门文章还是只能靠本地规则拼装。',
            reader_alias: '实用主义者 #829',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '在人机交互界面上，确定性的有限状态机（FSM）同样比自由发散的动画更可靠。打招呼、待机、瞌睡、疑惑、检索、庆祝——每一个状态都有清晰的进入条件与退出边界，既方便前端解耦，也让 3D 美术同学可以像换装一样随时热替换素材。',
        resonance_count: 127,
        confused_count: 11,
        debate_count: 8,
        support_quote: '设计良好的接口契约，能让程序与美术在最后 24 小时并行冲刺而不互相阻塞。',
        support_author: '高远 · 独立游戏制作人',
        counter_quote: '纯 FSM 在面对复合情绪（比如「既疑惑又开心」）时过渡会显得略生硬，需要加一点微动效缓冲。',
        counter_author: '小鱼 · 动效设计师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '黑客松团队最怕前端等美术、美术等前端，定义好 6 个 GIF 文件名热替换简直救命！',
            reader_alias: '3D 建模赶工中 #204',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'confused',
            content: 'Next.js 默认的 Image 优化会把 GIF 抽帧变成静态图，这个坑真的很多人踩过。',
            reader_alias: '知乎 · 全栈开发答主',
            is_verified_zhihu: true,
          },
        ],
      },
      {
        content:
          '所以，不要小看那些看起来「很土」的工程细节：WAL 模式下的 SQLite、140 字长度校验、敏感词拦截、Git 分支隔离。正是这些笨拙而诚实的底座，才托得住台前最轻盈的想象力。',
        resonance_count: 176,
        confused_count: 5,
        debate_count: 7,
        support_quote: '所有看起来举重若轻的魔术，后台都有一整套严丝合缝的机械机关。',
        support_author: '周默 · 技术专栏作者',
        counter_quote: '小团队切忌为了追求完美底座而在前期过度工程化，跑通 MVP 才是第一优先级。',
        counter_author: '阿K · 连续创业者',
        capsules: [
          {
            signal_type: 'resonance',
            content: 'SQLite + better-sqlite3 在黑客松里真的是神器，零运维秒级启动，比配半天 Docker 稳多了。',
            reader_alias: '运维劝退师 #550',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '三人团队按模块分三个分支，不抢同一个 page.tsx，这条写进团队公约！',
            reader_alias: 'Git 冲突受害者 #019',
            is_verified_zhihu: false,
          },
        ],
      },
    ],
  },
  {
    id: 'zhihu_demo_city_loneliness',
    title: '为什么大城市的夜晚越热闹，年轻人反而越需要「轻量级」的灵魂共振？',
    author_name: '北风吹过九月',
    author_badge: '社会学 · 城市观察优秀答主',
    source_url: '',
    active_readers_count: 1842,
    paragraphs: [
      {
        content:
          '我们这一代人并不缺乏社交工具，微信列表里有上千个联系人，群聊每天跳动几百条未读消息。但真正令我们感到疲惫的，恰恰是那种「必须时刻保持礼貌与体面」的高成本强关系，以及无处安放的、细碎的精神共鸣。',
        resonance_count: 289,
        confused_count: 16,
        debate_count: 21,
        support_quote: '现代人的孤独不是「无人可说话」，而是「找不到不需要解释上下文就能懂你的人」。',
        support_author: '温澜 · 心理咨询师',
        counter_quote: '弱关系里的共鸣虽然轻松，但如果长期回避真实的线下摩擦，人际忍耐力也会退化。',
        counter_author: '陆川 · 社会学教师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '「不需要解释上下文就能懂你」，这句话把我想说但说不出来的感觉精准概括了。',
            reader_alias: '五道口夜归人 #618',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '线上匿名共振是情绪补给站，但不能完全替代线下能一起吃火锅的朋友。',
            reader_alias: '知乎 · 心理健康答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '朋友圈越来越不敢发真实想法，反而在匿名批注里敢写两句心里话。',
            reader_alias: '仅三天可见 #332',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '相比于动辄要维持人设的朋友圈，围绕「同一段文字」建立起的临时同盟显得格外干净。你不需要知道对方叫什么、年薪多少，只需要知道三天前的凌晨两点，也有人在这同一句话旁边点了「疑惑」或留下了 40 个字的叹息。',
        resonance_count: 234,
        confused_count: 10,
        debate_count: 13,
        support_quote: '以文本为媒介的「去身份化共鸣」，是互联网早期最令人怀念的乌托邦残影。',
        support_author: '叶青 · 文化评论人',
        counter_quote: '完全去身份化有时也会导致讨论缺乏长期责任感，领域标签（如认证答主）能提供适度锚点。',
        counter_author: '程远 · 社区产品经理',
        capsules: [
          {
            signal_type: 'resonance',
            content: '就像在暴雨夜的屋檐下并肩站了一会儿，雨停了各自离开，却觉得今晚没那么冷了。',
            reader_alias: '屋檐避雨客 #901',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'confused',
            content: '140 字的上限其实很妙，逼着人把想说的话提纯，不会变成满篇废话。',
            reader_alias: '短评爱好者 #127',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '短小精悍的批注反而更容易在两秒内击中下一位读者的心。',
            reader_alias: '字斟句酌 #615',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '更重要的是，真正的共鸣从来不是「盲目附和」。当你对某个流行观点心存怀疑、甚至忍不住想「杠一下」时，最治愈你的往往不是机器人的安慰，而是系统告诉你：别慌，站内还有两位高赞答主也提出了截然相反的反思。',
        resonance_count: 168,
        confused_count: 19,
        debate_count: 34,
        support_quote: '确认「自己的怀疑不是孤立的偏执」，是独立思考者最需要的心理安全感。',
        support_author: '宋哲 · 逻辑学讲师',
        counter_quote: '为了对立而对立的「杠」会消耗阅读心流，把反方观点控制在克制的金句对照刚刚好。',
        counter_author: '莫言之 · 媒体编辑',
        capsules: [
          {
            signal_type: 'debate',
            content: '把「杠一下」做成正经按钮也太懂知乎用户了哈哈哈，有时候真需要有人陪我一起唱反调。',
            reader_alias: '知乎 · 辩论话题活跃者',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '正反观点对照卡比单纯夸我「你说得对」有用一万倍，至少能看到思维的另一面。',
            reader_alias: '双面镜 #451',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '而时间胶囊的魔力在于「延迟满足」。你今晚写下的那句批注，可能此刻房间里只有你一个人看见；但也许半年后某个失眠的考研党或刚入职的新人滑到这一段时，刚好打捞起你的句子，瞬间觉得前路没那么孤单。',
        resonance_count: 215,
        confused_count: 7,
        debate_count: 8,
        support_quote: '异步交互（Asynchronous Connection）降低了社交压迫感，让善意可以跨过时间差精准抵达。',
        support_author: '何夕 · 交互研究学者',
        counter_quote: '如果冷门文章长期没有后来者，写下的胶囊会不会变成沉入海底的独白？',
        counter_author: '白露 · 文艺青年',
        capsules: [
          {
            signal_type: 'resonance',
            content: '写给半年后的陌生人看，这种「跨时空漂流瓶」的浪漫我直接买单。',
            reader_alias: '2026 备考中 #007',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '哪怕只有一个人打捞到，那 140 个字就值了。',
            reader_alias: '海边捡贝壳 #776',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '所以，好的科技产品不必强行把孤独的人拉进喧闹的派对。它只需要在深夜的屏幕一角点亮一盏温柔的灯，摆上一只陪你读书的小狐狸，让你知道：此时此刻，你在精神世界里并不孤单。',
        resonance_count: 261,
        confused_count: 4,
        debate_count: 6,
        support_quote: '科技向善的最高形态，往往体现在对人类脆弱时刻的温柔体察。',
        support_author: '林深 · 人文科技观察者',
        counter_quote: '情感陪伴产品仍需注意边界，不能用拟人化交互诱导用户对软件产生过度依赖。',
        counter_author: '张衡 · AI 伦理研究者',
        capsules: [
          {
            signal_type: 'resonance',
            content: '不强迫社交、不制造焦虑，安安静静陪着读完一篇文章，这就是我理想中的同频舱。',
            reader_alias: '知乎 · 生活方式答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '祝大家在喧嚣的世界里，都能找到自己的同频信号！',
            reader_alias: '星空观测站 #520',
            is_verified_zhihu: false,
          },
        ],
      },
    ],
  },
  {
    id: 'zhihu_demo_critical_thinking',
    title: '信息茧房之外：为什么「正反观点并置」比单向推荐更能训练独立思考？',
    author_name: '思辨实验室',
    author_badge: '逻辑与批判性思维 · 盐选专栏作者',
    source_url: '',
    active_readers_count: 764,
    paragraphs: [
      {
        content:
          '推荐算法最擅长的事，是不断给你喂食符合你原有偏见的内容。久而久之，我们会产生一种错觉：世界上所有聪明人似乎都和我想得一样。直到某天在现实里遇到截然相反的事实，才发现自己的认知模型脆弱不堪。',
        resonance_count: 143,
        confused_count: 15,
        debate_count: 18,
        support_quote: '舒适的共识是思考的安眠药，适度的认知摩擦才是大脑升级的健身房。',
        support_author: '徐朗 · 认知心理学者',
        counter_quote: '普通用户在忙碌一天后打开信息流，本能上确实更倾向于获取情绪安抚而非高强度辩论。',
        counter_author: '安妮 · 内容运营总监',
        capsules: [
          {
            signal_type: 'resonance',
            content: '算法越精准，世界越狭窄。偶尔真需要有人把对立面的好观点直接摆到面前。',
            reader_alias: '破壁人 #241',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '前提是对立观点本身质量要高，如果是纯情绪谩骂，摆出来只会让人更想关闭页面。',
            reader_alias: '知乎 · 社科领域答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '高质量的反方观点就像一面镜子，能照出自己论证里没注意到的盲区。',
            reader_alias: '镜中观察者 #509',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '但单纯把十篇长篇大论的反方文章甩给读者，几乎注定失败——人的工作记忆容量有限，很少有人愿意在读完一篇三千字长文后，再从头去啃另一篇三千字的反驳。真正有效的破壁方式，是在「当前段落」的颗粒度上直接给出高密度的观点对照。',
        resonance_count: 167,
        confused_count: 13,
        debate_count: 11,
        support_quote: '「段落级对照」把批判性阅读的摩擦成本降低了 80%，让思辨顺着阅读流自然发生。',
        support_author: '陆离 · 教育科技研究员',
        counter_quote: '脱离全文语境直接抽取两句金句做对照，有时存在断章取义的风险。',
        counter_author: '严苛 · 法律从业者',
        capsules: [
          {
            signal_type: 'confused',
            content: '断章取义确实是个问题，所以最好标明答主身份，让读者有需要时可以溯源。',
            reader_alias: '严谨控 #603',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '段落颗粒度刚刚好！就像论文里的文献综述，正反两派观点直接并排摆着，一目了然。',
            reader_alias: '科研搬砖工 #815',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '比起看完整篇长文再去评论区翻高赞反驳，这种即时对照省了太多来回划屏的时间。',
            reader_alias: '效率阅读者 #192',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '在知乎生态里，几乎每一个值得讨论的公共议题下，都沉淀着不同专业背景答主的精彩交锋。医学博士与患者家属、一线程序员与产品经理、经济学者与普通打工人——这些天然存在的多元视角，本身就是中文互联网最宝贵的思辨矿藏。',
        resonance_count: 189,
        confused_count: 8,
        debate_count: 10,
        support_quote: '多元专业视角的碰撞，是任何单一通用大模型凭空编造都无法替代的真实人类经验。',
        support_author: '沈涛 · 知识社区观察者',
        counter_quote: '部分热门话题下高赞答案容易向情绪共鸣倾斜，真正的硬核专业回答反而沉在后面。',
        counter_author: '老陈 · 工程技术答主',
        capsules: [
          {
            signal_type: 'resonance',
            content: '这也是为什么一定要接知乎站内真实回答，而不是让 AI 自己左右互搏！',
            reader_alias: '知乎十年老粉 #042',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'debate',
            content: '怎么在检索时把那些低赞但干货满满的专业回答也打捞上来，是个很值得优化的方向。',
            reader_alias: '检索算法同学 #377',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '当我们学会在看到一个精彩论断时，顺手看一眼「补充视角」与「反方反思」，独立思考就不再是一句空洞的口号，而变成了一种肌肉记忆。哪怕最终你依然坚持原来的看法，你的立场也已经经过了对手的锤炼。',
        resonance_count: 154,
        confused_count: 6,
        debate_count: 9,
        support_quote: '真正的成熟，不是没有立场，而是清楚自己立场的边界与代价在哪里。',
        support_author: '许知 · 人文书店店主',
        counter_quote: '警惕「绝对中立主义」陷阱：有些涉及事实底线的问题，并不存在所谓平等的正反两面。',
        counter_author: '林正 · 科学传播者',
        capsules: [
          {
            signal_type: 'resonance',
            content: '「哪怕依然坚持原看法，立场也经过了锤炼」，这句说得太通透了！',
            reader_alias: '思辨练习生 #511',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '科学事实类段落确实不该硬凑反方，应该聚焦在方法论补充或适用条件提醒上。',
            reader_alias: '科普作者 #688',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '每一次点亮段落，都是一次微型的公共讨论。把思考留给人类，把打捞、对齐与归档留给看山——这就是我们希望在这个同频舱里实现的阅读新秩序。',
        resonance_count: 171,
        confused_count: 5,
        debate_count: 7,
        support_quote: '工具的最高境界，是让使用者在离开工具之后依然变得更敏锐、更包容。',
        support_author: '周行健 · 教育心理学博士',
        counter_quote: '任何辅助工具都只是脚手架，别忘了时不时关掉侧边栏，纯粹地读完一本书。',
        counter_author: '木心草 · 纸质书藏书家',
        capsules: [
          {
            signal_type: 'resonance',
            content: '把思考留给人类，把对齐留给看山，这个分工非常健康！',
            reader_alias: '知乎 · 科技评论答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'resonance',
            content: '已点亮本篇第 3 个段落，准备去领我的同频共振卡啦～',
            reader_alias: '夜读打卡人 #999',
            is_verified_zhihu: false,
          },
        ],
      },
    ],
  },
  {
    id: 'zhihu_demo_campus_hackathon',
    title: '48 小时极限黑客松生存指南：小团队如何用「最小可用闭环」打动挑剔的评委？',
    author_name: '熬夜冠军阿哲',
    author_badge: '全栈开发 · 多届黑客松获奖选手',
    source_url: '',
    active_readers_count: 1120,
    paragraphs: [
      {
        content:
          '黑客松最常见的死法，不是技术太难做不出来，而是第一天晚上在白板上画了一个包含登录注册、后台管理、支付系统和多租户权限的宏大蓝图，结果到第二天下午还在调环境依赖，核心亮点功能一行代码没跑通。',
        resonance_count: 231,
        confused_count: 9,
        debate_count: 12,
        support_quote: '黑客松评委在 3 分钟路演里只看一件事：你的核心魔法时刻（Aha Moment）能不能现场丝滑跑通。',
        support_author: 'Kevin · 开源社区导师',
        counter_quote: '如果完全忽略工程规范（如环境变量隔离与异常处理），代码在赛后也很难继续演化成真实产品。',
        counter_author: '林涛 · 技术总监',
        capsules: [
          {
            signal_type: 'resonance',
            content: '太真实了！上次我们队花 8 小时写了个炫酷的登录页，结果核心功能来不及接，血亏。',
            reader_alias: '大三参赛选手 #108',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '先跑通「选文 → 点亮 → 打捞 → 发胶囊 → 导出卡片」这一条主干，比加十个花哨菜单管用。',
            reader_alias: '黑客松老油条 #404',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'debate',
            content: '如果能把演示节奏控制在两分钟内讲清痛点，评委的好感度会直接拉满。',
            reader_alias: '路演打磨中 #312',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '第二个决定成败的细节是「零门槛初体验」。评委点开你的 Demo 时，绝不可能自己去注册账号、找文章链接、再等半分钟冷启动。提前预热 5 篇高质量长文和 60 条真实感十足的种子批注，让评委点一下就能看见饱满的交互反馈，这叫「开箱即用」。',
        resonance_count: 194,
        confused_count: 11,
        debate_count: 14,
        support_quote: '预热数据不是造假，而是把冷启动的「空房间」布置成可立即体验的「样板间」。',
        support_author: '苏菲 · 创投产品顾问',
        counter_quote: '除了预热样板间，也必须支持现场随意粘贴一篇新文章当场解析，才能证明系统不是纯静态网页。',
        counter_author: '老赵 · 资深全栈评委',
        capsules: [
          {
            signal_type: 'resonance',
            content: '「把空房间布置成样板间，同时支持现场贴新文章测试」，这两条缺一不可！',
            reader_alias: '知乎 · 创业方法论答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'debate',
            content: '一定要清晰标注哪些是本地预热库、哪些是实时接口，诚实是黑客松的底线。',
            reader_alias: '开源洁癖 #275',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: 'seed_articles.ts 一键预热 5 篇长文 + 60+ 胶囊，换台电脑 10 秒就能重现演示环境。',
            reader_alias: '脚本狂魔 #533',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '在三人校园团队的协作中，最隐蔽的时间杀手是 Git 冲突。前端同学改界面、后端同学调接口、美术同学换 3D 模型，如果大家都挤在同一个几千行的单文件里修改，最后三小时全用来解冲突，心态很容易直接崩溃。',
        resonance_count: 178,
        confused_count: 7,
        debate_count: 9,
        support_quote: '按功能模块拆出独立组件与独立 Git 分支，是小团队在高压环境下保持心流的关键。',
        support_author: '程旭 · 高校创客社团负责人',
        counter_quote: '分支太多如果长期不合入 main，最后集成阶段同样会爆发「延迟冲突」，建议每 4 小时同步一次。',
        counter_author: '老王 · 敏捷教练',
        capsules: [
          {
            signal_type: 'resonance',
            content: '已经开始 PTSD 了，上次决赛前半小时还在 `git merge` 解冲突差点没赶上提交……',
            reader_alias: 'Git 受害者联盟 #712',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: '把 raw_models/ 加进 .gitignore 太有必要了，上次队友直接把 800MB Blender 原文件 push 上去了。',
            reader_alias: '仓库瘦身专员 #096',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '关于视觉与 IP 呈现，永远记住「少即是多，动效要有情绪指向」。与其把角色做成占满屏幕的复杂 3D 渲染器拖垮浏览器帧率，不如让建模同学导出轻量透明 GIF，交给确定性状态机精准调度：疑惑时歪头、检索时敲键盘、庆祝时运球。',
        resonance_count: 162,
        confused_count: 12,
        debate_count: 10,
        support_quote: '在网页端用透明 GIF + 状态机替代重型 WebGL，能把首屏加载时间压缩到 1 秒以内。',
        support_author: '阿May · 创意前端工程师',
        counter_quote: 'GIF 的边缘锯齿在深色背景下容易暴露，导出时记得做透明通道抗锯齿并保持浅色舞台融合。',
        counter_author: '大宇 · 3D 动画师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '给 3D 同学一个提醒：导出 GIF 时用浅色/透明边缘抗锯齿，放在 160x160 舞台里会超精致！',
            reader_alias: '知乎 · 图形学答主',
            is_verified_zhihu: true,
          },
          {
            signal_type: 'confused',
            content: '如果现场没来得及导出全部 6 个 GIF，只放了其中 2 个也能跑吗？可以自动降级占位图就好。',
            reader_alias: '赶死线选手 #419',
            is_verified_zhihu: false,
          },
        ],
      },
      {
        content:
          '最后 30 分钟，不要再往里塞新功能了。把 `npm run build` 跑通、检查 `.env.local` 有没有误传、把最后导出 PNG 分享卡和 `Alt+S` 瞌睡彩蛋的演示节奏彩排两遍。当你站在台上从容点击鼠标时，你和队友已经赢了一半。',
        resonance_count: 248,
        confused_count: 4,
        debate_count: 5,
        support_quote: '封板（Code Freeze）后的全链路走查，永远比最后半小时写出来的脆弱新特性更有价值。',
        support_author: '林致远 · 黑客松评委',
        counter_quote: '如果发现核心演示路径还有明显视觉瑕疵，快速修掉 CSS 比硬着头皮上台更好。',
        counter_author: '小夏 · UI 设计师',
        capsules: [
          {
            signal_type: 'resonance',
            content: '封板万岁！祝看到这段话的每一支黑客松队伍都能顺利 `npm run build` 零报错！',
            reader_alias: '熬夜冠军预备役 #888',
            is_verified_zhihu: false,
          },
          {
            signal_type: 'resonance',
            content: 'Alt+S 彩蛋快捷键记住了，上台演示的时候一定要秀一下看山打瞌睡！',
            reader_alias: '路演主讲人 #301',
            is_verified_zhihu: false,
          },
        ],
      },
    ],
  },
];

interface PlaceholderSpec {
  key: string;
  label: string;
  bg: string;
  accent: string;
  badge: string;
  eyeExpr: string;
  extraSvg: string;
}

const PLACEHOLDER_SPECS: PlaceholderSpec[] = [
  {
    key: 'greeting',
    label: '入舱唤醒 · GREETING',
    bg: '#EBF3FF',
    accent: '#0066FF',
    badge: 'HI!',
    eyeExpr:
      '<path d="M58 76 Q64 70 70 76" stroke="#1E293B" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M90 76 Q96 70 102 76" stroke="#1E293B" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
    extraSvg:
      '<path d="M126 52 Q138 42 134 62" stroke="#0066FF" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="132" cy="40" r="6" fill="#38BDF8" opacity="0.8"/>',
  },
  {
    key: 'idle',
    label: '陪伴阅读 · IDLE',
    bg: '#F0F7FF',
    accent: '#0284C7',
    badge: '陪伴中',
    eyeExpr:
      '<circle cx="64" cy="76" r="4" fill="#1E293B"/><circle cx="96" cy="76" r="4" fill="#1E293B"/><circle cx="65.5" cy="74.5" r="1.2" fill="#FFFFFF"/><circle cx="97.5" cy="74.5" r="1.2" fill="#FFFFFF"/>',
    extraSvg:
      '<path d="M72 92 Q80 98 88 92" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/>',
  },
  {
    key: 'sleepy',
    label: '打个盹 · SLEEPY',
    bg: '#F3F0FF',
    accent: '#7C3AED',
    badge: 'Zzz',
    eyeExpr:
      '<path d="M58 78 Q64 82 70 78" stroke="#475569" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M90 78 Q96 82 102 78" stroke="#475569" stroke-width="3" fill="none" stroke-linecap="round"/>',
    extraSvg:
      '<text x="112" y="42" font-size="16" font-weight="bold" fill="#7C3AED">Z</text><text x="124" y="30" font-size="12" font-weight="bold" fill="#A78BFA">z</text>',
  },
  {
    key: 'confused',
    label: '收到信号 · CONFUSED',
    bg: '#FFFBEB',
    accent: '#D97706',
    badge: '?!',
    eyeExpr:
      '<circle cx="64" cy="76" r="4.5" fill="#1E293B"/><circle cx="96" cy="74" r="3.5" fill="#1E293B"/><path d="M56 64 L70 67" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>',
    extraSvg:
      '<text x="118" y="48" font-size="22" font-weight="bold" fill="#D97706">?</text>',
  },
  {
    key: 'typing',
    label: '打捞信号 · TYPING',
    bg: '#ECFDF5',
    accent: '#059669',
    badge: '检索中',
    eyeExpr:
      '<rect x="58" y="73" width="12" height="5" rx="2.5" fill="#0F172A"/><rect x="90" y="73" width="12" height="5" rx="2.5" fill="#0F172A"/>',
    extraSvg:
      '<rect x="52" y="108" width="56" height="22" rx="4" fill="#1E293B"/><rect x="58" y="113" width="44" height="10" rx="2" fill="#34D399" opacity="0.85"/>',
  },
  {
    key: 'dribbling',
    label: '封存庆祝 · DRIBBLING',
    bg: '#FFF1F2',
    accent: '#E11D48',
    badge: '封存!',
    eyeExpr:
      '<path d="M58 76 L64 71 L70 76" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M90 76 L96 71 L102 76" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/>',
    extraSvg:
      '<circle cx="122" cy="116" r="11" fill="#FB923C" stroke="#9A3412" stroke-width="2"/><path d="M111 116 H133 M122 105 V127" stroke="#9A3412" stroke-width="1.5"/>',
  },
];

function ensureKanshanPlaceholders(): number {
  const kanshanDir = path.resolve(process.cwd(), 'public', 'assets', 'kanshan');
  const placeholderDir = path.join(kanshanDir, 'placeholders');
  fs.mkdirSync(placeholderDir, { recursive: true });

  const readmePath = path.join(kanshanDir, 'README.md');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      `# 刘看山 3D GIF 热替换槽位\n\n请将透明背景 GIF 按以下精确文件名放入本目录（无需修改任何代码即可生效）：\n- \`greeting.gif\`（打招呼 / 入舱唤醒）\n- \`idle.gif\`（待机 / 陪伴阅读）\n- \`sleepy.gif\`（瞌睡 / 静默防疲劳提醒）\n- \`confused.gif\`（疑惑 / 收到段落信号）\n- \`typing.gif\`（打电脑 / 检索同频信号）\n- \`dribbling.gif\`（运球 / 封存时间胶囊庆祝）\n\n未放入真实 GIF 前，前端会自动回退显示 \`placeholders/*.svg\` 占位图。\n`,
      'utf8'
    );
  }

  for (const spec of PLACEHOLDER_SPECS) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none">
  <circle cx="80" cy="84" r="64" fill="${spec.bg}" stroke="${spec.accent}" stroke-opacity="0.25" stroke-width="2"/>
  <ellipse cx="80" cy="134" rx="34" ry="7" fill="${spec.accent}" fill-opacity="0.14"/>
  <!-- Left & Right Fox Ears -->
  <path d="M44 60 L50 28 L72 48 Z" fill="#FFFFFF" stroke="${spec.accent}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M116 60 L110 28 L88 48 Z" fill="#FFFFFF" stroke="${spec.accent}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M51 54 L54 36 L66 47 Z" fill="${spec.accent}" fill-opacity="0.22"/>
  <path d="M109 54 L106 36 L94 47 Z" fill="${spec.accent}" fill-opacity="0.22"/>
  <!-- Head -->
  <ellipse cx="80" cy="82" rx="40" ry="34" fill="#FFFFFF" stroke="${spec.accent}" stroke-width="2.5"/>
  <!-- Cheeks -->
  <ellipse cx="55" cy="88" rx="6" ry="3.5" fill="#FDA4AF" fill-opacity="0.65"/>
  <ellipse cx="105" cy="88" rx="6" ry="3.5" fill="#FDA4AF" fill-opacity="0.65"/>
  <!-- Eyes -->
  ${spec.eyeExpr}
  <!-- Nose -->
  <ellipse cx="80" cy="84" rx="4" ry="2.8" fill="#1E293B"/>
  <!-- State Extra -->
  ${spec.extraSvg}
  <!-- Status Pill -->
  <rect x="44" y="136" width="72" height="18" rx="9" fill="${spec.accent}"/>
  <text x="80" y="148.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#FFFFFF">${spec.badge}</text>
</svg>
`;
    fs.writeFileSync(path.join(placeholderDir, `${spec.key}.svg`), svg, 'utf8');
  }

  return PLACEHOLDER_SPECS.length;
}

function main(): void {
  const shouldReset = process.argv.includes('--reset');
  const db = getDb();

  if (shouldReset) {
    db.exec(`
      DELETE FROM zhihu_viewpoint_cache;
      DELETE FROM time_capsules;
      DELETE FROM paragraphs;
      DELETE FROM articles;
    `);
    console.log('[seed] 已清空旧数据（--reset 模式）');
  }

  let totalParagraphs = 0;
  let totalCapsulesAdded = 0;
  let totalViewpoints = 0;

  const realJsonPath = path.resolve(process.cwd(), 'scripts', 'real_zhihu_articles.json');
  let articlesToSeed: SeedArticleInput[] = SEED_ARTICLES;
  if (fs.existsSync(realJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(realJsonPath, 'utf8')) as SeedArticleInput[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        articlesToSeed = parsed;
        db.exec(`DELETE FROM articles WHERE id LIKE 'zhihu_demo_%';`);
        const keepIds = parsed.map((a) => a.id);
        const placeholders = keepIds.map(() => '?').join(', ');
        const pruned = db
          .prepare(`DELETE FROM articles WHERE is_prewarmed = 1 AND id NOT IN (${placeholders})`)
          .run(...keepIds);
        if (pruned.changes > 0) {
          console.log(`[seed] 已清理 ${pruned.changes} 篇已下架的历史预热文章`);
        }
        const removedOrigComments = db
          .prepare(`DELETE FROM time_capsules WHERE reader_alias = '原帖精选评论'`)
          .run();
        if (removedOrigComments.changes > 0) {
          console.log(
            `[seed] 已从时间胶囊中移除 ${removedOrigComments.changes} 条与站内高赞观点重合的原帖精选评论`
          );
        }
        console.log(`[seed] 检测到精选长文库 (${parsed.length} 篇)，已切换为精选文学/哲理/专业专栏预热！`);
      }
    } catch {
      console.warn('[seed] 读取 real_zhihu_articles.json 失败，回退内置示范数据');
    }
  }

  for (const articleInput of articlesToSeed) {
    const { paragraphs } = upsertArticleWithParagraphs({
      id: articleInput.id,
      title: articleInput.title,
      author_name: articleInput.author_name,
      author_badge: articleInput.author_badge,
      source_url: articleInput.source_url,
      is_prewarmed: 1,
      active_readers_count: articleInput.active_readers_count,
      paragraphs: articleInput.paragraphs.map((p) => ({
        content: p.content,
        resonance_count: p.resonance_count,
        confused_count: p.confused_count,
        debate_count: p.debate_count,
      })),
    });

    totalParagraphs += paragraphs.length;

    const existingCapsuleRows = db
      .prepare(
        `SELECT tc.id, tc.content, tc.paragraph_id, tc.reader_alias
         FROM time_capsules tc
         JOIN paragraphs p ON p.id = tc.paragraph_id
         WHERE p.article_id = ?`
      )
      .all(articleInput.id) as Array<{
        id: number;
        content: string;
        paragraph_id: string;
        reader_alias: string;
      }>;

    // Remove outdated auto-seeded '原帖精选评论' rows that are no longer in the curated list
    // while keeping matching rows untouched and preserving all user-created capsules.
    const desiredContentsByPid = new Map<string, Set<string>>();
    for (const pInput of articleInput.paragraphs) {
      const pid = computeParagraphId(articleInput.id, pInput.content);
      desiredContentsByPid.set(pid, new Set(pInput.capsules.map((c) => c.content)));
    }

    const deleteStaleSeedCapsule = db.prepare(`DELETE FROM time_capsules WHERE id = ?`);
    const existingCapsuleContents = new Set<string>();
    for (const row of existingCapsuleRows) {
      const desiredSet = desiredContentsByPid.get(row.paragraph_id);
      if (
        row.reader_alias === '原帖精选评论' &&
        (!desiredSet || !desiredSet.has(row.content))
      ) {
        deleteStaleSeedCapsule.run(row.id);
        continue;
      }
      existingCapsuleContents.add(row.content);
    }

    articleInput.paragraphs.forEach((pInput) => {
      const pid = computeParagraphId(articleInput.id, pInput.content);
      upsertViewpointCache({
        paragraphId: pid,
        supportQuote: pInput.support_quote,
        supportAuthor: pInput.support_author,
        counterQuote: pInput.counter_quote,
        counterAuthor: pInput.counter_author,
        sourceTier: pInput.source_tier ?? 'prewarmed',
      });
      totalViewpoints += 1;

      for (const cap of pInput.capsules) {
        if (!existingCapsuleContents.has(cap.content)) {
          createTimeCapsule({
            paragraphId: pid,
            signalType: cap.signal_type,
            content: cap.content,
            readerAlias: cap.reader_alias,
            isVerifiedZhihu: cap.is_verified_zhihu,
          });
          existingCapsuleContents.add(cap.content);
          totalCapsulesAdded += 1;
        }
      }
    });
  }

  // Idempotent migration pass for any other existing zhihu_real_* articles in SQLite
  // (e.g. historical prewarmed articles not listed in real_zhihu_articles.json)
  const seededIds = new Set(articlesToSeed.map((a) => a.id));
  const otherRealArticles = db
    .prepare(`SELECT id FROM articles WHERE id LIKE 'zhihu_real_%'`)
    .all() as Array<{ id: string }>;

  for (const row of otherRealArticles) {
    if (seededIds.has(row.id)) continue;
    const loaded = getArticleWithParagraphs(row.id);
    if (!loaded || loaded.paragraphs.length === 0) continue;

    const oldContents = loaded.paragraphs.map((p) => p.content);
    const joined = oldContents.join('\n');
    const resegmented = splitIntoSectionAwareParagraphs(joined, {
      restoreFlattenedSpaces: true,
    });

    const isSame =
      resegmented.length === oldContents.length &&
      resegmented.every((content, idx) => content === oldContents[idx]);

    if (isSame) continue;

    const oldViewpoints = loaded.paragraphs.map((p) => getViewpointCache(p.id));
    const { paragraphs: updatedParagraphs } = upsertArticleWithParagraphs({
      id: loaded.article.id,
      title: loaded.article.title,
      author_name: loaded.article.author_name,
      author_badge: loaded.article.author_badge,
      source_url: loaded.article.source_url,
      is_prewarmed: loaded.article.is_prewarmed,
      active_readers_count: loaded.article.active_readers_count,
      paragraphs: resegmented.map((content, idx) => ({
        content,
        resonance_count: loaded.paragraphs[idx]?.resonance_count ?? 0,
        confused_count: loaded.paragraphs[idx]?.confused_count ?? 0,
        debate_count: loaded.paragraphs[idx]?.debate_count ?? 0,
      })),
    });

    updatedParagraphs.forEach((p, idx) => {
      if (getViewpointCache(p.id)) return;
      const fallbackCache =
        oldViewpoints[Math.min(idx, oldViewpoints.length - 1)] ??
        oldViewpoints.find((item) => item !== null);
      if (fallbackCache) {
        upsertViewpointCache({
          paragraphId: p.id,
          supportQuote: fallbackCache.support_quote,
          supportAuthor: fallbackCache.support_author,
          counterQuote: fallbackCache.counter_quote,
          counterAuthor: fallbackCache.counter_author,
          sourceTier: fallbackCache.source_tier,
        });
      }
    });
    console.log(
      `[seed] 已按原小节与分段重新切分存量文章 ${loaded.article.id} (${oldContents.length} -> ${resegmented.length} 段)`
    );
  }

  // Remove legacy public orphan uploads (empty owner_key) and expired/ephemeral demo uploads
  const cleanupInfo = db
    .prepare(
      `DELETE FROM articles WHERE is_prewarmed = 0 AND (owner_key = '' OR is_ephemeral = 1)`
    )
    .run();
  if (cleanupInfo.changes > 0) {
    console.log(`[seed] 已清理 ${cleanupInfo.changes} 篇历史公共/临时导入文章`);
  }

  const totalArticlesInDb = (
    db.prepare('SELECT COUNT(*) as cnt FROM articles').get() as { cnt: number }
  ).cnt;
  const totalParagraphsInDb = (
    db.prepare('SELECT COUNT(*) as cnt FROM paragraphs').get() as { cnt: number }
  ).cnt;
  const totalCapsulesInDb = (
    db.prepare('SELECT COUNT(*) as cnt FROM time_capsules').get() as { cnt: number }
  ).cnt;
  const totalViewpointsInDb = (
    db.prepare('SELECT COUNT(*) as cnt FROM zhihu_viewpoint_cache').get() as { cnt: number }
  ).cnt;

  const placeholderCount = ensureKanshanPlaceholders();

  console.log('===============================================');
  console.log('[seed] 看山同频舱数据库与占位素材预热完成！');
  console.log(`- 文章数 (articles):              ${totalArticlesInDb}`);
  console.log(`- 段落指纹数 (paragraphs):        ${totalParagraphsInDb} (本次处理 ${totalParagraphs})`);
  console.log(`- 时间胶囊批注 (time_capsules):   ${totalCapsulesInDb} (本次新增 ${totalCapsulesAdded})`);
  console.log(`- 观点对照缓存 (viewpoint_cache): ${totalViewpointsInDb} (本次写入 ${totalViewpoints})`);
  console.log(`- 看山状态占位图 (placeholders):  ${placeholderCount} 张 SVG`);
  console.log('===============================================');
}

main();
