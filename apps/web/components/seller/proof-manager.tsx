"use client";

import { OWNERSHIP_PROOF_TYPES } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { sellerApi, type OwnershipProof } from "@/lib/seller-api";
import { LockIcon } from "../icons";

/** Justificatif du droit de proposer le bien (étape 6) : privé, jamais publié, vu par la modération seule. */
export function ProofManager({ listingId }: { listingId: string }) {
  const t = useTranslations("Seller.proofs");
  const input = useRef<HTMLInputElement>(null);
  const [proofs, setProofs] = useState<OwnershipProof[] | null>(null);
  const [docType, setDocType] = useState<string>(OWNERSHIP_PROOF_TYPES[0]);
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");

  useEffect(() => {
    let active = true;
    void sellerApi.proofs(listingId).then((result) => active && setProofs(result.ok ? result.data : []));
    return () => {
      active = false;
    };
  }, [listingId]);

  async function send() {
    if (!file) return;
    setState("sending");
    const result = await sellerApi.uploadProof(listingId, file, docType);
    if (result.ok) {
      setProofs(result.data);
      setFile(null);
      if (input.current) input.current.value = "";
      setState("idle");
    } else {
      setState("error");
    }
  }

  async function remove(id: string) {
    const result = await sellerApi.removeProof(listingId, id);
    if (result.ok) setProofs(result.data);
  }

  return (
    <div className="proof-manager">
      <p className="notice notice-soft">
        <LockIcon />
        <span>{t("privacy")}</span>
      </p>
      <p className="field-help">{t("help")}</p>

      <div className="form-grid">
        <label className="field">
          <span className="field-label">{t("type")}</span>
          <span className="field-input">
            <select value={docType} onChange={(event) => setDocType(event.target.value)}>
              {OWNERSHIP_PROOF_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`types.${type}`)}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="field">
          <span className="field-label">{t("file")}</span>
          <span className="field-input">
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </span>
          <span className="field-help">{t("formats")}</span>
        </label>
      </div>
      {state === "error" && (
        <p className="form-status form-status-error" role="alert">
          {t("error")}
        </p>
      )}
      <button type="button" className="btn btn-outline" onClick={send} disabled={!file || state === "sending"}>
        {state === "sending" ? t("sending") : t("send")}
      </button>

      {proofs && proofs.length > 0 && (
        <ul className="proof-list">
          {proofs.map((proof) => (
            <li key={proof.id}>
              <span>{t(`types.${proof.docType}` as "types.land_title")}</span>
              <span className={`status-badge proof-${proof.status}`}>{t(`status.${proof.status}`)}</span>
              {proof.status === "pending" && (
                <button type="button" className="link-button" onClick={() => remove(proof.id)}>
                  {t("remove")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
