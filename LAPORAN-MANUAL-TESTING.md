# Laporan Manual Testing GRNStore + Screenshot

- **Target:** https://grnstore.my.id/
- **Project Jira:** testinggrnstore (KAN), site grnstoreofficial.atlassian.net
- **Tanggal run:** 14 Des 2026 (WIB)
- **Browser run:** Chromium via Playwright, viewport desktop 1440x900
- **Bukti:** folder `evidence/` (screenshot) dan `evidence/downloads/` (file .hc hasil generate)
- **Log lengkap:** `execution-log.csv`

> Catatan metode: eksekusi dibantu browser scripted (Playwright Chromium) untuk membuka situs asli, mengambil screenshot, membaca console/network/DOM, men-submit form, dan membandingkan hash file `.hc`. Penilaian visual final seperti kenyamanan popup dan keterbacaan UI tetap perlu dikonfirmasi tester manual.

## Ringkasan hasil

| Status | Jumlah |
|---|---:|
| Pass | 28 |
| Fail | 1 |
| Blocked | 9 |
| Not Executed | 11 |
| **Total checkpoint** | **49** |

- Dicoba (Pass+Fail+Blocked): 38/49
- Sisa yang belum dijalankan terutama mobile, cross-browser, keyboard, aksesibilitas, timing formal, dan beberapa skenario lanjutan.

## Hasil utama

### Pass

- **Landing:** homepage HTTP 200, popup promo muncul pertama kali lalu tidak muncul lagi setelah ditutup dan reload pada konteks yang sama, halaman 404 custom bekerja.
- **Harga:** 12 tab PPOB persis sesuai daftar Jira. Klik PPOB lalu PLN memuat 43 produk. Search valid, huruf kecil, dan parsial bekerja. Search tidak ditemukan menampilkan pesan kosong yang jelas. Ganti tab me-reset search.
- **Generator:** submit SSH valid mengunduh `MY_CONFIG.hc` dan halaman sukses tampil. Port 99999, 0, dan 65536 ditolak. Input `<script>` pada name tidak memicu alert. GET langsung ke endpoint download ditolak HTTP 405.
- **Blog:** daftar, detail artikel, dan kategori produk digital terbuka; slug tidak ada mengembalikan 404 custom.
- **Console:** halaman publik utama tidak menunjukkan console error berarti.

### Fail

- **MTC-06 — CTA WhatsApp tidak terdeteksi di landing desktop.** Tidak ditemukan tautan `wa.me` atau teks WhatsApp pada DOM. Jadikan bug hanya bila bisnis memang mewajibkan CTA WhatsApp di landing.

### Blocked

- **Auth /login/ dan /register/:** tetap kena Cloudflare challenge HTTP 403 pada mode headless maupun headful Chromium. Semua skenario auth MTC-35 s/d MTC-42 berstatus Blocked. Perlu dicoba dari browser manual user untuk membuktikan apakah challenge lolos.
- **MTC-19 — isi file .hc tidak bisa diverifikasi manual via Notepad** karena file bersifat binary/obfuscated (printable ratio 0). Sebagai gantinya pengaruh input dibuktikan dengan hash SHA-256.

## Bukti pengaruh input terhadap file .hc

Input yang sama menghasilkan file yang sama persis (deterministik), sedangkan perubahan input mengubah hash:

| Skenario | Hasil |
|---|---|
| SSH off diulang 2x | Hash sama: `2a3810e1...` |
| SSH host diubah | Hash berubah: `7de6f686...` |
| SSH name diubah | Hash berubah: `eab78a09...` |
| Preset Edu Enhanced: OFF vs ON | Berbeda: `52ff7f38...` vs `79ae5e24...` |
| V2Ray URI diubah | Berbeda: `13ff2948...` menjadi `ee779b50...` |
| Wildcard kosong vs IP default eksplisit `104.18.17.214` | Sama: `aa62cbe0...` |
| Wildcard diganti `1.2.3.4` | Berubah: `845d3da2...` |

## Koreksi penting terhadap asumsi Jira

