import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { checkUsernameAvailability, type UsernameAvailabilityStatus } from '../services/usernameService';
import { normalizeUsername, validateUsername, type UsernameValidationReason } from '../services/validation';
import { useI18n } from '../context/I18nContext';
import { useAuth } from '../context/AuthContext';

interface UsernamePickerProps {
  value: string;
  onChange: (nextValue: string) => void;
  currentUid?: string;
  currentUsername?: string;
  suggestions: string[];
  label: string;
  placeholder: string;
  disabled?: boolean;
  onValidityChange?: (validAndAvailable: boolean) => void;
}

export const UsernamePicker: React.FC<UsernamePickerProps> = ({
  value,
  onChange,
  currentUid,
  currentUsername,
  suggestions,
  label,
  placeholder,
  disabled = false,
  onValidityChange,
}) => {
  const { t } = useI18n();
  const { bearerToken } = useAuth();
  const [status, setStatus] = useState<'idle' | 'checking' | 'unchanged' | UsernameAvailabilityStatus>('idle');
  const [invalidReason, setInvalidReason] = useState<UsernameValidationReason | undefined>(undefined);

  const normalized = normalizeUsername(value);
  const isUnchanged = Boolean(currentUsername && normalized === normalizeUsername(currentUsername));

  useEffect(() => {
    if (!normalized) {
      setStatus('idle');
      setInvalidReason(undefined);
      onValidityChange?.(false);
      return;
    }

    const validation = validateUsername(normalized);
    if (!validation.valid) {
      setStatus('invalid');
      setInvalidReason(validation.reason);
      onValidityChange?.(false);
      return;
    }

    if (isUnchanged) {
      setStatus('unchanged');
      setInvalidReason(undefined);
      onValidityChange?.(false);
      return;
    }

    setStatus('checking');
    setInvalidReason(undefined);
    onValidityChange?.(false);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(normalized, bearerToken);
        if (cancelled) return;
        setStatus(res.status);
        setInvalidReason(res.reason as UsernameValidationReason | undefined);
        onValidityChange?.(Boolean(res.available));
      } catch {
        if (!cancelled) {
          setStatus('idle');
          onValidityChange?.(false);
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalized, isUnchanged, currentUid, bearerToken, onValidityChange]);

  const reasonText = (reason?: UsernameValidationReason) => {
    switch (reason) {
      case 'empty':
        return t.username.invalidEmpty;
      case 'too_short':
        return t.username.invalidTooShort;
      case 'too_long':
        return t.username.invalidTooLong;
      case 'invalid_chars':
        return t.username.invalidChars;
      case 'edge_separator':
        return t.username.invalidEdgeSeparator;
      case 'consecutive_separators':
        return t.username.invalidConsecutive;
      case 'reserved':
        return t.username.invalidReserved;
      default:
        return t.username.invalidChars;
    }
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-[var(--bb-text-primary)]">{label}</label>
      <div className="relative flex items-center" dir="ltr">
        <span className="absolute left-3.5 text-sm font-mono-tabular text-[var(--bb-text-muted)] select-none">
          @
        </span>
        <input
          type="text"
          value={value}
          disabled={disabled}
          maxLength={30}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, ''))}
          className="w-full h-11 pl-8 pr-10 rounded-xl bb-silver-hairline bg-[var(--bb-bg-elevated)] text-sm font-mono-tabular text-[var(--bb-text-primary)] placeholder:text-[var(--bb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:opacity-60"
        />
        <span className="absolute right-3 flex items-center">
          {status === 'checking' && <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />}
          {(status === 'available' || status === 'reclaimable') && (
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          )}
          {(status === 'taken' || status === 'invalid') && (
            <XCircle className="w-4 h-4 text-red-500" />
          )}
        </span>
      </div>

      {status !== 'idle' && (
        <p
          className={`text-xs ${
            status === 'available' || status === 'reclaimable'
              ? 'text-emerald-500'
              : status === 'taken' || status === 'invalid'
              ? 'text-red-500'
              : 'text-[var(--bb-text-secondary)]'
          }`}
        >
          {status === 'checking' && t.username.checking}
          {status === 'unchanged' && t.username.unchanged}
          {status === 'available' && t.username.available}
          {status === 'reclaimable' && t.username.reclaimable}
          {status === 'taken' && t.username.taken}
          {status === 'invalid' && reasonText(invalidReason)}
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <span className="block text-xs text-[var(--bb-text-secondary)]">
            {t.username.suggestionsLabel}
          </span>
          <div className="flex flex-wrap gap-2" dir="ltr">
            {suggestions.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={disabled}
                onClick={() => onChange(chip)}
                className="px-2.5 py-1 rounded-lg bb-silver-hairline bg-[var(--bb-bg-elevated)] hover:bg-[var(--bb-silver-highlight)] text-xs font-mono-tabular text-[var(--bb-text-secondary)] hover:text-[var(--bb-text-primary)] transition"
              >
                @{chip}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
