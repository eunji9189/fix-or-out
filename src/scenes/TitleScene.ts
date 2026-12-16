import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { gameState, resetGameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { clearSave, hasSave, loadGame, loadHall } from '../systems/SaveSystem';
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

  constructor() { super('Title'); }

  create(): void {
    this.row = 0; this.hall = false; this.confirmNew = false;
    this.canContinue = hasSave();
    if (this.canContinue) this.row = 1;
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_title');
    this.draw();
  }

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if (!this.hall && !this.confirmNew && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      this.row = (this.row + (dir === 'down' ? 1 : 2)) % 3;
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
    } else { this.hall = true; this.draw(); }
  }

  private startNew(): void { clearSave(); resetGameState(); this.scene.start('Create'); }

  private draw(): void {
    const c = this.scr.clear('#1b2a41');
    if (this.hall) {
      c.text('명예의 전당', 8, 6, '#facc15', 14);
      c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
      const list = loadHall();
      if (list.length === 0) c.text('아직 기록이 없습니다', 16, 44, '#64748b');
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
    const items = ['새 게임', this.canContinue ? '이어하기' : '이어하기 (세이브 없음)', '명예의 전당'];
    items.forEach((t, i) => {
      const sel = i === this.row;
      const dim = i === 1 && !this.canContinue;
      if (sel) c.rect(170, 118 + i * 24 - 4, 140, 20, '#334155');
      c.textCenter(`${sel ? '> ' : '  '}${t}`, 118 + i * 24, dim ? '#64748b' : sel ? '#ffffff' : '#cbd5e1');
    });
    if (this.confirmNew) {
      c.rect(100, 90, 280, 80, '#0f172a').rect(100, 90, 280, 2, '#f87171');
      c.textCenter('저장된 진행이 사라집니다. 새로 시작할까요?', 110, '#ffffff', 9);
      c.textCenter('Space: 새 게임     Esc: 취소', 140, '#9ca3af', 9);
    }
    c.text('위/아래: 선택     Space: 확인', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
