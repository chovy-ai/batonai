# BatonAI Server 腾讯云 TKE + TCR 部署指南

本目录按 [docs/server-design.md](../docs/server-design.md) 组织，部署三层架构：

```text
公网 CLB（腾讯云自动创建）
  -> NGINX Gateway Fabric（Kubernetes Gateway API，nginx 层）
  -> Hertz gateway（公开入口，ClusterIP Service）
  -> Kitex core（业务后端，Headless Service + 客户端负载均衡）
```

当前默认配置支持 **无域名直接通过 CLB 公网 IP 访问 HTTP**（`http://<公网IP>/v1/info`），后续有了域名和证书后可直接开启 HTTPS。

---

## 目录说明

- `deploy/docker/server.Dockerfile`：多阶段构建 `server/cmd/gateway` 与 `server/cmd/core` 两个静态 Linux 镜像。
- `deploy/k8s/addons/nginx-gateway-fabric-values.yaml`：TKE 上安装 F5 NGINX Gateway Fabric 的 Helm 参数（默认创建公网 CLB）。
- `deploy/k8s/charts/batonai/`：BatonAI Helm Chart，包含：
  - `templates/gateway.yaml`：`Gateway` 与 `HTTPRoute`（支持无域名 HTTP 模式及后续 HTTPS + 301 跳转）。
  - `templates/hertz-gateway.yaml`：Hertz gateway `Deployment`、`ClusterIP Service`、`PodDisruptionBudget`。
  - `templates/core.yaml`：Kitex core `Deployment`、**Headless Service（`clusterIP: None`）**、`PodDisruptionBudget`，含 `preStop` 15 秒优雅摘流。
  - `templates/networkpolicy.yaml`：限制 `core:8888` 仅允许同命名空间 `hertz-gateway` 访问。
  - `values-tke.yaml`：腾讯云 TKE + TCR 默认覆盖配置。
- `deploy/scripts/`：镜像构建推送、集群初始化和 Helm / 轻量服务器发布脚本。
- `deploy/lighthouse/`：单机腾讯云轻量应用服务器（Lighthouse）Docker Compose 三层部署配置（`nginx` -> `hertz-gateway` -> `core`，复用已有机器低成本验证）。

---

## 一、腾讯云控制台准备清单

开始前确认以下资源：

1. **TKE 集群**：Kubernetes 1.28+，至少 1 个 `linux/amd64` 节点（建议 2C4G 起步），并已下载 kubeconfig 到本机（`kubectl get nodes` 正常）。
2. **TCR（容器镜像服务）**：
   - 个人版（免费）：地址为 `ccr.ccs.tencentyun.com/<你的命名空间>`，在控制台创建命名空间以及 `batonai-gateway`、`batonai-core` 两个镜像仓库（部分版本支持首次 push 自动创建）。
   - 企业版：地址为 `<实例名>.tencentcloudcr.com/<你的命名空间>`，需在「访问控制」放行本机 IP 或绑定公网访问，并配置 TKE 内网解析。
3. **公网 CLB**：无需手动提前创建，安装 NGINX Gateway Fabric 并创建 `Gateway` 后 TKE 会自动创建按量计费的公网 CLB 并分配公网 IP（若要复用已有 CLB，在 `deploy/k8s/addons/nginx-gateway-fabric-values.yaml` 取消注释 `service.kubernetes.io/tke-existed-lbid`）。

---

## 二、一次性集群初始化

### 1. 安装 Gateway API CRDs 和 NGINX Gateway Fabric

```bash
./deploy/scripts/install-tke-addons.sh
```

> 若 TKE 节点无法直连 `ghcr.io`，可先在本机将 NGINX Gateway Fabric 镜像同步到 TCR，并在 `deploy/k8s/addons/nginx-gateway-fabric-values.yaml` 中取消注释镜像覆盖项后再执行。

### 2. 创建 TCR 镜像拉取凭证（私有仓库需要）

```bash
kubectl create namespace batonai --dry-run=client -o yaml | kubectl apply -f -

kubectl create secret docker-registry tcr-secret \
  --namespace batonai \
  --docker-server=ccr.ccs.tencentyun.com \
  --docker-username='<TCR 用户名>' \
  --docker-password='<TCR 访问凭证/密码>' \
  --dry-run=client -o yaml | kubectl apply -f -
```

> 使用 TCR 企业版时，将 `--docker-server` 改为 `<实例名>.tencentcloudcr.com`。若使用公开仓库，发布时设置 `IMAGE_PULL_SECRET=""`。

---

## 三、构建并推送镜像到 TCR

先登录 TCR：

```bash
docker login ccr.ccs.tencentyun.com
```

构建 `linux/amd64` 镜像并推送：

```bash
export TCR_REGISTRY="ccr.ccs.tencentyun.com/<你的命名空间>"
export IMAGE_TAG="$(git rev-parse --short HEAD)"

# 国内网络可加 GOPROXY=https://goproxy.cn,direct 加速 Go 依赖拉取
./deploy/scripts/build-push-tcr.sh
```

---

## 四、部署到 TKE 并验证

```bash
TCR_REGISTRY="${TCR_REGISTRY}" IMAGE_TAG="${IMAGE_TAG}" ./deploy/scripts/deploy-tke.sh
```

脚本会自动：

1. 用 Helm 部署/升级 `batonai`（`Gateway`、`HTTPRoute`、`hertz-gateway`、`core` Headless Service、`NetworkPolicy`）；
2. 等待 `core` 和 `hertz-gateway` 就绪；
3. 读取 TKE CLB 分配的公网 IP 并请求 `http://<公网IP>/v1/info` 验证。

预期返回：

