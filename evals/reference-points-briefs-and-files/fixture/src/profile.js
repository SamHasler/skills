import { fetchUser } from './user.js'

export async function profileCard(id) {
  const user = await fetchUser(id)
  return `${user.name} <${user.email}>`
}
