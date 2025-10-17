# Manifest Notes

- **activeTab**: Allows the extension to interact with the currently focused tab only after the user clicks the toolbar button, keeping default scope limited.
- **scripting**: Required for `chrome.scripting.executeScript` and `insertCSS`, which the service worker uses to inject overlay logic on demand.
- **storage**: Persists user preferences such as tool loadouts, volume, and accessibility settings.
- **tabCapture** *(optional)*: Enables on-demand video capture for Shatter Mode once the user grants permission.
- **tabs** *(optional)*: Lets the background service worker query tab metadata when Shatter Mode or other advanced tools are enabled; requested only when needed.
- **host_permissions** `*://*/*`: Grants overlay access across all sites; runtime logic will narrow actual reads/writes to the overlay only.
- **web_accessible_resources**: Exposes icons (and later, overlay assets) to content scripts while keeping other files private.
- **background.service_worker**: Points to the compiled module-based service worker that coordinates the overlay and tool system.
- **action.default_title**: Sets the toolbar button tooltip to “Web Smash”.

