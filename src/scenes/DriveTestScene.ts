import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { RNG } from '../core/RNG';
import { DriveGame } from '../systems/EventSystem';
import { drawDriveHud, drawDriveRoad } from '../ui/drawDrive';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const READY_MS = 1200;
const END_MS = 1400;

export interface DriveTestData {
  /** 끝났을 때 호출: ratio = 피한 장애물 비율(0~1), skipped = Esc로 건너뜀 */
  /** true: 근무 화면 없이 단독 실행(개발용 바로가기). 끝나면 개발용 메뉴로 돌아간다 */
  standalone?: boolean;
  onDone: (r: { ratio: number; passed: number; hits: number; total: number; goalMet: boolean; skipped: boolean }) => void;
}

/**
 * 차량 시험(주행 테스트) 미니게임: 시험 차량에서 작업을 시작하면 근무 화면 위에 뜬다.
 * 좌/우 방향키로 차선을 바꿔 앞에서 오는 장애물을 피한다. 많이 피할수록 시험 시간이 줄어든다.
 */
export class DriveTestScene extends Phaser.Scene {
  private data0!: DriveTestData;
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private game0!: DriveGame;
  private startAt = -1;
  private last = 0;
  private endAt = 0;
  private finished = false;

  constructor() { super('DriveTest'); }

  init(data: DriveTestData): void { this.data0 = data; }

  create(): void {
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_drivetest');
    this.game0 = new DriveGame(new RNG());
    this.startAt = -1; this.endAt = 0; this.finished = false;
    this.draw(0);
  }

  update(time: number): void {
    if (this.finished) return;
    if (this.startAt < 0) { this.startAt = time; this.last = time; }
    const dir = this.input2.pollMove(time);
    if (this.input2.consumePause()) { this.finish(true); return; }
    const g = this.game0;
    if (time - this.startAt >= READY_MS && !this.endAt) {
      if (dir === 'left') g.move(-1); else if (dir === 'right') g.move(1);
      g.update(Math.min(time - this.last, 100));
      if (g.done) this.endAt = time + END_MS;
    }
    this.last = time;
    if (this.endAt && time >= this.endAt) { this.finish(false); return; }
    this.draw(time);
  }

  private finish(skipped: boolean): void {
    this.finished = true;
    const g = this.game0;
    this.data0.onDone({ ratio: skipped ? 0 : g.score, passed: g.passed, hits: g.hits, total: g.total, goalMet: g.goalMet, skipped });
    if (this.data0.standalone) { this.scene.start('DevMenu'); return; }
    this.scene.stop();
    this.scene.resume('Office');
  }

  private draw(time: number): void {
    const g = this.game0;
    const c = this.scr.clear('#1b2a41');
    c.text('차량 시험: 주행 테스트', 8, 6, '#facc15', 14);
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
    drawDriveRoad(c, g, time, gameState.gender === 'F' ? '#f472b6' : '#3b82f6');
    drawDriveHud(c, g);
    c.textRight(`${Math.min(g.spawned, g.total)}/${g.total}`, GAME_WIDTH - 16, 40, '#9ca3af');
    const ready = this.startAt >= 0 && time - this.startAt < READY_MS;
    if (ready || this.startAt < 0) c.textCenter('목표대로 피하거나 부딪히세요!', 130, '#ffffff');
    if (this.endAt) {
      const pct = Math.round(g.score * 100);
      c.rect(150, 110, 180, 44, '#0f172a');
      c.textCenter(g.goalMet ? '목표 달성!' : `회피 ${g.passed} / 충돌 ${g.hits}`, 118, g.goalMet ? '#4ade80' : '#e5e7eb');
      c.textCenter(pct > 0 ? `시험 시간 ${Math.round(pct * 0.6)}% 단축` : '단축 없음', 136, '#facc15', 9);
    }
    c.text('좌/우: 차선 이동     Esc: 건너뛰기', 8, 252, '#64748b', 9);
    c.refresh();
  }
}
