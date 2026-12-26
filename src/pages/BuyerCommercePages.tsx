import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { showToast } from "../components/AppToast";
import { ConfirmActionDialog } from "../components/ConfirmActionDialog";
import { useBuyer } from "../context/BuyerContext";
import {
  ApiClientError,
  createIdempotencyKey,
  publicApi,
} from "../services/publicApi";
import {
  BuyerOrder,
  BuyerOrderPickup,
  BuyerProfileCompleteness,
  CheckoutOrder,
  CheckoutValidation,
  ImpactReceipt,
  OrderWaybillTracking,
  PaymentInstruction,
  PublicVoucher,
} from "../types";
import {
  formatDateId,
  formatRupiah,
  getAddressWarningMessages,
  getOrderStatusMeta,
} from "../utils/format";
import { payWithMidtrans, pollOrderUntilPaid } from "../utils/midtrans";

function shouldLoadImpactReceipt(status: string): boolean {
  const normalized = status.toLowerCase();
  return ["dibayar", "dikirim", "diterima", "selesai"].some((value) =>
    normalized.includes(value),
  );
}

const REVIEW_RATING_OPTIONS = [1, 2, 3, 4, 5].map((value) => ({
  label: `${value} dari 5`,
  value,
}));

const REVIEWED_ORDERS_KEY = "barokahiin:reviewed-orders:v1";

type SavedReviewEntry = { rating?: number; komentar?: string };

function readReviewedOrders(): Record<string, SavedReviewEntry> {
  try {
    const raw = window.localStorage.getItem(REVIEWED_ORDERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedReviewEntry>) : {};
  } catch {
    return {};
  }
}

function getLocalOrderReview(
  ...keys: Array<string | undefined | null>
): SavedReviewEntry | null {
  const map = readReviewedOrders();
  for (const key of keys) {
    if (key && map[key]) return map[key];
  }
  return null;
}

function saveLocalOrderReview(
  keys: Array<string | undefined | null>,
  entry: SavedReviewEntry,
): void {
  try {
    const map = readReviewedOrders();
    for (const key of keys) {
      if (key) map[key] = entry;
    }
    window.localStorage.setItem(REVIEWED_ORDERS_KEY, JSON.stringify(map));
  } catch {
    // Abaikan error penyimpanan lokal
  }
}

function extractOrderReview(
  order: BuyerOrder | CheckoutOrder | null | undefined,
  code?: string,
): SavedReviewEntry | null {
  if (order && "review" in order && order.review) {
    return {
      rating: order.review.rating,
      komentar: order.review.komentar || order.review.teks || undefined,
    };
  }
  if (order && "reviews" in order && order.reviews?.length) {
    const first = order.reviews[0];
    return {
      rating: first.rating,
      komentar: first.komentar || first.teks || undefined,
    };
  }
  if (order && "has_review" in order && order.has_review) {
    return {};
  }
  return getLocalOrderReview(order?.uuid, code);
}

