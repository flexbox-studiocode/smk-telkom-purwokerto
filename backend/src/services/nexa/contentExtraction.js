import path from 'node:path';
import { createRequire } from 'node:module';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';

// pdf-parse main entry runs demo code when loaded outside a test runner; load the library directly.
const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

export const KNOWLEDGE_EXTENSIONS = new Set(['.pdf', '.md', '.txt', '.doc', '.docx']);
export const KNOWLEDGE_MAX_BYTES = 20 * 1024 * 1024;

function extension(name) { return path.extname(String(name || '')).toLowerCase(); }
function isPdf(buffer) { return buffer.subarray(0, 5).toString('ascii') === '%PDF-'; }
function isZip(buffer) { return buffer[0] === 0x50 && buffer[1] === 0x4b; }
function isOle(buffer) { return buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])); }
// Inspect ZIP central-directory metadata before mammoth inflates DOCX. Prevent
// archive bombs without executing macros or invoking office software.
function assertSafeZip(buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0 || eocd + 22 > buffer.length) throw new Error('Struktur DOCX tidak valid.');
  const count = buffer.readUInt16LE(eocd + 10);
  const directorySize = buffer.readUInt32LE(eocd + 12);
  if (count > 2000 || directorySize > 4 * 1024 * 1024) throw new Error('DOCX melebihi batas arsip aman.');
  const directoryOffset = buffer.readUInt32LE(eocd + 16);
  let cursor = directoryOffset; let uncompressed = 0;
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Struktur DOCX tidak valid.');
    const compressed = buffer.readUInt32LE(cursor + 20);
    const size = buffer.readUInt32LE(cursor + 24);
    uncompressed += size;
    if (size > 50 * 1024 * 1024 || (compressed && size / compressed > 100)) throw new Error('DOCX melebihi batas kompresi aman.');
    cursor += 46 + buffer.readUInt16LE(cursor + 28) + buffer.readUInt16LE(cursor + 30) + buffer.readUInt16LE(cursor + 32);
  }
  if (uncompressed > 100 * 1024 * 1024) throw new Error('DOCX melebihi batas hasil ekstraksi aman.');
}
function normalize(text) { return String(text || '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }

export async function extractKnowledgeText({ fileName, buffer }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new Error('File kosong.');
  if (buffer.length > KNOWLEDGE_MAX_BYTES) throw new Error('Ukuran file melebihi batas 20 MB.');
  const ext = extension(fileName);
  if (!KNOWLEDGE_EXTENSIONS.has(ext)) throw new Error('Format file tidak didukung.');
  if (ext === '.pdf') {
    if (!isPdf(buffer)) throw new Error('Signature PDF tidak valid.');
    const result = await pdfParse(buffer, { max: 1000 });
    const text = normalize(result.text);
    if (!text) throw new Error('PDF tidak memiliki layer teks; OCR diperlukan.');
    return { text, pageCount: result.numpages || null, wordCount: text.split(/\s+/).length };
  }
  if (ext === '.docx') {
    if (!isZip(buffer)) throw new Error('Signature DOCX tidak valid.');
    assertSafeZip(buffer);
    const result = await mammoth.extractRawText({ buffer });
    const text = normalize(result.value);
    if (!text) throw new Error('DOCX tidak berisi teks.');
    return { text, pageCount: null, wordCount: text.split(/\s+/).length, warnings: result.messages?.length || 0 };
  }
  if (ext === '.doc') {
    if (!isOle(buffer)) throw new Error('Signature DOC tidak valid.');
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    const text = normalize(doc.getBody());
    if (!text) throw new Error('DOC tidak berisi teks.');
    return { text, pageCount: null, wordCount: text.split(/\s+/).length };
  }
  const text = normalize(buffer.toString('utf8'));
  if (!text) throw new Error('Dokumen tidak berisi teks.');
  return { text, pageCount: null, wordCount: text.split(/\s+/).length };
}
