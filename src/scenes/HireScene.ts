import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { DISPATCHER_FEE, HUMAN_TYPES, SUB_TIER, SUB_TIERS, SUB_TYPE_DESC, SUB_TYPE_KO, type SubTier, type SubType } from '../config/subordinates';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { money } from '../core/format';
import { RANK_KO } from '../config/text';
import { dispatcherBlockedReason, fire, fireDispatcher, hire, hireBlockedReason, hireDispatcher, lowMorale, subLabel, subLevel, toFor } from '../systems/SubordinateSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

type Mode = 'main' | 'type' | 'confirm';
const NAV_MS = 110;

/** 부하직원 채용 화면 (PLAN 11장): TO 안에서 팀 예산 일회성 도입비를 내고 채용한다. 내보내도 도입비는 돌려받지 못한다. */
export class HireScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private mode: Mode = 'main';
  private row = 0;
  private typeRow = 0;
  private pick: { kind: 'hire'; tier: SubTier; type: SubType } | { kind: 'fire'; id: number } | { kind: 'dispatch'; fire: boolean } | null = null;
  private msg = '';
  private lastNav = 0;

  constructor() { super('Hire'); }

  create(): void {
    this.mode = 'main'; this.row = 0; this.typeRow = 0; this.pick = null; this.msg = '';
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_hire');
    this.draw();
    (window as unknown as { __fixOutHire?: unknown }).__fixOutHire = this;
  }

  /** 메뉴 행: 채용 등급 5개 + 현재 팀원들 + 돌아가기 */
  private get rowCount(): number { return SUB_TIERS.length + 1 + gameState.subs.length + 1; }
  /** 업무 분배 담당 행 (등급 5개 바로 아래), 그 뒤로 현재 팀 */
  private readonly DISP = SUB_TIERS.length;

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if (dir && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      const d = dir === 'down' ? 1 : -1;
      if (this.mode === 'main') this.row = (this.row + d + this.rowCount) % this.rowCount;
      else if (this.mode === 'type') this.typeRow = (this.typeRow + d + HUMAN_TYPES.length) % HUMAN_TYPES.length;
      this.draw();
    }
    if (this.input2.consumeAction()) this.confirm();
    if (this.input2.consumePause()) this.back();
  }

  private back(): void {
    if (this.mode === 'main') this.scene.start('Prep');
    else { this.mode = this.mode === 'confirm' && this.pick?.kind === 'hire' && this.pick.tier !== 'AI' ? 'type' : 'main'; this.draw(); }
  }

  private confirm(): void {
    const s = gameState;
    if (this.mode === 'main') {
      if (this.row === this.rowCount - 1) { this.scene.start('Prep'); return; }
      if (this.row < SUB_TIERS.length) {
        const tier = SUB_TIERS[this.row];
        const why = hireBlockedReason(s, tier);
        if (why) { this.msg = why; this.draw(); return; }
        if (tier === 'AI') { this.pick = { kind: 'hire', tier, type: 'ai' }; this.mode = 'confirm'; }
        else { this.pick = { kind: 'hire', tier, type: HUMAN_TYPES[0] }; this.typeRow = 0; this.mode = 'type'; }
      } else if (this.row === this.DISP) {
        if (s.dispatcher) { this.pick = { kind: 'dispatch', fire: true }; this.mode = 'confirm'; }
        else {
          const why = dispatcherBlockedReason(s);
          if (why) { this.msg = why; this.draw(); return; }
          this.pick = { kind: 'dispatch', fire: false }; this.mode = 'confirm';
        }
      } else {
        this.pick = { kind: 'fire', id: s.subs[this.row - this.DISP - 1].id }; this.mode = 'confirm';
      }
      this.msg = ''; this.draw(); return;
    }
    if (this.mode === 'type' && this.pick?.kind === 'hire') {
      this.pick = { ...this.pick, type: HUMAN_TYPES[this.typeRow] }; this.mode = 'confirm'; this.draw(); return;
    }
    if (this.mode === 'confirm' && this.pick) {
      if (this.pick.kind === 'dispatch') {
        if (this.pick.fire) { fireDispatcher(s); this.msg = '업무 분배 담당을 내보냈습니다 (도입비는 환불되지 않습니다)'; }
        else { hireDispatcher(s); this.msg = `업무 분배 담당 고용 완료! (도입비 ${money(DISPATCHER_FEE)})`; }
      } else if (this.pick.kind === 'hire') {
        const u = hire(s, this.pick.tier, this.pick.type);
        this.msg = `${u.name} 채용 완료! (도입비 ${money(SUB_TIER[u.tier].fee)})`;
      } else {
        const id = this.pick.id;
        const u = s.subs.find((x) => x.id === id);
        fire(s, id);
        this.msg = `${u?.name ?? ''} 퇴사 처리했습니다 (도입비는 환불되지 않습니다)`;
        this.row = Math.min(this.row, this.rowCount - 1);
      }
      this.pick = null; this.mode = 'main'; this.draw();
    }
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1b2a41');
    c.text('부하직원 채용', 8, 6, '#facc15', 14);
    c.textRight(`${RANK_KO[s.rank]}   TO ${s.subs.length}/${toFor(s)}`, GAME_WIDTH - 8, 8, '#e5e7eb');
    c.text(`팀 예산 ${money(s.teamBudget)}`, 8, 28, '#86efac');
    c.text('도입비는 팀 예산에서 한 번만 내며 환불되지 않습니다', 190, 30, '#9ca3af', 9);
    c.rect(8, 44, GAME_WIDTH - 16, 1, '#475569');

    // 채용 등급
    c.text('채용 등급', 12, 50, '#9ca3af', 9);
    SUB_TIERS.forEach((tier, i) => {
      const y = 64 + i * 17;
      const def = SUB_TIER[tier];
      const why = hireBlockedReason(s, tier);
      const sel = this.mode === 'main' && this.row === i;
      if (sel) c.rect(8, y - 3, 232, 16, '#334155');
      const col = why ? '#64748b' : sel ? '#ffffff' : '#cbd5e1';
      c.text(`${sel ? '>' : ' '} ${def.label}`, 12, y, tier === 'AI' && !why ? '#67e8f9' : col, 9);
      c.textRight(money(def.fee), 236, y, col, 9);
    });
    // 업무 분배 담당 (TO와 무관, 선임급 가격)
    const dy = 64 + SUB_TIERS.length * 17;
    const dsel = this.mode === 'main' && this.row === this.DISP;
    const dwhy = dispatcherBlockedReason(s);
    if (dsel) c.rect(8, dy - 3, 232, 16, '#334155');
    const dcol = s.dispatcher ? '#fde68a' : dwhy ? '#64748b' : dsel ? '#ffffff' : '#cbd5e1';
    c.text(`${dsel ? '>' : ' '} 업무 분배 담당 (TO 없음)`, 12, dy, dcol, 9);
    c.textRight(s.dispatcher ? '고용 중' : money(DISPATCHER_FEE), 236, dy, dcol, 9);
    if (dsel) c.text(s.dispatcher ? 'Space: 내보내기 (환불 없음)' : dwhy ?? '지시함 옆에 서서 업무를 부하 책상에 자동 분배', 12, dy + 18, dwhy && !s.dispatcher ? '#f87171' : '#a5f3fc', 9);
    const tierY = dy + 18 + (dsel ? 14 : 0);
    const cur = this.mode === 'main' && this.row < SUB_TIERS.length ? SUB_TIERS[this.row] : null;
    if (cur) c.text(hireBlockedReason(s, cur) ?? (cur === 'AI' ? SUB_TYPE_DESC.ai : `속도 x${SUB_TIER[cur].speed}  품질 x${SUB_TIER[cur].quality}`), 12, tierY, hireBlockedReason(s, cur) ? '#f87171' : '#a5f3fc', 9);

    // 현재 팀
    c.rect(250, 44, 1, 190, '#475569');
    c.text('현재 팀 (Space: 내보내기)', 258, 50, '#9ca3af', 9);
    if (s.subs.length === 0) c.text('아직 부하직원이 없습니다', 258, 66, '#64748b', 9);
    s.subs.forEach((u, i) => {
      const y = 64 + i * 15;
      const sel = this.mode === 'main' && this.row === this.DISP + 1 + i;
      if (sel) c.rect(254, y - 3, 218, 14, '#334155');
      c.text(`${sel ? '>' : ' '} ${u.name}  ${subLabel(u)}`, 258, y, sel ? '#ffffff' : '#cbd5e1', 9);
      c.textRight(`Lv${subLevel(u)} 사기 ${u.morale}${lowMorale(u) ? '!' : ''}`, 470, y, lowMorale(u) ? '#f87171' : '#9ca3af', 9);
    });

    const backY = 64 + SUB_TIERS.length * 17 + 52;
    const backSel = this.mode === 'main' && this.row === this.rowCount - 1;
    if (backSel) c.rect(8, backY - 3, 232, 16, '#16a34a');
    c.text(`${backSel ? '>' : ' '} 돌아가기`, 12, backY, '#ffffff', 9);

    if (this.msg) c.text(this.msg, 8, 218, '#fde68a', 9);
    c.text('위/아래: 선택     Space: 확인     Esc: 뒤로', 8, 254, '#64748b', 9);

    if (this.mode === 'type' && this.pick?.kind === 'hire') {
      c.rect(60, 70, 360, 130, '#0f172a').rect(60, 70, 360, 2, '#facc15');
      c.text(`${SUB_TIER[this.pick.tier].label}: 어떤 타입으로 채용할까요?`, 70, 78, '#facc15', 9);
      HUMAN_TYPES.forEach((t, i) => {
        const sel = i === this.typeRow;
        c.text(`${sel ? '>' : ' '} ${SUB_TYPE_KO[t]}`, 70, 96 + i * 18, sel ? '#ffffff' : '#9ca3af', 9);
        c.text(SUB_TYPE_DESC[t], 170, 96 + i * 18, sel ? '#cbd5e1' : '#64748b', 9);
      });
    }
    if (this.mode === 'confirm' && this.pick) {
      c.rect(80, 90, 320, 90, '#0f172a').rect(80, 90, 320, 2, '#f87171');
      if (this.pick.kind === 'hire') {
        c.textCenter(`${SUB_TIER[this.pick.tier].label} (${SUB_TYPE_KO[this.pick.type]}) 채용`, 102, '#ffffff', 9);
        c.textCenter(`도입비 ${money(SUB_TIER[this.pick.tier].fee)} (팀 예산)`, 120, '#fde68a', 9);
      } else if (this.pick.kind === 'dispatch') {
        c.textCenter(this.pick.fire ? '업무 분배 담당 내보내기' : '업무 분배 담당 고용', 102, '#ffffff', 9);
        c.textCenter(this.pick.fire ? '도입비는 돌려받지 못합니다' : `도입비 ${money(DISPATCHER_FEE)} (팀 예산, TO 사용 안 함)`, 120, this.pick.fire ? '#f87171' : '#fde68a', 9);
      } else {
        const u = s.subs.find((x) => this.pick?.kind === 'fire' && x.id === this.pick.id);
        c.textCenter(`${u?.name ?? ''} 내보내기`, 102, '#ffffff', 9);
        c.textCenter('도입비는 돌려받지 못합니다', 120, '#f87171', 9);
      }
      c.textCenter('Space: 확인     Esc: 취소', 150, '#9ca3af', 9);
    }
    c.refresh();
  }
}
