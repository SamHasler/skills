import { test } from 'node:test'
import assert from 'node:assert'
import { fetchUser } from '../src/user.js'

test('fetchUser reads data/users/<id>.json', async () => {
  process.env.DATA_DIR = 'test/fixtures'
  const user = await fetchUser('42')
  assert.equal(user.name, 'Ada')
})
