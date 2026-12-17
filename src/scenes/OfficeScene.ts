import Phaser from 'phaser';
import { ICON_COLORS, OFFICE_ART, OFFICE_FACILITY_FRAMES, SPRITES, charFrame, type Facing } from '../config/assets';
import { RANK_BALANCE, STATION_COUNTS, rankIndex, takenPenalty, targetPaceMul } from '../config/balance';
import { dispatcherSheetKey, playerSheetKey } from '../core/PlaceholderGenerator';
import { DISPATCHER_POS, SUB_TYPE_KO } from '../config/subordinates';
import { CHAR_H, CHAR_W, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import type { EventId } from '../config/events';
import {
  COFFEE_LUNCH_MULT, COFFEE_STAMINA, LUNCH_END_MIN, LUNCH_START_MIN, MEETING_START_MIN, MOVE_BUFF_MUL, DOOR_EVENT_KO, doorEvent,
} from '../config/growth';
import { artRect, BOSS_SEAT } from '../config/maps/officeArt';
import { BOSS_HOME, CLIENT_POS, GARAGE_TOP, OFFICE_CELL_SIZE, officeMapForStaff, OFFICE_START, OVERFLOW_DESKS } from '../config/maps/office';
import { RANK_KO, RESOURCE_KO, TILE_KO } from '../config/text';
import { GameClock, formatClock } from '../core/GameClock';
import { devAccess } from '../core/DevAccess';
import { gameState, isDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { LabelText } from '../core/LabelText';
import { RNG } from '../core/RNG';
import type { Station, StationKind, Task } from '../model/Task';
import { BOSS_STEP_MS, BossAI } from '../systems/BossAI';
import { evaluateDay } from '../systems/EvaluationSystem';
import { DELTA, VEHICLE_SIZE, applyUnlocks, interactTarget, parseMap, step, type GridMap, type Vec } from '../systems/Grid';
import { amountMulFor, carryCapFor, closeDayEvents, settleDay, targetMulFor } from '../systems/ProgressionSystem';
import { dispatchEveryFor, dueBonusFor, lowMorale, praise, subInfo, toFor } from '../systems/SubordinateSystem';
import { equipEffects, outfitItems } from '../systems/WardrobeSystem';
import { TaskSpawner } from '../systems/TaskSpawner';
import { lateMinute } from '../systems/EventSystem';
import type { EventDone, EventSceneData } from './EventScene';
import type { DriveTestData } from './DriveTestScene';
import type { EndSceneData } from './EndScene';
import { TaskWorld, type ActionResult } from '../systems/TaskStateMachine';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import { isTouchDevice } from '../ui/TouchControls';
import { drawButton, framePalette } from '../ui/TitleArt';
import { BUBBLE_W, TaskBubbles } from '../ui/TaskBubble';

const STEP_MS = 100; // 한 칸 이동 시간 (운동 효과가 있으면 5% 빨라진다)
const TOUCH = isTouchDevice();
const AUTO_TYPE_MS = 450; // 모바일: 키가 뜨고 자동으로 눌리기까지
const CELL = OFFICE_CELL_SIZE;
const VEHICLE_PX = VEHICLE_SIZE * CELL;
const BOSS_SEATED_HEIGHT = 21;
const spriteAt = ({ x, y }: Vec): Vec => ({ x: x * CELL + (CELL - CHAR_W) / 2, y: (y + 1) * CELL - CHAR_H });
const CLIENT_ITEMS = ['회의실에서 상담하기', '차고지에서 차량 시연하기', '잠시 후에 하기'] as const;
const STATION_TILES: Partial<Record<string, StationKind>> = { pc: 'PC', build: 'BUILD', car: 'VEHICLE' };
const PAUSE_CONTINUE = '계속하기', PAUSE_HOWTO = '게임 방법', PAUSE_LEAVE = '퇴근하기', PAUSE_RESIGN = '퇴사하기';
const PAUSE_DEV_FINISH = '[개발용] 모든 업무 완료하고 퇴근', PAUSE_DEV_TITLE = '타이틀로 돌아가기';
const BASE_PAUSE_ITEMS = [PAUSE_CONTINUE, PAUSE_HOWTO, PAUSE_LEAVE, PAUSE_RESIGN];
const DEV_PAUSE_ITEMS = [...BASE_PAUSE_ITEMS, PAUSE_DEV_FINISH];
const DEV_RUN_PAUSE_ITEMS = [...DEV_PAUSE_ITEMS, PAUSE_DEV_TITLE];

/** 근무 화면: 이동(M1) + 업무 루프(M2) + 하루 루프(M3: 상사 AI, 일시정지, 퇴근) + 성장(M5: 체력/커피, 회의/보고 이벤트, 직급별 시설) */
export class OfficeScene extends Phaser.Scene {
  private map!: GridMap;
  private vit!: LabelText;
  private hint!: LabelText;
  private pendingToast: string | null = null;
  private meetingAnnounced = false;
  private doorGlow!: Phaser.GameObjects.Graphics;
  private doorAnchor: Vec = { x: CLIENT_POS.x, y: 0 };
  private input2!: InputManager;
  private autoKey: string | null = null; // 모바일 자동 코딩: 현재 기다리는 키
  private autoSeq = 0;
  private autoAt = 0;
  private sprite!: Phaser.GameObjects.Sprite;
  private bossSprite!: Phaser.GameObjects.Sprite;
  private highlight!: Phaser.GameObjects.Graphics;
  private stationTint!: Phaser.GameObjects.Graphics;
  private status!: LabelText;
  private toast!: LabelText;
  private hud!: LabelText;
  private hudLeft!: LabelText;
  private res!: LabelText;
  private bubbles!: TaskBubbles;
  private subG!: Phaser.GameObjects.Graphics; // 부하 사기 막대
  private pauseScr!: ScreenCanvas;
  private frameScr!: ScreenCanvas;
  private clientSprite!: Phaser.GameObjects.Sprite;
  private clientScr!: ScreenCanvas;
  private keyScr!: ScreenCanvas;
  private keySig = '';
  private clientHere = false;
  private choosing = false;
  private choiceRow = 0;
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
  private confirmResign = false; // 퇴사하기를 눌러 '정말 퇴사할까요?'를 묻는 중
  private lastNav = 0;
  private ending = false;

  constructor() { super('Office'); }

  create(): void {
    // 씬이 재시작되어도 깨끗한 하루가 시작되도록 모든 상태를 초기화한다
    this.pos = { ...OFFICE_START }; this.facing = 'down'; this.moving = false; this.walkToggle = 0;
    this.clientHere = false; this.choosing = false; this.choiceRow = 0;
    this.paused = false; this.pauseRow = 0; this.confirmResign = false; this.ending = false; this.toastUntil = 0;
    this.clock = new GameClock();
    this.pendingToast = null; this.meetingAnnounced = false;
    const layout = parseMap(officeMapForStaff(gameState.subs.length));
    this.map = applyUnlocks(layout, { ...STATION_COUNTS[gameState.rank], desk: toFor(gameState) });
    this.cameras.main.setBackgroundColor('#24303f');
    const background = OFFICE_ART.backgrounds[gameState.officeTheme];
    this.add.image(0, 0, background.key).setOrigin(0)
      .setDisplaySize(layout.w * CELL, layout.h * CELL).setDepth(-1);

    const key = OFFICE_ART.facilities.key;
    const stations: Station[] = [];
    let inboxFound = false;
    let deskIdx = 0; // 열린 부하 자리 순서대로 부하가 앉는다
    const deskSubs = gameState.subs;
    for (let y = 0; y < this.map.h; y++) {
      for (let x = 0; x < this.map.w; x++) {
        const t = this.map.tiles[y][x];
        const original = layout.tiles[y][x];
        const px = x * CELL;
        const py = y * CELL;
        // 가구·차량 그림은 배경에 이미 있다. 잠긴 자리는 가구 모양대로 어둡게 덮고, 보조석은 책상 그림을 얹는다.
        if (t === 'locked') this.drawLocked(x, y, original === 'car');
        else if (original === 'sub_desk' && OVERFLOW_DESKS.some((d) => d.x === x && d.y === y)) {
          this.add.image(px, py, key, OFFICE_FACILITY_FRAMES.sub_desk?.open).setOrigin(0).setScale(OFFICE_ART.facilities.scale);
        }
        const kind = STATION_TILES[t];
        if (kind) stations.push({ id: `${kind}-${x}-${y}`, kind, x, y, taskId: null });
        if (t === 'sub_desk') {
          const u = deskSubs[deskIdx++];
          if (u) {
            stations.push({ id: `DESK-${x}-${y}`, kind: 'DESK', x, y, taskId: null, sub: subInfo(u) });
            // 그림 속 의자에 앉은 모양으로 그린다 (그림이 없는 보조석은 칸 위에 선다)
            const art = artRect(x, y);
            const p = art ? { x: art.x + art.w / 2 - CHAR_W / 2, y: art.y + art.h - 2 - CHAR_H } : spriteAt({ x, y });
            this.add.sprite(p.x, p.y, SPRITES.sub.key, charFrame('down', 0)).setOrigin(0).setDepth((art ? Math.floor((art.y + art.h) / CELL) : y) + 0.2);
          }
        }
        if (t === 'door') this.doorAnchor = { x, y };
        if (t === 'inbox' && !inboxFound) { inboxFound = true; this.inboxAnchor = { x, y }; }
      }
    }
    const garageLabel = new LabelText(this, 'lbl_garage', 60, CELL + 4, GARAGE_TOP * CELL + 3, '#fde68a');
    garageLabel.set('차고지');
    garageLabel.image.setDepth(2);
    if (gameState.dispatcher) {
      const p = spriteAt(DISPATCHER_POS);
      this.add.sprite(p.x, p.y, dispatcherSheetKey(this), charFrame('down', 0)).setOrigin(0).setDepth(DISPATCHER_POS.y + 0.2);
    }
    this.world = new TaskWorld(stations, this.clock.minutes, { ...gameState.resources });
    this.world.vitals = { stamina: gameState.stamina, max: gameState.maxStamina };
    this.world.amountMul = amountMulFor(gameState);
    const fx = equipEffects(gameState);
    this.world.timeGrace = fx.timeGrace;
    this.world.drainMul = 1 - fx.pcStamina;
    this.world.dispatchEvery = dispatchEveryFor(gameState);
    this.world.handCap = carryCapFor(gameState);
    this.world.autoTakeOver = false; // 상사 NPC가 걸어와서 처리한다
    this.spawner = new TaskSpawner(new RNG(), { ...RANK_BALANCE[gameState.rank], baseDue: RANK_BALANCE[gameState.rank].baseDue * dueBonusFor(gameState) }, this.clock.minutes, gameState.rank);
    this.boss = new BossAI({ ...BOSS_HOME });
    this.bossShown = { ...BOSS_HOME };
    this.bossWalk = 0;

    // 시설 위에 표시하되 1행부터 서 있는 캐릭터 뒤로 보낸다.
    this.doorGlow = this.add.graphics().setDepth(0.5);
    this.highlight = this.add.graphics().setDepth(0.6);
    this.stationTint = this.add.graphics().setDepth(0.5);
    // 착용한 코스튬이 반영된 플레이어 시트 (조합마다 한 번만 생성)
    const player = spriteAt(this.pos);
    const boss = spriteAt(BOSS_HOME);
    const client = spriteAt(CLIENT_POS);
    this.sprite = this.add.sprite(player.x, player.y, playerSheetKey(this, gameState.gender, gameState.baseHair, outfitItems(gameState.equipped), gameState.costumeOwnHair), charFrame('down', 0))
      .setOrigin(0, 0).setDepth(this.pos.y);
    this.bossSprite = this.add.sprite(boss.x, boss.y, SPRITES.boss.key, charFrame('down', 0))
      .setOrigin(0, 0).setDepth(BOSS_HOME.y);
    this.syncBoss();
    this.clientSprite = this.add.sprite(client.x, client.y, SPRITES.client.key, charFrame('up', 0))
      .setOrigin(0).setDepth(CLIENT_POS.y).setVisible(false);
    this.bubbles = new TaskBubbles(this);
    this.subG = this.add.graphics().setDepth(590);

    this.input2 = new InputManager(this);
    // 테마 색 액자(5px) 안쪽에 HUD를 둬서 테두리와 겹치지 않게 한다
    const pal = framePalette(gameState.officeTheme);
    const IN = 5, bottomY = GAME_HEIGHT - IN - 16;
    this.status = new LabelText(this, 'lbl_status', 270, IN, bottomY, '#ffffff', false, pal);
    this.res = new LabelText(this, 'lbl_res', 200, GAME_WIDTH - IN, bottomY, '#ffffff', true, pal);
    this.toast = new LabelText(this, 'lbl_toast', 300, IN, bottomY - 18, '#fde68a', false, pal);
    this.hudLeft = new LabelText(this, 'lbl_hudl', 200, IN, IN, '#ffffff', false, pal);
    this.hud = new LabelText(this, 'lbl_hud', 250, GAME_WIDTH - IN, IN, '#ffffff', true, pal);
    this.vit = new LabelText(this, 'lbl_vit', 170, GAME_WIDTH - IN, bottomY - 18, '#ffffff', true, pal);
    this.hint = new LabelText(this, 'lbl_hint', 300, IN, bottomY - 36, '#67e8f9', false, pal);
    this.frameScr = new ScreenCanvas(this, 'scr_office_frame').frame(pal).refresh();
    this.frameScr.image.setDepth(1100);
    for (const l of [this.status, this.toast, this.hud, this.hudLeft, this.res, this.vit, this.hint]) l.image.setDepth(1000);
    const onResume = (): void => this.input2.reset(); // 이벤트 화면에서 돌아오면 쌓인 입력을 비운다
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));
    this.pauseScr = new ScreenCanvas(this, 'scr_pause');
    this.pauseScr.image.setDepth(2000).setVisible(false);
    this.clientScr = new ScreenCanvas(this, 'scr_client');
    this.clientScr.image.setDepth(2000).setVisible(false);
    this.keyScr = new ScreenCanvas(this, 'scr_keys');
    this.keyScr.image.setDepth(1500).setVisible(false);

    this.refreshHud();
    this.exposeDebug();
  }

  update(time: number, delta: number): void {
    if (this.paused) { this.updatePause(time); return; }
    if (this.choosing) { this.updateChoice(time); return; }
    const dtSec = Math.min(delta, 100) / 1000;
    if (this.pendingToast) { this.showToast(this.pendingToast, time, 4000); this.pendingToast = null; }
    if (this.toastUntil && time > this.toastUntil) { this.toast.set(''); this.toastUntil = 0; }

    // 시간 / 업무 / 상사
    if (!this.clock.isOver) {
      this.clock.advance(dtSec);
      this.world.tick(this.clock.minutes);
      this.spawner.update(this.world, gameState.day);
      if (!this.meetingAnnounced && this.meetingPending() && this.clock.minutes >= MEETING_START_MIN) {
        this.meetingAnnounced = true;
        if (this.todayDoor() === 'CLIENT') {
          this.clientHere = true; this.clientSprite.setVisible(true);
          this.showToast('고객사 담당자가 찾아왔습니다! 가까이 가서 말을 걸어 보세요', time, 3500);
        } else this.showToast(`${DOOR_EVENT_KO[this.todayDoor()!]} 시간입니다! 위쪽 회의실 문으로 가세요`, time, 3500);
      }
    } else if (!this.ending) {
      this.ending = true;
      this.showToast('18:00 퇴근 시간입니다', time, 3000);
      this.time.delayedCall(1800, () => this.endDay());
    }
    for (const e of this.boss.update(Math.min(delta, 100), {
      map: this.map, world: this.world, playerPos: this.pos, locate: (t) => this.locate(t),
    })) {
      if (e.type === 'COMING') this.showToast(`상사가 '${e.task.label}' 업무를 가지러 옵니다!`, time, 2500);
      else if (e.type === 'TOOK') this.showToast(`상사가 '${e.task.label}' 업무를 가져갔습니다 (-${takenPenalty(e.task.value)})`, time, 2500);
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
    for (let k = this.input2.consumeKey(); k; k = this.input2.consumeKey()) this.typeAtStation(k, time);
    if (TOUCH) this.autoType(time);
    if (this.input2.consumeCancel()) this.report(this.world.releaseHeld(), time);
    if (this.input2.consumeAction() && !this.moving) this.interact(time);
    if (this.input2.isActionHeld() && !this.moving) this.holdWork(dtSec, time);

    this.drawBubbles(time);
    this.drawSubMorale();
    this.refreshHud();
  }

  // ---- 일시정지 / 퇴근 ----
  private openPause(): void { this.paused = true; this.pauseRow = 0; this.confirmResign = false; this.drawPause(); this.pauseScr.image.setVisible(true); }
  private closePause(): void { this.paused = false; this.pauseScr.image.setVisible(false); }
  private pauseItems(): string[] { return isDevRun() ? DEV_RUN_PAUSE_ITEMS : devAccess() ? DEV_PAUSE_ITEMS : BASE_PAUSE_ITEMS; }

  private updatePause(time: number): void {
    if (this.confirmResign) { // 퇴사 확인: Space = 퇴사, Esc = 취소 (퇴사하면 저장된 진행이 사라진다)
      if (this.input2.consumePause()) { this.confirmResign = false; this.drawPause(); return; }
      if (this.input2.consumeAction()) { this.closePause(); this.scene.start('End', { kind: 'resign' } satisfies EndSceneData); }
      return;
    }
    const dir = this.input2.pollMove(time);
    if (dir && (dir === 'up' || dir === 'down') && time - this.lastNav >= 120) {
      this.lastNav = time;
      const count = this.pauseItems().length;
      this.pauseRow = (this.pauseRow + (dir === 'down' ? 1 : count - 1)) % count;
      this.drawPause();
    }
    if (this.input2.consumePause()) { this.closePause(); return; }
    if (this.input2.consumeAction()) {
      switch (this.pauseItems()[this.pauseRow]) {
        case PAUSE_CONTINUE: this.closePause(); break;
        case PAUSE_HOWTO: this.openHowTo(); break;
        case PAUSE_LEAVE: this.closePause(); this.endDay(); break;
        case PAUSE_RESIGN: this.confirmResign = true; this.drawPause(); break;
        case PAUSE_DEV_FINISH: this.closePause(); this.devFinishDay(); break;
        default: this.scene.start('Title');
      }
    }
  }

  /** 게임 방법을 위에 띄운다. 근무 화면은 멈춘 채로 남아 있다가 안내가 끝나면 일시정지 메뉴로 돌아온다. */
  private openHowTo(): void {
    this.scene.pause();
    this.scene.launch('HowTo', { returnTo: 'Office' });
    this.events.once(Phaser.Scenes.Events.RESUME, () => this.input2.reset());
  }

  private drawPause(): void {
    const c = this.pauseScr.clear('rgba(0,0,0,0.6)');
    // 항목은 블록 버튼으로 쌓는다. 개발용 항목까지 늘어나도 패널 높이와 안내 줄 위치가 따라간다.
    const items = this.pauseItems();
    const BTN_W = 200, BTN_H = 18, PITCH = 22;
    const panelH = 36 + items.length * PITCH + 24;
    const top = Math.round((GAME_HEIGHT - panelH) / 2);
    const panelX = Math.round((GAME_WIDTH - 260) / 2), btnX = Math.round((GAME_WIDTH - BTN_W) / 2);
    c.panel(panelX, top, 260, panelH);
    c.textCenter('일시정지', top + 11, '#facc15', 14);
    const rowY = (i: number): number => top + 34 + i * PITCH;
    c.paint((ctx) => items.forEach((it, i) => drawButton(ctx, btnX, rowY(i), BTN_W, BTN_H, it === PAUSE_RESIGN ? 'red' : 'blue', i === this.pauseRow)));
    items.forEach((it, i) => c.textCenter(it, rowY(i) + 4, i === this.pauseRow ? '#ffffff' : it === PAUSE_RESIGN ? '#ffe4e8' : '#d6ebff'));
    c.textCenter('ESC: 돌아가기    Space: 확인', top + panelH - 17, '#7fa4dc', 9);
    if (this.confirmResign) {
      c.paint((ctx) => { ctx.fillStyle = 'rgba(4,10,30,0.7)'; ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT); });
      c.panel(80, 96, 320, 78);
      c.textCenter('정말 퇴사할까요?', 108, '#ffffff', 11);
      c.textCenter('저장된 진행은 사라지고, 기록은 명예의 전당에 남습니다.', 128, '#fca5a5', 9);
      c.textCenter('Space: 퇴사하기     ESC: 취소', 152, '#facc15', 9);
    }
    c.refresh();
  }

  /** 개발용: 모든 업무를 끝낸 것으로 하고 S등급이 되도록 점수를 채워 퇴근한다 (진급/엔딩까지 빨리 돌려 보기) */
  private devFinishDay(): void {
    this.world.devCompleteAll();
    const need = Math.ceil(RANK_BALANCE[gameState.rank].dailyTarget * targetMulFor(gameState) * targetPaceMul(gameState.day) * 1.35);
    gameState.today.bonus += Math.max(0, need - this.world.dayScore - gameState.today.bonus);
    if (this.meetingPending()) gameState.today.meeting = 'ontime';
    this.endDay();
  }

  /** 퇴근: 상사가 오던 업무는 확정 처리 → 일정 불참 처리 → 고과 계산 → 진행 상태 반영 → 정산 화면 */
  private endDay(): void {
    this.world.finishDay();
    const { missedMeeting } = closeDayEvents(gameState);
    const result = evaluateDay({
      day: gameState.day, rank: gameState.rank, world: this.world,
      reputation: gameState.reputation, streakDays: gameState.streakDays,
      bonus: gameState.today.bonus, eventRep: gameState.today.eventRep, targetMul: targetMulFor(gameState),
    });
    settleDay(gameState, result, this.world, missedMeeting);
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
    if (this.boss.state === 'AT_DESK') {
      if (!this.bossSprite.isCropped) {
        this.tweens.killTweensOf(this.bossSprite);
        // 책상 상판에 가려지는 몸통 아래쪽은 숨긴다.
        this.bossSprite
          .setPosition(BOSS_SEAT.centerX - CHAR_W / 2, BOSS_SEAT.deskTopY - BOSS_SEATED_HEIGHT)
          .setDepth(BOSS_HOME.y)
          .setFrame(charFrame('down', 0))
          .setCrop(0, 0, CHAR_W, BOSS_SEATED_HEIGHT);
      }
      return;
    }

    if (this.bossSprite.isCropped) {
      const standing = spriteAt(this.bossShown);
      this.bossSprite.setCrop().setPosition(standing.x, standing.y);
    }
    const p = this.boss.pos;
    if (p.x !== this.bossShown.x || p.y !== this.bossShown.y) {
      this.bossShown = { ...p };
      this.bossWalk = this.bossWalk === 1 ? 2 : 1;
      const facing = this.boss.facing;
      this.tweens.killTweensOf(this.bossSprite);
      this.bossSprite.setFrame(charFrame(facing, this.bossWalk)).setDepth(p.y);
      this.tweens.add({
        targets: this.bossSprite, ...spriteAt(p),
        duration: BOSS_STEP_MS, onComplete: () => this.bossSprite.setFrame(charFrame(facing, 0)),
      });
    }
  }

  // ---- 이동 ----
  private tryStep(dir: Facing): void {
    const r = step(this.map, this.pos, dir, (x, y) => (x === this.boss.pos.x && y === this.boss.pos.y) || (!!gameState.dispatcher && x === DISPATCHER_POS.x && y === DISPATCHER_POS.y) || (this.clientHere && x === CLIENT_POS.x && y === CLIENT_POS.y));
    this.facing = r.facing;
    if (!r.moved) { this.sprite.setFrame(charFrame(this.facing, 0)); return; }
    this.pos = r.pos;
    this.moving = true;
    this.walkToggle = this.walkToggle === 1 ? 2 : 1;
    this.sprite.setFrame(charFrame(this.facing, this.walkToggle));
    this.tweens.add({
      targets: this.sprite,
      ...spriteAt(this.pos),
      duration: STEP_MS / (1 + equipEffects(gameState).moveSpeed) / (gameState.moveBuff ? MOVE_BUFF_MUL : 1),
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
    return t && (STATION_TILES[t.tile] || t.tile === 'sub_desk') ? this.world.stationAt(t.x, t.y) : undefined;
  }

  private todayDoor() { return doorEvent(gameState.day, rankIndex(gameState.rank)); }
  private meetingPending(): boolean { return this.todayDoor() !== null && gameState.today.meeting === 'none'; }

  private launchEvent(id: EventId, venue?: 'room' | 'garage'): void {
    this.input2.reset();
    const data: EventSceneData = {
      id, venue, overlay: true, clockMin: this.clock.minutes,
      docDone: this.world.tasks.some((t) => t.typeId === 'doc' && t.state === 'COMPLETED'),
      onDone: (r: EventDone) => {
        this.pendingToast = r.lines.join(' / ');
        if (r.id === 'CLIENT') { this.clientHere = false; this.clientSprite.setVisible(false); } // 상담이 끝나면 고객은 돌아간다
      },
    };
    this.scene.pause();
    this.scene.launch('Event', data);
  }

  private facingClient(): boolean {
    const d = DELTA[this.facing];
    return this.clientHere && this.pos.x + d.x === CLIENT_POS.x && this.pos.y + d.y === CLIENT_POS.y;
  }

  /** 찾아온 고객에게 말을 걸면 상담 장소를 고른다 */
  private updateChoice(time: number): void {
    const dir = this.input2.pollMove(time);
    if ((dir === 'up' || dir === 'down') && time - this.lastNav >= 120) {
      this.lastNav = time;
      this.choiceRow = (this.choiceRow + (dir === 'down' ? 1 : CLIENT_ITEMS.length - 1)) % CLIENT_ITEMS.length;
      this.drawChoice();
    }
    const close = (): void => { this.choosing = false; this.clientScr.image.setVisible(false); this.input2.reset(); };
    if (this.input2.consumePause()) { close(); return; }
    if (this.input2.consumeAction()) {
      const row = this.choiceRow;
      close();
      if (row === 0) this.launchEvent('CLIENT', 'room');
      else if (row === 1) this.launchEvent('CLIENT', 'garage');
    }
  }

  /** 코딩 중 팝업: 키 4개를 한 번에 보여 주고 순서대로 누른다 */
  private drawKeyPopup(t: { typeSeq: string[]; typeIdx: number } | undefined): void {
    if (!t) { if (this.keySig) { this.keySig = ''; this.keyScr.image.setVisible(false); } return; }
    const sig = `${t.typeSeq.join('')}${t.typeIdx}`;
    if (sig === this.keySig) return;
    this.keySig = sig;
    const n = t.typeSeq.length, bw = 28, gap = 6, W = n * bw + (n - 1) * gap + 24, x0 = Math.floor((GAME_WIDTH - W) / 2), y0 = 60;
    const c = this.keyScr.clear();
    c.panel(x0, y0, W, 62);
    c.textCenter('코딩 중! 순서대로 누르세요', y0 + 8, '#67e8f9', 9);
    t.typeSeq.forEach((k, i) => {
      const bx = x0 + 12 + i * (bw + gap), by = y0 + 26;
      const done = i < t.typeIdx, cur = i === t.typeIdx;
      c.rect(bx, by, bw, 26, cur ? '#facc15' : done ? '#14532d' : '#334155');
      c.textCenter(k, by + 6, cur ? '#0f172a' : done ? '#4ade80' : '#e2e8f0', 14, bx + bw / 2);
    });
    c.refresh();
    this.keyScr.image.setVisible(true);
  }

  private drawChoice(): void {
    const c = this.clientScr.clear('rgba(0,0,0,0.6)');
    c.panel(90, 70, 300, 120);
    c.textCenter('고객: 안녕하세요, 신제품 건으로 찾아왔습니다.', 82, '#e9d5ff', 9);
    c.textCenter('어디서 이야기를 나눌까요?', 96, '#e5e7eb', 9);
    CLIENT_ITEMS.forEach((it, i) => c.textCenter(`${i === this.choiceRow ? '> ' : '   '}${it}`, 120 + i * 18, i === this.choiceRow ? '#ffffff' : '#94a3b8'));
    c.textCenter('Space: 선택     Esc: 닫기', 176, '#64748b', 9);
    c.refresh();
  }

  private interact(time: number): void {
    if (this.facingClient()) { this.choosing = true; this.choiceRow = 0; this.drawChoice(); this.clientScr.image.setVisible(true); return; }
    const t = interactTarget(this.map, this.pos, this.facing);
    if (!t) return;
    if (t.tile === 'inbox') { this.report(this.world.pressInbox(), time); return; }
    const st = this.targetStation();
    if (st?.kind === 'DESK' && this.world.hand.length === 0 && !this.world.taskAt(st)) { this.praiseSub(st, time); return; } // 맡길 게 없으면 칭찬
    if (st) { this.report(this.world.pressStation(st), time); return; }
    if (t.tile === 'sub_desk') { this.showToast('빈 자리입니다 (출근 준비 화면에서 채용)', time); return; }
    if (t.tile === 'coffee') { this.drinkCoffee(time); return; }
    if (t.tile === 'door') {
      if (this.todayDoor() === 'CLIENT') this.showToast(this.clientHere ? '고객이 기다리고 있습니다. 고객에게 말을 걸어 주세요' : '아직 고객이 도착하지 않았습니다', time);
      else if (this.meetingPending()) this.launchEvent(this.todayDoor()!);
      else this.showToast(gameState.today.meeting !== 'none' ? '오늘 회의는 이미 끝났습니다' : '오늘은 회의 일정이 없습니다', time);
      return;
    }
    if (t.tile === 'boss_desk') { this.talkToBoss(time); return; }
    this.showToast(`${TILE_KO[t.tile]}: 아직 사용할 수 없습니다`, time);
  }

  /** 부하 자리에서 맡길 업무가 없을 때: 하루 한 번 칭찬해서 사기를 올린다 */
  private praiseSub(st: Station, time: number): void {
    const u = gameState.subs.find((x) => x.id === st.sub?.subId);
    if (!u) return;
    const r = praise(gameState, u.id);
    if (r === 'ai') this.showToast(`${u.name}: AI는 사기가 필요 없습니다`, time);
    else if (r === 'done') this.showToast(`${u.name}: 오늘은 이미 칭찬했습니다`, time);
    else { st.sub = subInfo(u); this.showToast(`${u.name}에게 칭찬! 사기 +10 (${u.morale})`, time); }
  }

  /** 상사 자리: 선임 이상은 하루 한 번 보고할 수 있다 (PLAN 9장) */
  private talkToBoss(time: number): void {
    if (rankIndex(gameState.rank) < rankIndex('SENIOR')) { this.showToast('선임연구원부터 상사에게 보고할 수 있습니다', time); return; }
    if (gameState.today.reportDone) { this.showToast('오늘 보고는 이미 마쳤습니다', time); return; }
    if (this.boss.state !== 'AT_DESK') { this.showToast('상사가 자리에 없습니다', time); return; }
    this.launchEvent('REPORT');
  }

  private drinkCoffee(time: number): void {
    const w = this.world;
    if (w.resources.coffee < 1) { this.showToast('커피가 없습니다 (출근 준비에서 구매)', time); return; }
    if (w.vitals.stamina >= w.vitals.max) { this.showToast('체력이 가득 찼습니다', time); return; }
    const lunch = this.clock.minutes >= LUNCH_START_MIN && this.clock.minutes < LUNCH_END_MIN;
    const gain = Math.round(COFFEE_STAMINA * (lunch ? COFFEE_LUNCH_MULT : 1));
    w.resources.coffee -= 1;
    w.vitals.stamina = Math.min(w.vitals.max, w.vitals.stamina + gain);
    this.showToast(`커피 한 잔! 체력 +${gain}${lunch ? ' (점심시간 보너스)' : ''}`, time);
  }

  /** 코딩 단계: 화면에 나온 랜덤 키를 눌렀다 */
  private typeAtStation(key: string, time: number): void {
    const st = this.targetStation();
    if (!st) return;
    const r = this.world.typeKey(st, key);
    if (r) this.report(r, time);
  }

  /** 모바일: 키보드가 없으므로 화면에 뜬 코딩 키를 잠시 보여준 뒤 알아서 눌러 준다 */
  private autoType(time: number): void {
    const st = this.targetStation();
    const t = st ? this.world.taskAt(st) : undefined;
    const key = t?.state === 'IN_PROGRESS' ? t.typeKey : null;
    if (!key || this.moving) { this.autoKey = null; return; }
    if (this.autoKey !== key + this.autoSeq) { this.autoKey = key + this.autoSeq; this.autoAt = time + AUTO_TYPE_MS; return; }
    if (time < this.autoAt) return;
    this.autoSeq += 1; // 같은 글자가 연속으로 나와도 새 입력으로 취급
    this.autoKey = null;
    this.typeAtStation(key, time);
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
      TOOK: `업무 수락: ${label}`, RELEASED: `${label} 지시함에 되돌려 놓음`, PLACED: `${label} 올려둠`, STARTED: `${label} 작업 시작`, PICKED: `${label} 회수`, SWAPPED: `${label} 회수, 들고 있던 업무를 올려둠`,
      DELEGATED: `${label} 위임`, SUB_CANT: '이 부하는 이 단계를 처리할 수 없습니다',
      COMPLETED: `${label} 완료! +${r.task?.score ?? 0}`, WRONG_STATION: '이 단계에 맞는 장소가 아닙니다', STATION_BUSY: '이미 사용 중입니다',
      HANDS_FULL: this.world.handCap > 1 ? `더 이상 들 수 없습니다 (최대 ${this.world.handCap}개)` : '이미 업무를 들고 있습니다', INBOX_EMPTY: '지시함이 비었습니다', WORKING: '진행 중입니다',
      WRONG_KEY: '틀렸어요! 화면에 나온 키를 누르세요', NO_RESOURCE: `${r.need ? RESOURCE_KO[r.need] : '리소스'} 부족`,
    };
    const m = MSG[r.code];
    if (m) this.showToast(m, time);
    // 시험 차량에서 차량 시험을 직접 시작하면 주행 테스트 미니게임
    if (r.code === 'STARTED' && r.task && r.task.steps[r.task.stepIndex] === 'VEHICLE_TEST') this.launchDriveTest(r.task);
  }

  private launchDriveTest(task: Task): void {
    this.input2.reset();
    const data: DriveTestData = {
      onDone: (res) => {
        const skip = res.skipped ? 0 : this.world.applyDriveTest(task, res.ratio);
        this.pendingToast = res.skipped ? '주행 테스트를 건너뛰었습니다' : `주행 테스트 ${res.goalMet ? '목표 달성' : `회피 ${res.passed}/충돌 ${res.hits}`}${skip > 0 ? `: 시험 시간 ${Math.round(skip)}분 단축` : ''}`;
      },
    };
    this.scene.pause();
    this.scene.launch('DriveTest', data);
    this.events.once(Phaser.Scenes.Events.RESUME, () => this.input2.reset());
  }

  private showToast(text: string, time: number, ms = 1500): void { this.toast.set(text); this.toastUntil = time + ms; }

  // ---- 그리기 ----
  private drawBubbles(time: number): void {
    const w = this.world;
    const blink = Math.floor(time / 250) % 2 === 0;
    const b = this.bubbles;
    b.begin();
    w.inbox().forEach((t, i) => {
      const x = this.inboxAnchor.x * CELL + i * (BUBBLE_W + 2);
      const y = this.inboxAnchor.y * CELL - BUBBLE_W - 1;
      b.bubble(x, y, t, t.stepIndex, w.dueRatio(t), w.dueZone(t), false, blink);
    });
    for (const s of w.stations) {
      const t = w.taskAt(s);
      if (!t) continue;
      const size = s.kind === 'VEHICLE' ? VEHICLE_PX : CELL;
      const x = s.x * CELL + Math.floor((size - BUBBLE_W) / 2);
      const y = s.y * CELL - BUBBLE_W;
      const done = t.state === 'STEP_DONE';
      b.bubble(x, y, t, done ? t.stepIndex + 1 : t.stepIndex, w.dueRatio(t), w.dueZone(t), done, blink);
      if (t.state === 'IN_PROGRESS') b.bar(x, s.y * CELL + size - 4, w.stepProgress(t), 0x3b82f6);
    }
    w.hand.forEach((c, i) => b.bubble(this.sprite.x + 1 + i * (BUBBLE_W + 2), this.sprite.y - BUBBLE_W - 1, c, c.stepIndex, w.dueRatio(c), w.dueZone(c), false, blink));
    b.end();
  }

  /** 직급 때문에 아직 못 쓰는 자리: 가구 모양대로 어둡게 덮고 자물쇠를 그린다. */
  private drawLocked(x: number, y: number, car: boolean): void {
    const r = artRect(x, y) ?? { x: x * CELL, y: y * CELL, w: car ? VEHICLE_PX : CELL, h: car ? VEHICLE_PX : CELL };
    const g = this.add.graphics().setDepth(0.4);
    g.fillStyle(0x0b1220, 0.62).fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
    const cx = Math.round(r.x + r.w / 2);
    const cy = Math.round(r.y + r.h / 2);
    g.lineStyle(1, 0xfacc15, 1).strokeRect(cx - 2.5, cy - 5.5, 5, 4); // 고리
    g.fillStyle(0xfacc15, 1).fillRect(cx - 4, cy - 2, 8, 6); // 몸통
    g.fillStyle(0x0b1220, 1).fillRect(cx - 1, cy, 2, 2); // 열쇠 구멍
  }

  /** 들고 있는 업무의 지금 단계를 처리할 수 있는 빈 장소를 그 장소 색(PC 파랑 / 빌드 주황 / 차량 회색)으로 칠해 알려 준다 */
  private drawStationTint(): void {
    const g = this.stationTint;
    g.clear();
    const w = this.world;
    if (w.hand.length === 0) return;
    const kinds = new Set(w.hand.map((t) => w.stepDef(t).station));
    const alpha = 0.3 + 0.12 * Math.sin(this.time.now / 220);
    for (const s of w.stations) {
      if (s.taskId !== null || !kinds.has(s.kind)) continue;
      const color = s.kind === 'PC' ? ICON_COLORS.DOC : s.kind === 'BUILD' ? ICON_COLORS.FLS : s.kind === 'VEHICLE' ? ICON_COLORS.TST : null;
      if (color === null) continue;
      const r = artRect(s.x, s.y) ?? { x: s.x * CELL, y: s.y * CELL, w: s.kind === 'VEHICLE' ? VEHICLE_PX : CELL, h: s.kind === 'VEHICLE' ? VEHICLE_PX : CELL };
      g.fillStyle(color, alpha).fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
    }
  }

  private refreshHud(): void {
    const t = interactTarget(this.map, this.pos, this.facing);
    this.highlight.clear();
    this.drawStationTint();
    if (t) {
      this.highlight.lineStyle(1, 0xfacc15, 1);
      const art = artRect(t.x, t.y);
      const size = (t.tile === 'car' ? VEHICLE_PX : CELL) - 1;
      if (t.tile === 'door') this.highlight.strokeRect(t.x * CELL - 1.5, t.y * CELL + 16.5, CELL + 3, 19);
      else if (art) this.highlight.strokeRect(Math.round(art.x) - 0.5, Math.round(art.y) - 0.5, Math.round(art.w) + 1, Math.round(art.h) + 1);
      else this.highlight.strokeRect(t.x * CELL + 0.5, t.y * CELL + 0.5, size, size);
    }
    this.status.set(`대상: ${this.facingClient() ? '찾아온 고객' : t ? this.targetName(t.tile, t.x, t.y) : '-'}  ESC: 정지${this.world.hand.length ? ' Bksp: 내려놓기' : ''}`);
    const r = this.world.resources;
    this.res.set(`보드 ${r.board}   GPU ${r.gpu}`);
    const v = this.world.vitals;
    this.vit.set(`체력 ${Math.round(v.stamina)}/${v.max}   스트레스 ${gameState.stress}`);
    const ts = this.targetStation();
    const tt = ts ? this.world.taskAt(ts) : undefined;
    this.hint.set(tt?.state === 'IN_PROGRESS' && tt.typeKey ? '' : tt?.state === 'IN_PROGRESS' && this.world.stepDef(tt).mode === 'hold' ? 'Space를 꾹 누르세요' : '');
    this.drawKeyPopup(tt?.state === 'IN_PROGRESS' && tt.typeKey ? tt : undefined);
    this.drawDoorGlow();
    const s = this.world.stats;
    this.hudLeft.set(`${gameState.day}일차 ${RANK_KO[gameState.rank]}  평판 ${Math.round(gameState.reputation)}`);
    this.hud.set(`${formatClock(this.clock.minutes)}  점수 ${this.world.dayScore}  완료 ${s.completed}  상사처리 ${s.taken}`);
  }

  /** 회의 일정이 있으면 위쪽 문이 반짝인다 (지각 기준 시각이 가까워지면 더 빨리) */
  private targetName(tile: string, x: number, y: number): string {
    if (tile === 'coffee') return `${TILE_KO.coffee} (남은 커피 ${this.world.resources.coffee}잔)`;
    if (tile !== 'sub_desk') return TILE_KO[tile as keyof typeof TILE_KO];
    const sub = this.world.stationAt(x, y)?.sub;
    const u = gameState.subs.find((v) => v.id === sub?.subId);
    return u ? `${u.name} (${SUB_TYPE_KO[u.type]}, 사기 ${u.morale}${lowMorale(u) ? '!' : ''})` : '빈 부하 자리';
  }

  /** 부하 사기 막대: 책상 아래쪽에 3px */
  private drawSubMorale(): void {
    const sg = this.subG;
    sg.clear();
    for (const st of this.world.stations) {
      if (st.kind !== 'DESK' || !st.sub) continue;
      const u = gameState.subs.find((v) => v.id === st.sub!.subId);
      if (!u) continue;
      const x = st.x * CELL + (CELL - 14) / 2;
      const y = (st.y + 1) * CELL - 3;
      sg.fillStyle(0x0f172a, 1); sg.fillRect(x, y, 14, 3);
      sg.fillStyle(u.type === 'ai' ? 0x22d3ee : lowMorale(u) ? 0xef4444 : 0x4ade80, 1);
      sg.fillRect(x, y, Math.round(14 * u.morale / 100), 3);
    }
  }

  private drawDoorGlow(): void {
    const g = this.doorGlow;
    g.clear();
    if (!this.meetingPending() || this.todayDoor() === 'CLIENT' || this.clock.minutes < MEETING_START_MIN) return;
    const on = Math.floor(this.time.now / (this.clock.minutes > lateMinute(gameState) ? 150 : 350)) % 2 === 0;
    if (!on) return;
    g.lineStyle(2, 0xfacc15, 1);
    g.strokeRect(this.doorAnchor.x * CELL - 1.5, this.doorAnchor.y * CELL + 16.5, CELL + 3, 19);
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
      tp: (x: number, y: number, facing: Facing) => { this.pos = { x, y }; this.facing = facing; },
      launchEvent: (id: EventId, venue?: 'room' | 'garage') => this.launchEvent(id, venue),
      devFinish: () => this.devFinishDay(),
      coffee: () => this.drinkCoffee(performance.now()),
      talkToBoss: () => this.talkToBoss(performance.now()),
    };
  }
}
