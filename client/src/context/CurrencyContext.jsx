import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { formatMoney, formatUsd } from '../lib/money';

const CurrencyContext = createContext(null);

// Fetches the live USD-base FX rates once and exposes them alongside the
// viewer's chosen display currency (USD for logged-out visitors).
export function CurrencyProvider({ children }) {
  const { user } = useAuth();
  const [rates, setRates] = useState(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/fx/rates')
      .then((r) => r.json())
      .then((d) => { if (alive) setRates(d.rates || null); })
      .catch(() => { /* display falls back to USD */ });
    return () => { alive = false; };
  }, []);

  const currency = user?.currency || 'USD';

  return (
    <CurrencyContext.Provider value={{ rates, currency }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext) || { rates: null, currency: 'USD' };
}

/**
 * Render a USD amount in the viewer's currency. For non-USD currencies we also
 * show the USD base ("≈ $X") so the underlying ledger value — what's actually
 * charged/held — stays unambiguous. Until rates load, falls back to plain USD.
 */
export function Money({ usd, className }) {
  const { rates, currency } = useCurrency();

  if (currency === 'USD' || !rates) {
    return <span className={className}>{formatUsd(usd)}</span>;
  }

  return (
    <span className={className}>
      {formatMoney(usd, currency, rates)}
      <span className="text-muted"> ≈ {formatUsd(usd)}</span>
    </span>
  );
}
