export { api, apiRequest, setAuthTokenProvider, setUnauthorizedHandler } from './client';
export type { AuthTokenProvider, RequestOptions } from './client';
export { API_URL, FEATURES, USE_MOCKS, type Feature } from './config';
export { ApiError, errorMessage, isApiError, type ApiErrorBody } from './errors';
export {
  featureKey,
  featureQueryOptions,
  flattenPages,
  useFeatureInfiniteQuery,
  useFeatureQuery,
} from './feature-query';
export { ApiProvider, queryCachePersister } from './provider';
