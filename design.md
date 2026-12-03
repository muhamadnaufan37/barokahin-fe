# Barokahinn Storefront — Design Direction (`DESIGN.md`)

Arah desain ini menjadi acuan resmi antarmuka **Barokahinn Storefront** (Publik & Pembeli), selaras dengan dokumen desain FigCraft di [design/barokahinn-storefront.figcraft](./design/barokahinn-storefront.figcraft).

## 1. Identitas & Karakter
- **Tema**: Storefront barang kurasi dan penggalangan dana kegiatan sosial khas Jawa Barat yang hangat, jujur, dan transparan.
- **Tipografi**: `Plus Jakarta Sans` (display & body) dengan angka `tabular-nums` untuk seluruh nominal Rupiah.

## 2. Palet Warna Jawa Barat
| Token | Hex | Peran |
|---|---|---|
| `--nila` | `#24348F` | Warna utama brand, header hero, aksi konfirmasi utama non-bayar |
| `--kunyit` | `#F5B31A` | CTA transaksi & pembayaran utama (`.btn-cta`), status `menunggu_bayar` |
| `--teh` | `#1B7F46` | Status sukses, terverifikasi, `selesai`, dan Kuitansi Kebaikan |
| `--langit` | `#1668B0` | Status `dibayar` dan informasi sekunder |
| `--telang` | `#6B3FA0` | Status `disiapkan` dan `siap_diambil` (`pickup_code`) |
| `--bata` | `#C8431F` | Status `dibatalkan` dan `komplain` |
| `--bahaya` | `#BF3328` | Error validasi, `kedaluwarsa`, dan aksi destruktif |
| `--kertas` | `#F4F6FB` | Latar halaman netral |
| `--putih` | `#FFFFFF` | Permukaan kartu utama |
| `--tinta` | `#171B3D` | Teks utama |
| `--muted` | `#566083` | Teks sekunder dan label pendukung |

## 3. Hierarki Tombol
1. **CTA Transaksi / Bayar / Checkout**: `.btn-cta` (Kunyit `#F5B31A`, teks Tinta `#171B3D`, min-height `48px`, bentuk pill).
2. **Aksi Utama Non-Pembayaran**: `<Button>` Nila (`#24348F`, teks putih, min-height `42px`).
3. **Aksi Sekunder / Pemeriksaan / Navigasi**: `<Button outlined>` atau `.secondary-action` (latar putih, border `--garis-kuat`, teks Nila).
4. **Aksi Peringatan**: `<Button severity="warning" outlined>` (Kunyit tua).
5. **Aksi Destruktif**: `<Button severity="danger" text | outlined>` (Bahaya `#BF3328`).

## 4. Ritme Layout & Aksesibilitas
- **Desktop**: Navbar pill melayang (`max-w-[1240px]`), grid produk 4 kolom, halaman akun dan checkout 2 kolom (`12-col grid`).
- **Mobile**: Target sentuh minimal `44px` pada seluruh tombol, tab filter, dan navigasi bawah (`BottomTabs`).
- **Aksesibilitas**: Fokus `:focus-visible` `3px solid var(--nila)`, `cursor: pointer` pada elemen interaktif aktif, `width`/`height` eksplisit pada seluruh `<img>`, serta `prefers-reduced-motion` untuk menghentikan transisi non-esensial.
