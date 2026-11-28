import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { verifyOtp, requestLoginOtp } from "../services/auth.service";
import parseError, { OTP_ERROR_MESSAGE } from "../utils/parseError";
import { maskPhoneNumber } from "../utils/phoneFormatter";

export const OTP_LENGTH = 6;
export const RESEND_COOLDOWN_SECONDS = 60;

export interface UseOtpVerificationOptions {
  phoneNumber: string;
  from?: "login" | "register";
  onOtpVerified?: (from: "login" | "register") => void;
}

export function useOtpVerification({
  phoneNumber,
  from = "login",
  onOtpVerified,
}: UseOtpVerificationOptions) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: { pathname: string } } };
  const { setAuth } = useAuth();

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(RESEND_COOLDOWN_SECONDS);
  const [isResending, setIsResending] = useState(false);

  const boxRefs = useRef<(HTMLInputElement | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isVerifyingRef = useRef(false);
  const hasSucceededRef = useRef(false);
  const lastSubmittedOtpRef = useRef<string>("");

  const clearCountdown = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const focusBox = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    boxRefs.current[clamped]?.focus();
  }, []);

  const resetDigits = useCallback(() => {
    lastSubmittedOtpRef.current = "";
    setDigits(Array(OTP_LENGTH).fill(""));
    setTimeout(() => focusBox(0), 0);
  }, [focusBox]);

  useEffect(() => {
    const focusId = setTimeout(() => {
      boxRefs.current[0]?.focus();
    }, 80);

    clearCountdown();
    timerRef.current = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearCountdown();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearTimeout(focusId);
      clearCountdown();
    };
  }, [clearCountdown]);

  const otpValue = digits.join("");
  const isComplete = otpValue.length === OTP_LENGTH && !digits.includes("");

  const handleVerify = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!isComplete || isVerifyingRef.current || hasSucceededRef.current) return;

      isVerifyingRef.current = true;
      setIsLoading(true);
      setOtpError(null);

      try {
        const response = await verifyOtp(phoneNumber, otpValue);
        hasSucceededRef.current = true;
        const { userData } = response.data;

        setAuth({ userData });

        toast.success(t("common.success"));

        if (onOtpVerified) {
          onOtpVerified(from);
        } else {
          const fromPath = location.state?.from?.pathname || "/dashboard";
          navigate(fromPath, { replace: true });
        }
      } catch {
        hasSucceededRef.current = false;
        lastSubmittedOtpRef.current = "";
        // Never surface backend auth details here: an unknown user, a wrong
        // code and a locked account must be indistinguishable to the caller.
        const msg = OTP_ERROR_MESSAGE;
        toast.error(msg);
        setOtpError(msg);
        resetDigits();
      } finally {
        isVerifyingRef.current = false;
        setIsLoading(false);
      }
    },
    [
      isComplete,
      phoneNumber,
      otpValue,
      setAuth,
      location.state,
      navigate,
      resetDigits,
      from,
      onOtpVerified,
      t,
    ],
  );

  useEffect(() => {
    if (
      isComplete &&
      otpValue !== lastSubmittedOtpRef.current &&
      !hasSucceededRef.current &&
      !isVerifyingRef.current
    ) {
      lastSubmittedOtpRef.current = otpValue;
      void handleVerify();
    }
  }, [isComplete, otpValue, handleVerify]);

  const handleResend = async () => {
    if (resendTimer > 0 || isResending) return;
    hasSucceededRef.current = false;
    isVerifyingRef.current = false;
    lastSubmittedOtpRef.current = "";
    setIsResending(true);
    setOtpError(null);
    resetDigits();

    try {
      await requestLoginOtp(phoneNumber);
      toast.success(t("auth.resendOtp"));
      setResendTimer(RESEND_COOLDOWN_SECONDS);
      clearCountdown();
      timerRef.current = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            clearCountdown();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: unknown) {
      toast.error(parseError(err));
    } finally {
      setIsResending(false);
    }
  };

  const handleChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const copy = [...digits];
      copy[index] = "";
      setDigits(copy);
      return;
    }
    const copy = [...digits];
    copy[index] = clean[clean.length - 1];
    setDigits(copy);
    if (index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      focusBox(index - 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;

    const copy = [...digits];
    for (let i = 0; i < pasted.length; i++) {
      copy[i] = pasted[i];
    }
    setDigits(copy);
    focusBox(Math.min(pasted.length, OTP_LENGTH - 1));
  };

  const maskedPhone = maskPhoneNumber(phoneNumber);

  return {
    digits,
    boxRefs,
    otpError,
    isLoading,
    resendTimer,
    isResending,
    isComplete,
    maskedPhone,
    handleVerify,
    handleResend,
    handleChange,
    handleKeyDown,
    handlePaste,
  };
}
