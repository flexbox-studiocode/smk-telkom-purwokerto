// PDF satu halaman berisi satu gambar JPEG. Dipisah dari modul export DOM supaya
// dapat diuji di Node tanpa browser dan tanpa dependency PDF besar.
export const PDF_PAGE_WIDTH = 576; // 7.5 in Ã— 72 pt/in
export const PDF_PAGE_HEIGHT = 720; // 10 in Ã— 72 pt/in

export function base64ToBytes(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function buildJpegPdf(jpegBytes, pixelWidth, pixelHeight) {
  const encoder = new TextEncoder();
  const objects = [];
  const imageHeader = `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`;
  const content = `q\n${PDF_PAGE_WIDTH} 0 0 ${PDF_PAGE_HEIGHT} 0 0 cm\n/Im0 Do\nQ\n`;
  objects.push(
    { text: '<< /Type /Catalog /Pages 2 0 R >>' },
    { text: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>' },
    { text: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>` },
    { text: `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream` },
    { header: imageHeader, bytes: jpegBytes },
  );

  const chunks = [encoder.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets = [0];
  let offset = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const prefix = encoder.encode(`${index + 1} 0 obj\n`);
    chunks.push(prefix);
    offset += prefix.length;
    if (typeof object.text === 'string') {
      const body = encoder.encode(`${object.text}\nendobj\n`);
      chunks.push(body);
      offset += body.length;
    } else {
      const header = encoder.encode(object.header);
      const suffix = encoder.encode('\nendstream\nendobj\n');
      chunks.push(header, object.bytes, suffix);
      offset += header.length + object.bytes.length + suffix.length;
    }
  });
  const xrefOffset = offset;
  const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  offsets.slice(1).forEach((item) => xref.push(`${String(item).padStart(10, '0')} 00000 n \n`));
  const trailer = `${xref.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  chunks.push(encoder.encode(trailer));
  return new Blob(chunks, { type: 'application/pdf' });
}