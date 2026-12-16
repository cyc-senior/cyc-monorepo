"use client";

import * as React from "react";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { FieldError, FormField, fieldControlProps } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface ToneOfVoiceSectionProps {
  tags: string[];
  notes: string;
  errors: { tags?: string; notes?: string };
  onTagsChange: (tags: string[]) => void;
  onNotesChange: (notes: string) => void;
}

/** How the copy in the designs should sound: tags plus free notes. */
export function ToneOfVoiceSection({
  tags,
  notes,
  errors,
  onTagsChange,
  onNotesChange,
}: ToneOfVoiceSectionProps) {
  const [newTagInput, setNewTagInput] = React.useState("");
  const [isAddingTag, setIsAddingTag] = React.useState(false);

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const tag = newTagInput.trim();
    if (tag && !tags.includes(tag)) {
      onTagsChange([...tags, tag]);
    }
    setNewTagInput("");
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onTagsChange(tags.filter((t) => t !== tagToRemove));
  };

  return (
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Tone of voice
              </h3>

              <div className="space-y-4">
                {/* Tone Tags row */}
                <div
                  id="tone-of-voice"
                  role="group"
                  tabIndex={-1}
                  aria-label="Tone of voice tags"
                  aria-describedby={errors.tags ? "tone-of-voice-error" : undefined}
                  className="flex flex-wrap items-center gap-2 rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {tags.map((tag) => (
                    <div
                      key={tag}
                      className="rounded-[10px] bg-muted px-2.5 py-1 flex items-center gap-1.5 text-xs font-medium text-foreground"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <HugeIcon icon={Cancel01Icon} size={12} />
                      </button>
                    </div>
                  ))}

                  {isAddingTag ? (
                    <div className="flex items-center gap-1">
                      <Input
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTag(e);
                          }
                        }}
                        placeholder="e.g. Concise"
                        autoFocus
                        className="h-7 w-28 text-xs rounded-[8px]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddTag}
                        className="h-7 px-2 text-xs rounded-[8px]"
                      >
                        Add
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddingTag(false)}
                        className="h-7 px-1.5 text-xs rounded-[8px]"
                      >
                        <HugeIcon icon={Cancel01Icon} size={12} />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsAddingTag(true)}
                      className="h-7 px-2 text-xs font-medium gap-1 rounded-[10px] text-foreground hover:bg-muted cursor-pointer"
                    >
                      <HugeIcon icon={Add01Icon} size={14} />
                      <span>Add</span>
                    </Button>
                  )}
                </div>

                <FieldError id="tone-of-voice" error={errors.tags} />

                {/* Notes field */}
                <FormField
                  id="tone-notes"
                  label="Notes"
                  error={errors.notes}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("tone-notes", errors.notes)}
                    placeholder="Anything AI should know about the tone"
                    rows={2}
                    value={notes}
                    onChange={(e) => {
                      onNotesChange(e.target.value);
                    }}
                    className="rounded-[10px] border-border text-sm"
                  />
                </FormField>
              </div>
            </div>
  );
}
