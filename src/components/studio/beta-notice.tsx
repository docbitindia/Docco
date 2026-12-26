export function BetaNotice() {
  return <aside className="beta-notice" aria-label="DocBit Beta status">
    <div className="min-w-0">
      <p className="font-semibold text-foreground">We're building something better.</p>
      <p className="mt-1 text-sm text-muted-foreground">DocBit is currently in beta. We're continuously improving the experience ahead of our full production release.</p>
    </div>
    <span className="beta-code-window" aria-hidden="true">
      <span className="beta-code-chrome"><i/><i/><i/></span>
      <span className="beta-code-lines"><i/><i/><i/></span>
    </span>
  </aside>;
}
