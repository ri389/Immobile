"use client";

import { OWNERSHIP_PROOF_TYPES } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { sellerApi, type OwnershipProof } from "@/lib/seller-api";
import { CheckIcon, FileIcon, LockIcon, ShieldCheckIcon, UploadIcon } from "../icons";
import { EditorSection, OptionPills } from "./new-listing";

/** Justificatif du droit de proposer le bien (étape 6) : privé, jamais publié, vu par la modération seule. */
export function ProofManager({ listingId }: { listingId: string }) {
  const t = useTranslations("Seller.proofs");
  const input = useRef<HTMLInputElement>(null);
  const [proofs, setProofs] = useState<OwnershipProof[] | null>(null);
  const [docType, setDocType] = useState<(typeof OWNERSHIP_PROOF_TYPES)[number]>(OWNERSHIP_PROOF_TYPES[0]);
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

      <EditorSection icon={<FileIcon size={18} />} title={t("addTitle")} hint={t("help")}>
        <OptionPills
          label={t("type")}
          value={docType}
          options={OWNERSHIP_PROOF_TYPES.map((type) => ({ value: type, label: t(`types.${type}`) }))}
          onChange={(type) => type && setDocType(type)}
        />
        <input
          ref={input}
          id="proof-input"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="visually-hidden"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <label htmlFor="proof-input" className={`dropzone dropzone-compact${file ? " has-file" : ""}`}>
          <span className="dropzone-icon">{file ? <CheckIcon size={20} /> : <UploadIcon size={20} />}</span>
          <strong>{file ? t("chosen", { name: file.name }) : t("drop")}</strong>
          <span className="dropzone-formats">{t("formats")}</span>
        </label>
        {state === "error" && (
          <p className="form-status form-status-error" role="alert">
            {t("error")}
          </p>
        )}
        <div>
          <button type="button" className="btn btn-primary" onClick={send} disabled={!file || state === "sending"}>
            {state === "sending" ? t("sending") : t("send")}
          </button>
        </div>
      </EditorSection>

      {proofs && proofs.length > 0 && (
        <EditorSection icon={<ShieldCheckIcon size={18} />} title={t("sentTitle")}>
          <ul className="proof-list">
            {proofs.map((proof) => (
              <li key={proof.id}>
                <FileIcon size={18} />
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
        </EditorSection>
      )}
    </div>
  );
}
