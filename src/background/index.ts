import { createLogger } from '../shared/logger';
import {
  MESSAGE_PERMISSION_REQUEST,
  MESSAGE_OVERLAY_STATUS,
  type OverlayStatusMessage,
  type PermissionRequestMessage
} from '../shared/messages';
import { serializeError } from '../shared/errors';

const logger = createLogger('background');

type OverlayState = 'active' | 'inactive' | 'pending';

const overlayStateByTab = new Map<number, OverlayState>();

const OVERLAY_SCRIPT_PATH = 'content/overlay.js';

chrome.action.onClicked.addListener(async (tab) => {
  const tabId = tab.id;

  if (typeof tabId !== 'number') {
    logger.warn('Toolbar click received without a valid tab id.', tab);
    return;
  }

  const state = overlayStateByTab.get(tabId) ?? 'inactive';

  if (state === 'active' || state === 'pending') {
    await teardownOverlay(tabId);
  } else {
    await injectOverlay(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (isOverlayStatusMessage(message)) {
    handleOverlayStatus(message, sender);
    return;
  }

  if (isPermissionRequestMessage(message)) {
    (async () => {
      const granted = await handlePermissionRequest(message.permission);
      sendResponse({ granted });
    })().catch((error) => {
      const serialized = serializeError(error);
      logger.error('Permission request handling failed.', serialized);
      sendResponse({ granted: false, error: serialized });
    });

    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (overlayStateByTab.delete(tabId)) {
    logger.info('Tab removed, clearing overlay state.', { tabId });
  }
});

async function injectOverlay(tabId: number) {
  try {
    overlayStateByTab.set(tabId, 'pending');

    await chrome.scripting.executeScript({
      target: { tabId },
      files: [OVERLAY_SCRIPT_PATH]
    });

    logger.info('Injected overlay script.', { tabId });
  } catch (error) {
    overlayStateByTab.set(tabId, 'inactive');
    logger.error('Failed to inject overlay script.', serializeError(error));
  }
}

async function teardownOverlay(tabId: number) {
  try {
    overlayStateByTab.set(tabId, 'pending');
    await chrome.tabs.sendMessage(tabId, {
      type: MESSAGE_OVERLAY_STATUS,
      payload: { status: 'teardown-requested' }
    });

    logger.info('Requested overlay teardown.', { tabId });
  } catch (error) {
    overlayStateByTab.set(tabId, 'inactive');
    logger.warn('Failed to send teardown message, assuming overlay inactive.', serializeError(error));
  }
}

function handleOverlayStatus(message: OverlayStatusMessage, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;

  if (typeof tabId !== 'number') {
    logger.warn('Received overlay status without tab id.', message);
    return;
  }

  if (message.payload.status === 'activated') {
    overlayStateByTab.set(tabId, 'active');
    logger.info('Overlay activated.', { tabId });
  } else if (message.payload.status === 'removed') {
    overlayStateByTab.set(tabId, 'inactive');
    logger.info('Overlay removed.', { tabId, reason: message.payload.reason });
  }
}

async function handlePermissionRequest(permission: PermissionRequestMessage['permission']) {
  if (permission !== 'tabCapture') {
    logger.warn('Unsupported permission request.', { permission });
    return false;
  }

  try {
    const granted = await chrome.permissions.request({
      permissions: ['tabCapture']
    });

    logger.info('tabCapture permission request result.', { granted });
    return granted;
  } catch (error) {
    logger.error('Failed to request tabCapture permission.', serializeError(error));
    return false;
  }
}

function isOverlayStatusMessage(message: unknown): message is OverlayStatusMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as OverlayStatusMessage).type === MESSAGE_OVERLAY_STATUS
  );
}

function isPermissionRequestMessage(message: unknown): message is PermissionRequestMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as PermissionRequestMessage).type === MESSAGE_PERMISSION_REQUEST
  );
}

logger.info('Web Smash background initialized.');
