import { expect, test } from "nsh/test";
import { auditStatusFor, helperProcessReasons, parseRevocations, parseSignatures, parseTrustConfig, parseTrustRoots, requiresHelperProcess, signaturePayload, verifyPackageTrust } from "./trust";

const subject = { id: "com.example.demo", version: "1.0.0", build: 1, hash: "a".repeat(64), publisher: "Example" };
const roots = parseTrustRoots(
  JSON.stringify({
    roots: [
      { keyId: "root-1", publicKey: "pub-1", publisher: "Example", notBefore: 100, notAfter: 1000 },
      { keyId: "root-2", publicKey: "pub-2", publisher: "Other" },
    ],
  }),
);
const signatures = parseSignatures(
  JSON.stringify({ signatures: [{ keyId: "root-1", algorithm: "ed25519", value: "sig" }] }),
);
const revocations = parseRevocations(null);

test("verifies signatures against trust roots", async () => {
  const good = await verifyPackageTrust(subject, {
    roots,
    revocations,
    signatures,
    now: 500,
    verify: (payload, signature, publicKey) => payload === signaturePayload(subject) && signature.value === "sig" && publicKey === "pub-1",
  });
  expect(good.ok).toBe(true);
  const badSig = await verifyPackageTrust(subject, { roots, revocations, signatures, now: 500, verify: () => false });
  expect(!badSig.ok && badSig.code).toBe("invalid-signature");
  const expired = await verifyPackageTrust(subject, { roots, revocations, signatures, now: 2000, verify: () => true });
  expect(!expired.ok && expired.code).toBe("expired-key");
  const unknown = await verifyPackageTrust(subject, {
    roots,
    revocations,
    signatures: [{ keyId: "other", algorithm: "ed25519", value: "sig" }],
    verify: () => true,
  });
  expect(!unknown.ok && unknown.code).toBe("untrusted-key");
  const wrongPublisher = await verifyPackageTrust({ ...subject, publisher: "Other" }, { roots, revocations, signatures, now: 500, verify: () => true });
  expect(!wrongPublisher.ok && wrongPublisher.code).toBe("untrusted-publisher");
});

test("checks revocation and audit status", async () => {
  const revokedKey = await verifyPackageTrust(subject, {
    roots,
    revocations: parseRevocations(JSON.stringify({ revokedKeys: ["root-1"], revokedPackages: [] })),
    signatures,
    now: 500,
    verify: () => true,
  });
  expect(!revokedKey.ok && revokedKey.code).toBe("revoked-key");
  const revokedPackage = await verifyPackageTrust(subject, {
    roots,
    revocations: parseRevocations(JSON.stringify({ revokedPackages: [subject.hash] })),
    signatures,
    verify: () => true,
  });
  expect(!revokedPackage.ok && revokedPackage.code).toBe("revoked-package");
  const rejected = await verifyPackageTrust(subject, { roots, revocations, signatures, now: 500, verify: () => true, audit: "rejected" });
  expect(!rejected.ok && rejected.code).toBe("audit-rejected");
  const needsAudit = await verifyPackageTrust(subject, { roots, revocations, signatures, now: 500, verify: () => true, requireAudit: true });
  expect(!needsAudit.ok && needsAudit.code).toBe("audit-required");
  const approved = await verifyPackageTrust(subject, { roots, revocations, signatures, now: 500, verify: () => true, audit: "approved", requireAudit: true });
  expect(approved.ok).toBe(true);
});

test("flags high-risk plugins for a helper process", () => {
  expect(requiresHelperProcess({ capabilities: { clipboard: true } })).toBe(false);
  expect(requiresHelperProcess({ capabilities: { mcp: true } })).toBe(true);
  expect(requiresHelperProcess({ capabilities: { fs: { write: ["${dataDir}"] } } })).toBe(true);
  expect(helperProcessReasons({ capabilities: { mcp: true, fs: { write: ["${dataDir}"] } } })).toContain("MCP 服务器");
});

test("parses a combined trust config", () => {
  const config = parseTrustConfig(
    JSON.stringify({
      roots: [{ keyId: "root-1", publicKey: "pub-1", publisher: "Example" }],
      revocations: { revokedKeys: ["root-2"], revokedPackages: ["b".repeat(64)] },
      audit: { ["a".repeat(64)]: "approved" },
      requireAudit: true,
    }),
  );
  expect(config.roots.length).toBe(1);
  expect(config.revocations.revokedKeys).toEqual(["root-2"]);
  expect(config.requireAudit).toBe(true);
  expect(auditStatusFor(config, "a".repeat(64))).toBe("approved");
  expect(auditStatusFor(config, "c".repeat(64))).toBe("unreviewed");
  expect(parseTrustConfig("bad")).toEqual({ roots: [], revocations: { revokedKeys: [], revokedPackages: [] }, audit: {}, requireAudit: false });
});
