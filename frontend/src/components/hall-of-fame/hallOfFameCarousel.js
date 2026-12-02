// Satu sumber hitungan carousel Hall of Fame: desktop 3, tablet 2, mobile 1.
// Dipakai oleh section publik dan diuji terpisah tanpa DOM.
export const getHallOfFamePerPage = (width) => {
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
};

export const getHallOfFameSlideCount = (itemCount, perPage) => Math.max(1, Math.ceil(itemCount / perPage));

// Slide selalu dijepit ke rentang valid supaya perubahan viewport atau data
// tidak memunculkan kartu kosong, duplikat, atau posisi di luar daftar.
export const getVisibleHallOfFame = (items, perPage, slide) => {
  const slideCount = getHallOfFameSlideCount(items.length, perPage);
  const currentSlide = Math.min(Math.max(slide, 0), slideCount - 1);
  const start = currentSlide * perPage;
  return { slideCount, currentSlide, shown: items.slice(start, start + perPage) };
};