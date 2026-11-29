"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors } from "@/lib/use-field-errors";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COUNTDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<"forgot-email">();
  const [submitted, setSubmitted] = React.useState(false);
  const [countdown, setCountdown] = React.useState(COUNTDOWN_SECONDS);

  React.useEffect(() => {
    if (!submitted || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [submitted, countdown]);

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const showEmailError = (message: string) => {
      setErrors({ "forgot-email": message });
      focusFirstError(["forgot-email"]);
    };
    if (!email.trim()) {
      showEmailError("Email is required");
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      showEmailError("Please enter a valid email (e.g. you@company.com)");
      return;
    }
    setErrors({});
    setSubmitted(true);
    setCountdown(COUNTDOWN_SECONDS);
  };

  const handleResend = () => {
    console.log("Resending reset password link to:", email);
    setCountdown(COUNTDOWN_SECONDS);
  };

  return (
    <Card className="w-full shadow-sm">
              <CardHeader className="space-y-1">
                <CardTitle className="text-2xl font-semibold">
                  {submitted ? "Check your email" : "Reset your password"}
                </CardTitle>
                <CardDescription>
                  {submitted
                    ? `If an account exists for ${email}, we sent a link to reset your password.`
                    : "Enter your email and we'll send you a reset link."}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {submitted ? (
                  <div className="space-y-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full cursor-pointer disabled:cursor-not-allowed"
                      disabled={countdown > 0}
                      onClick={handleResend}
                    >
                      {countdown > 0
                        ? `Resend email (${formatCountdown(countdown)})`
                        : "Resend email"}
                    </Button>

                    <Button variant="ghost" asChild className="w-full">
                      <Link href="/signin">Back to sign in</Link>
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <FormField
                      id="forgot-email"
                      label="Email"
                      required
                      error={errors["forgot-email"]}
                    >
                      <Input
                        {...fieldControlProps("forgot-email", errors["forgot-email"])}
                        aria-required
                        type="email"
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearFieldError("forgot-email");
                        }}
                      />
                    </FormField>

                    <Button type="submit" className="w-full cursor-pointer">
                      Send reset link
                    </Button>

                    <div className="pt-2">
                      <Button variant="ghost" asChild className="w-full">
                        <Link href="/signin">Back to sign in</Link>
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
  );
}
