import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { ACTIVITIES, INTELLIGENCE_KO, INTEL_MAX_LEVEL, SKILL_KO, type ActivityId, type StudyKey } from '../config/growth';
import { advanceDay, gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { money } from '../core/format';
import { applyActivity, blockedReason, slotsFor, studyTargets } from '../systems/ActivitySystem';
import { carryCapFor, intelLevel, promotionStatus, skillLevel } from '../systems/ProgressionSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const NAV_MS = 110;

/** 퇴근 후 활동 화면 (PLAN 13장): 저녁 슬롯 2칸(월말 3칸)에 활동을 골라 체력/스트레스/스킬을 관리한다. */
export class AfterWorkScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private row = 0;
  private slots = 2;
  private used = 0;
  private picking = false; // 자기계발: 스킬 고르는 중
  private skillRow = 0;
  private log: string[] = [];
  private lastNav = 0;

  constructor() { super('AfterWork'); }

  create(): void {
    this.slots = slotsFor(gameState.day);
    this.used = 0; this.row = 0; this.picking = false; this.skillRow = 0; this.log = [];
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_after');
    this.draw();
  }

  /** 메뉴 항목: 활동 + 마지막 "내일 출근" */
  private get rows(): number { return ACTIVITIES.length + 1; }
  private get left(): number { return this.slots - this.used; }

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if (dir && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      if (this.picking) {
        const n = studyTargets(gameState).length;
        if (dir === 'up' || dir === 'down') this.skillRow = (this.skillRow + (dir === 'down' ? 1 : n - 1)) % n;
      } else if (dir === 'up' || dir === 'down') this.row = (this.row + (dir === 'down' ? 1 : this.rows - 1)) % this.rows;
      this.draw();
    }
    if (this.input2.consumeAction()) this.confirm();
    if (this.input2.consumePause() && this.picking) { this.picking = false; this.draw(); }
  }

  private confirm(): void {
    if (this.picking) { this.picking = false; this.doActivity('study', studyTargets(gameState)[this.skillRow]); return; }
    if (this.row === ACTIVITIES.length || this.left === 0) { this.next(); return; } // 내일 출근 / 슬롯 소진 후 Space
    const a = ACTIVITIES[this.row];
    if (blockedReason(gameState, a.id)) { this.draw(); return; }
    if (a.id === 'study') { this.picking = true; this.skillRow = 0; this.draw(); return; }
    this.doActivity(a.id);
  }

  private doActivity(id: ActivityId, skill?: StudyKey): void {
    const msg = applyActivity(gameState, id, skill);
    this.log.push(msg);
    this.used += 1;
    if (this.left === 0) this.row = ACTIVITIES.length;
    this.draw();
  }

  /** 다음 날로: 진급 조건이 모두 충족돼 있으면 아침에 진급 심사 이벤트가 먼저 열린다 */
  private next(): void {
    advanceDay(gameState);
    if (promotionStatus(gameState).ready) {
      this.scene.start('Event', { id: 'PROMOTION', overlay: false, onDone: () => undefined }); // 끝나면 Prep으로
    } else this.scene.start('Prep');
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1f2a3a');
    c.text(`${s.day}일차 퇴근 후`, 8, 6, '#facc15', 14);
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 8, 8, '#86efac');
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');
    c.text(`남은 저녁 시간 ${this.left}칸 / ${this.slots}칸`, 8, 32, '#e5e7eb');
    c.textRight(`체력 ${Math.round(s.stamina)}/${s.maxStamina}   스트레스 ${s.stress}`, GAME_WIDTH - 8, 32, s.stress >= 80 ? '#f87171' : '#e5e7eb');

    ACTIVITIES.forEach((a, i) => {
      const y = 52 + i * 18;
      const why = blockedReason(s, a.id);
      const sel = !this.picking && this.row === i;
      if (sel) c.rect(8, y - 3, 300, 17, '#334155');
      const col = why || this.left === 0 ? '#64748b' : sel ? '#ffffff' : '#cbd5e1';
      c.text(`${sel ? '>' : ' '} ${a.label}`, 12, y, col);
      c.text(a.cost ? money(a.cost) : '무료', 84, y, col);
      c.text(why ? `(${why})` : a.desc, 172, y, why ? '#64748b' : '#9ca3af', 9);
    });
    const endSel = !this.picking && this.row === ACTIVITIES.length;
    const ey = 52 + ACTIVITIES.length * 18 + 4;
    if (endSel) c.rect(8, ey - 3, 300, 17, '#16a34a');
    c.text(`${endSel ? '>' : ' '} 내일 출근${this.left > 0 ? ' (남은 시간 포기)' : ''}`, 12, ey, '#ffffff');

    // 로그
    c.rect(8, 206, GAME_WIDTH - 16, 1, '#475569');
    this.log.slice(-3).forEach((l, i) => c.text(l, 12, 212 + i * 12, '#fde68a', 9));
    const next = promotionStatus(s);
    if (next.ready) c.textRight('내일 아침: 진급 심사!', GAME_WIDTH - 8, 212, '#facc15', 9);

    if (this.picking) {
      const targets = studyTargets(s);
      c.rect(230, 62, 240, 24 + targets.length * 16 + 22, '#0f172a').rect(230, 62, 240, 2, '#facc15');
      c.text('무엇을 공부할까요?', 238, 70, '#facc15', 9);
      targets.forEach((k, i) => {
        const sel = i === this.skillRow;
        const label = k === 'intel'
          ? `${INTELLIGENCE_KO}  Lv${intelLevel(s.intelXp)}${intelLevel(s.intelXp) >= INTEL_MAX_LEVEL ? ' MAX' : ''}  (XP ${s.intelXp})  동시에 ${carryCapFor(s)}개 들기`
          : `${SKILL_KO[k]}  Lv${skillLevel(s.skillXp[k])}  (XP ${s.skillXp[k]})`;
        c.text(`${sel ? '>' : ' '} ${label}`, 238, 88 + i * 16, sel ? '#ffffff' : k === 'intel' ? '#c4b5fd' : '#9ca3af', 9);
      });
      c.text('Esc: 취소', 238, 88 + targets.length * 16 + 4, '#64748b', 9);
    }
    c.text('위/아래: 선택     Space: 확인', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
