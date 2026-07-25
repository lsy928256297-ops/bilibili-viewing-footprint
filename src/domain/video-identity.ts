import type { VideoIdentity } from "./types";

const BVID_PATH_PATTERN = /^\/video\/(BV[0-9A-Za-z]+)/;

export function parseVideoIdentity(urlValue: string): VideoIdentity | null {
  let url: URL;

  try {
    url = new URL(urlValue);
  } catch {
    return null;
  }

  if (url.hostname !== "www.bilibili.com") {
    return null;
  }

  const match = BVID_PATH_PATTERN.exec(url.pathname);
  const bvid = match?.[1];

  if (!bvid) {
    return null;
  }

  const parsedPart = Number.parseInt(url.searchParams.get("p") ?? "1", 10);
  const part = Number.isInteger(parsedPart) && parsedPart > 0 ? parsedPart : 1;

  return {
    bvid,
    part,
    key: `${bvid}:p${part}`
  };
}
