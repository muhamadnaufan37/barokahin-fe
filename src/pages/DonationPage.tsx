import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { AdministrativeRegionPicker } from "../components/AdministrativeRegionPicker";
import { showToast } from "../components/AppToast";
import { ApiClientError, createIdempotencyKey, publicApi, resolveMediaUrl } from "../services/publicApi";
import { DonationRequestResult } from "../types";
import { downloadDonationReceiptPdf } from "../utils/donationPdf";

const MAX_FOTOS = 3;
const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_FOTO_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

type DonationFieldErrors = Partial<
  Record<
    | "nama_donatur"
    | "no_hp"
    | "ringkasan_barang"
    | "fotos"
    | "wilayah"
    | "alamat_singkat"
    | "perkiraan_jumlah"
    | "catatan",
    string
  >
>;

const TRACK_STEPS = [
  { key: "diajukan", label: "Diajukan" },
  { key: "dijadwalkan", label: "Dijadwalkan" },
  { key: "diambil", label: "Diambil" },
  { key: "selesai", label: "Selesai" },
];

const extractWilayahPart = (part: unknown): string | null => {
  if (!part) return null;
  if (typeof part === "string") return part;
  if (typeof part === "object") {
    const obj = part as Record<string, unknown>;
    const val = obj.nama ?? obj.name ?? obj.label ?? obj.full_name;
    return typeof val === "string" && val.trim() ? val.trim() : null;
  }
  return null;
};

const formatWilayahLabel = (
  result: DonationRequestResult
): string => {
  if (typeof result.wilayah_lengkap === "string" && result.wilayah_lengkap) {
    return result.wilayah_lengkap;
  }
  const wilayah = result.wilayah;
  if (!wilayah) return "-";
  if (typeof wilayah === "string") return wilayah;
  if (typeof wilayah.lengkap === "string" && wilayah.lengkap) {
    return wilayah.lengkap;
  }
  const hierarchy = [
    extractWilayahPart(wilayah.kelurahan),
    extractWilayahPart(wilayah.kecamatan),
    extractWilayahPart(wilayah.kabkota),
    extractWilayahPart(wilayah.provinsi),
  ].filter((v): v is string => Boolean(v));
  if (hierarchy.length > 0) return hierarchy.join(", ");
  return wilayah.full_name || wilayah.nama || "-";
};

