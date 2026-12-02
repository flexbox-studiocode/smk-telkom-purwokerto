-- Nomor urutan Hall of Fame harus unik. Backend sudah menolak duplikat dengan
-- HTTP 409 (ORDER_ALREADY_USED); unique index menjaga invariant di level
-- database agar tidak bisa dilanggar oleh penulisan di luar API.
--
-- Aman dijalankan setelah audit data existing: tidak ada duplikat sehingga
-- tidak ada baris yang perlu dihapus atau diubah (tidak ada auto-delete).
CREATE UNIQUE INDEX `hall_of_fame_urutan_key` ON `hall_of_fame`(`urutan`);