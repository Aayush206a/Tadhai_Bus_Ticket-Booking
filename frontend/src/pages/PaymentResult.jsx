import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';

// eSewa sends the passenger back here. On success the URL carries ?data=<base64>;
// we hand that to the server, which verifies it with eSewa before marking paid.
const PaymentResult = () => {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState('loading'); // loading | success | failed
  const [message, setMessage] = useState('');

  useEffect(() => {
    const data = new URLSearchParams(search).get('data');
    if (pathname.endsWith('/failure') || !data) {
      setState('failed');
      setMessage('The payment was cancelled or did not go through. Your booking is still held — you can try again from My Bookings.');
      return;
    }
    api.post('/passenger/payments/esewa/verify', { data })
      .then(() => { setState('success'); setMessage('Your payment was received and your booking is marked as paid.'); })
      .catch((err) => { setState('failed'); setMessage(err.response?.data?.message || 'Could not verify the payment.'); });
  }, [pathname, search]);

  return (
    <div className="container" style={{ maxWidth: '460px', padding: '4rem 1rem' }}>
      <div className="card card-pad" style={{ textAlign: 'center' }}>
        <h2 style={{ marginBottom: '0.75rem' }}>
          {state === 'loading' ? 'Confirming payment…' : state === 'success' ? 'Payment successful' : 'Payment not completed'}
        </h2>
        {state !== 'loading' && (
          <p style={{ color: 'var(--slate)', lineHeight: 1.6, marginBottom: '1.5rem' }}>{message}</p>
        )}
        {state !== 'loading' && (
          <button className="btn btn-dark btn-block" onClick={() => navigate('/passenger')}>Back to My Bookings</button>
        )}
      </div>
    </div>
  );
};

export default PaymentResult;
