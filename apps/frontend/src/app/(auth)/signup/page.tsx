"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, FormField, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  ViewIcon,
  ViewOffSlashIcon,
  InformationCircleIcon,
  MailCheckIcon,
} from "@hugeicons/core-free-icons";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Control ids, in page order (the code field belongs to the second step). */
const FIELD_ORDER = ["fullName", "signup-email", "signup-password", "signup-otp"] as const;

type SignUpField = (typeof FIELD_ORDER)[number];

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.97 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

function SignUpContent() {
  const searchParams = useSearchParams();
  const { loginWithGoogle } = useAuth();
  const sessionCode = searchParams.get("session_code");

  // Signed-in visitors are sent on by the (auth) layout.

  // Form states
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  // Step state: "form" | "verify"
  const [step, setStep] = React.useState<"form" | "verify">("form");
  const [otp, setOtp] = React.useState("");
  // Form errors
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<SignUpField>();

  const validateForm = () => {
    const newErrors: FieldErrors<SignUpField> = {};

    if (!fullName.trim()) {
      newErrors.fullName = "Full name is required";
    }

    if (!email.trim()) {
      newErrors["signup-email"] = "Email is required";
    } else if (!EMAIL_REGEX.test(email.trim())) {
      newErrors["signup-email"] = "Please enter a valid email (e.g. you@company.com)";
    }

    if (!password) {
      newErrors["signup-password"] = "Password is required";
    } else if (password.length < 8) {
      newErrors["signup-password"] = "Password must be at least 8 characters";
    }

    setErrors(newErrors);
    focusFirstError([...FIELD_ORDER]);
    return Object.keys(newErrors).length === 0;
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    // Advance to OTP verify step
    console.log("Mock sign up created:", { fullName, email, sessionCode });
    setStep("verify");
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) {
      setErrors({ "signup-otp": "Please enter the complete 6-digit code" });
      focusFirstError(["signup-otp"]);
      return;
    }
    setErrors({});
    // Dummy api verification
    console.log("Verifying OTP:", otp, "for email:", email, "sessionCode:", sessionCode);
  };

  const handleResendOtp = () => {
    setOtp("");
    setErrors({});
    console.log("Resending OTP code to:", email);
  };

  const handleGoogleLogin = () => {
    loginWithGoogle();
  };

  return (
    <>
      {/* Alert if session code is provided in url */}
      {sessionCode && step === "form" && (
        <Alert variant="info" className="relative">
          <HugeIcon icon={InformationCircleIcon} size={16} />
          <AlertTitle>Joining session {sessionCode}</AlertTitle>
          <AlertDescription>
            After you verify your email, we&apos;ll take you straight to the session.
          </AlertDescription>
        </Alert>
      )}

      <Card className="w-full shadow-sm">
        {step === "form" ? (
          /* Step 1: Create Account Form */
          <>
            <CardHeader className="space-y-1">
              <CardTitle className="text-2xl font-semibold">
                Create your account
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              <form onSubmit={handleCreateAccount} className="space-y-4" noValidate>
                {/* Full Name */}
                <FormField
                  id="fullName"
                  label="Full name"
                  required
                  error={errors.fullName}
                >
                  <Input
                    {...fieldControlProps("fullName", errors.fullName)}
                    aria-required
                    placeholder="Your name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError("fullName");
                    }}
                  />
                </FormField>

                {/* Email */}
                <FormField
                  id="signup-email"
                  label="Email"
                  required
                  error={errors["signup-email"]}
                >
                  <Input
                    {...fieldControlProps("signup-email", errors["signup-email"])}
                    aria-required
                    type="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError("signup-email");
                    }}
                  />
                </FormField>

                {/* Password with Eye Icon */}
                <FormField
                  id="signup-password"
                  label="Password"
                  required
                  error={errors["signup-password"]}
                >
                  <div className="relative">
                    <Input
                      {...fieldControlProps("signup-password", errors["signup-password"])}
                      aria-required
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      className="pr-10"
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError("signup-password");
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <HugeIcon icon={ViewOffSlashIcon} size={16} />
                      ) : (
                        <HugeIcon icon={ViewIcon} size={16} />
                      )}
                    </button>
                  </div>
                </FormField>

                {/* Create account button */}
                <Button type="submit" className="w-full cursor-pointer">
                  Create account
                </Button>
              </form>

              {/* OR Divider */}
              <div className="relative flex items-center justify-center my-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <span className="relative bg-card px-2 text-xs text-muted-foreground font-medium">
                  or
                </span>
              </div>

              {/* Google Button */}
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2 cursor-pointer"
                onClick={handleGoogleLogin}
              >
                <GoogleIcon />
                <span>Continue with Google</span>
              </Button>

              {/* Already have an account? Sign in */}
              <div className="space-y-3 text-center pt-2">
                <p className="text-sm text-muted-foreground">
                  Already have an account?{" "}
                  <Link
                    href={
                      sessionCode
                        ? `/signin?session_code=${encodeURIComponent(sessionCode)}`
                        : "/signin"
                    }
                    className="text-foreground font-medium underline underline-offset-4 hover:text-primary transition-colors"
                  >
                    Sign in
                  </Link>
                </p>
                <p className="text-xs text-muted-foreground">
                  By continuing, you agree to the{" "}
                  <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
                    Terms of use
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
                    Privacy notice
                  </Link>
                  .
                </p>
              </div>
            </CardContent>
          </>
        ) : (
          /* Step 2: Check your email (OTP Verification) */
          <>
            <CardHeader className="space-y-1 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-2">
                <HugeIcon icon={MailCheckIcon} size={24} />
              </div>
              <CardTitle className="text-2xl font-semibold">
                Check your email
              </CardTitle>
              <CardDescription>
                We sent a 6-digit code to <span className="font-medium text-foreground">{email}</span>.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              <form onSubmit={handleVerifyOtp} className="space-y-6" noValidate>
                <div className="space-y-2">
                  <Label
                    htmlFor="signup-otp"
                    className="text-center block text-xs text-muted-foreground"
                  >
                    Enter 6-digit verification code
                  </Label>
                  <InputOTP
                    id="signup-otp"
                    maxLength={6}
                    value={otp}
                    onChange={(val) => {
                      setOtp(val);
                      clearFieldError("signup-otp");
                    }}
                    containerClassName="justify-center"
                    aria-invalid={Boolean(errors["signup-otp"])}
                    aria-describedby={
                      errors["signup-otp"] ? "signup-otp-error" : undefined
                    }
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                  <FieldError
                    id="signup-otp"
                    error={errors["signup-otp"]}
                    className="text-center"
                  />
                </div>

                <div className="space-y-2.5">
                  <Button type="submit" className="w-full cursor-pointer">
                    Verify and continue
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full cursor-pointer"
                    onClick={handleResendOtp}
                  >
                    Resend a code
                  </Button>
                </div>
              </form>

              <div className="text-center pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setStep("form")}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Wrong email address? Change details
                </button>
              </div>
            </CardContent>
          </>
        )}
      </Card>
    </>
  );
}

export default function SignUpPage() {
  return (
    <React.Suspense fallback={null}>
      <SignUpContent />
    </React.Suspense>
  );
}

