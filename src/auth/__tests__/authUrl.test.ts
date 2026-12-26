import { parseAuthCallback } from '../authUrl';

describe('parseAuthCallback', () => {
  it('reads tokens from the fragment (implicit flow)', () => {
    expect(parseAuthCallback('same-same://auth/callback#access_token=aaa&refresh_token=rrr&expires_in=3600&token_type=bearer')).toEqual({
      kind: 'tokens',
      accessToken: 'aaa',
      refreshToken: 'rrr',
    });
  });

  it('reads a code from the query (PKCE)', () => {
    expect(parseAuthCallback('same-same://auth/callback?code=abc-123')).toEqual({ kind: 'code', code: 'abc-123' });
  });

  it('reports an error from either place, preferring the description', () => {
    expect(parseAuthCallback('same-same://auth/callback?error=access_denied&error_description=User+cancelled')).toEqual({
      kind: 'error',
      message: 'User cancelled',
    });
    expect(parseAuthCallback('https://app.example/account#error=server_error')).toEqual({ kind: 'error', message: 'server_error' });
  });

  it('needs both tokens', () => {
    expect(parseAuthCallback('same-same://auth/callback#access_token=aaa')).toEqual({ kind: 'none' });
  });

  it('finds nothing in an address with no sign-in values', () => {
    expect(parseAuthCallback('same-same://auth/callback')).toEqual({ kind: 'none' });
    expect(parseAuthCallback('same-same://auth/callback?x=1#y=2')).toEqual({ kind: 'none' });
  });
});
