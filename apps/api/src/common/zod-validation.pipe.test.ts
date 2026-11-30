import { BadRequestException } from "@nestjs/common";
import { listingSearchSchema } from "@immobile/shared";
import { describe, expect, it } from "vitest";
import { ZodValidationPipe } from "./zod-validation.pipe";

describe("ZodValidationPipe", () => {
  const pipe = new ZodValidationPipe(listingSearchSchema);

  it("renvoie les données converties", () => {
    expect(pipe.transform({ maxPrice: "150000" })).toMatchObject({ maxPrice: 150000, page: 1 });
  });

  it("lève une erreur 400 détaillée", () => {
    try {
      pipe.transform({ minPrice: "5", maxPrice: "1" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const body = (error as BadRequestException).getResponse() as { issues: { path: string }[] };
      expect(body.issues[0]?.path).toBe("minPrice");
    }
  });
});
