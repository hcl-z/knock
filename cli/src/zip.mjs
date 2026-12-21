import { createHash } from 'node:crypto'

function crc32(bytes) {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index]
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

export function createZip(files) {
  const encoder = new TextEncoder()
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const chunks = []
  const entries = []
  let offset = 0
  for (const file of sorted) {
    const bytes = file.bytes instanceof Uint8Array ? file.bytes : encoder.encode(file.bytes)
    const name = encoder.encode(file.path)
    const crc = crc32(bytes)
    const size = bytes.length
    const header = new Uint8Array(30 + name.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 0x0800, true)
    view.setUint32(14, crc, true)
    view.setUint32(18, size, true)
    view.setUint32(22, size, true)
    view.setUint16(26, name.length, true)
    header.set(name, 30)
    chunks.push(header, bytes)
    entries.push({ name, crc, size, offset })
    offset += header.length + size
  }
  const dirStart = offset
  for (const entry of entries) {
    const header = new Uint8Array(46 + entry.name.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 20, true)
    view.setUint16(8, 0x0800, true)
    view.setUint32(16, entry.crc, true)
    view.setUint32(20, entry.size, true)
    view.setUint32(24, entry.size, true)
    view.setUint16(28, entry.name.length, true)
    view.setUint32(42, entry.offset, true)
    header.set(entry.name, 46)
    chunks.push(header)
    offset += header.length
  }
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, offset - dirStart, true)
  ev.setUint32(16, dirStart, true)
  chunks.push(eocd)
  const out = new Uint8Array(offset + eocd.length)
  let position = 0
  for (const chunk of chunks) {
    out.set(chunk, position)
    position += chunk.length
  }
  return out
}

export function hashFiles(files) {
  const hash = createHash('sha256')
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  for (const file of sorted) {
    const bytes = file.bytes instanceof Uint8Array ? file.bytes : new TextEncoder().encode(file.bytes)
    hash.update(file.path)
    hash.update('\0')
    hash.update(bytes)
    hash.update('\0')
  }
  return hash.digest('hex')
}
