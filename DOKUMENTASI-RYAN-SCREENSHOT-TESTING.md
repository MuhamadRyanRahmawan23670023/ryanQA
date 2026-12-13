# Dokumentasi Screenshot & Pekerjaan Testing — Ryan

## Identitas pekerjaan

- **Tester:** Ryan Rmwn — manual testing
- **Project Jira:** testinggrnstore (**KAN**) di `grnstoreofficial.atlassian.net`
- **Target aplikasi:** https://grnstore.my.id/
- **Tanggal run:** 14 Desember 2026 (WIB)
- **Browser/viewport:** Chromium desktop, 1440×900
- **Bukti screenshot:** `evidence/` — **45 file PNG**
- **File hasil generate:** `evidence/downloads/` — **18 file `.hc`**
- **Log hasil:** `execution-log.csv` — **49 checkpoint**

> Catatan metode: screenshot diambil dari browser run desktop. Sebagian aksi form dijalankan melalui browser scripted (Playwright Chromium) sebagai alat capture, kemudian hasilnya saya verifikasi dari screenshot, isi halaman/DOM, console, network, file yang ter-download, dan hash SHA-256.

## Ringkasan pekerjaan yang sudah saya kerjakan

| Area | Pekerjaan selesai | Hasil |
|---|---|---|
| Koneksi Jira | Login `acli` ke site `grnstoreofficial.atlassian.net` dan membaca board **KAN** | Board terbaca; issue QA KAN-4 s/d KAN-23 terverifikasi |
| Landing page `/` | Screenshot homepage, popup promo, penutupan popup, reload, navigasi publik, URL 404 | **Pass**, kecuali CTA WhatsApp tidak ditemukan dan teks URL popup overflow |
| Daftar harga `/harga/` | Screenshot tab layanan/kategori, daftar produk per kategori, search valid/kosong/parsial/huruf kecil, ganti tab saat search aktif | **Pass** untuk skenario yang dijalankan |
| Generator Config | Screenshot form multi-preset, submit valid, validasi kosong, port invalid, XSS pada nama, Enhanced, V2Ray URI, wildcard IP | **Pass** untuk download & validasi; isi `.hc` tidak terbaca manual karena binary/obfuscated |
| Blog `/blog/` | Screenshot daftar, kategori, dan detail artikel; slug tidak ada | **Pass** |
| Auth `/login/` & `/register/` | Screenshot percobaan headless dan headful/show | **Blocked** Cloudflare HTTP 403 |
| Console/network | Pengecekan error halaman publik dan endpoint download | Halaman publik bersih; GET endpoint download ditolak **405** |
| Dokumentasi Jira | Komentar re-audit dan transisi status | KAN-13, KAN-14, KAN-17 Done; KAN-18 tetap In Review; defect popup dibuat sebagai **KAN-24** |

### Rekap checkpoint

| Status | Jumlah |
|---|---:|
| Pass | 28 |
| Fail | 1 |
| Blocked | 9 |
| Not Executed | 11 |
| **Total** | **49** |

Detail per checkpoint ada di `execution-log.csv`.

---

## Screenshot bukti utama

### 1. Landing page dan popup promo — Pass dengan catatan defect

Popup tampil pada kunjungan pertama. Setelah ditutup dan halaman di-reload pada konteks yang sama, popup tidak muncul lagi. Namun teks URL pada popup terlihat overflow/terpotong.

![Popup promo landing page](evidence/MTC-02_popup_first.png)

Bukti lain:

- `evidence/MTC-01__.png` — homepage termuat, title dan konten utama tampil.
- `evidence/MTC-02_popup_first.png` — popup pertama muncul.
- `evidence/MTC-03_popup_closed.png` — popup setelah ditutup.
- `evidence/MTC-03_popup_after_refresh.png` — popup tidak muncul kembali setelah reload.
- `evidence/MTC-06_home_whatsapp.png` — landing desktop; tidak ditemukan CTA/tautan WhatsApp.
- `evidence/MTC-07__halaman_tidak_ada_404_.png` — halaman 404 custom.

