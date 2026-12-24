# agent-platform-admin-ui

企业 AI 接入平台的**管理后台**（管理员 / 运维 / 对话调试），独立前端仓库。终端用户入口是飞书机器人，本仓库不维护面向终端用户的网页客户端。当前产品定位为**单企业、单飞书机器人**：一套部署只服务一家企业，只对应一个飞书机器人；多机器人、多租户 SaaS 为后续可拓展方向。

- Vue 3 + Vite + Element Plus 单页应用
- 镜像内 nginx 只负责托管 SPA 静态产物（history fallback、静态资源缓存、`/healthz`）
- 入口网关（TLS、Basic Auth、`/api/` 与 `/admin/` 反代、SSE 不缓冲策略）由独立部署仓库 `agent-platform-deploy` 维护，不在本仓库
- 前端 history 路由避开 `/api`、`/admin`：用 `/chat`、`/users`、`/rbac`、`/business-roles`、`/mappings`、`/identities`、`/user-tokens`、`/clients`、`/sources`、`/tools`、`/models`；公开落地页为 `/bind-token`（个人令牌绑定）与 `/bind-account`（飞书账号自助绑定）

## 页面

登录、对话调试（历史会话 + SSE 轨迹 + 敏感操作确认 + token 用量）、用户管理（平台角色/业务角色两列与分配弹窗）、平台角色（平台角色与权限、审计日志）、业务角色（业务角色与工具权限）、业务系统映射（含 CSV 导入）、共享服务账号、入站身份绑定、个人令牌绑定、调用方、契约来源、工具目录（统一展示业务工具治理与平台内置工具只读条目，含契约权限待确认提示）、模型配置。

两套授权域分开呈现：路由与菜单只检查平台权限，业务权限只影响 AI 调用业务工具；用户管理可分别分配平台角色与业务角色，两边都允许为空。工具目录对契约移除权限声明后保留的「待确认」权限给出提示，并在治理策略弹窗中由管理员确认。平台角色页的审计日志页签展示审计保留天数，并支持按保留期清理过期审计记录。

管理页面按后端返回的策略能力展示而不是按类型写死：调用方页展示认证方式、是否密钥认证与是否允许停用；入站身份页的提供方选项、绑定提示和手工绑定能力由后端提供方列表返回，本地身份只读。

后端管理接口（`/admin/**`）在平台仓库 `agent-platform` 中维护；本仓库只按同源相对路径调用，不包含后端代码。

## 本地开发

需要 Node.js 20.19+（CI 与 Docker 构建用 Node 22）。

```bash
npm ci
npm run dev        # http://localhost:5173，/api 与 /admin 代理到 http://localhost:8000
```

先启动平台后端（在部署仓库 `agent-platform-deploy` 中启动 postgres 与 agent-platform；本地后端监听 `127.0.0.1:8000`）。种子账号：`admin/admin123`、`staff01/staff123`。

## 构建与镜像

```bash
npm run build      # 产物输出到 dist/
docker build -t agent-platform-admin-ui:local .
```

镜像多阶段构建：`node:22-alpine` 构建 `dist` → `nginx:1.27-alpine` 只托管静态文件（`nginx/default.conf`）。镜像不暴露宿主机端口，由部署仓库的 `gateway` 容器通过 compose 内网反向代理访问。

在部署仓库中使用本仓库镜像：

```bash
cd ../agent-platform-deploy
ADMIN_UI_IMAGE=ghcr.io/<owner>/agent-platform-admin-ui:<版本 tag，如 v0.5.0> docker compose up -d
# 或本地自行构建使用默认 tag：docker build -t agent-platform-admin-ui:local .
```

健康检查：`GET /healthz`。TLS 证书、Basic Auth、域名与服务器部署步骤见部署仓库 `agent-platform-deploy` 的 `README.md`。

## CI

`.github/workflows/build.yml`：

- 推送 `v*` 发布 tag（如 `git tag -a v0.5.0 -m "release v0.5.0" && git push origin v0.5.0`）时由 Dockerfile 内的 `npm ci && npm run build` 构建，并推送镜像 `ghcr.io/<owner>/agent-platform-admin-ui:v0.5.0`
- 普通 `main` 提交不构建镜像，也不维护 `latest`；需要重建某个版本时在 Actions 重跑对应 tag 的 workflow
- 镜像包 `agent-platform-admin-ui` 首次推送后需设为 public，服务器才能 pull
- 服务器发布由部署仓库 `agent-platform-deploy` 的 workflow 手动触发，通过 `admin_ui_tag` 输入填写本次版本 tag（例如 `v0.5.0`）
