import { NETWORK_ERROR_MESSAGE, getErrorMessage } from './error-message';
import { HttpRequestError } from './request';

export const putToSignedUrl = async (signedUrl: string, file: Blob) => {
  const response = await fetch(signedUrl, {
    method: 'PUT',
    credentials: 'omit',
    headers: { 'Content-Type': file.type },
    body: file,
  }).catch(() => undefined);

  if (!response) throw new HttpRequestError(NETWORK_ERROR_MESSAGE, 0);
  if (!response.ok) {
    throw new HttpRequestError(getErrorMessage(response.status, undefined), response.status);
  }
};
