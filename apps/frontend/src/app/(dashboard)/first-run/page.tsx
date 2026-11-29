"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormAlert, FormField, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import axios from "axios";
import { lookupSessionByCode } from "@/services/testing.service";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Building03Icon,
  Ticket01Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";

/** Lookup refusals that are about the code itself (unknown, used up, gone). */
const CODE_ERROR_STATUSES = [404, 409, 410];

export default function FirstRunScreen6Page() {
  const router = useRouter();
  const { user } = useAuth();
  const [sessionCode, setSessionCode] = React.useState("");
  const [joinError, setJoinError] = React.useState<string | null>(null);
  const [isJoining, setIsJoining] = React.useState(false);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<"session-code">();

  const firstName = user?.name ? user.name.split(" ")[0] : "there";

  const handleJoinSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = sessionCode.trim();
    setJoinError(null);

    const showCodeError = (message: string) => {
      setErrors({ "session-code": message });
      focusFirstError(["session-code"]);
    };

    if (!code) {
      showCodeError("Enter a session code.");
      return;
    }

    setErrors({});
    setIsJoining(true);

    try {
      await lookupSessionByCode(code);
      router.push(`/sessions/${encodeURIComponent(code)}`);
    } catch (err: unknown) {
      const server = serverFieldErrors<"session-code">(
        err,
        { code: "session-code" },
        { fallback: "Couldn't join the session.", labels: { code: "Session code" } }
      );
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status && CODE_ERROR_STATUSES.includes(status)) {
        showCodeError(
          server.formError ??
            "Session not found or expired. Check the code and try again."
        );
      } else {
        setErrors(server.fieldErrors);
        setJoinError(server.formError);
        focusFirstError(["session-code"]);
      }
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-16 flex flex-col items-center justify-center min-h-[calc(100vh-4rem)]">
      {/* Heading (Node 814:9805) */}
      <div className="text-center max-w-xl mx-auto space-y-2 mb-10">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground font-heading">
          Welcome, {firstName}. How do you want to start?
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base">
          You can do both later. Your role is set separately in each project.
        </p>
      </div>

      {/* Options Cards (Node 814:9809) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
        {/* Option 1: Create a workspace (Node 814:9810) */}
        <div className="rounded-[14px] border border-border bg-card text-card-foreground p-6 flex flex-col justify-between shadow-xs hover:border-primary/50 transition-colors">
          <div className="space-y-4">
            <div className="h-10 w-10 rounded-full bg-primary-subtle text-primary-text flex items-center justify-center">
              <HugeIcon icon={Building03Icon} size={20} />
            </div>

            <div className="space-y-2">
              <h2 className="text-lg font-bold text-foreground font-heading">
                Create a workspace
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                For designers and teams who run tests and invite clients, developers or project managers.
              </p>
            </div>
          </div>

          <div className="pt-6 mt-auto">
            <Button asChild className="w-full h-8 text-sm font-semibold rounded-[10px]">
              <Link href="/workspaces/new">Create workspace</Link>
            </Button>
          </div>
        </div>

        {/* Option 2: Join testing session with a code (Node 814:9823) */}
        <div className="rounded-[14px] border border-border bg-card text-card-foreground p-6 flex flex-col justify-between shadow-xs hover:border-primary/50 transition-colors">
          <div className="space-y-4">
            <div className="h-10 w-10 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center">
              <HugeIcon icon={Ticket01Icon} size={20} />
            </div>

            <div className="space-y-2">
              <h2 className="text-lg font-bold text-foreground font-heading">
                Join testing session with a code
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                A designer sent you a session code or link to test a design. No workspace needed.
              </p>
            </div>
          </div>

          <form onSubmit={handleJoinSession} className="space-y-3 pt-4 mt-auto" noValidate>
            <FormAlert message={joinError} className="py-2" />

            <FormField
              id="session-code"
              label="Session code"
              error={errors["session-code"]}
              labelClassName="text-xs font-medium text-foreground"
            >
              <Input
                {...fieldControlProps("session-code", errors["session-code"])}
                placeholder="e.g. CYC-4821"
                value={sessionCode}
                onChange={(e) => {
                  setSessionCode(e.target.value.toUpperCase());
                  clearFieldError("session-code");
                }}
                className="h-8 text-sm font-mono uppercase"
              />
            </FormField>

            <Button
              type="submit"
              variant="outline"
              disabled={isJoining}
              className="w-full h-8 text-sm font-semibold rounded-[10px] cursor-pointer"
            >
              {isJoining ? (
                <>
                  <HugeIcon icon={Loading03Icon} size={14} className="mr-2 animate-spin" />
                  <span>Joining...</span>
                </>
              ) : (
                <span>Join session</span>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
