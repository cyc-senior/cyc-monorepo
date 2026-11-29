"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { FormAlert, FormField, fieldControlProps } from "@/components/ui/form-field";
import { updateProject, ProjectDetails } from "@/lib/project-client";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";

interface EditProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectDetails;
  /** Called with the project as the API returned it after saving. */
  onSaved: (project: ProjectDetails) => void;
}

/** Fields (their control ids), in page order. */
const FIELD_ORDER = ["project-title", "project-client", "project-description"] as const;

type ProjectField = (typeof FIELD_ORDER)[number];

/** API property → the field that shows its error. */
const SERVER_FIELDS: Record<string, ProjectField> = {
  name: "project-title",
  clientOrProduct: "project-client",
  description: "project-description",
};

/** Edits a project's title, target users or client, and description. */
export function EditProjectDialog({ open, onOpenChange, project, onSaved }: EditProjectDialogProps) {
  // The form starts from the project each time the dialog opens.
  const [editName, setEditName] = React.useState(project.name);
  const [editClientOrProduct, setEditClientOrProduct] = React.useState(project.clientOrProduct || "");
  const [editDescription, setEditDescription] = React.useState(project.description || "");
  const [isUpdatingProject, setIsUpdatingProject] = React.useState(false);
  const [editProjectError, setEditProjectError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<ProjectField>();

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid: FieldErrors<ProjectField> = {};
    if (!editName.trim()) invalid["project-title"] = "Project title is required.";
    if (!editClientOrProduct.trim()) {
      invalid["project-client"] = "Target user or client is required.";
    }
    setErrors(invalid);
    setEditProjectError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError([...FIELD_ORDER]);
      return;
    }

    setIsUpdatingProject(true);
    try {
      const updated = await updateProject(project.id, {
        name: editName.trim(),
        clientOrProduct: editClientOrProduct.trim(),
        description: editDescription.trim() || undefined,
      });
      onSaved(updated);
      onOpenChange(false);
    } catch (err: unknown) {
      const server = serverFieldErrors(err, SERVER_FIELDS, {
        fallback: "Couldn't save the project.",
        labels: { name: "Project title", clientOrProduct: "Target user or client" },
      });
      setErrors(server.fieldErrors);
      setEditProjectError(server.formError);
      focusFirstError([...FIELD_ORDER]);
    } finally {
      setIsUpdatingProject(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg rounded-[14px] p-6">
        <form onSubmit={handleSaveProject} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-xl font-heading font-medium text-foreground">
              Edit project details
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Update the project title, target users, or context description.
            </DialogDescription>
          </DialogHeader>

          <FormAlert message={editProjectError} />

          <div className="space-y-4 py-1">
            <FormField
              id="project-title"
              label="Project title"
              required
              error={errors["project-title"]}
              labelClassName="text-sm font-medium text-foreground"
            >
              <Input
                {...fieldControlProps("project-title", errors["project-title"])}
                aria-required
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  clearFieldError("project-title");
                }}
                placeholder="e.g. Acme Bank mobile app"
                maxLength={160}
                className="rounded-[10px] text-sm"
              />
            </FormField>

            <FormField
              id="project-client"
              label="Target user or client"
              required
              error={errors["project-client"]}
              labelClassName="text-sm font-medium text-foreground"
            >
              <Input
                {...fieldControlProps("project-client", errors["project-client"])}
                aria-required
                value={editClientOrProduct}
                onChange={(e) => {
                  setEditClientOrProduct(e.target.value);
                  clearFieldError("project-client");
                }}
                placeholder="e.g. Students, young adults, retail shoppers"
                maxLength={160}
                className="rounded-[10px] text-sm"
              />
            </FormField>

            <FormField
              id="project-description"
              label="Description"
              error={errors["project-description"]}
              labelClassName="text-sm font-medium text-foreground"
            >
              <Textarea
                {...fieldControlProps("project-description", errors["project-description"])}
                rows={3}
                value={editDescription}
                onChange={(e) => {
                  setEditDescription(e.target.value);
                  clearFieldError("project-description");
                }}
                placeholder="What is this project aiming to solve?"
                maxLength={5000}
                className="rounded-[10px] text-sm leading-relaxed"
              />
            </FormField>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="rounded-[10px] cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isUpdatingProject}
              className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary-hover font-medium cursor-pointer"
            >
              {isUpdatingProject ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
