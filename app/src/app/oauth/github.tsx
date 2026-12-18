import { router } from 'expo-router';
import { useEffect } from 'react';

// Loads the module that calls WebBrowser.maybeCompleteAuthSession(), which closes the web popup.
import '@/features/auth/api/github';

/**
 * GitHub's OAuth redirect (devconnect://oauth/github, or /oauth/github on web). The auth session
 * reads the code from the URL itself; on Android the deep link also reaches the router, so this
 * screen just steps back to where the user was.
 */
export default function GitHubRedirectRoute() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
