import { cn } from '@/lib/utils'

export interface HtmlDocFrameProps {
  html: string
  title?: string
  className?: string
}

// Faithful HTML document preview. The document renders in a sandboxed iframe
// with `allow-scripts` but deliberately WITHOUT `allow-same-origin`: many docs
// are interactive apps whose content (forms, cards) is built by their own JS,
// so scripts must run — but the frame stays an opaque origin that cannot reach
// the tracker's DOM, cookies, or storage. NEVER add `allow-same-origin`
// alongside `allow-scripts` (that would let framed script escape the sandbox).
// Because the frame is cross-origin we can't measure its content, and these
// docs are typically fixed 100vh single screens anyway, so we give it a tall
// viewport and let it scroll internally rather than trying to auto-size (the
// old scrollHeight approach always read back the iframe's own height for such
// layouts, leaving them clipped). DOMPurify is intentionally not applied — the
// sandbox is the boundary and sanitizing would break the doc's own scripts/CSS.
// This frame is also why the app ships no Content-Security-Policy: a srcdoc
// document inherits its embedder's policy and cannot opt back out of it
// (w3c/webappsec-csp#700), so any script-src or style-src set on the tracker
// would silently break every doc that draws itself with its own JS. Clickjacking
// is covered by `X-Frame-Options` in vercel.json, which is a response header and
// so never reaches this frame.
export function HtmlDocFrame({ html, title = 'HTML document', className }: HtmlDocFrameProps) {
  return (
    <iframe
      srcDoc={html}
      sandbox="allow-scripts"
      title={title}
      className={cn(
        'w-full h-[80vh] rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800',
        className
      )}
    />
  )
}

export default HtmlDocFrame
