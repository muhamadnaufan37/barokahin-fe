import React, { useEffect, useState } from "react";
import { Skeleton } from "primereact/skeleton";
import { TrustPaymentBanner } from "../components/TrustPaymentBanner";
import { useStorefront } from "../context/StorefrontContext";
import { publicApi } from "../services/publicApi";
import { PublicStaticPage, StaticPageKey } from "../types";
import { buildWhatsAppLink, formatDateId } from "../utils/format";

interface StaticPageProps {
  pageKey: StaticPageKey;
}

const FALLBACK_CONTENT: Record<StaticPageKey, { judul: string; isi: string }> =
  {
    tentang: {
      judul: "Tentang Barokahinn",
      isi: "Barokahinn mengubah barang layak pakai dari masyarakat menjadi dana kebaikan. Barang dari donatur dikurasi dengan jujur oleh tim admin, dijual melalui storefront resmi ini, dan seluruh hasilnya disalurkan untuk mendanai kegiatan sosial serta keagamaan dengan laporan penggunaan dana yang transparan.",
    },
    "cara-kerja": {
      judul: "Cara Kerja Barokahinn",
      isi: "1. Donatur mengajukan donasi barang melalui menu Donasi Barang cukup dengan 1 sampai 3 foto awal dan titik wilayah penjemputan.\n2. Koordinator wilayah terdekat menjemput barang, melakukan pemeriksaan SOP kurasi per kategori, memotret kondisi serta kekurangan secara jujur, lalu mengajukan review ke Admin.\n3. Setelah disetujui Admin, barang terbit di katalog Storefront dengan identitas donatur terjaga sebagai Sahabat Berbagi.\n4. Pembeli memilih metode kirim kurir atau ambil di titik toko terverifikasi, menyelesaikan checkout, dan membayar resmi melalui Midtrans.\n5. Alokasi dana langsung tercatat otomatis di Kuitansi Kebaikan serta disalurkan ke program Charity dan dana kegiatan wilayah.",
    },
    faq: {
      judul: "Pertanyaan yang Sering Diajukan (FAQ)",
      isi: "Apakah identitas donatur ditampilkan?\nTidak. Secara default donatur ditampilkan sebagai Sahabat Berbagi dan nomor kontak donatur tidak pernah muncul di halaman publik.\n\nBagaimana cara membeli dan membayar barang?\nMasuk ke akun pembeli, tambahkan barang dari satu toko ke keranjang, pilih metode serah (kirim kurir atau ambil di titik ambil), lalu selesaikan pembayaran resmi melalui Midtrans (QRIS, Virtual Account, E-Wallet, atau Snap).\n\nKapan alamat lengkap titik ambil terlihat?\nDemi keamanan koordinator wilayah, area publik hanya menampilkan tingkat kecamatan atau kota. Alamat lengkap dan kode ambil 6 karakter otomatis terbuka di halaman detail pesanan segera setelah pembayaran terverifikasi.\n\nApakah bisa mendonasikan makanan atau minuman?\nPada tahap ini Barokahinn hanya menerima barang layak pakai non-makanan agar standar kebersihan dan penyimpanan tetap terjaga.",
    },
    kebijakan: {
      judul: "Kebijakan & Privasi",
      isi: "Barokahinn menjaga privasi data donatur dan pembeli sesuai prinsip perlindungan data pribadi. Data kontak hanya digunakan oleh admin untuk keperluan koordinasi penerimaan barang dan konfirmasi pesanan, serta tidak pernah dipublikasikan ke storefront. Foto barang yang diunggah admin dibersihkan metadata lokasinya (EXIF) sebelum diterbitkan.",
    },
    kontak: {
      judul: "Kontak Resmi Barokahinn",
      isi: "Untuk pertanyaan seputar pembelian barang, penyerahan donasi barang di area Bandung Raya dan sekitarnya, atau konfirmasi pembayaran, silakan hubungi kami melalui kanal resmi di bawah ini.",
    },
  };

export const StaticPage: React.FC<StaticPageProps> = ({ pageKey }) => {
  const { settings } = useStorefront();
  const [page, setPage] = useState<PublicStaticPage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await publicApi.getStaticPage(pageKey);
        if (!active) return;
        setPage(data);
        document.title = `${data.judul} · Barokahinn`;
      } catch {
        if (!active) return;
        const fb = FALLBACK_CONTENT[pageKey];
        setPage({
          kunci: pageKey,
          judul: fb.judul,
          isi: fb.isi,
          updated_at: "",
        });
        document.title = `${fb.judul} · Barokahinn`;
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [pageKey]);

  const waLink = buildWhatsAppLink(
    settings?.whatsapp_resmi,
    "Halo Admin Barokahinn, saya ingin bertanya informasi lebih lanjut."
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton width="14rem" height="2rem" />
        <Skeleton height="14rem" borderRadius="12px" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <article className="overflow-hidden rounded-kartu-besar border border-garis bg-putih">
        <div className="p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-tinta sm:text-3xl">
            {page?.judul}
          </h1>
          {page?.updated_at && (
            <p className="mt-1 text-xs text-muted">
              Diperbarui pada {formatDateId(page.updated_at)}
            </p>
          )}
          <div className="mt-5 whitespace-pre-line text-sm leading-relaxed text-tinta">
            {page?.isi}
          </div>

          {pageKey === "kontak" && waLink && (
            <div className="mt-6 border-t border-garis pt-5">
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-pil bg-teh px-5 py-2.5 text-sm font-semibold text-putih hover:bg-teh-tua"
              >
                <i className="pi pi-whatsapp" aria-hidden="true" />
                <span>Hubungi WhatsApp resmi</span>
              </a>
            </div>
          )}
        </div>
        <div className="pita-mendung w-full" aria-hidden="true" />
      </article>

      {(pageKey === "cara-kerja" || pageKey === "kontak") && (
        <TrustPaymentBanner settings={settings} />
      )}
    </div>
  );
};