### 2. Daftar harga — Pass

Pada saat pertama dibuka, section default adalah **VPN Premium**. Saya klik tab **PPOB** untuk membuka 12 kategori. Tab PLN kemudian memuat 43 produk.

![Harga awal](evidence/MTC-08b_initial_state.png)

![PPOB termuat](evidence/MTC-09b_ppob_loaded.png)

![Search tidak ditemukan](evidence/MTC-12b_search_none.png)

Bukti lain:

- `evidence/MTC-08_tabs.png` — tampilan awal `/harga/`.
- `evidence/MTC-09c_tab_pln_loaded.png` — tab PLN aktif, 43 produk ditemukan.
- `evidence/MTC-10b_data_category.png` — kategori Data, 2.411 produk.
- `evidence/MTC-11b_search_PLN.png` — search `PLN` menghasilkan 43 produk.
- `evidence/MTC-12b_search_none.png` — search `xyzproduk999` menampilkan pesan kosong.
- `evidence/MTC-13b_search_lower.png` — search `pln` huruf kecil, hasil sama.
- `evidence/MTC-13c_search_partial.png` — search parsial `5.000`, 8 produk.
- `evidence/MTC-14_tab_switch_with_search.png` — ganti tab me-reset search.

Catatan: screenshot awal `MTC-09_tab_pln.png`, `MTC-11_search_PLN.png`, `MTC-12_search_none.png`, dan `MTC-13_search_lowercase.png` masih menunjukkan spinner “Memuat produk...”. Versi final yang menjadi bukti utama adalah file berakhiran `b` atau `c`.

### 3. Generator Config HTTP Custom — Pass untuk submit/download dan validasi

Form bersifat dinamis per preset: grup SSH, grup V2Ray, dan wildcard hanya muncul pada preset yang sesuai.

![Form generator](evidence/MTC-17_form_fields.png)

![Generator berhasil](evidence/MTC-18c_success_page.png)

![Port 99999 ditolak](evidence/MTC-21_port_99999.png)

![Wildcard format salah ditolak server](evidence/MTC-wildcard_invalid_domain_pattern.png)

Bukti lain:

- `evidence/MTC-20b_empty_all.png` — form kosong ditolak validasi.
- `evidence/MTC-20c_only_preset_empty.png` — preset tetap memiliki nilai default select.
- `evidence/MTC-22_port_0.png` — port 0 ditolak.
- `evidence/MTC-22_port_65536.png` — port 65536 ditolak.
- `evidence/MTC-24b_xss.png` — nama berisi pola script tidak memicu dialog dan hasil tetap dapat diunduh dengan nama tersanitasi.
- `evidence/MTC-26_enhanced.png` — submit dengan Mode Enhanced pada preset yang mendukung.
- `evidence/MTC-28_empty_name.png` — submit tanpa nama menggunakan nama file default dari preset.

### 4. Blog — Pass

![Detail blog](evidence/MTC-30_blog_detail.png)

Bukti lain:

- `evidence/MTC-29__blog_.png` — daftar blog.
- `evidence/MTC-30_blog_detail.png` — detail artikel termuat, 0 broken image pada artikel yang diperiksa.
- `evidence/MTC-31_blog_kategori.png` — kategori Produk Digital.
- `evidence/MTC-07__halaman_tidak_ada_404_.png` — slug tidak ada menghasilkan 404 custom.

### 5. Auth — Blocked Cloudflare

Login dan register tetap menampilkan challenge Cloudflare pada percobaan headless maupun headful/show.

![Login blocked Cloudflare](evidence/MTC-35__login_.png)

Bukti lain:

- `evidence/MTC-35__login_.png` — login headless blocked.
- `evidence/MTC_HEADFUL__login_.png` — login headful tetap blocked.
- `evidence/MTC-42__register_.png` — register headless blocked.
- `evidence/MTC_HEADFUL__register_.png` — register headful tetap blocked.

