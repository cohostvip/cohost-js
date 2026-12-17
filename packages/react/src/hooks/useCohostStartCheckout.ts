'use client';
import { useContext } from 'react';
import { CohostStartCheckoutContext } from '../context/CohostStartCheckoutContext';

/**
 * Read the nearest `<CohostStartCheckoutProvider>`: its `contextId` and `getCartSessionId()`,
 * which starts a cart session for that context and resolves to its id (or `null`).
 */
export const useCohostStartCheckout = () => {
  const ctx = useContext(CohostStartCheckoutContext);
  if (!ctx) throw new Error('useCohostStartCheckout must be used within a CohostStartCheckoutProvider');
  return ctx;
};
