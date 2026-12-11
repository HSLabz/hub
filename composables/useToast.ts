export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
  duration: number;
}

export interface AddToastOptions {
  title?: string;
  message: string;
  variant?: ToastVariant;
  duration?: number;
}

const MAX_TOASTS = 5;
const DEFAULT_DURATION_MS = 4000;
const ERROR_DURATION_MS = 5500;

function generateToastId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useToast() {
  const toasts = useState<ToastItem[]>('sm_toasts', () => []);

  function dismissToast(id: string): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  function showToast(options: AddToastOptions): string {
    const variant: ToastVariant = options.variant ?? 'info';
    const duration =
      options.duration ?? (variant === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

    const item: ToastItem = {
      id: generateToastId(),
      title: options.title,
      message: options.message,
      variant,
      duration,
    };

    const next = [...toasts.value, item];
    toasts.value = next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;

    if (import.meta.client && duration > 0) {
      window.setTimeout(() => {
        dismissToast(item.id);
      }, duration);
    }

    return item.id;
  }

  function success(message: string, title?: string): string {
    return showToast({ variant: 'success', message, title });
  }

  function error(message: string, title?: string): string {
    return showToast({ variant: 'error', message, title });
  }

  function warning(message: string, title?: string): string {
    return showToast({ variant: 'warning', message, title });
  }

  function info(message: string, title?: string): string {
    return showToast({ variant: 'info', message, title });
  }

  function clearToasts(): void {
    toasts.value = [];
  }

  return {
    toasts: readonly(toasts),
    showToast,
    success,
    error,
    warning,
    info,
    dismissToast,
    clearToasts,
  };
}
