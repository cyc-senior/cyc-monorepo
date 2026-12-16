"use client";

import * as React from "react";
import { Cancel01Icon, File01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Textarea } from "@/components/ui/textarea";

export interface CiGuidelineFieldProps {
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

/** Brand rules as text, typed in or read from an uploaded file. */
export function CiGuidelineField({ value, error, onChange }: CiGuidelineFieldProps) {
  // Modal 12D: Upload CI guideline State matching Figma Node 916:20544
  const [isUploadCiModalOpen, setIsUploadCiModalOpen] = React.useState(false);
  const [pendingCiFile, setPendingCiFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const modalFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // The file is read asynchronously: append to what is typed by then.
  const latest = React.useRef(value);
  React.useEffect(() => {
    latest.current = value;
  }, [value]);
  const append = (text: string) =>
    onChange(latest.current ? `${latest.current}\n\n${text}` : text);

  return (
    <>
                {/* CI Guideline */}
                <div className="space-y-2 pt-2">
                  <FormField
                    id="ci-guideline"
                    label="CI guideline"
                    error={error}
                    className="space-y-2"
                    labelClassName="text-sm font-medium text-foreground"
                  >
                    <Textarea
                      {...fieldControlProps("ci-guideline", error)}
                      placeholder="Type your brand rules: logo use, colour ratios, what to avoid."
                      rows={3}
                      value={value}
                      onChange={(e) => onChange(e.target.value)}
                      className="rounded-[10px] border-border text-sm"
                    />
                  </FormField>

                  {/* Upload row matching Figma Node 815:10158 */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsUploadCiModalOpen(true)}
                      className="gap-1 rounded-[10px] h-8 px-2.5 font-medium text-sm border-border cursor-pointer hover:bg-muted shrink-0"
                    >
                      <HugeIcon icon={Upload01Icon} size={16} />
                      <span>Upload file</span>
                    </Button>
                    <p className="text-sm text-muted-foreground">
                      .md works best. PDF and Word files are turned into Markdown for AI.
                    </p>
                  </div>
                </div>
      {/* Modal 12D: Upload CI guideline dialog matching Figma Node 916:20544 */}
      <Dialog open={isUploadCiModalOpen} onOpenChange={setIsUploadCiModalOpen}>
        <DialogContent className="sm:max-w-lg rounded-[14px] p-6">
          <div className="space-y-5">
            <DialogHeader className="flex flex-row items-center justify-between pb-1">
              <DialogTitle className="font-heading font-medium text-xl text-foreground">
                Upload CI guideline
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Dropzone matching Figma Node 916:20686 */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) setPendingCiFile(file);
                }}
                className={`rounded-[12px] border-2 border-dashed p-6 flex flex-col items-center justify-center gap-2 text-center transition-colors ${
                  isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/10 hover:bg-muted/20"
                }`}
              >
                <div className="size-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-1">
                  <HugeIcon icon={Upload01Icon} size={20} />
                </div>
                <p className="text-sm font-medium text-foreground">Drag a file here</p>
                <p className="text-xs text-muted-foreground">.md, PDF or Word</p>
                <input
                  type="file"
                  ref={modalFileInputRef}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setPendingCiFile(file);
                  }}
                  accept=".md,.pdf,.doc,.docx,.txt"
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => modalFileInputRef.current?.click()}
                  className="rounded-[8px] h-7 px-2.5 text-xs mt-2 border-border cursor-pointer"
                >
                  Browse files
                </Button>
              </div>

              {/* Uploaded file preview matching Figma Node 916:20708 */}
              {pendingCiFile && (
                <div className="rounded-[10px] border border-border p-3 flex items-center justify-between gap-3 bg-card shadow-2xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-9 rounded-[8px] bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                      <HugeIcon icon={File01Icon} size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {pendingCiFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {(pendingCiFile.size / (1024 * 1024)).toFixed(1)} MB
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setPendingCiFile(null)}
                    className="text-muted-foreground hover:text-destructive h-7 w-7 shrink-0 cursor-pointer"
                  >
                    <HugeIcon icon={Cancel01Icon} size={14} />
                  </Button>
                </div>
              )}

              {/* Upload note matching Figma Node 916:20734 */}
              <p className="text-xs text-muted-foreground leading-relaxed">
                PDF and Word files are turned into Markdown so AI can read them. .md works best.
              </p>
            </div>

            <DialogFooter className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setPendingCiFile(null);
                  setIsUploadCiModalOpen(false);
                }}
                className="rounded-[10px] h-8 px-3 text-sm cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!pendingCiFile}
                onClick={() => {
                  if (!pendingCiFile) return;
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    const content = event.target?.result as string;
                    if (content) {
                      append(`# ${pendingCiFile.name}\n${content}`);
                    } else {
                      append(`[Uploaded CI: ${pendingCiFile.name}]`);
                    }
                  };
                  reader.readAsText(pendingCiFile);
                  setPendingCiFile(null);
                  setIsUploadCiModalOpen(false);
                }}
                className="rounded-[10px] h-8 px-3.5 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                Upload
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
