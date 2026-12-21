import { CAPABILITY_META } from './capabilities'
import type { PluginManifest } from './types'

export type TrustRoot = {
  keyId: string
  publicKey: string
  publisher?: string
  notBefore?: number
  notAfter?: number
  revoked?: boolean
}

export type RevocationList = {
  revokedKeys: string[]
  revokedPackages: string[]
}

export type PackageSignature = {
  keyId: string
  algorithm: string
  value: string
}

export type AuditStatus = 'unreviewed' | 'pending' | 'approved' | 'rejected'

export type TrustSubject = {
  id: string
  version: string
  build: number
  hash: string
  publisher?: string
}

export type TrustErrorCode =
  | 'revoked-key'
  | 'revoked-package'
  | 'untrusted-key'
  | 'untrusted-publisher'
  | 'expired-key'
  | 'invalid-signature'
  | 'audit-required'
  | 'audit-rejected'

export type TrustResult =
  | { ok: true; keyId: string; publisher?: string; audit: AuditStatus }
  | { ok: false; code: TrustErrorCode; error: string }

export type TrustVerifyOptions = {
  roots: TrustRoot[]
  revocations: RevocationList
  signatures: PackageSignature[]
  now?: number
  audit?: AuditStatus
  requireAudit?: boolean
  verify?: (payload: string, signature: PackageSignature, publicKey: string) => Promise<boolean> | boolean
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function parseTrustRoots(raw: string | null): TrustRoot[] {
  const value = parseJson(raw)
  const list = Array.isArray(value) ? value : typeof value === 'object' && value !== null ? (value as Record<string, unknown>).roots : null
  if (!Array.isArray(list)) return []
  const roots: TrustRoot[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as Record<string, unknown>
    if (typeof record.keyId !== 'string' || !record.keyId) continue
    if (typeof record.publicKey !== 'string' || !record.publicKey) continue
    roots.push({
      keyId: record.keyId,
      publicKey: record.publicKey,
      publisher: typeof record.publisher === 'string' ? record.publisher : undefined,
      notBefore: typeof record.notBefore === 'number' ? record.notBefore : undefined,
      notAfter: typeof record.notAfter === 'number' ? record.notAfter : undefined,
      revoked: record.revoked === true,
    })
  }
  return roots
}

export function parseRevocations(raw: string | null): RevocationList {
  const value = parseJson(raw)
  if (typeof value !== 'object' || value === null) return { revokedKeys: [], revokedPackages: [] }
  const record = value as Record<string, unknown>
  return {
    revokedKeys: stringList(record.revokedKeys),
    revokedPackages: stringList(record.revokedPackages).map((item) => item.toLowerCase()),
  }
}

export function parseSignatures(raw: string | null): PackageSignature[] {
  const value = parseJson(raw)
  const list = Array.isArray(value) ? value : typeof value === 'object' && value !== null ? (value as Record<string, unknown>).signatures : null
  if (!Array.isArray(list)) return []
  const signatures: PackageSignature[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as Record<string, unknown>
    if (typeof record.keyId !== 'string' || !record.keyId) continue
    if (typeof record.algorithm !== 'string' || !record.algorithm) continue
    if (typeof record.value !== 'string' || !record.value) continue
    signatures.push({ keyId: record.keyId, algorithm: record.algorithm, value: record.value })
  }
  return signatures
}

export function signaturePayload(subject: TrustSubject): string {
  return `plugin:${subject.id}@${subject.version}+${subject.build}:${subject.hash.toLowerCase()}`
}

type SubtleLike = {
  importKey(...args: unknown[]): Promise<unknown>
  verify(...args: unknown[]): Promise<boolean>
}

async function defaultVerify(payload: string, signature: PackageSignature, publicKey: string): Promise<boolean> {
  try {
    const subtle = (globalThis as { crypto?: { subtle?: SubtleLike } }).crypto?.subtle
    if (!subtle) return false
    const encoder = new TextEncoder()
    const algorithm = signature.algorithm === 'ed25519' ? 'Ed25519' : signature.algorithm
    const key = await subtle.importKey('raw', encoder.encode(publicKey), { name: algorithm }, false, ['verify'])
    const binary = atob(signature.value)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
    return await subtle.verify(algorithm, key, bytes, encoder.encode(payload))
  } catch {
    return false
  }
}

export async function verifyPackageTrust(subject: TrustSubject, options: TrustVerifyOptions): Promise<TrustResult> {
  const audit = options.audit ?? 'unreviewed'
  const hash = subject.hash.toLowerCase()
  if (options.revocations.revokedPackages.includes(hash)) {
    return { ok: false, code: 'revoked-package', error: '该插件包已被撤销' }
  }
  if (audit === 'rejected') return { ok: false, code: 'audit-rejected', error: '插件审核未通过' }
  if (options.requireAudit && audit !== 'approved') return { ok: false, code: 'audit-required', error: '插件尚未通过审核' }
  const now = options.now ?? Date.now()
  const payload = signaturePayload(subject)
  const verify = options.verify ?? defaultVerify
  let untrustedPublisher = false
  let expired = false
  let revokedKey = false
  for (const signature of options.signatures) {
    if (options.revocations.revokedKeys.includes(signature.keyId)) {
      revokedKey = true
      continue
    }
    const root = options.roots.find((item) => item.keyId === signature.keyId)
    if (!root) continue
    if (root.revoked) {
      revokedKey = true
      continue
    }
    if ((root.notBefore !== undefined && now < root.notBefore) || (root.notAfter !== undefined && now > root.notAfter)) {
      expired = true
      continue
    }
    if (root.publisher && subject.publisher && root.publisher !== subject.publisher) {
      untrustedPublisher = true
      continue
    }
    let valid = false
    try {
      valid = await verify(payload, signature, root.publicKey)
    } catch {
      valid = false
    }
    if (valid) return { ok: true, keyId: root.keyId, publisher: root.publisher, audit }
  }
  if (revokedKey) return { ok: false, code: 'revoked-key', error: '签名密钥已被撤销' }
  if (expired) return { ok: false, code: 'expired-key', error: '签名密钥不在有效期内' }
  if (untrustedPublisher) return { ok: false, code: 'untrusted-publisher', error: '发布者与信任根不匹配' }
  const hasRoot = options.signatures.some((signature) => options.roots.some((root) => root.keyId === signature.keyId))
  if (!hasRoot) return { ok: false, code: 'untrusted-key', error: '签名密钥不在信任根中' }
  return { ok: false, code: 'invalid-signature', error: '签名校验失败' }
}

export type TrustConfig = {
  roots: TrustRoot[]
  revocations: RevocationList
  audit: Record<string, AuditStatus>
  requireAudit: boolean
}

export function emptyTrustConfig(): TrustConfig {
  return { roots: [], revocations: { revokedKeys: [], revokedPackages: [] }, audit: {}, requireAudit: false }
}

export function parseTrustConfig(raw: string | null): TrustConfig {
  const value = parseJson(raw)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return emptyTrustConfig()
  const record = value as Record<string, unknown>
  const roots = parseTrustRoots(JSON.stringify(record.roots ?? []))
  const revocations = parseRevocations(JSON.stringify(record.revocations ?? null))
  const audit: Record<string, AuditStatus> = {}
  if (typeof record.audit === 'object' && record.audit !== null && !Array.isArray(record.audit)) {
    for (const [key, status] of Object.entries(record.audit as Record<string, unknown>)) {
      audit[key.toLowerCase()] = parseAuditStatus(typeof status === 'string' ? status : null)
    }
  }
  return { roots, revocations, audit, requireAudit: record.requireAudit === true }
}

export function auditStatusFor(config: TrustConfig, hash: string): AuditStatus {
  return config.audit[hash.toLowerCase()] ?? 'unreviewed'
}

export function parseAuditStatus(raw: string | null): AuditStatus {
  if (raw === 'approved' || raw === 'pending' || raw === 'rejected' || raw === 'unreviewed') return raw
  return 'unreviewed'
}

export function requiresHelperProcess(manifest: Pick<PluginManifest, 'capabilities'>): boolean {
  const capabilities = manifest.capabilities
  for (const key of Object.keys(capabilities) as (keyof typeof capabilities)[]) {
    const value = capabilities[key]
    if (!value) continue
    if (Array.isArray(value) && value.length === 0) continue
    if (CAPABILITY_META[key]?.risk === 'high') return true
  }
  return Boolean(capabilities.fs?.write?.length)
}

export function helperProcessReasons(manifest: Pick<PluginManifest, 'capabilities'>): string[] {
  const reasons: string[] = []
  const capabilities = manifest.capabilities
  for (const key of Object.keys(capabilities) as (keyof typeof capabilities)[]) {
    const value = capabilities[key]
    if (!value) continue
    if (Array.isArray(value) && value.length === 0) continue
    if (CAPABILITY_META[key]?.risk === 'high') reasons.push(CAPABILITY_META[key].label)
  }
  if (capabilities.fs?.write?.length) reasons.push('文件写入')
  return reasons
}
