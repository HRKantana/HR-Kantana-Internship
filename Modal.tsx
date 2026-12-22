import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  kicker?: string;
  maxWidthClass?: string;
  role?: 'dialog' | 'alertdialog';
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  kicker,
  maxWidthClass = 'max-w-xl',
  role = 'dialog',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#161B22]/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role={role}
        aria-modal="true"
        aria-labelledby="modal-heading"
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-xl bg-white text-[#161B22] border border-[#C3CBD6] shadow-xl overflow-hidden`}
      >
        <header className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#C3CBD6] shrink-0">
          <div className="min-w-0">
            {kicker && (
              <p className="font-mono text-[11px] font-medium text-[#00468B] uppercase tracking-wider mb-0.5">
                {kicker}
              </p>
            )}
            <h2
              id="modal-heading"
              className="font-title font-semibold text-lg text-[#161B22]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-xs text-[#424B57] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded flex items-center justify-center text-[#424B57] hover:bg-[#E8EDF4] hover:text-[#161B22] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