Karena form tidak tampil, skenario login valid/salah/kosong, register valid/duplikat, dan logout/session berstatus **Blocked**, bukan Pass/Fail.

### 6. Halaman 404 — Pass

![Halaman 404](evidence/MTC-07__halaman_tidak_ada_404_.png)

URL tidak valid dan slug blog tidak ada sama-sama menampilkan halaman custom “404 - Halaman Tidak Ditemukan”.

---

## File `.hc` yang saya hasilkan dan verifikasi hash

Folder `evidence/downloads/` berisi **18 file `.hc`**. Isi file bersifat binary/obfuscated, sehingga tidak saya klaim dapat diverifikasi dari Notepad. Sebagai bukti pengaruh input, saya membandingkan hash SHA-256:

| Skenario | Hasil hash |
|---|---|
| SSH input sama diulang 2× | Identik — `2a3810e1...` |
| Host diubah | Berubah — `7de6f686...` |
| Name diubah | Berubah — `eab78a09...` |
| Preset Edu Enhanced OFF | `52ff7f38...` |
| Preset Edu Enhanced ON | `79ae5e24...` |
| V2Ray URI base | `13ff2948...` |
| V2Ray URI diubah | `ee779b50...` |
| Wildcard kosong | `aa62cbe0...` |
| Wildcard eksplisit IP default `104.18.17.214` | Sama dengan kosong — `aa62cbe0...` |
| Wildcard diganti `1.2.3.4` | Berubah — `845d3da2...` |

File perbandingan utama:

- `evidence/downloads/MY_CONFIG.hc`
- `evidence/downloads/off_MY_CONFIG.hc`
- `evidence/downloads/ssh_off_1_MY_CONFIG.hc`
- `evidence/downloads/ssh_off_2_MY_CONFIG.hc`
- `evidence/downloads/ssh_host_changed_MY_CONFIG.hc`
- `evidence/downloads/ssh_name_changed_OTHER_CONFIG.hc`
- `evidence/downloads/edu_enhanced_off_MY_CONFIG.hc`
- `evidence/downloads/edu_enhanced_on_MY_CONFIG.hc`
- `evidence/downloads/v2ray_base_MY_CONFIG.hc`
- `evidence/downloads/v2ray_uri_changed_MY_CONFIG.hc`
- `evidence/downloads/wildcard_empty_MY_CONFIG.hc`
- `evidence/downloads/wildcard_explicit_default_MY_CONFIG.hc`
- `evidence/downloads/wildcard_changed_ip_MY_CONFIG.hc`
- `evidence/downloads/noname_Axis_Whatsapp_sni_ssh.hc`
- `evidence/downloads/scriptalert1script.hc`

## Temuan dari pekerjaan screenshot/testing ini

1. **Defect Low — popup promo overflow:** teks URL Mediafire terpotong di dalam modal. Sudah dicatat sebagai **KAN-24** di Jira.
2. **Fail/konfirmasi bisnis — CTA WhatsApp tidak ditemukan:** tidak ada tautan `wa.me` atau teks WhatsApp pada landing desktop. Perlu konfirmasi apakah CTA WhatsApp memang disyaratkan.
3. **Observasi harga:** nama “PLN 5.000” muncul beberapa kali dengan harga berbeda tanpa pembeda provider pada tabel.
4. **Koreksi test case KAN-18:** preset select selalu berdefault; pada mode SSH, host/port/username/password menjadi required dinamis. Karena itu asumsi “hanya preset required” perlu direvisi.
5. **Blocked auth:** Cloudflare challenge mencegah eksekusi login/register dari browser run ini.
6. **Blocked baca isi `.hc` manual:** file binary/obfuscated; verifikasi isi dilakukan melalui perubahan hash dan download sukses.

## Update Jira yang sudah dilakukan

