import type { ScreenCanvas } from './ScreenCanvas';

/** 뽑기 연출 등급: 결과에 따라 캡슐 색과 뜸 들이는 시간이 달라진다 */
export type GachaTier = 'normal' | 'special' | 'rare';

/** 연출 전체 길이(ms). 희귀일수록 오래 흔들려서 두근거리게 한다. */
export const GACHA_ROLL_MS: Readonly<Record<GachaTier, number>> = { normal: 2000, special: 2500, rare: 3200 };
/** 이 시간이 지나면 Space로 연출을 건너뛸 수 있다 */
export const GACHA_SKIP_AFTER_MS = 600;
/** 결과가 나온 직후 하얀 번쩍임이 사라지는 시간 */
export const GACHA_REVEAL_FLASH_MS = 350;

const DROP_MS = 450; // 캡슐이 위에서 떨어진다
const BURST_MS = 650; // 캡슐이 열리며 빛이 터진다
const PANEL = { x: 230, y: 38, w: 238, h: 200 };
const CX = PANEL.x + PANEL.w / 2;
const CY = 106;
const R = 24;
const WARM = ['#ffd56b', '#ffb0d8', '#d8bbff', '#9fe6ff'];

const TIER_COLOR: Record<GachaTier, string> = { normal: '#7fb4ff', special: '#c28bff', rare: '#ffd56b' };
const SHAKE_LABEL: Record<GachaTier, string> = { normal: '덜컥 덜컥...', special: '뭔가 반짝인다...!', rare: '엄청난 기운이 느껴진다...!!' };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** 캡슐 반쪽을 도트 원으로 그린다 (top: 위쪽 반, 아니면 아래쪽 반) */
function half(ctx: CanvasRenderingContext2D, cx: number, cy: number, top: boolean, color: string, shade: string): void {
  for (let dy = 0; dy < R; dy++) {
    const yy = top ? -dy - 1 : dy;
    const w = Math.floor(Math.sqrt(R * R - (dy + 0.5) * (dy + 0.5)));
    ctx.fillStyle = dy < 3 ? shade : color;
    ctx.fillRect(cx - w, cy + yy, w * 2, 1);
  }
  ctx.fillStyle = '#ffffff'; // 반사광
  if (top) { ctx.fillRect(cx - 14, cy - 15, 7, 2); ctx.fillRect(cx - 16, cy - 12, 2, 5); }
}

function rays(ctx: CanvasRenderingContext2D, color: string, len: number, spin: number, n: number): void {
  ctx.save();
  ctx.translate(CX, CY);
  ctx.rotate(spin);
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.rotate((Math.PI * 2) / n);
    ctx.fillRect(R * 0.6, -2, len, 4);
  }
  ctx.restore();
}

/**
 * 뽑는 중 연출: 캡슐이 떨어지고 → 점점 세게 흔들리며 색이 드러나고 → 열리면서 빛이 터진다.
 * @param t 연출 시작 후 지난 시간(ms)
 */
