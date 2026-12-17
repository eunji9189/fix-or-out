import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { gameState, type Gender } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { LOOKS, drawCharFrame } from '../core/PixelArt';
import { ScreenCanvas } from '../ui/ScreenCanvas';

export const NAME_MAX = 6;
const GENDERS: { id: Gender; label: string }[] = [
  { id: 'M', label: '남자' }, { id: 'F', label: '여자' },
];

/** 캐릭터 만들기: 성별(남/여)과 이름. 이름은 한글 입력(IME)을 위해 화면 밖 HTML input으로 받고 캔버스에 그려 보여 준다. */
export class CreateScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private phase: 'gender' | 'name' = 'gender';
  private gender: Gender = 'M';
  private field: HTMLInputElement | null = null;
  private msg = '';
  private lastNav = 0;

  constructor() { super('Create'); }

  create(): void {
    this.phase = 'gender'; this.gender = 'M'; this.msg = '';
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_create');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.removeField());
    this.draw(0);
  }

  private openField(): void {
    const f = document.createElement('input');
    f.type = 'text'; f.maxLength = NAME_MAX; f.autocomplete = 'off';
    f.style.cssText = 'position:fixed;left:-300px;top:0;width:100px;opacity:0';
    f.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); this.confirmName(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.removeField(); this.phase = 'gender'; this.msg = ''; this.input2.reset(); }
    });
    document.body.appendChild(f);
    f.focus();
    this.field = f;
  }
  private removeField(): void { this.field?.remove(); this.field = null; }

  private confirmName(): void {
    const name = (this.field?.value ?? '').trim();
    if (!name) { this.msg = '이름을 입력하세요'; return; }
    gameState.gender = this.gender;
    gameState.playerName = name.slice(0, NAME_MAX);
    this.removeField();
    this.scene.start('HowTo'); // 처음 만든 직후에는 게임 방법을 먼저 보여 준다
  }

  update(time: number): void {
    if (this.phase === 'gender') {
      const dir = this.input2.pollMove(time);
      if ((dir === 'left' || dir === 'right') && time - this.lastNav >= 120) { this.lastNav = time; this.gender = this.gender === 'M' ? 'F' : 'M'; }
      if (this.input2.consumePause()) this.scene.start('Title');
      if (this.input2.consumeAction()) { this.phase = 'name'; this.msg = ''; this.openField(); }
    } else {
      this.input2.reset(); // 이름을 쓰는 동안 게임 입력은 모두 버린다
      // 포커스를 잃으면 다시 잡아 준다
      if (this.field && document.activeElement !== this.field) this.field.focus();
    }
    this.draw(time);
  }

  private draw(time: number): void {
    const c = this.scr.clear('#1b2a41');
    c.text('캐릭터 만들기', 8, 6, '#facc15', 14);
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
    c.text('성별', 16, 40, '#93c5fd');
    GENDERS.forEach((g, i) => {
      const x = 130 + i * 130;
      const sel = g.id === this.gender;
      c.rect(x, 40, 110, 100, sel ? '#334155' : '#0f172a');
      if (sel) c.rect(x, 40, 110, 2, '#facc15');
      const frame = sel ? [0, 1, 0, 2][Math.floor(time / 250) % 4] : 0; // 고른 쪽은 제자리걸음
      c.paint((ctx) => drawCharFrame(ctx, g.id === 'F' ? LOOKS.playerF : LOOKS.playerM, 'down', frame, x + 39, 58, 2));
      c.textCenter(`${sel ? '> ' : ''}${g.label}`, 118, sel ? '#ffffff' : '#9ca3af', 11, x + 55);
    });
    c.text('이름', 16, 162, '#93c5fd');
    const typing = this.phase === 'name';
    c.rect(130, 156, 240, 26, typing ? '#0f172a' : '#162033').rect(130, 180, 240, 2, typing ? '#facc15' : '#475569');
    const val = this.field?.value ?? '';
    c.text(`${val}${typing && Math.floor(time / 400) % 2 === 0 ? '|' : ''}`, 138, 162, '#ffffff', 11);
    if (!typing) c.text('(Space를 누르면 이름을 쓸 수 있습니다)', 130, 190, '#64748b', 9);
    if (this.msg) c.text(this.msg, 130, 204, '#f87171', 9);
    c.text(typing ? '이름 입력 (최대 6글자)     Enter: 시작     Esc: 성별 다시 고르기' : '좌/우: 성별 선택     Space: 다음     Esc: 타이틀', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
