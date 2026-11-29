"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FormAlert } from "@/components/ui/form-field";
import {
  InviteEmailRows,
  inviteFailureMessage,
  inviteRowErrors,
  useInviteRows,
} from "@/components/projects/InviteEmailRows";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  UserAdd01Icon,
  Cancel01Icon,
  Add01Icon,
  InformationCircleIcon,
  CheckmarkCircle02Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { inviteWorkspaceMember } from "@/services/workspace.service";

export interface InviteWorkspaceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  workspaceName?: string;
}

export function InviteWorkspaceDialog({
  isOpen,
  onClose,
  workspaceId,
  workspaceName = "Workspace",
}: InviteWorkspaceDialogProps) {
  const invites = useInviteRows("invite-workspace-email");
  const [isSent, setIsSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<string>();

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const toInvite = invites.rows.filter((row) => row.email.trim());
    // The failed rows were cleared after others went out: nothing left to send.
    if (toInvite.length === 0 && sentCount > 0) {
      setIsSent(true);
      return;
    }
    const invalid = inviteRowErrors(invites.rows);
    if (toInvite.length === 0) {
      invalid[invites.rows[0].id] = "Enter at least one email address.";
    }

    setErrors(invalid);
    setErrorMessage("");
    if (Object.keys(invalid).length > 0) {
      focusFirstError(invites.rows.map((row) => row.id));
      return;
    }

    if (!workspaceId) {
      setErrorMessage("No active workspace selected.");
      return;
    }

    setIsLoading(true);

    try {
      const results = await Promise.allSettled(
        toInvite.map((row) =>
          inviteWorkspaceMember(workspaceId, row.email.trim(), "MEMBER")
        )
      );

      const failed: typeof toInvite = [];
      const failures: FieldErrors<string> = {};
      results.forEach((result, i) => {
        if (result.status === "rejected") {
          failed.push(toInvite[i]);
          failures[toInvite[i].id] = inviteFailureMessage(result.reason);
        }
      });
      setSentCount((count) => count + toInvite.length - failed.length);

      if (failed.length === 0) {
        setIsSent(true);
        return;
      }
      // Keep only the emails that still need inviting.
      invites.setRows(failed);
      setErrors(failures);
      focusFirstError(failed.map((row) => row.id));
    } catch {
      setErrorMessage("Couldn't send the invitations. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    invites.resetRows();
    setErrors({});
    setIsSent(false);
    setErrorMessage("");
    setSentCount(0);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-workspace-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="fixed inset-0" aria-hidden="true" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-[500px] bg-card border border-border rounded-[14px] p-6 shadow-xl flex flex-col gap-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between w-full">
          <div className="flex flex-col gap-1">
            <h2
              id="invite-workspace-title"
              className="font-heading text-xl font-medium leading-7 text-foreground tracking-[-0.24px]"
            >
              Invite to workspace
            </h2>
            <p className="text-sm text-muted-foreground">
              Invite teammates to {workspaceName}.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="size-8 rounded-[10px] flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            <HugeIcon icon={Cancel01Icon} size={16} />
          </button>
        </div>

        {isSent ? (
          <div className="flex flex-col items-center justify-center py-6 text-center gap-3">
            <div className="size-12 rounded-full bg-primary-subtle text-primary-text flex items-center justify-center">
              <HugeIcon icon={CheckmarkCircle02Icon} size={28} />
            </div>
            <p className="text-base font-semibold text-foreground">
              {sentCount === 1
                ? "Invitation sent!"
                : `Invitations sent to ${sentCount} teammates!`}
            </p>
            <p className="text-sm text-muted-foreground max-w-xs">
              They can now view and collaborate in {workspaceName}.
            </p>
            <Button
              type="button"
              onClick={handleClose}
              className="mt-2 h-8 px-4 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium cursor-pointer"
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSend} noValidate className="flex flex-col gap-5">
            <FormAlert message={errorMessage} />
            {sentCount > 0 && (
              <Alert variant="info">
                <HugeIcon icon={InformationCircleIcon} size={16} />
                <AlertDescription className="text-xs">
                  {sentCount === 1 ? "1 invitation" : `${sentCount} invitations`} sent.
                  Fix or clear the ones that failed.
                </AlertDescription>
              </Alert>
            )}

            {/* Email input rows */}
            <div className="space-y-3">
              <Label htmlFor={invites.rows[0]?.id} className="text-sm font-medium">
                Teammate email addresses
              </Label>
              <InviteEmailRows
                rows={invites.rows}
                errors={errors}
                onChange={(id, email) => {
                  invites.setEmail(id, email);
                  clearFieldError(id);
                  setErrorMessage("");
                }}
                onRemove={(id) => {
                  invites.removeRow(id);
                  clearFieldError(id);
                }}
                inputClassName="h-8 text-sm rounded-[10px]"
                removeClassName="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0 cursor-pointer"
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={invites.addRow}
                className="gap-1.5 text-xs h-7 rounded-[8px] cursor-pointer"
              >
                <HugeIcon icon={Add01Icon} size={14} />
                <span>Add another</span>
              </Button>
            </div>

            {/* Note banner */}
            <div className="rounded-[10px] border border-border bg-muted/40 p-3 flex items-start gap-2.5 text-xs text-muted-foreground">
              <HugeIcon
                icon={InformationCircleIcon}
                size={16}
                className="shrink-0 text-muted-foreground mt-0.5"
              />
              <p className="leading-relaxed">
                Invited teammates can view and edit projects in this workspace.
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="h-8 px-3 rounded-[10px] text-sm font-medium cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isLoading}
                className="h-8 px-3 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium cursor-pointer gap-2"
              >
                {isLoading ? (
                  <>
                    <HugeIcon icon={Loading03Icon} size={14} className="animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <HugeIcon icon={UserAdd01Icon} size={16} />
                    <span>Send invites</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
