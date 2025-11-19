import { Game } from './Game.js';

window.onerror = function (message, source, lineno, colno, error) {
  const errorDiv = document.createElement('div');
  errorDiv.style.position = 'absolute';
  errorDiv.style.top = '0';
  errorDiv.style.left = '0';
  errorDiv.style.width = '100%';
  errorDiv.style.backgroundColor = 'red';
  errorDiv.style.color = 'white';
  errorDiv.style.padding = '20px';
  errorDiv.style.zIndex = '9999';
  errorDiv.innerText = `Error: ${message} at ${source}:${lineno}`;
  document.body.appendChild(errorDiv);
};

window.addEventListener('DOMContentLoaded', () => {
  try {
    const game = new Game();
  } catch (e) {
    console.error(e);
    throw e;
  }
});
