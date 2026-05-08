# pi-anthropic-usage

[Pi Coding Agent](https://pi.dev) 的全局 extension，在 widget 区实时显示 Anthropic（Claude Pro/Max 订阅）的配额利用率。

## 显示效果

```
5h ██░░░░░░░░  3% (4h32m)  │  7d ██░░░░░░░░ 19% (5d23h)
```

- **5h**：5 小时滑动窗口的利用率 + 重置倒计时
- **7d**：7 天滑动窗口的利用率 + 重置倒计时

## 工作原理

每次 pi 调 Anthropic `/v1/messages` 时，响应头里会带 `anthropic-ratelimit-unified-*` 系列字段。本 extension 监听 `after_provider_response` 事件，从响应头提取：

- `anthropic-ratelimit-unified-5h-utilization` / `7d-utilization`（0..1）
- `anthropic-ratelimit-unified-5h-reset` / `7d-reset`（unix 秒）

不发任何额外请求、不接触 OAuth token，零额外成本。

## 安装

放在 `~/.pi/agent/extensions/pi-anthropic-usage/`，pi 启动时自动加载。

非 Anthropic provider 或响应头缺失时不更新 widget，保留上次显示。
