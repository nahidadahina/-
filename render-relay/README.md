# 月薪喵 Render 入口

这是一个无状态 Node 20 反向代理，适合部署到 Render 作为大陆移动网络的备用 HTTPS 入口。它不保存对话、不保存 API Key，业务请求继续转发到现有 Cloudflare Worker。

## Render 设置

1. 将 `render-relay` 目录推送到 GitHub，或在 Render 选择该目录部署。
2. 选择 Docker 部署，Render 会使用本目录的 `Dockerfile`。
3. 设置环境变量：

```text
UPSTREAM_BASE_URL=https://yuexinmiao-relay.fengjianliuxu.workers.dev
```

4. 健康检查路径使用 `/api/health`。
5. 部署成功后，用 Render 提供的 HTTPS URL 测试：

```text
https://你的服务.onrender.com/api/health
```

## 代理路径

`/api/time`、`/api/learning/*`、`/v1/audio/transcriptions`、`/v1/chat/completions` 和 `/v1/responses` 会原样转发。请求体上限 12 MB，超时 25 秒，并保留 multipart Content-Type 和 Authorization 头。

## 重要限制

Render 免费实例可能休眠、受额度限制，首次请求会有冷启动延迟；香港或新加坡区域是否可选、免费计划额度和网络质量以 Render 控制台当前页面为准。它适合作为测试/备用入口，不能保证所有中国大陆运营商长期稳定。
