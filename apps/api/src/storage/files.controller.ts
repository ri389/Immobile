import { Controller, ForbiddenException, Get, Query, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { StorageService } from "./storage.service";

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Lecture d'un fichier privé par lien signé (justificatifs, section 7.6). */
@ApiExcludeController()
@Controller("files")
export class FilesController {
  constructor(private readonly storage: StorageService) {}

  @Get("private")
  async readPrivate(
    @Query("key") key: string,
    @Query("expires") expires: string,
    @Query("sig") sig: string,
    @Res() response: Response,
  ) {
    if (!key || !sig || !this.storage.verifySignedUrl(key, Number(expires), sig)) {
      throw new ForbiddenException({ statusCode: 403, error: "Forbidden", code: "invalid_link", message: "Lien expiré ou invalide." });
    }
    const data = await this.storage.readPrivate(key);
    const extension = key.split(".").pop() ?? "";
    response.set({
      "Content-Type": TYPES[extension] ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Disposition": "inline",
      // Lien ouvert par un modérateur depuis le site : lecture autorisée entre origines.
      "Cross-Origin-Resource-Policy": "cross-origin",
    });
    response.send(data);
  }
}
