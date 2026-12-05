# 看山同频舱 / 知乎灵魂共振器（KanShan Resonance Pod）

> **知乎黑客松 S3 · 赛道 02（AI × 陪伴与交互）**  
> 在线体验地址：[http://39.104.208.35/](http://39.104.208.35/)  
> 拒绝把 AI 做成代替用户读书的「总结机器」，也不让刘看山停留在单向说教——先通过陪伴阅读接住用户在长文里的情绪与疑问，再借助段落信号灯、跨时空时间胶囊与站内高赞观点对照，把交互最终引回人与人之间的共鸣与讨论。

---

## 一、在线体验与评审测试账号

- **公网体验链接**：[http://39.104.208.35/](http://39.104.208.35/)（无需本地环境，打开即用）
- **代码仓库链接**：
  - 主仓库（团队协作与 CI/CD）：`https://github.com/nczracing/kanshan-resonance-pod`
  - 镜像仓库：`https://github.com/Sky33635/kanshan-resonance-pod`
- **内置沙箱测试账号（评审专用）**：
  - 点击页面右上角 **「账号登录」**（或点击文章顶部 **「关注」** 按钮触发登录弹窗），点击 **「使用测试账号一键登录」** 即可完成登录。
  - 测试账号标识：`kanshan_judge`（界面展示昵称：**看山体验官**）。
  - **数据隔离与隐私保障**：沙箱账号不包含任何真实知乎用户数据；测试账号与未登录访客手动导入的文章、聊天记录及阅读记忆均按会话 ID 隔离存储，退出登录或关闭浏览器后自动清理，不会写入公共精选列表。

---

## 二、核心功能与交互链路

1. **6 篇精选长文 + 站内外文章解析导入**
   - 预置 6 篇文学、哲理与工程思考类长文（均含段落指纹、时间胶囊与站内观点缓存）。
   - 支持通过右上角 **「解析新文章」** 粘贴知乎链接或纯文本，按语义长度智能合并分段；若来源为知乎链接，自动提取站内原帖评论作为参考视角；若为个人纯文本，则隐藏公共观点栏，仅保留纯净伴读。
2. **段落级三态信号灯与跨时空时间胶囊**
   - 每段左侧居中设有「共鸣 / 疑惑 / 杠一下」三盏信号灯。点击后触发刘看山情绪反馈，并在右侧呈现同频胶囊与站内高赞正反观点。
   - 用户可撰写 ≤140 字时间胶囊封存到当前段落，触发看山跃起庆祝并立即参与同段流转；点亮任意 3 个段落即可生成《知乎同频共振卡》高清海报并附带扫码链接。
3. **透明背景 3D 刘看山 6 状态陪伴与两段式小憩**
   - 基于 6 状态有限状态机（`GREETING` / `IDLE` / `SLEEPY` / `CONFUSED` / `TYPING` / `DRIBBLING`）驱动透明背景 3D 刘看山动态 GIF（统一调校至 `0.8x` 舒缓速率，状态切换间锁定 `rest_frame.png` 休息帧，并采用内存 Blob 预加载 + 双缓冲消除切图闪烁）。
   - 支持手动 `Alt+S` 或静默 3 分钟自动进入「小憩」：先播放低头入睡片段，定格于低头睡眠帧（小憩期间禁用发送消息，避免打扰节奏），点击「唤醒看山」后再播放抬头揉眼片段回到陪伴状态。
4. **Agnes AI 日常陪伴对话、账号级阅读记忆与联网查证**
   - 具备防 Prompt 注入边界隔离与防注意力崩溃控制，支持基于当前账号近期浏览文章列表的自然对话。
   - 当用户追问超出当前文本范围的知识时，自动触发知乎开放平台接口（`global_search` / `zhihu_search`）检索真实站内证据，并支持 `/api/zhihu/quota` 查看平台额度状态。
5. **全站深浅色主题切换**
   - 顶部导航栏内置浅色 / 深色模式切换（同步适配透明背景刘看山舞台、`html` 首屏防闪烁初始化脚本与 `localStorage` 记忆）。

---

## 三、技术架构与核心目录

- **前端交互**：Next.js 14 (App Router) + TypeScript + Tailwind CSS v3 + Lucide React + `html-to-image` + `qrcode`
- **后端服务**：Next.js Route Handlers (`/api/*`)
- **数据存储**：SQLite (`better-sqlite3`, WAL 模式)，含 `articles`、`paragraphs`、`time_capsules`、`zhihu_viewpoint_cache`、`user_reading_memory`、`kanshan_chat_messages` 六张核心表与 SHA-256 段落内容指纹
- **核心文件一览**：
  - `src/app/page.tsx`：双栏工作台主状态协调（阅读区、伴读状态机、对话记忆、主题切换、认证流）
  - `src/lib/db.ts`：SQLite Schema 初始化、会话隔离清理、段落指纹、胶囊与记忆读写
  - `src/lib/zhihu.ts`：知乎链接解析与评论提取、敏感词校验、知乎开放平台检索与三层降级调度（L1 本地缓存 → L2 知乎搜索 → L3 AI 合成 + Demo 兜底）
  - `src/lib/fsm.ts`：刘看山 6 状态机资源清单（`?v=2` 缓存版本）、两段式小憩时序与人设台词
  - `src/lib/kanshan-prompt.ts`：刘看山人格约束、防注入标签隔离、防注意力崩溃规则与 JSON 容错解析
  - `src/lib/auth.ts`：Session Cookie 解析、沙箱测试账号识别与访客隔离上下文
  - `src/components/ArticleReader.tsx`：全宽头部、左侧三态信号栏与长文正文渲染
  - `src/components/KanshanPod.tsx`：右侧看山舞台（Blob 预加载双缓冲）、同频胶囊抽屉与陪伴对话栏
  - `src/components/ZhihuAuthPromptModal.tsx`：沙箱测试账号一键登录与知乎 OAuth 弹窗
  - `public/assets/kanshan/`：360×360 透明背景 `0.8x` GIF（6 状态主动画 + `rest_frame.png` + `sleepy/{enter.gif,hold.png,wake.gif}` + `placeholders/*.svg`）

---

## 四、本地开发与验证命令

```bash
# 1. 安装依赖
npm install

# 2. 复制环境变量模板（未配置外部 API 时默认 DEMO_FALLBACK_MODE=true 可完整离线演示）
cp .env.example .env.local

# 3. 初始化并预热 SQLite 精选长文库（--reset 可重置演示库）
npx tsx scripts/seed_articles.ts

# 4. 类型检查与生产构建
npx tsc --noEmit
npm run build

# 5. 启动服务（默认 http://localhost:3000）
npm run dev
```

> 本地开发说明：按 `Alt + S` 可立即触发看山低头小憩状态；提交代码前 `.githooks/pre-commit` 会校验公共素材命名与单文件大小上限（10 MB）。

---

## 五、CI/CD 与线上部署说明

项目配置了两套 GitHub Actions 工作流：
- `.github/workflows/ci.yml`：每次推送或 PR 自动执行 `npx tsc --noEmit`、`npx tsx scripts/seed_articles.ts` 与 `npm run build`。
- `.github/workflows/deploy.yml`：推送 `main` 后由阿里云 Ubuntu 自托管 Runner 自动构建并通过 `scripts/deploy.sh` 平滑重启 PM2，同时保留服务器上的 `.env.local` 与 `./data/kanshan.db` 数据卷。
