# agent-platform-admin-ui

AI 助手平台的**管理后台**（管理员 / 运维 / 对话调试），独立前端仓库。终端用户入口是飞书机器人，本仓库不维护面向终端用户的网页客户端。

- Vue 3 + Vite + Element Plus 单页应用
- 独立构建为 nginx 镜像：托管 SPA 静态产物，并把 `/api/`、`/admin/` 反代到 `http://agent-platform:8000`
- `/api/v1/chat` 单独关闭缓冲（`proxy_buffering off` / `proxy_cache off` / 1 小时读超时），保证 SSE 逐条到达浏览器
- 前端 history 路由避开 `/api`、`/admin`：用 `/chat`、`/users`、`/rbac`、`/mappings`、`/identities`、`/clients`、`/sources`、`/tools`、`/knowledge`

## 页面

登录、对话调试（历史会话 + SSE 轨迹 + 敏感操作确认 + token 用量）、用户管理、角色权限（RBAC）、业务系统映射（含 CSV 导入）、入站身份绑定、调用方、契约来源、工具目录、知识检索。

后端管理接口（`/admin/**`）在平台仓库 `agent-platform` 中维护；本仓库只按同源相对路径调用，不包含后端代码。

## 本地开发

需要 Node.js 20.19+（CI 与 Docker 构建用 Node 22）。

```bash
npm ci
npm run dev        # http://localhost:5173，/api 与 /admin 代理到 http://localhost:8000
```

先启动平台后端（平台仓库 `agent-platform` 中执行 `docker compose up -d pgvector agent-platform`；本地后端监听 `127.0.0.1:8000`）。种子账号：`admin/admin123`、`staff01/staff123`。

## 构建与镜像

```bash
npm run build      # 产物输出到 dist/
docker build -t agent-platform-admin-ui:local .
```

镜像多阶段构建：`node:22-alpine` 构建 `dist` → `nginx:1.27-alpine` 运行，nginx 配置在 `nginx/` 随镜像发布。

在平台仓库 `agent-platform` 的目录中启动完整栈时，本仓库镜像需先构建好或从 GHCR 拉取：

```bash
# 在平台仓库目录
ADMIN_UI_IMAGE=ghcr.io/<owner>/agent-platform-admin-ui:<sha 或 latest> docker compose up -d --no-build
# 或本地自行构建并用默认 tag：docker build -t agent-platform-admin-ui:local .
# 然后 cd ../agent-platform && docker compose up -d --build
```

nginx 容器启动脚本按运行环境切换配置：

- 未找到证书：监听 80（HTTP-only）
- `deploy/certs` 中有 `fullchain.pem`/`privkey.pem`，或 `deploy/certs/live/$DEMO_DOMAIN/` 下存在证书：自动启用 HTTPS（80 只保留 ACME challenge 与 `/healthz`，其余 301 到 443）
- `BASIC_AUTH_USER` 与 `BASIC_AUTH_HASH` 均非空时启用 Basic Auth，**只作用于管理后台页面**（`/`、`/assets/`）；`/api/`、`/admin/` 走 Bearer JWT，不启用 Basic Auth，避免与 `Authorization` 头冲突

健康检查：`GET /healthz`。

TLS 证书签发（certbot / acme.sh webroot）、Basic Auth 变量、服务器部署步骤由平台仓库统一维护（部署编排、compose、监控与证书目录约定仍在平台仓库的 `deploy/README.md`）。本仓库镜像不内置证书或 `.env`。

## CI

`.github/workflows/build.yml`：

- `main` 分支改动前端路径（`src/**`、`nginx/**`、`Dockerfile`、依赖等）时自动跑 `npm ci && npm run build` 并推送镜像到 GHCR
- 也可在 Actions 手动触发；推送 tag 为 `<commit sha>` 与 `latest`
- 镜像包 `agent-platform-admin-ui` 首次推送后需设为 public，服务器才能 pull
- 服务器发布由平台仓库的 `deploy.yml` 手动触发，通过 `admin_ui_tag` 输入指定本仓库的 commit sha（推荐）或 `latest`
