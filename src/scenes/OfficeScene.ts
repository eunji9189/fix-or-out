import Phaser from 'phaser';
import { SPRITES, TILESETS, charFrame, tileIndex, type Facing } from '../config/assets';
import { RANK_BALANCE } from '../config/balance';
import { CHAR_H, GAME_WIDTH, GAME_HEIGHT, TILE_SIZE } from '../config/constants';
import { OFFICE_MAP, OFFICE_START } from '../config/maps/office';
import { GameClock, formatClock } from '../core/GameClock';
import { InputManager } from '../core/InputManager';
import { LabelText } from '../core/LabelText';
import { RNG } from '../core/RNG';
import type { Station, StationKind } from '../model/Task';
import { interactTarget, parseMap, step, type Vec } from '../systems/Grid';
import { TaskSpawner } from '../systems/TaskSpawner';
import { TaskWorld, type ActionResult } from '../systems/TaskStateMachine';
import { TaskBubbles, BUBBLE_W } from '../ui/TaskBubble';

const STEP_MS = 100;
/** M2 임시: 일차 시스템(M3) 전이라 모든 업무 유형이 해금된 날로 고정 */
const DEBUG_DAY = 3;
const STATION_TILES: Partial<Record<string, StationKind>> = { pc: 'PC', build: 'BUILD', car: 'VEHICLE' };

/** M1: 이동 + M2: 업무 코어 루프 (지시함 → 스테이션 → 완료, due 게이지, 상사 대신 처리) */
export class OfficeScene extends Phaser.Scene {
  private map = parseMap(OFFICE_MAP);
  private input2!: InputManager;
  private sprite!: Phaser.GameObjects.Sprite;
  private highlight!: Phaser.GameObjects.Graphics;
  private status!: LabelText;
  private toast!: LabelText;
  private hud!: LabelText;
  private bubbles!: TaskBubbles;
  private toastUntil = 0;
  private pos: Vec = { ...OFFICE_START };
  private facing: Facing = 'down';
  private moving = false;
  private walkToggle = 0;
  private world!: TaskWorld;
  private spawner!: TaskSpawner;
  private clock = new GameClock();
  private inboxAnchor: Vec = { x: 0, y: 0 };

  constructor() { super('Office'); }

  create(): void {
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
    this.world = new TaskWorld(stations, this.clock.minutes);
    this.spawner = new TaskSpawner(new RNG(), RANK_BALANCE.RESEARCHER, this.clock.minutes);

    this.highlight = this.add.graphics().setDepth(500);
    this.sprite = this.add.sprite(0, 0, SPRITES.playerM.key, charFrame('down', 0)).setOrigin(0, 0);
    this.placeSprite();
    this.bubbles = new TaskBubbles(this);

    this.input2 = new InputManager(this);
    this.status = new LabelText(this, 'lbl_status', 40, 2, 0);
    this.status.image.setY(GAME_HEIGHT - this.status.height - 1);
    this.toast = new LabelText(this, 'lbl_toast', 28, 2, 2);
    this.hud = new LabelText(this, 'lbl_hud', 30, 0, 2);
    this.hud.image.setX(GAME_WIDTH - 30 * 4 * this.hud.scale);
    for (const l of [this.status, this.toast, this.hud]) l.image.setDepth(1000);
    this.refreshHud();
    this.exposeDebug();
  }

  update(time: number, delta: number): void {
    const dtSec = Math.min(delta, 100) / 1000;
    if (this.toastUntil && time > this.toastUntil) { this.toast.set(''); this.toastUntil = 0; }

    // 시간 / 업무 진행
    if (!this.clock.isOver) {
      this.clock.advance(dtSec);
      for (const e of this.world.tick(this.clock.minutes)) {
        if (e.type === 'TAKEN_OVER') this.showToast(`BOSS TOOK ${e.task.label}`, time);
      }
      this.spawner.update(this.world, DEBUG_DAY);
    }

    // 입력
    if (!this.moving) {
      const dir = this.input2.pollMove(time);
      if (dir) this.tryStep(dir);
    }
    if (this.input2.consumeAction() && !this.moving) this.interact(time);
    if (this.input2.isActionHeld() && !this.moving) this.holdWork(dtSec, time);
    this.input2.consumePause();

    this.drawBubbles(time);
    this.refreshHud();
  }

