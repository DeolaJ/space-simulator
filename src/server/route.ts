import type { z } from 'zod';
import { pilotFromRequest, type PilotRecord } from './pilots';
import { clientIp, isAllowedOrigin, takeToken, LIMITS, MAX_BODY_BYTES, type Limit } from './security';

// Wraps every API route with the same checks, in this order:
//   1. writes from other sites are refused
//   2. rate limits per client address
//   3. the pilot is identified from the bearer token, and required if asked
//   4. the JSON body is size-checked and validated with a zod schema
//   5. unexpected errors become a plain 500 without internals
// Errors always look like { errors: string[] }.

export const fail = (status: number, ...errors: string[]) => Response.json({ errors }, { status });

interface Options<B> {
  auth?: 'required' | 'optional';
  body?: z.ZodType<B>;
  limit?: Limit;
}

interface Context<P, B, A> {
  req: Request;
  params: P;
  pilot: A;
  body: B;
}

type Handler<P, B, A> = (ctx: Context<P, B, A>) => Promise<Response> | Response;
type NextHandler<P> = (req: Request, context?: { params: Promise<P> }) => Promise<Response>;

const wrap = <P, B>(options: Options<B>, handler: Handler<P, B, PilotRecord | undefined>): NextHandler<P> =>
  async (req, context) => {
    try {
      const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      if (write && (!isAllowedOrigin(req.headers.get('origin'), req.headers.get('host')) || req.headers.get('sec-fetch-site') === 'cross-site')) {
        return fail(403, 'Requests from other sites are not allowed');
      }

      const limit = options.limit ?? (write ? LIMITS.write : LIMITS.read);
      const token = takeToken(clientIp(req.headers), limit);
      if (!token.ok) {
        const res = fail(429, 'Too many requests, slow down');
        res.headers.set('retry-after', String(token.retryAfter));
        return res;
      }

      let pilot: PilotRecord | undefined;
      if (options.auth) {
        pilot = await pilotFromRequest(req);
        if (!pilot && options.auth === 'required') return fail(401, 'Sign in as a pilot first');
      }

      let body = undefined as B;
      if (options.body) {
        if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fail(413, 'The request is too large');
        const text = await req.text();
        if (text.length > MAX_BODY_BYTES) return fail(413, 'The request is too large');
        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          return fail(400, 'The body must be JSON');
        }
        const parsed = options.body.safeParse(data);
        if (!parsed.success) return fail(422, ...parsed.error.issues.map(i => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)));
        body = parsed.data;
      }

      const params = (context ? await context.params : {}) as P;
      const res = await handler({ req, params, pilot, body });
      if (!res.headers.has('cache-control')) res.headers.set('cache-control', 'no-store');
      return res;
    } catch (error) {
      console.error(error);
      return fail(500, 'Something went wrong');
    }
  };

// Open to anyone; the pilot is filled in when a valid token is sent
export const route = <P = Record<string, never>, B = undefined>(
  options: Omit<Options<B>, 'auth'>,
  handler: Handler<P, B, PilotRecord | undefined>,
) => wrap<P, B>({ ...options, auth: 'optional' }, handler);

// Needs a signed-in pilot
export const pilotRoute = <P = Record<string, never>, B = undefined>(
  options: Omit<Options<B>, 'auth'>,
  handler: Handler<P, B, PilotRecord>,
) => wrap<P, B>({ ...options, auth: 'required' }, handler as Handler<P, B, PilotRecord | undefined>);
