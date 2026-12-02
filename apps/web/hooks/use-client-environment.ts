"use client";

import * as React from "react";
import type { BrowserCapabilities, DeviceInfo } from "@swiftdrop/shared";
import { detectBrowserCapabilities, detectDeviceInfo } from "@/lib/browser-capabilities";

const subscribeNoop = () => () => {};

export function useIsClient(): boolean {
  return React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
}

const SERVER_CAPS: BrowserCapabilities = {
  webRTC: false,
  dataChannel: false,
  fileSystemAccess: false,
  directoryUpload: true,
  webCryptoSha256: false,
  cameraQrScan: false,
};

export function useClientEnvironment(customDeviceName?: string): {
  isClient: boolean;
  capabilities: BrowserCapabilities;
  deviceInfo: DeviceInfo;
} {
  const isClient = useIsClient();

  const capabilities = React.useMemo(
    () => (isClient ? detectBrowserCapabilities() : SERVER_CAPS),
    [isClient]
  );

  const deviceInfo = React.useMemo(
    () =>
      isClient
        ? detectDeviceInfo(customDeviceName)
        : {
            label: customDeviceName?.trim() || "This Browser",
            platform: "Browser",
            browser: "Browser",
            isMobile: false,
          },
    [isClient, customDeviceName]
  );

  return { isClient, capabilities, deviceInfo };
}
