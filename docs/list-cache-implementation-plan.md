# Implementation plan cache daftar keluarga dan anggota

Rencana ini mencakup /families dan /members, cache data di Nuxt, serta cache hasil query di Cloudflare Worker. Dokumen ini merupakan rancangan implementasi. Kode aplikasi dan migrasi akan dikerjakan pada tahap berikutnya.

1. **Hasil yang dituju**

   - Navigasi ulang memakai respons yang lebih kecil ketika data belum berubah.
   - Cache hit di Worker melewati query daftar, termasuk penghitungan anggota pada /api/families.
   - Perubahan anggota, keluarga, izin, dan privasi membuat request berikutnya menggunakan versi terbaru setelah transaksi perubahan selesai.
   - Filter pencarian dan akses di browser tetap memakai struktur respons yang sama.
   - Pengecekan sesi dan status akun tetap menggunakan data terbaru.

   Cache mengurangi pembacaan daftar dan ukuran hasil dari Neon. Request validasi serta query autentikasi masih berjalan. Penghematan aktual diukur pada produksi.

2. **Kondisi kode saat ini**

   - Halaman keluarga memakai useLazyFetch dan menampilkan nama, deskripsi, visibilitas, peran, serta jumlah anggota.
   - /api/families menghitung anggota setiap kali daftar dimuat. Hitungan bergantung pada akses dan pengaturan orang yang masih hidup.
   - Halaman anggota memakai useLazyFetch. Endpoint mengambil anggota dari seluruh keluarga yang dapat diakses pengguna.
   - /api/members memuat foto dan biodata, serta memfilter informasi lahir/wafat dan kontak sesuai aturan akses yang ada.
   - requireCurrentUser() membaca akun terbaru dari tabel user setelah memeriksa sesi.
   - families.treeVersion sudah dipakai tautan berbagi. Versi ini belum mencakup seluruh profil keluarga, akses kolaborasi, dan kontak yang memengaruhi kedua daftar.

3. **Sumber invalidasi di Neon**

   Tambahkan kolom directory_version bertipe bigint dengan nilai awal 0 pada tabel user. Gunakan penambahan atomik dan baca nilainya sebagai string agar aman dari batas presisi JavaScript.

   Satu versi dipakai untuk kedua daftar pada implementasi awal. Query akun dalam requireCurrentUser() sudah mengambil data akun sehingga versi dapat diperoleh melalui pembacaan yang sama. Versi tetap menjadi informasi internal server.

   Tambahkan trigger database untuk memperbarui versi pengguna terdampak. Perubahan data dan kenaikan versi berada dalam transaksi yang sama, termasuk perubahan melalui Neon SQL Editor.

   | Perubahan | Pengguna yang versinya diperbarui |
   | --- | --- |
   | Keluarga dibuat, dihapus, dipulihkan, atau profilnya berubah | Pemilik dan kolaborator keluarga |
   | Kepemilikan keluarga berpindah | Pemilik lama, pemilik baru, dan kolaborator |
   | Anggota ditambah, dihapus, dipulihkan, dipindahkan keluarga, atau biodata dalam daftar berubah | Pemilik dan kolaborator keluarga lama dan baru |
   | Privasi orang hidup, lahir, wafat, atau kontak berubah | Pemilik dan kolaborator keluarga |
   | Akses kolaborator ditambah, diubah, atau dicabut | Pengguna lama dan baru pada baris akses yang berubah |
   | Undangan diterima | Penerima melalui perubahan family_user_roles |

   Perubahan posisi canvas dan preferensi node tidak menaikkan versi daftar. Pembaruan tree_version dari trigger pohon juga dikecualikan. Uji bahwa trigger tidak saling memicu pembaruan berulang.

   Setiap perubahan dapat memperbarui beberapa baris pengguna pada keluarga dengan banyak kolaborator. Ukur tambahan biaya tulis ini terhadap penghematan pembacaan sebelum memperluas penerapan.

   Trigger harus membandingkan nilai relevan pada OLD dan NEW, memperhitungkan kepemilikan serta akses sebelum dan sesudah perubahan, dan menghindari pembaruan akun berulang dalam satu pernyataan sebisa mungkin. Gunakan urutan penguncian akun yang konsisten. Uji perubahan massal dan tulis bersamaan untuk mengukur overhead serta potensi deadlock.

   Buat migrasi Drizzle dengan nomor berikutnya yang tersedia saat implementasi, snapshot, dan skrip SQL Neon yang juga mencatat riwayat migrasi. Data pengguna yang sudah ada memakai versi awal.

