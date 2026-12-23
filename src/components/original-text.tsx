export function OriginalText({
  text,
  language = "",
}: {
  text: string;
  language?: string;
}) {
  return (
    <span lang={language} translate="no">
      {text}
    </span>
  );
}
