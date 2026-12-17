import Phaser from 'phaser';
import { HOWTO_ART, ICONS, iconIndex } from '../config/assets';
import { GAME_WIDTH } from '../config/constants';
import { STEP_ICON } from '../config/tasks';
import { InputManager } from '../core/InputManager';
import type { StepKind } from '../model/Task';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const NAV_MS = 150;
/** 장소 안내에 쓰는 단계 이름 */
const STEP_KO: Record<StepKind, string> = {
  DOC: '문서', CODE: '코딩', TRAIN: '학습', VERIFY: '검증', COMMIT: '커밋',
  EDU: '교육', VIDEO_CALL: '회의', FLASH: '빌드', VEHICLE_TEST: '차량시험', LOGGING: '로깅',
};

interface Page { title: string; draw: (c: ScreenCanvas) => void }

/** 캐릭터를 만든 직후 한 번 보여 주는 게임 방법 안내 (4쪽). 실제 게임 화면 캡처로 설명한다. */
export class HowToScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private page = 0;
  private lastNav = 0;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private pages: Page[] = [];

  private returnTo: string | null = null;

  constructor() { super('HowTo'); }

  init(data?: { returnTo?: string }): void { this.returnTo = data?.returnTo ?? null; }

  create(): void {
    this.page = 0;
    this.objs = [];
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_howto');
    this.pages = this.buildPages();
    this.draw();
  }

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if ((dir === 'left' || dir === 'right') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      const next = this.page + (dir === 'right' ? 1 : -1);
      if (next >= 0 && next < this.pages.length) { this.page = next; this.draw(); }
    }
    if (this.input2.consumeAction()) {
      if (this.page < this.pages.length - 1) { this.page++; this.draw(); } else this.finish();
    }
    if (this.input2.consumePause()) this.finish();
  }

  /** 처음 본 경우는 출근 준비로, 일시정지에서 연 경우는 원래 화면으로 돌아간다 */
  private finish(): void {
    if (this.returnTo) { const back = this.returnTo; this.scene.stop(); this.scene.resume(back); } else this.scene.start('Prep');
  }

  private draw(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const p = this.pages[this.page];
    const c = this.scr.clear('#1b2a41');
    c.text(`게임 방법  ${p.title}`, 8, 6, '#facc15', 14);
    c.textRight(`${this.page + 1} / ${this.pages.length}`, GAME_WIDTH - 8, 8, '#9ca3af');
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
    p.draw(c);
    const last = this.page === this.pages.length - 1;
    c.text(`좌/우: 페이지 이동     Space: ${last ? '출근 준비로' : '다음'}     Esc: 건너뛰기`, 8, 254, '#64748b', 9);
    c.refresh();
  }

  /** 캡처 이미지의 일부(sx,sy,sw,sh)를 화면 (x,y)에 scale배로 보여 준다 */
  private shot(c: ScreenCanvas, key: string, x: number, y: number, crop: [number, number, number, number], scale = 1): void {
    const [sx, sy, sw, sh] = crop;
    c.rect(x - 1, y - 1, sw * scale + 2, sh * scale + 2, '#facc15');
    const img = this.add.image(x - sx * scale, y - sy * scale, key).setOrigin(0).setScale(scale).setCrop(sx, sy, sw, sh).setDepth(10);
    this.objs.push(img);
  }

  /** 8x8 업무 아이콘을 흰 칸 위에 놓는다 (게임 속 말풍선과 같은 모양) */
  private chip(c: ScreenCanvas, kind: StepKind, x: number, y: number): void {
    c.rect(x, y, 12, 12, '#ffffff');
    this.objs.push(this.add.image(x + 2, y + 2, ICONS.key, iconIndex(STEP_ICON[kind])).setOrigin(0).setDepth(11));
  }

  private buildPages(): Page[] {
    const A = HOWTO_ART;
    return [
      {
        title: '하루는 이렇게',
        draw: (c) => {
          const items: [string, string, string][] = [
            [A.prep.key, '1. 출근 준비', '보드, GPU, 커피를 사요'],
            [A.office.key, '2. 근무 09~18시', '업무를 받아 처리해요'],
            [A.result.key, '3. 퇴근 정산', '점수로 등급이 정해져요'],
          ];
          items.forEach(([key, head, line], i) => {
            const x = 8 + i * 158;
            this.shot(c, key, x, 40, [0, 0, 480, 270], 0.31);
            c.text(head, x, 130, '#facc15', 11).text(line, x, 146, '#e5e7eb', 9);
          });
          c.rect(8, 176, GAME_WIDTH - 16, 1, '#334155');
          c.text('방향키 : 이동 (바라보는 쪽이 대상)', 8, 192, '#e5e7eb', 9);
          c.text('Space : 바라보는 곳 사용하기', 8, 206, '#e5e7eb', 9);
          c.text('Esc : 일시정지 / 퇴근 / 퇴사', 8, 220, '#e5e7eb', 9);
        },
      },
      {
        title: '1. 업무 받기',
        draw: (c) => {
          this.shot(c, A.office.key, 8, 36, [0, 0, 240, 140]);
          c.text('왼쪽 위 업무 지시함', 12, 180, '#facc15', 9);
          c.text('지시함 앞에서 위를 보고 Space', 262, 36, '#facc15', 11);
          c.wrap('가장 급한 업무부터 집어 듭니다.', 262, 54, 210, '#e5e7eb', 9);
          c.text('말풍선 읽는 법', 262, 84, '#93c5fd', 11);
          c.text('아이콘 : 지금 해야 하는 단계', 262, 100, '#e5e7eb', 9);
          c.text('세로 막대 : 남은 마감 시간', 262, 112, '#e5e7eb', 9);
          c.rect(262, 128, 10, 10, '#22c55e').text('초록 : 여유', 278, 128, '#bbf7d0', 9);
          c.rect(262, 142, 10, 10, '#facc15').text('노랑 : 절반 지남', 278, 142, '#fef08a', 9);
          c.rect(262, 156, 10, 10, '#ef4444').text('빨강 : 곧 마감!', 278, 156, '#fecaca', 9);
          c.text('마감이 지나면 상사가 업무를 가져가요', 8, 214, '#f87171', 9);
        },
      },
      {
        title: '2. 맞는 장소로 가져가기',
        draw: (c) => {
          this.shot(c, A.doc.key, 8, 36, [0, 0, 240, 140]);
          c.text('업무를 든 채로 이동', 12, 180, '#facc15', 9);
          c.text('아이콘 색이 갈 장소예요', 262, 36, '#facc15', 11);
          const groups: [string, string, StepKind[]][] = [
            ['개발 PC (파랑)', '#93c5fd', ['DOC', 'CODE', 'TRAIN', 'VERIFY', 'COMMIT', 'EDU']],
            ['빌드 보드 (주황)', '#fdba74', ['FLASH']],
            ['시험 차량 (회색, 아래 차고지)', '#d1d5db', ['VEHICLE_TEST', 'LOGGING']],
          ];
          let y = 58;
          for (const [name, col, kinds] of groups) {
            c.text(name, 262, y, col, 9);
            kinds.forEach((k, i) => {
              const x = 262 + (i % 3) * 70, yy = y + 13 + Math.floor(i / 3) * 18;
              this.chip(c, k, x, yy);
              c.text(STEP_KO[k], x + 16, yy + 1, '#e5e7eb', 9);
            });
            y += kinds.length > 3 ? 62 : 44;
          }
          c.rect(8, 204, GAME_WIDTH - 16, 1, '#334155');
          c.text('장소 앞에서 Space = 올려두기 (차량 시험만 한 번 더 Space = 시작)', 8, 216, '#e5e7eb', 9);
        },
      },
      {
        title: '3. 작업하는 방법',
        draw: (c) => {
          c.rect(8, 34, GAME_WIDTH - 16, 62, '#16233a').rect(8, 34, 2, 62, '#67e8f9');
          this.shot(c, A.code.key, 16, 40, [164, 60, 166, 56]);
          c.text('코딩 : 알파벳 순서대로 누르기', 196, 44, '#67e8f9', 11);
          c.text('화면에 뜬 키를 왼쪽부터 차례로', 196, 62, '#e5e7eb', 9);

          c.rect(8, 104, GAME_WIDTH - 16, 50, '#16233a').rect(8, 104, 2, 50, '#4ade80');
          this.shot(c, A.doc.key, 16, 118, [0, 214, 130, 22]);
          c.text('문서, 검증 : Space 꾹 누르기', 196, 112, '#4ade80', 11);
          c.text('누르는 동안 진행 막대가 차요', 196, 130, '#e5e7eb', 9);

          c.rect(8, 162, GAME_WIDTH - 16, 62, '#16233a').rect(8, 162, 2, 62, '#fb923c');
          c.text('빌드, 차량시험, 교육 등 : 자동 진행', 16, 170, '#fb923c', 11);
          c.text('올려두면 알아서 진행돼요. 그동안 다른 업무를 하세요.', 16, 188, '#e5e7eb', 9);
          c.text('초록 테두리가 생기면 Space로 회수해 다음 단계로!', 16, 202, '#e5e7eb', 9);
          c.text('마지막 단계까지 끝내면 업무 완료', 8, 232, '#86efac', 9);
        },
      },
    ];
  }
}
