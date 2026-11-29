"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FormAlert, FormField, fieldControlProps } from "@/components/ui/form-field";
import { useFieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  ArrowLeft02Icon,
  CheckmarkCircle02Icon,
  UserAdd01Icon,
  Delete02Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import {
  listProjectMembers,
  addProjectMember,
  updateProjectMemberRole,
  removeProjectMember,
  ProjectMemberItem,
  ProjectRole,
} from "@/lib/project-client";
import { useAuth } from "@/contexts/auth-context";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invite fields (their control ids), in page order. */
const INVITE_FIELD_ORDER = ["invite-email", "invite-role"] as const;

type InviteField = (typeof INVITE_FIELD_ORDER)[number];

/** API property → the field that shows its error. */
const SERVER_FIELDS: Record<string, InviteField> = {
  email: "invite-email",
  role: "invite-role",
};

export interface TeamRolesFormProps {
  projectId: string;
  /** "setup": step 3 of the new-project wizard. "edit": managing the team later. */
  mode: "setup" | "edit";
  /** Called by "Finish setup" in the wizard. */
  onFinish: () => void;
  /** Where the wizard's Back button goes. */
  backHref: string;
}

/**
 * Invite and manage project members. Shared by the setup wizard (with its
 * Back / Finish footer) and the team page (no wizard footer).
 */
export function TeamRolesForm({ projectId, mode, onFinish, backHref }: TeamRolesFormProps) {
  const { user: currentUser } = useAuth();

  const [members, setMembers] = React.useState<ProjectMemberItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Invite form state
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<ProjectRole>("DEVELOPER");
  /** A failed invitation that belongs to neither field. */
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<InviteField>();
  const [isInviting, setIsInviting] = React.useState(false);
  const [inviteSuccess, setInviteSuccess] = React.useState(false);

  React.useEffect(() => {
    async function loadMembers() {
      setIsLoading(true);
      try {
        const list = await listProjectMembers(projectId);
        setMembers(list);
      } catch {
        // Handled
      } finally {
        setIsLoading(false);
      }
    }
    if (projectId) {
      loadMembers();
    }
  }, [projectId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = inviteEmail.trim().toLowerCase();

    setInviteError(null);

    const showEmailError = (message: string) => {
      setErrors({ "invite-email": message });
      focusFirstError(["invite-email"]);
    };

    // State 13B: Email invalid check
    if (!trimmedEmail) {
      showEmailError("Enter an email address.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      showEmailError("Enter a valid email address.");
      return;
    }

    // State 13A: Already in this project check
    const existing = members.find(
      (m) => m.user?.email?.toLowerCase() === trimmedEmail
    );
    if (existing) {
      showEmailError("This person is already a member of this project.");
      return;
    }

    setErrors({});
    setIsInviting(true);

    try {
      const newMember = await addProjectMember(projectId, trimmedEmail, inviteRole);
      setMembers((prev) => [...prev, newMember]);
      setInviteEmail("");
      setInviteSuccess(true);
      setTimeout(() => setInviteSuccess(false), 2000);
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { status?: number; data?: { message?: string } };
      };
      if (axiosErr?.response?.status === 409) {
        showEmailError("This person is already a member of this project.");
      } else if (axiosErr?.response?.status === 404) {
        showEmailError(
          axiosErr.response.data?.message ||
            "This person is not in the workspace. Add them to the workspace first."
        );
      } else {
        const server = serverFieldErrors(err, SERVER_FIELDS, {
          fallback: "Couldn't add the member.",
        });
        setErrors(server.fieldErrors);
        setInviteError(server.formError);
        focusFirstError([...INVITE_FIELD_ORDER]);
      }
    } finally {
      setIsInviting(false);
    }
  };

  const handleChangeRole = async (memberId: string, role: ProjectRole) => {
    try {
      const updated = await updateProjectMemberRole(projectId, memberId, role);
      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: updated.role } : m))
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to update member role.";
      alert(msg);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm("Are you sure you want to remove this member from the project?")) {
      return;
    }
    try {
      await removeProjectMember(projectId, memberId);
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    } catch {
      // Ignored
    }
  };


  return (
    <div className="space-y-8">

      {/* Invite Member Section (Screen 13 & 13A/13B Error States) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <HugeIcon icon={UserAdd01Icon} size={20} className="text-primary" />
            <CardTitle className="text-lg">Invite team member</CardTitle>
          </div>
          <CardDescription>
            Invite teammates with specific access roles.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} className="space-y-4" noValidate>
            <FormAlert message={inviteError} />

            {inviteSuccess && (
              <Alert className="border-emerald-500/50 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20">
                <HugeIcon icon={CheckmarkCircle02Icon} size={16} className="text-emerald-600" />
                <AlertDescription>
                  Team member added to project successfully!
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col sm:flex-row sm:items-start gap-3">
              <FormField
                id="invite-email"
                label="Email"
                error={errors["invite-email"]}
                className="flex-1"
                labelClassName="sr-only"
              >
                <Input
                  {...fieldControlProps("invite-email", errors["invite-email"])}
                  type="email"
                  placeholder="teammate@company.com"
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    clearFieldError("invite-email");
                  }}
                />
              </FormField>

              <FormField
                id="invite-role"
                label="Role"
                error={errors["invite-role"]}
                className="w-full sm:w-48"
                labelClassName="sr-only"
              >
                <Select
                  value={inviteRole}
                  onValueChange={(val: string) => {
                    setInviteRole(val as ProjectRole);
                    clearFieldError("invite-role");
                  }}
                >
                  <SelectTrigger {...fieldControlProps("invite-role", errors["invite-role"])}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DESIGNER">Designer</SelectItem>
                    <SelectItem value="PROJECT_MANAGER">Project Manager</SelectItem>
                    <SelectItem value="DEVELOPER">Developer</SelectItem>
                    <SelectItem value="CLIENT">Client</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <Button
                type="submit"
                disabled={isInviting}
                className="gap-2 cursor-pointer"
              >
                <HugeIcon icon={UserAdd01Icon} size={16} />
                <span>{isInviting ? "Adding..." : "Add to project"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Members List Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Project Members ({members.length})</CardTitle>
          <CardDescription>
            Manage roles or revoke project access.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right pr-6">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                    Loading members...
                  </TableCell>
                </TableRow>
              ) : members.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                    No members added yet.
                  </TableCell>
                </TableRow>
              ) : (
                members.map((member) => {
                  const isYou = member.user?.id === currentUser?.id;
                  const initials = (member.user?.name || member.user?.email || "U")
                    .slice(0, 2)
                    .toUpperCase();

                  return (
                    <TableRow key={member.id}>
                      <TableCell className="pl-6 font-medium">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={member.user?.image || undefined} />
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {member.user?.name || member.user?.email}
                              {isYou && (
                                <span className="ml-1.5 text-xs text-muted-foreground font-normal">
                                  (you)
                                </span>
                              )}
                            </p>
                            {member.user?.name && (
                              <p className="text-xs text-muted-foreground">
                                {member.user?.email}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {isYou ? (
                          <Badge variant="outline" className="font-medium">
                            {member.role}
                          </Badge>
                        ) : (
                          <Select
                            value={member.role}
                            onValueChange={(val: string) =>
                              handleChangeRole(member.id, val as ProjectRole)
                            }
                          >
                            <SelectTrigger className="h-8 w-36 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="DESIGNER">Designer</SelectItem>
                              <SelectItem value="PROJECT_MANAGER">Project Manager</SelectItem>
                              <SelectItem value="DEVELOPER">Developer</SelectItem>
                              <SelectItem value="CLIENT">Client</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(member.joinedAt).toLocaleDateString()}
                      </TableCell>

                      <TableCell className="text-right pr-6">
                        {!isYou && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveMember(member.id)}
                            className="h-8 w-8 text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <HugeIcon icon={Delete02Icon} size={16} />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Testers note banner (Figma Screen 13 Node 491:5743) */}
      <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/40 p-4">
        <HugeIcon icon={InformationCircleIcon} size={20} className="text-muted-foreground shrink-0 mt-0.5" />
        <div className="space-y-0.5 text-xs text-muted-foreground leading-relaxed">
          <p className="font-medium text-foreground">Need to invite testers?</p>
          <p>
            Testers participate per testing round and are invited in Step 5 (Test setup), not here.
            Only team members with project editing, review, or developer handoff access are added here.
          </p>
        </div>
      </div>

      {/* Wizard Footer Navigation (setup only) */}
      {mode === "setup" && (
      <div className="flex items-center justify-between pt-4 border-t">
        <Button
          type="button"
          variant="outline"
          asChild
          className="gap-2 cursor-pointer"
        >
          <Link href={backHref}>
            <HugeIcon icon={ArrowLeft02Icon} size={16} />
            <span>Back</span>
          </Link>
        </Button>

        <Button
          type="button"
          onClick={onFinish}
          className="gap-2 font-medium hover:bg-primary-hover cursor-pointer"
        >
          <HugeIcon icon={CheckmarkCircle02Icon} size={16} />
          <span>Finish setup</span>
        </Button>
      </div>
      )}
    </div>
  );
}
