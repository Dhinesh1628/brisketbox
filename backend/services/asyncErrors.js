/**
 * Express 4 does not catch errors from async handlers: a rejected promise never reaches the
 * error middleware, so the request hangs until the platform times it out (on Vercel, the whole
 * function invocation). This wraps every handler registered with app.get/post/put/patch/delete
 * so a rejection is passed to next(err) and answered by the central error handler.
 */
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

export function wrapAsync(fn) {
  // Error middleware (4 args) and non-functions (paths, regexes) are left as they are.
  if (typeof fn !== 'function' || fn.length === 4) return fn;
  return function wrappedHandler(req, res, next) {
    let result;
    try {
      result = fn.call(this, req, res, next);
    } catch (err) {
      return next(err);
    }
    if (result && typeof result.catch === 'function') {
      result.catch(next);
    }
    return result;
  };
}

export function catchAsyncErrors(app) {
  for (const method of METHODS) {
    const original = app[method];
    app[method] = function (...args) {
      // app.get('setting name') with a single argument reads a setting, not a route.
      if (method === 'get' && args.length === 1) return original.apply(this, args);
      return original.apply(this, args.map(arg => (Array.isArray(arg) ? arg.map(wrapAsync) : wrapAsync(arg))));
    };
  }
  return app;
}
