import { Router } from 'express';

import { authRouter } from './auth.js';
import { devicesRouter } from './devices.js';
import { discoverRouter } from './discover.js';
import { feedRouter } from './feed.js';
import { githubRouter } from './github.js';
import { handlesRouter } from './handles.js';
import { healthRouter } from './health.js';
import { meRouter } from './me.js';
import { messagesRouter } from './messages.js';
import { notificationsRouter } from './notifications.js';
import { onboardingRouter } from './onboarding.js';
import { postsRouter } from './posts.js';
import { searchRouter } from './search.js';
import { uploadsRouter } from './uploads.js';
import { usersRouter } from './users.js';

/** Every route the API serves. Mount new feature routers here. */
export const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/me', meRouter);
router.use('/users', usersRouter);
router.use('/handles', handlesRouter);
router.use('/onboarding', onboardingRouter);
router.use('/posts', postsRouter);
router.use('/feed', feedRouter);
router.use('/discover', discoverRouter);
router.use('/search', searchRouter);
router.use('/github', githubRouter);
router.use('/uploads', uploadsRouter);
router.use('/notifications', notificationsRouter);
router.use('/devices', devicesRouter);
router.use('/messages', messagesRouter);
