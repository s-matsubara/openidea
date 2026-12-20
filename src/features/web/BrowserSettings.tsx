import { useEffect, useState } from "react";
import { call, commands, isTauri, type RegisteredBrowser } from "@/platform/ipc";
import { hasMachineRoute } from "@/platform/tauriCore";
import { usePlatform } from "@/platform/platformInfo";
import { Button, T } from "@/ui";
import { formatMessage, tx } from "@/platform/i18n";
import { browserRegistrationsChanged, loadBrowsers, useBrowsers } from "./browsers";
import styles from "./BrowserSettings.module.css";

export function BrowserSettings() {
  const [entries, setEntries] = useState<RegisteredBrowser[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const builtins = useBrowsers((s) => s.list).filter((b) => !b.id.startsWith("custom:"));
  const local = isTauri() && !hasMachineRoute();
  const mac = usePlatform((s) => s.os === "macos");
  const reload = async () => {
    setEntries(await call(commands.webBrowserRegistrations()));
    await loadBrowsers();
  };
  useEffect(() => {
    if (!local) return;
    let active = true;
    void call(commands.webBrowserRegistrations())
      .then((value) => {
        if (active) setEntries(value);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    void loadBrowsers();
    return () => {
      active = false;
    };
  }, [local]);
  const change = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await operation();
      browserRegistrationsChanged();
      await reload();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.page}>
      <p>
        <T>
          Additional browsers are saved immediately on this device only. They are not synced with projects or remote
          hosts.
        </T>
      </p>
      <p>
        <T>Default Browser</T>
        {builtins.length > 0 && ` · ${builtins.map((b) => b.name).join(" · ")}`}
      </p>
      <Button disabled={busy || !local || !mac} onClick={() => void change(() => call(commands.webBrowserAdd()))}>
        Add Browser…
      </Button>
      <p>
        <T>
          Select an installed macOS browser application, such as Dia. Additional browser registration is currently
          available on macOS only.
        </T>
      </p>
      {entries.map((entry) => (
        <div className={styles.entry} key={entry.id}>
          <div className={styles.details}>
            <strong>{entry.name}</strong>
            <span className={styles.path}>{entry.path}</span>
            {!entry.available && (
              <span>
                <T>Moved or uninstalled. Remove this entry and add the application again.</T>
              </span>
            )}
          </div>
          <Button
            disabled={busy}
            aria-label={formatMessage(tx("Remove browser {name}"), { name: entry.name })}
            onClick={() => void change(() => call(commands.webBrowserRemove(entry.id)))}
          >
            Remove
          </Button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