- Komentar re-audit ditambahkan pada **KAN-5, KAN-6, KAN-7, KAN-8, KAN-9**.
- **KAN-13** (TC-04 tab kategori) → **Done**
- **KAN-14** (TC-05 search valid) → **Done**
- **KAN-17** (TC-08 submit valid; download) → **Done**
- **KAN-18** (TC-09 field wajib kosong) → tetap **In Review**, menunggu revisi test case.
- Defect popup dibuat sebagai **KAN-24** bertipe Task karena project tidak menyediakan tipe Bug. Label: `bug, landing-page, manual-testing, popup`.

## Yang belum saya kerjakan / masih perlu manual

- Auth MTC-35 s/d MTC-42 di browser manual asli sampai Cloudflare lolos.
- Mobile/responsif MTC-05/MTC-43.
- Cross-browser Firefox/Edge MTC-44.
- Keyboard-only MTC-45 dan aksesibilitas formal MTC-46.
- Timing formal MTC-47.
- Search spasi/1 karakter MTC-15.
- Batas port valid 1 dan 65535 MTC-23.
- Karakter spesial/emoji/teks panjang MTC-25.
- Pemeriksaan menyeluruh semua link internal blog MTC-33 dan tombol Back MTC-34.
- Import file `.hc` ke aplikasi HTTP Custom untuk membuktikan config benar-benar connect.

## Inventaris semua screenshot

### Landing & umum

- `MTC-01__.png`
- `MTC-02_popup_first.png`
- `MTC-03_popup_closed.png`
- `MTC-03_popup_after_refresh.png`
- `MTC-06_home_whatsapp.png`
- `MTC-07__halaman_tidak_ada_404_.png`

### Harga

- `MTC-08__harga_.png`
- `MTC-08_tabs.png`
- `MTC-08b_initial_state.png`
- `MTC-09_tab_pln.png` — versi awal, masih spinner
- `MTC-09_after_wait_15s.png` — versi awal, masih spinner
- `MTC-09b_ppob_loaded.png`
- `MTC-09c_tab_pln_loaded.png`
- `MTC-10b_data_category.png`
- `MTC-11_search_PLN.png` — versi awal, masih spinner
- `MTC-11b_search_PLN.png`
- `MTC-12_search_none.png` — versi awal, masih spinner
- `MTC-12b_search_none.png`
- `MTC-13_search_lowercase.png` — versi awal, masih spinner
- `MTC-13b_search_lower.png`
- `MTC-13c_search_partial.png`
- `MTC-14_tab_switch_with_search.png`

### Generator Config

- `MTC-17__generator_config_http_custom_.png`
- `MTC-17_form_fields.png`
- `MTC-18_valid_submit.png`
- `MTC-18b_valid_download.png`
- `MTC-18c_success_page.png`
- `MTC-20_empty_preset.png`
- `MTC-20b_empty_all.png`
- `MTC-20c_only_preset_empty.png`
- `MTC-21_port_99999.png`
- `MTC-22_port_0.png`
- `MTC-22_port_65536.png`
- `MTC-24_xss_name.png`
- `MTC-24b_xss.png`
- `MTC-26_enhanced.png`
- `MTC-28_empty_name.png`
- `MTC-wildcard_invalid_domain_pattern.png`

### Blog

- `MTC-29__blog_.png`
- `MTC-30_blog_detail.png`
- `MTC-31_blog_kategori.png`

### Auth / Cloudflare

- `MTC-35__login_.png`
- `MTC_HEADFUL__login_.png`
- `MTC-42__register_.png`
- `MTC_HEADFUL__register_.png`

## Deliverables terkait

- `DOKUMENTASI-RYAN-SCREENSHOT-TESTING.md` — dokumen ini.
- `LAPORAN-MANUAL-TESTING.md` — laporan ringkas hasil testing.
- `execution-log.csv` — log 49 checkpoint beserta status dan evidence.
- `evidence/` — 45 screenshot.
- `evidence/downloads/` — 18 file `.hc` hasil generate.
- `results*.json`, `run.js`, `pass*.js` — data mentah dan script pendukung capture/run.
