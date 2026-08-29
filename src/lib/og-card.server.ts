/**
 * One branded social-card renderer for every LiveSocial share link.
 *
 * Entity covers never become the whole Open Graph image: they are cropped into
 * a controlled visual area inside a light, branded 1200x630 composition. The
 * card is rasterised to PNG so Telegram/WhatsApp/X can render it.
 *
 * Runtimes without Cloudflare's HTMLRewriter (the Node dev server) cannot run
 * the renderer; callers fall back to the static branded card there.
 */

export const OG_CARD_VERSION = "3";

const WIDTH = 1200;
const HEIGHT = 630;
/** The real LiveSocial mark, served from the project CDN. */
const BRAND_MARK =
  "https://livesocial.app/__l5e/assets-v1/52e05370-9a66-42c3-a167-569e175e4dcc/live-social-logo.png";

export type CardInput = {
  /** Dominant line — event or community name. */
  title: string;
  /** Compact metadata lines, already localized. */
  lines: string[];
  /** Optional cover, used only inside the framed visual area. */
  cover?: string | null;
};

function escapeHtml(value: string) {
  return value.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&#39;", '"': "&quot;" })[c] ?? c,
  );
}

function clamp(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Light premium canvas, brand header, dominant title, framed visual. */
function cardHtml({ title, lines, cover }: CardInput) {
  const safeTitle = escapeHtml(clamp(title, 46));
  const meta = lines
    .filter(Boolean)
    .slice(0, 3)
    .map(
      (line) =>
        `<div style="display:flex;font-size:32px;color:#4B4B5A;">${escapeHtml(clamp(line, 46))}</div>`,
    )
    .join("");

  // Covers are cropped into this frame; without one we draw a branded
  // map/activity motif so no card ever depends on external artwork.
  const visual = cover
    ? `<img src="${escapeHtml(cover)}" width="430" height="470" style="width:430px;height:470px;object-fit:cover;border-radius:36px;" />`
    : `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:430px;height:470px;border-radius:36px;background:linear-gradient(140deg,#FFE4F3 0%,#EDE6FF 48%,#DCEBFF 100%);">
         <div style="display:flex;align-items:center;justify-content:center;width:250px;height:250px;border-radius:125px;background:linear-gradient(135deg,#FF4FA3 0%,#8B5CF6 55%,#3FA9FF 100%);">
           <img src="${BRAND_MARK}" width="130" height="130" style="width:130px;height:130px;" />
         </div>
         <div style="display:flex;margin-top:34px;font-size:28px;font-weight:700;color:#3B2C55;">livesocial.app</div>
       </div>`;

  return `<div style="display:flex;width:${WIDTH}px;height:${HEIGHT}px;background:#F7F8FA;font-family:Inter;">
  <div style="display:flex;flex-direction:column;justify-content:space-between;width:690px;padding:64px;">
    <div style="display:flex;align-items:center;">
      <img src="${BRAND_MARK}" width="56" height="56" style="width:56px;height:56px;" />
      <div style="display:flex;font-size:34px;font-weight:700;color:#16161D;margin-left:16px;">LiveSocial</div>
    </div>
    <div style="display:flex;flex-direction:column;">
      <div style="display:flex;font-size:66px;font-weight:700;color:#16161D;line-height:1.1;">${safeTitle}</div>
      <div style="display:flex;flex-direction:column;margin-top:24px;">${meta}</div>
    </div>
    <div style="display:flex;align-items:center;">
      <div style="display:flex;width:64px;height:8px;border-radius:4px;background:#FF4FA3;"></div>
      <div style="display:flex;width:64px;height:8px;border-radius:4px;background:#8B5CF6;margin-left:8px;"></div>
      <div style="display:flex;width:64px;height:8px;border-radius:4px;background:#3FA9FF;margin-left:8px;"></div>
      <div style="display:flex;font-size:26px;color:#6B6B7B;margin-left:20px;">livesocial.app</div>
    </div>
  </div>
  <div style="display:flex;align-items:center;justify-content:center;width:510px;height:${HEIGHT}px;background:linear-gradient(160deg,#FFFFFF 0%,#F1EEFF 100%);">
    ${visual}
  </div>
</div>`;
}

/** Subsets Inter to exactly the glyphs used — keeps Cyrillic working and small. */
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" +
  "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя" +
  "0123456789 ·…—-–,.:!?()/@#&'\u2019\u201C\u201D";

async function loadFonts(text: string) {
  const weights = [400, 700] as const;
  const fonts = await Promise.all(
    weights.map(async (weight) => {
      const css = await fetch(
        `https://fonts.googleapis.com/css2?family=Inter:wght@${weight}&text=${encodeURIComponent(ALPHABET + text)}`,
        { headers: { "User-Agent": "Mozilla/5.0" } },
      ).then((r) => r.text());
      const url = /src:\s*url\(([^)]+)\)/.exec(css)?.[1];
      if (!url) return null;
      const data = await fetch(url).then((r) => r.arrayBuffer());
      return { name: "Inter", data, weight, style: "normal" as const };
    }),
  );
  return fonts.filter(Boolean) as {
    name: string;
    data: ArrayBuffer;
    weight: number;
    style: "normal";
  }[];
}

/**
 * Renders the branded card as PNG. Returns null when the runtime cannot
 * rasterise (dev/Node) or anything in the pipeline fails, so callers can
 * serve the static branded fallback instead.
 */
export async function renderOgCard(input: CardInput): Promise<Response | null> {
  if (typeof (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter === "undefined") return null;
  try {
    const { ImageResponse } = await import("workers-og");
    const html = cardHtml(input);
    const fonts = await loadFonts(`LiveSocial livesocial.app ${input.title} ${input.lines.join(" ")}`);
    const response = new ImageResponse(html, {
      width: WIDTH,
      height: HEIGHT,
      format: "png",
      ...(fonts.length ? { fonts } : {}),
    });
    return new Response(response.body, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    });
  } catch (error) {
    console.error("[og-card]", error);
    return null;
  }
}
