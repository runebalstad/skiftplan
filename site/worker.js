// Only runs when no static file matches: /skiftplan in any casing goes to /skiftplan/.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (/^\/skiftplan$/i.test(url.pathname) || (/^\/skiftplan(\/|$)/i.test(url.pathname) && !url.pathname.startsWith('/skiftplan'))) {
      url.pathname = '/skiftplan/' + url.pathname.replace(/^\/skiftplan\/?/i, '');
      return Response.redirect(url.toString(), 301);
    }
    return new Response('Not found', { status: 404 });
  },
};
