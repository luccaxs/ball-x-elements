import './style.css';
import { GameUI } from './ui/GameUI';

const app = document.getElementById('app');
if (app) {
  new GameUI(app);
}
