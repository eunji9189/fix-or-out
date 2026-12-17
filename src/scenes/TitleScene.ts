import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { devAccess } from '../core/DevAccess';
import { endDevRun, gameState, resetGameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { HALL_TOP, clearCloudSave, cloudEnabled, currentAccount, fetchTop10, pullSaveIfNewer } from '../systems/CloudSystem';
import { clearSave, hasSave, loadGame, loadHall, type HallRecord } from '../systems/SaveSystem';
import { openAccountPanel } from '../ui/AccountPanel';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const NAV_MS = 130;

/** 타이틀: 새 게임 / 이어하기 / 명예의 전당 */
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

  constructor() { super('Title'); }

  create(): void {
    endDevRun();
    this.row = 0; this.hall = false; this.confirmNew = false; this.panelOpen = false;
    this.canContinue = hasSave();
    if (this.canContinue) this.row = 1;
    void this.syncCloud();
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_title');
    this.add.zone(150, 192, 180, 19).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (devAccess() && !this.hall && !this.confirmNew && !this.panelOpen) this.scene.start('DevMenu');
      });
    this.draw();
  }

  /** 로그인 상태면 클라우드 세이브가 더 새로운지 확인해 이어하기를 갱신한다 */
  private async syncCloud(): Promise<void> {
    if (!currentAccount()) return;
    if (await pullSaveIfNewer() && this.scene.isActive()) { this.canContinue = hasSave(); this.draw(); }
  }

  update(time: number): void {
    if (this.panelOpen) return;
    const dir = this.input2.pollMove(time);
    if (!this.hall && !this.confirmNew && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      this.row = (this.row + (dir === 'down' ? 1 : this.menuRows() - 1)) % this.menuRows();
      this.draw();
    }
    const esc = this.input2.consumePause();
    if (esc && (this.hall || this.confirmNew)) { this.hall = false; this.confirmNew = false; this.draw(); return; }
    if (!this.input2.consumeAction()) return;
    if (this.hall) { this.hall = false; this.draw(); return; }
    if (this.confirmNew) { this.startNew(); return; }
    if (this.row === 0) { if (this.canContinue) { this.confirmNew = true; this.draw(); } else this.startNew(); }
    else if (this.row === 1) {
      const s = loadGame();
      if (s) { Object.assign(gameState, s); this.scene.start('Prep'); }
    } else if (this.row === 2) { this.openHall(); }
    else if (this.row === 3) {
      this.panelOpen = true;
      openAccountPanel(() => { this.panelOpen = false; this.canContinue = hasSave(); this.input2.consumeAction(); this.input2.consumePause(); void this.syncCloud(); this.draw(); });
    } else if (devAccess()) this.scene.start('DevMenu');
  }

  /** 개발용 계정으로 로그인했을 때만 '개발용 바로가기' 줄이 더 있다 */
  private menuRows(): number { return devAccess() ? 5 : 4; }

  private openHall(): void {
    this.hall = true; this.cloudHall = null;
    if (cloudEnabled) {
      this.hallLoading = true;
      void fetchTop10().then((l) => { this.cloudHall = l; this.hallLoading = false; if (this.hall) this.draw(); });
    }
    this.draw();
  }

  private startNew(): void { clearSave(); void clearCloudSave(); resetGameState(); this.scene.start('Create'); }

  private draw(): void {
    const c = this.scr.clear('#1b2a41');
    if (this.hall) {
      c.text(cloudEnabled ? '명예의 전당 - 전체 TOP 10' : '명예의 전당', 8, 6, '#facc15', 14);
      c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
      const list = (cloudEnabled && this.cloudHall ? this.cloudHall : loadHall()).slice(0, HALL_TOP);
      if (this.hallLoading) c.text('불러오는 중...', 16, 44, '#64748b');
      else if (list.length === 0) c.text('아직 기록이 없습니다', 16, 44, '#64748b');
      list.forEach((r, i) => {
        c.text(`${i + 1}. ${r.ending ? '[본부장 엔딩] ' : ''}${r.name ?? ''} ${RANK_KO[r.rank]}`, 16, 40 + i * 18, r.ending ? '#facc15' : '#e5e7eb', 9);
        c.textRight(`근속 ${r.day}일  최고 평판 ${r.maxRep}  S등급 ${r.sCount}회`, GAME_WIDTH - 16, 40 + i * 18, '#9ca3af', 9);
      });
      c.text('Space 또는 Esc: 돌아가기', 8, 254, '#64748b', 9);
      c.refresh();
      return;
    }
    c.textCenter('Fix or Out', 50, '#facc15', 14);
    c.textCenter('고치거나, 나가거나', 76, '#9ca3af', 9);
    const acc = currentAccount();
    const items = ['새 게임', this.canContinue ? '이어하기' : '이어하기 (세이브 없음)', '명예의 전당', acc ? '내 계정' : '로그인 / 가입 (이메일)'];
    if (devAccess()) items.push('개발용 바로가기');
    this.row = Math.min(this.row, items.length - 1);
    items.forEach((t, i) => {
      const sel = i === this.row;
      const dim = i === 1 && !this.canContinue;
      if (sel) c.rect(150, 108 + i * 22 - 4, 180, 19, '#334155');
      if (i === 4 && !sel) c.rect(150, 192, 180, 19, '#16233a');
      c.textCenter(`${sel ? '> ' : '  '}${t}`, 108 + i * 22, dim ? '#64748b' : sel ? '#ffffff' : i === 4 ? '#93c5fd' : '#cbd5e1');
    });
    if (this.confirmNew) {
      c.rect(100, 90, 280, 80, '#0f172a').rect(100, 90, 280, 2, '#f87171');
      c.textCenter('저장된 진행이 사라집니다. 새로 시작할까요?', 110, '#ffffff', 9);
      c.textCenter('Space: 새 게임     Esc: 취소', 140, '#9ca3af', 9);
    }
    if (cloudEnabled) c.textRight(acc ? `로그인: ${acc.email}` : '로그아웃 상태 (로컬 저장)', GAME_WIDTH - 8, 6, acc ? '#86efac' : '#64748b', 9);
    c.text('위/아래: 선택     Space: 확인', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
