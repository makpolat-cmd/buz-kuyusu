import './style.css';
import { BuzKuyusuGame } from './game';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Oyun tuvali (#game-canvas) bulunamadı.');
  }

  const game = new BuzKuyusuGame(canvas);
  game.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
