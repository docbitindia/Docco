import { ArrowRight, Instagram, Mail, Youtube } from "lucide-react";

export const CONTACT_EMAIL = "docbit.app@gmail.com";

export function PublicFooter({ onBack }: { onBack?: () => void }) {
  return <footer className="mx-auto mt-4 w-full max-w-6xl border-t border-border pb-5 pt-7 text-sm text-muted-foreground">
    <div className="flex flex-wrap items-center justify-between gap-5">
      <div>
        <a href="/" aria-label="DocBit home"><img src="/docbit-brand/docbit-logo-transparent.png" alt="DocBit" className="desk-wordmark h-8 w-auto object-contain" /></a>
        <p className="mt-2 max-w-sm text-sm leading-5">Turn messy spreadsheets and structured data into clean, professional PDF reports.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 font-medium text-foreground hover:bg-muted"><Mail className="size-4"/> Contact</a>
        <a href="https://instagram.com/docbit.in" target="_blank" rel="noopener noreferrer" aria-label="DocBit on Instagram" title="Instagram" className="grid size-9 place-items-center rounded-lg border border-border bg-card text-foreground hover:bg-muted"><Instagram className="size-4"/></a>
        <a href="https://www.youtube.com/@Doc-Bit" target="_blank" rel="noopener noreferrer" aria-label="DocBit on YouTube" title="YouTube" className="grid size-9 place-items-center rounded-lg border border-border bg-card text-foreground hover:bg-muted"><Youtube className="size-4"/></a>
      </div>
    </div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span>© {new Date().getFullYear()} DocBit. All rights reserved.</span>
        <a href="/terms" className="text-muted-foreground transition-colors hover:text-foreground hover:underline">Terms &amp; Conditions</a>
        <a href="/privacy" className="text-muted-foreground transition-colors hover:text-foreground hover:underline">Privacy Policy</a>
      </div>
      {onBack && <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-primary hover:underline">Back to home <ArrowRight className="size-3.5"/></button>}
    </div>
  </footer>;
}
