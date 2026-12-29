import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import apiClient from '../base';

let lastConfig: InternalAxiosRequestConfig | null = null;
const originalAdapter = apiClient.defaults.adapter;

const okAdapter: AxiosAdapter = async (config) => {
  lastConfig = config;
  return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
};

const statusAdapter =
  (status: number): AxiosAdapter =>
  async (config) => {
    lastConfig = config;
    const response = { data: { message: `status ${status}` }, status, statusText: 'ERR', headers: {}, config };
    throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
  };

describe('shared/api/base apiClient', () => {
  beforeEach(() => {
    localStorage.clear();
    lastConfig = null;
    apiClient.defaults.adapter = okAdapter;
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  it('is configured with base URL, timeout and JSON content type', () => {
    expect(apiClient.defaults.baseURL).toBe(import.meta.env.VITE_API_BASE_URL || '/api');
    expect(apiClient.defaults.timeout).toBe(30000);
    expect(apiClient.defaults.headers['Content-Type']).toBe('application/json');
  });

  it('attaches the bearer token from stored user', async () => {
    localStorage.setItem('axm_nexus_user', JSON.stringify({ accessToken: 'abc.def' }));
    await apiClient.get('/v1/anything');
    expect(lastConfig?.headers.Authorization).toBe('Bearer abc.def');
  });

  it('sends Accept-Language from the stored locale (default uz)', async () => {
    await apiClient.get('/x');
    expect(lastConfig?.headers['Accept-Language']).toBe('uz');
    localStorage.setItem('axm_nexus_locale', 'ru');
    await apiClient.get('/x');
    expect(lastConfig?.headers['Accept-Language']).toBe('ru');
  });

  it('does not attach Authorization when no user / no token is stored', async () => {
    await apiClient.get('/x');
    expect(lastConfig?.headers.Authorization).toBeUndefined();
    localStorage.setItem('axm_nexus_user', JSON.stringify({ username: 'nobody' }));
    await apiClient.get('/x');
    expect(lastConfig?.headers.Authorization).toBeUndefined();
  });

  it('tolerates corrupt stored user JSON', async () => {
    localStorage.setItem('axm_nexus_user', '{broken');
    await expect(apiClient.get('/x')).resolves.toMatchObject({ status: 200 });
    expect(lastConfig?.headers.Authorization).toBeUndefined();
  });

  it('does not override an explicitly provided Authorization header', async () => {
    localStorage.setItem('axm_nexus_user', JSON.stringify({ accessToken: 'stored' }));
    await apiClient.get('/x', { headers: new AxiosHeaders({ Authorization: 'Bearer explicit' }) });
    expect(lastConfig?.headers.Authorization).toBe('Bearer explicit');
  });

  it('rejects 401 responses with the original axios error (status preserved)', async () => {
    apiClient.defaults.adapter = statusAdapter(401);
    localStorage.setItem('axm_nexus_user', JSON.stringify({ accessToken: 'expired' }));
    const err = await apiClient.get('/secure').catch((e) => e);
    expect(err).toBeInstanceOf(AxiosError);
    expect(err.response.status).toBe(401);
    // this lightweight client does not clear the session itself; api.ts owns token refresh
    expect(localStorage.getItem('axm_nexus_user')).not.toBeNull();
  });

  it('rejects server errors with response data intact', async () => {
    apiClient.defaults.adapter = statusAdapter(500);
    const err = await apiClient.get('/boom').catch((e) => e);
    expect(err.response.data.message).toBe('status 500');
  });
});
