const basePath = process.env.NEXT_PUBLIC_USESEND_BASE_PATH ?? "";

export function appPath(path: string) {
  return basePath + path;
}

export function withoutAppPath(request: Request) {
  if (!basePath) return request;
  const url = new URL(request.url);
  if (!url.pathname.startsWith(basePath + "/")) return request;
  url.pathname = url.pathname.slice(basePath.length);
  return new Request(url, request);
}
