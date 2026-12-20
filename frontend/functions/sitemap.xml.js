/** brisketbox.cv/sitemap.xml: built by the backend from the live catalogue, so pass the request on. */
export async function onRequest() {
  const upstream = await fetch('https://brisketbox.vercel.app/sitemap.xml');
  return new Response(upstream.body, { status: upstream.status, headers: upstream.headers });
}