export const DonationPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"ajukan" | "lacak">("ajukan");

  const [namaDonatur, setNamaDonatur] = useState("");
  const [noHp, setNoHp] = useState("");
  const [ringkasanBarang, setRingkasanBarang] = useState("");
  const [fotos, setFotos] = useState<File[]>([]);
  const [fotoPreviews, setFotoPreviews] = useState<string[]>([]);
  const [regionCodes, setRegionCodes] = useState<string[]>([]);
  const [alamatSingkat, setAlamatSingkat] = useState("");
  const [perkiraanJumlah, setPerkiraanJumlah] = useState<number>(1);
  const [catatan, setCatatan] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<DonationFieldErrors>({});
  const [result, setResult] = useState<DonationRequestResult | null>(null);

  const [trackCode, setTrackCode] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedResult, setTrackedResult] =
    useState<DonationRequestResult | null>(null);

  useEffect(() => {
    document.title = "Ajukan Donasi Barang · Barokahinn";
  }, []);

  useEffect(() => {
    const urls = fotos.map((file) => URL.createObjectURL(file));
    setFotoPreviews(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [fotos]);

  const handleFotoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files || []);
    event.target.value = "";
    if (!incoming.length) return;

    const validIncoming: File[] = [];
    for (const file of incoming) {
      if (!ALLOWED_FOTO_TYPES.has(file.type.toLowerCase())) {
        setFieldErrors((prev) => ({
          ...prev,
          fotos: "Format foto harus JPG, JPEG, PNG, atau WEBP.",
        }));
        continue;
      }
      if (file.size > MAX_FOTO_BYTES) {
        setFieldErrors((prev) => ({
          ...prev,
          fotos: "Ukuran tiap foto maksimal 5 MB.",
        }));
        continue;
      }
      validIncoming.push(file);
    }

    if (!validIncoming.length) return;

    setFotos((prev) => {
      const merged = [...prev, ...validIncoming].slice(0, MAX_FOTOS);
      if (prev.length + validIncoming.length > MAX_FOTOS) {
        showToast({
          severity: "warn",
          summary: "Maksimal 3 foto",
          detail: "Hanya 3 foto pertama yang dilampirkan.",
        });
      }
      return merged;
    });
    setFieldErrors((prev) => ({ ...prev, fotos: undefined }));
  };

  const removeFoto = (index: number) => {
    setFotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validateForm = (): boolean => {
    const nextErrors: DonationFieldErrors = {};

    if (namaDonatur.trim().length < 2) {
      nextErrors.nama_donatur = "Nama donatur minimal 2 karakter.";
    }
    const cleanedPhone = noHp.replace(/[\s-]/g, "");
    if (!cleanedPhone) {
      nextErrors.no_hp = "Nomor HP / WhatsApp wajib diisi.";
    } else if (!/^(\+?62|0)8\d{7,12}$/.test(cleanedPhone)) {
      nextErrors.no_hp =
        "Masukkan nomor HP/WhatsApp yang valid (contoh: 081234567890).";
    }
    if (ringkasanBarang.trim().length < 3) {
      nextErrors.ringkasan_barang = "Ringkasan barang minimal 3 karakter.";
    }
    if (fotos.length < 1 || fotos.length > MAX_FOTOS) {
      nextErrors.fotos = "Lampirkan minimal 1 foto barang (maksimal 3 foto).";
    }
    if (!regionCodes[0]) {
      nextErrors.wilayah = "Pilih wilayah Anda terlebih dahulu.";
    }
    if (alamatSingkat.trim().length < 5) {
      nextErrors.alamat_singkat = "Alamat singkat minimal 5 karakter.";
    }
    if (perkiraanJumlah < 1 || perkiraanJumlah > 100) {
      nextErrors.perkiraan_jumlah = "Perkiraan jumlah harus antara 1 sampai 100.";
    }
    if (catatan.trim().length > 500) {
      nextErrors.catatan = "Catatan maksimal 500 karakter.";
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const response = await publicApi.createDonationRequest(
        {
          nama_donatur: namaDonatur.trim(),
          no_hp: noHp.replace(/[\s-]/g, ""),
          ringkasan_barang: ringkasanBarang.trim(),
          fotos,
          province_code: regionCodes[0] || undefined,
          regency_code: regionCodes[1] || undefined,
          district_code: regionCodes[2] || undefined,
          village_code: regionCodes[3] || undefined,
          alamat_singkat: alamatSingkat.trim(),
          perkiraan_jumlah: perkiraanJumlah || 1,
          catatan: catatan.trim() || undefined,
        },
        createIdempotencyKey()
      );
      setResult(response);
      setTrackCode(response.kode_pengajuan || response.kode_barang || "");
      showToast({
        severity: "success",
        summary: "Pengajuan donasi diterima",
        detail: `Kode pengajuan ${response.kode_pengajuan || response.kode_barang} berhasil dibuat.`,
      });
      void triggerPdfDownload(response);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(
          err instanceof Error ? err.message : "Pengajuan donasi gagal dikirim."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    const code = (overrideCode ?? trackCode).trim();
    if (!code) {
      setTrackError("Masukkan kode pengajuan donasi.");
      return;
    }
    setTracking(true);
    setTrackError(null);
    try {
      const data = await publicApi.getDonationRequestStatus(code);
      setTrackedResult(data);
    } catch (err) {
      setTrackedResult(null);
      setTrackError(
        err instanceof Error
          ? err.message
          : "Kode pengajuan donasi tidak ditemukan."
      );
    } finally {
      setTracking(false);
    }
  };

  const triggerPdfDownload = async (targetResult: DonationRequestResult) => {
    setDownloadingPdf(true);
    try {
      await downloadDonationReceiptPdf({
        result: targetResult,
        namaDonatur: namaDonatur.trim(),
        noHp: noHp.replace(/[\s-]/g, ""),
        ringkasanBarang: ringkasanBarang.trim(),
        alamatSingkat: alamatSingkat.trim(),
        perkiraanJumlah: perkiraanJumlah || 1,
        catatan: catatan.trim() || undefined,
        localFotos: fotos,
      });
      showToast({
        severity: "info",
        summary: "Bukti PDF siap",
        detail: `Bukti pengajuan ${targetResult.kode_pengajuan || targetResult.kode_barang} telah diunduh.`,
      });
    } catch {
      showToast({
        severity: "warn",
        summary: "Gagal mengunduh PDF",
        detail: "Silakan klik tombol Unduh Bukti PDF untuk mencoba lagi.",
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const resetForm = () => {
    setResult(null);
    setError(null);
    setFieldErrors({});
    setRingkasanBarang("");
    setFotos([]);
    setAlamatSingkat("");
    setPerkiraanJumlah(1);
    setCatatan("");
  };

  const activeTrackIdx = trackedResult
    ? TRACK_STEPS.findIndex(
      (step) => step.key === trackedResult.status?.toLowerCase()
    )
    : -1;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-muted"
      >
        <Link to="/" className="hover:text-nila">
          Beranda
        </Link>
        <span>/</span>
        <span className="font-medium text-tinta">Barokahinn Barang</span>
      </nav>

      {/* Header + Mode Switcher */}
      <section className="rounded-kartu-besar border border-garis bg-putih p-6 sm:p-8">
        <Tag
          value="Barokahinn Barang"
          severity="warning"
          rounded
          className="px-3 py-1 text-xs"
        />
        <h1 className="font-display mt-3 text-2xl font-bold text-tinta sm:text-3xl">
          Salurkan Barang Layak Pakai ke Koordinator Terdekat
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Cukup isi data ringkas dan lampirkan 1–3 foto barang di bawah ini. Sistem otomatis meneruskan pengajuan Anda ke Koordinator wilayah terdekat, dan seluruh detail barang akan dilengkapi saat penjemputan.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            type="button"
            label="Ajukan Barang"
            icon="pi pi-heart"
            outlined={activeTab !== "ajukan"}
            size="small"
            className="min-h-[44px]"
            onClick={() => setActiveTab("ajukan")}
          />
          <Button
            type="button"
            label="Lacak Status Pengajuan"
            icon="pi pi-search"
            outlined={activeTab !== "lacak"}
            size="small"
            className="min-h-[44px]"
            onClick={() => setActiveTab("lacak")}
          />
        </div>
      </section>

      {activeTab === "ajukan" ? (
        result ? (
          <section className="rounded-kartu-besar border border-teh bg-putih p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teh-muda text-teh">
                <i className="pi pi-check-circle text-xl" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-tinta">
                  Pengajuan Donasi Barang Terkirim
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Simpan kode pengajuan berikut untuk memantau status penjemputan dari Koordinator.
                </p>
              </div>
            </div>

            <div className="grid gap-4 rounded-kartu border border-garis bg-kertas p-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">Kode Pengajuan</p>
                <p className="font-display mt-1 text-2xl font-bold text-nila">
                  {result.kode_pengajuan || result.kode_barang}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Status</p>
                <Tag
                  value={result.status || "diajukan"}
                  severity="success"
                  className="mt-1 uppercase"
                />
              </div>
              {result.koordinator_wilayah && (
                <div className="sm:col-span-2 border-t border-garis pt-3">
                  <p className="text-xs text-muted">Koordinator Wilayah Terdekat</p>
                  <p className="mt-0.5 text-sm font-bold text-tinta">
                    {result.koordinator_wilayah.nama_toko || "Koordinator Barokahinn"}
                  </p>
                  {result.koordinator_wilayah.area_publik && (
                    <p className="text-xs text-muted">
                      {result.koordinator_wilayah.area_publik}
                    </p>
                  )}
                </div>
              )}
              {(result.foto_urls?.length || fotoPreviews.length > 0) && (
                <div className="sm:col-span-2 border-t border-garis pt-3">
                  <p className="mb-2 text-xs text-muted">Foto Barang Terlampir</p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(result.foto_urls?.length ? result.foto_urls : fotoPreviews).map(
                      (url, idx) => {
                        const resolved = resolveMediaUrl(url) || url;
                        const fallback = fotoPreviews[idx];
                        return (
                          <img
                            key={`${url}-${idx}`}
                            src={resolved}
                            alt={`Foto donasi ${idx + 1}`}
                            width={160}
                            height={120}
                            onError={(event) => {
                              const img = event.currentTarget;
                              if (fallback && img.src !== fallback) {
                                img.src = fallback;
                              }
                            }}
                            className="aspect-[4/3] w-full rounded-lg border border-garis bg-putih object-cover"
                          />
                        );
                      }
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 border-t border-garis pt-4 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                type="button"
                label={downloadingPdf ? "Membuat PDF..." : "Unduh Bukti PDF"}
                icon="pi pi-file-pdf"
                size="small"
                className="min-h-[44px] w-full sm:w-auto"
                loading={downloadingPdf}
                disabled={downloadingPdf}
                onClick={() => void triggerPdfDownload(result)}
              />
              <Button
                type="button"
                label="Lacak Pengajuan"
                icon="pi pi-search"
                outlined
                size="small"
                className="min-h-[44px] w-full sm:w-auto"
                onClick={() => {
                  const code = result.kode_pengajuan || result.kode_barang || "";
                  setTrackCode(code);
                  setActiveTab("lacak");
                  void handleTrack(undefined, code);
                }}
              />
              <Button
                type="button"
                label="Ajukan Barang Lain"
                icon="pi pi-plus"
                severity="secondary"
                outlined
                size="small"
                className="min-h-[44px] w-full sm:w-auto"
                onClick={resetForm}
              />
              <Button
                type="button"
                label="Lihat Katalog"
                icon="pi pi-shopping-bag"
                severity="secondary"
                text
                size="small"
                className="min-h-[44px] w-full sm:ml-auto sm:w-auto"
                onClick={() => navigate("/katalog")}
              />
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="form-card space-y-5"
            noValidate
          >
            {error && (
              <Message
                severity="error"
                text={error}
                className="w-full justify-start"
              />
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="form-field">
                <label htmlFor="donasi-nama">
                  Nama Donatur <span className="text-bahaya">*</span>
                </label>
                <InputText
                  id="donasi-nama"
                  value={namaDonatur}
                  onChange={(e) => setNamaDonatur(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className="w-full"
                />
                {fieldErrors.nama_donatur && (
                  <small className="text-xs text-bahaya">
                    {fieldErrors.nama_donatur}
                  </small>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="donasi-hp">
                  No. HP / WhatsApp <span className="text-bahaya">*</span>
                </label>
                <InputText
                  id="donasi-hp"
                  type="tel"
                  value={noHp}
                  onChange={(e) => setNoHp(e.target.value)}
                  placeholder="081234567890"
                  className="w-full"
                />
                {fieldErrors.no_hp && (
                  <small className="text-xs text-bahaya">
                    {fieldErrors.no_hp}
                  </small>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="donasi-ringkasan">
                Ringkasan Barang <span className="text-bahaya">*</span>
              </label>
              <InputText
                id="donasi-ringkasan"
                value={ringkasanBarang}
                onChange={(e) => setRingkasanBarang(e.target.value)}
                placeholder="Contoh: 2 dus pakaian layak pakai & 1 set buku anak"
                className="w-full"
              />
              {fieldErrors.ringkasan_barang && (
                <small className="text-xs text-bahaya">
                  {fieldErrors.ringkasan_barang}
                </small>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="donasi-fotos"
                  className="text-sm font-semibold text-tinta"
                >
                  Foto Barang (1–3 foto) <span className="text-bahaya">*</span>
                </label>
                <span className="text-xs text-muted">
                  {fotos.length}/{MAX_FOTOS} foto · JPG/PNG/WEBP maks 5 MB
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {fotoPreviews.map((previewUrl, idx) => (
                  <div
                    key={previewUrl}
                    className="relative overflow-hidden rounded-kartu border border-garis bg-kertas"
                  >
                    <img
                      src={previewUrl}
                      alt={`Preview foto barang ${idx + 1}`}
                      width={200}
                      height={150}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeFoto(idx)}
                      aria-label={`Hapus foto ${idx + 1}`}
                      className="absolute right-1.5 top-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-tinta/80 text-white hover:bg-bahaya"
                    >
                      <i className="pi pi-times text-xs" aria-hidden="true" />
                    </button>
                  </div>
                ))}

                {fotos.length < MAX_FOTOS && (
                  <label
                    htmlFor="donasi-fotos"
                    className="flex aspect-[4/3] min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-kartu border-2 border-dashed border-garis bg-kertas/60 p-3 text-center text-xs font-medium text-muted transition hover:border-nila hover:text-nila"
                  >
                    <i className="pi pi-camera text-lg" aria-hidden="true" />
                    <span>Tambah foto</span>
                    <input
                      id="donasi-fotos"
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      multiple
                      onChange={handleFotoSelect}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              {fieldErrors.fotos && (
                <small className="block text-xs text-bahaya">
                  {fieldErrors.fotos}
                </small>
              )}
            </div>

            <div className="space-y-1">
              <AdministrativeRegionPicker
                value={regionCodes}
                label="Wilayah Penjemputan / Pengantaran *"
                onChange={(codes) => setRegionCodes(codes)}
              />
              {fieldErrors.wilayah && (
                <small className="block text-xs text-bahaya">
                  {fieldErrors.wilayah}
                </small>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="donasi-alamat">
                Alamat Singkat <span className="text-bahaya">*</span>
              </label>
              <InputText
                id="donasi-alamat"
                value={alamatSingkat}
                onChange={(e) => setAlamatSingkat(e.target.value)}
                placeholder="Contoh: Jl. Melati No. 12, dekat masjid"
                className="w-full"
              />
              {fieldErrors.alamat_singkat && (
                <small className="text-xs text-bahaya">
                  {fieldErrors.alamat_singkat}
                </small>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="form-field">
                <label htmlFor="donasi-jumlah">Perkiraan Jumlah (Opsional)</label>
                <InputText
                  id="donasi-jumlah"
                  type="number"
                  min={1}
                  max={100}
                  value={String(perkiraanJumlah)}
                  onChange={(e) =>
                    setPerkiraanJumlah(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full"
                />
                {fieldErrors.perkiraan_jumlah && (
                  <small className="text-xs text-bahaya">
                    {fieldErrors.perkiraan_jumlah}
                  </small>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="donasi-catatan">Catatan Tambahan (Opsional)</label>
                <InputTextarea
                  id="donasi-catatan"
                  rows={2}
                  autoResize
                  maxLength={500}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Bisa dijemput sore setelah jam 16.00"
                  className="w-full"
                />
                {fieldErrors.catatan && (
                  <small className="text-xs text-bahaya">
                    {fieldErrors.catatan}
                  </small>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-garis pt-4">
              <p className="text-xs text-muted">
                Nomor HP Anda hanya digunakan oleh koordinator untuk koordinasi penjemputan.
              </p>
              <Button
                type="submit"
                label={submitting ? "Mengirim..." : "Kirim Pengajuan Donasi"}
                icon="pi pi-send"
                loading={submitting}
                disabled={submitting}
                className="min-h-[44px]"
              />
            </div>
          </form>
        )
      ) : (
        <section className="form-card space-y-5">
          <div>
            <h2 className="text-lg font-bold text-tinta">
              Lacak Status Pengajuan Barokahinn Barang
            </h2>
            <p className="mt-1 text-xs text-muted">
              Masukkan kode pengajuan untuk melihat progres koordinasi penjemputan tanpa menampilkan data pribadi donatur.
            </p>
          </div>

          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={(e) => void handleTrack(e)}
          >
            <InputText
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Contoh: DON-20261207-XXXX"
              className="w-full flex-1"
            />
            <Button
              type="submit"
              label={tracking ? "Mencari..." : "Lacak Status"}
              icon="pi pi-search"
              loading={tracking}
              disabled={tracking}
              className="min-h-[44px]"
            />
          </form>

          {trackError && (
            <Message
              severity="error"
              text={trackError}
              className="w-full justify-start"
            />
          )}

          {trackedResult && (
            <div className="space-y-4 rounded-kartu border border-garis bg-kertas/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-muted">Kode Pengajuan</p>
                  <p className="text-base font-bold text-tinta">
                    {trackedResult.kode_pengajuan || trackedResult.kode_barang}
                  </p>
                </div>
                <Tag
                  value={trackedResult.status}
                  severity="info"
                  className="uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TRACK_STEPS.map((step, idx) => {
                  const done = activeTrackIdx >= idx;
                  return (
                    <div
                      key={step.key}
                      className={`rounded-kontrol border px-3 py-2 text-center text-xs font-semibold ${done
                        ? "border-teh bg-teh-muda text-teh-tua"
                        : "border-garis bg-putih text-muted"
                        }`}
                    >
                      {step.label}
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-3 border-t border-garis pt-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted">Ringkasan Barang</p>
                  <p className="font-medium text-tinta">
                    {trackedResult.ringkasan_barang || "-"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Wilayah Lengkap</p>
                  <p className="font-medium text-tinta">
                    {formatWilayahLabel(trackedResult)}
                  </p>
                  {typeof trackedResult.wilayah === "object" &&
                    trackedResult.wilayah &&
                    (() => {
                      const kel = extractWilayahPart(
                        trackedResult.wilayah.kelurahan
                      );
                      const kec = extractWilayahPart(
                        trackedResult.wilayah.kecamatan
                      );
                      const kab = extractWilayahPart(
                        trackedResult.wilayah.kabkota
                      );
                      const prov = extractWilayahPart(
                        trackedResult.wilayah.provinsi
                      );
                      const parts = [
                        kel && `Kel. ${kel}`,
                        kec && `Kec. ${kec}`,
                        kab,
                        prov,
                      ].filter((v): v is string => Boolean(v));
                      return parts.length > 0 ? (
                        <p className="mt-0.5 text-xs text-muted">
                          {parts.join(" · ")}
                        </p>
                      ) : null;
                    })()}
                </div>
                {trackedResult.alamat_singkat && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted">Alamat Singkat</p>
                    <p className="font-medium text-tinta">
                      {trackedResult.alamat_singkat}
                    </p>
                  </div>
                )}
                {trackedResult.koordinator_wilayah && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted">Koordinator Wilayah</p>
                    <p className="font-semibold text-tinta">
                      {trackedResult.koordinator_wilayah.nama_toko || "Koordinator Barokahinn"}
                      {trackedResult.koordinator_wilayah.area_publik
                        ? ` · ${trackedResult.koordinator_wilayah.area_publik}`
                        : ""}
                    </p>
                  </div>
                )}
                {!!trackedResult.foto_urls?.length && (
                  <div className="sm:col-span-2 border-t border-garis pt-3">
                    <p className="text-xs text-muted mb-2">Foto Barang</p>
                    <div className="grid grid-cols-3 gap-2">
                      {trackedResult.foto_urls.map((url, idx) => (
                        <img
                          key={url + idx}
                          src={resolveMediaUrl(url) || url}
                          alt={`Foto pengajuan ${idx + 1}`}
                          width={160}
                          height={120}
                          className="aspect-[4/3] w-full rounded-lg border border-garis object-cover"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
