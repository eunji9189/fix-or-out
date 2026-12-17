/**
 * 타이틀 화면 시안. 게임 TitleScene과 같은 그리기 코드(src/ui/TitleArt.ts)를 그대로 호출한다.
 * 컨펌되면 TitleScene이 이 코드를 쓰도록 연결한다.
 */
import { LOOKS } from '../../src/core/PixelArt';
import { CYCLE_MS, defaultCast, drawBottomBar, drawPanel, drawScreenFrame, drawSkyOnly, drawTitleScreen, drawTitleText } from '../../src/ui/TitleArt';
import { drawLabel } from '../../src/core/Font';

const items = [{ label: '새 게임' }, { label: '이어하기' }, { label: '명예의 전당' }, { label: '로그인 / 가입 (이메일)', accent: false }];
let cast = defaultCast(LOOKS.playerM);
let row = 0, paused = false, clock = 0, last = performance.now();

const live = document.getElementById('live') as HTMLCanvasElement;
const lctx = live.getContext('2d')!;
const paint = (ctx: CanvasRenderingContext2D, t: number, r = row): void => { ctx.imageSmoothingEnabled = false; drawTitleScreen(ctx, t, { items, row: r, cast, status: '로그아웃 상태 (로컬 저장)', statusColor: '#7396c9' }); };

const CUTS: [string, number][] = [
  ['① 고칠래? 나갈래? — 우왕좌왕', 1000], ['② PC로 가서 고치는 중', 4300], ['③ 펑! 날아가는 주인공', 5100],
  ['④ 문에서 상사가 뿅! (주인공은 기절)', 5600], ['⑤ 도망가다 상사에게 퍽!', 7550], ['⑥ "고쳐!" 끌려가서 수리', 9400], ['⑦ 수리 성공! 색종이', 11300], ['⑧ 상사 퇴장, 다시 처음으로', 12500],
];
const shots = document.getElementById('shots')!;
const shotCtx: [CanvasRenderingContext2D, number][] = CUTS.map(([cap, t]) => {
  const fig = document.createElement('figure');
  const cv = document.createElement('canvas'); cv.width = 480; cv.height = 270;
  const fc = document.createElement('figcaption'); fc.textContent = cap;
  fig.append(cv, fc); shots.appendChild(fig);
  return [cv.getContext('2d')!, t];
});
const drawShots = (): void => { for (const [ctx, t] of shotCtx) paint(ctx, t, 0); };

const panelCtx = (document.getElementById('panel') as HTMLCanvasElement).getContext('2d')!;
function drawPanelDemo(): void {
  const c = panelCtx;
  drawSkyOnly(c, 0);
  drawTitleText(c, '명예의 전당', 240, 10, 2);
  drawPanel(c, 24, 54, 432, 186);
  drawLabel(c, '1. [본부장 엔딩] 홍길동 본부장', 40, 68, '#ffd84d', 9);
  drawLabel(c, '2. 김대리 과장', 40, 86, '#d6ebff', 9);
  drawLabel(c, '근속 42일  최고 평판 88  S등급 9회', 456 - 16 - 190, 68, '#9fd0ff', 9);
  drawBottomBar(c, 'Space 또는 Esc: 돌아가기');
  drawScreenFrame(c);
}

function frame(now: number): void {
  if (!paused) clock += now - last;
  last = now;
  lctx.imageSmoothingEnabled = false;
  paint(lctx, clock);
  document.getElementById('clock')!.textContent = `  ${(clock % CYCLE_MS / 1000).toFixed(1)}s / ${CYCLE_MS / 1000}s`;
  requestAnimationFrame(frame);
}
document.getElementById('gender')!.onclick = () => { cast = defaultCast(cast.hero === LOOKS.playerM ? LOOKS.playerF : LOOKS.playerM); drawShots(); };
document.getElementById('pause')!.onclick = () => { paused = !paused; };
document.getElementById('row')!.onclick = () => { row = (row + 1) % items.length; };
drawShots(); drawPanelDemo();
requestAnimationFrame(frame);
