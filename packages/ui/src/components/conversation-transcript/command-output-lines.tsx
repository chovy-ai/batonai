/** Preserve the output byte-for-byte while styling explicit test-runner status prefixes. */
export function commandOutputLines(output: string, failed = false) {
  return Array.from(output.matchAll(/[^\n]*(?:\n|$)/g))
    .filter(([line]) => line.length > 0)
    .map((match) => {
      const line = match[0];
      const tone = /^(?:\s*[✓✔]|ok\s+\S+\s+\d+(?:\.\d+)?s(?:\s|$))/.test(line)
        ? 'text-success-foreground'
        : /^\s*(?:--- FAIL:|error:|Error:)/.test(line)
          ? 'text-destructive'
          : /^(?:FAIL\s|Test Files)/.test(line)
            ? 'text-interaction text-muted-foreground'
            : failed
              ? 'text-foreground'
              : undefined;
      return (
        <span key={match.index} className={tone}>
          {line}
        </span>
      );
    });
}
