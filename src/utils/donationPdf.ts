import { jsPDF } from "jspdf";
import { DonationRequestResult } from "../types";

export interface DonationPdfInput {
  result: DonationRequestResult;
  namaDonatur: string;
  noHp: string;
  ringkasanBarang: string;
  alamatSingkat: string;
  perkiraanJumlah: number;
  catatan?: string;
  localFotos?: File[];
}

const fileToJpegDataUrl = (file: File): Promise<string | null> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => resolve(null);
      img.src = String(reader.result || "");
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });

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

const formatWilayah = (result: DonationRequestResult): string => {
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

/**
 * Generates and downloads a PDF receipt for a submitted item donation request.
 */
export const downloadDonationReceiptPdf = async (
  input: DonationPdfInput
): Promise<void> => {
  const { result } = input;
  const kode = result.kode_pengajuan || result.kode_barang || "DONASI";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Header Banner (Nila #24348F)
  doc.setFillColor(36, 52, 143);
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("BAROKAHINN", margin + 6, y + 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Bukti Pengajuan Donasi Barang", margin + 6, y + 17);

  const dateLabel = new Date(result.created_at || Date.now()).toLocaleString(
    "id-ID",
    {
      dateStyle: "medium",
      timeStyle: "short",
    }
  );
  doc.setFontSize(9);
  doc.text(dateLabel, pageWidth - margin - 6, y + 14, { align: "right" });
  y += 32;

  // Kode Pengajuan & Status Box
  doc.setFillColor(244, 246, 251);
  doc.setDrawColor(217, 222, 238);
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, "FD");

  doc.setTextColor(86, 96, 131);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Kode Pengajuan", margin + 6, y + 8);
  doc.setTextColor(36, 52, 143);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(kode, margin + 6, y + 17);

  doc.setTextColor(86, 96, 131);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Status", pageWidth - margin - 6, y + 8, { align: "right" });
  doc.setTextColor(27, 127, 70);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(
    (result.status || "diajukan").toUpperCase(),
    pageWidth - margin - 6,
    y + 17,
    { align: "right" }
  );
  y += 32;

  // Section: Detail Donatur & Barang
  doc.setTextColor(23, 27, 61);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Informasi Pengajuan", margin, y);
  y += 4;
  doc.setDrawColor(217, 222, 238);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  const rows: Array<[string, string]> = [
    ["Nama Donatur", input.namaDonatur || "-"],
    ["No. HP / WhatsApp", input.noHp || "-"],
    [
      "Ringkasan Barang",
      result.ringkasan_barang || input.ringkasanBarang || "-",
    ],
    [
      "Perkiraan Jumlah",
      `${result.perkiraan_jumlah || input.perkiraanJumlah || 1} unit / paket`,
    ],
    ["Wilayah", formatWilayah(result)],
    ["Alamat Singkat", result.alamat_singkat || input.alamatSingkat || "-"],
  ];

  if (input.catatan?.trim()) {
    rows.push(["Catatan", input.catatan.trim()]);
  }

  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(86, 96, 131);
    doc.text(label, margin, y);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 27, 61);
    const wrapped = doc.splitTextToSize(value, contentWidth - 48);
    doc.text(wrapped, margin + 46, y);
    y += Math.max(6.5, wrapped.length * 5 + 2);
  }

  // Koordinator Wilayah
  if (result.koordinator_wilayah) {
    y += 3;
    doc.setFillColor(230, 245, 236);
    doc.setDrawColor(27, 127, 70);
    doc.roundedRect(margin, y, contentWidth, 20, 2.5, 2.5, "FD");
    doc.setTextColor(27, 127, 70);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("Koordinator Wilayah Terdekat", margin + 5, y + 7);
    doc.setTextColor(23, 27, 61);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const koordinatorText = [
      result.koordinator_wilayah.nama_toko || "Koordinator Barokahinn",
      result.koordinator_wilayah.area_publik,
    ]
      .filter(Boolean)
      .join(" - ");
    doc.text(koordinatorText, margin + 5, y + 14);
    y += 27;
  } else {
    y += 4;
  }

  // Lampiran Foto Barang (dari file yang diunggah)
  const files = (input.localFotos || []).slice(0, 3);
  if (files.length > 0) {
    const converted = await Promise.all(files.map(fileToJpegDataUrl));
    const validImages = converted.filter((src): src is string => Boolean(src));
    if (validImages.length > 0) {
      doc.setTextColor(23, 27, 61);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("Lampiran Foto Barang", margin, y);
      y += 4;

      const gap = 4;
      const thumbWidth = (contentWidth - gap * 2) / 3;
      const thumbHeight = thumbWidth * 0.75;
      validImages.forEach((dataUrl, idx) => {
        const x = margin + idx * (thumbWidth + gap);
        doc.addImage(dataUrl, "JPEG", x, y, thumbWidth, thumbHeight);
      });
      y += thumbHeight + 8;
    }
  }

  // Footer
  doc.setDrawColor(217, 222, 238);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;
  doc.setTextColor(86, 96, 131);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const footerNote = doc.splitTextToSize(
    `Simpan dokumen ini sebagai bukti resmi pengajuan donasi barang di Barokahinn. Gunakan kode ${kode} pada menu Lacak Status Pengajuan untuk memantau proses penjemputan oleh koordinator.`,
    contentWidth
  );
  doc.text(footerNote, margin, y);

  doc.save(`bukti-pengajuan-donasi-${kode}.pdf`);
};
