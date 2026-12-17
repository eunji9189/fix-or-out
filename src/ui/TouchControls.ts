/**
 * 모바일 터치 컨트롤 (DOM 오버레이).
 * 왼손 = 가상 조이스틱(방향키), 오른손 = 액션 버튼(스페이스 바). 가로 모드가 기본이다.
 * 게임 로직은 키보드 입력만 보므로, 터치는 window에 합성 KeyboardEvent를 보내 키보드로 변환한다.
 */

/** 게임이 실제로 보여지는 크기. 세로 화면이면 90도 돌려 그리므로 가로·세로를 바꿔 돌려준다 */
export function viewSize(): { w: number; h: number; rotated: boolean } {
  const w = window.innerWidth, h = window.innerHeight;
  return isTouchDevice() && h > w ? { w: h, h: w, rotated: true } : { w, h, rotated: false };
}

/** 세로 화면이면 html에 rot 클래스를 붙이고 회전용 크기 변수를 갱신한다 */
export function applyRotation(): void {
  const { rotated } = viewSize();
  const root = document.documentElement;
  root.classList.toggle('rot', rotated);
  root.style.setProperty('--rw', `${window.innerHeight}px`);
  root.style.setProperty('--rh', `${window.innerWidth}px`);
  root.style.setProperty('--sw', `${window.innerWidth}px`);
}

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
  const letter = /^[A-Z]$/.test(name);
  const k = letter ? { code: `Key${name}`, keyCode: name.charCodeAt(0) } : KEY[name];
  const e = new KeyboardEvent(type, { code: k.code, key: letter ? name.toLowerCase() : k.code === 'Space' ? ' ' : k.code, bubbles: true, cancelable: true });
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
#touch-ui .keys { position: absolute; right: max(16px, env(safe-area-inset-right)); bottom: 150px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
#touch-ui .xkey { position: static; width: auto; min-width: 74px; height: 40px; padding: 0 12px; border-radius: 12px; font-size: 14px; background: rgba(103,232,249,.25); border-color: rgba(103,232,249,.9); }
#touch-ui .kbd { position: absolute; left: 50%; bottom: 8px; transform: translateX(-50%); display: none; flex-direction: column; gap: 4px; align-items: center;
  padding: 6px; border-radius: 10px; background: rgba(15,23,42,.72); border: 1px solid rgba(255,255,255,.3); pointer-events: auto; touch-action: none; }
#touch-ui .kbd.show { display: flex; }
#touch-ui .kbd .row { display: flex; gap: 4px; }
#touch-ui .kbd .k { width: 34px; height: 36px; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: bold; font-size: 16px;
  background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.55); border-radius: 6px; }
#touch-ui .kbd .k.on { background: rgba(250,204,21,.7); color: #0f172a; }
@media (max-height: 420px) {
  #touch-ui .keys { bottom: 112px; }
  #touch-ui .kbd .k { width: 30px; height: 30px; font-size: 14px; }
  #touch-ui .stick { width: 104px; height: 104px; bottom: 14px; left: 16px; }
  #touch-ui .knob { width: 44px; height: 44px; margin: -22px 0 0 -22px; }
  #touch-ui .act { width: 88px; height: 88px; bottom: 14px; right: 16px; }
  #touch-ui .back { bottom: 14px; right: 116px; width: 46px; height: 46px; }
}
/* 세로 화면(회전 잠금 등)이면 게임과 컨트롤을 90도 돌려 가로처럼 보여 준다 */
html.rot #game, html.rot #touch-ui { position: fixed; left: 0; top: 0; right: auto; bottom: auto; width: var(--rw); height: var(--rh); transform-origin: 0 0; transform: translateX(var(--sw)) rotate(90deg); }
`;

let kbdEl: HTMLElement | null = null;
let keysEl: HTMLElement | null = null;

/** 코딩 중에만 화면 키보드를 보여 준다 (터치 기기에서만 동작) */
export function setTouchKeyboard(on: boolean): void {
  kbdEl?.classList.toggle('show', on);
}

/** 화면별 추가 키 버튼(예: 옷장의 R). 빈 배열이면 모두 숨긴다 */
export function setTouchKeys(keys: { label: string; key: string }[]): void {
  if (!keysEl) return;
  keysEl.replaceChildren();
  for (const { label, key } of keys) {
    const b = document.createElement('div');
    b.className = 'btn xkey';
    b.textContent = label;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120);
      fire('keydown', key); fire('keyup', key);
    });
    keysEl.appendChild(b);
  }
}

export function initTouchControls(): void {
  if (!isTouchDevice()) return;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  applyRotation();
  window.addEventListener('resize', applyRotation);
  window.addEventListener('orientationchange', applyRotation);
  const root = document.createElement('div');
  root.id = 'touch-ui';
  root.innerHTML = `
    <div class="stick"><div class="knob"></div></div>
    <div class="btn small back">취소</div>
    <div class="btn small pause">ESC</div>
    <div class="btn act">확인</div>
    <div class="keys"></div>
    <div class="kbd">${['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((r) => `<div class="row">${[...r].map((c) => `<div class="k" data-k="${c}">${c}</div>`).join('')}</div>`).join('')}</div>`;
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
    if (document.documentElement.classList.contains('rot')) [dx, dy] = [dy, -dx]; // 화면 90도 회전 보정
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

  // 글자 키보드(코딩 입력용): 탭하면 해당 글자 키를 누른 것으로 처리
  kbdEl = root.querySelector<HTMLElement>('.kbd');
  keysEl = root.querySelector<HTMLElement>('.keys');
  kbdEl!.addEventListener('pointerdown', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('.k');
    if (!k) return;
    e.preventDefault();
    k.classList.add('on');
    setTimeout(() => k.classList.remove('on'), 120);
    fire('keydown', k.dataset.k!); fire('keyup', k.dataset.k!);
  });

  // 길게 누르기 메뉴/확대/스크롤 방지
  for (const t of ['contextmenu', 'gesturestart']) document.addEventListener(t, (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

}
