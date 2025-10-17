import { OverlayManager } from './OverlayManager';
import { createLogger } from '../shared/logger';
import { MESSAGE_OVERLAY_STATUS, type OverlayStatusMessage } from '../shared/messages';
import { registerTool, getToolManager } from './tools/ToolManager';
import type { ITool, ToolContext } from './tools/ToolTypes';
import { HammerTool } from './tools/HammerTool';
import { EraserTool } from './tools/EraserTool';
import { AcidTool } from './tools/AcidTool';
import { CrackTool } from './tools/CrackTool';

const logger = createLogger('content');

declare global {
  interface Window {
    __webSmashOverlayManager__?: OverlayManager;
    __webSmashToolsInitialized__?: boolean;
  }
}

const existingManager = window.__webSmashOverlayManager__;

if (existingManager) {
  logger.info('Overlay manager already present. Focusing UI.');
  existingManager.focusUI();
  notifyBackground({ status: 'activated' });
} else {
  initializeOverlay();
}

function initializeOverlay() {
  ensureToolsRegistered();

  const onManagerTeardown = (reason?: string) => {
    cleanup();
    notifyBackground({ status: 'removed', reason });
  };

  const manager = new OverlayManager({ onTeardown: onManagerTeardown });
  window.__webSmashOverlayManager__ = manager;

  const messageListener = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    _sendResponse: (response?: unknown) => void
  ) => {
    if (
      typeof message === 'object' &&
      message !== null &&
      (message as OverlayStatusMessage).type === MESSAGE_OVERLAY_STATUS
    ) {
      const payload = (message as OverlayStatusMessage).payload;
      if (payload?.status === 'teardown-requested') {
        manager.teardown('teardown-requested');
      }
    }
  };

  const beforeUnloadHandler = () => {
    manager.teardown('tab-unload');
  };

  let cleanedUp = false;
  function cleanup() {
    if (cleanedUp) {
      return;
    }

    cleanedUp = true;
    chrome.runtime.onMessage.removeListener(messageListener);
    window.removeEventListener('beforeunload', beforeUnloadHandler);
    if (window.__webSmashOverlayManager__ === manager) {
      delete window.__webSmashOverlayManager__;
    }
  }

  chrome.runtime.onMessage.addListener(messageListener);
  window.addEventListener('beforeunload', beforeUnloadHandler, { once: true });

  try {
    manager.enable();
    manager.selectTool('hammer');
    manager.focusUI();
    notifyBackground({ status: 'activated' });
    logger.info('Overlay manager initialized.');
  } catch (error) {
    logger.error('Failed to enable overlay manager.', error);
    cleanup();
    notifyBackground({ status: 'removed', reason: 'enable-failed' });
  }
}

function notifyBackground(payload: OverlayStatusMessage['payload']) {
  const message: OverlayStatusMessage = {
    type: MESSAGE_OVERLAY_STATUS,
    payload
  };

  chrome.runtime.sendMessage(message, () => {
    const error = chrome.runtime.lastError;
    if (error) {
      console.warn('[WebSmash:content] Failed to notify background.', error);
    }
  });
}

function ensureToolsRegistered(): void {
  if (window.__webSmashToolsInitialized__) {
    return;
  }

  const manager = getToolManager();
  const registrations: ITool[] = [
    new HammerTool(),
    new EraserTool(),
    new AcidTool(),
    new CrackTool(),
    new PlaceholderTool('shatter', 'Shatter', '💥', 'crosshair'),
    new PlaceholderTool('explode', 'Explode', '🔥', 'crosshair')
  ];

  for (const tool of registrations) {
    if (!manager.hasTool(tool.id)) {
      registerTool(tool);
    }
  }

  window.__webSmashToolsInitialized__ = true;
}

class PlaceholderTool implements ITool {
  private context: ToolContext | null = null;

  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly icon: string,
    public readonly cursor: string
  ) {}

  onActivate(ctx: ToolContext): void {
    this.context = ctx;
  }

  onDeactivate(): void {
    this.context = null;
  }

  onPointerDown(): void {
    if (!this.context) {
      return;
    }
    this.context.applyScreenShake(2, 120);
  }

  onPointerMove(): void {}
  onPointerUp(): void {}
  tick(): void {}

  cleanup(): void {
    this.context = null;
  }
}
