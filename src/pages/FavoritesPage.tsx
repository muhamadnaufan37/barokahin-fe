import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "primereact/skeleton";
import { Message } from "primereact/message";
import { ItemCard } from "../components/ItemCard";
import { useBuyer } from "../context/BuyerContext";
import { publicApi } from "../services/publicApi";
import { PublicItem } from "../types";

export const FavoritesPage: React.FC = () => {
  const { favorites } = useBuyer();
  const [items, setItems] = useState<PublicItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Barang Favorit · Barokahinn";
    if (!favorites.length) {
      setItems([]);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    publicApi
      .getItems({ per_page: 100 })
      .then((response) => {
        if (active) {
          setItems(
            response.items.filter((item) => favorites.includes(item.uuid))
          );
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Favorit gagal dimuat."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [favorites]);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-kartu-besar border border-garis bg-putih p-5 sm:p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-nila">
              Koleksi tersimpan
            </p>
            <span className="inline-flex items-center gap-1 rounded-pil bg-nila-muda px-2.5 py-0.5 text-[11px] font-bold text-nila">
              <i className="pi pi-heart-fill text-[10px]" aria-hidden="true" />
              <span>{favorites.length} barang</span>
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-tinta sm:text-3xl">
            Barang favorit
          </h1>
          <p className="text-sm text-muted">
            Daftar barang pilihanmu yang tersimpan di perangkat ini.
          </p>
        </div>

        <Link className="secondary-action text-xs" to="/katalog">
          <i className="pi pi-search text-xs" aria-hidden="true" />
          <span>Jelajahi katalog</span>
        </Link>
      </header>

      {loading && (
        <div
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
          role="status"
          aria-label="Memuat barang favorit"
        >
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} height="20rem" borderRadius="12px" />
          ))}
        </div>
      )}

      {error && (
        <Message severity="error" text={error} className="w-full justify-start" />
      )}

      {!loading && !error && !favorites.length && (
        <div className="mx-auto max-w-lg rounded-kartu-besar border border-garis bg-putih p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-nila-muda text-nila">
            <i className="pi pi-heart text-2xl" aria-hidden="true" />
          </div>
          <h2 className="font-display mt-4 text-lg font-bold text-tinta">
            Belum ada barang favorit
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Ketuk ikon hati pada kartu atau detail barang untuk menyimpannya di
            sini agar mudah ditemukan kembali.
          </p>
          <div className="mt-5 flex justify-center">
            <Link className="btn-cta text-xs" to="/katalog">
              <span>Cari barang di katalog</span>
              <i className="pi pi-arrow-right text-[11px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {!loading && !error && favorites.length > 0 && !items.length && (
        <div className="mx-auto max-w-lg rounded-kartu-besar border border-garis bg-putih p-8 text-center">
          <h2 className="font-display text-lg font-bold text-tinta">
            Barang favorit sudah tidak tersedia
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Barang yang kamu simpan mungkin sudah terjual atau diarsipkan.
          </p>
          <div className="mt-5 flex justify-center">
            <Link className="btn-cta text-xs" to="/katalog">
              <span>Lihat barang terbaru</span>
            </Link>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {items.map((item) => (
            <ItemCard item={item} key={item.uuid} />
          ))}
        </div>
      )}
    </section>
  );
};
