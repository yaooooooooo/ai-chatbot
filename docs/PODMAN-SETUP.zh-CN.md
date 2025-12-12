# Podman 部署指南

本文档详细说明如何使用 Podman 部署和管理项目所需的 PostgreSQL 和 Redis 服务。

---

## 📚 目录

- [Podman 简介](#podman-简介)
- [单容器部署](#单容器部署)
- [Pod 部署（推荐）](#pod-部署推荐)
- [Podman Compose 部署](#podman-compose-部署)
- [数据持久化](#数据持久化)
- [网络配置](#网络配置)
- [常用命令](#常用命令)
- [故障排除](#故障排除)

---

## Podman 简介

Podman 是一个无守护进程的容器引擎，兼容 Docker 命令。主要优势：

- 无需 root 权限运行
- 无守护进程，更安全
- 支持 Pod 概念（类似 Kubernetes）
- 与 Docker CLI 兼容

---

## 单容器部署

### PostgreSQL

```bash
# 创建数据卷
podman volume create postgres_chatbot_data

# 运行 PostgreSQL 容器
podman run -d \
  --name mypostgres \
  -e POSTGRES_USER=root \
  -e POSTGRES_PASSWORD=123456 \
  -e POSTGRES_DB=chatbot \
  -p 5432:5432 \
  -v postgres_chatbot_data:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16-alpine

# 验证运行状态
podman ps | grep postgres-chatbot

# 测试连接
podman exec -it postgres-chatbot psql -U chatbot -d chatbot -c "SELECT version();"
```

### Redis

```bash
# 创建数据卷
podman volume create redis_chatbot_data

# 运行 Redis 容器
podman run -d \
  --name redis-chatbot \
  -p 6379:6379 \
  -v redis_chatbot_data:/data \
  --restart unless-stopped \
  redis:7-alpine redis-server --appendonly yes

# 验证运行状态
podman ps | grep redis-chatbot

# 测试连接
podman exec -it redis-chatbot redis-cli ping
# 应返回 PONG
```

---

## Pod 部署（推荐）

使用 Pod 可以更好地管理相关容器，共享网络命名空间。

### 创建 Pod

```bash
# 创建 Pod，暴露端口
podman pod create \
  --name chatbot-pod \
  -p 5432:5432 \
  -p 6379:6379

# 查看 Pod 状态
podman pod ps
```

### 在 Pod 中运行容器

```bash
# 创建数据卷
podman volume create postgres_chatbot_data
podman volume create redis_chatbot_data

# 在 Pod 中运行 PostgreSQL
podman run -d \
  --pod chatbot-pod \
  --name postgres-chatbot \
  -e POSTGRES_USER=chatbot \
  -e POSTGRES_PASSWORD=your_secure_password \
  -e POSTGRES_DB=chatbot \
  -v postgres_chatbot_data:/var/lib/postgresql/data \
  postgres:16-alpine

# 在 Pod 中运行 Redis
podman run -d \
  --pod chatbot-pod \
  --name redis-chatbot \
  -v redis_chatbot_data:/data \
  redis:7-alpine redis-server --appendonly yes

# 查看 Pod 中的容器
podman pod ps
podman ps --pod
```

### Pod 管理命令

```bash
# 启动 Pod（包含所有容器）
podman pod start chatbot-pod

# 停止 Pod
podman pod stop chatbot-pod

# 重启 Pod
podman pod restart chatbot-pod

# 删除 Pod（需先停止）
podman pod stop chatbot-pod
podman pod rm chatbot-pod
```

---

## Podman Compose 部署

创建 `podman-compose.yml` 文件：

```yaml
# podman-compose.yml
version: "3.8"

services:
  postgres:
    image: postgres:16-alpine
    container_name: postgres-chatbot
    environment:
      POSTGRES_USER: chatbot
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-chatbot123}
      POSTGRES_DB: chatbot
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U chatbot -d chatbot"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    container_name: redis-chatbot
    command: redis-server --appendonly yes
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
```

### 使用 Podman Compose

```bash
# 安装 podman-compose（如果未安装）
pip install podman-compose

# 启动所有服务
podman-compose up -d

# 查看服务状态
podman-compose ps

# 查看日志
podman-compose logs -f

# 停止所有服务
podman-compose down

# 停止并删除数据卷
podman-compose down -v
```

---

## 数据持久化

### 使用命名卷（推荐）

```bash
# 创建卷
podman volume create postgres_chatbot_data
podman volume create redis_chatbot_data

# 查看卷列表
podman volume ls

# 查看卷详情
podman volume inspect postgres_chatbot_data

# 卷的物理位置（rootless 模式）
# ~/.local/share/containers/storage/volumes/
```

### 使用绑定挂载

```bash
# 创建本地目录
mkdir -p ~/chatbot-data/postgres
mkdir -p ~/chatbot-data/redis

# 使用绑定挂载运行
podman run -d \
  --name postgres-chatbot \
  -v ~/chatbot-data/postgres:/var/lib/postgresql/data:Z \
  ...
```

> **注意**: macOS 上使用 `:Z` 标志处理 SELinux 上下文。

### 数据备份

```bash
# 备份 PostgreSQL
podman exec postgres-chatbot pg_dump -U chatbot chatbot > backup.sql

# 恢复 PostgreSQL
podman exec -i postgres-chatbot psql -U chatbot chatbot < backup.sql

# 备份数据卷
podman volume export postgres_chatbot_data > postgres_backup.tar
podman volume export redis_chatbot_data > redis_backup.tar

# 恢复数据卷
podman volume import postgres_chatbot_data < postgres_backup.tar
```

---

## 网络配置

### 默认网络

Podman 默认使用 `podman` 网络，容器间可以通过容器名互相访问。

### 创建自定义网络

```bash
# 创建网络
podman network create chatbot-network

# 在自定义网络中运行容器
podman run -d \
  --name postgres-chatbot \
  --network chatbot-network \
  ...

# 容器间可以使用容器名访问
# 例如：postgres://postgres-chatbot:5432/chatbot
```

### 查看网络配置

```bash
# 列出网络
podman network ls

# 查看网络详情
podman network inspect chatbot-network

# 查看容器 IP
podman inspect postgres-chatbot | grep IPAddress
```

---

## 常用命令

### 容器管理

```bash
# 列出运行中的容器
podman ps

# 列出所有容器（包括已停止）
podman ps -a

# 启动/停止/重启容器
podman start postgres-chatbot
podman stop postgres-chatbot
podman restart postgres-chatbot

# 删除容器
podman rm postgres-chatbot

# 强制删除运行中的容器
podman rm -f postgres-chatbot
```

### 日志和调试

```bash
# 查看容器日志
podman logs postgres-chatbot

# 实时查看日志
podman logs -f postgres-chatbot

# 查看最后 100 行日志
podman logs --tail 100 postgres-chatbot

# 进入容器 shell
podman exec -it postgres-chatbot bash
podman exec -it redis-chatbot sh
```

### 资源监控

```bash
# 查看容器资源使用
podman stats

# 查看特定容器
podman stats postgres-chatbot redis-chatbot

# 查看容器进程
podman top postgres-chatbot
```

### 镜像管理

```bash
# 拉取镜像
podman pull postgres:16-alpine
podman pull redis:7-alpine

# 列出镜像
podman images

# 删除镜像
podman rmi postgres:16-alpine

# 清理未使用的镜像
podman image prune
```

---

## 故障排除

### 1. 容器无法启动

```bash
# 检查容器日志
podman logs postgres-chatbot

# 检查容器状态
podman inspect postgres-chatbot | grep -A 10 "State"

# 检查端口冲突
sudo lsof -i :5432
sudo lsof -i :6379
```

### 2. 数据库连接失败

```bash
# 确认容器正在运行
podman ps | grep postgres

# 测试数据库连接
podman exec -it postgres-chatbot psql -U chatbot -d chatbot -c "SELECT 1"

# 检查 PostgreSQL 日志
podman logs postgres-chatbot | tail -50
```

### 3. Redis 连接失败

```bash
# 确认容器正在运行
podman ps | grep redis

# 测试 Redis 连接
podman exec -it redis-chatbot redis-cli ping

# 检查 Redis 日志
podman logs redis-chatbot | tail -50
```

### 4. 端口被占用

```bash
# 查看端口占用
lsof -i :5432
lsof -i :6379

# 使用不同端口
podman run -d -p 5433:5432 --name postgres-chatbot ...

# 更新环境变量
POSTGRES_URL=postgres://chatbot:password@localhost:5433/chatbot
```

### 5. 权限问题

```bash
# 检查卷权限
podman volume inspect postgres_chatbot_data

# 对于绑定挂载，确保目录权限正确
chmod 755 ~/chatbot-data/postgres
chown -R 999:999 ~/chatbot-data/postgres  # PostgreSQL 用户
```

### 6. 容器重启策略

```bash
# 设置容器自动重启
podman update --restart unless-stopped postgres-chatbot
podman update --restart unless-stopped redis-chatbot

# 使用 systemd 管理（推荐生产环境）
podman generate systemd --name postgres-chatbot > ~/.config/systemd/user/postgres-chatbot.service
systemctl --user enable postgres-chatbot.service
systemctl --user start postgres-chatbot.service
```

---

## 生产环境建议

### 安全配置

```bash
# 使用强密码
POSTGRES_PASSWORD=$(openssl rand -base64 32)

# 限制网络访问
podman run -d \
  --name postgres-chatbot \
  -p 127.0.0.1:5432:5432 \  # 只允许本地访问
  ...

# Redis 设置密码
podman run -d \
  --name redis-chatbot \
  redis:7-alpine redis-server --requirepass your_redis_password
```

### 资源限制

```bash
podman run -d \
  --name postgres-chatbot \
  --memory 2g \
  --cpus 2 \
  ...
```

### 健康检查

```bash
podman run -d \
  --name postgres-chatbot \
  --health-cmd "pg_isready -U chatbot" \
  --health-interval 10s \
  --health-timeout 5s \
  --health-retries 5 \
  ...
```

---

## 环境变量配置示例

完成 Podman 部署后，更新 `.env.local`：

```env
# PostgreSQL - 使用 Podman 部署
POSTGRES_URL=postgres://chatbot:your_secure_password@localhost:5432/chatbot

# Redis - 使用 Podman 部署
REDIS_URL=redis://localhost:6379

# 如果 Redis 设置了密码
# REDIS_URL=redis://:your_redis_password@localhost:6379
```

---

## 相关资源

- [Podman 官方文档](https://docs.podman.io/)
- [Podman Compose GitHub](https://github.com/containers/podman-compose)
- [PostgreSQL Docker Hub](https://hub.docker.com/_/postgres)
- [Redis Docker Hub](https://hub.docker.com/_/redis)
