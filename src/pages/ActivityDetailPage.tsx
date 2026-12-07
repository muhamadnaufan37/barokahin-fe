import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { ProgressBar } from "primereact/progressbar";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import { showToast } from "../components/AppToast";
import { createIdempotencyKey, publicApi, resolveMediaUrl } from "../services/publicApi";
import {
  ProgramDonationResult,
  PublicActivityDetail,
  PublicActivityExpense,
} from "../types";
import { formatDateId, formatRupiah } from "../utils/format";
import { payWithMidtrans } from "../utils/midtrans";

const DONATION_PRESETS = [25000, 50000, 100000, 250000];

const CORE_BANKS: Array<{
  value: "bca" | "bni" | "bri" | "permata" | "mandiri" | "cimb";
  label: string;
  badge: string;
  color: string;
}> = [
  { value: "bca", label: "BCA VA", badge: "BCA", color: "bg-[#005BAC] text-white" },
  { value: "bni", label: "BNI VA", badge: "BNI", color: "bg-[#F15A22] text-white" },
  { value: "bri", label: "BRI VA", badge: "BRI", color: "bg-[#00529C] text-white" },
  { value: "mandiri", label: "Mandiri", badge: "MDR", color: "bg-[#003D79] text-[#FFB81C]" },
  { value: "cimb", label: "CIMB Niaga", badge: "CIMB", color: "bg-[#790008] text-white" },
  { value: "permata", label: "Permata", badge: "PRM", color: "bg-[#006838] text-white" },
];

const CORE_EWALLETS: Array<{
  value: "gopay" | "shopeepay";
  label: string;
  badge: string;
  color: string;
}> = [
  { value: "gopay", label: "GoPay", badge: "GOPAY", color: "bg-[#00AED6] text-white" },
  { value: "shopeepay", label: "ShopeePay", badge: "SPAY", color: "bg-[#EE4D2D] text-white" },
];

