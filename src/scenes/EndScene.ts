import Phaser from 'phaser';
import { RANK_KO } from '../config/text';
import { isDevAccount } from '../core/DevAccess';
import { gameState, isDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { lookWithOutfit, playerLook, type CharLook } from '../core/PixelArt';
import { clearCloudSave, currentAccount, submitRecord } from '../systems/CloudSystem';
import { addRecord, clearSave, recordOf } from '../systems/SaveSystem';
import { outfitItems } from '../systems/WardrobeSystem';
import { CLEAR_PANEL_MS, OUT_PANEL_MS, RESIGN_PANEL_MS, drawClearScene, drawOutScene, drawResignScene, panelRise } from '../ui/EndArt';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import { defaultCast } from '../ui/TitleArt';

/** out: 권고사직(평판 부족) / resign: 스스로 퇴사 / ending: 본부장 엔딩(게임 클리어) */
export interface EndSceneData { kind: 'out' | 'resign' | 'ending' }

const HEADLINE: Record<EndSceneData['kind'], string> = {
  out: '평판 부족으로 권고사직이 결정되었습니다.',
  resign: '스스로 회사를 나섭니다. 수고하셨습니다.',
  ending: '연구원으로 입사해 본부장 자리까지 올랐습니다.',
};

/**
 * 회차가 끝나는 화면: 권고사직·퇴사·게임 클리어 모두 애니메이션이 나온 뒤 기록 패널이 올라온다.
 * 어느 쪽이든 회차 기록을 명예의 전당에 남기고 타이틀로 돌아간다 (이어하기 없음).
 * 애니메이션 중에 Space를 누르면 건너뛰고, 기록이 보이는 상태에서 Space를 누르면 타이틀로 간다.
 */
export class EndScene extends Phaser.Scene {
  private kind: EndSceneData['kind'] = 'out';
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private cast = defaultCast();
  private t0 = -1;
  private t = 0;
  private skipTo = 0; // 건너뛴 만큼 앞당긴 시간(ms)

  constructor() { super('End'); }
  init(d: EndSceneData): void { this.kind = d.kind; }

  create(): void {
    const s = gameState;
    const dev = isDevRun();
    if (!dev) {
      if (!isDevAccount()) { // 개발용 계정의 기록은 명예의 전당에 올리지 않는다
        const rec = recordOf(s, this.kind === 'ending');
        addRecord(rec);
        void submitRecord(rec);
      }
      clearSave();
      void clearCloudSave();
    }
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_end');
    const hero: CharLook = lookWithOutfit(playerLook(s.gender, s.baseHair), outfitItems(s.equipped), s.costumeOwnHair);
    this.cast = defaultCast(hero);
    this.t0 = -1; this.t = 0; this.skipTo = 0;
    this.draw();
  }

  private panelMs(): number { return this.kind === 'ending' ? CLEAR_PANEL_MS : this.kind === 'resign' ? RESIGN_PANEL_MS : OUT_PANEL_MS; }

  update(time: number): void {
    if (this.t0 < 0) this.t0 = time;
    this.t = time - this.t0 + this.skipTo;
    this.input2.consumePause();
    this.draw(); // 애니메이션 때문에 매 프레임 다시 그린다
    if (!this.input2.consumeAction()) return;
    if (this.t < this.panelMs() + 400) { this.skipTo += this.panelMs() + 700 - this.t; return; } // 첫 Space: 애니메이션 건너뛰기
    this.scene.start('Title');
  }

  private draw(): void {
    const c = this.scr.clear().frame();
    c.paint((ctx) => (this.kind === 'resign' ? drawResignScene(ctx, this.t, this.cast) : this.kind === 'ending' ? drawClearScene(ctx, this.t, this.cast) : drawOutScene(ctx, this.t, this.cast)));
    const rise = panelRise(this.t, this.panelMs());
    if (rise > 0) {
      const dy = Math.round((1 - rise) * 40);
      c.panel(100, 70 + dy, 280, 104);
      c.textCenter(HEADLINE[this.kind], 77 + dy, this.kind === 'out' ? '#fca5a5' : '#ffe6a8', 9);
      this.drawStats(c, 94 + dy, 120);
      if (rise >= 1) this.drawFooter(c, 186, 246);
    }
    c.refresh();
  }

  /** 이름/직급/근속/평판/S등급 */
  private drawStats(c: ScreenCanvas, y: number, x = 140): void {
    const s = gameState;
        c.text(`${s.playerName}  최종 직급 ${RANK_KO[s.rank]}`, x, y);
    c.text(`근속 일수  ${s.day}일`, x, y + 18);
    c.text(`최고 평판  ${Math.round(s.maxRep)}`, x, y + 36);
    c.text(`S등급 횟수  ${s.sCount}회`, x, y + 54);
  }

  private drawFooter(c: ScreenCanvas, recordY: number, hintY: number): void {
    const recordMessage = currentAccount() ? '전체 명예의 전당에 기록했습니다' : '로그인하면 전체 명예의 전당에 기록됩니다 (타이틀 > 계정)';
    c.textCenter(isDevRun() ? '개발용 장면 확인' : recordMessage, recordY, '#9ca3af', 9);
    c.textCenter('Space: 타이틀로', hintY, '#facc15', 9);
  }
}
