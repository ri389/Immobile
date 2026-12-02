"use client";

import { DISPLAY_TIME_ZONE, type DeviceSession } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { authedRequest, signOut, useSession } from "@/lib/session";
import { describeDevice } from "@/lib/user-agent";
import { LaptopIcon, PhoneIcon, TabletIcon } from "./icons";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; sessions: DeviceSession[] };

async function fetchDevices(): Promise<LoadState> {
  const result = await authedRequest<{ sessions: DeviceSession[] }>("GET", "/auth/sessions");
  return result.ok ? { kind: "ready", sessions: result.data.sessions } : { kind: "error" };
}

function DeviceIcon({ kind }: { kind: "mobile" | "tablet" | "desktop" }) {
  if (kind === "mobile") return <PhoneIcon size={22} />;
  if (kind === "tablet") return <TabletIcon size={22} />;
  return <LaptopIcon size={22} />;
}

/** Appareils connectés au compte : liste et déconnexion à distance (section 7.1, point 5). */
export function DevicesPanel() {
  const t = useTranslations("Devices");
  const locale = useLocale();
  const router = useRouter();
  const session = useSession();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: DISPLAY_TIME_ZONE,
    }).format(new Date(iso));

  const load = useCallback(async () => {
    const result = await fetchDevices();
    setState(result);
  }, []);

  // Page réservée aux personnes connectées : sinon, retour à la connexion puis ici.
  useEffect(() => {
    if (session.status === "anonymous") {
      router.replace({ pathname: "/connexion", query: { next: "/mon-compte/securite" } });
      return;
    }
    if (session.status !== "authenticated") return;
    let active = true;
    void fetchDevices().then((result) => {
      if (active) setState(result);
    });
    return () => {
      active = false;
    };
  }, [session.status, router]);

  async function revoke(device: DeviceSession) {
    setBusy(device.id);
    setNotice(null);
    if (device.current) {
      await signOut();
      router.push("/");
      return;
    }
    const result = await authedRequest("DELETE", `/auth/sessions/${device.id}`);
    setBusy(null);
    if (result.ok || result.status === 404) {
      setNotice(t("revokedOne"));
      await load();
    } else {
      setNotice(t("error"));
    }
  }

  async function revokeOthers() {
    setBusy("others");
    setNotice(null);
    const result = await authedRequest<{ revoked: number }>("POST", "/auth/sessions/revoke-others");
    setBusy(null);
    setNotice(result.ok ? t("revokedOthers", { count: result.data.revoked }) : t("error"));
    await load();
  }

  if (session.status !== "authenticated" || state.kind === "loading") {
    return (
      <p className="devices-status" role="status">
        {t("loading")}
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="devices-status" role="alert">
        <p>{t("error")}</p>
        <button type="button" className="btn btn-outline" onClick={() => void load()}>
          {t("retry")}
        </button>
      </div>
    );
  }

  const others = state.sessions.filter((device) => !device.current);
  return (
    <>
      {notice && (
        <p className="form-status" role="status">
          {notice}
        </p>
      )}
      <ul className="devices-list">
        {state.sessions.map((device) => {
          const info = describeDevice(device.userAgent);
          const name =
            info.browser && info.os
              ? t("browserOn", { browser: info.browser, os: info.os })
              : (info.browser ?? info.os ?? t("unknownDevice"));
          return (
            <li key={device.id} className="device" data-current={device.current || undefined}>
              <span className="device-icon" aria-hidden="true">
                <DeviceIcon kind={info.kind} />
              </span>
              <div className="device-info">
                <p className="device-name">
                  {name}
                  {device.current && <span className="device-badge">{t("thisDevice")}</span>}
                </p>
                <p className="device-meta">
                  {t("signedInAt", { date: formatDate(device.createdAt) })}
                  {" · "}
                  {t("lastActive", { date: formatDate(device.lastActiveAt) })}
                  {device.ip && (
                    <>
                      {" · "}
                      {t("ip", { ip: device.ip })}
                    </>
                  )}
                </p>
                <p className="device-meta">
                  {device.remember ? t("remembered", { date: formatDate(device.expiresAt) }) : t("shortSession")}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline device-action"
                onClick={() => void revoke(device)}
                disabled={busy !== null}
              >
                {device.current ? t("signOutHere") : t("revoke")}
              </button>
            </li>
          );
        })}
      </ul>
      {others.length > 0 ? (
        <div className="devices-footer">
          <p>{t("othersHelp")}</p>
          <button type="button" className="btn btn-primary" onClick={() => void revokeOthers()} disabled={busy !== null}>
            {t("revokeOthers")}
          </button>
        </div>
      ) : (
        <p className="devices-footer-note">{t("onlyThis")}</p>
      )}
    </>
  );
}
