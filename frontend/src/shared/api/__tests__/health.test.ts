import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../base';
import { fetchHealth } from '../health';

describe('fetchHealth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('GETs /v1/health and unwraps the axios response body', async () => {
    const body = {
      success: true,
      message: 'ok',
      timestamp: '2026-01-01T00:00:00Z',
      data: { status: 'UP', application: 'axm', version: '1.0.0', timestamp: '2026-01-01T00:00:00Z' },
    };
    const spy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: body });
    await expect(fetchHealth()).resolves.toEqual(body);
    expect(spy).toHaveBeenCalledWith('/v1/health');
  });

  it('propagates network errors', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Network Error'));
    await expect(fetchHealth()).rejects.toThrow('Network Error');
  });
});
