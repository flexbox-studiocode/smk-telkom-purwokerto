-- Project Showcase: standarisasi pilihan program keahlian menjadi
-- RPL, PG, TKJT, TJAT. Data lama yang masih memakai label `TKJ` (nama program
-- sebelum diubah) dimigrasikan secara terkontrol ke `TKJT`.
--
-- Migrasi ini hanya menyentuh nilai persis `TKJ` (case-insensitive) yang sudah
-- dikenal sebagai nama lama program tersebut. Nilai lain (mis. `Umum`, teks
-- bebas anggota lama) dibiarkan apa adanya sehingga tidak ada data yang hilang.

UPDATE `student_projects`
SET `program_keahlian` = 'TKJT'
WHERE UPPER(TRIM(`program_keahlian`)) = 'TKJ';

UPDATE `student_project_members`
SET `program_keahlian` = 'TKJT'
WHERE UPPER(TRIM(`program_keahlian`)) = 'TKJ';
