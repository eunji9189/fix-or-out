import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { devAccess } from '../core/DevAccess';
import { endDevRun, gameState, resetGameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { LOOKS } from '../core/PixelArt';
import { HALL_TOP, clearCloudSave, cloudEnabled, currentAccount, fetchTop10, pullSaveIfNewer } from '../systems/CloudSystem';
import { clearSave, hasSave, loadGame, loadHall, type HallRecord } from '../systems/SaveSystem';
import { openAccountPanel } from '../ui/AccountPanel';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import {
  MENU_BOX, defaultCast, drawBottomBar, drawMenu, drawPanel, drawScreenFrame, drawSkyOnly, drawTitleScene, drawTitleText, type MenuItem,
} from '../ui/TitleArt';

const NAV_MS = 130;

/** 타이틀: 새 게임 / 이어하기 / 명예의 전당. 푸른 하늘 위에서 코믹 한 컷 애니메이션이 반복된다 (그림은 ui/TitleArt.ts). */
export class TitleScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private row = 0;
  private hall = false;
  private confirmNew = false;
  private lastNav = 0;
  private canContinue = false;
  private panelOpen = false;
  private cloudHall: HallRecord[] | null = null;
  private hallLoading = false;
  private cast = defaultCast();
  private t0 = -1;
  private t = 0;

  constructor() { super('Title'); }

  create(): void {
    endDevRun();
    this.row = 0; this.hall = false; this.confirmNew = false; this.panelOpen = false;
    this.canContinue = hasSave();
    if (this.canContinue) this.row = 1;
    this.t0 = -1; this.t = 0;
    this.cast = defaultCast(Math.random() < 0.5 ? LOOKS.playerM : LOOKS.playerF); // 들어올 때마다 주인공 성별이 바뀐다
    void this.syncCloud();
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_title');
    this.add.zone(MENU_BOX.x + 9, MENU_BOX.y + 9 + 4 * 26, MENU_BOX.w - 18, 22).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (devAccess() && !this.hall && !this.confirmNew && !this.panelOpen) this.scene.start('DevMenu');
      });
    this.draw();
  }

  /** 로그인 상태면 클라우드 세이브가 더 새로운지 확인해 이어하기를 갱신한다 */
  private async syncCloud(): Promise<void> {
    if (!currentAccount()) return;
    if (await pullSaveIfNewer() && this.scene.isActive()) this.canContinue = hasSave();
  }

  update(time: number): void {
    if (this.t0 < 0) this.t0 = time;
    this.t = time - this.t0;
    this.draw(); // 애니메이션 때문에 매 프레임 다시 그린다
    if (this.panelOpen) return;
    const dir = this.input2.pollMove(time);
    if (!this.hall && !this.confirmNew && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      this.row = (this.row + (dir === 'down' ? 1 : this.menuRows() - 1)) % this.menuRows();
    }
    const esc = this.input2.consumePause();
    if (esc && (this.hall || this.confirmNew)) { this.hall = false; this.confirmNew = false; return; }
    if (!this.input2.consumeAction()) return;
    if (this.hall) { this.hall = false; return; }
    if (this.confirmNew) { this.startNew(); return; }
    if (this.row === 0) { if (this.canContinue) this.confirmNew = true; else this.startNew(); }
    else if (this.row === 1) {
      const s = loadGame();
      if (s) { Object.assign(gameState, s); this.scene.start('Prep'); }
    } else if (this.row === 2) { this.openHall(); }
    else if (this.row === 3) {
      this.panelOpen = true;
      openAccountPanel(() => { this.panelOpen = false; this.canContinue = hasSave(); this.input2.consumeAction(); this.input2.consumePause(); void this.syncCloud(); });
    } else if (devAccess()) this.scene.start('DevMenu');
  }

  /** 개발용 계정으로 로그인했을 때만 '개발용 바로가기' 줄이 더 있다 */
  private menuRows(): number { return devAccess() ? 5 : 4; }

  private openHall(): void {
    this.hall = true; this.cloudHall = null;
    if (cloudEnabled) {
      this.hallLoading = true;
      void fetchTop10().then((l) => { this.cloudHall = l; this.hallLoading = false; });
    }
  }

  private startNew(): void { clearSave(); void clearCloudSave(); resetGameState(); this.scene.start('Create'); }

  private draw(): void {
    const c = this.scr.clear();
    if (this.hall) {
      this.drawHall(c);
      c.refresh();
      return;
    }
    const acc = currentAccount();
    const items: MenuItem[] = [
      { label: '새 게임' },
      { label: this.canContinue ? '이어하기' : '이어하기 (세이브 없음)', dim: !this.canContinue },
      { label: '명예의 전당' },
      { label: acc ? '내 계정' : '로그인 / 가입 (이메일)' },
    ];
    if (devAccess()) items.push({ label: '개발용 바로가기', accent: true });
    this.row = Math.min(this.row, items.length - 1);
    const status = cloudEnabled ? (acc ? `로그인: ${acc.email}` : '로그아웃 상태 (로컬 저장)') : '';
    c.paint((ctx) => {
      drawTitleScene(ctx, this.t, this.cast);
      drawMenu(ctx, items, this.row, this.t);
      drawBottomBar(ctx, '위/아래: 선택     Space: 확인', status, acc ? '#86efac' : '#7396c9');
      drawScreenFrame(ctx);
    });
    if (this.confirmNew) {
      c.paint((ctx) => { ctx.fillStyle = 'rgba(4,10,30,0.62)'; ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT); drawPanel(ctx, 80, 88, 320, 86); });
      c.textCenter('저장된 진행이 사라집니다. 새로 시작할까요?', 110, '#ffffff', 11);
      c.textCenter('Space: 새 게임     Esc: 취소', 142, '#ffd84d', 9);
    }
    c.refresh();
  }

  /** 명예의 전당: 같은 하늘 배경에 푸른 테두리 패널 */
  private drawHall(c: ScreenCanvas): void {
    c.paint((ctx) => { drawSkyOnly(ctx, this.t); drawTitleText(ctx, '명예의 전당', GAME_WIDTH / 2, 12, 2); drawPanel(ctx, 20, 58, 440, 188); });
    const list = (cloudEnabled && this.cloudHall ? this.cloudHall : loadHall()).slice(0, HALL_TOP);
    if (cloudEnabled) c.textCenter('전체 TOP 10', 47, '#bfe3ff', 9);
    if (this.hallLoading) c.text('불러오는 중...', 36, 74, '#9fd0ff');
    else if (list.length === 0) c.text('아직 기록이 없습니다', 36, 74, '#9fd0ff');
    list.forEach((r, i) => {
      const y = 70 + i * 17;
      c.text(`${i + 1}. ${r.ending ? '[본부장 엔딩] ' : ''}${r.name ?? ''} ${RANK_KO[r.rank]}`, 34, y, r.ending ? '#ffd84d' : '#e6f3ff', 9);
      c.textRight(`근속 ${r.day}일  최고 평판 ${r.maxRep}  S등급 ${r.sCount}회`, 446, y, '#9fd0ff', 9);
    });
    c.paint((ctx) => { drawBottomBar(ctx, 'Space 또는 Esc: 돌아가기'); drawScreenFrame(ctx); });
  }
}
