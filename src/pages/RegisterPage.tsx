import React, { FormEvent, useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { useBuyer } from "../context/BuyerContext";
import { ApiClientError, publicApi } from "../services/publicApi";

function safeNextPath(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/akun";
}

export const RegisterPage: React.FC = () => {
  const { token, completeAuth } = useBuyer();
  const location = useLocation();
  const navigate = useNavigate();
  const nextParam = new URLSearchParams(location.search).get("next");
  const nextPath = safeNextPath(nextParam);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");

  useEffect(() => {
    document.title = "Daftar Akun · Barokahinn";
  }, []);

  if (token) {
    return <Navigate to={nextPath} replace />;
  }

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await publicApi.registerBuyer({
        nama_lengkap: regName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
      });
      await completeAuth(
        result.token,
        result.expires_in_seconds,
        result.profile_completeness,
        result.user
      );
      navigate(nextPath, { replace: true });
    } catch (cause) {
      if (cause instanceof ApiClientError && cause.fields) {
        const detail = Object.values(cause.fields).flat().join(" ");
        setError(detail || cause.message);
      } else {
        setError(
          cause instanceof Error ? cause.message : "Pendaftaran gagal."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto grid max-w-4xl overflow-hidden rounded-kartu-besar border border-garis bg-putih lg:grid-cols-12">
      {/* Panel Identitas Nila (Kiri) */}
      <aside className="on-dark flex flex-col justify-between bg-nila text-putih lg:col-span-5">
        <div className="space-y-5 p-6 sm:p-8">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-pucuk">
              Bergabung bersama Barokahinn
            </p>
            <h1 className="font-display text-2xl font-bold leading-snug sm:text-3xl">
              Buat akun pembeli baru
            </h1>
            <p className="text-sm leading-relaxed text-nila-muda">
              Daftar satu kali untuk menyimpan alamat pengiriman, melacak
              pesanan, dan menerima Kuitansi Kebaikan di setiap transaksi.
            </p>
          </div>

          <ul className="space-y-3 border-t border-putih/15 pt-5 text-xs text-nila-muda">
            <li className="flex items-start gap-2.5">
              <i className="pi pi-check-circle mt-0.5 text-pucuk" aria-hidden="true" />
              <span>Verifikasi email cukup satu kali selamanya</span>
            </li>
            <li className="flex items-start gap-2.5">
              <i className="pi pi-map-marker mt-0.5 text-pucuk" aria-hidden="true" />
              <span>Simpan hingga 5 alamat pengiriman di berbagai wilayah</span>
            </li>
            <li className="flex items-start gap-2.5">
              <i className="pi pi-heart mt-0.5 text-pucuk" aria-hidden="true" />
              <span>Pantau alokasi dana kebaikan dari setiap barang yang dibeli</span>
            </li>
          </ul>
        </div>
        <div className="pita-mendung w-full" aria-hidden="true" />
      </aside>

      {/* Form Pendaftaran (Kanan) */}
      <div className="space-y-5 p-6 sm:p-8 lg:col-span-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-nila">
            Pendaftaran akun
          </p>
          <h2 className="font-display mt-1 text-xl font-bold text-tinta">
            Lengkapi data akun barumu
          </h2>
        </div>

        {error && (
          <Message severity="error" text={error} className="w-full justify-start" />
        )}

        <form className="space-y-4" onSubmit={handleRegister}>
          <div className="space-y-1.5">
            <label
              htmlFor="reg-name"
              className="block text-xs font-semibold text-tinta"
            >
              Nama lengkap *
            </label>
            <InputText
              id="reg-name"
              autoComplete="name"
              required
              minLength={3}
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="Nama lengkap"
              className="w-full"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="reg-email"
                className="block text-xs font-semibold text-tinta"
              >
                Email *
              </label>
              <InputText
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-phone"
                className="block text-xs font-semibold text-tinta"
              >
                Nomor HP / WhatsApp *
              </label>
              <InputText
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                required
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="081234567890"
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reg-password"
              className="block text-xs font-semibold text-tinta"
            >
              Kata sandi *
            </label>
            <InputText
              id="reg-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full"
            />
          </div>

          <button type="submit" disabled={busy} className="btn-cta w-full text-sm">
            <i
              className={`pi ${busy ? "pi-spin pi-spinner" : "pi-user-plus"} text-sm`}
              aria-hidden="true"
            />
            <span>{busy ? "Mendaftarkan…" : "Daftar & masuk"}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-4 text-xs text-muted">
          <span>
            Sudah punya akun?{" "}
            <Link
              className="font-bold text-nila hover:underline"
              to={
                nextParam
                  ? `/masuk?next=${encodeURIComponent(nextParam)}`
                  : "/masuk"
              }
            >
              Masuk di sini
            </Link>
          </span>
          <Link className="font-semibold text-nila underline" to="/kebijakan">
            Kebijakan Privasi
          </Link>
        </div>
      </div>
    </section>
  );
};