export const ActivityDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [activity, setActivity] = useState<PublicActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [amountIdr, setAmountIdr] = useState<number>(50000);
  const [donateMode, setDonateMode] = useState<"snap" | "core_api">("snap");
  const [coreMethod, setCoreMethod] = useState<"qris" | "va" | "ewallet">("qris");
  const [coreBank, setCoreBank] = useState<
    "bca" | "bni" | "bri" | "permata" | "mandiri" | "cimb"
  >("bca");
  const [coreEwallet, setCoreEwallet] = useState<"gopay" | "shopeepay">("gopay");
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [anonim, setAnonim] = useState(false);
  const [pesanDoa, setPesanDoa] = useState("");
  const [donating, setDonating] = useState(false);
  const [donateError, setDonateError] = useState<string | null>(null);
  const [donationResult, setDonationResult] =
    useState<ProgramDonationResult | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await publicApi.getActivityBySlug(slug);
        if (!active) return;
        setActivity(data);
        document.title = `${data.judul} · Transparansi Dana Barokahinn`;
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Kegiatan tidak ditemukan."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, [slug]);

  const startDonationPolling = (donationUuid: string) => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
    }
    const pollOnce = async () => {
      try {
        const latest = await publicApi.getProgramDonationStatus(donationUuid);
        setDonationResult((prev) => ({ ...(prev || {}), ...latest }));
        if (latest.status === "paid") {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          showToast({
            severity: "success",
            summary: "Donasi diterima",
            detail: "Terima kasih, donasi Anda sudah masuk ke dana program.",
          });
          if (slug) {
            const refreshed = await publicApi.getActivityBySlug(slug);
            setActivity(refreshed);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    };
    void pollOnce();
    pollTimerRef.current = window.setInterval(() => {
      void pollOnce();
    }, 3500);
  };

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    if (amountIdr < 10000) {
      setDonateError("Nominal donasi minimal Rp10.000.");
      return;
    }
    setDonateError(null);
    setDonating(true);
    try {
      const res = await publicApi.donateToProgram(
        slug,
        {
          amount_idr: amountIdr,
          mode: donateMode,
          donor_name: anonim ? undefined : donorName.trim() || undefined,
          donor_email: donorEmail.trim() || undefined,
          donor_phone: donorPhone.trim() || undefined,
          anonim,
          pesan_doa: pesanDoa.trim() || undefined,
          ...(donateMode === "core_api"
            ? {
                metode: coreMethod,
                ...(coreMethod === "va" ? { bank: coreBank } : {}),
                ...(coreMethod === "ewallet"
                  ? { ewallet_provider: coreEwallet }
                  : {}),
              }
            : {}),
        },
        createIdempotencyKey()
      );
      setDonationResult(res);
      startDonationPolling(res.uuid);

      if (donateMode === "snap" && (res.snap_token || res.payment_url)) {
        await payWithMidtrans(
          {
            status: res.status || "pending",
            metode: "snap",
            snap_token: res.snap_token,
            payment_url: res.payment_url,
            redirect_url: res.redirect_url,
            client_key: res.client_key,
          },
          {
            onSettled: () => startDonationPolling(res.uuid),
            onPending: () => startDonationPolling(res.uuid),
          }
        );
      }
    } catch (err) {
      setDonateError(
        err instanceof Error ? err.message : "Gagal memproses donasi program."
      );
    } finally {
      setDonating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton width="16rem" height="1.5rem" />
        <Skeleton height="12rem" borderRadius="12px" />
        <Skeleton height="16rem" borderRadius="12px" />
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-kartu-besar border border-garis bg-putih p-8 text-center">
        <h1 className="font-display text-lg font-bold text-tinta">
          Kegiatan tidak ditemukan
        </h1>
        {error && <Message severity="error" text={error} className="w-full" />}
        <Link
          to="/kegiatan"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-pil bg-nila px-5 py-2.5 text-sm font-semibold text-putih"
        >
          Kembali ke daftar kegiatan
        </Link>
      </div>
    );
  }

  const pct =
    activity.target_dana > 0
      ? Math.min(
          100,
          Math.round(
            (activity.dana_terkumpul_rupiah / activity.target_dana) * 100
          )
        )
      : 0;
  const totalPenggunaan = activity.total_penggunaan_rupiah ?? 0;
  const sisaDana = Math.max(0, activity.dana_terkumpul_rupiah - totalPenggunaan);

  return (
    <div className="space-y-8">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-muted"
      >
        <Link to="/" className="hover:text-nila">
          Beranda
        </Link>
        <span>/</span>
        <Link to="/kegiatan" className="hover:text-nila">
          Kegiatan & Dana
        </Link>
        <span>/</span>
        <span className="font-medium text-tinta">{activity.judul}</span>
      </nav>

      {/* Header & Progress */}
      <section className="rounded-kartu-besar border border-garis bg-putih p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <Tag
            value={activity.status === "aktif" ? "Kegiatan aktif" : "Selesai"}
            severity={activity.status === "aktif" ? "success" : "secondary"}
            rounded
            className="px-3 py-1 text-xs"
          />
          {activity.periode && (
            <span className="text-xs font-medium text-muted">
              Periode: {activity.periode}
            </span>
          )}
        </div>

        <h1 className="font-display mt-3 text-2xl font-bold text-tinta sm:text-3xl">
          {activity.judul}
        </h1>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-tinta">
          {activity.deskripsi}
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="rounded-kartu bg-teh-muda p-4">
            <p className="text-xs font-medium text-teh-tua">Dana terkumpul</p>
            <p className="font-display tabular-nums mt-1 text-lg font-bold text-teh-tua">
              {formatRupiah(activity.dana_terkumpul_rupiah)}
            </p>
          </div>
          <div className="rounded-kartu bg-kertas p-4">
            <p className="text-xs font-medium text-muted">Target dana</p>
            <p className="font-display tabular-nums mt-1 text-lg font-bold text-tinta">
              {formatRupiah(activity.target_dana)}
            </p>
          </div>
          <div className="rounded-kartu bg-kertas p-4">
            <p className="text-xs font-medium text-muted">Dana digunakan</p>
            <p className="font-display tabular-nums mt-1 text-lg font-bold text-nila">
              {formatRupiah(totalPenggunaan)}
            </p>
          </div>
          <div className="rounded-kartu bg-kertas p-4">
            <p className="text-xs font-medium text-muted">Saldo tersisa</p>
            <p className="font-display tabular-nums mt-1 text-lg font-bold text-tinta">
              {formatRupiah(sisaDana)}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>Progres pencapaian target</span>
            <span className="tabular-nums font-semibold text-teh-tua">
              {pct}% ({formatRupiah(activity.dana_terkumpul_rupiah)} /{" "}
              {formatRupiah(activity.target_dana)})
            </span>
          </div>
          <ProgressBar value={pct} showValue={false} className="h-3" />
        </div>
      </section>

      {/* Laporan Penggunaan Dana */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-tinta sm:text-xl">
          Laporan penggunaan dana
        </h2>
        <div
          role="region"
          tabIndex={0}
          aria-label="Laporan penggunaan dana"
          className="overflow-x-auto rounded-kartu border border-garis bg-putih"
        >
          <DataTable
            value={activity.laporan_penggunaan}
            dataKey="uuid"
            emptyMessage="Belum ada rincian pengeluaran yang dipublikasikan untuk kegiatan ini."
            stripedRows
            size="small"
          >
            <Column
              field="tanggal"
              header="Tanggal"
              body={(row: PublicActivityExpense) => formatDateId(row.tanggal)}
            />
            <Column
              field="pos"
              header="Pos penggunaan"
              body={(row: PublicActivityExpense) => (
                <span className="font-semibold text-tinta">{row.pos}</span>
              )}
            />
            <Column
              field="keterangan"
              header="Keterangan"
              body={(row: PublicActivityExpense) => row.keterangan || "-"}
            />
            <Column
              field="nominal_rupiah"
              header="Nominal"
              align="right"
              body={(row: PublicActivityExpense) => (
                <span className="tabular-nums font-semibold text-nila">
                  {formatRupiah(row.nominal_rupiah)}
                </span>
              )}
            />
          </DataTable>
        </div>
      </section>

      {/* Donasi Uang Langsung ke Program */}
      {activity.status === "aktif" && (
        <section className="rounded-kartu-besar border border-garis bg-putih p-6 sm:p-8 space-y-5">
          <div>
            <Tag
              value="Donasi Uang Langsung"
              severity="success"
              rounded
              className="px-3 py-1 text-xs"
            />
            <h2 className="font-display mt-2 text-lg font-bold text-tinta sm:text-xl">
              Berdonasi Langsung ke Program Ini
            </h2>
            <p className="mt-1 text-xs text-muted">
              Dana donasi masuk langsung ke dompet program charity tanpa perlu membeli barang.
            </p>
          </div>

          {donateError && (
            <Message
              severity="error"
              text={donateError}
              className="w-full justify-start"
            />
          )}

          {donationResult?.status === "paid" ? (
            <Message
              severity="success"
              className="w-full justify-start"
              content={
                <div className="space-y-1 text-sm">
                  <p className="font-bold">
                    Alhamdulillah, donasi {formatRupiah(donationResult.amount_idr || amountIdr)} telah lunas.
                  </p>
                  <p className="text-xs">
                    Dana otomatis masuk ke program dan total dana terkumpul telah diperbarui.
                  </p>
                </div>
              }
            />
          ) : (
            <form onSubmit={(e) => void handleDonate(e)} className="space-y-5">
              {/* Preset Nominal */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-tinta">
                  Pilih atau masukkan nominal donasi
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {DONATION_PRESETS.map((preset) => {
                    const active = amountIdr === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountIdr(preset)}
                        className={`min-h-[44px] rounded-kontrol border px-3 py-2 text-sm font-semibold transition ${active
                          ? "border-nila bg-nila-muda/45 text-nila ring-2 ring-nila/15"
                          : "border-garis bg-putih text-tinta hover:bg-kertas"
                          }`}
                      >
                        {formatRupiah(preset)}
                      </button>
                    );
                  })}
                </div>
                <InputText
                  type="number"
                  min={10000}
                  step={1000}
                  value={String(amountIdr)}
                  onChange={(e) => setAmountIdr(Number(e.target.value) || 0)}
                  placeholder="Nominal custom (min Rp10.000)"
                  className="w-full"
                />
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-tinta">
                  Pilih metode pembayaran
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setDonateMode("snap")}
                    className={`flex min-h-[52px] items-center gap-2.5 rounded-kartu border p-3 text-left transition ${donateMode === "snap"
                      ? "border-nila bg-nila-muda/40 ring-2 ring-nila/15"
                      : "border-garis bg-putih hover:bg-kertas"
                      }`}
                  >
                    <span className="inline-flex h-8 w-11 shrink-0 items-center justify-center rounded-md bg-nila text-[10px] font-extrabold text-white">
                      SNAP
                    </span>
                    <span className="text-xs font-bold text-tinta">Midtrans</span>
                  </button>

                  {(
                    [
                      { key: "qris", label: "QRIS", badge: "QRIS", color: "bg-[#E11D48] text-white" },
                      { key: "va", label: "Virtual Account", badge: "VA", color: "bg-[#1668B0] text-white" },
                      { key: "ewallet", label: "E-Wallet", badge: "PAY", color: "bg-[#00AED6] text-white" },
                    ] as const
                  ).map((item) => {
                    const active =
                      donateMode === "core_api" && coreMethod === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setDonateMode("core_api");
                          setCoreMethod(item.key);
                        }}
                        className={`flex min-h-[52px] items-center gap-2.5 rounded-kartu border p-3 text-left transition ${active
                          ? "border-nila bg-nila-muda/40 ring-2 ring-nila/15"
                          : "border-garis bg-putih hover:bg-kertas"
                          }`}
                      >
                        <span
                          className={`inline-flex h-8 w-11 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${item.color}`}
                        >
                          {item.badge}
                        </span>
                        <span className="text-xs font-bold text-tinta">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {donateMode === "core_api" && coreMethod === "va" && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {CORE_BANKS.map((bank) => (
                      <button
                        key={bank.value}
                        type="button"
                        onClick={() => setCoreBank(bank.value)}
                        className={`flex min-h-[44px] items-center gap-2 rounded-kontrol border px-3 py-2 text-left text-xs font-semibold ${coreBank === bank.value
                          ? "border-nila bg-nila-muda/40 text-nila"
                          : "border-garis bg-putih text-tinta"
                          }`}
                      >
                        <span
                          className={`inline-flex h-6 w-10 shrink-0 items-center justify-center rounded text-[10px] font-extrabold ${bank.color}`}
                        >
                          {bank.badge}
                        </span>
                        <span>{bank.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {donateMode === "core_api" && coreMethod === "ewallet" && (
                  <div className="grid grid-cols-2 gap-2">
                    {CORE_EWALLETS.map((ew) => (
                      <button
                        key={ew.value}
                        type="button"
                        onClick={() => setCoreEwallet(ew.value)}
                        className={`flex min-h-[44px] items-center gap-2 rounded-kontrol border px-3 py-2 text-left text-xs font-semibold ${coreEwallet === ew.value
                          ? "border-nila bg-nila-muda/40 text-nila"
                          : "border-garis bg-putih text-tinta"
                          }`}
                      >
                        <span
                          className={`inline-flex h-6 w-11 shrink-0 items-center justify-center rounded text-[10px] font-extrabold ${ew.color}`}
                        >
                          {ew.badge}
                        </span>
                        <span>{ew.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Data Donatur Opsional */}
              <div className="grid gap-3 sm:grid-cols-3">
                <InputText
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="Nama donatur (opsional)"
                  disabled={anonim}
                />
                <InputText
                  type="email"
                  value={donorEmail}
                  onChange={(e) => setDonorEmail(e.target.value)}
                  placeholder="Email (opsional)"
                />
                <InputText
                  type="tel"
                  value={donorPhone}
                  onChange={(e) => setDonorPhone(e.target.value)}
                  placeholder="No. HP (opsional)"
                />
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  inputId="donate-anonim"
                  checked={anonim}
                  onChange={(e) => setAnonim(!!e.checked)}
                />
                <label
                  htmlFor="donate-anonim"
                  className="cursor-pointer text-xs text-tinta"
                >
                  Sembunyikan nama saya (Hamba Allah / Anonim)
                </label>
              </div>

              <InputTextarea
                rows={2}
                autoResize
                value={pesanDoa}
                onChange={(e) => setPesanDoa(e.target.value)}
                placeholder="Pesan doa atau dukungan untuk program (opsional)"
                className="w-full"
              />

              <Button
                type="submit"
                label={donating ? "Memproses donasi..." : `Donasi ${formatRupiah(amountIdr)}`}
                icon="pi pi-heart"
                loading={donating}
                disabled={donating}
                className="min-h-[44px]"
              />
            </form>
          )}

          {donationResult && donationResult.status !== "paid" && (
            <div className="space-y-3 rounded-kartu border border-kunyit bg-kunyit-muda/40 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-tinta">
                  Menunggu Pembayaran ({donationResult.order_id || donationResult.uuid})
                </p>
                <Button
                  type="button"
                  label="Cek Status"
                  icon="pi pi-refresh"
                  outlined
                  size="small"
                  onClick={() => startDonationPolling(donationResult.uuid)}
                />
              </div>
              {donationResult.qr_url && (
                <img
                  src={donationResult.qr_url}
                  alt="QRIS Donasi Program"
                  width={200}
                  height={200}
                  className="rounded-lg border border-garis bg-putih p-2"
                />
              )}
              {donationResult.payment_instructions?.va_number && (
                <p className="text-xs font-semibold text-tinta">
                  Nomor VA ({donationResult.payment_instructions.bank?.toUpperCase() || coreBank.toUpperCase()}):{" "}
                  <code className="rounded bg-putih px-2 py-0.5">
                    {donationResult.payment_instructions.va_number}
                  </code>
                </p>
              )}
              {donationResult.payment_url && (
                <a
                  href={donationResult.payment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-pil bg-nila px-4 py-2 text-xs font-semibold text-white"
                >
                  Buka Halaman Pembayaran
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* Dokumentasi Kegiatan */}
      {activity.media.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-tinta sm:text-xl">
            Dokumentasi kegiatan
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activity.media.map((m) => (
              <figure
                key={m.uuid}
                className="overflow-hidden rounded-kartu border border-garis bg-putih"
              >
                <div className="aspect-[4/3] w-full bg-kertas">
                  {m.tipe === "video" ? (
                    <video
                      src={resolveMediaUrl(m.url) || undefined}
                      controls
                      preload="none"
                      className="h-full w-full bg-tinta object-contain"
                    />
                  ) : (
                    <img
                      src={resolveMediaUrl(m.url) || ""}
                      alt={m.alt || m.keterangan || activity.judul}
                      width={640}
                      height={480}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                {m.keterangan && (
                  <figcaption className="p-3 text-xs text-muted">
                    {m.keterangan}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
