import Phaser from 'phaser';
import { SPRITES, TILESETS, charFrame, tileIndex, type Facing } from '../config/assets';
import { RANK_BALANCE } from '../config/balance';
import { CHAR_H, GAME_HEIGHT, GAME_WIDTH, TILE_SIZE } from '../config/constants';
import { OFFICE_MAP, OFFICE_START } from '../config/maps/office';
import { RANK_KO, RESOURCE_KO, TILE_KO } from '../config/text';
import { GameClock, formatClock } from '../core/GameClock';
import { applyDayResult, gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { LabelText } from '../core/LabelText';
import { RNG } from '../core/RNG';
import type { Station, StationKind, Task } from '../model/Task';
import { BOSS_STEP_MS, BossAI } from '../systems/BossAI';
import { evaluateDay } from '../systems/EvaluationSystem';
import { interactTarget, parseMap, step, type Vec } from '../systems/Grid';
import { TaskSpawner } from '../systems/TaskSpawner';
import { TaskWorld, type ActionResult } from '../systems/TaskStateMachine';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import { BUBBLE_W, TaskBubbles } from '../ui/TaskBubble';

const STEP_MS = 100;
const BOSS_HOME: Vec = { x: 25, y: 3 }; // 상사 책상(25,2) 바로 아래
const STATION_TILES: Partial<Record<string, StationKind>> = { pc: 'PC', build: 'BUILD', car: 'VEHICLE' };
const PAUSE_ITEMS = ['계속하기', '퇴근하기'] as const;

/** 근무 화면: 이동(M1) + 업무 루프(M2) + 하루 루프(M3: 상사 AI, 일시정지, 퇴근) */
export class OfficeScene extends Phaser.Scene {
  private map = parseMap(OFFICE_MAP);
  private input2!: InputManager;
  private sprite!: Phaser.GameObjects.Sprite;
  private bossSprite!: Phaser.GameObjects.Sprite;
  private highlight!: Phaser.GameObjects.Graphics;
  private status!: LabelText;
  private toast!: LabelText;
  private hud!: LabelText;
  private hudLeft!: LabelText;
  private res!: LabelText;
  private bubbles!: TaskBubbles;
  private pauseScr!: ScreenCanvas;
  private toastUntil = 0;
  private pos: Vec = { ...OFFICE_START };
  private facing: Facing = 'down';
  private moving = false;
  private walkToggle = 0;
  private world!: TaskWorld;
  private spawner!: TaskSpawner;
  private boss!: BossAI;
  private bossShown: Vec = { ...BOSS_HOME };
  private bossWalk = 0;
  private clock = new GameClock();
  private inboxAnchor: Vec = { x: 0, y: 0 };
  private paused = false;
  private pauseRow = 0;
  private lastNav = 0;
  private ending = false;

  constructor() { super('Office'); }

  create(): void {
    // 씬이 재시작되어도 깨끗한 하루가 시작되도록 모든 상태를 초기화한다
    this.pos = { ...OFFICE_START }; this.facing = 'down'; this.moving = false; this.walkToggle = 0;
    this.paused = false; this.pauseRow = 0; this.ending = false; this.toastUntil = 0;
    this.clock = new GameClock();
    this.cameras.main.setBackgroundColor('#14121c');

    const key = TILESETS.office.key;
    const stations: Station[] = [];
    let inboxFound = false;
    for (let y = 0; y < this.map.h; y++) {
      for (let x = 0; x < this.map.w; x++) {
        const t = this.map.tiles[y][x];
        if (t !== 'floor') this.add.image(x * TILE_SIZE, y * TILE_SIZE, key, tileIndex('floor')).setOrigin(0);
        this.add.image(x * TILE_SIZE, y * TILE_SIZE, key, tileIndex(t)).setOrigin(0);
        const kind = STATION_TILES[t];
        if (kind) stations.push({ id: `${kind}-${x}-${y}`, kind, x, y, taskId: null });
        if (t === 'inbox' && !inboxFound) { inboxFound = true; this.inboxAnchor = { x, y }; }
      }
    }
    this.world = new TaskWorld(stations, this.clock.minutes, { ...gameState.resources });
    this.world.autoTakeOver = false; // 상사 NPC가 걸어와서 처리한다
    this.spawner = new TaskSpawner(new RNG(), RANK_BALANCE[gameState.rank], this.clock.minutes);
    this.boss = new BossAI({ ...BOSS_HOME });
    this.bossShown = { ...BOSS_HOME };

    this.highlight = this.add.graphics().setDepth(500);
    this.sprite = this.add.sprite(0, 0, SPRITES.playerM.key, charFrame('down', 0)).setOrigin(0, 0);
    this.sprite.setPosition(this.pos.x * TILE_SIZE, this.pos.y * TILE_SIZE - (CHAR_H - TILE_SIZE)).setDepth(this.pos.y);
    this.bossSprite = this.add.sprite(BOSS_HOME.x * TILE_SIZE, BOSS_HOME.y * TILE_SIZE - (CHAR_H - TILE_SIZE), SPRITES.boss.key, charFrame('down', 0))
      .setOrigin(0, 0).setDepth(BOSS_HOME.y);
    this.bubbles = new TaskBubbles(this);

    this.input2 = new InputManager(this);
    const bottomY = GAME_HEIGHT - 17;
    this.status = new LabelText(this, 'lbl_status', 250, 2, bottomY);
    this.res = new LabelText(this, 'lbl_res', 200, GAME_WIDTH - 2, bottomY, '#ffffff', true);
    this.toast = new LabelText(this, 'lbl_toast', 300, 2, bottomY - 18, '#fde68a');
    this.hudLeft = new LabelText(this, 'lbl_hudl', 200, 2, 2);
    this.hud = new LabelText(this, 'lbl_hud', 250, GAME_WIDTH - 2, 2, '#ffffff', true);
    for (const l of [this.status, this.toast, this.hud, this.hudLeft, this.res]) l.image.setDepth(1000);
    this.pauseScr = new ScreenCanvas(this, 'scr_pause');
    this.pauseScr.image.setDepth(2000).setVisible(false);

    this.refreshHud();
    this.exposeDebug();
  }

  update(time: number, delta: number): void {
    if (this.paused) { this.updatePause(time); return; }
    const dtSec = Math.min(delta, 100) / 1000;
    if (this.toastUntil && time > this.toastUntil) { this.toast.set(''); this.toastUntil = 0; }

    // 시간 / 업무 / 상사
    if (!this.clock.isOver) {
      this.clock.advance(dtSec);
      this.world.tick(this.clock.minutes);
      this.spawner.update(this.world, gameState.day);
    } else if (!this.ending) {
      this.ending = true;
      this.showToast('18:00 퇴근 시간입니다', time, 3000);
      this.time.delayedCall(1800, () => this.endDay());
    }
    for (const e of this.boss.update(Math.min(delta, 100), {
      map: this.map, world: this.world, playerPos: this.pos, locate: (t) => this.locate(t),
    })) {
      if (e.type === 'COMING') this.showToast(`상사가 '${e.task.label}' 업무를 가지러 옵니다!`, time, 2500);
      else if (e.type === 'TOOK') this.showToast(`상사가 '${e.task.label}' 업무를 가져갔습니다 (-${e.task.value})`, time, 2500);
      else this.showToast(`'${e.task.label}' 업무를 지켜냈습니다`, time, 2000);
    }
    this.syncBoss();

    if (this.ending) { this.drawBubbles(time); this.refreshHud(); return; }

    // 입력
    if (this.input2.consumePause()) { this.openPause(); return; }
    if (!this.moving) {
      const dir = this.input2.pollMove(time);
      if (dir) this.tryStep(dir);
    }
    if (this.input2.consumeAction() && !this.moving) this.interact(time);
    if (this.input2.isActionHeld() && !this.moving) this.holdWork(dtSec, time);

    this.drawBubbles(time);
    this.refreshHud();
  }

  // ---- 일시정지 / 퇴근 ----
  private openPause(): void { this.paused = true; this.pauseRow = 0; this.drawPause(); this.pauseScr.image.setVisible(true); }
  private closePause(): void { this.paused = false; this.pauseScr.image.setVisible(false); }

  private updatePause(time: number): void {
    const dir = this.input2.pollMove(time);
    if (dir && (dir === 'up' || dir === 'down') && time - this.lastNav >= 120) {
      this.lastNav = time;
      this.pauseRow = (this.pauseRow + 1) % PAUSE_ITEMS.length;
      this.drawPause();
    }
    if (this.input2.consumePause()) { this.closePause(); return; }
    if (this.input2.consumeAction()) {
      if (this.pauseRow === 0) this.closePause();
      else { this.closePause(); this.endDay(); }
    }
  }

  private drawPause(): void {
    const c = this.pauseScr.clear('rgba(0,0,0,0.6)');
    c.rect(140, 80, 200, 100, '#1b2a41').rect(140, 80, 200, 2, '#facc15');
    c.textCenter('일시정지', 92, '#facc15', 14);
    PAUSE_ITEMS.forEach((it, i) => {
      const sel = i === this.pauseRow;
      c.textCenter(`${sel ? '> ' : '   '}${it}`, 120 + i * 20, sel ? '#ffffff' : '#94a3b8');
    });
    c.textCenter('ESC: 돌아가기    Space: 확인', 160, '#64748b', 9);
    c.refresh();
  }

  /** 퇴근: 상사가 오던 업무는 확정 처리 → 고과 계산 → 정산 화면 */
  private endDay(): void {
    this.world.finishDay();
    const result = evaluateDay({
      day: gameState.day, rank: gameState.rank, world: this.world,
      reputation: gameState.reputation, streakDays: gameState.streakDays,
    });
    applyDayResult(gameState, result, this.world.resources);
    this.scene.start('DayResult', { result });
  }

  // ---- 상사 ----
  private locate(t: Task): Vec | null {
    if (t.state === 'SPAWNED') return this.inboxAnchor;
    if (t.state === 'CARRIED') return this.pos;
    const s = this.world.stations.find((x) => x.id === t.stationId);
    return s ? { x: s.x, y: s.y } : null;
  }

  private syncBoss(): void {
    const p = this.boss.pos;
    if (p.x !== this.bossShown.x || p.y !== this.bossShown.y) {
      this.bossShown = { ...p };
      this.bossWalk = this.bossWalk === 1 ? 2 : 1;
      this.bossSprite.setFrame(charFrame(this.boss.facing, this.bossWalk)).setDepth(p.y);
      this.tweens.add({
        targets: this.bossSprite, x: p.x * TILE_SIZE, y: p.y * TILE_SIZE - (CHAR_H - TILE_SIZE),
        duration: BOSS_STEP_MS, onComplete: () => this.bossSprite.setFrame(charFrame(this.boss.facing, 0)),
      });
    }
  }

  // ---- 이동 ----
  private tryStep(dir: Facing): void {
    const r = step(this.map, this.pos, dir, (x, y) => x === this.boss.pos.x && y === this.boss.pos.y);
    this.facing = r.facing;
    if (!r.moved) { this.sprite.setFrame(charFrame(this.facing, 0)); return; }
    this.pos = r.pos;
    this.moving = true;
    this.walkToggle = this.walkToggle === 1 ? 2 : 1;
    this.sprite.setFrame(charFrame(this.facing, this.walkToggle));
    this.tweens.add({
      targets: this.sprite,
      x: this.pos.x * TILE_SIZE,
      y: this.pos.y * TILE_SIZE - (CHAR_H - TILE_SIZE),
      duration: STEP_MS,
      onComplete: () => {
        this.moving = false;
        this.sprite.setFrame(charFrame(this.facing, 0));
        this.sprite.setDepth(this.pos.y);
      },
    });
  }

  // ---- 상호작용 ----
  private targetStation(): Station | undefined {
    const t = interactTarget(this.map, this.pos, this.facing);
    return t && STATION_TILES[t.tile] ? this.world.stationAt(t.x, t.y) : undefined;
  }

  private interact(time: number): void {
    const t = interactTarget(this.map, this.pos, this.facing);
    if (!t) return;
    if (t.tile === 'inbox') { this.report(this.world.pressInbox(), time); return; }
    const st = this.targetStation();
    if (st) { this.report(this.world.pressStation(st), time); return; }
    this.showToast(`${TILE_KO[t.tile]}: 아직 사용할 수 없습니다`, time); // 커피/상사/문 등은 이후 마일스톤
  }

  private holdWork(dtSec: number, time: number): void {
    const st = this.targetStation();
    if (!st) return;
    const r = this.world.hold(st, dtSec);
    if (r) this.report(r, time);
  }

  private report(r: ActionResult, time: number): void {
    const label = r.task?.label ?? '';
    const MSG: Partial<Record<ActionResult['code'], string>> = {
      TOOK: `업무 수락: ${label}`, PLACED: `${label} 올려둠`, STARTED: `${label} 작업 시작`, PICKED: `${label} 회수`,
      COMPLETED: `${label} 완료! +${r.task?.score ?? 0}`, WRONG_STATION: '이 단계에 맞는 장소가 아닙니다', STATION_BUSY: '이미 사용 중입니다',
      HANDS_FULL: '이미 업무를 들고 있습니다', INBOX_EMPTY: '지시함이 비었습니다', WORKING: '진행 중입니다',
      NO_RESOURCE: `${r.need ? RESOURCE_KO[r.need] : '리소스'} 부족`,
    };
    const m = MSG[r.code];
    if (m) this.showToast(m, time);
  }

  private showToast(text: string, time: number, ms = 1500): void { this.toast.set(text); this.toastUntil = time + ms; }

  // ---- 그리기 ----
  private drawBubbles(time: number): void {
    const w = this.world;
    const blink = Math.floor(time / 250) % 2 === 0;
    const b = this.bubbles;
    b.begin();
    w.inbox().forEach((t, i) => {
      const x = this.inboxAnchor.x * TILE_SIZE + i * (BUBBLE_W + 2);
      const y = (this.inboxAnchor.y - 1) * TILE_SIZE + 2;
      b.bubble(x, y, t, t.stepIndex, w.dueRatio(t), w.dueZone(t), false, blink);
    });
    for (const s of w.stations) {
      const t = w.taskAt(s);
      if (!t) continue;
      const x = s.x * TILE_SIZE + 1;
      const y = s.y * TILE_SIZE - BUBBLE_W;
      const done = t.state === 'STEP_DONE';
      b.bubble(x, y, t, done ? t.stepIndex + 1 : t.stepIndex, w.dueRatio(t), w.dueZone(t), done, blink);
      if (t.state === 'IN_PROGRESS') b.bar(s.x * TILE_SIZE + 1, s.y * TILE_SIZE + 12, w.stepProgress(t), 0x3b82f6);
    }
    const c = w.carried;
    if (c) b.bubble(this.sprite.x + 1, this.sprite.y - BUBBLE_W - 1, c, c.stepIndex, w.dueRatio(c), w.dueZone(c), false, blink);
    b.end();
  }

  private refreshHud(): void {
    const t = interactTarget(this.map, this.pos, this.facing);
    this.highlight.clear();
    if (t) {
      this.highlight.lineStyle(1, 0xfacc15, 1);
      this.highlight.strokeRect(t.x * TILE_SIZE + 0.5, t.y * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
    this.status.set(`대상: ${t ? TILE_KO[t.tile] : '-'}   ESC: 일시정지`);
    const r = this.world.resources;
    this.res.set(`보드 ${r.board}   예약권 ${r.vehicle}   GPU ${r.gpu}`);
    const s = this.world.stats;
    this.hudLeft.set(`${gameState.day}일차 ${RANK_KO[gameState.rank]}  평판 ${Math.round(gameState.reputation)}`);
    this.hud.set(`${formatClock(this.clock.minutes)}  점수 ${this.world.dayScore}  완료 ${s.completed}  상사처리 ${s.taken}`);
  }

  /** 자동 검증/디버깅용 (배포 전 M9에서 제거) */
  private exposeDebug(): void {
    const self = this;
    (window as unknown as { __fixOut?: unknown }).__fixOut = {
      get pos() { return { ...self.pos }; },
      get facing() { return self.facing; },
      get target() { return interactTarget(self.map, self.pos, self.facing)?.tile ?? null; },
      get boss() { return { pos: { ...self.boss.pos }, state: self.boss.state, target: self.boss.target?.label ?? null }; },
      world: this.world,
      clock: this.clock,
      state: gameState,
      spawn: (typeId: string, due = 180) => this.world.spawnById(typeId, due),
      stop: () => { this.spawner = new TaskSpawner(new RNG(), { ...RANK_BALANCE[gameState.rank], maxConcurrent: 0 }, 1e9); },
      endDay: () => this.endDay(),
    };
  }
}
