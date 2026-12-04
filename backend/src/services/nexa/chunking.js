function words(text) { return String(text).trim().split(/\s+/).filter(Boolean); }

export function chunkKnowledgeText(text, { size = 800, overlap = 100 } = {}) {
  const source = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!source) return [];
  const chunkSize = Math.max(100, Math.min(5000, Number(size) || 800));
  const chunkOverlap = Math.max(0, Math.min(chunkSize - 1, Number(overlap) || 100));
  const paragraphs = source.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const result = [];
  let current = [];
  let count = 0;
  const flush = () => {
    if (!current.length) return;
    result.push(current.join('\n\n'));
    const keep = words(current.join(' ')).slice(-chunkOverlap);
    current = keep.length ? [keep.join(' ')] : [];
    count = keep.length;
  };
  for (const paragraph of paragraphs) {
    const paragraphWords = words(paragraph);
    if (count && count + paragraphWords.length > chunkSize) flush();
    if (paragraphWords.length > chunkSize) {
      for (let i = 0; i < paragraphWords.length; i += chunkSize - chunkOverlap) {
        const part = paragraphWords.slice(i, i + chunkSize).join(' ');
        if (part) result.push(part);
      }
      current = []; count = 0;
    } else { current.push(paragraph); count += paragraphWords.length; }
  }
  flush();
  return result.filter((value, index, all) => value && all.indexOf(value) === index).map((content, chunkIndex) => ({ chunkIndex, content, tokenEstimate: words(content).length }));
}
