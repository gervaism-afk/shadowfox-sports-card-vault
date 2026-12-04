export function differentBuild(current: string, candidate: unknown): candidate is string {
  return typeof candidate === "string" && /^[a-zA-Z0-9._-]{1,128}$/.test(candidate)
    && candidate !== current;
}

export function canRefreshVault(path: string, visible: boolean, dashboardReady: boolean) {
  return path === "/" && visible && dashboardReady;
}
