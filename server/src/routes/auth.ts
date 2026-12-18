import { Router } from 'express';
import { z } from 'zod';

import { validate, validated } from '../middleware/validate.js';
import { exchangeGitHubCode } from '../services/github-auth.service.js';

export const authRouter = Router();

const githubToken = {
  body: z.object({
    code: z.string().min(1).max(512),
    // RFC 7636: 43-128 unreserved characters.
    codeVerifier: z.string().regex(/^[A-Za-z0-9\-._~]{43,128}$/, 'must be a PKCE code verifier'),
    // Custom schemes too: devconnect://oauth/github on a phone.
    redirectUri: z.url().max(2048),
  }),
};

/**
 * Public (the user isn't signed in yet). Swaps the code from GitHub's OAuth redirect for an access
 * token, which the app passes to Firebase. 200 { accessToken }.
 */
authRouter.post('/github/token', validate(githubToken), async (_req, res) => {
  const { body } = validated(res, githubToken);
  const result = await exchangeGitHubCode(body);
  res.set('Cache-Control', 'no-store').json(result);
});
