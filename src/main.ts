import './styles.css';
import { DawnbellEngine } from './game/engine';
import { preloadModels } from './game/models';
import { createDefaultKeybinds, loadKeybinds } from './game/keybinds';
import type { ChapterId } from './game/story';
import { GameHud } from './ui/hud';

// Clear any legacy offline service worker from the previous static version so fresh 3D bundles always load
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister().catch(() => {}));
  }).catch(() => {});
  if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
}

const canvasMount = document.getElementById('canvas-mount')!;
const uiMount = document.getElementById('ui-mount')!;

let engine: DawnbellEngine | null = null;

const hud = new GameHud(uiMount, {
  onNewGame: (ch?: number) => engine?.startNewGame(1, false, ch ?? 1),
  onPickChoice: (i) => engine?.pickChoice(i),
  onContinue: () => engine?.continueGame(),
  onResume: () => engine?.resumeGame(),
  onPause: () => engine?.pauseGame(),
  onReturnTitle: () => engine?.returnToTitle(),
  onToggleMute: () => {
    engine?.toggleMute();
  },
  onToggleMap: () => engine?.toggleMap(),
  onToggleJournal: () => engine?.toggleJournal(),
  onSelectMapTab: (tab) => engine?.openMapTab(tab),
  onToggleLamp: () => engine?.toggleDawnLamp(),
  onCycleTime: () => engine?.cycleTimeOfDay(),
  onCycleGraphics: () => engine?.cycleGraphics() ?? 'Graphics: Auto',
  onCycleMusic: () => engine?.cycleMusic() ?? 'Music: Full',
  getMusicLabel: () => engine?.musicLabel() ?? 'Music: Full',
  getGraphicsLabel: () => engine?.graphicsLabel() ?? 'Graphics: Auto',
  onFastTravel: (id) => engine?.fastTravelTo(id),
  onSelectRune: (id) => engine?.selectRune(id),
  onDismissDialogue: () => engine?.dismissDialogue(),
  hasSave: () => Boolean(engine?.hasSave()),
  getKeybinds: () => engine?.getKeybinds() ?? loadKeybinds(),
  onRebindKey: (action, code) => engine?.rebindKey(action, code) ?? createDefaultKeybinds(),
  onRebindPad: (action, btnIndex) => engine?.rebindPad(action, btnIndex) ?? createDefaultKeybinds(),
  onResetKeybinds: () => engine?.resetKeybinds() ?? createDefaultKeybinds(),
  onTouchMove: (x, z, sprint) => engine?.setTouchMove(x, z, sprint),
  onTouchLook: (dx, dy) => engine?.addTouchLook(dx, dy),
  onTouchAction: (action, down) => engine?.setTouchAction(action, down),
  onTouchTap: (action) => engine?.triggerTouchTap(action),
});

function boot(): void {
  const eng = new DawnbellEngine(canvasMount, (snap) => {
    hud.render(snap);
  });
  engine = eng;
  if (new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __db: unknown }).__db = eng;
  eng.setPadMenuHandler((ev) => hud.handleGamepadMenu(ev));
  eng.setCompassHandler((yaw, x, z) => hud.updateCompass(yaw, x, z));

  // Support ?autostart=1 (& optional ?chapter=2|3) for instant unobstructed gameplay boot
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    const chParam = Number(params.get('chapter'));
    eng.startNewGame(1, true, chParam >= 2 && chParam <= 4 ? chParam : 1);
  }
}

// Fetch the Blender-made models first (a few seconds at most) so the world is built with them
preloadModels(8000).then(boot, boot);

window.addEventListener('beforeunload', () => {
  engine?.dispose();
});
