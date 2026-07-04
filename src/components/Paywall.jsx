import { useState } from 'react'
import { X } from 'lucide-react'

// A (joke) paywall that appears once per page load. Shows a bogus overdue
// invoice with fake Apple Pay / Google Pay buttons. Any action just dismisses it.
export default function Paywall({ onClose }) {
  const [paying, setPaying] = useState(false)

  const handlePay = () => {
    setPaying(true)
    // Pretend to process, then reveal the gag and let them in.
    setTimeout(onClose, 1400)
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-[400px] rounded-3xl bg-white p-7 pb-5 text-center shadow-2xl animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-300 dark:bg-slate-950 dark:border dark:border-slate-800"
        role="dialog"
        aria-label="Outstanding invoice"
      >
        <button
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          onClick={onClose}
          aria-label="Close"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>

        <div className="mb-3.5 inline-block rounded-full bg-red-600/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-red-600 dark:bg-red-500/15 dark:text-red-400">
          Payment required
        </div>
        <h2 className="m-0 mb-1.5 text-xl font-extrabold tracking-tight">Your subscription is past due</h2>
        <p className="mx-auto mb-5 mt-0 max-w-[320px] text-[13px] leading-normal text-slate-400 dark:text-slate-500">
          Access to Bright.Blue Connect Tracker is suspended until your outstanding
          balance is settled.
        </p>

        <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between py-1 text-[13.5px]">
            <span>Connect Tracker — Enterprise plan</span>
            <span>$4,300.00</span>
          </div>
          <div className="flex items-center justify-between py-1 text-xs text-slate-400 dark:text-slate-500">
            <span>Billing period</span>
            <span>Monthly</span>
          </div>
          <div className="flex items-center justify-between py-1 text-xs text-slate-400 dark:text-slate-500">
            <span>Status</span>
            <span className="font-bold tracking-wide text-red-600 dark:text-red-400">OVERDUE</span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between border-t border-dashed border-slate-200 pt-3 text-lg font-extrabold dark:border-slate-800">
            <span>Amount due</span>
            <span>
              $4,300.00
              <span className="ml-0.5 text-xs font-semibold text-slate-400 dark:text-slate-500">/month</span>
            </span>
          </div>
        </div>

        {paying ? (
          <div className="flex h-[100px] items-center justify-center gap-2.5 text-sm text-slate-400 dark:text-slate-500">
            <span
              className="h-5 w-5 animate-spin rounded-full border-[2.5px] border-slate-200 border-t-primary dark:border-slate-700"
              aria-hidden
            />
            Processing payment…
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              className="flex h-[46px] w-full items-center justify-center gap-1.5 rounded-xl bg-black text-[15px] font-semibold text-white transition-all hover:shadow-lg active:scale-[0.985] dark:bg-white dark:text-black"
              onClick={handlePay}
              aria-label="Pay with Apple Pay"
            >
              <svg viewBox="0 0 18 18" width="18" height="18" fill="currentColor" aria-hidden>
                <path d="M12.3 9.6c0-1.5 1.2-2.2 1.3-2.3-.7-1-1.8-1.2-2.2-1.2-.9-.1-1.8.5-2.3.5s-1.2-.5-2-.5c-1 0-2 .6-2.5 1.5-1.1 1.9-.3 4.6.8 6.1.5.7 1.1 1.5 1.9 1.5.8 0 1-.5 1.9-.5s1.1.5 1.9.5 1.3-.7 1.8-1.4c.6-.8.8-1.6.8-1.6s-1.4-.6-1.4-2.1zM10.9 5.2c.4-.5.7-1.2.6-1.9-.6 0-1.3.4-1.7.9-.4.4-.7 1.1-.6 1.8.7.1 1.3-.3 1.7-.8z" />
              </svg>
              <span>Pay</span>
            </button>
            <button
              className="flex h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-[15px] font-semibold text-slate-700 transition-all hover:shadow-md active:scale-[0.985]"
              onClick={handlePay}
              aria-label="Pay with Google Pay"
            >
              <span className="inline-flex items-center" aria-hidden>
                <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden>
                  <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8c-.2 1.1-.8 2-1.8 2.6v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.4z" />
                  <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3C2.4 15.9 5.5 18 9 18z" />
                  <path fill="#FBBC05" d="M3.9 10.7c-.2-.5-.3-1.1-.3-1.7s.1-1.2.3-1.7V5H.9C.3 6.2 0 7.6 0 9s.3 2.8.9 4l3-2.3z" />
                  <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6C13.5.9 11.4 0 9 0 5.5 0 2.4 2.1.9 5l3 2.3C4.6 5.1 6.6 3.6 9 3.6z" />
                </svg>
              </span>
              <span>Pay</span>
            </button>
            <button
              className="mt-0.5 flex h-[46px] w-full items-center justify-center rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground transition-all hover:brightness-105 hover:shadow-lg hover:shadow-primary/30 active:scale-[0.985]"
              onClick={handlePay}
            >
              Pay now · $4,300.00
            </button>
          </div>
        )}

        <button
          className="mt-3.5 text-xs text-slate-400 underline underline-offset-2 transition-colors hover:text-slate-900 dark:text-slate-500 dark:hover:text-slate-100"
          onClick={onClose}
        >
          Remind me never
        </button>
      </div>
    </div>
  )
}
