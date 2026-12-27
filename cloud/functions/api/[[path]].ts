import api, { type Env } from '../../src/index';

/** Only /api/* reaches this function; Pages serves the offline app unchanged. */
export const onRequest = ({ request, env }: { request: Request; env: Env }) => api.fetch(request, env);
