import { mkdir, writeFile } from 'node:fs/promises';
// Original deterministic noise/oscillator transients. No recordings or third-party samples.
const rate = 22050;
await mkdir('web/public/audio', { recursive: true });
for (const [index, profile] of ['single','trail','sport'].entries()) {
  const length = Math.floor(rate * (0.21 + index * 0.035));
  const pcm = Buffer.alloc(length * 2); let seed = 1701 + index; let low = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0xffffffff * 2 - 1;
    low += (noise - low) * (0.14 + index * 0.1);
    const body = Math.sin(2 * Math.PI * (100 + index * 45) * t * Math.exp(-t * 1.5));
    const env = Math.min(t * 500, 1) * Math.exp(-t * (22 - index * 3));
    const crack = noise * Math.exp(-t * 160) * 0.25;
    const value = Math.tanh((low * 1.1 + body * 0.32) * env + crack) * 0.8;
    pcm.writeInt16LE(Math.round(value * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  await writeFile(`web/public/audio/${profile}.wav`, Buffer.concat([header, pcm]));
}
console.log('Três perfis WAV originais gerados.');
