import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";

export type ConfirmTone = "danger" | "success" | "primary";

type ConfirmActionDialogProps = {
  visible: boolean;
  onHide: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  icon?: string;
  loading?: boolean;
};

const TONE_STYLE: Record<
  ConfirmTone,
  { badgeClass: string; defaultIcon: string; severity?: "danger" | "success" }
> = {
  danger: {
    badgeClass: "bg-bahaya-muda text-bahaya",
    defaultIcon: "pi pi-exclamation-triangle",
    severity: "danger",
  },
  success: {
    badgeClass: "bg-teh-muda text-teh",
    defaultIcon: "pi pi-check-circle",
    severity: "success",
  },
  primary: {
    badgeClass: "bg-nila-muda text-nila",
    defaultIcon: "pi pi-info-circle",
  },
};

export const ConfirmActionDialog = ({
  visible,
  onHide,
  onConfirm,
  title,
  description,
  confirmLabel = "Ya, lanjutkan",
  cancelLabel = "Batal",
  tone = "primary",
  icon,
  loading = false,
}: ConfirmActionDialogProps) => {
  const toneConfig = TONE_STYLE[tone];
  const resolvedIcon = icon || toneConfig.defaultIcon;

  return (
    <Dialog
      visible={visible}
      onHide={() => {
        if (!loading) onHide();
      }}
      modal
      draggable={false}
      resizable={false}
      closable={!loading}
      dismissableMask={!loading}
      className="w-[92vw] max-w-md"
      header={
        <div className="flex items-center gap-3 pr-4">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${toneConfig.badgeClass}`}
          >
            <i className={`${resolvedIcon} text-base`} aria-hidden="true" />
          </span>
          <span className="text-base font-bold text-tinta">{title}</span>
        </div>
      }
      footer={
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button
            type="button"
            label={cancelLabel}
            outlined
            size="small"
            className="min-h-[44px]"
            disabled={loading}
            onClick={onHide}
          />
          <Button
            type="button"
            label={confirmLabel}
            icon={resolvedIcon}
            severity={toneConfig.severity}
            size="small"
            className="min-h-[44px]"
            loading={loading}
            disabled={loading}
            onClick={() => void onConfirm()}
          />
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{description}</p>
    </Dialog>
  );
};
