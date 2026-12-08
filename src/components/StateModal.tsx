import { useEffect, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { showToast } from "./AppToast";

export type StateModalVariant =
  | "offline"
  | "server-error"
  | "empty"
  | "not-found"
  | "session-expired";

export interface StateModalConfig {
  variant?: StateModalVariant;
  title?: string;
  description?: string;
  icon?: string;
  primaryLabel?: string;
  onPrimaryAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

const VARIANT_DEFAULTS: Record<
  StateModalVariant,
  {
    icon: string;
    badgeClass: string;
    title: string;
    description: string;
    primaryLabel: string;
  }
> = {
  offline: {
    icon: "pi pi-wifi",
    badgeClass: "bg-kunyit-muda text-kunyit-tua",
    title: "Tidak terhubung ke internet",
    description:
      "Koneksi internet Anda sedang terputus. Periksa Wi-Fi atau data seluler, lalu coba muat ulang halaman.",
    primaryLabel: "Coba lagi",
  },
  "server-error": {
    icon: "pi pi-server",
    badgeClass: "bg-bahaya-muda text-bahaya",
    title: "Gagal terhubung ke server",
    description:
      "Server Barokahinn sedang sibuk atau mengalami gangguan sementara. Silakan coba beberapa saat lagi.",
    primaryLabel: "Muat ulang",
  },
  empty: {
    icon: "pi pi-inbox",
    badgeClass: "bg-nila-muda text-nila",
    title: "Data belum tersedia",
    description:
      "Belum ada item atau data yang dapat ditampilkan saat ini.",
    primaryLabel: "Mengerti",
  },
  "not-found": {
    icon: "pi pi-search",
    badgeClass: "bg-nila-muda text-nila",
    title: "Data tidak ditemukan",
    description:
      "Data yang Anda cari mungkin sudah dipindahkan atau tidak lagi tersedia.",
    primaryLabel: "Tutup",
  },
  "session-expired": {
    icon: "pi pi-lock",
    badgeClass: "bg-kunyit-muda text-kunyit-tua",
    title: "Sesi login telah berakhir",
    description:
      "Demi keamanan akun Anda, silakan masuk kembali untuk melanjutkan.",
    primaryLabel: "Masuk kembali",
  },
};

type StateModalProps = StateModalConfig & {
  visible: boolean;
  onHide: () => void;
  loading?: boolean;
};

export const StateModal = ({
  visible,
  onHide,
  variant = "empty",
  title,
  description,
  icon,
  primaryLabel,
  onPrimaryAction,
  secondaryLabel = "Tutup",
  onSecondaryAction,
  loading = false,
}: StateModalProps) => {
  const preset = VARIANT_DEFAULTS[variant];
  const resolvedIcon = icon || preset.icon;
  const resolvedTitle = title || preset.title;
  const resolvedDescription = description || preset.description;
  const resolvedPrimaryLabel = primaryLabel || preset.primaryLabel;

  return (
    <Dialog
      visible={visible}
      onHide={onHide}
      modal
      draggable={false}
      resizable={false}
      dismissableMask
      className="w-[92vw] max-w-md"
      pt={{
        header: { className: "pb-0 border-0" },
        content: { className: "pt-2 pb-6 px-6" },
      }}
    >
      <div className="flex flex-col items-center text-center">
        <span
          className={`inline-flex h-16 w-16 items-center justify-center rounded-2xl ${preset.badgeClass}`}
        >
          <i className={`${resolvedIcon} text-2xl`} aria-hidden="true" />
        </span>

        <h2 className="font-display mt-4 text-xl font-bold text-tinta">
          {resolvedTitle}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {resolvedDescription}
        </p>

        <div className="mt-6 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          {secondaryLabel && (
            <Button
              type="button"
              label={secondaryLabel}
              outlined
              size="small"
              className="min-h-[44px] w-full sm:w-auto sm:min-w-[110px]"
              onClick={() => {
                if (onSecondaryAction) onSecondaryAction();
                else onHide();
              }}
            />
          )}
          <Button
            type="button"
            label={resolvedPrimaryLabel}
            icon={variant === "offline" || variant === "server-error" ? "pi pi-refresh" : undefined}
            size="small"
            className="min-h-[44px] w-full sm:w-auto sm:min-w-[130px]"
            loading={loading}
            onClick={() => {
              if (onPrimaryAction) onPrimaryAction();
              else onHide();
            }}
          />
        </div>
      </div>
    </Dialog>
  );
};

type StateListener = (config: StateModalConfig | null) => void;
const listeners = new Set<StateListener>();

/**
 * Opens the global state modal (offline, server-error, empty, not-found, session-expired).
 */
export const showStateModal = (config: StateModalConfig) => {
  listeners.forEach((listener) => listener(config));
};

export const hideStateModal = () => {
  listeners.forEach((listener) => listener(null));
};

export const NetworkStatusModal = () => {
  const [modalConfig, setModalConfig] = useState<StateModalConfig | null>(() =>
    typeof navigator !== "undefined" && !navigator.onLine
      ? { variant: "offline" }
      : null
  );

  useEffect(() => {
    const handleState: StateListener = (config) => {
      setModalConfig(config);
    };
    listeners.add(handleState);

    const handleOffline = () => {
      setModalConfig({ variant: "offline" });
    };

    const handleOnline = () => {
      setModalConfig((prev) => (prev?.variant === "offline" ? null : prev));
      showToast({
        severity: "success",
        summary: "Koneksi pulih",
        detail: "Anda kembali terhubung ke internet.",
      });
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      listeners.delete(handleState);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  const handleRetry = () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      showToast({
        severity: "warn",
        summary: "Masih offline",
        detail: "Perangkat belum terhubung ke internet.",
      });
      return;
    }
    setModalConfig(null);
    window.location.reload();
  };

  return (
    <StateModal
      visible={modalConfig !== null}
      onHide={() => setModalConfig(null)}
      variant={modalConfig?.variant || "offline"}
      title={modalConfig?.title}
      description={modalConfig?.description}
      icon={modalConfig?.icon}
      primaryLabel={modalConfig?.primaryLabel}
      secondaryLabel={modalConfig?.secondaryLabel}
      onPrimaryAction={
        modalConfig?.onPrimaryAction ||
        (modalConfig?.variant === "offline" ||
        modalConfig?.variant === "server-error"
          ? handleRetry
          : () => setModalConfig(null))
      }
      onSecondaryAction={modalConfig?.onSecondaryAction}
    />
  );
};
