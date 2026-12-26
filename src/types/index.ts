export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface ApiErrorPayload {
  success?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
  error?: {
    code?: string;
    message?: string;
    fields?: Record<string, string[] | string>;
    request_id?: string;
  };
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export type ItemConditionGrade = "sangat_baik" | "baik" | "cukup";
export type ItemPublicStatus = "terbit" | "dipesan" | "terjual";
export type ItemSortOption =
  | "peringkat"
  | "terbaru"
  | "termurah"
  | "termahal";

export interface PublicCategory {
  uuid: string;
  nama: string;
  slug: string;
  urutan: number;
}

export interface PublicItemCategoryRef {
  uuid: string;
  nama: string;
  slug: string;
}

export interface PublicItemActivityRef {
  uuid: string;
  judul: string;
  slug: string;
}

export interface PublicItemStoreRef {
  uuid: string;
  nama: string;
  slug: string;
  area_publik: string;
  rating_avg: number | null;
  rating_count?: number;
  level: number | null;
}

export interface PublicRegion {
  id: string;
  uuid?: string;
  parent_id: string | null;
  level: number | "provinsi" | "kabkota" | "kecamatan" | "kelurahan";
  nama: string;
  kode_resmi?: string | null;
  kode_pos?: string | null;
}

export interface PublicAdministrativeRegion {
  code: string;
  name: string;
}

export interface PublicAdministrativeRegionResponse {
  data: PublicAdministrativeRegion[];
  meta: {
    administrative_area_level: number | string;
    updated_at: string;
  };
}

export interface PublicStore {
  uuid: string;
  nama: string;
  slug: string;
  deskripsi: string | null;
  kebijakan_tambahan: string | null;
  jam_operasional: string | Record<string, string> | null;
  area_publik: string;
  level: number | null;
  rating_avg: number | null;
  rating_count: number;
  status?: "aktif" | "dijeda";
  cover_url?: string | null;
  logo_url?: string | null;
}

export interface ShippingEstimate {
  zona: string;
  billable_weight_g: number;
  ongkir_idr: number;
  packing_fee_idr: number;
  pickup_only?: boolean;
}

export interface PublicItemCheck {
  kode: string;
  teks: string;
  lulus: boolean;
  teks_keterbukaan?: string | null;
}

export interface PublicItemSeal {
  sop_version: number;
  grade: string;
  checks: PublicItemCheck[];
}

export interface PublicItem {
  uuid: string;
  kode_barang: string;
  slug: string;
  judul: string;
  keterangan: string;
  kekurangan: string;
  kondisi_grade: ItemConditionGrade;
  spesifikasi: string | null;
  harga_rupiah: number;
  harga_baru_rupiah?: number | null;
  jalur?: "jual" | "charity";
  pickup_only?: boolean;
  stok_tersedia: number;
  status: ItemPublicStatus;
  status_label: string;
  is_sold?: boolean;
  sold_at?: string | null;
  donor_label: string;
  kategori: PublicItemCategoryRef | null;
  kegiatan: PublicItemActivityRef | null;
  toko: PublicItemStoreRef | null;
  cover_url: string | null;
  diterbitkan_pada: string;
}

export interface PublicItemMedia {
  uuid: string;
  tipe: "foto" | "video";
  url: string;
  thumbnail_url: string | null;
  alt: string | null;
  urutan: number;
}

export interface PublicItemDetail extends PublicItem {
  media: PublicItemMedia[];
  segel_kurasi: PublicItemSeal | null;
}

export interface PublicItemsQuery {
  kategori?: string;
  status?: ItemPublicStatus | "terbit,terjual" | string;
  include_sold?: boolean;
  kondisi?: ItemConditionGrade;
  min_harga?: number;
  max_harga?: number;
  q?: string;
  region?: string;
  province_code?: string;
  regency_code?: string;
  district_code?: string;
  village_code?: string;
  daerah_id?: string;
  desa_id?: string;
  kelompok_id?: string;
  serah?: "ambil" | "kirim";
  charity?: boolean;
  sort?: ItemSortOption;
  per_page?: number;
  page?: number;
}

export interface PublicItemsResponse {
  items: PublicItem[];
  pagination: PaginationMeta;
}

export interface PublicActivity {
  uuid: string;
  judul: string;
  slug: string;
  deskripsi: string;
  wilayah?: string | null;
  penerima_manfaat_desc?: string | null;
  target_dana: number;
  dana_terkumpul_rupiah: number;
  total_penggunaan_rupiah: number | null;
  periode: string | null;
  status: "aktif" | "selesai";
  diterbitkan_pada: string | null;
}

export interface PublicActivityMedia {
  uuid: string;
  tipe: "foto" | "video";
  url: string;
  keterangan: string | null;
  alt: string | null;
}

export interface PublicActivityExpense {
  uuid: string;
  pos: string;
  nominal_rupiah: number;
  tanggal: string;
  keterangan: string | null;
}

export interface PublicActivityDetail extends PublicActivity {
  media: PublicActivityMedia[];
  laporan_penggunaan: PublicActivityExpense[];
}

export interface PublicImpact {
  total_dana_kebaikan_idr: number;
  total_barang_terjual: number;
  total_barang_tersedia: number;
  total_program_terdanai: number;
}

export type StaticPageKey =
  | "tentang"
  | "cara-kerja"
  | "faq"
  | "kebijakan"
  | "kontak";

export interface PublicStaticPage {
  kunci: StaticPageKey | string;
  judul: string;
  isi: string;
  updated_at: string;
}

export interface PublicSettings {
  rekening_resmi_bank: string;
  rekening_resmi_nomor: string;
  rekening_resmi_atas_nama: string;
  whatsapp_resmi: string;
  label_anonim: string;
  batas_bayar_jam: number;
  lokasi_pengambilan: string;
}

export interface PurchaseRequestPayload {
  item_slug: string;
  nama_pembeli: string;
  kontak_pembeli: string;
  jumlah?: number;
  catatan?: string;
}

export interface PurchaseRequestResult {
  uuid: string;
  status: string;
  jumlah: number;
  created_at: string;
}

export interface BuyerProfileCompleteness {
  ready: boolean;
  missing: string[];
  user?: {
    id?: number | string;
    role_id?: number | string;
    nama_lengkap?: string | null;
    email?: string | null;
    email_verified_at?: string | null;
    phone?: string | null;
    phone_verified_at?: string | null;
    province_code?: string | null;
    regency_code?: string | null;
    district_code?: string | null;
    village_code?: string | null;
    wilayah_code?: string | null;
    region?: {
      kode_resmi?: string;
      nama?: string;
    } | null;
    terms_version?: string | null;
    terms_accepted_at?: string | null;
  } | null;
}

export interface BuyerAddress {
  id?: number | string;
  uuid: string;
  penerima: string;
  kontak_penerima: string;
  phone_penerima?: string;
  region_id?: string | number;
  region_nama?: string;
  region?: {
    id?: number | string;
    kode_resmi?: string;
    level?: number | string;
    nama?: string;
    kode_pos?: string | null;
    parent_id?: number | string | null;
  };
  province_code?: string;
  regency_code?: string;
  district_code?: string;
  village_code?: string;
  wilayah_code?: string;
  kode_pos: string;
  jalan: string;
  jalan_nomor_enc?: string;
  jalan_nomor?: string;
  rt_rw: string;
  patokan: string;
  jenis_tempat: string;
  is_default?: boolean;
  utama?: boolean;
  warnings?: string[];
  profile_completeness?: BuyerProfileCompleteness;
  created_at?: string;
  updated_at?: string;
}

export interface CreateBuyerAddressPayload {
  penerima: string;
  kontak_penerima: string;
  province_code: string;
  regency_code: string;
  district_code: string;
  village_code: string;
  kode_pos: string;
  jalan: string;
  rt_rw: string;
  patokan: string;
  jenis_tempat: string;
  is_default?: boolean;
}

export interface PublicVoucher {
  uuid?: string;
  code: string;
  nama?: string;
  judul?: string;
  deskripsi?: string;
  tipe?: "fixed" | "percent" | "free_shipping";
  nilai?: number;
  discount_type?: "fixed" | "percent" | "free_shipping";
  discount_value?: number;
  min_subtotal_idr?: number;
  max_discount_idr?: number | null;
  quota_total?: number | null;
  quota_used?: number | null;
  per_user_limit?: number | null;
  store_id?: number | null;
  category_id?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  valid_until?: string | null;
  user_used?: number;
  can_use?: boolean;
  ineligible_reason?: string | null;
}

export interface VoucherPreviewResult {
  valid?: boolean;
  voucher_code: string;
  discount_idr?: number;
  voucher_discount_idr?: number;
  subtotal_idr?: number;
  total_idr?: number;
  message?: string;
}

export interface CheckoutQuote {
  subtotal_idr: number;
  ongkir_idr: number;
  packing_fee_idr: number;
  rounding_donation_idr: number;
  voucher_code?: string | null;
  voucher_discount_idr?: number;
  total_idr: number;
  zona: string;
}

export interface CheckoutValidation {
  ready?: boolean;
  missing?: string[];
  cart_issues?: Array<
    string | { uuid?: string; item_uuid?: string; message?: string; reason?: string }
  >;
  voucher_error?: string | null;
  quote: CheckoutQuote;
  items?: Array<{
    uuid: string;
    judul: string;
    price_idr: number;
    status: ItemPublicStatus;
    toko_nama?: string;
  }>;
}

export interface CheckoutOrder {
  uuid: string;
  kode: string;
  kode_pesanan?: string;
  status: string;
  hold_expires_at: string;
  serah?: "ambil" | "kirim";
  address_uuid?: string;
  total_idr?: number;
  items?: Array<{ judul: string; price_idr: number }>;
  disputes?: BuyerDispute[];
  refunds?: BuyerOrderRefund[];
}

export interface PaymentInstruction {
  uuid?: string;
  status: string;
  mode?: "snap" | "core_api";
  metode: "snap" | "qris" | "va" | "ewallet";
  bank?: string;
  ewallet_provider?: "gopay" | "shopeepay";
  gateway?: string;
  gateway_ref?: string;
  jumlah_idr?: number;
  kedaluwarsa_pada?: string;
  expires_at?: string;
  snap_token?: string;
  redirect_url?: string;
  client_key?: string;
  is_production?: boolean;
  is_mock?: boolean;
  payment_instructions?: {
    enabled_payments?: string[];
    snap_js_url?: string;
    qr_url?: string;
    qr_string?: string;
    va_number?: string;
    bank?: string;
    biller_code?: string;
    bill_key?: string;
    deeplink_url?: string;
    expiry_time?: string;
  };
  payment_url?: string;
  qris_url?: string;
  qr_string?: string;
  va_number?: string;
  instructions?: string[];
}

export interface BuyerAuthResult {
  token: string;
  expires_in_seconds?: number;
  user?: {
    id?: number | string;
    nama_lengkap?: string;
    email?: string;
    phone?: string;
  };
  profile_completeness?: BuyerProfileCompleteness;
}

export interface QrCreateResult {
  qr_token: string;
  qr_payload: string;
  expires_in_seconds?: number;
}

export interface QrStatusResult {
  status: "pending" | "approved" | "expired" | "consumed";
  token?: string;
  expires_in_seconds?: number;
  user?: BuyerAuthResult["user"];
  profile_completeness?: BuyerProfileCompleteness;
}

export interface BuyerOrderItem {
  judul: string;
  price_idr: number;
  jalur_snapshot?: string;
  charity_program_id?: number | null;
  slug?: string | null;
  cover_url?: string | null;
}

export interface BuyerOrder {
  uuid: string;
  kode: string;
  kode_pesanan?: string;
  status: string;
  created_at?: string;
  items?: BuyerOrderItem[];
  subtotal_idr?: number;
  ongkir_idr?: number;
  packing_fee_idr?: number;
  rounding_donation_idr?: number;
  voucher_discount_idr?: number;
  total_idr?: number;
  hold_expires_at?: string;
  dibayar_pada?: string | null;
  disiapkan_pada?: string | null;
  diterima_pada?: string | null;
  selesai_pada?: string | null;
  can_complain?: boolean;
  complaint_deadline_at?: string | null;
  alasan_batal?: string | null;
  serah?: "ambil" | "kirim";
  zona?: string;
  address_uuid?: string;
  pickup_code?: string | null;
  store?: {
    nama?: string;
    slug?: string;
  } | null;
  review?: {
    rating?: number;
    komentar?: string | null;
    teks?: string | null;
  } | null;
  reviews?: Array<{
    rating?: number;
    komentar?: string | null;
    teks?: string | null;
  }> | null;
  has_review?: boolean;
  fulfillment?: {
    kurir?: string | null;
    resi?: string | null;
    ambil_deadline?: string | null;
    catatan?: string | null;
  } | null;
  payments?: PaymentInstruction[];
  disputes?: BuyerDispute[];
  refunds?: BuyerOrderRefund[];
}

export interface BuyerDisputeMessage {
  uuid?: string;
  id?: number | string;
  sender_role?: string;
  sender_name?: string;
  pesan?: string;
  message?: string;
  created_at?: string;
}

export interface BuyerDispute {
  uuid: string;
  status?: string;
  putusan?: string | null;
  alasan?: string;
  catatan_admin?: string | null;
  created_at?: string;
  messages?: BuyerDisputeMessage[];
}

export interface BuyerOrderRefund {
  uuid?: string;
  jumlah_idr?: number;
  alasan?: string | null;
  status?: string;
  bukti_ref?: string | null;
  created_at?: string;
}

export interface BuyerOrderPickup {
  pickup_code?: string | null;
  ambil_deadline?: string | null;
  alamat_lengkap?: string;
  patokan?: string;
  kontak?: string;
  jam_operasional?: string;
  catatan?: string;
}

export interface BuyerReviewPayload {
  rating: number;
  komentar?: string;
}

export interface ImpactReceipt {
  rincian_pembayaran: Record<string, number>;
  kuitansi_kebaikan?: Record<string, number>;
  ringkasan_kebaikan?: {
    catatan_transparansi?: string;
    total_dana_kebaikan_idr?: number;
    alokasi_dana?: Array<{
      kode?: string;
      label: string;
      deskripsi?: string;
      nominal_idr: number;
      persentase?: number;
    }>;
    program_tujuan?: Array<{
      judul: string;
      slug?: string;
      nominal_idr: number;
    }>;
    barang?: Array<{
      judul?: string;
      jalur_label: string;
      harga_idr?: number;
    }>;
  };
}

export interface DonationRequestPayload {
  nama_donatur: string;
  no_hp: string;
  ringkasan_barang: string;
  fotos?: File[];
  province_code?: string;
  regency_code?: string;
  district_code?: string;
  village_code?: string;
  alamat_singkat: string;
  perkiraan_jumlah?: number;
  catatan?: string;
  metode_serah?: "jemput" | "antar_sendiri";
  jadwal_pilihan?: string;
  target_store_uuid?: string;
}

export interface DonationRequestCoordinator {
  nama_toko?: string;
  area_publik?: string;
  slug?: string;
}

export type DonationWilayahNode =
  | string
  | {
      nama?: string | null;
      name?: string | null;
      label?: string | null;
      kode?: string | null;
      code?: string | null;
    };

export interface DonationRequestWilayah {
  kelurahan?: DonationWilayahNode | null;
  kecamatan?: DonationWilayahNode | null;
  kabkota?: DonationWilayahNode | null;
  provinsi?: DonationWilayahNode | null;
  lengkap?: string | null;
  nama?: string | null;
  full_name?: string | null;
}

export interface DonorImpactTraceItem {
  kode_barang: string;
  judul: string;
  slug?: string | null;
  status: string;
  jalur?: string;
  price_idr: number;
  dana_kebaikan_idr: number;
  program_judul?: string | null;
}

export interface DonorImpactTrace {
  linked_to_donor: boolean;
  total_barang_dikurasi: number;
  total_barang_terbit: number;
  total_barang_terjual: number;
  total_nilai_terjual_idr: number;
  total_dana_kebaikan_idr: number;
  items: DonorImpactTraceItem[];
}

export interface DonationRequestResult {
  kode_pengajuan: string;
  kode_barang?: string;
  status: string;
  ringkasan_barang?: string;
  foto_urls?: string[];
  alamat_singkat?: string | null;
  wilayah?: string | DonationRequestWilayah | null;
  wilayah_lengkap?: string | null;
  perkiraan_jumlah?: number;
  metode_serah?: "jemput" | "antar_sendiri" | string;
  jadwal_pilihan?: string | null;
  koordinator_wilayah?: DonationRequestCoordinator | null;
  jejak_kebaikan?: DonorImpactTrace | null;
  created_at?: string;
}

export interface StorefrontNotificationItem {
  uuid: string;
  tipe: string;
  judul: string;
  pesan: string;
  action_url?: string | null;
  wa_sent?: boolean;
  read_at?: string | null;
  created_at?: string;
}

export interface ItemDiscussionReply {
  uuid: string;
  sender_role: "pembeli" | "koordinator" | "admin" | string;
  sender_name: string;
  pesan: string;
  created_at?: string;
}

export interface ItemDiscussionThread {
  uuid: string;
  sender_role: "pembeli" | "koordinator" | "admin" | string;
  sender_name: string;
  pesan: string;
  created_at?: string;
  replies?: ItemDiscussionReply[];
}

export interface BuyerStockAlert {
  uuid: string;
  keyword?: string | null;
  max_price_idr?: number | null;
  is_active: boolean;
  last_triggered_at?: string | null;
  created_at?: string;
  category?: {
    uuid?: string;
    kode?: string;
    nama: string;
    slug: string;
  } | null;
}

export interface OrderWaybillTracking {
  kode_pesanan: string;
  order_status: string;
  provider: "rajaongkir" | "internal_timeline" | string;
  rajaongkir_configured?: boolean;
  kurir?: string | null;
  courier_code?: string | null;
  resi?: string | null;
  delivery_status?: string | null;
  external_tracking_url?: string | null;
  manifest: Array<{
    title: string;
    city?: string;
    timestamp?: string | null;
  }>;
}

export interface DropoffStorePoint {
  uuid: string;
  nama: string;
  slug: string;
  area_publik?: string | null;
  patokan?: string | null;
  lat?: number | null;
  lng?: number | null;
  maps_url?: string | null;
}

export interface ProgramDonatePayload {
  amount_idr: number;
  mode: "snap" | "core_api";
  donor_name?: string;
  donor_email?: string;
  donor_phone?: string;
  anonim?: boolean;
  pesan_doa?: string;
  metode?: "qris" | "va" | "ewallet";
  bank?: "bca" | "bni" | "bri" | "permata" | "mandiri" | "cimb";
  ewallet_provider?: "gopay" | "shopeepay";
}

export interface ProgramDonationResult {
  uuid: string;
  order_id?: string;
  status: string;
  amount_idr?: number;
  snap_token?: string;
  payment_url?: string;
  redirect_url?: string;
  client_key?: string;
  qr_url?: string;
  payment_instructions?: PaymentInstruction;
}
