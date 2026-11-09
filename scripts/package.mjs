import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const sources = ['fxmanifest.lua','README.md','LICENSE_AUDIO.md','server/INTEGRATION.md','dist','config','locales','database','docs','web/dist'];
const entries = [];
async function collect(path) {
  const info = await stat(path);
  if (info.isDirectory()) { for (const name of await readdir(path)) await collect(join(path, name)); }
  else entries.push({ name: `athlon_ecu/${path.replaceAll('\\','/')}`, data: await readFile(path) });
}
for (const path of sources) await collect(path);
entries.push({name:'athlon_ecu/data/.gitkeep',data:Buffer.from('')});
const table = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(data) { let value = 0xffffffff; for (const byte of data) value = table[(value ^ byte) & 255] ^ (value >>> 8); return (value ^ 0xffffffff) >>> 0; }
const locals = [], central = []; let offset = 0;
for (const entry of entries) {
  const name = Buffer.from(entry.name); const data = deflateRawSync(entry.data); const crc = crc32(entry.data);
  const date = ((2026 - 1980) << 9) | (11 << 5) | 9;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50,0); local.writeUInt16LE(20,4); local.writeUInt16LE(0x800,6); local.writeUInt16LE(8,8); local.writeUInt16LE(date,12); local.writeUInt32LE(crc,14); local.writeUInt32LE(data.length,18); local.writeUInt32LE(entry.data.length,22); local.writeUInt16LE(name.length,26);
  const record = Buffer.alloc(46); record.writeUInt32LE(0x02014b50,0); record.writeUInt16LE(20,4); record.writeUInt16LE(20,6); record.writeUInt16LE(0x800,8); record.writeUInt16LE(8,10); record.writeUInt16LE(date,14); record.writeUInt32LE(crc,16); record.writeUInt32LE(data.length,20); record.writeUInt32LE(entry.data.length,24); record.writeUInt16LE(name.length,28); record.writeUInt32LE(offset,42);
  locals.push(local,name,data); central.push(record,name); offset += local.length + name.length + data.length;
}
const directory = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50,0); end.writeUInt16LE(entries.length,8); end.writeUInt16LE(entries.length,10); end.writeUInt32LE(directory.length,12); end.writeUInt32LE(offset,16);
await mkdir('release',{recursive:true}); await writeFile('release/athlon_ecu.zip',Buffer.concat([...locals,directory,end]));
console.log(`release/athlon_ecu.zip — ${entries.length} arquivos, resource athlon_ecu.`);
