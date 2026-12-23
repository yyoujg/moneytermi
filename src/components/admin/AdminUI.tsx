import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type AdminModalProps = {
  open: boolean;
  title: string;
  description?: string;
  size?: 'md' | 'lg';
  dismissible?: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function AdminModal({ open, title, description, size = 'md', dismissible = true, onClose, children }: AdminModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, dismissible, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="admin-modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && dismissible) onClose();
      }}
    >
      <div className={`admin-modal admin-modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="admin-modal-head">
          <div>
            <h2 className="admin-modal-title">{title}</h2>
            {description && <p className="admin-modal-description">{description}</p>}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="admin-icon-button"
            aria-label="닫기"
            disabled={!dismissible}
            onClick={onClose}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
        <div className="admin-modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = '삭제',
  busy = false,
  tone = 'danger',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <AdminModal open={open} title={title} onClose={onClose} dismissible={!busy} size="md">
      <p className="admin-confirm-text">{description}</p>
      <div className="admin-modal-actions">
        <button type="button" className="admin-button admin-button-secondary" disabled={busy} onClick={onClose}>
          취소
        </button>
        <button
          type="button"
          className={`admin-button ${tone === 'danger' ? 'admin-button-danger' : 'admin-button-primary'}`}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? '처리 중…' : confirmLabel}
        </button>
      </div>
    </AdminModal>
  );
}

export function AdminLoading({ label = '불러오는 중…' }: { label?: string }) {
  return (
    <div className="admin-state" role="status">
      <span className="admin-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function AdminError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="admin-state admin-state-error" role="alert">
      <p className="admin-state-title">데이터를 불러오지 못했어요</p>
      <p className="admin-state-detail">{message}</p>
      <button type="button" className="admin-button admin-button-secondary" onClick={onRetry}>
        다시 불러오기
      </button>
    </div>
  );
}

export function AdminEmpty({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="admin-state">
      <p className="admin-state-title">{title}</p>
      {detail && <p className="admin-state-detail">{detail}</p>}
    </div>
  );
}
