"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  FieldError,
  FormAlert,
  FormField,
  fieldControlProps,
} from "@/components/ui/form-field";
import {
  InviteEmailRows,
  inviteFailureMessage,
  inviteRowErrors,
  useInviteRows,
} from "@/components/projects/InviteEmailRows";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import type { Workspace } from "@/types/workspace";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  createWorkspace,
  uploadWorkspacePicture,
  inviteWorkspaceMember,
} from "@/services/workspace.service";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Add01Icon,
  InformationCircleIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { getWorkspaceInitials } from "@/lib/utils";

export default function CreateWorkspaceScreen8Page() {
  const router = useRouter();
  const { refreshWorkspaces, setCurrentWorkspace } = useWorkspace();

  const [name, setName] = React.useState("");
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<string>();
  /**
   * Set once the workspace exists. If the picture or an invitation then fails,
   * the page stays for a retry, which must not create a second workspace.
   */
  const [createdWorkspace, setCreatedWorkspace] = React.useState<Workspace | null>(null);
  const [createdNotice, setCreatedNotice] = React.useState<string | null>(null);

  // Picture upload state
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Teammate invite emails list
  const invites = useInviteRows("workspace-invite");

  const initials = React.useMemo(()=>{
    return getWorkspaceInitials(name)
  }, [name])

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearFieldError("workspace-photo");
    setAvatarFile(file);
    const url = URL.createObjectURL(file);
    setAvatarPreview(url);
  };

  const handleRemovePhoto = () => {
    clearFieldError("workspace-photo");
    setAvatarFile(null);
    setAvatarPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rowIds = invites.rows.map((row) => row.id);
    const invalid = inviteRowErrors(invites.rows);
    if (!createdWorkspace && !name.trim()) {
      invalid["workspace-name"] = "Workspace name is required.";
    }

    setErrors(invalid);
    setServerError(null);
    setCreatedNotice(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(["workspace-name", ...rowIds]);
      return;
    }
    setIsSubmitting(true);

    try {
      // 1. Create the workspace (once)
      let created = createdWorkspace;
      if (!created) {
        created = await createWorkspace(name.trim());
        setCreatedWorkspace(created);
      }
      const failures: FieldErrors<string> = {};

      // 2. Upload avatar if selected
      if (avatarFile) {
        try {
          await uploadWorkspacePicture(created.id, avatarFile);
          setAvatarFile(null);
        } catch (uploadErr) {
          const server = serverFieldErrors<string>(
            uploadErr,
            { file: "workspace-photo" },
            { fallback: "Couldn't upload the picture.", labels: { file: "Picture" } }
          );
          failures["workspace-photo"] =
            server.fieldErrors["workspace-photo"] ?? server.formError ?? "";
        }
      }

      // 3. Send optional teammate invites
      const failedRows: typeof invites.rows = [];
      for (const row of invites.rows) {
        const email = row.email.trim().toLowerCase();
        if (!email) continue;
        try {
          await inviteWorkspaceMember(created.id, email, "MEMBER");
        } catch (inviteErr) {
          failedRows.push(row);
          failures[row.id] = inviteFailureMessage(inviteErr);
        }
      }

      // 4. Refresh workspace list and navigate to Screen 10 Projects
      const createdId = created.id;
      const updatedList = await refreshWorkspaces();
      const current = updatedList.find((w) => w.id === createdId) || created;
      setCurrentWorkspace(current);

      if (Object.keys(failures).length > 0) {
        // Only what still needs doing stays in the form.
        if (failedRows.length > 0) invites.setRows(failedRows);
        else invites.resetRows();
        setErrors(failures);
        setCreatedNotice(
          "Workspace created. Fix what failed and try again, or skip it for now."
        );
        focusFirstError(["workspace-photo", ...failedRows.map((row) => row.id)]);
        return;
      }

      // Reset name when successfully create workspace.
      setName("");
      router.push("/projects");
    } catch (err: unknown) {
      const server = serverFieldErrors<string>(
        err,
        { name: "workspace-name" },
        {
          fallback: "Couldn't create the workspace.",
          labels: { name: "Workspace name" },
        }
      );
      setErrors(server.fieldErrors);
      setServerError(server.formError);
      focusFirstError(["workspace-name"]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-6 py-12 flex flex-col justify-center min-h-[calc(100vh-4rem)]">
      <div className="rounded-[14px] border border-border bg-card text-card-foreground p-6 shadow-xs">
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Header (Node 814:9817) */}
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-heading">
              Create a workspace
            </h1>
            <p className="text-sm text-muted-foreground">
              A workspace holds your team and projects.
            </p>
          </div>

          <FormAlert message={serverError} />
          {createdNotice && (
            <Alert variant="info">
              <HugeIcon icon={InformationCircleIcon} size={16} />
              <AlertDescription>{createdNotice}</AlertDescription>
            </Alert>
          )}

          {/* Field 1: Workspace name */}
          <FormField
            id="workspace-name"
            label="Workspace name"
            required
            error={errors["workspace-name"]}
            hint={
              createdWorkspace
                ? "Already created. Rename it later in workspace settings."
                : undefined
            }
            labelClassName="text-sm font-medium"
          >
            <Input
              {...fieldControlProps("workspace-name", errors["workspace-name"], {
                hint: Boolean(createdWorkspace),
              })}
              aria-required
              readOnly={Boolean(createdWorkspace)}
              placeholder="e.g. KMUTT Library"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError("workspace-name");
              }}
              className="h-10 text-sm"
            />
          </FormField>

          {/* Field 2: Workspace picture (optional) */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              Workspace picture (optional)
            </Label>
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 rounded-xl border bg-muted text-base font-bold text-foreground">
                {avatarPreview ? (
                  <AvatarImage src={avatarPreview} alt={name || "Workspace"} className="rounded-xl object-cover" />
                ) : null}
                <AvatarFallback className="rounded-xl bg-primary/10 text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png, image/jpeg"
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  <Button
                    id="workspace-photo"
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-describedby={
                      errors["workspace-photo"] ? "workspace-photo-error" : undefined
                    }
                    onClick={() => fileInputRef.current?.click()}
                    className={`h-8 text-xs ${
                      errors["workspace-photo"] ? "border-destructive" : ""
                    }`}
                  >
                    Change picture
                  </Button>
                  {avatarPreview ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemovePhoto}
                      className="h-8 text-xs text-muted-foreground hover:text-destructive"
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  PNG or JPG. Without one, we show the first letter of the name.
                </p>
                <FieldError id="workspace-photo" error={errors["workspace-photo"]} />
              </div>
            </div>
          </div>

          {/* Field 3: Invite teammates (optional) */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">
              Invite teammates (optional)
            </Label>

            <InviteEmailRows
              rows={invites.rows}
              errors={errors}
              onChange={(id, email) => {
                invites.setEmail(id, email);
                clearFieldError(id);
              }}
              onRemove={(id) => {
                invites.removeRow(id);
                clearFieldError(id);
              }}
              inputClassName="h-9 text-sm"
              removeClassName="h-9 w-9 text-muted-foreground hover:text-destructive shrink-0"
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={invites.addRow}
              className="gap-1.5 text-xs h-8"
            >
              <HugeIcon icon={Add01Icon} size={14} />
              <span>Add another</span>
            </Button>

            {/* Note banner */}
            <div className="rounded-xl border bg-muted/40 p-3.5 flex items-start gap-2.5 text-xs text-muted-foreground">
              <HugeIcon
                icon={InformationCircleIcon}
                size={18}
                className="shrink-0 text-muted-foreground mt-0.5"
              />
              <div className="space-y-0.5 leading-relaxed">
                <p className="font-medium text-foreground">
                  You&apos;ll choose each person&apos;s role when you add them to a project.
                </p>
                <p>Teammates must sign in with the invited email.</p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                createdWorkspace ? router.push("/projects") : router.back()
              }
              disabled={isSubmitting}
            >
              {createdWorkspace ? "Skip for now" : "Cancel"}
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-2">
              {isSubmitting ? (
                <>
                  <HugeIcon icon={Loading03Icon} size={16} className="animate-spin" />
                  <span>{createdWorkspace ? "Retrying..." : "Creating..."}</span>
                </>
              ) : (
                <span>{createdWorkspace ? "Try again" : "Create workspace"}</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
