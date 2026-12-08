/* Nody Quest's pretend internet: a tiny mock API at https://api.nodyquest.test
   (".test" is a reserved domain, so it can never clash with a real website).
   It behaves like a real one: GET and POST, query parameters, an API key header,
   and real status codes (200, 400, 401, 404, 405), so the HTTP lessons feel real. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const HOST = 'api.nodyquest.test';
  const KEY = 'nqk_live_7Hd92xQ4';
  NQ.MOCK_API = { base: `https://${HOST}`, key: KEY };

  const ORDERS = [
    { id: 101, customer: 'Asha', amount: 1800, phone: '+91 98450 11111' },
    { id: 102, customer: 'Ravi', amount: 650, phone: '+91 98450 22222' },
    { id: 103, customer: 'Meera', amount: 3200, phone: '+91 98450 33333' },
  ];
  const LEADS = [
    { id: 201, name: 'Kiran', phone: '+91 99000 10001', interest: 'Website' },
    { id: 202, name: 'Neha', phone: '+91 99000 10002', interest: 'Instagram ads' },
    { id: 203, name: 'Omar', phone: '+91 99000 10003', interest: 'Website' },
    { id: 204, name: 'Divya', phone: '+91 99000 10004', interest: 'Logo' },
  ];
  // mock local businesses (all invented)
  const PLACES = [
    { id: 301, name: 'Smile Dental Care', type: 'dentist', city: 'Hubballi', phone: '+91 836 222 1001', website: '', rating: 4.6 },
    { id: 302, name: 'Bright Teeth Clinic', type: 'dentist', city: 'Hubballi', phone: '+91 836 222 1002', website: 'https://brightteeth.example', rating: 4.2 },
    { id: 303, name: 'Gokul Road Dentistry', type: 'dentist', city: 'Hubballi', phone: '+91 836 222 1003', website: '', rating: 4.8 },
    { id: 304, name: 'Pearl Dental Studio', type: 'dentist', city: 'Hubballi', phone: '+91 836 222 1004', website: 'https://pearldental.example', rating: 4.4 },
    { id: 305, name: 'Vidya Nagar Dental', type: 'dentist', city: 'Hubballi', phone: '+91 836 222 1005', website: '', rating: 3.9 },
    { id: 306, name: 'Café Kaapi Katte', type: 'cafe', city: 'Hubballi', phone: '+91 836 222 2001', website: '', rating: 4.5 },
    { id: 307, name: 'Brew & Bun', type: 'cafe', city: 'Hubballi', phone: '+91 836 222 2002', website: 'https://brewbun.example', rating: 4.1 },
    { id: 308, name: 'Dharwad Dental Centre', type: 'dentist', city: 'Dharwad', phone: '+91 836 244 3001', website: '', rating: 4.3 },
    { id: 309, name: 'Fit Zone Gym', type: 'gym', city: 'Hubballi', phone: '+91 836 222 4001', website: '', rating: 4.0 },
  ];

  const reply = (status, statusText, items, message) => ({ status, statusText, items: items || [], message: message || '' });
  const needKey = (key) => {
    if (!key) return reply(401, 'Unauthorized', null, 'This API needs an API key. Put your key in the "API key" box (n8n: a Header Auth credential).');
    if (key !== KEY) return reply(401, 'Unauthorized', null, `That API key is wrong. Check it letter by letter (yours is ${KEY}).`);
    return null;
  };
  const only = (method, allowed) => (method === allowed ? null
    : reply(405, 'Method Not Allowed', null, `This address only accepts ${allowed}. ${allowed === 'GET' ? 'GET fetches data' : 'POST sends data'}, so switch the method to ${allowed}.`));

  const ROUTES = {
    '/orders': (method) => only(method, 'GET') || reply(200, 'OK', ORDERS),
    '/leads': (method, url, key) => only(method, 'GET') || needKey(key) || reply(200, 'OK', LEADS),
    '/contacts': (method, url, key, item) => only(method, 'POST') || needKey(key)
      || reply(201, 'Created', [{ ...item, contact_id: 'C-' + (1000 + Number(item.id || 0)), status: 'saved' }]),
    '/places': (method, url, key) => {
      const bad = only(method, 'GET') || needKey(key);
      if (bad) return bad;
      const city = (url.searchParams.get('city') || '').trim().toLowerCase();
      const type = (url.searchParams.get('type') || '').trim().toLowerCase();
      if (!city) return reply(400, 'Bad Request', null, 'Tell the API which city: add ?city=Hubballi to the URL (or ?city={{city}}).');
      return reply(200, 'OK', PLACES.filter((p) => p.city.toLowerCase() === city && (!type || p.type === type)));
    },
  };

  /* method: GET | POST, address: full URL, key: API key, item: the item being sent (POST body) */
  NQ.mockApi = function mockApi(method, address, key, item) {
    let url;
    try { url = new URL(address); } catch (e) {
      return reply(0, 'Invalid URL', null, `"${address}" is not a full web address. It must start with https://`);
    }
    if (url.hostname !== HOST) {
      return reply(0, 'Could not connect', null, `The game has no real internet: only ${NQ.MOCK_API.base} answers here. In real n8n, this is where you would use the real app's address.`);
    }
    const route = ROUTES[url.pathname.replace(/\/+$/, '')];
    if (!route) return reply(404, 'Not Found', null, `Nothing lives at ${url.pathname}. Check the path for typos. This API has /orders, /leads, /contacts and /places.`);
    return route(String(method || '').toUpperCase(), url, key, item || {});
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ;
})();
