import React, { useCallback, useEffect, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { formatAppErrorMessage } from '../services/errorFormat';
import { BlackBoxCaptchaScene } from './three/BlackBoxCaptchaScene';
import type { CaptchaModelVariant } from './three/blackBoxArtifacts';

export interface CaptchaPassPayload {
  passToken: string;
  expiresAt: number;
}

interface AccessibleChoice {
  id: string;
  dirKey: 'north' | 'east' | 'south' | 'west';
  tiltKey: 'up' | 'level' | 'down';
}

interface CaptchaChallengeResponse {
  challengeId: string;
  mode: '3d' | 'accessible';
  variant: CaptchaModelVariant;
  expiresAt: number;
  ttlSeconds: number;
  maxAttempts: number;
  remainingAttempts: number;
  startYawDeg: number;
  startPitchDeg: number;
  targetPreviewSvg: string | null;
  accessiblePrompt: {
    startDir: 'north' | 'east' | 'south' | 'west';
    startTilt: 'up' | 'level' | 'down';
    moves: Array<'turn_cw_90' | 'turn_ccw_90' | 'turn_180' | 'tilt_invert'>;
    choices: AccessibleChoice[];
  } | null;
}

function normalizeYaw(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

function clampPitch(deg: number): number {
  return Math.max(-65, Math.min(65, Math.round(deg)));
}

export const HumanCaptchaGate: React.FC<{
  onVerified: (pass: CaptchaPassPayload) => void;
  initialError?: string | null;
}> = ({ onVerified, initialError = null }) => {
  const { t, locale, dir } = useI18n();
  const [mode, setMode] = useState<'3d' | 'accessible'>('3d');
  const [challenge, setChallenge] = useState<CaptchaChallengeResponse | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [yawDeg, setYawDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string>('');
  const [remainingAttempts, setRemainingAttempts] = useState<number>(5);
  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    if (initialError) {
      setErrorMsg(initialError);
    }
  }, [initialError]);

  const loadChallenge = useCallback(
    async (targetMode: '3d' | 'accessible') => {
      setLoadingChallenge(true);
      setExhausted(false);
      setSelectedChoiceId('');
      try {
        const res = await fetch('/api/captcha/challenge', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: targetMode }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw Object.assign(new Error(data?.message || 'Challenge failed'), {
            code: data?.code || (res.status === 429 ? 'RATE_LIMITED' : 'CAPTCHA_LOAD_FAILED'),
          });
        }

        const payload = data as CaptchaChallengeResponse;
        setChallenge(payload);
        setYawDeg(payload.startYawDeg);
        setPitchDeg(payload.startPitchDeg);
        setRemainingAttempts(payload.remainingAttempts);
        setSecondsLeft(Math.max(1, Math.ceil((payload.expiresAt - Date.now()) / 1000)));
        if (!initialError) {
          setErrorMsg(null);
        }
      } catch (err) {
        setChallenge(null);
        setErrorMsg(formatAppErrorMessage(err, t, locale));
      } finally {
        setLoadingChallenge(false);
      }
    },
    [initialError, locale, t]
  );

  useEffect(() => {
    void loadChallenge(mode);
  }, [loadChallenge, mode]);

  useEffect(() => {
    if (!challenge) return undefined;
    const timer = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        setExhausted(true);
        setErrorMsg(t.captcha.expiredError);
        window.clearInterval(timer);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [challenge, t.captcha.expiredError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge || verifying || exhausted || secondsLeft <= 0) return;
    if (challenge.mode === 'accessible' && !selectedChoiceId) return;

    setVerifying(true);
    setErrorMsg(null);

    try {
      const bodyPayload =
        challenge.mode === 'accessible'
          ? { challengeId: challenge.challengeId, choiceId: selectedChoiceId }
          : { challengeId: challenge.challengeId, yawDeg, pitchDeg };

      const res = await fetch('/api/captcha/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.verified || typeof data?.passToken !== 'string') {
        if (typeof data?.remainingAttempts === 'number') {
          setRemainingAttempts(data.remainingAttempts);
        }
        if (
          data?.challengeExhausted ||
          data?.code === 'CAPTCHA_EXPIRED' ||
          data?.code === 'CAPTCHA_NOT_FOUND' ||
          data?.code === 'CAPTCHA_ALREADY_USED' ||
          data?.code === 'CAPTCHA_VISITOR_INVALID' ||
          data?.code === 'CAPTCHA_ATTEMPTS_EXCEEDED'
        ) {
          setExhausted(true);
        }
        const errObj = Object.assign(new Error(data?.message || 'Verification failed'), {
          code: data?.code || (res.status === 429 ? 'RATE_LIMITED' : 'CAPTCHA_INCORRECT'),
        });
        setErrorMsg(formatAppErrorMessage(errObj, t, locale));
        return;
      }

      onVerified({
        passToken: data.passToken,
        expiresAt: Number(data.expiresAt || Date.now() + 180_000),
      });
    } catch (err) {
      setErrorMsg(formatAppErrorMessage(err, t, locale));
    } finally {
      setVerifying(false);
    }
  };

  const targetSvgSrc =
    challenge?.targetPreviewSvg
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(challenge.targetPreviewSvg)}`
      : null;

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="rounded-2xl border border-slate-800 bg-[#0A0B0E] p-4 sm:p-5 space-y-4 text-[#F8FAFC]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#3B82F6]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t.captcha.badge}</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
            {t.captcha.title}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">{t.captcha.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setMode((prev) => (prev === '3d' ? 'accessible' : '3d'));
          }}
          className="shrink-0 h-8 px-2.5 rounded-lg border border-slate-700/80 bg-[#111318] hover:border-slate-500 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5 transition"
          title={mode === '3d' ? t.captcha.switchToAccessible : t.captcha.switchTo3d}
        >
          {mode === '3d' ? (
            <>
              <Accessibility className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span className="hidden sm:inline">{t.captcha.switchToAccessible}</span>
            </>
          ) : (
            <>
              <Box className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span className="hidden sm:inline">{t.captcha.switchTo3d}</span>
            </>
          )}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#111318] border border-slate-800/80 text-[11px] font-mono-tabular text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>{t.captcha.timeRemaining.replace('{seconds}', String(secondsLeft))}</span>
        </span>
        <span>{t.captcha.remainingAttempts.replace('{count}', String(remainingAttempts))}</span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-950/30 p-3 flex items-start gap-2 text-xs text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {loadingChallenge ? (
        <div className="h-[240px] rounded-xl border border-slate-800 bg-[#111318] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#3B82F6]" />
        </div>
      ) : challenge?.mode === 'accessible' && challenge.accessiblePrompt ? (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-[#111318] p-3.5">
          <p className="text-xs text-slate-300 leading-relaxed">
            {t.captcha.instructionsAccessible}
          </p>

          <div className="rounded-lg bg-[#0A0B0E] border border-slate-800/90 p-2.5 text-xs space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              {t.captcha.startOrientationLabel}
            </div>
            <div className="text-white font-semibold">
              {t.captcha.directions[challenge.accessiblePrompt.startDir]} ·{' '}
              {t.captcha.tilts[challenge.accessiblePrompt.startTilt]}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              {t.captcha.sequenceLabel}
            </div>
            <ol className="space-y-1 list-decimal list-inside text-xs text-slate-200">
              {challenge.accessiblePrompt.moves.map((m, idx) => (
                <li key={`${m}-${idx}`}>{t.captcha.moves[m]}</li>
              ))}
            </ol>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              {t.captcha.selectOutcomeLabel}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {challenge.accessiblePrompt.choices.map((c) => {
                const selected = selectedChoiceId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={exhausted || verifying}
                    onClick={() => setSelectedChoiceId(c.id)}
                    className={`text-start px-3 py-2 rounded-lg border text-xs transition ${
                      selected
                        ? 'border-[#3B82F6] bg-[#2563EB]/20 text-white font-semibold'
                        : 'border-slate-700/80 bg-[#0A0B0E] hover:border-slate-500 text-slate-300'
                    }`}
                  >
                    {t.captcha.directions[c.dirKey]} · {t.captcha.tilts[c.tiltKey]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : challenge ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">{t.captcha.instructions3d}</p>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-stretch">
            <div className="sm:col-span-2 rounded-xl border border-slate-800 bg-[#111318] p-2.5 flex flex-col items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                {t.captcha.targetLabel}
              </span>
              {targetSvgSrc && (
                <img
                  src={targetSvgSrc}
                  alt={t.captcha.targetLabel}
                  className="w-36 h-36 sm:w-full sm:h-40 object-contain rounded-lg select-none pointer-events-none"
                  draggable={false}
                />
              )}
              <span className="text-[10px] text-slate-500 font-mono-tabular uppercase">
                {challenge.variant}
              </span>
            </div>

            <div className="sm:col-span-3 flex flex-col gap-2">
              <BlackBoxCaptchaScene
                variant={challenge.variant}
                yawDeg={yawDeg}
                pitchDeg={pitchDeg}
                onOrientationChange={(nextYaw, nextPitch) => {
                  setYawDeg(nextYaw);
                  setPitchDeg(nextPitch);
                }}
                fallbackLabel={t.captcha.fallback2dLabel}
                interactiveLabel={t.captcha.interactiveLabel}
              />
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#111318] p-2"
            dir="ltr"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={exhausted || verifying}
                onClick={() => setYawDeg((y) => normalizeYaw(y - 20))}
                aria-label={t.captcha.rotateLeft}
                title={t.captcha.rotateLeft}
                className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#0A0B0E] hover:border-[#3B82F6] text-slate-200 inline-flex items-center justify-center transition disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={exhausted || verifying}
                onClick={() => setYawDeg((y) => normalizeYaw(y + 20))}
                aria-label={t.captcha.rotateRight}
                title={t.captcha.rotateRight}
                className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#0A0B0E] hover:border-[#3B82F6] text-slate-200 inline-flex items-center justify-center transition disabled:opacity-50"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={exhausted || verifying}
                onClick={() => setPitchDeg((p) => clampPitch(p - 15))}
                aria-label={t.captcha.tiltUp}
                title={t.captcha.tiltUp}
                className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#0A0B0E] hover:border-[#3B82F6] text-slate-200 inline-flex items-center justify-center transition disabled:opacity-50"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={exhausted || verifying}
                onClick={() => setPitchDeg((p) => clampPitch(p + 15))}
                aria-label={t.captcha.tiltDown}
                title={t.captcha.tiltDown}
                className="h-8 w-8 rounded-lg border border-slate-700/80 bg-[#0A0B0E] hover:border-[#3B82F6] text-slate-200 inline-flex items-center justify-center transition disabled:opacity-50"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={exhausted || verifying}
              onClick={() => {
                setYawDeg(challenge.startYawDeg);
                setPitchDeg(challenge.startPitchDeg);
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-700/80 bg-[#0A0B0E] hover:border-slate-500 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1.5 transition disabled:opacity-50"
              dir={dir}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.captcha.resetPose}</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={loadingChallenge || verifying}
          onClick={() => {
            setErrorMsg(null);
            void loadChallenge(mode);
          }}
          className="h-11 px-3.5 rounded-xl border border-slate-700/80 bg-[#111318] hover:border-slate-500 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loadingChallenge ? 'animate-spin' : ''}`} />
          <span>{t.captcha.refreshChallenge}</span>
        </button>

        <button
          type="submit"
          disabled={
            loadingChallenge ||
            verifying ||
            exhausted ||
            secondsLeft <= 0 ||
            !challenge ||
            (challenge.mode === 'accessible' && !selectedChoiceId)
          }
          className="flex-1 h-11 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{verifying ? t.captcha.verifying : t.captcha.verifyButton}</span>
        </button>
      </div>
    </form>
  );
};
