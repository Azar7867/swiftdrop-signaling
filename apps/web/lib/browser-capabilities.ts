import type { BrowserCapabilities, DeviceInfo } from "@swiftdrop/shared";

export function detectBrowserCapabilities(): BrowserCapabilities {
  if (typeof window === "undefined") {
    return {
      webRTC: false,
      dataChannel: false,
      fileSystemAccess: false,
      directoryUpload: false,
      webCryptoSha256: false,
      cameraQrScan: false,
    };
  }

  const hasRtc = typeof window.RTCPeerConnection === "function";
  const hasDataChannel =
    hasRtc && "createDataChannel" in window.RTCPeerConnection.prototype;
  const hasFileSystemAccess =
    "showSaveFilePicker" in window && typeof (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker === "function";
  const input = document.createElement("input");
  const hasDirectoryUpload = "webkitdirectory" in input;
  const hasWebCrypto =
    typeof window.crypto !== "undefined" &&
    typeof window.crypto.subtle !== "undefined";
  const hasCameraQr =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function";

  return {
    webRTC: hasRtc,
    dataChannel: hasDataChannel,
    fileSystemAccess: hasFileSystemAccess,
    directoryUpload: hasDirectoryUpload,
    webCryptoSha256: hasWebCrypto,
    cameraQrScan: hasCameraQr,
  };
}

export function detectDeviceInfo(customName?: string): DeviceInfo {
  if (typeof navigator === "undefined") {
    return {
      label: customName || "Browser Device",
      platform: "Unknown",
      browser: "Unknown",
      isMobile: false,
    };
  }

  const ua = navigator.userAgent;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);

  let platform = "Desktop";
  if (/Windows/i.test(ua)) platform = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua) && !isMobile) platform = "macOS";
  else if (/Android/i.test(ua)) platform = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) platform = "iOS";
  else if (/Linux/i.test(ua)) platform = "Linux";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  return {
    label: customName?.trim() || `${platform} · ${browser}`,
    platform,
    browser,
    isMobile,
  };
}
