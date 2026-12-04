import { call, commands, onIdeEvent } from "@/platform/ipc";
import { isSameOrInside } from "@/platform/paths";

/** Loaded local images by absolute path (data URLs), shared by all previews. */
const imageCache = new Map<string, Promise<string>>();
const watchers = new Map<string, Set<() => void>>();
const IMAGE_CACHE_LIMIT = 64;

export function imageUrl(path: string): Promise<string> {
  let p = imageCache.get(path);
  if (!p) {
    p = call(commands.fsReadImage(path));
    p.catch(() => {
      if (imageCache.get(path) === p) imageCache.delete(path);
    });
    if (imageCache.size >= IMAGE_CACHE_LIMIT) imageCache.delete(imageCache.keys().next().value!);
    imageCache.set(path, p);
  }
  return p;
}

export function registerPreviewImageChanges(): () => void {
  const invalidate = (path: string) => {
    imageCache.delete(path);
    for (const reload of watchers.get(path) ?? []) reload();
  };
  const changed = (subtrees: string[], modified: string[] = []) => {
    const files = new Set(modified);
    for (const path of new Set([...imageCache.keys(), ...watchers.keys()])) {
      if (files.has(path) || subtrees.some((dir) => isSameOrInside(path, dir))) invalidate(path);
    }
  };
  const offFiles = onIdeEvent("fsChanged", ({ created, modified, removed }) =>
    changed([...created, ...removed], modified),
  );
  const offDirs = onIdeEvent("excludedDirsChanged", ({ dirs }) => changed(dirs));
  // Images outside the project's watch roots can be edited in another app.
  const onFocus = () => {
    imageCache.clear();
    for (const path of watchers.keys()) invalidate(path);
  };
  window.addEventListener("focus", onFocus);
  return () => {
    window.removeEventListener("focus", onFocus);
    offFiles();
    offDirs();
    imageCache.clear();
  };
}

/** Share each read and deliver only the newest result to a mounted image. */
export function watchImageUrl(path: string, update: (url: string | null) => void): () => void {
  let pending: Promise<string> | null;
  const reload = () => {
    const request = imageUrl(path);
    pending = request;
    request.then(
      (url) => pending === request && update(url),
      () => pending === request && update(null),
    );
  };
  let listeners = watchers.get(path);
  if (!listeners) {
    imageCache.delete(path);
    watchers.set(path, (listeners = new Set()));
  }
  listeners.add(reload);
  reload();
  return () => {
    pending = null;
    listeners.delete(reload);
    if (!listeners.size) {
      // Markdown rebinds its image elements synchronously after each source edit.
      queueMicrotask(() => {
        if (!listeners.size && watchers.get(path) === listeners) watchers.delete(path);
      });
    }
  };
}
