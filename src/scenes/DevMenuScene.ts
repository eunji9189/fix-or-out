import Phaser from 'phaser';
import { OUT_DAYS, RANKS } from '../config/balance';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { devAccess } from '../core/DevAccess';
import { gameState, startDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import type { DriveTestData } from './DriveTestScene';
import type { EndSceneData } from './EndScene';
import type { EventSceneData } from './EventScene';

const BUTTONS = [
  ...RANKS.map((rank) => ({ label: `${RANK_KO[rank]}로 시작`, rank, scene: 'Prep' } as const)),
  { label: '고객사 차량 주행 테스트', rank: 'PRINCIPAL', scene: 'Event' },
  { label: '차량 시험 주행 미니게임', rank: 'RESEARCHER', scene: 'DriveTest' },
  { label: '해고 장면 (권고사직)', rank: 'RESEARCHER', scene: 'End', kind: 'out' },
  { label: '게임 클리어 (본부장 엔딩)', rank: 'DIVISION_HEAD', scene: 'End', kind: 'ending' },
] as const;

export class DevMenuScene extends Phaser.Scene {
  private controls!: InputManager;
  private screen!: ScreenCanvas;
  private row = 0;
  private lastNav = -Infinity;

  constructor() { super('DevMenu'); }

  create(): void {
    if (!devAccess()) { this.scene.start('Title'); return; } // 개발용 계정이 아니면 들어올 수 없다
    this.row = 0;
    this.lastNav = -Infinity;
    this.controls = new InputManager(this);
    this.screen = new ScreenCanvas(this, 'scr_dev_menu');
    BUTTONS.forEach((_, i) => {
      this.add.zone(120, 34 + i * 17, 240, 16).setOrigin(0)
        .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.open(i));
    });
    this.add.zone(386, 244, 86, 20).setOrigin(0)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start('Title'));
    this.draw();
  }

  update(time: number): void {
    if (this.controls.consumePause()) {
      this.scene.start('Title');
      return;
    }
    const dir = this.controls.pollMove(time);
    if ((dir === 'up' || dir === 'down') && time - this.lastNav >= 130) {
      this.lastNav = time;
      this.row = (this.row + (dir === 'down' ? 1 : BUTTONS.length - 1)) % BUTTONS.length;
      this.draw();
    }
    if (this.controls.consumeAction()) this.open(this.row);
  }

  private open(index: number): void {
    const button = BUTTONS[index];
    startDevRun(button.rank);
    if (button.scene === 'Event') {
      const data: EventSceneData = { id: 'CLIENT', venue: 'garage', overlay: false, previewDrive: true, onDone: () => {} };
      this.scene.start('Event', data);
    } else if (button.scene === 'DriveTest') {
      const data: DriveTestData = { standalone: true, onDone: () => {} };
      this.scene.start('DriveTest', data);
    } else if (button.scene === 'End') {
      if (button.kind === 'out') gameState.day = OUT_DAYS;
      const data: EndSceneData = { kind: button.kind };
      this.scene.start('End', data);
    } else {
      this.scene.start('Prep');
    }
  }

  private draw(): void {
    const c = this.screen.clear('#1b2a41');
    c.text('개발용 바로가기', 8, 6, '#facc15', 14);
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
    BUTTONS.forEach(({ label }, i) => {
      const y = 34 + i * 17;
      const selected = i === this.row;
      c.rect(120, y, 240, 15, selected ? '#334155' : '#16233a');
      c.text(`${selected ? '> ' : '  '}${label}`, 132, y + 2, selected ? '#ffffff' : '#cbd5e1');
    });
    c.text('위/아래: 선택     Space: 실행', 8, 249, '#94a3b8', 9);
    c.rect(386, 244, 86, 20, '#334155');
    c.textCenter('Esc: 타이틀', 249, '#e5e7eb', 9, 429);
    c.refresh();
  }
}
