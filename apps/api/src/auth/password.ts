import { hash, verify } from "@node-rs/argon2";

/**
 * Mots de passe d'au moins 10 caractères parmi les plus utilisés (listes publiques de fuites),
 * plus quelques variantes locales. Comparaison insensible à la casse (RG-AUT-01).
 */
const COMMON_PASSWORDS = new Set([
  "1234567890",
  "0123456789",
  "12345678910",
  "123456789a",
  "a123456789",
  "0987654321",
  "1111111111",
  "0000000000",
  "1234512345",
  "1q2w3e4r5t",
  "1qaz2wsx3edc",
  "qwertyuiop",
  "azertyuiop",
  "qwerty1234",
  "qwerty12345",
  "azerty1234",
  "azerty12345",
  "password12",
  "password123",
  "password1234",
  "passw0rd123",
  "motdepasse",
  "motdepasse1",
  "motdepasse123",
  "iloveyou12",
  "iloveyou123",
  "jetaime123",
  "princess123",
  "football123",
  "basketball",
  "sunshine123",
  "welcome123",
  "abcdefghij",
  "abcd123456",
  "abc1234567",
  "aaaaaaaaaa",
  "zxcvbnm123",
  "1234qwerty",
  "letmein123",
  "admin12345",
  "administrator",
  "superman123",
  "starwars123",
  "monkey12345",
  "dragon12345",
  "trustno1234",
  "immobile123",
  "immobile2026",
  "benin12345",
  "benin2026",
  "cotonou123",
  "cotonou2026",
]);

export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(password.trim().toLowerCase());
}

/** Argon2id avec les paramètres par défaut de la bibliothèque (recommandations OWASP), sel unique. */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}
