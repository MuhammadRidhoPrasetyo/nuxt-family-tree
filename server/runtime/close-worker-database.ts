import type { Pool } from 'pg'

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('afterResponse', (event) => {
    const pool = event.context.workerDatabasePool as Pool | undefined
    if (pool) return pool.end()
  })
})
