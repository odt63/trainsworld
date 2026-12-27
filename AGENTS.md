# 东京铁路个人版

使用中文交流。目标是精确复刻东京都市圈铁路。先读 README.md、NOTICE.md、trainworld/SPEC.md 和 trainworld/docs/code-map.md。
origin 指向 odt63/trainsworld，upstream 指向 circularsquare/trainsworld。同步前 fetch upstream，检查差异、工作区与存档兼容性，保留本地提交。按任务提交，并更新 CHANGELOG.md 和 ROADMAP.md。

## 开发与验证

- 优先复用上游接口，部署适配集中在 trainworld/app/pages.mjs。保留原版功能、署名、许可和非官方构建标识。仅实施用户已确认的机制变更。
- 在 trainworld/app 使用 Node 22+、Rust stable、wasm32-unknown-unknown、wasm-pack 0.15.0。运行 npm ci、npm run build、node pages.mjs。开发用 npm run dev，生产预览用 npx vite preview。
- 当前 Mac 的工具链装在本地 .git 下。在 trainworld/app 运行以下命令启用。

```sh
root=$(git rev-parse --show-toplevel)
export CARGO_HOME="$root/.git/.cargo" RUSTUP_HOME="$root/.git/.rustup" WASM_PACK_CACHE="$root/.git/.wasm-cache"
export PATH="$CARGO_HOME/bin:$root/.git/build-tools/node_modules/.bin:$PATH"
```

- 每次变更后编译，运行相关测试，在 Chrome 临时配置验证新游戏、东京地图、铺线和客流。涉及存档时验证旧档导入及往返。汇报结果和遗留问题。
- 只向 odt63-trainsworld 发布，域名 train.akioi.dev。发布和 DNS 修改须事先确认。禁止碰博客项目、根域及其他 DNS 记录。令牌只放 GitHub Actions Secrets。main 自动构建，确认允许自动发布后配置 CLOUDFLARE_ACCOUNT_ID 和 CLOUDFLARE_API_TOKEN，再将仓库变量 TRAIN_PAGES_ENABLED 设为 true。
- 发布后验证 HTTPS、两份 WASM、官方版本数据、地形、地图、源码链接及博客可用性。

## 个人云存档

- 生产绑定 TRAIN_SAVES 仅指向 odt63-trainsworld-saves。仅在 train.akioi.dev 使用 /api/saves。不要将生产数据库绑定到预览环境。密钥、会话和存档内容不得写入 Git 或日志。
- Pages Functions 由 trainworld/app 目录下的 Wrangler 自动打包，保留 public/_routes.json。cloud/schema.sql 为幂等初始化脚本。变更后使用隔离本地 D1 验证登录、撤销、分块往返、历史及原版 .save 兼容性。