4. **Cache di Cloudflare Worker**

   Tambahkan helper server/utils/listCache.ts. Kedua endpoint menggunakannya setelah requireCurrentUser() berhasil.

   Kunci internal mencakup versi format respons, resource, hash identitas pengguna, versi daftar, dan parameter query yang sudah divalidasi. Contoh bentuk kunci adalah /__cache/lists/v1/members/<userHash>/<directoryVersion>. Pagination atau filter server yang ditambahkan kemudian juga masuk ke kunci.

   Alur request diterapkan secara berurutan.

   - Validasi sesi, akun aktif, dan versi daftar melalui database terbaru.
   - Bentuk ETag berdasarkan resource, pengguna, versi data, dan versi format.
   - Jika If-None-Match cocok, kirim 304 tanpa query daftar.
   - Jika ETag berbeda atau belum tersedia, cari hasil pada Worker Cache API.
   - Pada hit, kirim hasil untuk pengguna dan versi tersebut.
   - Pada miss, ambil versi serta daftar dalam transaksi baca REPEATABLE READ agar respons dan versi berasal dari snapshot yang sama. Gunakan versi dari transaksi untuk ETag dan kunci penyimpanan.
   - Simpan salinan JSON yang berhasil melalui waitUntil, lalu kirim hasil kepada pengguna.

   Jalur miss memeriksa kembali status akun dalam snapshot transaksi. Query daftar tetap menerapkan kepemilikan, peran, penghapusan lunak, dan privasi yang ada.

   TTL awal cache internal adalah 30 detik untuk keluarga dan 20 detik untuk anggota. TTL mengatur masa simpan. Versi dari transaksi yang sudah commit menentukan entri yang boleh dibaca.

   Respons keluar memakai Cache-Control private, no-store. Salinan JSON internal memiliki header penyimpanan tersendiri tanpa cookie. Kunci internal hanya menjadi identitas cache dan tidak memiliki route publik untuk mengambil isinya.

   Error, redirect, dan respons dengan cookie tidak disimpan. Kegagalan cache menyebabkan fallback ke query database. Kegagalan validasi sesi atau database menampilkan error tanpa menggunakan data lama sebagai pengganti.

   Cache API bersifat lokal per pusat data. Kunci berbasis versi membuat request yang membaca versi terbaru melewati entri lama di lokasi mana pun, tanpa bergantung pada penghapusan cache lokal.

5. **Cache Nuxt dan validasi ulang**

   Tambahkan app/composables/useDirectoryList.ts dengan mekanisme data Nuxt dan kunci eksplisit per resource, pengguna, serta generasi sesi.

   - Simpan payload terakhir dan ETag dalam memori sesi aplikasi.
   - Gunakan handler lazy dengan $fetch.raw agar 304 ditangani tanpa membaca JSON kosong.
   - Saat kembali ke halaman, kirim ETag terakhir. Respons 304 mengaktifkan kembali payload lama. Respons 200 mengganti payload dan ETag.
   - Tampilkan skeleton sampai validasi selesai agar data yang sudah terkena pencabutan akses atau perubahan privasi tidak ditampilkan selama validasi ulang.
   - Deduplikasi request ke resource yang sama dari beberapa komponen.
   - Tombol coba lagi memaksa validasi server.
   - Jika validasi gagal, sembunyikan daftar dan tampilkan tombol coba lagi.

   TTL client tidak dipakai untuk melewati validasi server pada navigasi ulang. Payload dipertahankan agar server cukup mengirim 304 ketika versi masih sama.

   Setelah mutasi berhasil, tandai kedua cache tidak berlaku dan validasi ulang daftar yang sedang tampil. Integrasikan pada form keluarga, edit profil inline, biodata anggota, privasi, kolaborasi, dan penerimaan undangan.

   Pada logout, pergantian akun, atau respons 401/403, bersihkan payload dan ETag terkait serta batalkan request yang berjalan. Generasi sesi mencegah respons akun lama mengisi cache akun baru. Daftar tidak dipersistenkan ke localStorage.

   Saat tab kembali aktif, validasi ulang daftar yang tampil. BroadcastChannel dapat menyinkronkan invalidasi antartab bila tersedia, dengan pemeriksaan saat tab aktif sebagai fallback. Perubahan pengguna lain terdeteksi pada validasi berikutnya. Data yang sudah pernah diterima perangkat tidak dapat ditarik kembali secara retroaktif.

