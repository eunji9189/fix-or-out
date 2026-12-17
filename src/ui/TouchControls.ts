/**
 * 모바일 터치 컨트롤 (DOM 오버레이).
 * 왼손 = 가상 조이스틱(방향키), 오른손 = 액션 버튼(스페이스 바). 가로 모드가 기본이다.
 * 게임 로직은 키보드 입력만 보므로, 터치는 window에 합성 KeyboardEvent를 보내 키보드로 변환한다.
 */

export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse) and (hover: none)').matches; // 주 입력이 터치인 기기(폰·태블릿)만. 터치스크린 노트북은 제외
}

const KEY: Record<string, { code: string; keyCode: number }> = {
  up: { code: 'ArrowUp', keyCode: 38 },
  down: { code: 'ArrowDown', keyCode: 40 },
  left: { code: 'ArrowLeft', keyCode: 37 },
  right: { code: 'ArrowRight', keyCode: 39 },
  space: { code: 'Space', keyCode: 32 },
  escape: { code: 'Escape', keyCode: 27 },
  back: { code: 'Backspace', keyCode: 8 },
};

function fire(type: 'keydown' | 'keyup', name: string): void {
  const k = KEY[name];
  const e = new KeyboardEvent(type, { code: k.code, key: k.code === 'Space' ? ' ' : k.code, bubbles: true, cancelable: true });
  // Phaser는 legacy keyCode로 키를 구분한다 (생성자로 못 넣는 브라우저 대비)
  Object.defineProperty(e, 'keyCode', { get: () => k.keyCode });
  Object.defineProperty(e, 'which', { get: () => k.keyCode });
  // 입력창/계정 패널이 포커스를 갖고 있으면 거기로 보내 Esc·Enter가 먼저 처리되게 한다
  const a = document.activeElement;
  (a && a !== document.body ? a : window).dispatchEvent(e);
}

const CSS = `
#touch-ui { position: fixed; inset: 0; z-index: 50; pointer-events: none; user-select: none; -webkit-user-select: none; touch-action: none; font-family: sans-serif; }
#touch-ui .stick { position: absolute; left: max(24px, env(safe-area-inset-left)); bottom: 24px; width: 132px; height: 132px; border-radius: 50%;
  background: rgba(255,255,255,.12); border: 2px solid rgba(255,255,255,.35); pointer-events: auto; touch-action: none; }
#touch-ui .knob { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%;
  background: rgba(255,255,255,.45); border: 2px solid rgba(255,255,255,.8); }
#touch-ui .btn { position: absolute; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: bold;
  background: rgba(250,204,21,.28); border: 2px solid rgba(250,204,21,.85); border-radius: 50%; pointer-events: auto; touch-action: none; }
#touch-ui .btn.on { background: rgba(250,204,21,.6); }
#touch-ui .act { right: max(28px, env(safe-area-inset-right)); bottom: 28px; width: 112px; height: 112px; font-size: 18px; }
#touch-ui .small { width: 54px; height: 54px; font-size: 12px; background: rgba(255,255,255,.14); border-color: rgba(255,255,255,.5); }
#touch-ui .back { right: max(150px, calc(env(safe-area-inset-right) + 122px)); bottom: 28px; }
#touch-ui .pause { right: max(16px, env(safe-area-inset-right)); top: 12px; width: 60px; height: 60px; font-size: 15px; background: rgba(239,68,68,.3); border-color: rgba(239,68,68,.9); }
#rotate-hint { position: fixed; inset: 0; z-index: 100; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  background: #14121c; color: #fff; font-family: sans-serif; text-align: center; font-size: 18px; }
#rotate-hint .ico { font-size: 56px; animation: rot 1.6s ease-in-out infinite; }
@keyframes rot { 0%,30% { transform: rotate(0); } 70%,100% { transform: rotate(-90deg); } }
@media (max-height: 420px) {
  #touch-ui .stick { width: 104px; height: 104px; bottom: 14px; left: 16px; }
  #touch-ui .knob { width: 44px; height: 44px; margin: -22px 0 0 -22px; }
  #touch-ui .act { width: 88px; height: 88px; bottom: 14px; right: 16px; }
  #touch-ui .back { bottom: 14px; right: 116px; width: 46px; height: 46px; }
}
@media (orientation: portrait) { #rotate-hint { display: flex; } #touch-ui { display: none; } }
`;

export function initTouchControls(): void {
  if (!isTouchDevice()) return;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const hint = document.createElement('div');
  hint.id = 'rotate-hint';
  hint.innerHTML = '<div class="ico">📱</div><div>기기를 가로로 돌려주세요</div>';
  document.body.appendChild(hint);

  const root = document.createElement('div');
  root.id = 'touch-ui';
  root.innerHTML = `
    <div class="stick"><div class="knob"></div></div>
    <div class="btn small back">취소</div>
    <div class="btn small pause">ESC</div>
    <div class="btn act">작업</div>`;
  document.body.appendChild(root);

  const stick = root.querySelector<HTMLElement>('.stick')!;
  const knob = root.querySelector<HTMLElement>('.knob')!;
  const RADIUS = 38; // 노브가 움직이는 최대 반경(px)
  const DEAD = 14; // 이 거리 안은 입력 없음
  let dir: string | null = null;
  let stickId = -1;

  const setDir = (next: string | null): void => {
    if (next === dir) return;
    if (dir) fire('keyup', dir);
    dir = next;
    if (dir) fire('keydown', dir);
  };
  const moveStick = (e: PointerEvent): void => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) { dx = (dx / len) * RADIUS; dy = (dy / len) * RADIUS; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (len < DEAD) { setDir(null); return; }
    // 격자 게임이라 4방향. 두 축이 비슷할 땐 기존 방향을 유지해 떨림을 막는다.
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.2 ? true : Math.abs(dy) > Math.abs(dx) * 1.2 ? false : (dir === 'left' || dir === 'right');
    setDir(horizontal ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
  };
  const endStick = (e: PointerEvent): void => {
    if (e.pointerId !== stickId) return;
    stickId = -1;
    knob.style.transform = '';
    setDir(null);
  };
  stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  /** 누르는 동안 keydown, 떼면 keyup. tap=true면 짧게 눌렀다 뗀다 */
  const bindButton = (sel: string, name: string): void => {
    const el = root.querySelector<HTMLElement>(sel)!;
    let id = -1;
    el.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); fire('keydown', name); e.preventDefault();
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = -1; el.classList.remove('on'); fire('keyup', name);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  bindButton('.act', 'space');
  bindButton('.back', 'back');
  bindButton('.pause', 'escape');

  // 길게 누르기 메뉴/확대/스크롤 방지
  for (const t of ['contextmenu', 'gesturestart']) document.addEventListener(t, (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // 첫 터치에서 전체화면 + 가로 고정을 시도한다 (지원 안 하는 브라우저는 조용히 무시)
  const lock = (): void => {
    const el = document.documentElement;
    const full = el.requestFullscreen ? el.requestFullscreen() : Promise.resolve();
    void full.then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => undefined);
  };
  window.addEventListener('pointerdown', lock, { once: true });
}
