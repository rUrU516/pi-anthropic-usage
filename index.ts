import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const WIDGET_KEY = "pi-anthropic-usage";
// 调试开关：true 时只显示原始 provider response（status + headers），不渲染 usage bar
const DEBUG_RAW_RESPONSE = false;
const BAR_WIDTH = 16;
const BAR_FILLED = "▰";
const BAR_EMPTY = "▱";

// ANSI 24-bit RGB 转义
const RESET_FG = "\x1b[39m";
function rgbFg(r: number, g: number, b: number): string {
  return `\x1b[38;2;${r};${g};${b}m`;
}

// 位置 t ∈ [0, 1] 的渐变颜色：绿(0,255,0) → 黄(255,255,0) → 红(255,0,0)
function gradientColor(t: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(255 * 2 * t);          // 0→0.5： 0→255； 0.5→1： 保持 255
  const g = clamp(255 * 2 * (1 - t));    // 0→0.5： 保持 255； 0.5→1： 255→0
  return rgbFg(r, g, 0);
}

// 把 0..1 的比例渲染成带渐变色的 ▰▱ 进度条
function makeBar(ratio: number, width: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = Math.round(clamped * width);
  let out = "";
  for (let i = 0; i < width; i++) {
    if (i < filled) {
      const t = width === 1 ? 0 : i / (width - 1);
      out += gradientColor(t) + BAR_FILLED + RESET_FG;
    } else {
      out += BAR_EMPTY;
    }
  }
  return out;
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
  // 百分比用同一套渐变色，与 bar 右端色调一致
  const pctColored = `${gradientColor(util)}${pctStr}%${RESET_FG}`;
  return `${label} ${bar} ${pctColored} (${formatRemaining(reset - now)})`;
}

export default function (pi: ExtensionAPI) {
  pi.on("after_provider_response", async (event, ctx) => {
    const headers = (event.headers ?? {}) as Record<string, string>;

    let responseJson: string;
    try {
      responseJson = JSON.stringify({ status: event.status, headers: event.headers });
    } catch {
      responseJson = String(event);
    }

    if (DEBUG_RAW_RESPONSE) {
      ctx.ui.setWidget(WIDGET_KEY, ["[provider response]", responseJson]);
      return;
    }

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

    const line = [seg5h, seg7d].filter(Boolean).join("    ");
    ctx.ui.setWidget(WIDGET_KEY, [line]);
  });
}
