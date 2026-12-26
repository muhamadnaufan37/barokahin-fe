import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { useBuyer } from "../context/BuyerContext";
import { useStorefront } from "../context/StorefrontContext";
import { useHideOnScroll } from "../hooks/useHideOnScroll";
import { publicApi } from "../services/publicApi";
import { PublicRegion, StorefrontNotificationItem } from "../types";
import { getCategoryMeta } from "../utils/category";
import { buildWhatsAppLink, formatDateId } from "../utils/format";
import { BottomTabs } from "./BottomTabs";
import { CommandPalette } from "./CommandPalette";
import { RegionPicker } from "./RegionPicker";

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, categories } = useStorefront();
  const {
    cart,
    token,
    buyerUser,
    signOut,
    selectedRegion,
    setSelectedRegion,
  } = useBuyer();
  const navigate = useNavigate();
  const location = useLocation();
  const regionLabel = selectedRegion?.nama || "Semua wilayah";

  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<StorefrontNotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const notifWrapRef = useRef<HTMLDivElement>(null);
  const mobileNotifWrapRef = useRef<HTMLDivElement>(null);
  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [draftRegion, setDraftRegion] = useState<PublicRegion | null>(null);
  const [draftRegionPath, setDraftRegionPath] = useState<string[]>(
    selectedRegion?.path || []
  );
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);

  const hideMobileBar = useHideOnScroll(12) && !searchFocused && !megaOpen;

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const belanjaBtnRef = useRef<HTMLButtonElement>(null);
  const megaMenuWrapRef = useRef<HTMLDivElement>(null);
  const accountMenuWrapRef = useRef<HTMLDivElement>(null);

  const buyerFirstName =
    buyerUser?.nama_lengkap?.trim().split(/\s+/)[0] || "Akun";
  const buyerInitials = (
    buyerUser?.nama_lengkap ||
    buyerUser?.email ||
    buyerUser?.phone ||
    "B"
  )
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const appName = import.meta.env.VITE_APP_NAME || "Barokahinn";
  const waLink = buildWhatsAppLink(
    settings?.whatsapp_resmi,
    "Assalamu'alaikum / Halo Admin Barokahinn, saya ingin bertanya tentang barang atau donasi."
  );

  useEffect(() => {
    if (!token) {
      setNotifs([]);
      setUnreadNotifCount(0);
      return;
    }
    let active = true;
    const loadNotifs = () => {
      publicApi
        .getNotifications(token)
        .then((res) => {
          if (!active) return;
          setNotifs(res.items || []);
          setUnreadNotifCount(res.unread_count || 0);
        })
        .catch(() => {
          // Abaikan error polling notifikasi
        });
    };
    loadNotifs();
    const timer = window.setInterval(loadNotifs, 35000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        if (paletteOpen) {
          setPaletteOpen(false);
        }
        if (megaOpen) {
          setMegaOpen(false);
          belanjaBtnRef.current?.focus();
        }
        if (accountMenuOpen) {
          setAccountMenuOpen(false);
        }
        if (notifOpen) {
          setNotifOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [megaOpen, accountMenuOpen, paletteOpen, notifOpen]);

  useEffect(() => {
    if (!megaOpen && !accountMenuOpen && !notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        megaOpen &&
        megaMenuWrapRef.current &&
        !megaMenuWrapRef.current.contains(e.target as Node)
      ) {
        setMegaOpen(false);
      }
      if (
        accountMenuOpen &&
        accountMenuWrapRef.current &&
        !accountMenuWrapRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
      if (
        notifOpen &&
        !(
          (notifWrapRef.current &&
            notifWrapRef.current.contains(e.target as Node)) ||
          (mobileNotifWrapRef.current &&
            mobileNotifWrapRef.current.contains(e.target as Node))
        )
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [megaOpen, accountMenuOpen, notifOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    setMegaOpen(false);
    navigate(q ? `/katalog?q=${encodeURIComponent(q)}` : "/katalog");
  };

  const renderNotifPopover = () => (
    <div
      role="dialog"
      aria-label="Pusat Notifikasi"
      className="absolute right-0 top-[calc(100%+10px)] z-50 w-80 max-w-[92vw] overflow-hidden rounded-pop border border-garis bg-putih shadow-float sm:w-96"
    >
      <div className="flex items-center justify-between gap-2 border-b border-garis px-4 py-3">
        <span className="text-sm font-bold text-tinta">Notifikasi</span>
        {unreadNotifCount > 0 && (
          <button
            type="button"
            onClick={() => {
              if (!token) return;
              void publicApi.markAllNotificationsRead(token).then(() => {
                setUnreadNotifCount(0);
                setNotifs((prev) =>
                  prev.map((n) => ({
                    ...n,
                    read_at: n.read_at || new Date().toISOString(),
                  })),
                );
              });
            }}
            className="cursor-pointer text-xs font-semibold text-nila hover:underline"
          >
            Tandai semua dibaca
          </button>
        )}
      </div>
      <div className="max-h-80 divide-y divide-garis overflow-y-auto">
        {notifs.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted">
            Belum ada notifikasi baru.
          </p>
        ) : (
          notifs.map((n) => {
            const unread = !n.read_at;
            return (
              <button
                key={n.uuid}
                type="button"
                onClick={() => {
                  if (unread && token) {
                    void publicApi.markNotificationRead(token, n.uuid);
                    setUnreadNotifCount((c) => Math.max(0, c - 1));
                    setNotifs((prev) =>
                      prev.map((x) =>
                        x.uuid === n.uuid
                          ? { ...x, read_at: new Date().toISOString() }
                          : x,
                      ),
                    );
                  }
                  setNotifOpen(false);
                  if (n.action_url && n.action_url.startsWith("/")) {
                    navigate(n.action_url);
                  }
                }}
                className={`block w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-kertas ${
                  unread ? "bg-nila-muda/35" : "bg-putih"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-tinta">{n.judul}</p>
                  {unread && (
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-nila" />
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {n.pesan}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  {formatDateId(n.created_at)}
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-kertas text-tinta">
      {/* Desktop Floating Pill Navbar (>= 1024px) */}
      <header className="sticky top-3 z-40 hidden px-4 lg:block">
        <div
          className={`mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 rounded-pil border border-garis bg-putih px-5 transition-shadow duration-200 ${scrolled ? "shadow-float" : ""
            }`}
        >
          {/* 1. Logo */}
          <Link
            to="/"
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-pil pr-2"
          >
            <img
              src="/Logo_Barokahinn_whitebg.svg"
              alt={appName}
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-xl border border-garis bg-putih object-contain"
            />
            <div className="leading-tight">
              <span className="font-display block text-base font-bold text-tinta">
                {appName}
              </span>
              <span className="block text-[11px] font-medium text-muted">
                Kurasi Jawa Barat
              </span>
            </div>
          </Link>

          {/* 2 & 3. Belanja MegaMenu + Dampak */}
          <nav aria-label="Utama" className="flex items-center gap-1">
            <div ref={megaMenuWrapRef} className="relative">
              <button
                ref={belanjaBtnRef}
                type="button"
                aria-expanded={megaOpen}
                aria-controls="belanja-megamenu"
                onClick={() => setMegaOpen((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pil px-3.5 text-sm font-semibold transition-colors ${megaOpen
                  ? "bg-nila-muda text-nila-tua"
                  : "text-tinta hover:bg-kertas"
                  }`}
              >
                <span>Belanja</span>
                <i
                  className={`pi ${megaOpen ? "pi-chevron-up" : "pi-chevron-down"
                    } text-[11px]`}
                  aria-hidden="true"
                />
              </button>

              {megaOpen && (
                <div
                  id="belanja-megamenu"
                  className="absolute left-0 top-[calc(100%+12px)] z-50 w-[520px] rounded-pop border border-garis bg-putih p-4 shadow-float"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-garis pb-2">
                    <span className="text-xs font-semibold text-muted">
                      Kategori Barang Terkurasi
                    </span>
                    <Link
                      to="/katalog"
                      onClick={() => setMegaOpen(false)}
                      className="text-xs font-semibold text-nila hover:underline"
                    >
                      Semua barang →
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {categories.map((cat) => {
                      const meta = getCategoryMeta(cat);
                      return (
                        <Link
                          key={cat.uuid}
                          to={`/katalog?kategori=${encodeURIComponent(cat.slug)}`}
                          data-kategori={meta.slug}
                          onClick={() => setMegaOpen(false)}
                          className="kategori-transition flex min-h-[44px] items-center gap-2.5 rounded-kartu border border-garis px-3 py-2 text-sm font-medium text-tinta hover:border-aksen hover:bg-aksen-muda"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pil bg-aksen text-aksen-teks">
                            <i className={`${meta.icon} text-xs`} aria-hidden="true" />
                          </span>
                          <span className="truncate">{cat.nama}</span>
                        </Link>
                      );
                    })}
                  </div>

                  {/* Di lebar 1024-1279 px, Dampak tampil di baris bawah menu Belanja */}
                  <div className="mt-3 flex items-center justify-between border-t border-garis pt-3 xl:hidden">
                    <Link
                      to="/kegiatan"
                      onClick={() => setMegaOpen(false)}
                      className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-teh-tua hover:underline"
                    >
                      <i className="pi pi-chart-bar text-xs" aria-hidden="true" />
                      <span>Dampak & Transparansi Dana</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <NavLink
              to="/kegiatan"
              className={({ isActive }) =>
                `hidden min-h-[44px] items-center gap-1.5 rounded-pil px-3.5 text-sm font-semibold transition-colors xl:inline-flex ${isActive
                  ? "bg-nila-muda text-nila-tua"
                  : "text-tinta hover:bg-kertas"
                }`
              }
            >
              <span>Charity</span>
            </NavLink>
          </nav>

          {/* 4. Pencarian dengan Wilayah + Ctrl K */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex min-w-0 flex-1 max-w-md items-center gap-2 rounded-pil border border-garis-kuat bg-kertas p-1 pl-1.5 focus-within:border-nila focus-within:bg-putih"
          >
            <button
              type="button"
              onClick={() => {
                setDraftRegionPath(selectedRegion?.path || []);
                setRegionModalOpen(true);
              }}
              aria-label={`Ubah lokasi belanja: ${regionLabel}`}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-pil bg-kunyit-muda px-2.5 py-1 text-xs font-semibold text-kunyit-tua transition-colors hover:bg-kunyit hover:text-tinta"
            >
              <i className="pi pi-map-marker text-[11px]" aria-hidden="true" />
              <span className="max-w-[120px] truncate">{regionLabel}</span>
              <i className="pi pi-chevron-down text-[9px]" aria-hidden="true" />
            </button>

            <input
              ref={desktopSearchRef}
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari barang layak pakai"
              aria-label="Cari barang layak pakai"
              className="min-w-0 flex-1 bg-transparent px-2 text-sm text-tinta placeholder:text-muted focus:outline-none"
            />

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Buka pencarian cepat (Ctrl+K)"
              className="mr-2 hidden shrink-0 cursor-pointer rounded border border-garis bg-putih px-1.5 py-0.5 text-[10px] font-semibold text-muted hover:border-nila hover:text-nila xl:inline-block"
            >
              Ctrl K
            </button>
          </form>

          {/* 5 & 6. Notifikasi + Keranjang (hanya ikon) + Akun / Masuk & Daftar */}
          <div className="flex shrink-0 items-center gap-2">
            {token && (
              <div ref={notifWrapRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-expanded={notifOpen}
                  aria-label={`Notifikasi (${unreadNotifCount} belum dibaca)`}
                  className="relative inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1 rounded-pil border border-garis bg-putih px-3 text-sm font-semibold text-tinta transition-colors hover:border-nila hover:bg-nila-muda hover:text-nila"
                >
                  <i className="pi pi-bell text-base" aria-hidden="true" />
                  {unreadNotifCount > 0 && (
                    <span className="tabular-nums min-w-[18px] rounded-pil bg-bata px-1.5 py-0.5 text-center text-[10px] font-bold leading-4 text-putih">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>

                {notifOpen && renderNotifPopover()}
              </div>
            )}

            <Link
              to="/keranjang"
              aria-label={`Keranjang belanja, ${cart.length} barang`}
              className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-pil border border-garis bg-putih px-3 text-sm font-semibold text-tinta transition-colors hover:border-nila hover:bg-nila-muda hover:text-nila"
            >
              <i className="pi pi-shopping-cart text-base" aria-hidden="true" />
              {cart.length > 0 && (
                <span className="tabular-nums min-w-[20px] rounded-pil bg-bata px-1.5 py-0.5 text-center text-[11px] font-bold leading-4 text-putih">
                  {cart.length}
                </span>
              )}
            </Link>

            {token ? (
              <div ref={accountMenuWrapRef} className="relative">
                <button
                  type="button"
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-pil bg-nila px-3.5 text-sm font-semibold text-putih transition-colors hover:bg-nila-tua"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-putih/20 text-[11px] font-bold">
                    {buyerInitials || "B"}
                  </span>
                  <span className="max-w-[96px] truncate">{buyerFirstName}</span>
                  <i
                    className={`pi ${accountMenuOpen ? "pi-chevron-up" : "pi-chevron-down"} text-[10px]`}
                    aria-hidden="true"
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+10px)] z-50 w-60 rounded-pop border border-garis bg-putih p-2 shadow-float"
                  >
                    <div className="border-b border-garis px-3 py-2.5">
                      <p className="truncate text-sm font-bold text-tinta">
                        {buyerUser?.nama_lengkap || "Pembeli Barokahinn"}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {buyerUser?.email || buyerUser?.phone || "Akun Pembeli"}
                      </p>
                    </div>
                    <div className="py-1">
                      <Link
                        to="/akun"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-kartu px-3 text-sm font-medium text-tinta hover:bg-kertas"
                      >
                        <i className="pi pi-user text-xs text-muted" aria-hidden="true" />
                        <span>Profil Saya</span>
                      </Link>
                      <Link
                        to="/pesanan"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-kartu px-3 text-sm font-medium text-tinta hover:bg-kertas"
                      >
                        <i className="pi pi-receipt text-xs text-muted" aria-hidden="true" />
                        <span>Pesanan Saya</span>
                      </Link>
                      <Link
                        to="/favorit"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-kartu px-3 text-sm font-medium text-tinta hover:bg-kertas"
                      >
                        <i className="pi pi-heart text-xs text-muted" aria-hidden="true" />
                        <span>Barang Favorit</span>
                      </Link>
                    </div>
                    <div className="border-t border-garis pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          signOut();
                          navigate("/");
                        }}
                        className="flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-kartu px-3 text-left text-sm font-semibold text-bahaya hover:bg-bahaya-muda/40"
                      >
                        <i className="pi pi-sign-out text-xs" aria-hidden="true" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/masuk"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pil border border-nila bg-putih px-3.5 text-sm font-semibold text-nila transition-colors hover:bg-nila-muda"
                >
                  <i className="pi pi-sign-in text-xs" aria-hidden="true" />
                  <span>Masuk</span>
                </Link>
                <Link
                  to="/daftar"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pil bg-nila px-4 text-sm font-semibold text-putih transition-colors hover:bg-nila-tua"
                >
                  <span>Daftar</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Smart Top Bar (< 1024px, tanpa drawer) */}
      <header
        className={`sticky top-0 z-40 border-b border-garis bg-putih px-3.5 py-2.5 transition-transform duration-200 lg:hidden ${hideMobileBar ? "-translate-y-full" : "translate-y-0"
          }`}
      >
        <div className="mx-auto max-w-[1240px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Link to="/" className="flex min-h-[40px] items-center gap-2">
              <img
                src="/Logo_Barokahinn_whitebg.svg"
                alt={appName}
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-lg border border-garis bg-putih object-contain"
              />
              <span className="font-display text-base font-bold text-tinta">
                {appName}
              </span>
            </Link>

            <div className="flex items-center gap-1.5">
              {token ? (
                <div ref={mobileNotifWrapRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    aria-expanded={notifOpen}
                    aria-label={`Notifikasi (${unreadNotifCount} belum dibaca)`}
                    className="relative inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-pil border border-garis bg-putih px-2 text-xs font-semibold text-tinta hover:border-nila hover:text-nila"
                  >
                    <i className="pi pi-bell text-sm" aria-hidden="true" />
                    {unreadNotifCount > 0 && (
                      <span className="tabular-nums -mr-0.5 ml-1 min-w-[16px] rounded-pil bg-bata px-1 py-0.5 text-center text-[10px] font-bold leading-none text-putih">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                  {notifOpen && renderNotifPopover()}
                </div>
              ) : (
                <Link
                  to="/masuk"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-pil bg-nila px-3 py-1 text-xs font-semibold text-putih"
                >
                  <span>Masuk</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraftRegionPath(selectedRegion?.path || []);
                  setRegionModalOpen(true);
                }}
                aria-label={`Ubah lokasi belanja: ${regionLabel}`}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-pil bg-kunyit-muda px-2.5 py-1 text-xs font-semibold text-kunyit-tua"
              >
                <i className="pi pi-map-marker text-[11px]" aria-hidden="true" />
                <span className="max-w-[120px] truncate max-[380px]:max-w-[85px]">
                  {regionLabel}
                </span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 rounded-kontrol border border-garis-kuat bg-kertas px-3 py-1.5 focus-within:border-nila focus-within:bg-putih"
          >
            <i className="pi pi-search text-sm text-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchText}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari barang layak pakai..."
              aria-label="Cari barang layak pakai"
              className="min-h-[36px] min-w-0 flex-1 bg-transparent text-base text-tinta placeholder:text-muted focus:outline-none"
            />
          </form>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-3.5 py-5 sm:px-6 lg:py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-garis bg-putih pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-8">
        <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/Logo_Barokahinn_whitebg.svg"
                  alt={appName}
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0 rounded-lg border border-garis bg-putih object-contain"
                />
                <span className="font-display text-base font-bold text-tinta">
                  {appName}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {import.meta.env.VITE_APP_TAGLINE ||
                  "Barang yang kamu beli, kebaikan yang kita danai."}{" "}
                Identitas donatur dijaga privasinya sebagai{" "}
                <strong className="text-tinta">
                  {settings?.label_anonim || "Sahabat Berbagi"}
                </strong>
                .
              </p>
              <Link
                to="/donasi-barang"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-pil bg-nila-muda px-4 py-2 text-xs font-semibold text-nila-tua hover:bg-nila hover:text-putih"
              >
                <i className="pi pi-gift text-xs" aria-hidden="true" />
                <span>Ajukan Donasi Barang</span>
              </Link>
            </div>

            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
                Informasi & Transparansi
              </h2>
              <ul className="grid grid-cols-2 gap-2 text-sm">
                <li>
                  <Link
                    to="/tentang"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    Tentang Kami
                  </Link>
                </li>
                <li>
                  <Link
                    to="/cara-kerja"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    Cara Kerja
                  </Link>
                </li>
                <li>
                  <Link
                    to="/faq"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link
                    to="/kebijakan"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    Kebijakan & Privasi
                  </Link>
                </li>
                <li>
                  <Link
                    to="/kontak"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    Kontak Resmi
                  </Link>
                </li>
                <li>
                  <Link
                    to="/kegiatan"
                    className="inline-flex min-h-[36px] items-center text-tinta hover:text-nila"
                  >
                    Laporan Dana
                  </Link>
                </li>
                {import.meta.env.VITE_CONSOLE_URL && (
                  <li>
                    <a
                      href={`${String(import.meta.env.VITE_CONSOLE_URL).replace(/\/+$/, "")}/login`}
                      className="inline-flex min-h-[44px] items-center text-tinta hover:text-nila"
                    >
                      Masuk konsol koordinator
                    </a>
                  </li>
                )}
              </ul>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Kanal Resmi
              </h2>
              {settings ? (
                <div className="space-y-1 rounded-kartu border border-garis bg-kertas p-3 text-xs text-tinta">
                  <p>
                    <strong>{settings.rekening_resmi_bank}</strong>:{" "}
                    <span className="tabular-nums font-mono font-semibold text-nila">
                      {settings.rekening_resmi_nomor}
                    </span>
                  </p>
                  <p>a.n. {settings.rekening_resmi_atas_nama}</p>
                  {waLink && (
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-pil bg-teh px-4 py-1.5 font-semibold text-putih hover:bg-teh-tua"
                    >
                      <i className="pi pi-whatsapp" aria-hidden="true" />
                      <span>WhatsApp Resmi</span>
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  Pengumpulan barang area Bandung Raya & sekitarnya.
                </p>
              )}
            </div>
          </div>

          <div className="mt-8 border-t border-garis pt-4 text-center text-xs text-muted">
            <span lang="su" className="font-semibold text-nila">
              Hatur nuhun
            </span>{" "}
            (Terima kasih) · © {new Date().getFullYear()} {appName}. Semua
            pembayaran hanya melalui rekening resmi di situs ini.
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tabs (< 1024px) */}
      <BottomTabs />

      <CommandPalette
        open={paletteOpen}
        categories={categories}
        onClose={() => setPaletteOpen(false)}
      />

      <Dialog
        visible={regionModalOpen}
        onHide={() => setRegionModalOpen(false)}
        header="Pilih Lokasi Belanja"
        style={{ width: "min(96vw, 42rem)" }}
        modal
        dismissableMask
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Pilih wilayah untuk memfilter barang terdekat dari koordinator di
            sekitar Anda.
          </p>
          <RegionPicker
            label="Cari atau pilih wilayah"
            value={draftRegion?.id || selectedRegion?.id || ""}
            path={draftRegionPath}
            onChange={(region, path) => {
              setDraftRegion(region);
              setDraftRegionPath(path || []);
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-3">
            <Button
              type="button"
              label="Reset ke Semua Wilayah"
              severity="secondary"
              outlined
              size="small"
              onClick={() => {
                setSelectedRegion(null);
                setDraftRegion(null);
                setDraftRegionPath([]);
                setRegionModalOpen(false);
                if (location.pathname === "/katalog") {
                  navigate("/katalog");
                }
              }}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                label="Batal"
                text
                size="small"
                onClick={() => setRegionModalOpen(false)}
              />
              <Button
                type="button"
                label="Terapkan Lokasi"
                icon="pi pi-check"
                size="small"
                onClick={() => {
                  if (draftRegion) {
                    setSelectedRegion({
                      id: draftRegion.id,
                      nama: draftRegion.nama,
                      path: draftRegionPath,
                    });
                  }
                  setRegionModalOpen(false);
                  if (location.pathname !== "/katalog") {
                    navigate("/katalog");
                  }
                }}
              />
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
};
