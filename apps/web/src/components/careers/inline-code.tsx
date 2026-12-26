/** Text in which `backticks` mark code. Nothing in it is HTML. */
export const InlineCode = ({ text }: { text: string }) => (
  <>
    {text.split(/(`[^`]+`)/).map((part, i) =>
      part.length > 2 && part.startsWith('`') && part.endsWith('`') ? (
        <code key={i} className="rounded bg-bg-muted px-1 font-mono text-[0.92em]">
          {part.slice(1, -1)}
        </code>
      ) : (
        part
      ),
    )}
  </>
);
