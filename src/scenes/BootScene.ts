import Phaser from 'phaser';
import { SPRITES, TILESETS, ICONS, OFFICE_ART, HOWTO_ART } from '../config/assets';
import { generatePlaceholders } from '../core/PlaceholderGenerator';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload(): void {
    const { backgrounds, facilities } = OFFICE_ART;
    for (const background of Object.values(backgrounds)) this.load.image(background.key, background.src);
    this.load.spritesheet(facilities.key, facilities.src, { frameWidth: facilities.size, frameHeight: facilities.size });
    for (const h of Object.values(HOWTO_ART)) this.load.image(h.key, h.src);
    // src가 지정된 에셋(M8 이후 도트 PNG)만 실제로 로드한다.
    for (const t of Object.values(TILESETS)) {
      if (t.src) this.load.spritesheet(t.key, t.src, { frameWidth: t.tileW, frameHeight: t.tileH });
    }
    for (const s of Object.values(SPRITES)) {
      if (s.src) this.load.atlas(s.key, s.src, s.src.replace(/\.png$/, '.json'));
    }
    if (ICONS.src) this.load.spritesheet(ICONS.key, ICONS.src, { frameWidth: ICONS.size, frameHeight: ICONS.size });
  }

  create(): void {
    generatePlaceholders(this);
    // ?demo 쿼리로 M0 플레이스홀더 확인 씬 진입 가능
    this.scene.start(location.search.includes('demo') ? 'PlaceholderDemo' : 'Title');
  }
}
