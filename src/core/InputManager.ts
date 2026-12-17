import Phaser from 'phaser';
import type { Facing } from '../config/assets';

/** 게임 로직은 키보드를 직접 보지 않고 이 추상 명령만 받는다 (PLAN 19장: 나중에 터치 입력 추가용). */
export type Command = Facing | 'ACTION' | 'PAUSE';

const HOLD_DELAY_MS = 160; // 누르고 있을 때 반복 이동이 시작되기까지
const BUFFER_MS = 140; // 이동 중에 눌린 탭을 기억해 두는 시간

export class InputManager {
  private held = new Map<Facing, number>(); // dir -> 눌린 시각
  private order: Facing[] = []; // 누른 순서 (마지막이 우선)
  private buffered: { dir: Facing; at: number } | null = null;
  private action = false;
  private pause = false;
  private cancel = false;
  private keys: string[] = []; // 눌린 글자 키 (코딩 입력용)
  private spaceKey: Phaser.Input.Keyboard.Key;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (!kb) throw new Error('keyboard plugin unavailable');
    const K = Phaser.Input.Keyboard.KeyCodes;
    const dirKeys: [number, Facing][] = [
      [K.UP, 'up'], [K.DOWN, 'down'], [K.LEFT, 'left'], [K.RIGHT, 'right'],
    ];
    kb.addCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.SPACE]);
    for (const [code, dir] of dirKeys) {
      kb.addKey(code).on('down', () => {
        const now = scene.time.now;
        this.held.set(dir, now);
        this.order = this.order.filter((d) => d !== dir).concat(dir);
        this.buffered = { dir, at: now };
      }).on('up', () => {
        this.held.delete(dir);
        this.order = this.order.filter((d) => d !== dir);
      });
    }
    this.spaceKey = kb.addKey(K.SPACE);
    this.spaceKey.on('down', () => { this.action = true; });
    // 일시정지는 Phaser Key 상태(isDown)에 의존하지 않고 브라우저 keydown을 직접 받는다.
    // keyup이 유실되거나(DevTools 등) IME가 켜져 있어도 event.code로 안정적으로 인식된다.
    const onKey = (e: KeyboardEvent): void => {
      if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) this.pause = true;
      else if (!e.repeat && e.code === 'Backspace') this.cancel = true;
      else if (!e.repeat && /^Key[A-Z]$/.test(e.code) && this.keys.length < 8) this.keys.push(e.code.slice(3));
    };
    window.addEventListener('keydown', onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onKey));
  }

  /** 이동 가능한 순간에 호출. 탭(버퍼) 또는 홀드 반복에서 다음 이동 방향을 돌려준다. */
  pollMove(now: number): Facing | null {
    if (this.buffered && now - this.buffered.at <= BUFFER_MS) {
      const d = this.buffered.dir;
      this.buffered = null;
      return d;
    }
    this.buffered = null;
    for (let i = this.order.length - 1; i >= 0; i--) {
      const dir = this.order[i];
      const since = this.held.get(dir);
      if (since !== undefined && now - since >= HOLD_DELAY_MS) return dir;
    }
    return null;
  }

  /** 다른 씬(이벤트 화면)에서 돌아왔을 때 쌓여 있던 입력을 모두 비운다 */
  reset(): void {
    this.held.clear(); this.order = []; this.buffered = null; this.action = false; this.pause = false; this.cancel = false; this.keys = [];
  }

  /** Space를 누르고 있는 중인가 (hold 방식 작업용) */
  isActionHeld(): boolean { return this.spaceKey.isDown; }
  consumeAction(): boolean { const a = this.action; this.action = false; return a; }
  /** 눌린 글자 키(A~Z)를 하나 꺼낸다 */
  consumeKey(): string | null { return this.keys.shift() ?? null; }
  consumeCancel(): boolean { const c = this.cancel; this.cancel = false; return c; }
  consumePause(): boolean { const p = this.pause; this.pause = false; return p; }
}
