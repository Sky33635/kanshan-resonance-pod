## 所属开发分支（请勾选一项）
- [ ] `feat/reading-ui`（左侧阅读区、分享卡、文章导入弹窗）
- [ ] `feat/zhihu-api`（SQLite 数据库、三层调度器、API 路由）
- [ ] `feat/kanshan-3d`（刘看山 6 状态机、舞台组件、3D GIF 资源）
- [ ] `chore / hotfix`（工程配置或紧急修复）

## 本次改动说明
- 

## 合入 `main` 前自检清单
- [ ] 本地已通过 `npx tsc --noEmit` 与 `npm run build`
- [ ] 未提交 `.env.local`、`*.db`、`raw_models/` 等敏感或原始大文件
- [ ] 若改动了 `src/app/page.tsx`，已在团队群内对齐接口契约
- [ ] 若新增了 `/public/assets/kanshan/*.gif`，文件名严格符合 6 个状态槽位且体积控制在 8MB 以内
