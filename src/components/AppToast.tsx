import { useEffect, useRef } from "react";
import { Toast, type ToastMessage } from "primereact/toast";

type ToastPayload = Omit<ToastMessage, "life"> & {
  life?: number;
};

type ToastListener = (payload: ToastPayload) => void;

const listeners = new Set<ToastListener>();

/**
 * Triggers a global PrimeReact Toast notification from any page or handler.
 */
export const showToast = (payload: ToastPayload) => {
  listeners.forEach((listener) => listener(payload));
};

export const AppToast = () => {
  const toastRef = useRef<Toast>(null);

  useEffect(() => {
    const handleToast: ToastListener = (payload) => {
      toastRef.current?.show({
        life: 3600,
        ...payload,
      });
    };
    listeners.add(handleToast);
    return () => {
      listeners.delete(handleToast);
    };
  }, []);

  return <Toast ref={toastRef} position="top-right" />;
};
