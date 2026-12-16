/**
 * Send www.brisketbox.cv to brisketbox.cv, keeping the path and query. The two are different sites to a browser,
 * so without this a shopper on www appears signed out with an empty cart. Every other request passes through.
 */
export function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname !== 'www.brisketbox.cv') return context.next();
  url.hostname = 'brisketbox.cv';
  url.protocol = 'https:';
  // 308 keeps the method and body, so a POST from a page still open on www is not turned into a GET
  const safe = context.request.method === 'GET' || context.request.method === 'HEAD';
  return Response.redirect(url.toString(), safe ? 301 : 308);
}
