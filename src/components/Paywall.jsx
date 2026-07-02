import { useState } from 'react'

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
    <div className="paywall-overlay">
      <div className="paywall-card" role="dialog" aria-label="Outstanding invoice">
        <button className="paywall-x" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>

        <div className="paywall-badge">Payment required</div>
        <h2 className="paywall-title">Your subscription is past due</h2>
        <p className="paywall-sub">
          Access to Bright.Blue Connect Tracker is suspended until your outstanding
          balance is settled.
        </p>

        <div className="paywall-invoice">
          <div className="paywall-invoice-row">
            <span>Connect Tracker — Enterprise plan</span>
            <span>$4,300.00</span>
          </div>
          <div className="paywall-invoice-row paywall-invoice-muted">
            <span>Billing period</span>
            <span>Monthly</span>
          </div>
          <div className="paywall-invoice-row paywall-invoice-muted">
            <span>Status</span>
            <span className="paywall-overdue">OVERDUE</span>
          </div>
          <div className="paywall-invoice-total">
            <span>Amount due</span>
            <span>$4,300.00<span className="paywall-per">/month</span></span>
          </div>
        </div>

        {paying ? (
          <div className="paywall-processing">
            <span className="paywall-spinner" aria-hidden />
            Processing payment…
          </div>
        ) : (
          <div className="paywall-pay">
            <button className="paywall-applepay" onClick={handlePay} aria-label="Pay with Apple Pay">
              <svg viewBox="0 0 18 18" width="18" height="18" fill="currentColor" aria-hidden>
                <path d="M12.3 9.6c0-1.5 1.2-2.2 1.3-2.3-.7-1-1.8-1.2-2.2-1.2-.9-.1-1.8.5-2.3.5s-1.2-.5-2-.5c-1 0-2 .6-2.5 1.5-1.1 1.9-.3 4.6.8 6.1.5.7 1.1 1.5 1.9 1.5.8 0 1-.5 1.9-.5s1.1.5 1.9.5 1.3-.7 1.8-1.4c.6-.8.8-1.6.8-1.6s-1.4-.6-1.4-2.1zM10.9 5.2c.4-.5.7-1.2.6-1.9-.6 0-1.3.4-1.7.9-.4.4-.7 1.1-.6 1.8.7.1 1.3-.3 1.7-.8z" />
              </svg>
              <span>Pay</span>
            </button>
            <button className="paywall-gpay" onClick={handlePay} aria-label="Pay with Google Pay">
              <span className="gpay-g" aria-hidden>
                <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden>
                  <path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8c-.2 1.1-.8 2-1.8 2.6v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.4z" />
                  <path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3C2.4 15.9 5.5 18 9 18z" />
                  <path fill="#FBBC05" d="M3.9 10.7c-.2-.5-.3-1.1-.3-1.7s.1-1.2.3-1.7V5H.9C.3 6.2 0 7.6 0 9s.3 2.8.9 4l3-2.3z" />
                  <path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6C13.5.9 11.4 0 9 0 5.5 0 2.4 2.1.9 5l3 2.3C4.6 5.1 6.6 3.6 9 3.6z" />
                </svg>
              </span>
              <span>Pay</span>
            </button>
            <button className="paywall-paynow" onClick={handlePay}>Pay now · $4,300.00</button>
          </div>
        )}

        <button className="paywall-skip" onClick={onClose}>
          Remind me never
        </button>
      </div>
    </div>
  )
}