export function drawGachaPull(c: ScreenCanvas, t: number, tier: GachaTier, time: number): void {
  const total = GACHA_ROLL_MS[tier];
  const shakeEnd = total - BURST_MS;
  const tick = Math.floor(time / 90);
  const tierColor = tier === 'rare' ? WARM[tick % WARM.length] : TIER_COLOR[tier];

  c.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, '#1c2038');
  c.paint((ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    ctx.clip();

    const shaking = t >= DROP_MS && t < shakeEnd;
    const phase = clamp01((t - DROP_MS) / (shakeEnd - DROP_MS)); // 흔들리는 동안 0 -> 1
    const burst = clamp01((t - shakeEnd) / BURST_MS); // 터지는 동안 0 -> 1

    // 뒤에서 점점 밝아지는 후광
    if (t >= DROP_MS) {
      const glow = burst > 0 ? 1 : phase * 0.6;
      ctx.globalAlpha = glow * (0.25 + 0.15 * Math.sin(time / 60));
      ctx.fillStyle = tierColor;
      const gr = R + 8 + glow * 36;
      for (let i = 3; i > 0; i--) { ctx.beginPath(); ctx.arc(CX, CY, (gr * i) / 3, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }

    // 바닥 그림자
    ctx.fillStyle = '#10142a';
    ctx.fillRect(CX - 24, CY + R + 6, 48, 4);

    // 캡슐 위치: 떨어지고 -> 불규칙하게 흔들림
    let ox = 0;
    let oy = 0;
    if (t < DROP_MS) {
      const p = t / DROP_MS;
      oy = -Math.round((1 - p) * (1 - p) * 90);
    } else if (shaking) {
      const s = t - DROP_MS;
      const burstOn = Math.floor(s / 260) % 2 === 0 || phase > 0.7; // 쉬었다가 흔들기를 반복, 막판엔 계속 흔들림
      const amp = (tier === 'rare' ? 2.5 : 1.5) + phase * (tier === 'rare' ? 7 : 5);
      if (burstOn) { ox = Math.round(Math.sin(s / 28) * amp); oy = Math.round(Math.abs(Math.sin(s / 56)) * -amp * 0.4); }
    }
    const cx = CX + ox;
    const cy = CY + oy;

    // 캡슐 색: 처음엔 정체를 알 수 없는 회색빛, 막판에 등급 색이 번쩍 드러난다
    const reveal = burst > 0 || phase > 0.62;
    const flicker = !burst && phase > 0.62 && tick % 3 === 0;
    const top = reveal && !flicker ? tierColor : '#b9c2da';
    const shade = reveal && !flicker ? '#ffffff' : '#d8deee';
    const gap = burst > 0 ? Math.round(burst * 34) : Math.floor(phase * phase * 4); // 벌어지는 틈
    const crack = shaking && phase > 0.45;

    ctx.globalAlpha = burst > 0.75 ? 1 - (burst - 0.75) * 4 : 1;
    half(ctx, cx, cy - gap, true, top, shade);
    half(ctx, cx, cy + gap, false, '#f4f6ff', '#ffffff');
    if (!burst) { // 가운데 띠
      ctx.fillStyle = '#4a5170';
      ctx.fillRect(cx - R, cy - gap - 1, R * 2, 2 + gap * 2);
      if (crack) { // 틈에서 새어 나오는 빛
        ctx.fillStyle = tierColor;
        ctx.fillRect(cx - R + 4, cy - 1, R * 2 - 8, 2);
      }
    }
    ctx.globalAlpha = 1;

    // 열리면서 터지는 빛줄기와 별
    if (burst > 0) {
      ctx.globalAlpha = 1 - burst * 0.5;
      rays(ctx, '#fff6c2', 20 + burst * 110, time / 400, 12);
      rays(ctx, tierColor, 12 + burst * 70, -time / 300, 8);
      ctx.globalAlpha = 1;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + i;
        const d = 14 + burst * (40 + (i % 4) * 22);
        ctx.fillStyle = WARM[i % WARM.length];
        const sz = i % 3 === 0 ? 4 : 2;
        ctx.fillRect(Math.round(CX + Math.cos(a) * d), Math.round(CY + Math.sin(a) * d), sz, sz);
      }
      // 화면 전체가 하얗게 번쩍하며 결과 화면으로 넘어간다
      ctx.globalAlpha = clamp01((burst - 0.45) * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  });

  if (burstOf(t, total) < 0.45) {
    const dots = '.'.repeat(1 + (Math.floor(time / 150) % 3));
    c.textCenter(t < DROP_MS ? '캡슐이 나온다!' : SHAKE_LABEL[tier], 200, tier === 'rare' && t > DROP_MS ? tierColor : '#f7eeff', 11, CX);
    c.textCenter(`뽑는 중${dots}`, 218, '#a0aac2', 9, CX);
  }
}

function burstOf(t: number, total: number): number { return clamp01((t - (total - BURST_MS)) / BURST_MS); }

/** 결과가 나온 직후: 하얀 번쩍임이 서서히 사라지고, 특별 코스튬이면 별이 주변에서 반짝인다 */
export function drawRevealFx(c: ScreenCanvas, since: number, special: boolean, rare: boolean, time: number): void {
  c.paint((ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    ctx.clip();
    if (special && since < 2400) {
      const n = rare ? 18 : 10;
      for (let i = 0; i < n; i++) {
        const life = ((since / 700 + i / n) % 1);
        const a = (i / n) * Math.PI * 2 * 3 + i * 1.7;
        const d = 30 + life * 80;
        ctx.globalAlpha = 1 - life;
        ctx.fillStyle = WARM[(i + Math.floor(time / 120)) % WARM.length];
        const sz = i % 3 === 0 ? 4 : 2;
        ctx.fillRect(Math.round(CX + Math.cos(a) * d), Math.round(112 + Math.sin(a) * d * 0.7), sz, sz);
      }
      ctx.globalAlpha = 1;
    }
    if (since < GACHA_REVEAL_FLASH_MS) {
      ctx.globalAlpha = 1 - since / GACHA_REVEAL_FLASH_MS;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    }
    ctx.restore();
  });
}
