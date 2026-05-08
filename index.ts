import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const WIDGET_KEY = "pi-anthropic-usage";
const BAR_WIDTH = 10;

// 把 0..1 的比例渲染成 █░ 进度条
function makeBar(ratio: number, width: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = Math.round(clamped * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

// 把秒数格式化成紧凑的 "5d23h" / "4h32m" / "45m" / "30s"
function formatRemaining(secs: number): string {
  if (secs <= 0) return "now";
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (d > 0) return `${d}d${h}h`;
  if (h > 0) return `${h}h${m}m`;
  if (m > 0) return `${m}m`;
  return `${secs}s`;
}

// 拼一段：label + bar + 百分比 + 重置时间
function renderSegment(label: string, utilStr?: string, resetStr?: string): string | null {
  if (typeof utilStr !== "string" || typeof resetStr !== "string") return null;
  const util = Number(utilStr);
  const reset = Number(resetStr);
  if (!Number.isFinite(util) || !Number.isFinite(reset)) return null;
  const now = Math.floor(Date.now() / 1000);
  const pct = Math.round(util * 100);
  const bar = makeBar(util, BAR_WIDTH);
  // pct 用 3 位空间右对齐（个/十/百位都对齐）
  const pctStr = `${pct}`.padStart(3, " ");
  return `${label} ${bar} ${pctStr}% (${formatRemaining(reset - now)})`;
}

export default function (pi: ExtensionAPI) {
  pi.on("after_provider_response", async (event, ctx) => {
    const headers = (event.headers ?? {}) as Record<string, string>;

    const seg5h = renderSegment(
      "5h",
      headers["anthropic-ratelimit-unified-5h-utilization"],
      headers["anthropic-ratelimit-unified-5h-reset"],
    );
    const seg7d = renderSegment(
      "7d",
      headers["anthropic-ratelimit-unified-7d-utilization"],
      headers["anthropic-ratelimit-unified-7d-reset"],
    );

    // 两段都拿不到 → 跳过，保留上一次显示
    if (!seg5h && !seg7d) return;

    const line = [seg5h, seg7d].filter(Boolean).join("  │  ");
    ctx.ui.setWidget(WIDGET_KEY, [line]);
  });
}
