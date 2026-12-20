import { useState } from "react";
import { Icon } from "@/ui";
import { browserIcon, useBrowsers } from "./browsers";
import styles from "./Web.module.css";

export function BrowserAppIcon({ id, image, size }: { id: string; image?: string; size: number }) {
  const [failedImage, setFailedImage] = useState<string>();
  if (!image || image === failedImage) return <Icon name={browserIcon(id)} size={size} />;
  return (
    <img
      className={styles.browserAppIcon}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={size}
      height={size}
      key={image}
      src={image}
      onError={() => setFailedImage(image)}
    />
  );
}

export function BrowserMenuIcon({ id, size }: { id: string; size: number }) {
  // A menu row takes its image when it mounts, so later arrivals don't change the open menu.
  const [image] = useState(() => useBrowsers.getState().icons.get(id));
  return <BrowserAppIcon id={id} image={image} size={size} />;
}
