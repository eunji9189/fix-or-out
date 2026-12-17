import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { isDevAccount } from '../core/DevAccess';
import { gameState, isDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { clearCloudSave, currentAccount, submitRecord } from '../systems/CloudSystem';
import { addRecord, clearSave, recordOf } from '../systems/SaveSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

export interface EndSceneData { kind: 'out' | 'ending' }

/** 권고사직(Out) 또는 본부장 엔딩: 회차 기록을 보여 주고 명예의 전당에 남긴 뒤 타이틀로 (이어하기 없음) */
export class EndScene extends Phaser.Scene {
  private kind: EndSceneData['kind'] = 'out';
  private input2!: InputManager;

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
    const c = new ScreenCanvas(this, 'scr_end').clear(this.kind === 'ending' ? '#1f3a2a' : '#2a1b1b').frame();
    if (this.kind === 'ending') {
      c.textCenter('본부장 엔딩', 40, '#facc15', 14);
      c.textCenter('연구원으로 입사해 본부장 자리까지 올랐습니다.', 74, '#e5e7eb');
    } else {
      c.textCenter('권고사직 (Out)', 40, '#f87171', 14);
      c.textCenter('짐 상자를 들고 회사를 나섭니다...', 74, '#e5e7eb');
    }
    c.rect(120, 100, GAME_WIDTH - 240, 100, '#0f172a');
    c.text(`${s.playerName}  최종 직급 ${RANK_KO[s.rank]}`, 140, 110);
    c.text(`근속 일수  ${s.day}일`, 140, 128);
    c.text(`최고 평판  ${Math.round(s.maxRep)}`, 140, 146);
    c.text(`S등급 횟수  ${s.sCount}회`, 140, 164);
    const recordMessage = currentAccount() ? '전체 명예의 전당에 기록했습니다' : '로그인하면 전체 명예의 전당에 기록됩니다 (타이틀 > 계정)';
    c.textCenter(dev ? '개발용 장면 확인' : recordMessage, 218, '#9ca3af', 9);
    c.textCenter('Space: 타이틀로', 252, '#facc15', 9);
    c.refresh();
  }

  update(): void {
    this.input2.consumePause();
    if (this.input2.consumeAction()) this.scene.start('Title');
  }
}
