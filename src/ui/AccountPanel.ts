/** 이메일 계정 패널 (HTML 오버레이). 입력창은 캔버스에 못 그리므로 게임 위에 띄운다. */
import { currentAccount, fetchProfile, saveDisplayName, signIn, signOut, signUp } from '../systems/CloudSystem';

const CSS = `
#acct{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(4,10,30,.78);z-index:10;font-family:'Malgun Gothic',system-ui,sans-serif}
#acct .box{width:min(360px,90vw);background:linear-gradient(#173f8f,#0f2d6b);border:3px solid #4a95f0;border-radius:4px;box-shadow:0 0 0 2px #06102e,inset 0 0 0 2px #c9e8ff,inset 0 0 0 4px #1a3f8c,0 0 0 4px #c9e8ff;padding:20px;color:#e6f3ff;font-size:14px}
#acct h2{margin:0 0 12px;font-size:16px;color:#ffd84d}
#acct label{display:block;margin:8px 0 3px;color:#a9c8f0;font-size:12px}
#acct input{width:100%;box-sizing:border-box;padding:7px 8px;background:#0b1f4d;border:1px solid #4a95f0;border-radius:3px;color:#fff;font-size:14px}
#acct input[readonly]{color:#a9c8f0}
#acct .row{display:flex;gap:8px;margin-top:14px}
#acct button{flex:1;padding:8px;background:#2a63c4;border:1px solid #8fd3ff;border-radius:3px;color:#fff;font-size:14px;cursor:pointer}
#acct button:hover{background:#3d86e8}
#acct .msg{min-height:18px;margin-top:10px;font-size:12px;color:#f87171}
#acct .ok{color:#86efac}
#acct .hint{margin:0 0 4px;font-size:12px;color:#a9c8f0;line-height:1.5}
`;

let root: HTMLDivElement | null = null;
export const isAccountPanelOpen = (): boolean => root !== null;

/** 패널을 연다. 닫힐 때 onClose가 불린다. 키 입력이 게임으로 새지 않게 막는다. */
export function openAccountPanel(onClose: () => void): void {
  if (root) return;
  if (!document.getElementById('acct-css')) {
    const st = document.createElement('style'); st.id = 'acct-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.id = 'acct';
  for (const t of ['keydown', 'keyup']) el.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && (e as KeyboardEvent).key === 'Escape') close(); });
  document.body.appendChild(el);
  root = el;
  const close = (): void => { el.remove(); root = null; onClose(); };

  const render = async (): Promise<void> => {
    const acc = currentAccount();
    if (!acc) renderSignedOut(el, close);
    else await renderSignedIn(el, close);
  };
  void render();
}

const html = (box: string): string => `<div class="box">${box}</div>`;
const q = <T extends HTMLElement>(el: HTMLElement, sel: string): T => el.querySelector(sel) as T;

function renderSignedOut(el: HTMLDivElement, close: () => void): void {
  el.innerHTML = html(`
    <h2>이메일 계정</h2>
    <p class="hint">로그인하면 진행 상황이 계정에 저장되어 다른 기기에서도 이어할 수 있고, 내 기록이 전체 명예의 전당에 올라갑니다.</p>
    <label>이메일</label><input id="a-email" type="email" autocomplete="email">
    <label>비밀번호 (6자 이상)</label><input id="a-pw" type="password" autocomplete="current-password">
    <div class="row"><button id="a-in">로그인</button><button id="a-up">가입</button><button id="a-x">닫기</button></div>
    <div class="msg" id="a-msg"></div>`);
  const msg = q<HTMLDivElement>(el, '#a-msg');
  const run = async (fn: typeof signIn): Promise<void> => {
    const email = q<HTMLInputElement>(el, '#a-email').value.trim();
    const pw = q<HTMLInputElement>(el, '#a-pw').value;
    if (!email || !pw) { msg.textContent = '이메일과 비밀번호를 입력해 주세요.'; return; }
    msg.className = 'msg ok'; msg.textContent = '처리 중...';
    const err = await fn(email, pw);
    if (err) { msg.className = 'msg'; msg.textContent = err; return; }
    close(); // 로그인되면 타이틀로 돌아가 상태가 바로 바뀐다
  };
  q<HTMLButtonElement>(el, '#a-in').onclick = () => void run(signIn);
  q<HTMLButtonElement>(el, '#a-up').onclick = () => void run(signUp);
  q<HTMLButtonElement>(el, '#a-x').onclick = close;
  q<HTMLInputElement>(el, '#a-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') void run(signIn); });
  q<HTMLInputElement>(el, '#a-email').focus();
}

async function renderSignedIn(el: HTMLDivElement, close: () => void): Promise<void> {
  const acc = currentAccount();
  el.innerHTML = html('<h2>내 계정</h2><p class="hint">불러오는 중...</p>');
  const p = await fetchProfile();
  if (!currentAccount()) return;
  el.innerHTML = html(`
    <h2>내 계정</h2>
    <label>이메일 (변경 불가)</label><input id="a-email" readonly>
    <label>표시 이름 (선택, 최대 20자)</label><input id="a-name" maxlength="20">
    <div class="row"><button id="a-save">이름 저장</button><button id="a-out">로그아웃</button><button id="a-x">닫기</button></div>
    <div class="msg" id="a-msg"></div>`);
  q<HTMLInputElement>(el, '#a-email').value = p?.email ?? acc?.email ?? '';
  q<HTMLInputElement>(el, '#a-name').value = p?.displayName ?? '';
  const msg = q<HTMLDivElement>(el, '#a-msg');
  q<HTMLButtonElement>(el, '#a-save').onclick = async () => {
    const err = await saveDisplayName(q<HTMLInputElement>(el, '#a-name').value);
    msg.className = err ? 'msg' : 'msg ok'; msg.textContent = err ?? '저장했습니다.';
  };
  q<HTMLButtonElement>(el, '#a-out').onclick = async () => { await signOut(); close(); };
  q<HTMLButtonElement>(el, '#a-x').onclick = close;
}