6. **Perubahan file dan urutan pengerjaan**

   | Tahap | Perubahan utama |
   | --- | --- |
   | Baseline | Ukur durasi, ukuran respons, dan jumlah query kedua endpoint untuk owner/editor/viewer |
   | Versi database | schema.ts, migrasi berikutnya, snapshot, skrip SQL Neon |
   | Cache server | listCache.ts, kedua endpoint daftar, versi dari pembacaan akun |
   | Cache client | useDirectoryList.ts, halaman keluarga dan anggota |
   | Invalidasi client | Form keluarga, biodata, privasi, kolaborasi, undangan, login, dan logout |
   | Verifikasi | Akses, cache, kegagalan, transaksi, dan performa |
   | Rilis | Migrasi Neon dahulu, deploy Worker, lalu pengukuran produksi |

   Tambahkan konfigurasi runtime untuk mengaktifkan atau melewati cache server. Saat dinonaktifkan, endpoint menjalankan query daftar. Cache dapat dinonaktifkan tanpa menghapus kolom atau trigger pada produksi.

7. **Verifikasi dan kriteria penerimaan**

   - Owner, editor, viewer, akun lain, dan pengguna tanpa sesi mendapat hasil sesuai akses.
   - Daftar kosong tetap menghasilkan respons sukses yang dapat di-cache.
   - Request dengan ETag yang sama menghasilkan 304 tanpa query daftar.
   - Request tanpa ETag pada cache hangat menggunakan Worker cache tanpa query daftar.
   - Perubahan profil, hitungan anggota, foto, biodata, privasi, dan peran membuat entri lama tidak berlaku setelah commit.
   - Pencabutan akses dan penyembunyian anggota diuji menggunakan dua cache lokasi yang berbeda.
   - Transaksi rollback menjaga versi dan data tetap konsisten.
   - Pembacaan saat mutasi bersamaan tidak menyimpan respons dengan versi dari snapshot berbeda.
   - Perpindahan posisi node tidak menaikkan versi daftar.
   - Logout, pergantian akun, request lambat, 304, error database, dan cache yang tidak tersedia ditangani tanpa kebocoran antarakun.
   - Type check, pengujian regresi, build Cloudflare, dan uji browser lokal lulus.

   Tambahkan X-List-Cache dengan nilai HIT, MISS, REVALIDATED, atau BYPASS. Server-Timing membedakan autentikasi, lookup cache, dan query daftar. Catatan operasional tidak menyimpan token, biodata, atau cookie.

   Bandingkan network transfer Neon, waktu respons, hit ratio, dan biaya tulis akibat trigger sebelum dan setelah rilis. Target fungsionalnya adalah menghilangkan query daftar pada hit dan 304. Persentase penghematan ditentukan setelah pengukuran.

8. **Penyesuaian lanjutan yang layak dievaluasi**

   - Pagination server pada /members bila ukuran daftar mulai mendominasi payload. Pencarian dan pengurutan lintas halaman harus ikut ditangani.
   - Memoisasi pemeriksaan pengguna dalam satu request server setelah memastikan seluruh pemanggil memakai konteks sesi yang sama.
   - Evaluasi query memberCount pada /families dengan data representatif. Pilih agregasi atau indeks tambahan berdasarkan EXPLAIN, terutama untuk cold cache.
   - Cache statistik dashboard dengan cakupan pengguna dan invalidasi yang juga mencakup undangan serta media.
   - Cache pohon berdasarkan treeVersion, akses, dan preferensi pengguna.
   - Cache media R2 setelah cakupan akses foto ditetapkan. Bukti donasi tetap memerlukan pemeriksaan izin.
   - Hyperdrive untuk pooling dievaluasi terpisah dari query cache autentikasi dan izin.

Referensi teknis pada rancangan ini adalah [cache data Nuxt](https://nuxt.com/docs/4.x/api/composables/use-nuxt-data), [Worker Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/), dan [isolasi transaksi PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html).
