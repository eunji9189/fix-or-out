import Phaser from 'phaser';
import { SPRITES, TILESETS, ICONS, OFFICE_ART, HOWTO_ART, MAP_BLUE_STRENGTH } from '../config/assets';
import { generatePlaceholders } from '../core/PlaceholderGenerator';
import { gradeBlue } from '../ui/MapGrade';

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

  /** 불러온 그림을 푸른 톤으로 보정한 캔버스 텍스처로 바꿔 끼운다. frame이 있으면 정사각 프레임으로 다시 자른다. */
  private regrade(key: string, frame?: number): void {
    const img = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const cv = gradeBlue(img, img.width, img.height, MAP_BLUE_STRENGTH);
    this.textures.remove(key);
    const tex = this.textures.addCanvas(key, cv);
    if (tex && frame) for (let i = 0; i < img.width / frame; i++) tex.add(i, 0, i * frame, 0, frame, frame);
  }

  create(): void {
    for (const b of Object.values(OFFICE_ART.backgrounds)) this.regrade(b.key);
    this.regrade(OFFICE_ART.facilities.key, OFFICE_ART.facilities.size);
    generatePlaceholders(this);
    // ?demo 쿼리로 M0 플레이스홀더 확인 씬 진입 가능
    this.scene.start(location.search.includes('demo') ? 'PlaceholderDemo' : 'Title');
  }
}