  // ---- 이동 ----
  private tryStep(dir: Facing): void {
    const r = step(this.map, this.pos, dir);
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
    this.showToast(`${t.tile.toUpperCase()}: NOT YET`, time); // 커피/상사/문 등은 이후 마일스톤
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
      TOOK: `TOOK ${label}`, PLACED: `PLACED ${label}`, STARTED: `START ${label}`, PICKED: `PICKED ${label}`,
      COMPLETED: `DONE ${label} +${r.task?.score ?? 0}`, WRONG_STATION: 'WRONG STATION', STATION_BUSY: 'STATION BUSY',
      HANDS_FULL: 'HANDS FULL', INBOX_EMPTY: 'INBOX EMPTY', WORKING: 'WORKING',
    };
    const m = MSG[r.code];
    if (m) this.showToast(m, time);
  }

  private showToast(text: string, time: number): void { this.toast.set(text); this.toastUntil = time + 1500; }

  // ---- 그리기 ----
  private drawBubbles(time: number): void {
    const w = this.world;
    const blink = Math.floor(time / 250) % 2 === 0;
    const b = this.bubbles;
    b.begin();
    // 지시함: 카드를 지시함 타일 위에 가로로 나열
    w.inbox().forEach((t, i) => {
      const x = this.inboxAnchor.x * TILE_SIZE + i * (BUBBLE_W + 2);
      const y = (this.inboxAnchor.y - 1) * TILE_SIZE + 2;
      b.bubble(x, y, t, t.stepIndex, w.dueRatio(t), w.dueZone(t), false, blink);
    });
    // 스테이션 위 업무
    for (const s of w.stations) {
      const t = w.taskAt(s);
      if (!t) continue;
      const x = s.x * TILE_SIZE + 1;
      const y = s.y * TILE_SIZE - BUBBLE_W;
      const done = t.state === 'STEP_DONE';
      b.bubble(x, y, t, done ? t.stepIndex + 1 : t.stepIndex, w.dueRatio(t), w.dueZone(t), done, blink);
      if (t.state === 'IN_PROGRESS') b.bar(s.x * TILE_SIZE + 1, s.y * TILE_SIZE + 12, w.stepProgress(t), 0x3b82f6);
    }
    // 들고 있는 업무: 머리 위
    const c = w.carried;
    if (c) b.bubble(this.sprite.x + 1, this.sprite.y - BUBBLE_W - 1, c, c.stepIndex, w.dueRatio(c), w.dueZone(c), false, blink);
    b.end();
  }

  private placeSprite(): void {
    this.sprite.setPosition(this.pos.x * TILE_SIZE, this.pos.y * TILE_SIZE - (CHAR_H - TILE_SIZE));
    this.sprite.setDepth(this.pos.y);
  }

  private refreshHud(): void {
    const t = interactTarget(this.map, this.pos, this.facing);
    this.highlight.clear();
    if (t) {
      this.highlight.lineStyle(1, 0xfacc15, 1);
      this.highlight.strokeRect(t.x * TILE_SIZE + 0.5, t.y * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
    this.status.set(`X:${this.pos.x} Y:${this.pos.y} FACE:${this.facing.toUpperCase()} TARGET:${t ? t.tile.toUpperCase() : '-'}`);
    const s = this.world.stats;
    this.hud.set(`${formatClock(this.clock.minutes)} SCORE:${this.world.dayScore} DONE:${s.completed} TAKEN:${s.taken}`);
  }

  /** 자동 검증/디버깅용 (배포 전 M9에서 제거) */
  private exposeDebug(): void {
    const self = this;
    (window as unknown as { __fixOut?: unknown }).__fixOut = {
      get pos() { return { ...self.pos }; },
      get facing() { return self.facing; },
      get target() { return interactTarget(self.map, self.pos, self.facing)?.tile ?? null; },
      world: this.world,
      clock: this.clock,
      spawn: (typeId: string, due = 180) => this.world.spawnById(typeId, due),
      stop: () => { this.spawner = new TaskSpawner(new RNG(), { ...RANK_BALANCE.RESEARCHER, maxConcurrent: 0 }, 1e9); },
    };
  }
}