1. **TC-09 (KAN-18) perlu diperbarui.** Asumsi lama "hanya preset yang required" tidak tepat. Preset adalah `<select>` yang selalu memiliki nilai default, sedangkan pada mode SSH field host/port/username/password ikut menjadi required secara dinamis.
2. **TC-04 (KAN-13) perlu konteks tambahan.** Halaman `/harga/` punya tab layanan VPN/PPOB/Kuota Akrab; 12 tab kategori berada di dalam PPOB dan section VPN adalah default saat halaman pertama dibuka.
3. **TC-08 (KAN-17) hanya membuktikan download.** Isi `.hc` tidak dapat dibaca manual karena binary/obfuscated; verifikasi isi hanya bisa lewat perbandingan hash atau impor ke HTTP Custom.

## Draft temuan untuk Jira

### D-01 — Low — Teks URL pada popup promo terpotong/overflow

- **Environment:** Chromium desktop, https://grnstore.my.id/
- **Steps:** Buka homepage pertama kali sampai popup promo muncul.
- **Actual:** URL Mediafire pada teks popup terpotong di sisi kiri/kanan modal sehingga sulit dibaca penuh.
- **Expected:** Teks membungkus (wrap) di dalam modal atau ditampilkan sebagai tombol/link yang jelas.
- **Evidence:** `evidence/MTC-02_popup_first.png`

### D-02 — Low — CTA WhatsApp tidak ditemukan di landing desktop

- **Environment:** Chromium desktop, https://grnstore.my.id/
- **Actual:** Tidak ada tautan `wa.me`/WhatsApp pada landing.
- **Expected:** Bila CTA WhatsApp disyaratkan, tersedia dan membuka `wa.me` tujuan yang benar.
- **Evidence:** `evidence/MTC-06_home_whatsapp.png`

### D-03 — Observation — Nama produk duplikat dengan harga berbeda pada kategori PLN

- Tabel PLN menampilkan beberapa baris "PLN 5.000" dengan harga berbeda tanpa kolom provider/pembeda.
- Perlu konfirmasi PO apakah ini memang varian provider yang disengaja.

### D-04 — Blocker verifikasi — Isi .hc tidak terbaca manual

- File `.hc` binary/obfuscated sehingga tester manual tidak dapat memverifikasi host/port/username/name dari Notepad.
- Bukti pengganti: hash berubah konsisten saat input diubah.

## Screenshot kunci

| Keperluan | File |
|---|---|
| Landing + popup | `evidence/MTC-02_popup_first.png` |
| Harga initial (default VPN) | `evidence/MTC-08b_initial_state.png` |
| Harga PPOB ter-load | `evidence/MTC-09b_ppob_loaded.png` |
| Search PLN | `evidence/MTC-11b_search_PLN.png` |
| Search tidak ditemukan | `evidence/MTC-12b_search_none.png` |
| Generator sukses | `evidence/MTC-18c_success_page.png` |
| Port invalid | `evidence/MTC-21_port_99999.png` |
| Blog detail | `evidence/MTC-30_blog_detail.png` |
| 404 custom | `evidence/MTC-07__halaman_tidak_ada_404_.png` |
| Login Cloudflare blocked | `evidence/MTC-35__login_.png` |
| Register Cloudflare blocked | `evidence/MTC-42__register_.png` |

## Yang masih perlu dikerjakan manual oleh tester

1. **Auth MTC-35 s/d MTC-42** di browser manual asli (Chrome/Firefox user) untuk melewati Cloudflare bila memungkinkan, lalu lengkapi login valid/salah/kosong/register/duplikat/logout.
2. **Mobile/responsive MTC-05/MTC-43** pada 375px dan 768px.
3. **Cross-browser MTC-44**, **keyboard MTC-45**, **aksesibilitas MTC-46**, dan **timing formal MTC-47**.
4. Sisa skenario: spasi/1 karakter (MTC-15), port batas 1/65535 (MTC-23), karakter spesial/emoji/teks panjang (MTC-25), link internal artikel (MTC-33), tombol Back (MTC-34).
5. Impor salah satu file `.hc` ke aplikasi HTTP Custom untuk memastikan config benar-benar connect (ini di luar browser test).

## File hasil di folder ini

- `execution-log.csv` — 49 baris checkpoint dengan status dan evidence.
- `evidence/` — screenshot desktop.
- `evidence/downloads/` — file `.hc` hasil generate untuk bukti hash.
- `results*.json`, `run.js`, `pass*.js` — data mentah dan script run.
