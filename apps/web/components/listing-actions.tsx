"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { toggleFavorite, useFavoriteIds } from "@/lib/favorites-api";
import { useSession } from "@/lib/session";
import {
  CheckIcon,
  FacebookIcon,
  HeartIcon,
  LinkIcon,
  MailIcon,
  ShareIcon,
  WhatsAppIcon,
} from "./icons";

/** Boutons « Partager » et « Enregistrer » d'une fiche annonce. */
export function ListingActions({
  listingId,
  sellerId,
  title,
}: {
  listingId: string;
  sellerId: string;
  title: string;
}) {
  return (
    <div className="listing-actions">
      <ShareButton title={title} />
      <SaveButton listingId={listingId} sellerId={sellerId} />
    </div>
  );
}

/**
 * Sur téléphone, la feuille de partage du système (WhatsApp, SMS…) ; ailleurs, un petit menu :
 * copier le lien, WhatsApp, Facebook, e-mail.
 */
function ShareButton({ title }: { title: string }) {
  const t = useTranslations("Listing.actions");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !root.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function share() {
    const link = window.location.href.split("#")[0]!;
    const text = t("shareText", { title });
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: link });
        return;
      } catch (error) {
        // Fermée par l'utilisateur : rien à faire. Autre échec : on propose le menu.
        if ((error as DOMException).name === "AbortError") return;
      }
    }
    setUrl(link);
    setCopied(false);
    setOpen((value) => !value);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(t("copyLink"), url);
    }
  }

  const text = t("shareText", { title });
  const encoded = encodeURIComponent(url);
  return (
    <div className="share" ref={root}>
      <button
        type="button"
        className="pill pill-outline"
        onClick={share}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("share")}
      >
        <ShareIcon size={16} />
        <span className="hide-sm">{t("share")}</span>
      </button>
      {open && (
        <div className="share-menu" role="menu">
          <button type="button" role="menuitem" onClick={copy}>
            {copied ? <CheckIcon size={18} /> : <LinkIcon size={18} />}
            <span aria-live="polite">
              {copied ? t("copied") : t("copyLink")}
            </span>
          </button>
          <a
            role="menuitem"
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon size={18} />
            WhatsApp
          </a>
          <a
            role="menuitem"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <FacebookIcon size={18} />
            Facebook
          </a>
          <a
            role="menuitem"
            href={`mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(`${text}\n${url}`)}`}
          >
            <MailIcon size={18} />
            {t("email")}
          </a>
        </div>
      )}
    </div>
  );
}

/** Enregistrer dans les favoris : demande la connexion si besoin ; absent pour le vendeur de l'annonce. */
function SaveButton({
  listingId,
  sellerId,
}: {
  listingId: string;
  sellerId: string;
}) {
  const t = useTranslations("Listing.actions");
  const session = useSession();
  const pathname = usePathname();
  const userId = session.status === "authenticated" ? session.user.id : null;
  const ids = useFavoriteIds(userId);
  const [failed, setFailed] = useState(false);

  if (session.status === "anonymous") {
    return (
      <Link
        className="pill pill-outline"
        href={{ pathname: "/connexion", query: { next: pathname } }}
        aria-label={t("save")}
        title={t("loginToSave")}
      >
        <HeartIcon size={16} />
        <span className="hide-sm">{t("save")}</span>
      </Link>
    );
  }
  if (userId === sellerId) return null;

  const saved = ids?.has(listingId) ?? false;
  async function toggle() {
    setFailed(false);
    if (!(await toggleFavorite(listingId, !saved))) setFailed(true);
  }
  return (
    <button
      type="button"
      className={`pill pill-outline save-button${saved ? " is-saved" : ""}`}
      onClick={toggle}
      disabled={ids === null}
      aria-pressed={saved}
      aria-label={saved ? t("unsave") : t("save")}
      title={failed ? t("saveFailed") : saved ? t("unsave") : undefined}
    >
      <HeartIcon size={16} />
      <span className="hide-sm">{saved ? t("saved") : t("save")}</span>
    </button>
  );
}
