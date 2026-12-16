import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config/constants';
import { computeZoom } from './core/scale';
import { BootScene } from './scenes/BootScene';
import { OfficeScene } from './scenes/OfficeScene';
import { PlaceholderDemoScene } from './scenes/PlaceholderDemoScene';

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
  scene: [BootScene, PlaceholderDemoScene, OfficeScene],
});

window.addEventListener('resize', () => {
  game.scale.setZoom(computeZoom(window.innerWidth, window.innerHeight));
});
