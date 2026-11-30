export const ADMIN_MODE_COOKIE_NAME = "admin_mode_enabled";
export const ADMIN_MODE_CHANGE_EVENT = "admin-mode-change";

export function isAdminModeCookieEnabled(cookieHeader: string): boolean {
  const cookie = cookieHeader
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(`${ADMIN_MODE_COOKIE_NAME}=`));

  return cookie?.split("=")[1] === "true";
}
