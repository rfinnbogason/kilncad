#!/usr/bin/env node
/**
 * Kiln's update signatures. Kiln.exe installs an update only when its signature checks out against the public
 * key built into it (scripts/desktop/windows-app/UpdateKey.cs), so nobody but the holder of the private key can
 * push an installer to buyers, not even someone who gets into the GitHub account.
 *
 *   node scripts/release/update-signing.mjs new-key          create the key pair (once); prints the public key
 *   node scripts/release/update-signing.mjs sign <exe> <ver>  writes <exe>.sig
 *   node scripts/release/update-signing.mjs verify <exe> <ver>
 *
 * The private key lives outside the repository: %USERPROFILE%\.kiln-release\update-signing-key.pem, or
 * KILN_UPDATE_KEY. Back it up (a password manager is fine). Never commit it.
 *
 * What is signed: "kiln-update\n<version>\n<sha256 of the installer, hex>" with ECDSA P-256 / SHA-256, the
 * signature as raw r||s in base64. Binding the version stops an old, genuinely signed installer being passed
 * off as a newer one.
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const keyFile = process.env.KILN_UPDATE_KEY || join(homedir(), ".kiln-release", "update-signing-key.pem");
const publicKeyFile = join(root, "scripts", "desktop", "update-public-key.txt");

export function signedMessage(file, version) {
  const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
  return Buffer.from(`kiln-update\n${version}\n${digest}`, "utf8");
}

/** The public key as Kiln.exe reads it: base64 of the uncompressed point (0x04 || X || Y). */
function publicPoint(key) {
  const jwk = key.export({ format: "jwk" });
  const x = Buffer.from(jwk.x, "base64url");
  const y = Buffer.from(jwk.y, "base64url");
  return Buffer.concat([Buffer.from([4]), x, y]).toString("base64");
}

export function signFile(file, version) {
  if (!existsSync(keyFile)) throw new Error(`No update signing key at ${keyFile}. Restore it from your backup.`);
  const privateKey = createPrivateKey(readFileSync(keyFile, "utf8"));
  const expected = readFileSync(publicKeyFile, "utf8").trim();
  if (publicPoint(createPublicKey(privateKey)) !== expected) {
    throw new Error(`${keyFile} doesn't match the public key built into Kiln (${publicKeyFile}). Updates signed with it would be refused.`);
  }
  const signature = sign("sha256", signedMessage(file, version), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64");
  writeFileSync(`${file}.sig`, `${signature}\n`);
  return `${file}.sig`;
}

export function verifyFile(file, version) {
  const point = Buffer.from(readFileSync(publicKeyFile, "utf8").trim(), "base64");
  const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33, 65).toString("base64url") }, format: "jwk" });
  const signature = Buffer.from(readFileSync(`${file}.sig`, "utf8").trim(), "base64");
  return verify("sha256", signedMessage(file, version), { key, dsaEncoding: "ieee-p1363" }, signature);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [command, file, version] = process.argv.slice(2);
  if (command === "new-key") {
    if (existsSync(keyFile)) {
      console.error(`${keyFile} already exists. Kiln's buyers trust that key: don't replace it.`);
      process.exit(1);
    }
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    mkdirSync(dirname(keyFile), { recursive: true });
    writeFileSync(keyFile, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    writeFileSync(publicKeyFile, `${publicPoint(publicKey)}\n`);
    console.log(`Private key: ${keyFile}  (back this up; never share or commit it)`);
    console.log(`Public key:  ${publicKeyFile}`);
  } else if (command === "sign" && file && version) {
    console.log(`Signed: ${signFile(file, version)}`);
  } else if (command === "verify" && file && version) {
    const ok = verifyFile(file, version);
    console.log(ok ? "Signature OK" : "Signature does NOT match");
    process.exit(ok ? 0 : 1);
  } else {
    console.error("Usage: update-signing.mjs new-key | sign <file> <version> | verify <file> <version>");
    process.exit(2);
  }
}