```json
{
  "code": 0,
  "msg": "ok",
  "trace_id": "...",
  "data": { "info": { "version": "...", "started_at": "..." } }
}
```

排查常用命令：

```bash
kubectl get gateway,httproute,svc,pods -n batonai
kubectl logs -l app.kubernetes.io/component=hertz-gateway -n batonai --tail=50
kubectl logs -l app.kubernetes.io/component=core -n batonai --tail=50
```

---

## 五、后续有域名后升级 HTTPS

拿到已备案域名并把 A 记录指向 CLB 公网 IP 后：

1. 将 TLS 证书（cert-manager 自动签发或腾讯云 SSL 控制台下载）写入 Secret `batonai-tls`：

   ```bash
   kubectl create secret tls batonai-tls \
     --namespace batonai \
     --cert=fullchain.pem \
     --key=privkey.pem
   ```
2. 在 `deploy/k8s/charts/batonai/values-tke.yaml` 开启 TLS 与域名：

   ```yaml
   gateway:
     hostnames:
       - api.example.com
     tls:
       enabled: true
       certificateSecretName: batonai-tls
       redirectHttp: true
   ```
3. 重新执行 `./deploy/scripts/deploy-tke.sh`，即可启用 HTTPS 和 HTTP -> HTTPS 301 跳转。

---

## 六、单机方案：部署到腾讯云轻量应用服务器（Lighthouse + Docker Compose）

若暂不开通 TKE，想直接复用已有腾讯云轻量应用服务器做低成本验证，可使用 [deploy/lighthouse/docker-compose.yml](./lighthouse/docker-compose.yml) 与 [deploy/lighthouse/nginx.conf](./lighthouse/nginx.conf)，同样保留三层网络隔离（宿主机仅开放 80 端口，`core:8888` 仅位于内部网络）。

前提：

1. 本机已配置 `tccli`（具备 `tat:RunCommand` 和 `lighthouse:DescribeInstances` 权限）；
2. 目标轻量服务器已安装 Docker + `docker-compose-v2`，且已完成 `docker login ccr.ccs.tencentyun.com`；
3. 防火墙已放行 TCP 80 端口，且已将 `batonai-gateway`、`batonai-core` 与 `batonai-nginx:1.27-alpine` 推送到 TCR。

一键部署并验证 `/v1/info`：

```bash
LIGHTHOUSE_INSTANCE_ID=lhins-xxxxxxxx \
LIGHTHOUSE_REGION=ap-guangzhou \
TCR_REGISTRY=ccr.ccs.tencentyun.com/batonai \
IMAGE_TAG="$(git rev-parse --short HEAD)" \
./deploy/scripts/deploy-lighthouse.sh
```

---

## 七、GitHub Actions 自动部署流水线

[.github/workflows/deploy-server.yml](../.github/workflows/deploy-server.yml) 在以下场景运行：

- 推送到 `main` 且变更涉及 `server/`、`shared/`、`go.work*`、`deploy/docker/`、`deploy/lighthouse/` 或发布脚本时自动构建推送并部署；
- 在 GitHub Actions 页面手动触发 `workflow_dispatch`，支持指定 `image_tag` 并勾选 `skip_build` 回滚到历史镜像版本。

仓库需要配置以下 Secrets 与 Variables（建议腾讯云部署密钥与业务 COS 密钥分建独立最小权限 CAM 子账号）：

- **Secrets**：
  - 部署链路：`TENCENTCLOUD_SECRET_ID`、`TENCENTCLOUD_SECRET_KEY`（仅含 `tat:RunCommand`、`tat:DescribeInvocationTasks`、`lighthouse:DescribeInstances` 及部署桶 `releases/*` 权限；若另需从 CI 直推 TCR 可保留 `TCR_USERNAME`、`TCR_PASSWORD`）
  - 资源存储（`ResourceService`）：`COS_SECRET_ID`、`COS_SECRET_KEY`（仅授权业务私有/公开双桶的对象读写与分片操作）；数据库二选一：
    - 轻量云内置 PostgreSQL 17（零额外费用，数据持久化在 `/srv/batonai/pgdata`，仅内网通信）：配置 `POSTGRES_PASSWORD`
    - 外部云数据库 PostgreSQL（优先级更高）：配置 `DATABASE_URL`
  - 缓存（Redis，可选）：`REDIS_PASSWORD`（搭配 `REDIS_ADDR` 自动拼接内网 `REDIS_URL`）或完整 `REDIS_URL`
- **Variables**：
  - 部署链路：`TCR_REGISTRY`、`DEPLOY_COS_BUCKET`、`DEPLOY_COS_REGION`、`LIGHTHOUSE_INSTANCE_ID`、`LIGHTHOUSE_REGION`、`LIGHTHOUSE_PUBLIC_IP`
  - 资源存储（`ResourceService`）：`COS_REGION`、`COS_PRIVATE_BUCKET`、`COS_PUBLIC_BUCKET`、可选 `COS_PUBLIC_BASE_URL`（自定义域名或 CDN 前缀；留空则使用 COS 默认公网域名）
  - 缓存（Redis，可选）：`REDIS_ADDR`（例如通过云联网内网互通的 `172.16.0.13:6379`）

> 当 `DATABASE_URL` 与 `POSTGRES_PASSWORD` 均未配置时，部署脚本会跳过 `batonai-migrate` 迁移步骤，且不向 `core` 注入半套 `COS_*` 环境变量（避免 `core` 启动失败）；配置任意一个后，下次发布会自动拉起/连接 PostgreSQL、执行 `batonai-migrate --direction=up` 并启用 `/v1/uploads` 与 `/v1/resources` 接口。
