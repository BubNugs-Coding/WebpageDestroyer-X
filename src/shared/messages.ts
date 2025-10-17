export const MESSAGE_OVERLAY_STATUS = 'websmash:overlay-status';
export const MESSAGE_PERMISSION_REQUEST = 'websmash:permission-request';

export type OverlayStatusPayload =
  | { status: 'activated' }
  | { status: 'removed'; reason?: string }
  | { status: 'teardown-requested' };

export interface OverlayStatusMessage {
  type: typeof MESSAGE_OVERLAY_STATUS;
  payload: OverlayStatusPayload;
}

export type PermissionRequestPayload = {
  permission: 'tabCapture';
};

export interface PermissionRequestMessage {
  type: typeof MESSAGE_PERMISSION_REQUEST;
  permission: PermissionRequestPayload['permission'];
}

