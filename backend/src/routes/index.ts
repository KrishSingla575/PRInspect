import { Hono } from 'hono'
import { requireAuth } from '../middleware/auth.middleware.js'
import type { AuthContext } from '../middleware/auth.middleware.js'
import authRoutes from './auth.routes.js'
import githubRoutes from './github.routes.js'
import reviewsRoutes from './reviews.routes.js'

const routes = new Hono<AuthContext>()

/** Identity is derived from the server-verified JWT. */
routes.get('/api/me', requireAuth, (c) => {
  const { userId } = c.get('auth')
  return c.json({ userId })
})

routes.route('/api/auth', authRoutes)
routes.route('/api/github', githubRoutes)
routes.route('/api/reviews', reviewsRoutes)

export default routes
