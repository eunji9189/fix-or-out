import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config/constants';
import { computeZoom } from './core/scale';
import { AfterWorkScene } from './scenes/AfterWorkScene';
import { BootScene } from './scenes/BootScene';
import { EventScene } from './scenes/EventScene';
import { DriveTestScene } from './scenes/DriveTestScene';
import { CreateScene } from './scenes/CreateScene';
import { EndScene } from './scenes/EndScene';
import { DevMenuScene } from './scenes/DevMenuScene';
import { HireScene } from './scenes/HireScene';
import { HowToScene } from './scenes/HowToScene';
import { TitleScene } from './scenes/TitleScene';
import { OfficeThemeScene } from './scenes/OfficeThemeScene';
import { StoreScene } from './scenes/StoreScene';
import { WardrobeScene } from './scenes/WardrobeScene';
import { GachaScene } from './scenes/GachaScene';
import { DayResultScene } from './scenes/DayResultScene';
import { OfficeScene } from './scenes/OfficeScene';
import { PlaceholderDemoScene } from './scenes/PlaceholderDemoScene';
import { PrepScene } from './scenes/PrepScene';
import { initCloud } from './systems/CloudSystem';
import { initTouchControls } from './ui/TouchControls';

function start(): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#14121c',
    pixelArt: true, // nearest-neighbor, 안티앨리어싱 없음
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.NONE,
      zoom: computeZoom(window.innerWidth, window.innerHeight),
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, PlaceholderDemoScene, PrepScene, OfficeScene, DayResultScene, AfterWorkScene, EventScene, DriveTestScene, HireScene, StoreScene, WardrobeScene, GachaScene, OfficeThemeScene, TitleScene, EndScene, CreateScene, HowToScene,
      DevMenuScene],
  });

  initTouchControls();

  window.addEventListener('resize', () => {
    game.scale.setZoom(computeZoom(window.innerWidth, window.innerHeight));
  });
}

void initCloud().finally(start); // 저장된 로그인 세션을 먼저 복원한 뒤 게임을 연다