export const CartPage: React.FC = () => {
  const { cart, token, removeFromCart } = useBuyer();
  const navigate = useNavigate();
  const total = cart.reduce((sum, item) => sum + item.harga_rupiah, 0);
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof cart>();
    cart.forEach((item) => {
      grouped.set(item.toko_nama, [
        ...(grouped.get(item.toko_nama) || []),
        item,
      ]);
    });
    return [...grouped.entries()];
  }, [cart]);

  useEffect(() => {
    document.title = "Keranjang · Barokahinn";
  }, []);

  if (!cart.length) {
    return (
      <section className="mx-auto max-w-xl rounded-kartu-besar border border-garis bg-putih p-8 text-center">
        <h1 className="text-2xl font-bold text-tinta">Keranjangmu kosong</h1>
        <p className="mt-2 text-sm text-muted">
          Barang tidak ditahan saat berada di keranjang. Penahanan baru dimulai
          setelah pesanan dikonfirmasi.
        </p>
        <Link className="primary-action mt-5" to="/katalog">
          Jelajahi katalog
        </Link>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-semibold text-nila">
          {cart.length} barang unik
        </p>
        <h1 className="mt-1 text-2xl font-bold text-tinta">Keranjang</h1>
      </header>

      <p className="rounded-kartu border border-kunyit bg-kunyit-muda p-4 text-sm text-kunyit-tua">
        Barang belum ditahan. Stok diperiksa lagi saat checkout dan hold dimulai
        setelah konfirmasi pesanan.
      </p>

      {groups.length > 1 && (
        <div className="rounded-kartu border border-nila/30 bg-nila-muda/45 p-4 text-sm text-tinta">
          <p className="font-bold text-nila-tua">
            Keranjangmu berisi barang dari {groups.length} toko berbeda
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Setiap pesanan diproses per toko agar ongkir akurat. Pilih toko yang
            ingin di-checkout lebih dulu; barang dari toko lain tetap tersimpan
            aman di keranjang.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {groups.map(([store, items]) => {
          const storeSubtotal = items.reduce((s, it) => s + it.harga_rupiah, 0);
          return (
            <section className="form-card" key={store}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-tinta">{store}</h2>
                <span className="tabular-nums text-xs font-semibold text-muted">
                  {items.length} barang · {formatRupiah(storeSubtotal)}
                </span>
              </div>
              <ul className="mt-3 divide-y divide-garis">
                {items.map((item) => (
                  <li
                    className="flex items-center justify-between gap-4 py-4"
                    key={item.uuid}
                  >
                    <div className="min-w-0">
                      <Link
                        className="font-semibold text-tinta hover:underline"
                        to={`/barang/${item.slug}`}
                      >
                        {item.judul}
                      </Link>
                      <p className="mt-1 text-sm text-muted">
                        {formatRupiah(item.harga_rupiah)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      label="Hapus"
                      icon="pi pi-trash"
                      severity="danger"
                      text
                      size="small"
                      onClick={() => removeFromCart(item.uuid)}
                    />
                  </li>
                ))}
              </ul>
              {groups.length > 1 && (
                <div className="mt-3 border-t border-garis pt-3">
                  <button
                    type="button"
                    className="btn-cta w-full text-xs"
                    onClick={() => {
                      const target = `/checkout?store=${encodeURIComponent(store)}`;
                      navigate(
                        token
                          ? target
                          : `/masuk?next=${encodeURIComponent(target)}`,
                      );
                    }}
                  >
                    <i className="pi pi-shopping-bag text-xs" aria-hidden="true" />
                    <span>
                      {token
                        ? `Checkout ${store} (${formatRupiah(storeSubtotal)})`
                        : `Masuk untuk checkout ${store}`}
                    </span>
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <section className="form-card">
        <div className="flex justify-between gap-3 text-sm">
          <span>Subtotal barang</span>
          <strong>{formatRupiah(total)}</strong>
        </div>
        <p className="mt-2 text-xs text-muted">
          Ongkir dan biaya kemas dihitung setelah kamu memilih cara serah.
          Pesanan dari toko berbeda dapat memiliki ongkir terpisah.
        </p>
        <button
          className="btn-cta mt-5 w-full text-sm"
          type="button"
          onClick={() =>
            navigate(token ? "/checkout" : "/masuk?next=%2Fcheckout")
          }
        >
          <i className="pi pi-shopping-bag text-sm" aria-hidden="true" />
          <span>{token ? "Lanjut ke checkout" : "Masuk untuk checkout"}</span>
        </button>
      </section>
    </div>
  );
};

function missingLabel(code: string): string {
  const labels: Record<string, string> = {
    PHONE_UNVERIFIED: "Verifikasi nomor HP",
    EMAIL_UNVERIFIED: "Verifikasi email",
    NAME_MISSING: "Lengkapi nama",
    TERMS_NOT_ACCEPTED: "Setujui syarat layanan",
    REGION_MISSING: "Pilih wilayah",
    ADDRESS_MISSING: "Tambahkan alamat",
    ADDRESS_INVALID: "Periksa kembali alamat",
  };
  return labels[code] || code;
}

export const CheckoutPage: React.FC = () => {
  const {
    token,
    cart,
    removeFromCart,
    recordOrder,
    addressWarningReviews,
    setAddressWarningReview,
  } = useBuyer();
  const navigate = useNavigate();
  const location = useLocation();
  const storeGroups = useMemo(() => {
    const grouped = new Map<string, typeof cart>();
    cart.forEach((item) => {
      grouped.set(item.toko_nama, [...(grouped.get(item.toko_nama) || []), item]);
    });
    return [...grouped.entries()];
  }, [cart]);
  const initialStoreParam = useMemo(
    () => new URLSearchParams(location.search).get("store") || "",
    [location.search],
  );
  const [selectedStore, setSelectedStore] = useState<string>(
    initialStoreParam || storeGroups[0]?.[0] || "",
  );
  useEffect(() => {
    if (
      storeGroups.length > 0 &&
      !storeGroups.some(([name]) => name === selectedStore)
    ) {
      setSelectedStore(storeGroups[0][0]);
    }
  }, [storeGroups, selectedStore]);
  const activeCart = useMemo(() => {
    if (storeGroups.length <= 1) return cart;
    return (
      storeGroups.find(([name]) => name === selectedStore)?.[1] ||
      storeGroups[0]?.[1] ||
      cart
    );
  }, [cart, storeGroups, selectedStore]);
  const hasPickupOnlyItem = activeCart.some((item) => item.pickup_only);
  const [handover, setHandover] = useState<"ambil" | "kirim">(
    hasPickupOnlyItem ? "ambil" : "kirim",
  );
  const [addresses, setAddresses] = useState<
    Awaited<ReturnType<typeof publicApi.getBuyerAddresses>>
  >([]);
  const [publicVouchers, setPublicVouchers] = useState<PublicVoucher[]>([]);
  const [addressUuid, setAddressUuid] = useState("");
  const [addressWarningsConfirmed, setAddressWarningsConfirmed] =
    useState(false);
  const [completeness, setCompleteness] =
    useState<BuyerProfileCompleteness | null>(null);
  const [quote, setQuote] = useState<CheckoutValidation | null>(null);
  const [baseQuote, setBaseQuote] = useState<CheckoutValidation | null>(null);
  const [voucherCode, setVoucherCode] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<string | null>(null);
  const [voucherMessage, setVoucherMessage] = useState<string | null>(null);
  const [voucherDialogOpen, setVoucherDialogOpen] = useState(false);
  const [rounding, setRounding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmKey = useRef<string | null>(null);

  useEffect(() => {
    document.title = "Periksa pesanan · Barokahinn";
    publicApi
      .getPublicVouchers(token)
      .then((list) => setPublicVouchers(list))
      .catch(() => {
        // Voucher publik opsional
      });
  }, [token]);

  useEffect(() => {
    if (hasPickupOnlyItem && handover !== "ambil") {
      setHandover("ambil");
    }
  }, [hasPickupOnlyItem, handover]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);
    setQuote(null);
    setBaseQuote(null);
    setConfirmed(false);
    setRounding(false);
    confirmKey.current = null;
    Promise.all([
      publicApi.getBuyerProfileCompleteness(token, handover),
      handover === "kirim"
        ? publicApi.getBuyerAddresses(token)
        : Promise.resolve([]),
    ])
      .then(([profile, savedAddresses]) => {
        if (!active) return;
        setCompleteness(profile);
        if (handover === "kirim") {
          setAddresses(savedAddresses);
          setAddressUuid((current) =>
            current &&
            savedAddresses.some((address) => address.uuid === current)
              ? current
              : savedAddresses.find(
                  (address) => address.utama || address.is_default,
                )?.uuid ||
                savedAddresses[0]?.uuid ||
                "",
          );
        }
      })
      .catch((cause) => {
        if (active) {
          if (
            cause instanceof ApiClientError &&
            (cause.status === 401 || cause.code === "OTP_INVALID")
          ) {
            navigate(`/masuk?next=${encodeURIComponent("/checkout")}`, {
              replace: true,
            });
            return;
          }
          setError(
            cause instanceof Error
              ? cause.message
              : "Checkout belum bisa dimuat.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, handover]);

  if (!token) return <Navigate to="/masuk?next=%2Fcheckout" replace />;
  if (!cart.length) return <Navigate to="/keranjang" replace />;

  const roundingAmount = baseQuote
    ? (1000 -
        ((baseQuote.quote.subtotal_idr +
          baseQuote.quote.ongkir_idr +
          baseQuote.quote.packing_fee_idr) %
          1000)) %
      1000
    : 0;
  const missingProfile = !!completeness && !completeness.ready;
  const selectedAddress = addresses.find(
    (address) => address.uuid === addressUuid,
  );
  const selectedAddressWarningCodes =
    addressWarningReviews[addressUuid]?.warnings ||
    selectedAddress?.warnings ||
    [];
  const selectedAddressWarnings = getAddressWarningMessages(
    selectedAddressWarningCodes,
  );
  const selectedAddressWarningsConfirmed =
    addressWarningReviews[addressUuid]?.confirmed || addressWarningsConfirmed;

  const validateCheckout = async (event?: FormEvent) => {
    event?.preventDefault();
    if (handover === "kirim" && !addressUuid) {
      setError("Pilih alamat pengiriman atau tambahkan alamat di akun.");
      return;
    }
    if (selectedAddressWarnings.length && !selectedAddressWarningsConfirmed) {
      setError("Periksa dan konfirmasi catatan alamat sebelum melanjutkan.");
      return;
    }
    setBusy(true);
    setError(null);
    setQuote(null);
    setBaseQuote(null);
    setConfirmed(false);
    setRounding(false);
    confirmKey.current = null;
    try {
      const result = await publicApi.validateBuyerCheckout(token, {
        item_uuids: activeCart.map((item) => item.uuid),
        serah: handover,
        ...(handover === "kirim" ? { address_uuid: addressUuid } : {}),
        ...(appliedVoucher ? { voucher_code: appliedVoucher } : {}),
        rounding_donation_idr: 0,
      });
      if (result.voucher_error) {
        setAppliedVoucher(null);
        setVoucherMessage(null);
        setError(result.voucher_error);
      }
      if (result.cart_issues && result.cart_issues.length > 0) {
        const issueText = result.cart_issues
          .map((issue) =>
            typeof issue === "string"
              ? issue
              : issue.message || issue.reason || "Barang tidak tersedia.",
          )
          .join(" ");
        setError(issueText);
        return;
      }
      if (result.ready === false && result.missing?.length) {
        setCompleteness({ ready: false, missing: result.missing });
        return;
      }
      setQuote(result);
      setBaseQuote(result);
    } catch (cause) {
      if (cause instanceof ApiClientError && cause.status === 409) {
        setError(
          `${cause.message} Keranjang belum ditahan; periksa ketersediaan barang lalu coba lagi.`,
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Pesanan belum bisa diperiksa.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const recalculateRounding = async (enabled: boolean) => {
    if (!baseQuote) return;
    const amount = enabled
      ? (1000 -
          ((baseQuote.quote.subtotal_idr +
            baseQuote.quote.ongkir_idr +
            baseQuote.quote.packing_fee_idr) %
            1000)) %
        1000
      : 0;
    setRounding(enabled);
    confirmKey.current = null;
    setBusy(true);
    setError(null);
    setQuote(null);
    setConfirmed(false);
    try {
      const result = await publicApi.validateBuyerCheckout(token, {
        item_uuids: activeCart.map((item) => item.uuid),
        serah: handover,
        ...(handover === "kirim" ? { address_uuid: addressUuid } : {}),
        ...(appliedVoucher ? { voucher_code: appliedVoucher } : {}),
        rounding_donation_idr: amount,
      });
      setQuote(result);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Total gagal diperbarui.",
      );
    } finally {
      setBusy(false);
    }
  };

  const applyVoucher = async (overrideCode?: string) => {
    const trimmed = (overrideCode ?? voucherCode).trim().toUpperCase();
    if (overrideCode !== undefined) {
      setVoucherCode(trimmed);
    }
    if (!trimmed) {
      setAppliedVoucher(null);
      setVoucherMessage(null);
      return;
    }
    setBusy(true);
    setError(null);
    setVoucherMessage(null);
    try {
      const preview = await publicApi.previewBuyerVoucher(token, {
        voucher_code: trimmed,
        item_uuids: activeCart.map((item) => item.uuid),
        serah: handover,
        ...(handover === "kirim" ? { address_uuid: addressUuid } : {}),
      });
      const disc = preview.voucher_discount_idr ?? preview.discount_idr ?? 0;
      setAppliedVoucher(preview.voucher_code || trimmed);
      setVoucherMessage(
        preview.message ||
          `Voucher ${preview.voucher_code || trimmed} diterapkan (-${formatRupiah(disc)}).`,
      );
      if (quote) {
        const refreshed = await publicApi.validateBuyerCheckout(token, {
          item_uuids: activeCart.map((item) => item.uuid),
          serah: handover,
          ...(handover === "kirim" ? { address_uuid: addressUuid } : {}),
          voucher_code: preview.voucher_code || trimmed,
          rounding_donation_idr: rounding ? roundingAmount : 0,
        });
        setQuote(refreshed);
        setBaseQuote(refreshed);
      }
    } catch (cause) {
      setAppliedVoucher(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Voucher tidak dapat digunakan.",
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmOrder = async () => {
    if (!quote || !confirmed || missingProfile) return;
    setBusy(true);
    setError(null);
    confirmKey.current ||= createIdempotencyKey();
    try {
      const order: CheckoutOrder = await publicApi.confirmBuyerCheckout(
        token,
        {
          item_uuids: activeCart.map((item) => item.uuid),
          serah: handover,
          ...(handover === "kirim" ? { address_uuid: addressUuid } : {}),
          ...(appliedVoucher ? { voucher_code: appliedVoucher } : {}),
          rounding_donation_idr: rounding ? roundingAmount : 0,
          data_confirmed: true,
        },
        confirmKey.current,
      );
      const code = order.kode || order.kode_pesanan || order.uuid;
      recordOrder(code);
      activeCart.forEach((it) => removeFromCart(it.uuid));
      navigate(`/pesanan/${encodeURIComponent(code)}`, {
        replace: true,
        state: { order },
      });
    } catch (cause) {
      if (cause instanceof ApiClientError && cause.status === 422) {
        const missing = cause.fields?.missing;
        if (Array.isArray(missing)) {
          setCompleteness({ ready: false, missing });
        }
        setError(
          `${cause.message} Perbarui data akun, lalu periksa kembali pesananmu.`,
        );
      } else if (
        cause instanceof ApiClientError &&
        cause.code === "ORDER_UNDER_REVIEW"
      ) {
        setError(
          `${cause.message} Jangan mengirim ulang checkout; periksa status beberapa saat lagi.`,
        );
      } else if (
        cause instanceof ApiClientError &&
        (cause.code === "ITEM_UNAVAILABLE" || cause.status === 409)
      ) {
        setError(
          `${cause.message} Barang mungkin sudah ditahan atau terjual; kembali ke keranjang untuk meninjau ulang.`,
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Pesanan belum berhasil dikonfirmasi.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (
      loading ||
      busy ||
      quote ||
      error ||
      !token ||
      !activeCart.length ||
      !completeness?.ready
    ) {
      return;
    }
    if (handover === "kirim" && !addressUuid) return;
    if (selectedAddressWarnings.length && !selectedAddressWarningsConfirmed) {
      return;
    }
    void validateCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loading,
    token,
    completeness?.ready,
    handover,
    addressUuid,
    selectedStore,
    selectedAddressWarnings.length,
    selectedAddressWarningsConfirmed,
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-sm font-semibold text-nila">Checkout</p>
        <h1 className="mt-1 text-2xl font-bold text-tinta">
          Periksa pesananmu
        </h1>
      </header>

      {storeGroups.length > 1 && (
        <section className="form-card space-y-2.5">
          <p className="text-xs font-semibold text-muted">
            Pilih toko untuk checkout sekarang (barang toko lain tetap di
            keranjang):
          </p>
          <div className="flex flex-wrap gap-2">
            {storeGroups.map(([storeName, storeItems]) => {
              const isSelected = storeName === selectedStore;
              return (
                <button
                  key={storeName}
                  type="button"
                  onClick={() => {
                    setSelectedStore(storeName);
                    setQuote(null);
                    setBaseQuote(null);
                    setConfirmed(false);
                    setError(null);
                    confirmKey.current = null;
                  }}
                  className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-pil border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? "border-nila bg-nila text-putih"
                      : "border-garis bg-putih text-tinta hover:border-nila"
                  }`}
                >
                  <span>{storeName}</span>
                  <span
                    className={`rounded-pil px-2 py-0.5 text-[10px] font-bold ${
                      isSelected ? "bg-putih/20 text-putih" : "bg-kertas text-muted"
                    }`}
                  >
                    {storeItems.length} barang
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {error && (
        <Message
          severity="error"
          text={error}
          className="w-full justify-start"
        />
      )}
      <section className="form-card space-y-3">
        <label className="form-field">
          <span>Cara menerima barang</span>
          <Dropdown
            className="form-input"
            value={handover}
            options={[
              {
                label: hasPickupOnlyItem
                  ? "Kirim ke alamat (tidak tersedia untuk barang khusus ambil)"
                  : "Kirim ke alamat",
                value: "kirim",
                disabled: hasPickupOnlyItem,
              },
              { label: "Ambil di toko koordinator", value: "ambil" },
            ]}
            onChange={(event) => {
              if (hasPickupOnlyItem && event.value === "kirim") return;
              setHandover(event.value as "ambil" | "kirim");
            }}
          />
        </label>
        {hasPickupOnlyItem && (
          <p className="rounded-kartu border border-kunyit bg-kunyit-muda px-3 py-2 text-xs font-medium text-kunyit-tua">
            Salah satu barang di keranjang hanya tersedia untuk diambil langsung
            di titik ambil koordinator (`serah = ambil`).
          </p>
        )}
      </section>

      {loading ? (
        <div
          className="space-y-4"
          role="status"
          aria-label="Memeriksa profil dan alamat"
        >
          <Skeleton height="9rem" borderRadius="12px" />
          <Skeleton height="12rem" borderRadius="12px" />
        </div>
      ) : missingProfile ? (
        <section className="form-card">
          <h2 className="text-lg font-bold text-tinta">
            Lengkapi data sebelum checkout
          </h2>
          <p className="mt-1 text-sm text-muted">
            Barang belum ditahan selama kamu melengkapi data.
          </p>
          <ul className="mt-3 list-inside list-disc text-sm text-tinta">
            {completeness?.missing.map((code) => (
              <li key={code}>{missingLabel(code)}</li>
            ))}
          </ul>
          <Link className="primary-action mt-4" to="/akun">
            Lengkapi data
          </Link>
        </section>
      ) : (
        <>
          <section className="form-card space-y-4">
            {handover === "kirim" ? (
              <div className="form-field">
                <label htmlFor="checkout-address">Alamat pengiriman</label>
                <Dropdown
                  inputId="checkout-address"
                  className="form-input"
                  value={addressUuid}
                  options={addresses.map((address) => ({
                    label: `${address.penerima} - ${address.jalan || address.jalan_nomor_enc || ""}, ${
                      address.region_nama ||
                      address.village_code ||
                      address.region_id ||
                      "Wilayah tersimpan"
                    }`,
                    value: address.uuid,
                  }))}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Pilih alamat"
                  onChange={(event) => {
                    setAddressUuid(event.value || "");
                    setAddressWarningsConfirmed(false);
                    setQuote(null);
                    setBaseQuote(null);
                    setConfirmed(false);
                    confirmKey.current = null;
                  }}
                  required
                />
                <Link
                  className="mt-1 inline-block text-sm text-nila underline"
                  to="/akun"
                >
                  Kelola alamat
                </Link>
                {selectedAddressWarnings.length > 0 && (
                  <div className="mt-3 space-y-3 rounded-kartu border border-kunyit bg-kunyit-muda p-4 text-sm text-kunyit-tua">
                    <p className="font-semibold">
                      Periksa catatan pada alamat ini sebelum melanjutkan
                    </p>
                    <ul className="list-inside list-disc space-y-1">
                      {selectedAddressWarnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                    <div className="flex items-start gap-2">
                      <Checkbox
                        inputId="checkout-address-warnings-confirmed"
                        checked={selectedAddressWarningsConfirmed}
                        onChange={(event) => {
                          const confirmed = !!event.checked;
                          setAddressWarningsConfirmed(confirmed);
                          setAddressWarningReview(
                            addressUuid,
                            selectedAddressWarningCodes,
                            confirmed,
                          );
                        }}
                      />
                      <label htmlFor="checkout-address-warnings-confirmed">
                        Saya sudah memeriksa dan mengonfirmasi alamat ini.
                      </label>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-lg bg-kertas p-3 text-sm text-muted">
                Area dan alamat lengkap titik ambil ditampilkan sesuai aturan
                pesanan setelah pembayaran.
              </p>
            )}
            <Button
              type="button"
              label={busy ? "Memeriksa…" : "Periksa ongkir dan ketersediaan"}
              icon={busy ? "pi pi-spin pi-spinner" : "pi pi-truck"}
              outlined
              size="small"
              loading={busy}
              disabled={busy}
              onClick={() => void validateCheckout()}
            />
          </section>

          <section className="form-card">
            <h2 className="text-lg font-bold text-tinta">Ringkasan barang</h2>
            <ul className="mt-3 divide-y divide-garis">
              {activeCart.map((item) => (
                <li
                  className="flex justify-between gap-3 py-3 text-sm"
                  key={item.uuid}
                >
                  <span>{item.judul}</span>
                  <strong>{formatRupiah(item.harga_rupiah)}</strong>
                </li>
              ))}
            </ul>
            {/* Voucher (Opsional) */}
            <div className="mt-4 space-y-2 border-t border-garis pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-tinta">
                  Kode voucher (opsional)
                </span>
                {publicVouchers.length > 0 && (
                  <Button
                    type="button"
                    label={`Pilih Voucher (${publicVouchers.length})`}
                    icon="pi pi-ticket"
                    outlined
                    size="small"
                    onClick={() => setVoucherDialogOpen(true)}
                  />
                )}
              </div>
              <div className="flex gap-2">
                <InputText
                  className="form-input flex-1"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: BAROKAH25"
                />
                <Button
                  type="button"
                  label="Pakai"
                  outlined
                  size="small"
                  disabled={busy}
                  onClick={() => void applyVoucher()}
                />
              </div>
              {voucherMessage && (
                <p className="text-xs font-medium text-teh-tua">
                  {voucherMessage}
                </p>
              )}
              <Dialog
                header="Pilih Voucher Aktif"
                visible={voucherDialogOpen}
                onHide={() => setVoucherDialogOpen(false)}
                className="w-[92vw] max-w-lg"
              >
                <div className="space-y-3">
                  {publicVouchers.map((voucher) => {
                    const cartSubtotal = activeCart.reduce(
                      (sum, item) => sum + item.harga_rupiah,
                      0,
                    );
                    const minSpend = voucher.min_subtotal_idr || 0;
                    const quotaRemaining =
                      typeof voucher.quota_total === "number" &&
                      typeof voucher.quota_used === "number"
                        ? Math.max(0, voucher.quota_total - voucher.quota_used)
                        : null;
                    const nowMs = Date.now();
                    const notStarted =
                      Boolean(voucher.starts_at) &&
                      new Date(voucher.starts_at as string).getTime() > nowMs;
                    const expired =
                      Boolean(voucher.ends_at || voucher.valid_until) &&
                      new Date(
                        (voucher.ends_at || voucher.valid_until) as string
                      ).getTime() < nowMs;
                    const backendBlocked = voucher.can_use === false;
                    const quotaEmpty =
                      quotaRemaining !== null && quotaRemaining <= 0;
                    const minNotMet = cartSubtotal < minSpend;
                    const eligible =
                      !backendBlocked &&
                      !quotaEmpty &&
                      !notStarted &&
                      !expired &&
                      !minNotMet;
                    const disabledLabel = backendBlocked
                      ? "Sudah dipakai"
                      : quotaEmpty
                        ? "Kuota habis"
                        : expired
                          ? "Kedaluwarsa"
                          : notStarted
                            ? "Belum mulai"
                            : "Belum memenuhi";
                    const vType =
                      voucher.tipe || voucher.discount_type || "fixed";
                    const vValue = voucher.nilai ?? voucher.discount_value ?? 0;
                    const benefitLabel =
                      vType === "percent"
                        ? `Diskon ${vValue}%${
                            voucher.max_discount_idr
                              ? ` (maks. ${formatRupiah(voucher.max_discount_idr)})`
                              : ""
                          }`
                        : vType === "free_shipping"
                          ? `Potongan ongkir${
                              voucher.max_discount_idr
                                ? ` s/d ${formatRupiah(voucher.max_discount_idr)}`
                                : ""
                            }`
                          : `Potongan ${formatRupiah(vValue)}`;

                    return (
                      <div
                        key={voucher.uuid || voucher.code}
                        className={`rounded-kartu border p-3.5 ${
                          eligible
                            ? "border-teh bg-teh-muda/35"
                            : "border-garis bg-kertas opacity-85"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-pil bg-nila-muda px-2.5 py-0.5 font-mono text-xs font-bold text-nila">
                                {voucher.code}
                              </span>
                              <span className="rounded-pil bg-teh-muda px-2 py-0.5 text-[11px] font-semibold text-teh-tua">
                                {benefitLabel}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-tinta">
                              {voucher.nama || voucher.judul || voucher.code}
                            </p>
                            {voucher.deskripsi && (
                              <p className="text-xs text-muted">
                                {voucher.deskripsi}
                              </p>
                            )}
                            {voucher.ineligible_reason && (
                              <p className="text-[11px] font-semibold text-bahaya">
                                {voucher.ineligible_reason}
                              </p>
                            )}
                            <p className="text-[11px] text-muted">
                              {minSpend > 0
                                ? `Min. belanja ${formatRupiah(minSpend)}`
                                : "Tanpa minimum belanja"}
                              {quotaRemaining !== null
                                ? ` · Sisa kuota ${quotaRemaining}`
                                : ""}
                              {(voucher.ends_at || voucher.valid_until) &&
                                ` · Berlaku s/d ${formatDateId(
                                  voucher.ends_at || voucher.valid_until,
                                )}`}
                            </p>
                          </div>
                          <Button
                            type="button"
                            label={eligible ? "Pakai" : disabledLabel}
                            size="small"
                            disabled={!eligible || busy}
                            onClick={() => {
                              setVoucherDialogOpen(false);
                              void applyVoucher(voucher.code);
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Dialog>
            </div>

            {quote && (
              <div className="mt-3 space-y-2 border-t border-garis pt-4 text-sm">
                <p className="flex justify-between">
                  <span>Subtotal</span>
                  <strong>{formatRupiah(quote.quote.subtotal_idr)}</strong>
                </p>
                <p className="flex justify-between">
                  <span>Ongkir</span>
                  <strong>{formatRupiah(quote.quote.ongkir_idr)}</strong>
                </p>
                <p className="flex justify-between">
                  <span>Biaya kemas</span>
                  <strong>{formatRupiah(quote.quote.packing_fee_idr)}</strong>
                </p>
                {typeof quote.quote.voucher_discount_idr === "number" &&
                  quote.quote.voucher_discount_idr > 0 && (
                    <p className="flex justify-between text-teh-tua">
                      <span>
                        Diskon voucher{" "}
                        {quote.quote.voucher_code
                          ? `(${quote.quote.voucher_code})`
                          : ""}
                      </span>
                      <strong>
                        -{formatRupiah(quote.quote.voucher_discount_idr)}
                      </strong>
                    </p>
                  )}
                <div className="flex items-start gap-2 rounded-lg bg-teh-muda p-3">
                  <Checkbox
                    inputId="rounding"
                    checked={rounding}
                    onChange={(event) =>
                      void recalculateRounding(!!event.checked)
                    }
                  />
                  <label htmlFor="rounding">
                    Tambahkan Pembulatan Kebaikan{" "}
                    {rounding && roundingAmount > 0
                      ? `(${formatRupiah(roundingAmount)})`
                      : "(opsional)"}
                  </label>
                </div>
                <p className="flex justify-between border-t border-garis pt-3 text-base">
                  <span>Total</span>
                  <strong>{formatRupiah(quote.quote.total_idr)}</strong>
                </p>
              </div>
            )}
            {quote && (
              <div className="mt-4 flex items-start gap-2 text-sm text-tinta">
                <Checkbox
                  inputId="confirm-order-details"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(!!event.checked)}
                />
                <label htmlFor="confirm-order-details">
                  Data sudah benar. Saya setuju pesanan dikonfirmasi dan barang
                  ditahan selama 30 menit.
                </label>
              </div>
            )}
            <button
              className="btn-cta mt-5 w-full text-sm"
              type="button"
              disabled={!quote || !confirmed || busy}
              onClick={() => void confirmOrder()}
            >
              <i
                className={`pi ${busy ? "pi-spin pi-spinner" : "pi-check-circle"} text-sm`}
                aria-hidden="true"
              />
              <span>{busy ? "Mengonfirmasi…" : "Konfirmasi pesanan"}</span>
            </button>
          </section>
        </>
      )}
    </div>
  );
};

export const OrdersPage: React.FC = () => {
  const { token } = useBuyer();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [totalOrdersCount, setTotalOrdersCount] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    publicApi
      .getBuyerOrders(token, { per_page: 50, page: 1 })
      .then((res) => {
        if (!active) return;
        const counts: Record<string, number> = {};
        for (const o of res.orders) {
          counts[o.status] = (counts[o.status] || 0) + 1;
        }
        setStatusCounts(counts);
        setTotalOrdersCount(res.pagination.total || res.orders.length);
      })
      .catch(() => {
        // Ringkasan jumlah status opsional
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    document.title = "Pesanan saya · Barokahinn";
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);
    publicApi
      .getBuyerOrders(token, {
        ...(statusFilter ? { status: statusFilter } : {}),
        per_page: 20,
        page,
      })
      .then((res) => {
        if (!active) return;
        setOrders(res.orders);
        setLastPage(res.pagination.last_page || 1);
      })
      .catch((cause) => {
        if (!active) return;
        if (
          cause instanceof ApiClientError &&
          (cause.status === 401 || cause.code === "OTP_INVALID")
        ) {
          navigate(`/masuk?next=${encodeURIComponent("/pesanan")}`, {
            replace: true,
          });
          return;
        }
        setError(
          cause instanceof Error
            ? cause.message
            : "Status pesanan belum bisa dimuat.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, statusFilter, page, navigate]);

  if (!token) return <Navigate to="/masuk?next=%2Fpesanan" replace />;
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-tinta">Pesanan saya</h1>
            <p className="mt-1 text-sm text-muted">
              Riwayat pesanan akunmu, tersinkron lintas perangkat.
            </p>
          </div>
          <Link className="secondary-action text-xs" to="/katalog">
            <i className="pi pi-shopping-bag text-xs" aria-hidden="true" />
            <span>Belanja lagi</span>
          </Link>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Semua", value: "" },
            { label: "Menunggu bayar", value: "menunggu_bayar" },
            { label: "Dibayar", value: "dibayar" },
            { label: "Disiapkan", value: "disiapkan" },
            { label: "Dikirim", value: "dikirim" },
            { label: "Siap diambil", value: "siap_diambil" },
            { label: "Diterima", value: "diterima" },
            { label: "Selesai", value: "selesai" },
            { label: "Dibatalkan", value: "dibatalkan" },
            { label: "Kedaluwarsa", value: "kedaluwarsa" },
          ].map((tab) => {
            const active = statusFilter === tab.value;
            const count = tab.value
              ? statusCounts[tab.value] ?? 0
              : totalOrdersCount;
            return (
              <button
                key={tab.value || "all"}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pil border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "border-nila bg-nila text-putih"
                    : "border-garis bg-putih text-tinta hover:border-nila hover:text-nila"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums rounded-pil px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-putih/20 text-putih"
                      : "bg-kertas text-muted"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>
      {loading && (
        <div className="space-y-3" role="status" aria-label="Memuat pesanan">
          <Skeleton height="9rem" borderRadius="12px" />
          <Skeleton height="9rem" borderRadius="12px" />
          <Skeleton height="9rem" borderRadius="12px" />
        </div>
      )}
      {error && (
        <Message
          severity="error"
          text={error}
          className="w-full justify-start"
        />
      )}
      {!loading && !orders.length && !error && (
        <div className="form-card space-y-3 text-center py-8">
          <p className="text-sm text-muted">
            {statusFilter
              ? "Belum ada pesanan dengan status ini."
              : "Belum ada pesanan pada akun ini."}
          </p>
          <Link className="btn-cta text-xs" to="/katalog">
            Jelajahi katalog barang
          </Link>
        </div>
      )}
      <ul className="space-y-4">
        {orders.map((order) => {
          const isPendingPay = order.status === "menunggu_bayar";
          const statusMeta = getOrderStatusMeta(order.status);
          const orderItems = order.items || [];
          return (
            <li className="form-card space-y-3" key={order.uuid}>
              {/* Header Kartu Pesanan */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-garis pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  {order.store?.nama && (
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-tinta">
                      <i
                        className="pi pi-shop text-xs text-nila"
                        aria-hidden="true"
                      />
                      <span>{order.store.nama}</span>
                    </span>
                  )}
                  <span className="font-mono text-xs text-muted">
                    {order.kode}
                  </span>
                  {order.created_at && (
                    <span className="text-xs text-muted">
                      · {formatDateId(order.created_at)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {order.serah && (
                    <span className="rounded-pil bg-kertas px-2.5 py-0.5 text-[11px] font-medium text-muted">
                      {order.serah === "ambil"
                        ? "Ambil di toko"
                        : "Kirim ke alamat"}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-pil border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                  >
                    <i
                      className={`${statusMeta.icon} text-[10px]`}
                      aria-hidden="true"
                    />
                    <span>{statusMeta.label}</span>
                  </span>
                  {order.review && (
                    <span className="inline-flex items-center gap-1 rounded-pil bg-teh-muda px-2 py-0.5 text-[10px] font-semibold text-teh-tua">
                      <i
                        className="pi pi-star-fill text-[9px]"
                        aria-hidden="true"
                      />
                      <span>Sudah diulas</span>
                    </span>
                  )}
                  {order.pickup_code && (
                    <span className="inline-flex items-center gap-1 rounded-pil border border-telang bg-telang-muda px-2.5 py-0.5 font-mono text-[11px] font-bold text-telang-tua">
                      <i className="pi pi-key text-[9px]" aria-hidden="true" />
                      <span>Kode Ambil: {order.pickup_code}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Daftar Produk Lengkap */}
              {orderItems.length > 0 ? (
                <ul className="divide-y divide-garis/60">
                  {orderItems.map((item, idx) => (
                    <li
                      key={`${order.uuid}-item-${idx}`}
                      className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {item.cover_url ? (
                          <img
                            src={item.cover_url}
                            alt={item.judul}
                            width={48}
                            height={48}
                            className="h-12 w-12 shrink-0 rounded-kontrol border border-garis object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-kontrol border border-garis bg-kertas text-muted">
                            <i
                              className="pi pi-box text-sm"
                              aria-hidden="true"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-tinta">
                            {item.judul}
                          </p>
                          {item.jalur_snapshot && (
                            <span
                              className={`mt-0.5 inline-block rounded-pil px-2 py-0.5 text-[10px] font-semibold ${
                                item.jalur_snapshot === "charity"
                                  ? "bg-teh-muda text-teh-tua"
                                  : "bg-nila-muda text-nila"
                              }`}
                            >
                              {item.jalur_snapshot === "charity"
                                ? "Program Charity"
                                : "Reguler"}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 tabular-nums text-xs font-semibold text-tinta">
                        {formatRupiah(item.price_idr)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">
                  Detail barang tersedia di halaman pesanan.
                </p>
              )}

              {/* Info Pengiriman / Hold Ringkas */}
              {(order.fulfillment?.kurir ||
                order.fulfillment?.resi ||
                (isPendingPay && order.hold_expires_at)) && (
                <div className="flex flex-wrap items-center gap-3 rounded-kontrol bg-kertas px-3 py-2 text-xs text-muted">
                  {order.fulfillment?.kurir && (
                    <span>
                      Kurir:{" "}
                      <strong className="text-tinta">
                        {order.fulfillment.kurir}
                      </strong>
                    </span>
                  )}
                  {order.fulfillment?.resi && (
                    <span>
                      Resi:{" "}
                      <strong className="font-mono text-tinta">
                        {order.fulfillment.resi}
                      </strong>
                    </span>
                  )}
                  {isPendingPay && order.hold_expires_at && (
                    <span>
                      Batas bayar:{" "}
                      <strong className="text-kunyit-tua">
                        {new Date(order.hold_expires_at).toLocaleString(
                          "id-ID",
                        )}
                      </strong>
                    </span>
                  )}
                </div>
              )}

              {/* Footer Kartu: Rincian Harga & Aksi */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-garis pt-3">
                <div className="space-y-0.5 text-xs">
                  {(typeof order.subtotal_idr === "number" ||
                    typeof order.ongkir_idr === "number") && (
                    <p className="text-muted">
                      {typeof order.subtotal_idr === "number" &&
                        `Subtotal ${formatRupiah(order.subtotal_idr)}`}
                      {typeof order.ongkir_idr === "number" &&
                        order.ongkir_idr > 0 &&
                        ` · Ongkir ${formatRupiah(order.ongkir_idr)}`}
                    </p>
                  )}
                  {typeof order.total_idr === "number" && (
                    <p className="tabular-nums text-sm font-bold text-nila">
                      Total: {formatRupiah(order.total_idr)}
                    </p>
                  )}
                </div>
                <Link
                  className={
                    isPendingPay
                      ? "btn-cta text-xs"
                      : "secondary-action text-xs"
                  }
                  to={`/pesanan/${encodeURIComponent(order.kode)}`}
                  state={{ order }}
                >
                  {isPendingPay ? "Bayar sekarang →" : "Lihat detail pesanan"}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      {lastPage > 1 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            label="Sebelumnya"
            icon="pi pi-chevron-left"
            outlined
            size="small"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          />
          <span className="text-xs font-medium text-muted">
            Halaman {page} dari {lastPage}
          </span>
          <Button
            type="button"
            label="Berikutnya"
            icon="pi pi-chevron-right"
            iconPos="right"
            outlined
            size="small"
            disabled={page >= lastPage || loading}
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
          />
        </div>
      )}
    </section>
  );
};

export const OrderPage: React.FC = () => {
  const { code = "" } = useParams<{ code: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useBuyer();
  const initialOrder =
    (location.state as { order?: BuyerOrder | CheckoutOrder } | null)?.order ||
    null;
  const [order, setOrder] = useState<BuyerOrder | CheckoutOrder | null>(
    initialOrder,
  );
  const [receipt, setReceipt] = useState<ImpactReceipt | null>(null);
  const [pickupInfo, setPickupInfo] = useState<BuyerOrderPickup | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentInstruction["metode"]>("snap");
  const [vaBank, setVaBank] = useState<string>("bca");
  const [ewalletProvider, setEwalletProvider] = useState<"gopay" | "shopeepay">(
    "gopay",
  );
  const [payment, setPayment] = useState<PaymentInstruction | null>(null);
  const [pollingPayment, setPollingPayment] = useState(false);
  const [syncingPayment, setSyncingPayment] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<
    Awaited<ReturnType<typeof publicApi.getBuyerAddresses>>
  >([]);
  const [selectedAddressUuid, setSelectedAddressUuid] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paymentKey = useRef<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeReplyText, setDisputeReplyText] = useState<
    Record<string, string>
  >({});
  const [itemRating, setItemRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState<boolean>(() =>
    Boolean(extractOrderReview(initialOrder, code)),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    "cancel-order" | "confirm-received" | null
  >(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  const [loadingPickup, setLoadingPickup] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [changingPaymentMethod, setChangingPaymentMethod] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [waybillTracking, setWaybillTracking] =
    useState<OrderWaybillTracking | null>(null);
  const [copiedResi, setCopiedResi] = useState(false);

  useEffect(() => {
    if (!token || !code || !order) return;
    const st = order.status.toLowerCase();
    if (
      st.includes("dibayar") ||
      st.includes("disiapkan") ||
      st.includes("dikirim") ||
      st.includes("diterima") ||
      st.includes("selesai")
    ) {
      publicApi
        .getOrderTracking(token, code)
        .then((tr) => setWaybillTracking(tr))
        .catch(() => {
          // Tracking opsional
        });
    }
  }, [token, code, order?.status]);

  const loadOrder = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await publicApi.getBuyerOrder(token, code);
      setOrder(data);
      const existingReview = extractOrderReview(data, code);
      if (existingReview) {
        setReviewSubmitted(true);
        saveLocalOrderReview([data.uuid, data.kode, code], existingReview);
      }
      if (data.payments?.[0] && !payment) {
        setPayment(data.payments[0]);
      }
      if (shouldLoadImpactReceipt(data.status)) {
        setLoadingReceipt(true);
        publicApi
          .getBuyerImpactReceipt(token, code)
          .then((orderReceipt) => setReceipt(orderReceipt))
          .catch(() => {
            // Kuitansi belum tersedia
          })
          .finally(() => setLoadingReceipt(false));
      }
      if (
        data.serah === "ambil" &&
        ["dibayar", "disiapkan", "siap_diambil", "siap_ambil"].includes(
          data.status.toLowerCase(),
        )
      ) {
        setLoadingPickup(true);
        publicApi
          .getBuyerOrderPickup(token, code)
          .then((info) => setPickupInfo(info))
          .catch(() => {
            // Alamat titik ambil belum tersedia
          })
          .finally(() => setLoadingPickup(false));
      }
    } catch (cause) {
      if (
        cause instanceof ApiClientError &&
        (cause.status === 401 || cause.code === "OTP_INVALID")
      ) {
        navigate(`/masuk?next=${encodeURIComponent(`/pesanan/${code}`)}`, {
          replace: true,
        });
        return;
      }
      setError(
        cause instanceof Error ? cause.message : "Pesanan gagal dimuat.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = `Pesanan ${code} · Barokahinn`;
    void loadOrder();
  }, [token, code]);

  useEffect(() => {
    if (!token || !code) return;
    const timer = window.setInterval(() => {
      publicApi
        .getBuyerOrder(token, code)
        .then(async (latest) => {
          setOrder(latest);
          if (!receipt && shouldLoadImpactReceipt(latest.status)) {
            const latestReceipt = await publicApi.getBuyerImpactReceipt(
              token,
              code,
            );
            setReceipt(latestReceipt);
          }
        })
        .catch((cause) => {
          if (
            cause instanceof ApiClientError &&
            (cause.status === 401 || cause.code === "OTP_INVALID")
          ) {
            navigate(`/masuk?next=${encodeURIComponent(`/pesanan/${code}`)}`, {
              replace: true,
            });
            return;
          }
          setError(
            cause instanceof Error
              ? cause.message
              : "Pembaruan status pesanan gagal.",
          );
        });
    }, 15000);
    return () => window.clearInterval(timer);
  }, [token, code, receipt]);

  useEffect(() => {
    const expiresAt =
      order && "hold_expires_at" in order ? order.hold_expires_at : undefined;
    if (!expiresAt) {
      setSecondsRemaining(null);
      return;
    }
    const updateRemaining = () => {
      setSecondsRemaining(
        Math.max(
          0,
          Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000),
        ),
      );
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [order]);

  useEffect(() => {
    paymentKey.current = null;
    setPayment(null);
  }, [paymentMethod, vaBank, ewalletProvider]);

  useEffect(() => {
    if (
      !token ||
      !order ||
      order.status.toLowerCase() !== "dibayar" ||
      order.serah !== "kirim"
    ) {
      setSavedAddresses([]);
      return;
    }

    let active = true;
    setLoadingAddresses(true);
    publicApi
      .getBuyerAddresses(token)
      .then((addresses) => {
        if (!active) return;
        setSavedAddresses(addresses);
        setSelectedAddressUuid((current) => {
          if (
            current &&
            addresses.some((address) => address.uuid === current)
          ) {
            return current;
          }
          if (
            order.address_uuid &&
            addresses.some((address) => address.uuid === order.address_uuid)
          ) {
            return order.address_uuid;
          }
          return addresses.find((address) => address.utama)?.uuid || "";
        });
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Buku alamat belum bisa dimuat.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingAddresses(false);
      });

    return () => {
      active = false;
    };
  }, [token, order?.uuid, order?.status, order?.serah, order?.address_uuid]);

  if (!token) {
    return (
      <section className="form-card mx-auto max-w-xl">
        <h1 className="text-xl font-bold">Masuk untuk melihat pesanan</h1>
        <Link
          className="primary-action mt-4"
          to={`/masuk?next=${encodeURIComponent(`/pesanan/${code}`)}`}
        >
          Masuk
        </Link>
      </section>
    );
  }

  const isPendingPayment =
    !!order &&
    [
      "menunggu_bayar",
      "menunggu_pembayaran",
      "menunggu pembayaran",
      "pending_payment",
    ].includes(order.status.toLowerCase());
  const hasHold =
    !!order && "hold_expires_at" in order && !!order.hold_expires_at;
  const holdExpiresAt =
    order && "hold_expires_at" in order ? order.hold_expires_at : undefined;

  const existingPayment =
    payment ||
    (order && "payments" in order ? order.payments?.[0] || null : null);
  const holdExpired = secondsRemaining !== null && secondsRemaining <= 0;

  const startPollingOrder = async () => {
    if (!token) return;
    setPollingPayment(true);
    setNotice("Memverifikasi status pembayaran dengan server…");
    const result = await pollOrderUntilPaid(token, code, 15);
    setPollingPayment(false);
    if (result.order) {
      setOrder(result.order);
    }
    if (result.status === "dibayar") {
      navigate(`/pesanan/${encodeURIComponent(code)}/berhasil`, {
        replace: true,
        state: { order: result.order },
      });
    } else if (result.status === "kedaluwarsa") {
      setError("Batas waktu bayar habis. Barang kembali tersedia di katalog.");
    } else {
      setNotice(
        "Pembayaran masih menunggu konfirmasi webhook. Tekan 'Cek Status Pembayaran' beberapa saat lagi.",
      );
    }
  };

  const syncPaymentStatus = async () => {
    if (!token || !order) return;
    setSyncingPayment(true);
    setError(null);
    setNotice(null);
    try {
      const synced = await publicApi.syncBuyerOrderPayment(token, order.uuid);
      if (synced?.status) {
        setOrder(synced);
      }
      await loadOrder();
      if (synced?.status === "dibayar") {
        navigate(`/pesanan/${encodeURIComponent(code)}/berhasil`, {
          replace: true,
          state: { order: synced },
        });
      } else {
        setNotice("Status pembayaran sudah disinkronkan dengan server.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal memeriksa status pembayaran.",
      );
    } finally {
      setSyncingPayment(false);
    }
  };

  const openSnapCheckout = async (instruction: PaymentInstruction) => {
    await payWithMidtrans(instruction, {
      onSettled: () => void startPollingOrder(),
      onPending: () => void startPollingOrder(),
      onClosed: () =>
        setNotice(
          "Popup pembayaran ditutup. Pesanan masih ditahan, klik 'Lanjutkan pembayaran' sebelum batas waktu habis.",
        ),
      onError: () =>
        setError("Terjadi kendala saat membuka Midtrans Snap. Coba lagi."),
    });
  };

  const createPayment = async () => {
    if (!order || !("uuid" in order) || holdExpired) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (changingPaymentMethod || !paymentKey.current) {
        paymentKey.current = createIdempotencyKey();
      }
      const instruction = await publicApi.createBuyerPayment(
        token,
        order.uuid,
        {
          metode: paymentMethod,
          mode: "snap",
          bank: paymentMethod === "va" ? vaBank : undefined,
          ewallet_provider:
            paymentMethod === "ewallet" ? ewalletProvider : undefined,
        },
        paymentKey.current,
      );
      setPayment(instruction);
      setChangingPaymentMethod(false);
      if (instruction.mode === "snap" || instruction.snap_token) {
        await openSnapCheckout(instruction);
      } else {
        setNotice(
          "Instruksi pembayaran siap di bawah. Selesaikan pembayaran lalu klik 'Cek Status Pembayaran'.",
        );
      }
    } catch (cause) {
      if (
        cause instanceof ApiClientError &&
        (cause.status === 409 || cause.code === "INVALID_ORDER_STATUS")
      ) {
        await loadOrder();
        setError(cause.message);
      } else if (
        cause instanceof ApiClientError &&
        (cause.status === 502 || cause.code === "PAYMENT_GATEWAY_ERROR")
      ) {
        paymentKey.current = null;
        setError(
          "Layanan pembayaran sedang sibuk, silakan coba beberapa saat lagi.",
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Instruksi pembayaran gagal dibuat.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const cancelOrder = () => {
    if (!order) return;
    setPendingConfirm("cancel-order");
  };

  const executeCancelOrder = async () => {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      await publicApi.cancelBuyerOrder(token, order.uuid);
      setPendingConfirm(null);
      showToast({
        severity: "info",
        summary: "Pesanan dibatalkan",
        detail: "Pesanan yang belum dibayar telah dibatalkan.",
      });
      await loadOrder();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Pesanan gagal dibatalkan.",
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmReceived = () => {
    if (!order) return;
    setPendingConfirm("confirm-received");
  };

  const executeConfirmReceived = async () => {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      await publicApi.confirmBuyerOrderReceived(token, order.uuid);
      setPendingConfirm(null);
      showToast({
        severity: "success",
        summary: "Pesanan selesai",
        detail: "Terima kasih telah mengonfirmasi penerimaan barang.",
      });
      await loadOrder();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Konfirmasi penerimaan gagal.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitDispute = async (event: FormEvent) => {
    event.preventDefault();
    if (!order || !disputeReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await publicApi.createBuyerDispute(
        token,
        order.uuid,
        disputeReason.trim(),
      );
      setDisputeReason("");
      setNotice("Komplain berhasil dikirim.");
      showToast({
        severity: "success",
        summary: "Komplain terkirim",
        detail: "Tim kami akan meninjau laporan pesanan kamu.",
      });
      await loadOrder();
    } catch (cause) {
      setError(
        cause instanceof ApiClientError &&
          cause.code === "DISPUTE_WINDOW_CLOSED"
          ? "Batas waktu komplain 48 jam setelah penerimaan telah berakhir."
          : cause instanceof Error
            ? cause.message
            : "Komplain gagal dikirim.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitDisputeReply = async (disputeUuid: string) => {
    const pesan = (disputeReplyText[disputeUuid] || "").trim();
    if (!pesan) return;
    setBusy(true);
    setError(null);
    try {
      await publicApi.replyBuyerDispute(token, disputeUuid, pesan);
      setDisputeReplyText((prev) => ({ ...prev, [disputeUuid]: "" }));
      showToast({
        severity: "success",
        summary: "Balasan terkirim",
        detail: "Pesan balasan komplain sudah dikirim ke koordinator.",
      });
      await loadOrder();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Balasan komplain gagal dikirim.",
      );
    } finally {
      setBusy(false);
    }
  };

  const updateOrderAddress = async () => {
    if (!order || !selectedAddressUuid) return;
    setBusy(true);
    setError(null);
    try {
      await publicApi.updateBuyerOrderAddress(
        token,
        order.uuid,
        selectedAddressUuid,
      );
      await loadOrder();
      setNotice("Alamat pesanan berhasil diperbarui.");
    } catch (cause) {
      setError(
        cause instanceof ApiClientError &&
          cause.code === "ADDRESS_CHANGE_NOT_ALLOWED"
          ? "Alamat tidak dapat diubah karena pesanan sudah disiapkan atau alamat berada di zona ongkir berbeda."
          : cause instanceof Error
            ? cause.message
            : "Alamat pesanan gagal diperbarui.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitReview = async (event: FormEvent) => {
    event.preventDefault();
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        rating: itemRating,
        komentar: reviewText.trim() || undefined,
      };
      await publicApi.createBuyerReview(token, order.uuid, payload);
      saveLocalOrderReview([order.uuid, code], payload);
      setReviewSubmitted(true);
      setNotice("Terima kasih, ulasanmu berhasil dikirim.");
    } catch (cause) {
      if (
        cause instanceof ApiClientError &&
        (cause.status === 409 || cause.message.toLowerCase().includes("sudah"))
      ) {
        saveLocalOrderReview([order.uuid, code], {});
        setReviewSubmitted(true);
        setNotice("Ulasan pesanan ini sudah tercatat.");
      } else {
        setError(
          cause instanceof Error ? cause.message : "Ulasan gagal dikirim.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/pesanan"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-nila hover:underline"
          >
            <i className="pi pi-arrow-left text-[11px]" aria-hidden="true" />
            <span>Kembali ke daftar pesanan</span>
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-tinta tabular-nums">
            {code}
          </h1>
        </div>
        {order && order.status.toLowerCase().includes("selesai") && (
          <Button
            type="button"
            label="Lihat & Cetak Invoice"
            icon="pi pi-file-pdf"
            outlined
            size="small"
            className="min-h-[44px]"
            onClick={() => setInvoiceOpen(true)}
          />
        )}
      </header>
      {error && (
        <Message
          severity="error"
          text={error}
          className="w-full justify-start"
        />
      )}
      {notice && (
        <Message
          severity="success"
          text={notice}
          className="w-full justify-start"
        />
      )}
      {loading && !order && (
        <div
          className="space-y-4"
          role="status"
          aria-label="Memuat detail pesanan"
        >
          <Skeleton height="9rem" borderRadius="12px" />
          <Skeleton height="12rem" borderRadius="12px" />
          <Skeleton height="10rem" borderRadius="12px" />
        </div>
      )}
      {loading && order && (
        <p
          className="flex items-center gap-2 text-xs font-medium text-muted"
          role="status"
        >
          <i className="pi pi-spin pi-spinner text-nila" aria-hidden="true" />
          <span>Menyegarkan data pesanan terbaru…</span>
        </p>
      )}
      {order && (
        <>
          {(() => {
            const statusMeta = getOrderStatusMeta(order.status);
            const normalizedStatus = order.status.toLowerCase();
            const isCancelledOrExpired =
              normalizedStatus.includes("batal") ||
              normalizedStatus.includes("kedaluwarsa") ||
              normalizedStatus.includes("expired");
            const steps = [
              { key: "menunggu", label: "Menunggu Bayar" },
              { key: "dibayar", label: "Dibayar" },
              { key: "disiapkan", label: "Disiapkan" },
              {
                key: "serah",
                label: order.serah === "ambil" ? "Siap Diambil" : "Dikirim",
              },
              { key: "selesai", label: "Selesai" },
            ];
            const activeStepIdx = normalizedStatus.includes("selesai")
              ? 4
              : normalizedStatus.includes("dikirim") ||
                  normalizedStatus.includes("siap_diambil") ||
                  normalizedStatus.includes("diterima")
                ? 3
                : normalizedStatus.includes("disiapkan")
                  ? 2
                  : normalizedStatus.includes("dibayar")
                    ? 1
                    : 0;

            return (
              <div className="form-card space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted">
                      Status pesanan
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-2 rounded-pil border px-3 py-1 text-sm font-bold ${statusMeta.badgeClass}`}
                      >
                        <i
                          className={`${statusMeta.icon} text-xs`}
                          aria-hidden="true"
                        />
                        <span>{statusMeta.label}</span>
                      </span>
                      {"created_at" in order && order.created_at && (
                        <span className="text-xs text-muted">
                          Dibuat {formatDateId(order.created_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isPendingPayment ? (
                      <Button
                        type="button"
                        label={
                          syncingPayment
                            ? "Memeriksa…"
                            : "Cek Status Pembayaran"
                        }
                        icon={
                          syncingPayment
                            ? "pi pi-spin pi-spinner"
                            : "pi pi-refresh"
                        }
                        outlined
                        size="small"
                        disabled={syncingPayment || busy || pollingPayment}
                        onClick={() => void syncPaymentStatus()}
                      />
                    ) : (
                      <Button
                        type="button"
                        label="Muat ulang status"
                        icon="pi pi-refresh"
                        outlined
                        size="small"
                        disabled={loading || busy}
                        onClick={() => void loadOrder()}
                      />
                    )}
                  </div>
                </div>

                {!isCancelledOrExpired && (
                  <ol
                    aria-label="Tahapan pesanan"
                    className="grid grid-cols-5 gap-1.5 border-t border-garis pt-3"
                  >
                    {steps.map((st, idx) => {
                      const reached = idx <= activeStepIdx;
                      return (
                        <li key={st.key} className="space-y-1.5 text-center">
                          <div
                            className={`h-1.5 w-full rounded-full ${
                              reached ? "bg-teh" : "bg-garis"
                            }`}
                          />
                          <p
                            className={`text-[11px] leading-tight ${
                              reached
                                ? "font-bold text-tinta"
                                : "font-medium text-muted"
                            }`}
                          >
                            {st.label}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {hasHold && (
                  <p className="rounded-kontrol bg-kunyit-muda/70 px-3 py-2 text-xs font-semibold text-kunyit-tua">
                    {secondsRemaining === 0 ? (
                      "Waktu pembayaran habis. Klik 'Cek Status Pembayaran' untuk memperbarui status pesanan."
                    ) : (
                      <>
                        Sisa waktu pembayaran:{" "}
                        {secondsRemaining !== null
                          ? `${Math.floor(secondsRemaining / 60)} menit ${secondsRemaining % 60} detik`
                          : holdExpiresAt
                            ? new Date(holdExpiresAt).toLocaleString("id-ID")
                            : ""}
                      </>
                    )}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Ringkasan Produk & Biaya Pesanan */}
          <div className="form-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-garis pb-3">
              <div>
                <h2 className="text-base font-bold text-tinta">
                  Ringkasan produk &amp; pengiriman
                </h2>
                {"store" in order && order.store?.nama && (
                  <p className="mt-0.5 text-xs text-muted">
                    Toko:{" "}
                    {order.store.slug ? (
                      <Link
                        to={`/toko/${encodeURIComponent(order.store.slug)}`}
                        className="font-semibold text-nila hover:underline"
                      >
                        {order.store.nama}
                      </Link>
                    ) : (
                      <strong className="text-tinta">{order.store.nama}</strong>
                    )}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {order.serah && (
                  <span className="rounded-pil bg-kertas px-2.5 py-0.5 font-medium text-tinta">
                    {order.serah === "ambil"
                      ? "Ambil di titik ambil"
                      : "Kirim ke alamat"}
                  </span>
                )}
                {"zona" in order && order.zona && (
                  <span className="rounded-pil bg-nila-muda px-2.5 py-0.5 font-medium text-nila">
                    Zona: {order.zona.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>

            {order.items && order.items.length > 0 && (
              <ul className="divide-y divide-garis/70">
                {order.items.map((item, idx) => (
                  <li
                    key={`${order.uuid}-detail-item-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {"cover_url" in item && item.cover_url ? (
                        <img
                          src={item.cover_url}
                          alt={item.judul}
                          width={48}
                          height={48}
                          className="h-12 w-12 shrink-0 rounded-kontrol border border-garis object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-kontrol border border-garis bg-kertas text-muted">
                          <i className="pi pi-box text-sm" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        {"slug" in item && item.slug ? (
                          <Link
                            to={`/barang/${encodeURIComponent(item.slug)}`}
                            className="block truncate text-sm font-semibold text-tinta hover:text-nila hover:underline"
                          >
                            {item.judul}
                          </Link>
                        ) : (
                          <p className="truncate text-sm font-semibold text-tinta">
                            {item.judul}
                          </p>
                        )}
                        {"jalur_snapshot" in item && item.jalur_snapshot && (
                          <span
                            className={`mt-0.5 inline-block rounded-pil px-2 py-0.5 text-[10px] font-semibold ${
                              item.jalur_snapshot === "charity"
                                ? "bg-teh-muda text-teh-tua"
                                : "bg-nila-muda text-nila"
                            }`}
                          >
                            {item.jalur_snapshot === "charity"
                              ? "Program Charity"
                              : "Reguler"}
                          </span>
                        )}
                      </div>
                    </div>
                    <strong className="shrink-0 tabular-nums text-sm text-tinta">
                      {formatRupiah(item.price_idr)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}

            <dl className="space-y-1.5 border-t border-garis pt-3 text-xs">
              {"subtotal_idr" in order &&
                typeof order.subtotal_idr === "number" && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Subtotal barang</dt>
                    <dd className="tabular-nums font-semibold text-tinta">
                      {formatRupiah(order.subtotal_idr)}
                    </dd>
                  </div>
                )}
              {"ongkir_idr" in order &&
                typeof order.ongkir_idr === "number" && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Ongkos kirim</dt>
                    <dd className="tabular-nums font-semibold text-tinta">
                      {formatRupiah(order.ongkir_idr)}
                    </dd>
                  </div>
                )}
              {"packing_fee_idr" in order &&
                typeof order.packing_fee_idr === "number" &&
                order.packing_fee_idr > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Biaya kemas</dt>
                    <dd className="tabular-nums font-semibold text-tinta">
                      {formatRupiah(order.packing_fee_idr)}
                    </dd>
                  </div>
                )}
              {"voucher_discount_idr" in order &&
                typeof order.voucher_discount_idr === "number" &&
                order.voucher_discount_idr > 0 && (
                  <div className="flex justify-between gap-4 text-teh-tua">
                    <dt>Diskon voucher</dt>
                    <dd className="tabular-nums font-semibold">
                      -{formatRupiah(order.voucher_discount_idr)}
                    </dd>
                  </div>
                )}
              {"rounding_donation_idr" in order &&
                typeof order.rounding_donation_idr === "number" &&
                order.rounding_donation_idr > 0 && (
                  <div className="flex justify-between gap-4 text-teh-tua">
                    <dt>Pembulatan Kebaikan</dt>
                    <dd className="tabular-nums font-semibold">
                      {formatRupiah(order.rounding_donation_idr)}
                    </dd>
                  </div>
                )}
              {typeof order.total_idr === "number" && (
                <div className="flex justify-between gap-4 border-t border-garis pt-2 text-sm font-bold text-nila">
                  <dt>Total pembayaran</dt>
                  <dd className="tabular-nums">
                    {formatRupiah(order.total_idr)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {isPendingPayment && (
            <div className="form-card space-y-4">
              <h2 className="font-display text-lg font-bold text-tinta">
                Pilih metode pembayaran
              </h2>

              {holdExpired && (
                <p className="rounded-kartu border border-bahaya bg-bahaya-muda p-3 text-xs font-medium text-bahaya">
                  Batas waktu bayar telah habis. Klik &quot;Cek Status
                  Pembayaran&quot; untuk memeriksa status terbaru pesanan.
                </p>
              )}

              {existingPayment?.snap_token &&
              !holdExpired &&
              !changingPaymentMethod ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={busy || pollingPayment}
                    onClick={() => void openSnapCheckout(existingPayment)}
                    className="btn-cta w-full text-sm"
                  >
                    <i
                      className="pi pi-credit-card text-sm"
                      aria-hidden="true"
                    />
                    <span>
                      {pollingPayment
                        ? "Memverifikasi pembayaran…"
                        : "Lanjutkan pembayaran (Midtrans Snap)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || pollingPayment}
                    onClick={() => setChangingPaymentMethod(true)}
                    className="secondary-action w-full justify-center text-xs"
                  >
                    <i className="pi pi-sliders-h text-xs" aria-hidden="true" />
                    <span>Ganti metode pembayaran</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-tinta">
                        Pilih metode pembayaran (Midtrans Snap)
                      </p>
                      {existingPayment?.snap_token && (
                        <button
                          type="button"
                          onClick={() => setChangingPaymentMethod(false)}
                          className="cursor-pointer text-xs font-semibold text-nila hover:underline"
                        >
                          Batal ganti
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {[
                        {
                          value: "snap" as const,
                          title: "Semua Metode Snap",
                          desc: "Bebas pilih QRIS, VA, GoPay & ShopeePay di Snap",
                          badge: "SNAP",
                          badgeBg: "#24348F",
                        },
                        {
                          value: "qris" as const,
                          title: "QRIS (via Snap)",
                          desc: "Buka Snap langsung fokus ke pembayaran QRIS",
                          badge: "QRIS",
                          badgeBg: "#1B7F46",
                        },
                        {
                          value: "va" as const,
                          title: "Virtual Account (via Snap)",
                          desc: "BCA, BNI, BRI, CIMB, Permata, Mandiri",
                          badge: "BANK VA",
                          badgeBg: "#1668B0",
                        },
                        {
                          value: "ewallet" as const,
                          title: "E-Wallet (via Snap)",
                          desc: "GoPay atau ShopeePay via popup Snap",
                          badge: "WALLET",
                          badgeBg: "#6B3FA0",
                        },
                      ].map((opt) => {
                        const selected = paymentMethod === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setPaymentMethod(opt.value)}
                            className={`flex min-h-[68px] items-start gap-3 rounded-kartu border p-3.5 text-left transition-colors ${
                              selected
                                ? "border-2 border-nila bg-nila-muda/40"
                                : "border-garis bg-putih hover:border-nila/60"
                            }`}
                          >
                            <span
                              className="mt-0.5 inline-flex h-8 min-w-[54px] shrink-0 items-center justify-center rounded-kontrol px-2 font-mono text-[10px] font-extrabold tracking-wide text-putih"
                              style={{ backgroundColor: opt.badgeBg }}
                            >
                              {opt.badge}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-tinta">
                                  {opt.title}
                                </span>
                                {selected && (
                                  <i
                                    className="pi pi-check-circle text-sm text-nila"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                                {opt.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {paymentMethod === "va" && (
                    <div className="space-y-2 border-t border-garis pt-3">
                      <p className="text-xs font-semibold text-tinta">
                        Pilih bank virtual account
                      </p>
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {[
                          {
                            code: "bca",
                            name: "BCA VA",
                            short: "BCA",
                            color: "#00529C",
                          },
                          {
                            code: "bni",
                            name: "BNI VA",
                            short: "BNI",
                            color: "#F15A22",
                          },
                          {
                            code: "bri",
                            name: "BRI VA",
                            short: "BRI",
                            color: "#00529C",
                          },
                          {
                            code: "cimb",
                            name: "CIMB Niaga",
                            short: "CIMB",
                            color: "#7B0D16",
                          },
                          {
                            code: "permata",
                            name: "Permata VA",
                            short: "PRM",
                            color: "#006B3F",
                          },
                          {
                            code: "mandiri",
                            name: "Mandiri Bill",
                            short: "MDR",
                            color: "#003D79",
                          },
                        ].map((bank) => {
                          const selected = vaBank === bank.code;
                          return (
                            <button
                              key={bank.code}
                              type="button"
                              onClick={() => setVaBank(bank.code)}
                              className={`flex min-h-[48px] items-center gap-2.5 rounded-kartu border px-3 py-2 text-left transition-colors ${
                                selected
                                  ? "border-2 border-nila bg-nila-muda/40"
                                  : "border-garis bg-putih hover:border-nila/60"
                              }`}
                            >
                              <span
                                className="inline-flex h-7 w-11 shrink-0 items-center justify-center rounded-kontrol font-mono text-[10px] font-extrabold text-putih"
                                style={{ backgroundColor: bank.color }}
                              >
                                {bank.short}
                              </span>
                              <span className="truncate text-xs font-bold text-tinta">
                                {bank.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {paymentMethod === "ewallet" && (
                    <div className="space-y-2 border-t border-garis pt-3">
                      <p className="text-xs font-semibold text-tinta">
                        Pilih E-Wallet
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          {
                            code: "gopay" as const,
                            name: "GoPay",
                            short: "GOPAY",
                            color: "#00AED6",
                            desc: "Aplikasi Gojek / GoPay",
                          },
                          {
                            code: "shopeepay" as const,
                            name: "ShopeePay",
                            short: "SPAY",
                            color: "#EE4D2D",
                            desc: "Aplikasi Shopee",
                          },
                        ].map((wallet) => {
                          const selected = ewalletProvider === wallet.code;
                          return (
                            <button
                              key={wallet.code}
                              type="button"
                              onClick={() => setEwalletProvider(wallet.code)}
                              className={`flex min-h-[56px] items-center gap-3 rounded-kartu border px-3 py-2.5 text-left transition-colors ${
                                selected
                                  ? "border-2 border-nila bg-nila-muda/40"
                                  : "border-garis bg-putih hover:border-nila/60"
                              }`}
                            >
                              <span
                                className="inline-flex h-8 w-12 shrink-0 items-center justify-center rounded-kontrol font-mono text-[10px] font-extrabold text-putih"
                                style={{ backgroundColor: wallet.color }}
                              >
                                {wallet.short}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-tinta">
                                  {wallet.name}
                                </p>
                                <p className="truncate text-[11px] text-muted">
                                  {wallet.desc}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy || holdExpired || pollingPayment}
                    onClick={() => void createPayment()}
                    className="btn-cta w-full text-sm"
                  >
                    <i
                      className={`pi ${
                        busy || pollingPayment
                          ? "pi-spin pi-spinner"
                          : "pi-credit-card"
                      } text-sm`}
                      aria-hidden="true"
                    />
                    <span>
                      {busy
                        ? "Menyiapkan pembayaran…"
                        : pollingPayment
                          ? "Memverifikasi pembayaran…"
                          : paymentMethod === "snap"
                            ? "Bayar dengan Midtrans Snap"
                            : "Buat instruksi pembayaran"}
                    </span>
                  </button>
                </>
              )}

              {existingPayment &&
                (() => {
                  const pi = existingPayment.payment_instructions;
                  const qrUrl = pi?.qr_url || existingPayment.qris_url;
                  const vaNumber = pi?.va_number || existingPayment.va_number;
                  const vaBankName = pi?.bank || existingPayment.bank;
                  const billerCode = pi?.biller_code;
                  const billKey = pi?.bill_key;
                  const deeplinkUrl = pi?.deeplink_url;
                  const expiryTime =
                    pi?.expiry_time ||
                    existingPayment.kedaluwarsa_pada ||
                    existingPayment.expires_at;

                  return (
                    <div className="space-y-3 rounded-kartu border border-teh bg-teh-muda p-4 text-sm text-tinta">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-teh-tua">
                          Instruksi pembayaran
                        </p>
                        <span className="rounded-pil bg-putih px-2.5 py-0.5 text-xs font-semibold text-teh-tua">
                          {existingPayment.status}
                        </span>
                      </div>
                      <div className="grid gap-1 text-xs sm:grid-cols-2">
                        <p>
                          <span className="text-muted">Metode:</span>{" "}
                          <strong>
                            {existingPayment.metode.toUpperCase()}
                            {vaBankName ? ` (${vaBankName.toUpperCase()})` : ""}
                          </strong>
                        </p>
                        {existingPayment.gateway_ref && (
                          <p>
                            <span className="text-muted">Referensi:</span>{" "}
                            <strong className="font-mono">
                              {existingPayment.gateway_ref}
                            </strong>
                          </p>
                        )}
                        {typeof existingPayment.jumlah_idr === "number" && (
                          <p>
                            <span className="text-muted">Nominal:</span>{" "}
                            <strong className="tabular-nums text-nila">
                              {formatRupiah(existingPayment.jumlah_idr)}
                            </strong>
                          </p>
                        )}
                        {expiryTime && (
                          <p>
                            <span className="text-muted">Batas bayar:</span>{" "}
                            <strong>
                              {new Date(expiryTime).toLocaleString("id-ID")}
                            </strong>
                          </p>
                        )}
                      </div>

                      {vaNumber && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-kontrol bg-putih px-3 py-2.5">
                          <div>
                            <span className="block text-[11px] text-muted">
                              Nomor Virtual Account{" "}
                              {vaBankName ? vaBankName.toUpperCase() : ""}
                            </span>
                            <span className="font-mono text-base font-bold text-nila">
                              {vaNumber}
                            </span>
                          </div>
                          <Button
                            type="button"
                            label="Salin VA"
                            icon="pi pi-copy"
                            outlined
                            size="small"
                            onClick={() => {
                              void navigator.clipboard?.writeText(vaNumber);
                              setNotice("Nomor Virtual Account disalin.");
                            }}
                          />
                        </div>
                      )}

                      {(billerCode || billKey) && (
                        <div className="space-y-2 rounded-kontrol bg-putih px-3 py-2.5 text-xs">
                          {billerCode && (
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                Kode Perusahaan (Biller Code):{" "}
                                <strong className="font-mono text-sm text-nila">
                                  {billerCode}
                                </strong>
                              </span>
                              <Button
                                type="button"
                                label="Salin"
                                outlined
                                size="small"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(
                                    billerCode,
                                  );
                                  setNotice("Biller code disalin.");
                                }}
                              />
                            </div>
                          )}
                          {billKey && (
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                Kode Bayar (Bill Key):{" "}
                                <strong className="font-mono text-sm text-nila">
                                  {billKey}
                                </strong>
                              </span>
                              <Button
                                type="button"
                                label="Salin"
                                outlined
                                size="small"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(billKey);
                                  setNotice("Bill key disalin.");
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {qrUrl && (
                        <div className="flex flex-col items-center gap-2 rounded-kontrol bg-putih p-4">
                          <img
                            className="max-h-64 rounded-kontrol border border-garis bg-putih p-2"
                            src={qrUrl}
                            alt="Kode QRIS pembayaran"
                            width={256}
                            height={256}
                          />
                          <p className="text-xs text-muted">
                            Pindai QR dengan aplikasi e-wallet atau mobile
                            banking
                          </p>
                        </div>
                      )}

                      {deeplinkUrl && (
                        <a
                          className="btn-cta w-full text-xs"
                          href={deeplinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <i
                            className="pi pi-external-link text-xs"
                            aria-hidden="true"
                          />
                          <span>Buka aplikasi e-wallet untuk membayar</span>
                        </a>
                      )}

                      {existingPayment.instructions?.map((instruction) => (
                        <p className="text-xs" key={instruction}>
                          {instruction}
                        </p>
                      ))}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          label={
                            syncingPayment
                              ? "Memeriksa…"
                              : "Cek Status Pembayaran"
                          }
                          icon={
                            syncingPayment
                              ? "pi pi-spin pi-spinner"
                              : "pi pi-refresh"
                          }
                          size="small"
                          disabled={syncingPayment || busy}
                          onClick={() => void syncPaymentStatus()}
                        />
                        {(existingPayment.redirect_url ||
                          existingPayment.payment_url) && (
                          <a
                            className="secondary-action text-xs"
                            href={
                              existingPayment.redirect_url ||
                              existingPayment.payment_url
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Buka halaman pembayaran Midtrans
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()}
              <Button
                type="button"
                label="Batalkan sebelum membayar"
                icon="pi pi-times"
                severity="danger"
                outlined
                size="small"
                disabled={busy}
                onClick={() => void cancelOrder()}
              />
            </div>
          )}

          {"fulfillment" in order &&
            order.fulfillment &&
            (order.fulfillment.kurir ||
              order.fulfillment.resi ||
              order.fulfillment.ambil_deadline ||
              waybillTracking?.manifest?.length) && (
              <div className="form-card space-y-3 border-nila bg-nila-muda/45">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-nila">
                    Pengiriman &amp; Lacak Paket
                  </h2>
                  {waybillTracking?.provider === "rajaongkir" && (
                    <span className="rounded-pil bg-putih px-2.5 py-0.5 text-[10px] font-bold text-nila">
                      Live RajaOngkir
                    </span>
                  )}
                </div>
                {order.fulfillment.kurir && (
                  <p className="text-sm text-tinta">
                    <span className="text-muted">Kurir:</span>{" "}
                    <strong>{order.fulfillment.kurir}</strong>
                  </p>
                )}
                {order.fulfillment.resi && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-tinta">
                    <span className="text-muted">Nomor resi:</span>
                    <strong className="rounded bg-putih px-2 py-0.5 font-mono text-xs">
                      {order.fulfillment.resi}
                    </strong>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          order.fulfillment?.resi || "",
                        );
                        setCopiedResi(true);
                        setTimeout(() => setCopiedResi(false), 2000);
                      }}
                      className="cursor-pointer rounded-pil border border-nila bg-putih px-2.5 py-0.5 text-xs font-semibold text-nila hover:bg-nila hover:text-putih"
                    >
                      {copiedResi ? "Tersalin ✓" : "Salin Resi"}
                    </button>
                    {waybillTracking?.external_tracking_url && (
                      <a
                        href={waybillTracking.external_tracking_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-pil bg-nila px-2.5 py-0.5 text-xs font-semibold text-putih hover:bg-nila-tua"
                      >
                        <span>Lacak di Web Kurir</span>
                        <i className="pi pi-external-link text-[10px]" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
                {order.fulfillment.ambil_deadline && (
                  <p className="text-sm text-tinta">
                    <span className="text-muted">Batas waktu ambil:</span>{" "}
                    <strong>
                      {new Date(
                        order.fulfillment.ambil_deadline,
                      ).toLocaleString("id-ID")}
                    </strong>
                  </p>
                )}
                {order.fulfillment.catatan && (
                  <p className="text-xs text-muted">
                    {order.fulfillment.catatan}
                  </p>
                )}

                {!!waybillTracking?.manifest?.length && (
                  <ol className="space-y-2 border-t border-nila/20 pt-3 text-xs">
                    {waybillTracking.manifest.map((step, idx) => (
                      <li
                        key={`wb-${idx}`}
                        className="flex items-start gap-2.5"
                      >
                        <span
                          className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                            idx === 0 ? "bg-teh" : "bg-nila/40"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={
                              idx === 0
                                ? "font-bold text-tinta"
                                : "font-medium text-muted"
                            }
                          >
                            {step.title}
                            {step.city ? ` (${step.city})` : ""}
                          </p>
                          {step.timestamp && (
                            <p className="text-[11px] text-muted">
                              {formatDateId(step.timestamp)}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

          {(() => {
            const pickupCode =
              pickupInfo?.pickup_code ||
              ("pickup_code" in order ? order.pickup_code : null);
            const pickupDeadline =
              pickupInfo?.ambil_deadline ||
              ("fulfillment" in order
                ? order.fulfillment?.ambil_deadline
                : null);
            if (loadingPickup && !pickupInfo && !pickupCode) {
              return (
                <div
                  className="form-card space-y-2"
                  role="status"
                  aria-label="Memuat titik ambil"
                >
                  <p className="text-xs font-medium text-muted">
                    Memuat alamat titik ambil…
                  </p>
                  <Skeleton height="4rem" borderRadius="8px" />
                </div>
              );
            }
            if (!pickupInfo && !pickupCode) return null;
            return (
              <div className="form-card space-y-3 border-teh bg-teh-muda">
                <h2 className="font-display text-base font-bold text-teh-tua">
                  Alamat lengkap &amp; kode titik ambil
                </h2>
                {pickupCode && (
                  <div className="rounded-kartu border border-telang bg-putih p-3">
                    <p className="text-xs font-semibold text-muted">
                      Kode ambil (tunjukkan ke Koordinator saat serah terima)
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-2xl font-bold tracking-widest text-telang-tua">
                        {pickupCode}
                      </span>
                      <Button
                        type="button"
                        label="Salin kode"
                        icon="pi pi-copy"
                        outlined
                        size="small"
                        onClick={() => {
                          void navigator.clipboard?.writeText(pickupCode);
                          setNotice("Kode ambil disalin.");
                        }}
                      />
                    </div>
                  </div>
                )}
                {pickupDeadline && (
                  <p className="text-sm text-tinta">
                    <span className="text-muted">Batas waktu ambil:</span>{" "}
                    <strong>
                      {new Date(pickupDeadline).toLocaleString("id-ID")}
                    </strong>
                  </p>
                )}
                {pickupInfo?.alamat_lengkap && (
                  <p className="text-sm font-medium text-tinta">
                    {pickupInfo.alamat_lengkap}
                  </p>
                )}
                {pickupInfo?.patokan && (
                  <p className="text-xs text-muted">
                    Patokan: {pickupInfo.patokan}
                  </p>
                )}
                {pickupInfo?.jam_operasional && (
                  <p className="text-xs text-muted">
                    Jam ambil: {pickupInfo.jam_operasional}
                  </p>
                )}
                {pickupInfo?.kontak && (
                  <p className="text-xs text-muted">
                    Kontak: {pickupInfo.kontak}
                  </p>
                )}
              </div>
            );
          })()}

          {order.status.toLowerCase() === "dibayar" &&
            order.serah === "kirim" && (
              <div className="form-card space-y-3">
                <h2 className="text-lg font-bold">Koreksi alamat pengiriman</h2>
                <p className="text-sm text-muted">
                  Alamat hanya dapat diubah selama pesanan memenuhi syarat dan
                  tetap berada di zona ongkir yang sama.
                </p>
                <label className="form-field">
                  <span>Pilih alamat pengganti</span>
                  {loadingAddresses ? (
                    <Skeleton height="2.75rem" borderRadius="8px" />
                  ) : (
                    <Dropdown
                      className="form-input"
                      value={selectedAddressUuid}
                      options={savedAddresses.map((address) => ({
                        label: `${address.penerima} - ${address.jalan || address.jalan_nomor_enc || ""}, ${
                          address.region_nama || address.region_id
                        }`,
                        value: address.uuid,
                      }))}
                      optionLabel="label"
                      optionValue="value"
                      placeholder="Pilih alamat"
                      onChange={(event) =>
                        setSelectedAddressUuid(event.value || "")
                      }
                      disabled={!savedAddresses.length || busy}
                    />
                  )}
                </label>
                <Button
                  type="button"
                  label={busy ? "Memperbarui…" : "Perbarui alamat"}
                  icon="pi pi-map-marker"
                  outlined
                  size="small"
                  loading={busy}
                  disabled={
                    busy ||
                    loadingAddresses ||
                    !selectedAddressUuid ||
                    selectedAddressUuid === order.address_uuid
                  }
                  onClick={() => void updateOrderAddress()}
                />
              </div>
            )}

          {loadingReceipt && !receipt && (
            <div
              className="form-card space-y-4"
              role="status"
              aria-label="Memuat rincian pembayaran"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-muted">
                <i
                  className="pi pi-spin pi-spinner text-nila"
                  aria-hidden="true"
                />
                <span>Memuat rincian pembayaran &amp; Kuitansi Kebaikan…</span>
              </div>
              <Skeleton height="6rem" borderRadius="8px" />
              <Skeleton height="7rem" borderRadius="8px" />
            </div>
          )}

          {receipt && (
            <div className="form-card">
              <section>
                <h2 className="text-lg font-bold">Rincian pembayaran</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  {Object.entries(receipt.rincian_pembayaran).map(
                    ([label, amount]) => (
                      <div className="flex justify-between gap-4" key={label}>
                        <dt>{label.replace(/_/g, " ")}</dt>
                        <dd className="font-semibold">
                          {formatRupiah(amount)}
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
              </section>
              <section className="mt-5 border-t border-garis pt-4">
                <h2 className="text-lg font-bold text-tinta">
                  Kuitansi Kebaikan
                </h2>
                {receipt.ringkasan_kebaikan ? (
                  <div className="mt-3 space-y-4">
                    {receipt.ringkasan_kebaikan.catatan_transparansi && (
                      <p className="rounded-kartu bg-teh-muda px-3.5 py-2.5 text-sm font-medium text-teh-tua">
                        {receipt.ringkasan_kebaikan.catatan_transparansi}
                      </p>
                    )}

                    {typeof receipt.ringkasan_kebaikan
                      .total_dana_kebaikan_idr === "number" && (
                      <div className="flex items-center justify-between rounded-kartu border border-teh bg-putih px-3.5 py-2.5 text-sm">
                        <span className="font-medium text-muted">
                          Total dana kebaikan tersalurkan
                        </span>
                        <strong className="tabular-nums text-base font-bold text-teh-tua">
                          {formatRupiah(
                            receipt.ringkasan_kebaikan.total_dana_kebaikan_idr,
                          )}
                        </strong>
                      </div>
                    )}

                    {!!receipt.ringkasan_kebaikan.alokasi_dana?.length && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted">
                          Alokasi dana
                        </p>
                        <ul className="space-y-2.5">
                          {receipt.ringkasan_kebaikan.alokasi_dana.map(
                            (pos, index) => (
                              <li
                                key={pos.kode || `${pos.label}-${index}`}
                                className="space-y-1 rounded-kartu border border-garis bg-kertas p-3 text-sm"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-semibold text-tinta">
                                    {pos.label}
                                  </span>
                                  <span className="tabular-nums font-bold text-nila">
                                    {formatRupiah(pos.nominal_idr)}
                                    {typeof pos.persentase === "number"
                                      ? ` (${pos.persentase}%)`
                                      : ""}
                                  </span>
                                </div>
                                {pos.deskripsi && (
                                  <p className="text-xs text-muted">
                                    {pos.deskripsi}
                                  </p>
                                )}
                                {typeof pos.persentase === "number" && (
                                  <div className="h-2 w-full overflow-hidden rounded-pil bg-garis">
                                    <div
                                      className="h-full rounded-pil bg-teh"
                                      style={{
                                        width: `${Math.min(100, Math.max(0, pos.persentase))}%`,
                                      }}
                                    />
                                  </div>
                                )}
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    )}

                    {!!receipt.ringkasan_kebaikan.program_tujuan?.length && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted">
                          Program tujuan
                        </p>
                        <ul className="space-y-1.5 text-sm">
                          {receipt.ringkasan_kebaikan.program_tujuan.map(
                            (prog, index) => (
                              <li
                                key={prog.slug || `${prog.judul}-${index}`}
                                className="flex items-center justify-between gap-3 rounded-kontrol border border-garis bg-putih px-3 py-2"
                              >
                                {prog.slug ? (
                                  <Link
                                    to={`/kegiatan/${encodeURIComponent(prog.slug)}`}
                                    className="font-semibold text-nila hover:underline"
                                  >
                                    {prog.judul}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-tinta">
                                    {prog.judul}
                                  </span>
                                )}
                                <strong className="tabular-nums text-teh-tua">
                                  {formatRupiah(prog.nominal_idr)}
                                </strong>
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    )}

                    {!!receipt.ringkasan_kebaikan.barang?.length && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wide text-muted">
                          Jalur kebaikan barang
                        </p>
                        <ul className="space-y-1.5 text-xs">
                          {receipt.ringkasan_kebaikan.barang.map(
                            (item, index) => (
                              <li
                                key={`${item.judul || "barang"}-${index}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-kontrol bg-kertas px-3 py-2"
                              >
                                <span className="font-semibold text-tinta">
                                  {item.judul || "Barang"}
                                </span>
                                <span className="rounded-pil bg-teh-muda px-2.5 py-0.5 font-semibold text-teh-tua">
                                  {item.jalur_label}
                                </span>
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : receipt.kuitansi_kebaikan ? (
                  <dl className="mt-3 space-y-2 text-sm">
                    {Object.entries(receipt.kuitansi_kebaikan).map(
                      ([label, amount]) => (
                        <div className="flex justify-between gap-4" key={label}>
                          <dt>{label.replace(/_/g, " ")}</dt>
                          <dd className="font-semibold">
                            {formatRupiah(amount)}
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                ) : null}
              </section>
            </div>
          )}

          {order.status.toLowerCase().includes("dikirim") && (
            <Button
              type="button"
              label={busy ? "Memproses…" : "Konfirmasi barang diterima"}
              icon="pi pi-check-circle"
              loading={busy}
              disabled={busy}
              onClick={() => void confirmReceived()}
            />
          )}

          {!!order.disputes?.length && (
            <div className="form-card space-y-4">
              <div>
                <h2 className="text-lg font-bold text-tinta">
                  Riwayat &amp; Diskusi Komplain
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Pantau tanggapan koordinator dan status putusan admin.
                </p>
              </div>
              <div className="space-y-4">
                {order.disputes.map((dispute) => {
                  const rawStatus = (dispute.status || "dibuka").toLowerCase();
                  const statusLabel =
                    rawStatus === "dibuka" || rawStatus === "terbuka"
                      ? "Menunggu Tanggapan"
                      : rawStatus === "ditanggapi"
                        ? "Ditanggapi Koordinator"
                        : rawStatus === "diputus"
                          ? "Diputus Admin"
                          : rawStatus === "selesai"
                            ? "Selesai"
                            : dispute.status || "Diajukan";
                  const putusanLabel =
                    dispute.putusan === "tolak"
                      ? "Komplain Ditolak"
                      : dispute.putusan === "refund_sebagian"
                        ? "Refund Sebagian"
                        : dispute.putusan === "refund_penuh"
                          ? "Refund Penuh"
                          : dispute.putusan;
                  const isDisputeClosed =
                    rawStatus === "diputus" || rawStatus === "selesai";

                  return (
                    <div
                      key={dispute.uuid}
                      className="space-y-3 rounded-kartu border border-garis bg-kertas/50 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-pil bg-nila-muda px-2.5 py-0.5 text-xs font-bold text-nila">
                            {statusLabel}
                          </span>
                          {dispute.created_at && (
                            <span className="text-[11px] text-muted">
                              {formatDateId(dispute.created_at)}
                            </span>
                          )}
                        </div>
                        {putusanLabel && (
                          <span className="rounded-pil bg-teh-muda px-2.5 py-0.5 text-xs font-semibold text-teh-tua">
                            Putusan: {putusanLabel}
                          </span>
                        )}
                      </div>
                      {dispute.alasan && (
                        <p className="text-sm font-medium text-tinta">
                          {dispute.alasan}
                        </p>
                      )}
                      {dispute.catatan_admin && (
                        <p className="text-xs text-muted">
                          Catatan admin: {dispute.catatan_admin}
                        </p>
                      )}

                      {!!dispute.messages?.length && (
                        <ul className="space-y-2 border-t border-garis pt-3">
                          {dispute.messages.map((msg, idx) => (
                            <li
                              key={msg.uuid || msg.id || idx}
                              className="rounded-kontrol border border-garis bg-putih px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                                <span className="font-semibold text-tinta">
                                  {msg.sender_name ||
                                    msg.sender_role ||
                                    "Pengguna"}
                                </span>
                                {msg.created_at && (
                                  <span>
                                    {new Date(msg.created_at).toLocaleString(
                                      "id-ID",
                                    )}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-tinta">
                                {msg.pesan || msg.message}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}

                      {isDisputeClosed ? (
                        <p className="border-t border-garis pt-2.5 text-xs font-medium text-muted">
                          Komplain sudah diputus dan diskusi telah ditutup.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2 border-t border-garis pt-3 sm:flex-row">
                          <InputText
                            value={disputeReplyText[dispute.uuid] || ""}
                            onChange={(e) =>
                              setDisputeReplyText((prev) => ({
                                ...prev,
                                [dispute.uuid]: e.target.value,
                              }))
                            }
                            placeholder="Tulis balasan untuk koordinator…"
                            className="w-full flex-1"
                          />
                          <Button
                            type="button"
                            label="Kirim balasan"
                            icon="pi pi-send"
                            size="small"
                            className="min-h-[44px]"
                            disabled={
                              busy ||
                              !(disputeReplyText[dispute.uuid] || "").trim()
                            }
                            onClick={() => void submitDisputeReply(dispute.uuid)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!!order.refunds?.length && (
            <div className="form-card space-y-3">
              <h2 className="text-lg font-bold text-tinta">
                Informasi Pengembalian Dana (Refund)
              </h2>
              <ul className="space-y-2">
                {order.refunds.map((refund, idx) => (
                  <li
                    key={refund.uuid || idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-kartu border border-teh-muda bg-teh-muda/35 p-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-tinta">
                        {formatRupiah(refund.jumlah_idr || 0)}
                      </p>
                      {refund.alasan && (
                        <p className="text-xs text-muted">{refund.alasan}</p>
                      )}
                      {refund.bukti_ref && (
                        <p className="text-xs text-muted">
                          Ref: <code>{refund.bukti_ref}</code>
                        </p>
                      )}
                    </div>
                    <span className="rounded-pil bg-putih px-2.5 py-1 text-xs font-semibold uppercase text-teh-tua">
                      {refund.status || "diproses"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(order.status.toLowerCase().includes("diterima") ||
            order.status.toLowerCase().includes("selesai")) &&
            (() => {
              const refIso =
                ("selesai_pada" in order && order.selesai_pada) ||
                ("diterima_pada" in order && order.diterima_pada) ||
                null;
              const deadlineIso =
                ("complaint_deadline_at" in order &&
                  order.complaint_deadline_at) ||
                (refIso
                  ? new Date(
                      new Date(refIso).getTime() + 48 * 3600 * 1000,
                    ).toISOString()
                  : null);
              const deadlineMs = deadlineIso
                ? new Date(deadlineIso).getTime()
                : null;
              const remainingHours =
                deadlineMs !== null
                  ? Math.max(
                      0,
                      Math.ceil((deadlineMs - Date.now()) / (3600 * 1000)),
                    )
                  : null;
              const canComplainNow =
                "can_complain" in order && order.can_complain !== undefined
                  ? Boolean(order.can_complain)
                  : deadlineMs === null || Date.now() <= deadlineMs;

              return (
                <>
                  {canComplainNow ? (
                    <form
                      className="form-card space-y-3"
                      onSubmit={submitDispute}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-bold">
                          Ada masalah dengan barang?
                        </h2>
                        {remainingHours !== null && (
                          <span className="rounded-pil bg-kunyit-muda px-2.5 py-0.5 text-xs font-semibold text-kunyit-tua">
                            Sisa waktu komplain: ~{remainingHours} jam
                          </span>
                        )}
                      </div>
                      <label className="form-field">
                        <span>
                          Jelaskan komplain (maksimal 48 jam setelah
                          diterima/selesai)
                        </span>
                        <InputTextarea
                          className="form-input min-h-28"
                          required
                          value={disputeReason}
                          onChange={(event) =>
                            setDisputeReason(event.target.value)
                          }
                        />
                      </label>
                      <Button
                        type="submit"
                        label="Kirim komplain"
                        icon="pi pi-flag"
                        severity="warning"
                        outlined
                        size="small"
                        disabled={busy}
                      />
                    </form>
                  ) : (
                    <div className="form-card space-y-1.5 border-garis bg-kertas/70">
                      <div className="flex items-center gap-2 text-sm font-bold text-tinta">
                        <i
                          className="pi pi-clock text-muted"
                          aria-hidden="true"
                        />
                        <span>Batas waktu komplain telah berakhir</span>
                      </div>
                      <p className="text-xs leading-relaxed text-muted">
                        Pengajuan komplain hanya tersedia maksimal 48 jam
                        setelah pesanan diterima atau selesai
                        {deadlineIso
                          ? ` (berakhir pada ${formatDateId(deadlineIso)}).`
                          : "."}
                      </p>
                    </div>
                  )}
                  {!reviewSubmitted ? (
                    <form
                      className="form-card space-y-3"
                      onSubmit={submitReview}
                    >
                      <h2 className="text-lg font-bold">
                        Bagikan pengalamanmu
                      </h2>
                      <label className="form-field">
                        <span>Penilaian (1–5)</span>
                        <Dropdown
                          className="form-input"
                          value={itemRating}
                          options={REVIEW_RATING_OPTIONS}
                          onChange={(event) =>
                            setItemRating(Number(event.value))
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Komentar (opsional)</span>
                        <InputTextarea
                          className="form-input min-h-28"
                          value={reviewText}
                          onChange={(event) =>
                            setReviewText(event.target.value)
                          }
                        />
                      </label>
                      <Button
                        type="submit"
                        label="Kirim ulasan"
                        icon="pi pi-star"
                        disabled={busy}
                      />
                    </form>
                  ) : (
                    (() => {
                      const savedReview = extractOrderReview(order, code);
                      return (
                        <Message
                          severity="success"
                          className="w-full justify-start"
                          content={
                            <div className="space-y-1 text-sm">
                              <p className="font-semibold">
                                Ulasan pesanan ini sudah dikirim.
                                {savedReview?.rating
                                  ? ` (${savedReview.rating}/5 ★)`
                                  : ""}
                              </p>
                              {savedReview?.komentar && (
                                <p className="text-xs">
                                  {savedReview.komentar}
                                </p>
                              )}
                            </div>
                          }
                        />
                      );
                    })()
                  )}
                </>
              );
            })()}
        </>
      )}

      {order && (
        <Dialog
          visible={invoiceOpen}
          onHide={() => setInvoiceOpen(false)}
          header={`Invoice Resmi · INV/${("kode_pesanan" in order && order.kode_pesanan) || order.kode || code}`}
          style={{ width: "min(96vw, 44rem)" }}
          modal
          dismissableMask
        >
          <div className="invoice-print-sheet space-y-5 rounded-kartu border border-garis bg-putih p-6 text-sm text-tinta">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-nila/20 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/Logo_Barokahinn_whitebg.svg"
                  alt="Barokahinn"
                  width={44}
                  height={44}
                  className="h-11 w-11 shrink-0 rounded-xl border border-garis bg-putih object-contain p-1"
                />
                <div>
                  <p className="font-display text-xl font-bold tracking-tight text-nila">
                    Barokahinn
                  </p>
                  <p className="text-xs text-muted">
                    Invoice Resmi Pembelian Barang Kurasi &amp; Kebaikan
                  </p>
                </div>
              </div>
              <div className="text-right text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Nomor Invoice
                </p>
                <p className="font-bold text-tinta tabular-nums">
                  INV/
                  {("kode_pesanan" in order && order.kode_pesanan) ||
                    order.kode ||
                    code}
                </p>
                <p className="mt-1 text-muted">
                  Selesai:{" "}
                  {formatDateId(
                    ("selesai_pada" in order && order.selesai_pada) ||
                      ("diterima_pada" in order && order.diterima_pada) ||
                      ("created_at" in order && order.created_at) ||
                      new Date().toISOString()
                  )}
                </p>
                <span className="mt-1.5 inline-block rounded-pil border border-teh/30 bg-teh-muda px-3 py-0.5 text-[11px] font-bold tracking-wide text-teh-tua">
                  LUNAS · SELESAI
                </span>
              </div>
            </div>

            <div className="grid gap-3 rounded-kartu border border-garis bg-kertas/60 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="font-semibold text-muted">Toko Pengelola</p>
                <p className="mt-0.5 font-bold text-tinta">
                  {("store" in order && order.store?.nama) || "Toko Barokahinn"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted">Kode Pesanan</p>
                <p className="mt-0.5 font-bold tabular-nums text-tinta">
                  {("kode_pesanan" in order && order.kode_pesanan) ||
                    order.kode ||
                    code}
                </p>
              </div>
              <div>
                <p className="font-semibold text-muted">Metode Serah</p>
                <p className="mt-0.5 font-bold text-tinta">
                  {order.serah === "ambil"
                    ? "Ambil di titik ambil"
                    : "Kirim ke alamat pembeli"}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-kartu border border-garis">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-garis bg-kertas/80 text-left text-muted">
                    <th className="px-3 py-2.5 font-semibold">Barang</th>
                    <th className="px-3 py-2.5 font-semibold">Jalur</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Harga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-garis/70">
                  {(order.items || []).map((item, idx) => {
                    const itemTitle = String(
                      item.judul ||
                        ("judul_snapshot" in item ? item.judul_snapshot : "") ||
                        "Barang Barokahinn",
                    );
                    const itemPrice = Number(
                      ("harga_snapshot_idr" in item
                        ? item.harga_snapshot_idr
                        : 0) ||
                        ("harga_idr" in item ? item.harga_idr : 0) ||
                        ("harga_rupiah" in item ? item.harga_rupiah : 0) ||
                        ("price_idr" in item ? item.price_idr : 0) ||
                        0,
                    );
                    return (
                      <tr key={`inv-item-${idx}`}>
                        <td className="py-2 pr-3 font-medium text-tinta">
                          {itemTitle}
                        </td>
                        <td className="py-2 pr-3 text-muted">
                          {"jalur_snapshot" in item &&
                          item.jalur_snapshot === "charity"
                            ? "Program Charity"
                            : "Operasional"}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums text-tinta">
                          {formatRupiah(itemPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5 border-t border-garis pt-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal barang</span>
                <span className="tabular-nums font-medium">
                  {formatRupiah(
                    ("subtotal_idr" in order
                      ? order.subtotal_idr
                      : undefined) ??
                      order.total_idr ??
                      0,
                  )}
                </span>
              </div>
              {"ongkir_idr" in order && !!order.ongkir_idr && (
                <div className="flex justify-between">
                  <span className="text-muted">Ongkos kirim</span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(order.ongkir_idr)}
                  </span>
                </div>
              )}
              {"packing_fee_idr" in order && !!order.packing_fee_idr && (
                <div className="flex justify-between">
                  <span className="text-muted">Biaya kemas</span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(order.packing_fee_idr)}
                  </span>
                </div>
              )}
              {"voucher_discount_idr" in order &&
                !!order.voucher_discount_idr && (
                  <div className="flex justify-between text-teh-tua">
                    <span>Diskon voucher</span>
                    <span className="tabular-nums font-medium">
                      -{formatRupiah(order.voucher_discount_idr)}
                    </span>
                  </div>
                )}
              <div className="flex justify-between border-t border-garis pt-2 text-sm font-bold text-tinta">
                <span>Total Dibayar</span>
                <span className="tabular-nums text-nila">
                  {formatRupiah(order.total_idr || 0)}
                </span>
              </div>
            </div>

            <div className="rounded-kartu border border-garis bg-kertas/40 p-3 text-[11px] leading-relaxed text-muted">
              Dokumen ini diterbitkan secara elektronik oleh Barokahinn sebagai
              bukti transaksi sah dan tercatat pada buku besar transparansi dana.
            </div>

            <div className="no-print flex flex-wrap justify-end gap-2 border-t border-garis pt-3">
              <Button
                type="button"
                label="Tutup"
                outlined
                size="small"
                onClick={() => setInvoiceOpen(false)}
              />
              <Button
                type="button"
                label="Cetak / Simpan PDF"
                icon="pi pi-print"
                size="small"
                onClick={() => window.print()}
              />
            </div>
          </div>
        </Dialog>
      )}

      {order &&
        invoiceOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="invoice-print-only hidden print:block">
            <div className="space-y-5 border border-garis bg-putih p-6 text-sm text-tinta">
              <div className="flex items-start justify-between gap-4 border-b-2 border-nila/20 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/Logo_Barokahinn_whitebg.svg"
                    alt="Barokahinn"
                    width={44}
                    height={44}
                    className="h-11 w-11 shrink-0 rounded-xl border border-garis bg-putih object-contain p-1"
                  />
                  <div>
                    <p className="font-display text-xl font-bold tracking-tight text-nila">
                      Barokahinn
                    </p>
                    <p className="text-xs text-muted">
                      Invoice Resmi Pembelian Barang Kurasi &amp; Kebaikan
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Nomor Invoice
                  </p>
                  <p className="font-bold tabular-nums text-tinta">
                    INV/
                    {("kode_pesanan" in order && order.kode_pesanan) ||
                      order.kode ||
                      code}
                  </p>
                  <p className="mt-1 text-muted">
                    Selesai:{" "}
                    {formatDateId(
                      ("selesai_pada" in order && order.selesai_pada) ||
                        ("diterima_pada" in order && order.diterima_pada) ||
                        ("created_at" in order && order.created_at) ||
                        new Date().toISOString()
                    )}
                  </p>
                  <span className="mt-1.5 inline-block rounded-pil border border-teh/30 bg-teh-muda px-3 py-0.5 text-[11px] font-bold tracking-wide text-teh-tua">
                    LUNAS · SELESAI
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-kartu border border-garis bg-kertas/60 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-muted">Toko Pengelola</p>
                  <p className="mt-0.5 font-bold text-tinta">
                    {("store" in order && order.store?.nama) || "Toko Barokahinn"}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-muted">Kode Pesanan</p>
                  <p className="mt-0.5 font-bold tabular-nums text-tinta">
                    {("kode_pesanan" in order && order.kode_pesanan) ||
                      order.kode ||
                      code}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-muted">Metode Serah</p>
                  <p className="mt-0.5 font-bold text-tinta">
                    {order.serah === "ambil"
                      ? "Ambil di titik ambil"
                      : "Kirim ke alamat pembeli"}
                  </p>
                </div>
              </div>

              <table className="w-full border-collapse rounded-kartu border border-garis text-xs">
                <thead>
                  <tr className="border-b border-garis bg-kertas/80 text-left text-muted">
                    <th className="px-3 py-2.5 font-semibold">Barang</th>
                    <th className="px-3 py-2.5 font-semibold">Jalur</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Harga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-garis/70">
                  {(order.items || []).map((item, idx) => {
                    const itemTitle = String(
                      item.judul ||
                        ("judul_snapshot" in item ? item.judul_snapshot : "") ||
                        "Barang Barokahinn"
                    );
                    const itemPrice = Number(
                      ("harga_snapshot_idr" in item
                        ? item.harga_snapshot_idr
                        : 0) ||
                        ("harga_idr" in item ? item.harga_idr : 0) ||
                        ("harga_rupiah" in item ? item.harga_rupiah : 0) ||
                        ("price_idr" in item ? item.price_idr : 0) ||
                        0
                    );
                    return (
                      <tr key={`print-inv-item-${idx}`}>
                        <td className="px-3 py-2 font-medium text-tinta">
                          {itemTitle}
                        </td>
                        <td className="px-3 py-2 text-muted">
                          {"jalur_snapshot" in item &&
                          item.jalur_snapshot === "charity"
                            ? "Program Charity"
                            : "Operasional"}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-tinta">
                          {formatRupiah(itemPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="space-y-1.5 border-t border-garis pt-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Subtotal barang</span>
                  <span className="tabular-nums font-medium">
                    {formatRupiah(
                      ("subtotal_idr" in order ? order.subtotal_idr : undefined) ??
                        order.total_idr ??
                        0
                    )}
                  </span>
                </div>
                {"ongkir_idr" in order && !!order.ongkir_idr && (
                  <div className="flex justify-between">
                    <span className="text-muted">Ongkos kirim</span>
                    <span className="tabular-nums font-medium">
                      {formatRupiah(order.ongkir_idr)}
                    </span>
                  </div>
                )}
                {"packing_fee_idr" in order && !!order.packing_fee_idr && (
                  <div className="flex justify-between">
                    <span className="text-muted">Biaya kemas</span>
                    <span className="tabular-nums font-medium">
                      {formatRupiah(order.packing_fee_idr)}
                    </span>
                  </div>
                )}
                {"voucher_discount_idr" in order &&
                  !!order.voucher_discount_idr && (
                    <div className="flex justify-between text-teh-tua">
                      <span>Diskon voucher</span>
                      <span className="tabular-nums font-medium">
                        -{formatRupiah(order.voucher_discount_idr)}
                      </span>
                    </div>
                  )}
                <div className="flex justify-between border-t border-garis pt-2 text-sm font-bold text-tinta">
                  <span>Total Dibayar</span>
                  <span className="tabular-nums text-nila">
                    {formatRupiah(order.total_idr || 0)}
                  </span>
                </div>
              </div>

              <div className="rounded-kartu border border-garis bg-kertas/40 p-3 text-[11px] leading-relaxed text-muted">
                Dokumen ini diterbitkan secara elektronik oleh Barokahinn sebagai
                bukti transaksi sah dan tercatat pada buku besar transparansi dana.
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmActionDialog
        visible={pendingConfirm !== null}
        onHide={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (pendingConfirm === "cancel-order") {
            return executeCancelOrder();
          }
          if (pendingConfirm === "confirm-received") {
            return executeConfirmReceived();
          }
        }}
        tone={pendingConfirm === "confirm-received" ? "success" : "danger"}
        icon={
          pendingConfirm === "confirm-received"
            ? "pi pi-check-circle"
            : "pi pi-times-circle"
        }
        title={
          pendingConfirm === "confirm-received"
            ? "Konfirmasi barang sudah diterima?"
            : "Batalkan pesanan ini?"
        }
        description={
          pendingConfirm === "confirm-received"
            ? "Pastikan barang yang kamu terima sudah sesuai sebelum menyelesaikan pesanan."
            : "Pesanan yang belum dibayar akan dibatalkan dan tidak dapat dilanjutkan lagi."
        }
        confirmLabel={
          pendingConfirm === "confirm-received"
            ? "Ya, barang sudah diterima"
            : "Ya, batalkan pesanan"
        }
        cancelLabel={
          pendingConfirm === "confirm-received" ? "Periksa lagi" : "Kembali"
        }
        loading={busy}
      />
    </section>
  );
};
