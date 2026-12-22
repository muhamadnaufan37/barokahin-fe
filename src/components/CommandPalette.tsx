import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import { PublicCategory } from "../types";

interface CommandPaletteProps {
  open: boolean;
  categories: PublicCategory[];
  onClose: () => void;
}

interface CommandItem {
  label: string;
  description: string;
  icon: string;
  href: string;
  keywords: string;
}

const BASE_COMMANDS: CommandItem[] = [
  {
    label: "Beranda",
    description: "Kembali ke halaman utama",
    icon: "pi pi-home",
    href: "/",
    keywords: "home utama",
  },
  {
    label: "Jelajahi katalog",
    description: "Cari barang terkurasi",
    icon: "pi pi-shopping-bag",
    href: "/katalog",
    keywords: "barang produk cari",
  },
  {
    label: "Kegiatan dan dana",
    description: "Lihat laporan penggunaan dana",
    icon: "pi pi-chart-bar",
    href: "/kegiatan",
    keywords: "dampak charity laporan",
  },
  {
    label: "Ajukan donasi barang",
    description: "Mulai titipkan barang layak pakai",
    icon: "pi pi-gift",
    href: "/donasi-barang",
    keywords: "donasi donatur",
  },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  categories,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const commands = useMemo(() => {
    const categoryCommands = categories.map((category) => ({
      label: category.nama,
      description: "Lihat barang dalam kategori ini",
      icon: "pi pi-tag",
      href: `/katalog?kategori=${encodeURIComponent(category.slug)}`,
      keywords: `${category.slug} kategori`,
    }));
    return [...BASE_COMMANDS, ...categoryCommands];
  }, [categories]);

  const filteredCommands = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
    if (!normalizedQuery) return commands;
    const matches = commands.filter((command) =>
      `${command.label} ${command.description} ${command.keywords}`
        .toLocaleLowerCase("id-ID")
        .includes(normalizedQuery)
    );
    return [
      {
        label: `Cari "${query.trim()}" di katalog`,
        description: "Tampilkan barang yang sesuai kata kunci",
        icon: "pi pi-search",
        href: `/katalog?q=${encodeURIComponent(query.trim())}`,
        keywords: "pencarian katalog",
      },
      ...matches,
    ];
  }, [commands, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }

    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const runCommand = (href: string) => {
    navigate(href);
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) =>
        filteredCommands.length ? (index + 1) % filteredCommands.length : 0
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        filteredCommands.length
          ? (index - 1 + filteredCommands.length) % filteredCommands.length
          : 0
      );
    } else if (event.key === "Enter" && filteredCommands[activeIndex]) {
      event.preventDefault();
      runCommand(filteredCommands[activeIndex].href);
    } else if (event.key === "Tab") {
      const dialog = event.currentTarget;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), a[href]'
        )
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-tinta/45 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="command-title"
            className="w-full max-w-xl overflow-hidden rounded-pop border border-garis bg-putih text-tinta shadow-float"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            onKeyDown={handleKeyDown}
          >
            <h2 id="command-title" className="sr-only">
              Pencarian cepat
            </h2>
            <div className="flex items-center gap-2.5 border-b border-garis px-4 py-3">
              <i className="pi pi-search text-sm text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Mau ke mana?"
                aria-label="Cari halaman atau kategori"
                aria-controls="command-results"
                className="min-w-0 flex-1 bg-transparent text-sm text-tinta placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded border border-garis bg-kertas px-2 py-0.5 text-[11px] font-semibold text-muted hover:border-nila hover:text-nila"
              >
                Esc
              </button>
            </div>
            <p className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {query ? "Hasil pencarian" : "Jelajahi Barokahinn"}
            </p>
            <ul
              id="command-results"
              className="max-h-80 space-y-1 overflow-y-auto px-2 pb-2"
              role="listbox"
            >
              {filteredCommands.length ? (
                filteredCommands.map((command, index) => (
                  <li key={command.href} role="option" aria-selected={index === activeIndex}>
                    <button
                      type="button"
                      className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-kartu px-3 py-2 text-left transition-colors ${
                        index === activeIndex
                          ? "bg-nila-muda text-nila-tua"
                          : "text-tinta hover:bg-kertas"
                      }`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runCommand(command.href)}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          index === activeIndex
                            ? "bg-nila text-putih"
                            : "bg-kertas text-muted"
                        }`}
                        aria-hidden="true"
                      >
                        <i className={`${command.icon} text-xs`} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm font-semibold">
                          {command.label}
                        </strong>
                        <span className="block truncate text-xs text-muted">
                          {command.description}
                        </span>
                      </span>
                      <i
                        className="pi pi-arrow-up-left shrink-0 text-xs text-muted"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-4 py-6 text-center text-xs text-muted">
                  Belum ada hasil. Coba kata kunci lain.
                </li>
              )}
            </ul>
            <div className="flex items-center justify-between border-t border-garis bg-kertas/60 px-4 py-2 text-[11px] text-muted">
              <span>
                <kbd className="rounded border border-garis bg-putih px-1 py-0.5 font-mono text-[10px]">↑</kbd>{" "}
                <kbd className="rounded border border-garis bg-putih px-1 py-0.5 font-mono text-[10px]">↓</kbd>{" "}
                untuk memilih
              </span>
              <span>
                <kbd className="rounded border border-garis bg-putih px-1 py-0.5 font-mono text-[10px]">Enter</kbd>{" "}
                untuk membuka
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
