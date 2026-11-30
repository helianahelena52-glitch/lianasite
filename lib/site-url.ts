/** Endereço público do site, definido no build. Na Vercel, o domínio de produção vem automaticamente. */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : '')).replace(/\/+$/, '');
