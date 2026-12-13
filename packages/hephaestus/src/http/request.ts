import { HTTP_CONSTANTS } from '@studio/themis';
import type { z } from 'zod';

import { NETWORK_ERROR_MESSAGE, getErrorMessage } from './error-message';

export type ServerContext = {
  /** Raw `Cookie` header from the incoming request, forwarded when calling the API from the server. */
  cookie?: string;
};

export type HttpRequestOptions<TSchema extends z.ZodType> = {
  url: string;
  params?: Record<string, string | number | boolean | undefined>;
  data?: unknown;
  responseSchema: TSchema;
  serverContext?: ServerContext;
};

type HttpConfig = {
  baseUrl: string;
  /** Called for non-auth failures, e.g. to surface a toast. Keeps this package UI-free. */
  onError?: (error: HttpRequestError) => void;
  /** Called after a failed refresh, e.g. to redirect to the login page. */
  onUnauthorized?: () => void;
};

const config: HttpConfig = { baseUrl: '' };

export const configureHttp = (next: Partial<HttpConfig>) => {
  Object.assign(config, next);
};

export class HttpRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'HttpRequestError';
  }
}

const buildUrl = (url: string, params?: HttpRequestOptions<z.ZodType>['params']) => {
  const full = url.startsWith('http') ? url : `${config.baseUrl}${url}`;
  if (!params) return full;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${full}?${query}` : full;
};

const isCredentialRoute = (url: string) =>
  url.startsWith(HTTP_CONSTANTS.authPrefix) && !url.endsWith(HTTP_CONSTANTS.mePath);

const send = (method: string, options: HttpRequestOptions<z.ZodType>) =>
  fetch(buildUrl(options.url, options.params), {
    method,
    credentials: 'include',
    headers: {
      ...(options.data === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.serverContext?.cookie ? { Cookie: options.serverContext.cookie } : {}),
    },
    body: options.data === undefined ? undefined : JSON.stringify(options.data),
  });

const request = async <TSchema extends z.ZodType>(
  method: string,
  options: HttpRequestOptions<TSchema>,
): Promise<z.infer<TSchema>> => {
  let response = await send(method, options).catch(() => undefined);
  if (!response) {
    const error = new HttpRequestError(NETWORK_ERROR_MESSAGE, 0);
    config.onError?.(error);
    throw error;
  }

  if (response.status === HTTP_CONSTANTS.unauthorizedStatus && !isCredentialRoute(options.url)) {
    const refreshed = await send('POST', {
      url: HTTP_CONSTANTS.refreshPath,
      responseSchema: options.responseSchema,
      serverContext: options.serverContext,
    });
    if (refreshed.ok) {
      response = await send(method, options);
    } else {
      config.onUnauthorized?.();
    }
  }

  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const error = new HttpRequestError(
      getErrorMessage(response.status, body),
      response.status,
      body,
    );
    config.onError?.(error);
    throw error;
  }

  return options.responseSchema.parse(body);
};

const withoutBody = <TSchema extends z.ZodType>(options: HttpRequestOptions<TSchema>) => options;

export const http = {
  get: <TSchema extends z.ZodType>(options: Omit<HttpRequestOptions<TSchema>, 'data'>) =>
    request('GET', withoutBody(options)),
  post: <TSchema extends z.ZodType>(options: HttpRequestOptions<TSchema>) =>
    request('POST', options),
  put: <TSchema extends z.ZodType>(options: HttpRequestOptions<TSchema>) => request('PUT', options),
  patch: <TSchema extends z.ZodType>(options: HttpRequestOptions<TSchema>) =>
    request('PATCH', options),
  delete: <TSchema extends z.ZodType>(options: Omit<HttpRequestOptions<TSchema>, 'data'>) =>
    request('DELETE', withoutBody(options)),
};
