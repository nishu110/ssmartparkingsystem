function dispatchApi(engine, method, pathname, searchParams, body = {}) {
  if (pathname === '/api/health' && method === 'GET') {
    return { statusCode: 200, payload: { status: 'ok', backend: process.env.VERCEL ? 'vercel-serverless' : 'node-local-preview' } };
  }
  if (pathname === '/api/overview' && method === 'GET') {
    return { statusCode: 200, payload: engine.getOverview(searchParams.get('facility_id') || '') };
  }
  if (pathname === '/api/calculate-fee' && method === 'GET') {
    const res = engine.calculateFee(
      searchParams.get('zone_id') || '',
      searchParams.get('hours') || '2',
      searchParams.get('promo') || ''
    );
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }
  if (pathname === '/api/bookings' && method === 'GET') {
    return {
      statusCode: 200,
      payload: engine.listBookings({
        facilityId: searchParams.get('facility_id') || '',
        status: searchParams.get('status') || '',
        q: searchParams.get('q') || ''
      })
    };
  }
  if (pathname === '/api/bookings' && method === 'POST') {
    const res = engine.createBooking(body);
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }
  if (pathname === '/api/gate/checkin' && method === 'POST') {
    const res = engine.gateCheckin(body.pass_code);
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }
  if (pathname === '/api/gate/checkout' && method === 'POST') {
    const res = engine.gateCheckout(body.pass_code, body.simulated_extra_hours || 0);
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }
  if (pathname === '/api/demo/reset' && method === 'POST') {
    return { statusCode: 200, payload: engine.resetDemo() };
  }

  const cancelMatch = pathname.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
  if (cancelMatch && method === 'POST') {
    const res = engine.cancelBooking(decodeURIComponent(cancelMatch[1]));
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }

  const bookingMatch = pathname.match(/^\/api\/bookings\/([^/]+)$/);
  if (bookingMatch && method === 'GET') {
    const res = engine.getBooking(decodeURIComponent(bookingMatch[1]));
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }

  const maintMatch = pathname.match(/^\/api\/slots\/([^/]+)\/maintenance$/);
  if (maintMatch && method === 'POST') {
    const res = engine.toggleMaintenance(decodeURIComponent(maintMatch[1]));
    return { statusCode: res.statusCode, payload: res.error ? { error: res.error } : res.data };
  }

  return { statusCode: 404, payload: { error: 'API route not found' } };
}

module.exports = { dispatchApi };
