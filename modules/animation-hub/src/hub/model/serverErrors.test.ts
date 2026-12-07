import { describe, expect, it } from 'vitest';
import { isAuthFailure, isStaleSave, saveFailureStatus, variantId } from './serverErrors';

describe('server error classification', () => {
  it('treats 401/403 and authoring refusals as auth failures', () => {
    expect(isAuthFailure('Error: 401 Unauthorized')).toBe(true);
    expect(isAuthFailure('authoring disabled')).toBe(true);
    expect(isAuthFailure('TypeError: Failed to fetch')).toBe(false);
  });

  it('keeps the server online for an answered 4xx save refusal', () => {
    expect(saveFailureStatus('Error: 403 forbidden')).toBe('error');
    expect(saveFailureStatus('Error: 409: writer busy')).toBeNull();
    expect(saveFailureStatus('Error: 413 payload too large')).toBeNull();
    expect(saveFailureStatus('TypeError: Failed to fetch')).toBe('offline');
    expect(saveFailureStatus('Error: 500 authoring crashed')).toBe('error');
  });

  it('recognises a stale-revision save but not a busy writer', () => {
    expect(isStaleSave('Error: 409: source changed')).toBe(true);
    expect(isStaleSave('428 revision required')).toBe(true);
    expect(isStaleSave('Error: 409: writer busy')).toBe(false);
  });
});

describe('variantId', () => {
  it('slugs the label under the problem id', () => {
    expect(variantId('two-sum', '  Two Pointers! ')).toBe('two-sum-two-pointers');
    expect(variantId('two-sum', '***')).toBe('two-sum-variant');
  });
});
