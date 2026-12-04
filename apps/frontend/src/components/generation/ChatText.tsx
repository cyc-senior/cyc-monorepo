import * as React from "react";

/** Inline `**bold**` and `` `code` `` in a line of AI text. */
function inline(text: string, key: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${key}-${i}`} className="font-medium">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={`${key}-${i}`} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

const BULLET = /^\s*[-*•]\s+/;

/**
 * Splits prose into a lead sentence and the rest, for older replies written
 * as one long paragraph: the rest reads better as a list.
 */
function asLeadAndPoints(text: string): { lead: string; points: string[] } | null {
  const sentences = text
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z"“(])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length < 3) return null;
  return { lead: sentences[0], points: sentences.slice(1) };
}

/**
 * An AI reply in the chat: paragraphs, "- " bullet lists, **bold** and
 * `code`. With `listify`, plain prose of three or more sentences shows its
 * first sentence, then the others as a list (summaries written as prose).
 */
export function ChatText({ text, listify = false }: { text: string; listify?: boolean }) {
  const lines = text.split("\n");
  if (listify && !lines.some((line) => BULLET.test(line))) {
    const split = asLeadAndPoints(text);
    if (split) {
      return (
        <div className="flex flex-col gap-1.5">
          <p>{inline(split.lead, "lead")}</p>
          <ul className="flex list-disc flex-col gap-1 pl-4 marker:text-muted-foreground">
            {split.points.map((point, i) => (
              <li key={i}>{inline(point, `p${i}`)}</li>
            ))}
          </ul>
        </div>
      );
    }
  }

  // Group consecutive bullet lines into lists; other lines are paragraphs.
  const blocks: Array<{ kind: "p"; text: string } | { kind: "ul"; items: string[] }> = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    if (BULLET.test(line)) {
      const last = blocks.at(-1);
      const item = line.replace(BULLET, "");
      if (last?.kind === "ul") last.items.push(item);
      else blocks.push({ kind: "ul", items: [item] });
    } else {
      blocks.push({ kind: "p", text: line.trim() });
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      {blocks.map((block, b) =>
        block.kind === "p" ? (
          <p key={b}>{inline(block.text, `b${b}`)}</p>
        ) : (
          <ul key={b} className="flex list-disc flex-col gap-1 pl-4 marker:text-muted-foreground">
            {block.items.map((item, i) => (
              <li key={i}>{inline(item, `b${b}-${i}`)}</li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
